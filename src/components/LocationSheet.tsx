import { useMemo, useState } from 'react';
import { Crosshair, Check, Search } from 'lucide-react';
import { Modal, Spinner, cx } from './ui';
import { usePrefs } from '../contexts/PrefsContext';
import { useMeta } from '../contexts/MetaContext';
import { haversine } from '../lib/format';
import type { Wilaya } from '../lib/types';

export function nearestWilaya(wilayas: Wilaya[], lat: number, lng: number) {
  let best: Wilaya | null = null;
  let d = Infinity;
  for (const w of wilayas) {
    const x = haversine(lat, lng, w.lat, w.lng);
    if (x < d) {
      d = x;
      best = w;
    }
  }
  return best;
}

export function locate(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Geolocation is not supported on this device'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error('Location permission denied')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

export default function LocationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang, wilayaId, setWilayaId, setGeo, geo } = usePrefs();
  const { wilayas } = useMeta();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const list = useMemo(() => {
    const s = q.toLowerCase().trim();
    return wilayas.filter((w) => !s || w.name_fr.toLowerCase().includes(s) || w.name_ar.includes(s) || String(w.id).padStart(2, '0').startsWith(s));
  }, [q, wilayas]);

  const useMine = async () => {
    setBusy(true);
    setErr(null);
    try {
      const p = await locate();
      setGeo(p);
      const w = nearestWilaya(wilayas, p.lat, p.lng);
      if (w) setWilayaId(w.id);
      onClose();
    } catch (e) {
      setErr(t((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('Delivery location')}>
      <button onClick={useMine} className="btn btn-primary w-full" disabled={busy}>
        {busy ? <Spinner className="size-4 text-white" /> : <Crosshair className="size-4" />}
        {t('Use my current location')}
      </button>
      {geo && <p className="mt-2 text-center text-xs text-emerald-600">{t('Precise GPS location active')}</p>}
      {err && <p className="mt-2 text-center text-xs text-red-500">{err}</p>}
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search 58 wilayas…')} className="field ps-11" />
      </div>
      <div className="mt-3 max-h-[45dvh] space-y-1 overflow-y-auto">
        {list.map((w) => (
          <button
            key={w.id}
            onClick={() => {
              setWilayaId(w.id);
              setGeo(null);
              onClose();
            }}
            className={cx(
              'flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-start text-sm transition hover:bg-zinc-100 dark:hover:bg-zinc-800',
              wilayaId === w.id && 'bg-brand-50 dark:bg-brand-500/10'
            )}
          >
            <span className="flex size-8 items-center justify-center rounded-xl bg-zinc-100 font-display text-xs font-bold dark:bg-zinc-800">{String(w.id).padStart(2, '0')}</span>
            <span className="flex-1 font-medium">{lang === 'ar' ? w.name_ar : w.name_fr}</span>
            <span className="text-xs text-zinc-400">{lang === 'ar' ? w.name_fr : w.name_ar}</span>
            {wilayaId === w.id && <Check className="size-4 text-brand-500" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}
