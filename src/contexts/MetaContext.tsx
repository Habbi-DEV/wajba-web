import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { Banner, Category, Commune, Lang, PublicSettings, Wilaya } from '../lib/types';
import { usePrefs } from './PrefsContext';

interface Meta {
  categories: Category[];
  banners: Banner[];
  wilayas: Wilaya[];
  communes: Commune[];
  settings: PublicSettings | null;
}
interface MetaValue extends Meta {
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const empty: Meta = { categories: [], banners: [], wilayas: [], communes: [], settings: null };
const MetaContext = createContext<MetaValue>({ ...empty, loading: true, error: null, reload: () => {} });

export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    setLoading(true);
    setError(null);
    api<Meta>('/api/public?r=meta')
      .then(setMeta)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  return <MetaContext.Provider value={{ ...meta, loading, error, reload: load }}>{children}</MetaContext.Provider>;
}

export const useMeta = () => useContext(MetaContext);

export function catName(c: Pick<Category, 'name_en' | 'name_fr' | 'name_ar'> | undefined | null, lang: Lang) {
  if (!c) return '';
  return lang === 'ar' ? c.name_ar : lang === 'fr' ? c.name_fr : c.name_en;
}

export function useWilayaName() {
  const { wilayas } = useMeta();
  const { lang } = usePrefs();
  return (id: number | null | undefined) => {
    const w = wilayas.find((x) => x.id === id);
    if (!w) return '';
    return lang === 'ar' ? w.name_ar : w.name_fr;
  };
}

export function useOrigin() {
  const { geo, wilayaId } = usePrefs();
  const { wilayas } = useMeta();
  if (geo) return geo;
  const w = wilayas.find((x) => x.id === wilayaId);
  return w ? { lat: w.lat, lng: w.lng } : { lat: 36.7538, lng: 3.0588 };
}
