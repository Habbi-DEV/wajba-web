import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { translate } from '../lib/i18n';
import type { Lang } from '../lib/types';

export interface Geo { lat: number; lng: number }

interface PrefsValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  dark: boolean;
  setDark: (d: boolean) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  wilayaId: number;
  setWilayaId: (id: number) => void;
  geo: Geo | null;
  setGeo: (g: Geo | null) => void;
}

const PrefsContext = createContext<PrefsValue>(null as unknown as PrefsValue);

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`wajba.${key}`);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(`wajba.${key}`, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => read<Lang>('lang', 'fr'));
  const [dark, setDark] = useState<boolean>(() => read<boolean>('dark', window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false));
  const [wilayaId, setWilayaId] = useState<number>(() => read<number>('wilaya', 16));
  const [geo, setGeo] = useState<Geo | null>(() => read<Geo | null>('geo', null));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    write('lang', lang);
  }, [lang]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    write('dark', dark);
  }, [dark]);
  useEffect(() => write('wilaya', wilayaId), [wilayaId]);
  useEffect(() => write('geo', geo), [geo]);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);

  return (
    <PrefsContext.Provider value={{ lang, setLang, dark, setDark, t, wilayaId, setWilayaId, geo, setGeo }}>{children}</PrefsContext.Provider>
  );
}

export const usePrefs = () => useContext(PrefsContext);
