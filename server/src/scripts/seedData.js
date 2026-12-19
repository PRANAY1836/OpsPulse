import { Incident } from '../models/Incident.js';
import { User } from '../models/User.js';

// Demo accounts (local/demo data only - never real credentials).
export const DEMO_PASSWORD = 'Password123!';
const DEMO_USERS = [
  { name: 'Demo User', email: 'demo@opspulse.dev' },
  { name: 'Alex Rivera', email: 'alex@opspulse.dev' },
  { name: 'Priya Shah', email: 'priya@opspulse.dev' },
];

const HOUR = 60 * 60 * 1000;

/*
 * Times are relative to "now" when the seed runs, so the SLA states below are
 * accurate right after seeding (SLA targets: SEV1 1h, SEV2 4h, SEV3 24h, SEV4 72h).
 * reporter / assignee are indexes into DEMO_USERS.
 */
const INCIDENTS = [
  // ----- resolved: 4 of 6 met their SLA -> 66.7% compliance -----
  {
    title: 'Checkout returns 502 for 30% of requests',
    service: 'checkout-web', severity: 'SEV1', status: 'resolved',
    hoursAgo: 150, hoursToResolve: 1.5, reporter: 0, assignee: 1, // SLA breached (1.5h > 1h)
    rootCause:
      'Release checkout-web v2.14 lowered the upstream HTTP connection pool from 200 to 50, so it ran out under peak traffic. Rolled back, then raised the pool size and added a pool-saturation alert.',
  },
  {
    title: 'Payment webhook retries piling up',
    service: 'payments-api', severity: 'SEV2', status: 'resolved',
    hoursAgo: 130, hoursToResolve: 5, reporter: 1, assignee: 2, // SLA breached (5h > 4h)
    rootCause:
      'The payment provider rate-limited our webhook endpoint during a traffic spike and our retries had no backoff, which made it worse. Added exponential backoff with jitter and an idempotency key on retries.',
  },
  {
    title: 'Login latency p95 above 2s',
    service: 'auth-service', severity: 'SEV3', status: 'resolved',
    hoursAgo: 110, hoursToResolve: 9, reporter: 2, assignee: 0, // SLA met
    rootCause:
      'A missing index on sessions.userId caused full collection scans once the sessions collection passed 5M documents. Added a compound index { userId: 1, expiresAt: 1 }.',
  },
  {
    title: 'Search index lagging behind writes',
    service: 'search', severity: 'SEV3', status: 'resolved',
    hoursAgo: 90, hoursToResolve: 20, reporter: 0, assignee: 2, // SLA met
    rootCause:
      'The indexer worker kept crashing on an oversized product document (18 MB) and restarting from the same offset. Added a document size guard and a dead-letter queue.',
  },
  {
    title: 'Email notifications delayed',
    service: 'notifications', severity: 'SEV4', status: 'resolved',
    hoursAgo: 70, hoursToResolve: 30, reporter: 1, assignee: null, // SLA met
    rootCause:
      'Marketing campaigns used up the shared SMTP relay quota. Moved transactional email to a dedicated sending pool with its own quota.',
  },
  {
    title: 'Payments API memory leak after deploy',
    service: 'payments-api', severity: 'SEV2', status: 'resolved',
    hoursAgo: 50, hoursToResolve: 3, reporter: 0, assignee: 1, // SLA met
    rootCause:
      'v3.2.0 added an unbounded in-memory cache keyed by request id. Replaced it with an LRU cache (max 10k entries) and added a heap-usage alert at 80%.',
  },

  // ----- active: a mix of breached, at-risk and healthy SLA states -----
  {
    title: 'Database CPU at 95% on primary',
    service: 'payments-api', severity: 'SEV1', status: 'monitoring',
    hoursAgo: 20, reporter: 2, assignee: 1, // breached (20h > 1h)
  },
  {
    title: 'Kafka consumer lag growing on orders topic',
    service: 'orders-worker', severity: 'SEV2', status: 'open',
    hoursAgo: 6, reporter: 1, assignee: null, // breached (6h > 4h)
  },
  {
    title: 'Intermittent 401s for mobile clients',
    service: 'auth-service', severity: 'SEV2', status: 'investigating',
    hoursAgo: 3.25, reporter: 1, assignee: 0, // at risk (81% of 4h)
  },
  {
    title: 'Search results missing new products',
    service: 'search', severity: 'SEV3', status: 'open',
    hoursAgo: 20, reporter: 0, assignee: null, // at risk (83% of 24h)
  },
  {
    title: 'Slow image uploads in EU region',
    service: 'checkout-web', severity: 'SEV3', status: 'investigating',
    hoursAgo: 3, reporter: 2, assignee: 2, // within SLA
  },
  {
    title: 'Disk usage at 85% on log server',
    service: 'logging', severity: 'SEV4', status: 'open',
    hoursAgo: 1, reporter: 1, assignee: null, // within SLA
  },
];

/** Builds a realistic history that follows the allowed status transitions. */
function buildTimeline(spec, users, createdAt, resolvedAt) {
  const reporter = users[spec.reporter];
  const responder = users[spec.assignee] ?? reporter;
  const at = (hoursAfterCreate) => new Date(createdAt.getTime() + hoursAfterCreate * HOUR);

  const timeline = [
    { type: 'created', message: `Incident reported with severity ${spec.severity}`, author: reporter._id, createdAt },
  ];
  const change = (from, to, message, when) =>
    timeline.push({ type: 'status_change', from, to, message, author: responder._id, createdAt: when });

  if (spec.status !== 'open') change('open', 'investigating', 'Looking into it', at(0.2));
  if (spec.status === 'monitoring') change('investigating', 'monitoring', 'Mitigation deployed, watching metrics', at(0.8));
  if (resolvedAt) change('investigating', 'resolved', 'Fix verified in production', resolvedAt);

  return timeline;
}

/** Wipes users + incidents and inserts realistic demo data. */
export async function seedDatabase() {
  await Promise.all([User.deleteMany({}), Incident.deleteMany({})]);

  // create() (not insertMany) so the password-hashing hook runs.
  const users = [];
  for (const u of DEMO_USERS) users.push(await User.create({ ...u, password: DEMO_PASSWORD }));

  const now = Date.now();
  for (const spec of INCIDENTS) {
    const createdAt = new Date(now - spec.hoursAgo * HOUR);
    const resolvedAt = spec.hoursToResolve ? new Date(createdAt.getTime() + spec.hoursToResolve * HOUR) : null;

    const incident = new Incident({
      title: spec.title,
      description: `Auto-generated demo incident for ${spec.service}.`,
      service: spec.service,
      severity: spec.severity,
      status: spec.status,
      reportedBy: users[spec.reporter]._id,
      assignee: spec.assignee === null ? null : users[spec.assignee]._id,
      resolvedAt,
      rootCause: spec.rootCause ?? '',
      timeline: buildTimeline(spec, users, createdAt, resolvedAt),
      createdAt,
      updatedAt: resolvedAt ?? createdAt,
    });
    // timestamps: false keeps our back-dated createdAt instead of "now".
    await incident.save({ timestamps: false });
  }

  return { users: users.length, incidents: INCIDENTS.length };
}
