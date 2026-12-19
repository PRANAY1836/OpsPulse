import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../api/client.js';

const sameValues = (a, b) => a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

/**
 * Runs an async API call when `deps` change and tracks loading / error / data.
 * Ignores responses that arrive after the component re-rendered with new deps
 * (prevents an old, slow request from overwriting newer data).
 *
 * `updatedAt` is when data was last loaded successfully. If a reload() of the
 * same data fails (e.g. an auto-refresh during a network blip), the last good
 * data is kept and only `error` is set.
 *
 *   const { data, loading, error, reload, setData, updatedAt } = useApi(() => incidentApi.get(id), [id]);
 */
export function useApi(request, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null, updatedAt: null });
  const [reloadKey, setReloadKey] = useState(0);
  const lastDeps = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const isReload = lastDeps.current !== null && sameValues(lastDeps.current, deps);
    lastDeps.current = deps;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    request()
      .then((data) => !cancelled && setState({ data, loading: false, error: null, updatedAt: Date.now() }))
      .catch(
        (err) =>
          !cancelled &&
          setState((prev) => ({
            data: isReload ? prev.data : null,
            loading: false,
            error: getErrorMessage(err),
            updatedAt: isReload ? prev.updatedAt : null,
          })),
      );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls when to refetch via deps
  }, [...deps, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const setData = useCallback((data) => setState((prev) => ({ ...prev, data, updatedAt: Date.now() })), []);

  return { ...state, reload, setData };
}
