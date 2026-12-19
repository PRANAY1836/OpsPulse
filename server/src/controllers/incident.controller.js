import { STATUS_TRANSITIONS } from '../constants/incident.js';
import { Incident } from '../models/Incident.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { slaStatusFilter, withSla } from '../utils/sla.js';

const USER_FIELDS = 'name email';

const POPULATE_SUMMARY = [
  { path: 'reportedBy', select: USER_FIELDS },
  { path: 'assignee', select: USER_FIELDS },
];
const POPULATE_DETAIL = [...POPULATE_SUMMARY, { path: 'timeline.author', select: 'name' }];

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  severity: { severity: 1, createdAt: -1 }, // SEV1 first
};

// ---------- helpers ----------

async function findIncidentOr404(id) {
  const incident = await Incident.findById(id);
  if (!incident) throw new AppError(404, 'Incident not found');
  return incident;
}

async function assertUserExists(userId) {
  if (userId && !(await User.exists({ _id: userId }))) {
    throw new AppError(400, 'Assignee not found', [{ field: 'assignee', message: 'User does not exist' }]);
  }
}

async function sendIncident(res, incident, status = 200) {
  await incident.populate(POPULATE_DETAIL);
  res.status(status).json({ data: withSla(incident.toJSON()) });
}

// Readable names for the "Updated ..." timeline entry.
const FIELD_LABELS = { rootCause: 'root cause' };

// Shared by the list and the CSV export so their results always match.
function buildListQuery({ status, severity, service, q, active, assignedToMe, sla, sort }, user, now) {
  const filter = {};
  if (status) filter.status = status;
  else if (active) filter.status = { $ne: 'resolved' };
  if (severity) filter.severity = severity;
  if (service) filter.service = service;
  if (assignedToMe) filter.assignee = user._id;
  if (q) {
    // Escape user input so characters like "(" or "*" are matched literally.
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { service: pattern }];
  }
  if (sla) Object.assign(filter, slaStatusFilter(sla, now)); // same "now" as the SLA badges
  return { filter, sort: SORTS[sort] };
}

function csvCell(value) {
  let text = String(value ?? '');
  // Stop spreadsheets from running user input as a formula.
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// ---------- handlers ----------

export async function listIncidents(req, res) {
  const { page, limit } = req.valid.query;
  const now = new Date();
  const { filter, sort } = buildListQuery(req.valid.query, req.user, now);

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .select('-timeline') // the list page doesn't need the full history
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(POPULATE_SUMMARY)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  res.json({
    data: items.map((incident) => withSla(incident, now)),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function exportIncidents(req, res) {
  const now = new Date();
  const { filter, sort } = buildListQuery(req.valid.query, req.user, now);
  const incidents = await Incident.find(filter)
    .select('-timeline')
    .sort(sort)
    .populate(POPULATE_SUMMARY)
    .lean();

  const header = [
    'id',
    'title',
    'service',
    'severity',
    'status',
    'reporter',
    'assignee',
    'createdAt',
    'resolvedAt',
    'slaStatus',
    'rootCause',
  ];
  const rows = incidents.map((incident) => withSla(incident, now)).map((incident) => [
    incident._id,
    incident.title,
    incident.service,
    incident.severity,
    incident.status,
    incident.reportedBy?.name,
    incident.assignee?.name,
    incident.createdAt?.toISOString(),
    incident.resolvedAt?.toISOString(),
    incident.slaStatus,
    incident.rootCause,
  ]);

  res.attachment('incidents.csv'); // sets Content-Disposition and a text/csv type
  res.send([header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n'));
}

export async function getIncident(req, res) {
  const incident = await findIncidentOr404(req.valid.params.id);
  await sendIncident(res, incident);
}

export async function createIncident(req, res) {
  const body = req.valid.body;
  await assertUserExists(body.assignee);

  const incident = await Incident.create({
    ...body,
    reportedBy: req.user._id,
    timeline: [
      {
        type: 'created',
        message: `Incident reported with severity ${body.severity}`,
        author: req.user._id,
      },
    ],
  });

  await sendIncident(res, incident, 201);
}

export async function updateIncident(req, res) {
  const incident = await findIncidentOr404(req.valid.params.id);
  const updates = req.valid.body;
  if (updates.assignee) await assertUserExists(updates.assignee);

  // Record only the fields whose value actually changed.
  const changes = [];
  for (const [field, newValue] of Object.entries(updates)) {
    if (newValue === undefined) continue;
    const oldValue = incident[field] == null ? null : String(incident[field]);
    const next = newValue == null ? null : String(newValue);
    if (oldValue === next) continue;

    incident[field] = newValue;
    changes.push(field === 'severity' ? `severity ${oldValue} → ${next}` : (FIELD_LABELS[field] ?? field));
  }

  if (changes.length > 0) {
    incident.timeline.push({
      type: 'updated',
      message: `Updated ${changes.join(', ')}`,
      author: req.user._id,
    });
    await incident.save();
  }

  await sendIncident(res, incident);
}

export async function changeStatus(req, res) {
  const incident = await findIncidentOr404(req.valid.params.id);
  const { status: next, note, rootCause } = req.valid.body;
  const current = incident.status;

  if (next === current) {
    throw new AppError(400, `Incident is already ${current}`);
  }

  const allowed = STATUS_TRANSITIONS[current];
  if (!allowed.includes(next)) {
    throw new AppError(409, `Cannot move an incident from "${current}" to "${next}"`, [
      { field: 'status', message: `Allowed next statuses: ${allowed.join(', ')}` },
    ]);
  }

  incident.status = next;
  if (next === 'resolved') incident.resolvedAt = new Date();
  if (current === 'resolved') incident.resolvedAt = null; // re-opened
  if (rootCause !== undefined) incident.rootCause = rootCause; // only allowed when resolving (see schema)

  incident.timeline.push({
    type: 'status_change',
    from: current,
    to: next,
    message: note || '',
    author: req.user._id,
  });

  await incident.save();
  await sendIncident(res, incident);
}

export async function addNote(req, res) {
  const incident = await findIncidentOr404(req.valid.params.id);

  incident.timeline.push({ type: 'note', message: req.valid.body.message, author: req.user._id });
  await incident.save();

  await sendIncident(res, incident, 201);
}

export async function deleteIncident(req, res) {
  const incident = await findIncidentOr404(req.valid.params.id);

  if (!incident.reportedBy.equals(req.user._id)) {
    throw new AppError(403, 'Only the person who reported this incident can delete it');
  }

  await incident.deleteOne();
  res.status(204).end();
}
