const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 95 -> "1h 35m", 3000 -> "2d 2h", 0 -> "<1m", null -> "—" */
export function formatMinutes(minutes) {
  if (minutes == null) return '—';
  return formatDuration(minutes * MINUTE);
}

export function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return '—';
  if (ms < MINUTE) return '<1m';
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

/** "5m ago", "3h ago", "2d ago" */
export function timeAgo(date, now = Date.now()) {
  const diff = now - new Date(date).getTime();
  if (diff < MINUTE) return 'just now';
  return `${formatDuration(diff).split(' ')[0]} ago`;
}

/** For "Updated … ago" labels: "just now", "25s ago", "3m ago", "2h ago". */
export function formatUpdatedAgo(timestamp, now = Date.now()) {
  if (timestamp == null) return 'never';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  return timeAgo(timestamp, now);
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** Time an incident has been open, or took to resolve. */
export function incidentDuration(incident, now = Date.now()) {
  const end = incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now;
  return formatDuration(end - new Date(incident.createdAt).getTime());
}

export function capitalize(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}
