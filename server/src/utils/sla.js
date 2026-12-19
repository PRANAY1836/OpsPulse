import { SEVERITIES, SLA_AT_RISK_RATIO, SLA_TARGET_MINUTES } from '../constants/incident.js';

const MS_PER_MINUTE = 60 * 1000;

/**
 * SLA status of one incident.
 * - resolved: 'met' (resolved within target) or 'breached'
 * - active:   'within_sla', 'at_risk' (>= 75% of target used) or 'breached'
 *
 * The same rules are expressed as MongoDB expressions below (slaStatusFilter and
 * slaFields), so filtering and dashboard numbers always agree with these badges.
 */
export function computeSla(incident, now = new Date()) {
  const targetMinutes = SLA_TARGET_MINUTES[incident.severity];
  const targetMs = targetMinutes * MS_PER_MINUTE;
  const end = incident.resolvedAt ? new Date(incident.resolvedAt) : now;
  const elapsedMs = Math.max(0, end.getTime() - new Date(incident.createdAt).getTime());

  let slaStatus;
  if (incident.status === 'resolved') slaStatus = elapsedMs <= targetMs ? 'met' : 'breached';
  else if (elapsedMs > targetMs) slaStatus = 'breached';
  else if (elapsedMs >= targetMs * SLA_AT_RISK_RATIO) slaStatus = 'at_risk';
  else slaStatus = 'within_sla';

  return {
    slaTargetMinutes: targetMinutes,
    elapsedMinutes: Math.floor(elapsedMs / MS_PER_MINUTE),
    slaStatus,
  };
}

/** Plain incident object (lean or toJSON) with SLA fields added. */
export function withSla(incident, now = new Date()) {
  return { ...incident, ...computeSla(incident, now) };
}

// ---------- the same rules as MongoDB aggregation expressions ----------

/** Target in ms for the document's severity. */
const targetMsExpr = {
  $switch: {
    branches: SEVERITIES.map((sev) => ({
      case: { $eq: ['$severity', sev] },
      then: SLA_TARGET_MINUTES[sev] * MS_PER_MINUTE,
    })),
    default: SLA_TARGET_MINUTES.SEV4 * MS_PER_MINUTE,
  },
};

/** ms from report to resolution, or to `now` while still active. */
const elapsedMsExpr = (now) => ({ $subtract: [{ $ifNull: ['$resolvedAt', now] }, '$createdAt'] });

const isResolved = { $eq: ['$status', 'resolved'] };

function conditionFor(slaStatus, now) {
  const elapsed = elapsedMsExpr(now);
  const atRiskFrom = { $multiply: [targetMsExpr, SLA_AT_RISK_RATIO] };
  switch (slaStatus) {
    case 'breached':
      return { $gt: [elapsed, targetMsExpr] };
    case 'met':
      return { $and: [isResolved, { $lte: [elapsed, targetMsExpr] }] };
    case 'at_risk':
      return { $and: [{ $not: [isResolved] }, { $gte: [elapsed, atRiskFrom] }, { $lte: [elapsed, targetMsExpr] }] };
    default: // within_sla
      return { $and: [{ $not: [isResolved] }, { $lt: [elapsed, atRiskFrom] }] };
  }
}

/** Query fragment for `find()`: incidents currently in the given SLA status. */
export function slaStatusFilter(slaStatus, now = new Date()) {
  return { $expr: conditionFor(slaStatus, now) };
}

/** `$group` accumulators that count incidents per SLA bucket (for the dashboard). */
export function slaCountAccumulators(now = new Date()) {
  const countIf = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });
  return {
    resolvedTotal: countIf(isResolved),
    resolvedWithinSla: countIf(conditionFor('met', now)),
    activeBreaches: countIf({ $and: [{ $not: [isResolved] }, conditionFor('breached', now)] }),
    activeAtRisk: countIf(conditionFor('at_risk', now)),
  };
}
