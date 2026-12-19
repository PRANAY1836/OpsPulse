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

// [title, service, severity, status, hoursAgoCreated, hoursToResolve, reporterIdx, assigneeIdx]
const INCIDENTS = [
  ['Checkout returns 502 for 30% of requests', 'checkout-web', 'SEV1', 'resolved', 150, 1.5, 0, 1],
  ['Payment webhook retries piling up', 'payments-api', 'SEV2', 'resolved', 130, 5, 1, 2],
  ['Login latency p95 above 2s', 'auth-service', 'SEV3', 'resolved', 110, 9, 2, 0],
  ['Search index lagging behind writes', 'search', 'SEV3', 'resolved', 90, 20, 0, 2],
  ['Email notifications delayed', 'notifications', 'SEV4', 'resolved', 70, 30, 1, null],
  ['Payments API memory leak after deploy', 'payments-api', 'SEV2', 'resolved', 50, 3, 0, 1],
  ['Database CPU at 95% on primary', 'payments-api', 'SEV1', 'monitoring', 20, null, 2, 1],
  ['Intermittent 401s for mobile clients', 'auth-service', 'SEV2', 'investigating', 8, null, 1, 0],
  ['Search results missing new products', 'search', 'SEV3', 'open', 5, null, 0, null],
  ['Slow image uploads in EU region', 'checkout-web', 'SEV3', 'investigating', 3, null, 2, 2],
  ['Disk usage at 85% on log server', 'logging', 'SEV4', 'open', 1, null, 1, null],
];

/** Wipes users + incidents and inserts realistic demo data. */
export async function seedDatabase() {
  await Promise.all([User.deleteMany({}), Incident.deleteMany({})]);

  // create() (not insertMany) so the password-hashing hook runs.
  const users = [];
  for (const u of DEMO_USERS) users.push(await User.create({ ...u, password: DEMO_PASSWORD }));

  const now = Date.now();
  for (const [title, service, severity, status, hoursAgo, hoursToResolve, rIdx, aIdx] of INCIDENTS) {
    const reporter = users[rIdx];
    const createdAt = new Date(now - hoursAgo * HOUR);
    const resolvedAt = hoursToResolve ? new Date(createdAt.getTime() + hoursToResolve * HOUR) : null;

    const timeline = [
      { type: 'created', message: `Incident reported with severity ${severity}`, author: reporter._id, createdAt },
    ];
    if (status !== 'open') {
      timeline.push({
        type: 'status_change',
        from: 'open',
        to: status === 'resolved' ? 'investigating' : status,
        message: 'Looking into it',
        author: (users[aIdx] ?? reporter)._id,
        createdAt: new Date(createdAt.getTime() + 0.2 * HOUR),
      });
    }
    if (resolvedAt) {
      timeline.push({
        type: 'status_change',
        from: 'investigating',
        to: 'resolved',
        message: 'Root cause fixed and verified',
        author: (users[aIdx] ?? reporter)._id,
        createdAt: resolvedAt,
      });
    }

    const incident = new Incident({
      title,
      description: `Auto-generated demo incident for ${service}.`,
      service,
      severity,
      status,
      reportedBy: reporter._id,
      assignee: aIdx === null ? null : users[aIdx]._id,
      resolvedAt,
      timeline,
      createdAt,
      updatedAt: resolvedAt ?? createdAt,
    });
    // timestamps: false keeps our back-dated createdAt instead of "now".
    await incident.save({ timestamps: false });
  }

  return { users: users.length, incidents: INCIDENTS.length };
}
