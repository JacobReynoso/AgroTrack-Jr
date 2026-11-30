import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Ejecuta una consulta a la API y, si se indica, la repite cada `intervalMs`.
 * Devuelve { data, loading, error, refresh, lastUpdate }.
 */
export default function useApi(fetcher, deps = [], intervalMs = null) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await fetcherRef.current();
      setData(result);
      setError(null);
      setLastUpdate(new Date());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    load();
    if (!intervalMs) return undefined;
    const timer = setInterval(() => load(true), intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, intervalMs]);

  return { data, loading, error, refresh: () => load(), lastUpdate, setData };
}
