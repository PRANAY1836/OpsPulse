import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client.js';

/**
 * Runs an async API call when `deps` change and tracks loading / error / data.
 * Ignores responses that arrive after the component re-rendered with new deps
 * (prevents an old, slow request from overwriting newer data).
 *
 *   const { data, loading, error, reload, setData } = useApi(() => incidentApi.get(id), [id]);
 */
export function useApi(request, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    request()
      .then((data) => !cancelled && setState({ data, loading: false, error: null }))
      .catch((err) => !cancelled && setState({ data: null, loading: false, error: getErrorMessage(err) }));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls when to refetch via deps
  }, [...deps, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const setData = useCallback((data) => setState((prev) => ({ ...prev, data })), []);

  return { ...state, reload, setData };
}
