import { Link } from 'react-router-dom';
import { incidentApi, statsApi } from '../api/endpoints.js';
import { SeverityBadge, StatusBadge } from '../components/Badges.jsx';
import BarList from '../components/BarList.jsx';
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback.jsx';
import { SEVERITIES, STATUSES } from '../constants/incident.js';
import { useApi } from '../hooks/useApi.js';
import { capitalize, formatMinutes, incidentDuration } from '../utils/format.js';

const SEVERITY_COLORS = { SEV1: '#dc2626', SEV2: '#ea580c', SEV3: '#ca8a04', SEV4: '#64748b' };
const STATUS_COLORS = { open: '#dc2626', investigating: '#ea580c', monitoring: '#2563eb', resolved: '#16a34a' };

export default function DashboardPage() {
  const stats = useApi(() => statsApi.summary(), []);
  const active = useApi(() => incidentApi.list({ active: true, sort: 'severity', limit: 5 }), []);

  if (stats.loading && !stats.data) return <Spinner />;
  if (stats.error) return <ErrorBanner message={stats.error} onRetry={stats.reload} />;

  const s = stats.data;
  const maxTrend = Math.max(...s.trend.map((d) => d.count), 1);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Live overview of incidents across your services.</p>
        </div>
      </div>

      <section className="stat-grid">
        <StatCard label="Active incidents" value={s.totals.active} tone={s.totals.active ? 'warn' : 'ok'} />
        <StatCard
          label="Active SEV1"
          value={s.openBySeverity.SEV1}
          tone={s.openBySeverity.SEV1 ? 'danger' : 'ok'}
        />
        <StatCard label="Mean time to resolve" value={formatMinutes(s.mttrMinutes.overall)} hint="across resolved incidents" />
        <StatCard label="Resolved (all time)" value={s.totals.resolved} hint={`of ${s.totals.total} reported`} />
      </section>

      <section className="grid-2">
        <div className="card">
          <h2>Active by severity</h2>
          <BarList
            emptyText="No active incidents 🎉"
            items={SEVERITIES.map((sev) => ({ label: sev, value: s.openBySeverity[sev], color: SEVERITY_COLORS[sev] }))}
          />
        </div>

        <div className="card">
          <h2>MTTR by severity</h2>
          <table className="mini-table">
            <tbody>
              {SEVERITIES.map((sev) => (
                <tr key={sev}>
                  <td>
                    <SeverityBadge severity={sev} />
                  </td>
                  <td className="right">{formatMinutes(s.mttrMinutes.bySeverity[sev])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Incidents by status</h2>
          <BarList
            items={STATUSES.map((st) => ({ label: capitalize(st), value: s.byStatus[st], color: STATUS_COLORS[st] }))}
          />
        </div>

        <div className="card">
          <h2>Noisiest services</h2>
          <BarList
            items={s.topServices.map((svc) => ({
              label: svc.service,
              value: svc.total,
              hint: svc.open ? `(${svc.open} active)` : '',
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
          <Link to="/incidents?active=true&sort=severity">View all active →</Link>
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

function StatCard({ label, value, hint, tone }) {
  return (
    <div className={`stat-card ${tone ? `stat-card--${tone}` : ''}`}>
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value">{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}
