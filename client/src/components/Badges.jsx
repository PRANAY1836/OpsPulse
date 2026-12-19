import { capitalize } from '../utils/format.js';
import { describeSla } from '../utils/sla.js';

export function SeverityBadge({ severity }) {
  return <span className={`badge badge--${severity.toLowerCase()}`}>{severity}</span>;
}

export function StatusBadge({ status }) {
  return (
    <span className={`status status--${status}`}>
      <span className="status__dot" aria-hidden="true" />
      {capitalize(status)}
    </span>
  );
}

/** SLA Met / Within SLA / SLA At Risk / SLA Breached, with an explanation on hover. */
export function SlaBadge({ incident }) {
  const sla = describeSla(incident);
  if (!sla) return null;
  return (
    <span className={`sla-badge sla-badge--${sla.tone}`} title={sla.detail}>
      {sla.label}
    </span>
  );
}
