import { capitalize } from '../utils/format.js';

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
