import { SEVERITIES, STATUSES } from '../constants/incident.js';
import { Incident } from '../models/Incident.js';
import { slaCountAccumulators } from '../utils/sla.js';

const TREND_DAYS = 7;
const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

/** Turns [{ _id: 'SEV1', count: 2 }] into { SEV1: 2, SEV2: 0, ... } */
function toCountMap(keys, rows) {
  const map = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of rows) map[row._id] = row.count;
  return map;
}

function startOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Dashboard numbers, computed in MongoDB with aggregation pipelines
 * (one round trip each, run in parallel).
 */
export async function getSummary(_req, res) {
  const now = new Date();
  const trendStart = new Date(startOfUtcDay(now).getTime() - (TREND_DAYS - 1) * MS_PER_DAY);

  const [byStatusRows, openBySeverityRows, mttrRows, topServices, trendRows, slaRows] = await Promise.all([
    Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),

    Incident.aggregate([
      { $match: { status: { $ne: 'resolved' } } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),

    // Mean Time To Resolve, per severity
    Incident.aggregate([
      { $match: { status: 'resolved', resolvedAt: { $ne: null } } },
      {
        $group: {
          _id: '$severity',
          count: { $sum: 1 },
          avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
        },
      },
    ]),

    Incident.aggregate([
      {
        $group: {
          _id: '$service',
          total: { $sum: 1 },
          open: { $sum: { $cond: [{ $ne: ['$status', 'resolved'] }, 1, 0] } },
        },
      },
      { $sort: { total: -1, _id: 1 } },
      { $limit: 5 },
      { $project: { _id: 0, service: '$_id', total: 1, open: 1 } },
    ]),

    Incident.aggregate([
      { $match: { createdAt: { $gte: trendStart } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),

    // SLA buckets, using the same rules as the per-incident SLA badges (utils/sla.js)
    Incident.aggregate([{ $group: { _id: null, ...slaCountAccumulators(now) } }]),
  ]);

  const byStatus = toCountMap(STATUSES, byStatusRows);
  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);

  // Overall MTTR = weighted average of the per-severity averages.
  const mttrBySeverity = Object.fromEntries(SEVERITIES.map((sev) => [sev, null]));
  let resolvedCount = 0;
  let totalMs = 0;
  for (const row of mttrRows) {
    mttrBySeverity[row._id] = Math.round(row.avgMs / MS_PER_MINUTE);
    resolvedCount += row.count;
    totalMs += row.avgMs * row.count;
  }

  const slaCounts = slaRows[0] ?? { resolvedTotal: 0, resolvedWithinSla: 0, activeBreaches: 0, activeAtRisk: 0 };
  const sla = {
    // % of resolved incidents that were resolved within their SLA target (1 decimal), null if none resolved yet
    compliancePercent: slaCounts.resolvedTotal
      ? Math.round((slaCounts.resolvedWithinSla / slaCounts.resolvedTotal) * 1000) / 10
      : null,
    resolvedTotal: slaCounts.resolvedTotal,
    resolvedWithinSla: slaCounts.resolvedWithinSla,
    activeBreaches: slaCounts.activeBreaches,
    activeAtRisk: slaCounts.activeAtRisk,
  };

  // Fill days with no incidents so the chart always shows 7 bars.
  const trendCounts = new Map(trendRows.map((row) => [row._id, row.count]));
  const trend = Array.from({ length: TREND_DAYS }, (_, i) => {
    const date = new Date(trendStart.getTime() + i * MS_PER_DAY).toISOString().slice(0, 10);
    return { date, count: trendCounts.get(date) || 0 };
  });

  res.json({
    data: {
      totals: { total, active: total - byStatus.resolved, resolved: byStatus.resolved },
      byStatus,
      openBySeverity: toCountMap(SEVERITIES, openBySeverityRows),
      mttrMinutes: {
        overall: resolvedCount ? Math.round(totalMs / resolvedCount / MS_PER_MINUTE) : null,
        bySeverity: mttrBySeverity,
      },
      sla,
      topServices,
      trend,
    },
  });
}
