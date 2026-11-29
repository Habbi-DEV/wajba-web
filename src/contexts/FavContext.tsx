import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface FavValue {
  ids: Set<number>;
  toggle: (offerId: number) => Promise<void>;
  refresh: () => Promise<void>;
}
const FavContext = createContext<FavValue>({ ids: new Set(), toggle: async () => {}, refresh: async () => {} });

export function FavProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<number>>(new Set());
  const nav = useNavigate();
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!user) {
      setIds(new Set());
      return;
    }
    try {
      const rows = await api<{ offer_id: number }[]>('/api/me?r=favorites');
      setIds(new Set(rows.map((r) => r.offer_id)));
    } catch {
      /* non-blocking */
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = async (offerId: number) => {
    if (!user) {
      nav(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setIds((prev) => {
      const n = new Set(prev);
      if (n.has(offerId)) n.delete(offerId);
      else n.add(offerId);
      return n;
    });
    try {
      await api('/api/me?r=favorites', { method: 'POST', body: { offer_id: offerId } });
    } catch (e) {
      toast.error((e as Error).message);
    }
    refresh();
  };

  return <FavContext.Provider value={{ ids, toggle, refresh }}>{children}</FavContext.Provider>;
}

export const useFavs = () => useContext(FavContext);
