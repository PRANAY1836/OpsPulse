import { useEffect, useState } from 'react';
import { formatUpdatedAgo } from '../utils/format.js';

const TICK_MS = 5000;

/**
 * "Updated 25s ago · [x] Auto-refresh 30s · [Refresh]"
 * The label re-renders every few seconds so the age stays accurate.
 */
export default function RefreshControls({ updatedAt, loading, onRefresh, autoRefresh, onToggleAutoRefresh }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // Never show "in the future" if data arrived between two ticks.
  const label = loading ? 'Refreshing…' : `Updated ${formatUpdatedAgo(updatedAt, Math.max(now, updatedAt ?? 0))}`;

  return (
    <div className="refresh-controls">
      <span className="muted small" aria-live="polite">
        {label}
      </span>
      <label className="checkbox small">
        <input type="checkbox" checked={autoRefresh} onChange={(e) => onToggleAutoRefresh(e.target.checked)} />
        Auto-refresh 30s
      </label>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onRefresh} disabled={loading}>
        ↻ Refresh
      </button>
    </div>
  );
}
