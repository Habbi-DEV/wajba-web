import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const reload = useCallback(
    async (silent = false) => {
      if (!path) {
        setLoading(false);
        return;
      }
      const id = ++seq.current;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const d = await api<T>(path);
        if (id === seq.current) setData(d);
      } catch (e) {
        if (id === seq.current) setError((e as Error).message);
      } finally {
        if (id === seq.current) setLoading(false);
      }
    },
    [path]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
}
