import { capitalize, formatDateTime, timeAgo } from '../utils/format.js';

function describe(entry) {
  switch (entry.type) {
    case 'created':
      return 'reported the incident';
    case 'status_change':
      return (
        <>
          changed status from <strong>{capitalize(entry.from)}</strong> to <strong>{capitalize(entry.to)}</strong>
        </>
      );
    case 'updated':
      return 'edited the incident';
    default:
      return 'added a note';
  }
}

/** Newest entry first. */
export default function Timeline({ entries }) {
  const sorted = [...entries].reverse();
  return (
    <ol className="timeline">
      {sorted.map((entry) => (
        <li key={entry._id} className={`timeline__item timeline__item--${entry.type}`}>
          <div className="timeline__meta">
            <strong>{entry.author?.name ?? 'Deleted user'}</strong> {describe(entry)}
            <time className="muted small" dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
              {' · '}
              {timeAgo(entry.createdAt)}
            </time>
          </div>
          {entry.message && entry.type !== 'created' && <p className="timeline__message pre-wrap">{entry.message}</p>}
        </li>
      ))}
    </ol>
  );
}
