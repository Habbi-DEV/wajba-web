import { lazy, Suspense, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { useMeta } from '../contexts/MetaContext';
import { usePrefs } from '../contexts/PrefsContext';
import { Field, Skeleton, Spinner } from './ui';
import { locate, nearestWilaya } from './LocationSheet';

const MapPicker = lazy(() => import('./MapPicker'));

export interface AddressValue {
  wilaya_id: number;
  commune: string;
  address: string;
  lat: number | null;
  lng: number | null;
}

export default function AddressFields({ value, onChange, errors = {}, restaurantPin }: { value: AddressValue; onChange: (v: AddressValue) => void; errors?: Record<string, string>; restaurantPin?: { lat: number; lng: number } | null }) {
  const { t, lang } = usePrefs();
  const { wilayas, communes } = useMeta();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const w = wilayas.find((x) => x.id === Number(value.wilaya_id));
  const center = value.lat != null && value.lng != null ? { lat: value.lat, lng: value.lng } : w ? { lat: w.lat, lng: w.lng } : { lat: 36.7538, lng: 3.0588 };
  const list = communes.filter((c) => c.wilaya_id === Number(value.wilaya_id));
  const dlId = `communes-${value.wilaya_id}`;

  const mine = async () => {
    setBusy(true);
    setErr(null);
    try {
      const p = await locate();
      const nw = nearestWilaya(wilayas, p.lat, p.lng);
      onChange({ ...value, lat: p.lat, lng: p.lng, wilaya_id: nw?.id ?? value.wilaya_id });
    } catch (e) {
      setErr(t((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Wilaya')} error={errors.wilaya_id}>
          <select className="field" value={value.wilaya_id} onChange={(e) => onChange({ ...value, wilaya_id: Number(e.target.value), commune: '', lat: null, lng: null })}>
            {wilayas.map((x) => (
              <option key={x.id} value={x.id}>
                {String(x.id).padStart(2, '0')} — {lang === 'ar' ? x.name_ar : x.name_fr}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Commune')} error={errors.commune}>
          <input className="field" list={dlId} value={value.commune} onChange={(e) => onChange({ ...value, commune: e.target.value })} placeholder={t('e.g. Hydra')} />
          <datalist id={dlId}>
            {list.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field label={t('Street address')} error={errors.address}>
        <input className="field" value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} placeholder={t('Building, street, landmark')} />
      </Field>
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="label mb-0">{t('Pin your exact location')}</span>
          <button type="button" onClick={mine} className="btn btn-ghost btn-sm" disabled={busy}>
            {busy ? <Spinner className="size-3.5" /> : <Crosshair className="size-3.5" />} {t('Use my location')}
          </button>
        </div>
        <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
          <MapPicker value={value.lat != null && value.lng != null ? { lat: value.lat, lng: value.lng } : null} center={center} onChange={(p) => onChange({ ...value, lat: p.lat, lng: p.lng })} secondary={restaurantPin} />
        </Suspense>
        <p className="mt-1 text-[11px] text-zinc-400">
          {value.lat != null ? `${value.lat.toFixed(5)}, ${value.lng?.toFixed(5)} · ` : ''}
          {t('Tap the map or drag the pin. Optional but helps the Livreur find you.')}
        </p>
        {err && <p className="text-xs text-red-500">{err}</p>}
      </div>
    </div>
  );
}
