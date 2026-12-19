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
    description:
      'About 30% of /checkout requests return 502 from the load balancer, starting minutes after the checkout-web v2.14 rollout. Customers cannot complete orders.',
    service: 'checkout-web', severity: 'SEV1', status: 'resolved',
    hoursAgo: 150, hoursToResolve: 1.5, reporter: 0, assignee: 1, // SLA breached (1.5h > 1h)
    rootCause:
      'Release checkout-web v2.14 lowered the upstream HTTP connection pool from 200 to 50, so it ran out under peak traffic. Rolled back, then raised the pool size and added a pool-saturation alert.',
  },
  {
    title: 'Payment webhook retries piling up',
    description:
      'The webhook retry queue grew from ~50 to 12k messages in 20 minutes during the evening traffic peak. Payment confirmations are reaching customers up to 15 minutes late.',
    service: 'payments-api', severity: 'SEV2', status: 'resolved',
    hoursAgo: 130, hoursToResolve: 5, reporter: 1, assignee: 2, // SLA breached (5h > 4h)
    rootCause:
      'The payment provider rate-limited our webhook endpoint during a traffic spike and our retries had no backoff, which made it worse. Added exponential backoff with jitter and an idempotency key on retries.',
  },
  {
    title: 'Login latency p95 above 2s',
    description:
      'Login p95 latency has climbed from ~300 ms to 2.4 s over the past week and is still rising. No errors yet, but users report slow sign-ins at peak times.',
    service: 'auth-service', severity: 'SEV3', status: 'resolved',
    hoursAgo: 110, hoursToResolve: 9, reporter: 2, assignee: 0, // SLA met
    rootCause:
      'A missing index on sessions.userId caused full collection scans once the sessions collection passed 5M documents. Added a compound index { userId: 1, expiresAt: 1 }.',
  },
  {
    title: 'Search index lagging behind writes',
    description:
      'Products created or updated in the last ~2 hours are missing from search. The indexer consumer offset has not moved, and the worker restarts every few minutes.',
    service: 'search', severity: 'SEV3', status: 'resolved',
    hoursAgo: 90, hoursToResolve: 20, reporter: 0, assignee: 2, // SLA met
    rootCause:
      'The indexer worker kept crashing on an oversized product document (18 MB) and restarting from the same offset. Added a document size guard and a dead-letter queue.',
  },
  {
    title: 'Email notifications delayed',
    description:
      'Password-reset and order-confirmation emails are arriving 30-60 minutes late. The outbound mail queue keeps growing, but nothing is bouncing.',
    service: 'notifications', severity: 'SEV4', status: 'resolved',
    hoursAgo: 70, hoursToResolve: 30, reporter: 1, assignee: null, // SLA met
    rootCause:
      'Marketing campaigns used up the shared SMTP relay quota. Moved transactional email to a dedicated sending pool with its own quota.',
  },
  {
    title: 'Payments API memory leak after deploy',
    description:
      'Since the v3.2.0 deploy, payments-api pods grow by ~200 MB per hour and are OOM-killed about every 3 hours, causing short bursts of 503s.',
    service: 'payments-api', severity: 'SEV2', status: 'resolved',
    hoursAgo: 50, hoursToResolve: 3, reporter: 0, assignee: 1, // SLA met
    rootCause:
      'v3.2.0 added an unbounded in-memory cache keyed by request id. Replaced it with an LRU cache (max 10k entries) and added a heap-usage alert at 80%.',
  },

  // ----- active: a mix of breached, at-risk and healthy SLA states -----
  {
    title: 'Database CPU at 95% on primary',
    description:
      'CPU on the primary database node is pinned at 95% and payments-api write latency is up 4x. Replicas look healthy and no failover has happened.',
    service: 'payments-api', severity: 'SEV1', status: 'monitoring',
    hoursAgo: 20, reporter: 2, assignee: 1, // breached (20h > 1h)
  },
  {
    title: 'Kafka consumer lag growing on orders topic',
    description:
      'The orders-worker consumer group is ~250k messages behind on the orders topic and the lag keeps growing. Orders are accepted, but fulfillment is delayed.',
    service: 'orders-worker', severity: 'SEV2', status: 'open',
    hoursAgo: 6, reporter: 1, assignee: null, // breached (6h > 4h)
  },
  {
    title: 'Intermittent 401s for mobile clients',
    description:
      'About 5% of requests from the iOS and Android apps fail with 401 and users are signed out unexpectedly. Web clients are not affected.',
    service: 'auth-service', severity: 'SEV2', status: 'investigating',
    hoursAgo: 3.25, reporter: 1, assignee: 0, // at risk (81% of 4h)
  },
  {
    title: 'Search results missing new products',
    description:
      'Products added in the latest catalog import do not appear in search results, although their product pages load fine by direct link.',
    service: 'search', severity: 'SEV3', status: 'open',
    hoursAgo: 20, reporter: 0, assignee: null, // at risk (83% of 24h)
  },
  {
    title: 'Slow image uploads in EU region',
    description:
      'Product image uploads from EU users take 20-40 s instead of the usual 2-3 s. Uploads from the US are normal.',
    service: 'checkout-web', severity: 'SEV3', status: 'investigating',
    hoursAgo: 3, reporter: 2, assignee: 2, // within SLA
  },
  {
    title: 'Disk usage at 85% on log server',
    description:
      'Disk usage on the central log server reached 85% and is growing ~3% per day. At this rate it fills up in about 5 days.',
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
      description: spec.description,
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
