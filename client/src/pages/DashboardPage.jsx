import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { incidentApi, statsApi } from '../api/endpoints.js';
import { SeverityBadge, SlaBadge, StatusBadge } from '../components/Badges.jsx';
import BarList from '../components/BarList.jsx';
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback.jsx';
import RefreshControls from '../components/RefreshControls.jsx';
import { SEVERITIES, SLA_TARGET_MINUTES, STATUSES } from '../constants/incident.js';
import { useApi } from '../hooks/useApi.js';
import { useAutoRefresh } from '../hooks/useAutoRefresh.js';
import { capitalize, formatMinutes, incidentDuration } from '../utils/format.js';
import { formatPercent } from '../utils/sla.js';

const SEVERITY_COLORS = { SEV1: '#dc2626', SEV2: '#ea580c', SEV3: '#ca8a04', SEV4: '#64748b' };
const STATUS_COLORS = { open: '#dc2626', investigating: '#ea580c', monitoring: '#2563eb', resolved: '#16a34a' };

/** Link to the incident list with these filters, e.g. incidentsLink({ active: 'true', severity: 'SEV1' }). */
const incidentsLink = (filters) => `/incidents?${new URLSearchParams(filters)}`;

function complianceTone(percent) {
  if (percent == null) return undefined;
  if (percent >= 90) return 'ok';
  return percent >= 75 ? 'warn' : 'danger';
}

export default function DashboardPage() {
  const stats = useApi(() => statsApi.summary(), []);
  const active = useApi(() => incidentApi.list({ active: true, sort: 'severity', limit: 5 }), []);

  const { reload: reloadStats } = stats;
  const { reload: reloadActive } = active;
  const refreshAll = useCallback(() => {
    reloadStats();
    reloadActive();
  }, [reloadStats, reloadActive]);
  const autoRefresh = useAutoRefresh(refreshAll);

  if (stats.loading && !stats.data) return <Spinner />;
  if (!stats.data) return <ErrorBanner message={stats.error} onRetry={stats.reload} />;

  const s = stats.data;
  const maxTrend = Math.max(...s.trend.map((d) => d.count), 1);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Live overview of incidents across your services. Click any number to drill down.</p>
        </div>
        <RefreshControls
          updatedAt={stats.updatedAt}
          loading={stats.loading || active.loading}
          onRefresh={refreshAll}
          autoRefresh={autoRefresh.enabled}
          onToggleAutoRefresh={autoRefresh.setEnabled}
        />
      </div>

      {/* Data from the last successful load stays visible if a refresh fails. */}
      <ErrorBanner message={stats.error} onRetry={stats.reload} />

      <section className="stat-grid">
        <StatCard
          label="Active incidents"
          value={s.totals.active}
          tone={s.totals.active ? 'warn' : 'ok'}
          to={incidentsLink({ active: 'true', sort: 'severity' })}
        />
        <StatCard
          label="Active SEV1"
          value={s.openBySeverity.SEV1}
          tone={s.openBySeverity.SEV1 ? 'danger' : 'ok'}
          to={incidentsLink({ active: 'true', severity: 'SEV1' })}
        />
        <StatCard
          label="Active SLA breaches"
          value={s.sla.activeBreaches}
          hint={s.sla.activeAtRisk ? `${s.sla.activeAtRisk} more at risk` : 'none at risk'}
          tone={s.sla.activeBreaches ? 'danger' : 'ok'}
          to={incidentsLink({ active: 'true', sla: 'breached', sort: 'severity' })}
        />
        <StatCard
          label="SLA compliance"
          value={formatPercent(s.sla.compliancePercent)}
          hint={
            s.sla.resolvedTotal
              ? `${s.sla.resolvedWithinSla} of ${s.sla.resolvedTotal} resolved on time`
              : 'no resolved incidents yet'
          }
          tone={complianceTone(s.sla.compliancePercent)}
          to={incidentsLink({ status: 'resolved', sla: 'breached' })}
          linkTitle="View resolved incidents that missed their SLA"
        />
        <StatCard
          label="Mean time to resolve"
          value={formatMinutes(s.mttrMinutes.overall)}
          hint="across resolved incidents"
          to={incidentsLink({ status: 'resolved' })}
        />
        <StatCard
          label="Resolved (all time)"
          value={s.totals.resolved}
          hint={`of ${s.totals.total} reported`}
          to={incidentsLink({ status: 'resolved' })}
        />
      </section>

      <section className="grid-2">
        <div className="card">
          <h2>Active by severity</h2>
          <BarList
            emptyText="No active incidents 🎉"
            items={SEVERITIES.map((sev) => ({
              label: sev,
              value: s.openBySeverity[sev],
              color: SEVERITY_COLORS[sev],
              to: incidentsLink({ active: 'true', severity: sev }),
            }))}
          />
        </div>

        <div className="card">
          <h2>MTTR vs SLA target</h2>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th className="right">MTTR</th>
                <th className="right">SLA target</th>
              </tr>
            </thead>
            <tbody>
              {SEVERITIES.map((sev) => {
                const mttr = s.mttrMinutes.bySeverity[sev];
                const overTarget = mttr != null && mttr > SLA_TARGET_MINUTES[sev];
                return (
                  <tr key={sev}>
                    <td>
                      <Link to={incidentsLink({ status: 'resolved', severity: sev })} title={`Resolved ${sev} incidents`}>
                        <SeverityBadge severity={sev} />
                      </Link>
                    </td>
                    <td className={`right ${overTarget ? 'text-danger' : ''}`}>{formatMinutes(mttr)}</td>
                    <td className="right muted">{formatMinutes(SLA_TARGET_MINUTES[sev])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Incidents by status</h2>
          <BarList
            items={STATUSES.map((st) => ({
              label: capitalize(st),
              value: s.byStatus[st],
              color: STATUS_COLORS[st],
              to: incidentsLink({ status: st }),
            }))}
          />
        </div>

        <div className="card">
          <h2>Noisiest services</h2>
          <BarList
            items={s.topServices.map((svc) => ({
              label: svc.service,
              value: svc.total,
              hint: svc.open ? `(${svc.open} active)` : '',
              to: incidentsLink({ service: svc.service }),
            }))}
          />
        </div>
      </section>

      <section className="card">
        <h2>New incidents · last 7 days</h2>
        <div className="trend" role="img" aria-label="Incidents reported per day over the last 7 days">
          {s.trend.map((day) => (
            <div key={day.date} className="trend__col" title={`${day.date}: ${day.count}`}>
              <span className="trend__count">{day.count}</span>
              <span className="trend__bar" style={{ height: `${(day.count / maxTrend) * 100}%` }} />
              <span className="trend__label">
                {new Date(`${day.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card__header">
          <h2>Needs attention</h2>
          <Link to={incidentsLink({ active: 'true', sort: 'severity' })}>View all active →</Link>
        </div>
        {active.loading && !active.data && <Spinner />}
        <ErrorBanner message={active.error} onRetry={active.reload} />
        {active.data?.data.length === 0 && <EmptyState title="All clear">No active incidents right now.</EmptyState>}
        {active.data?.data.length > 0 && (
          <ul className="attention-list">
            {active.data.data.map((inc) => (
              <li key={inc._id}>
                <Link to={`/incidents/${inc._id}`} className="attention-item">
                  <SeverityBadge severity={inc.severity} />
                  <span className="attention-item__title">{inc.title}</span>
                  <span className="muted small">{inc.service}</span>
                  <StatusBadge status={inc.status} />
                  <SlaBadge incident={inc} />
                  <span className="muted small">open {incidentDuration(inc)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatCard({ label, value, hint, tone, to, linkTitle }) {
  const body = (
    <>
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value">{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </>
  );
  const className = `stat-card ${tone ? `stat-card--${tone}` : ''}`;
  return to ? (
    <Link to={to} className={`${className} stat-card--link`} title={linkTitle ?? `View: ${label.toLowerCase()}`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
