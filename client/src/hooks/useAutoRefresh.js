import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'opspulse_auto_refresh';

/**
 * Calls `refresh` every `intervalMs` while enabled.
 * - The on/off choice is remembered in localStorage (shared by all pages).
 * - Skips ticks while the browser tab is hidden, and refreshes once when it
 *   becomes visible again, so a background tab doesn't keep hitting the API.
 */
export function useAutoRefresh(refresh, intervalMs = 30_000) {
  const [enabled, setEnabledState] = useState(() => localStorage.getItem(STORAGE_KEY) !== 'off');

  const setEnabled = useCallback((value) => {
    localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
    setEnabledState(value);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, intervalMs);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refresh, intervalMs]);

  return { enabled, setEnabled };
}
