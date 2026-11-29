import { lazy, Suspense, useState } from 'react';
import { Plus, Pencil, Trash2, Store, MapPin, UtensilsCrossed, X, ShieldCheck } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { catName, useMeta, useWilayaName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { isValidPhone, money } from '../../lib/format';
import type { Product, Restaurant, Zone } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import ImageUpload from '../../components/ImageUpload';
import { Badge, Empty, ErrorState, Field, Modal, Skeleton, Spinner, Toggle } from '../../components/ui';

const MapPicker = lazy(() => import('../../components/MapPicker'));

const emptyForm = {
  id: 0,
  name: '',
  description: '',
  phone: '',
  wilaya_id: 16,
  commune: '',
  address: '',
  lat: null as number | null,
  lng: null as number | null,
  delivery_radius_km: 10,
  logo_url: '',
  cover_url: '',
  rc_number: '',
  opening_hours: '11:00 – 23:00',
  zones: [] as Zone[],
  authorized: false,
};

export default function LivreurRestaurants() {
  const { t, lang } = usePrefs();
  const { wilayas, communes, categories } = useMeta();
  const wName = useWilayaName();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Restaurant[]>('/api/livreur?r=restaurants');
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [menuOf, setMenuOf] = useState<Restaurant | null>(null);
  const [prod, setProd] = useState({ id: 0, name: '', price: '', description: '', category_id: '' });
  const [zoneW, setZoneW] = useState(16);
  const [zoneFee, setZoneFee] = useState(0);

  const open = (r?: Restaurant) => {
    setErrs({});
    setForm(
      r
        ? {
            ...emptyForm,
            ...r,
            description: r.description || '',
            phone: r.phone || '',
            logo_url: r.logo_url || '',
            cover_url: r.cover_url || '',
            rc_number: r.rc_number || '',
            opening_hours: r.opening_hours || '',
            zones: (r.delivery_zones || []).map((z) => ({ wilaya_id: z.wilaya_id, extra_fee: z.extra_fee })),
            authorized: true,
          }
        : { ...emptyForm }
    );
  };

  const save = async () => {
    if (!form) return;
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = t('Restaurant name is required');
    if (!isValidPhone(form.phone)) e.phone = t('Enter a valid Algerian mobile number (05/06/07…)');
    if (!form.commune.trim()) e.commune = t('Commune is required');
    if (form.address.trim().length < 5) e.address = t('Please enter a complete address');
    if (form.rc_number.trim().length < 5) e.rc_number = t('Commercial register number is required');
    if (!form.id && !form.authorized) e.authorized = t('You must confirm your authorization');
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api('/api/livreur?r=restaurants', { method: form.id ? 'PUT' : 'POST', body: form });
      toast.success(form.id ? t('Restaurant updated') : t('Restaurant submitted for authorization'));
      setForm(null);
      reload(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (r: Restaurant) => {
    try {
      await api('/api/livreur?r=restaurants', { method: 'PUT', body: { id: r.id, toggle_active: !r.active } });
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const del = async (r: Restaurant) => {
    if (!window.confirm(t('Delete {n} and all its offers?', { n: r.name }))) return;
    try {
      await api(`/api/livreur?r=restaurants&id=${r.id}`, { method: 'DELETE' });
      toast.success(t('Deleted'));
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const saveProduct = async () => {
    if (!menuOf) return;
    if (!prod.name.trim() || !Number(prod.price)) return toast.error(t('Name and price are required'));
    try {
      await api('/api/livreur?r=products', { method: prod.id ? 'PUT' : 'POST', body: { ...prod, restaurant_id: menuOf.id, price: Number(prod.price), category_id: prod.category_id || null } });
      setProd({ id: 0, name: '', price: '', description: '', category_id: '' });
      const list = await api<Restaurant[]>('/api/livreur?r=restaurants');
      setMenuOf(list.find((x) => x.id === menuOf.id) || null);
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const delProduct = async (p: Product) => {
    await api(`/api/livreur?r=products&id=${p.id}`, { method: 'DELETE' });
    setMenuOf((m) => (m ? { ...m, products: (m.products || []).filter((x) => x.id !== p.id) } : m));
    reload(true);
  };

  const w = form ? wilayas.find((x) => x.id === Number(form.wilaya_id)) : null;

  return (
    <div>
      <PageHead
        title={t('Restaurants')}
        sub={t('Manage locations, menus and delivery zones')}
        action={
          <button className="btn btn-primary" onClick={() => open()}>
            <Plus className="size-4" /> {t('Add restaurant')}
          </button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72 rounded-3xl" />
          ))}
        </div>
      ) : data && data.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((r) => (
            <div key={r.id} className="card overflow-hidden">
              <div className="relative h-32 bg-zinc-100 dark:bg-zinc-800">
                {r.cover_url && <img src={r.cover_url} alt="" className="size-full object-cover" />}
                <div className="absolute start-3 top-3 flex gap-1.5">
                  <Badge tone={r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : 'red'}>{t(r.status === 'approved' ? 'Authorized' : r.status === 'pending' ? 'Awaiting authorization' : 'Rejected')}</Badge>
                  {r.sponsored && <Badge tone="brand">{t('Sponsored')}</Badge>}
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-center gap-3">
                  <img src={r.logo_url || '/favicon.svg'} alt="" className="-mt-10 size-14 rounded-2xl border-4 border-white object-cover dark:border-zinc-900" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display font-semibold">{r.name}</h3>
                    <p className="flex items-center gap-1 truncate text-xs text-zinc-500">
                      <MapPin className="size-3" /> {r.commune}, {wName(r.wilaya_id)}
                    </p>
                  </div>
                  <Toggle checked={r.active} onChange={() => toggle(r)} label={t('Active')} />
                </div>
                {r.status === 'rejected' && r.admin_note && <p className="mt-3 rounded-xl bg-red-50 p-2 text-xs text-red-600 dark:bg-red-500/10">{r.admin_note}</p>}
                <div className="mt-3 flex flex-wrap gap-1">
                  <Badge>{t('{k} km radius', { k: r.delivery_radius_km })}</Badge>
                  <Badge>{t('{n} menu items', { n: r.products?.length ?? 0 })}</Badge>
                  <Badge>{t('{n} zones', { n: r.delivery_zones?.length ?? 0 })}</Badge>
                </div>
                <div className="mt-4 flex gap-2">
                  <button className="btn btn-ghost btn-sm flex-1" onClick={() => open(r)}>
                    <Pencil className="size-3.5" /> {t('Edit')}
                  </button>
                  <button className="btn btn-ghost btn-sm flex-1" onClick={() => setMenuOf(r)}>
                    <UtensilsCrossed className="size-3.5" /> {t('Menu')}
                  </button>
                  <button className="icon-btn btn-danger size-9" onClick={() => del(r)} aria-label={t('Delete')}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={Store} title={t('No restaurants yet')} text={t('Restaurants must be authorized by an admin before their offers go live.')} action={<button className="btn btn-primary" onClick={() => open()}>{t('Add restaurant')}</button>} />
      )}

      {/* Restaurant form */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? t('Edit restaurant') : t('Add restaurant')} wide>
        {form && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
              <ImageUpload label={t('Logo')} value={form.logo_url} onChange={(v) => setForm({ ...form, logo_url: v })} className="aspect-square" />
              <ImageUpload label={t('Cover photo')} value={form.cover_url} onChange={(v) => setForm({ ...form, cover_url: v })} className="aspect-[3/1] sm:aspect-auto sm:h-[120px]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Restaurant name')} error={errs.name}>
                <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label={t('Phone')} error={errs.phone}>
                <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" inputMode="tel" />
              </Field>
            </div>
            <Field label={t('Description')}>
              <textarea className="field h-20 py-3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={600} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t('Wilaya')}>
                <select className="field" value={form.wilaya_id} onChange={(e) => setForm({ ...form, wilaya_id: Number(e.target.value), lat: null, lng: null })}>
                  {wilayas.map((x) => (
                    <option key={x.id} value={x.id}>
                      {String(x.id).padStart(2, '0')} — {lang === 'ar' ? x.name_ar : x.name_fr}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Commune')} error={errs.commune}>
                <input className="field" list="rest-communes" value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} />
                <datalist id="rest-communes">
                  {communes
                    .filter((c) => c.wilaya_id === Number(form.wilaya_id))
                    .map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                </datalist>
              </Field>
              <Field label={t('Opening hours')}>
                <input className="field" value={form.opening_hours} onChange={(e) => setForm({ ...form, opening_hours: e.target.value })} />
              </Field>
            </div>
            <Field label={t('Street address')} error={errs.address}>
              <input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
            <div>
              <span className="label">{t('Restaurant location (tap the map)')}</span>
              <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
                <MapPicker
                  value={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null}
                  center={w ? { lat: w.lat, lng: w.lng } : { lat: 36.75, lng: 3.06 }}
                  onChange={(p) => setForm({ ...form, lat: p.lat, lng: p.lng })}
                />
              </Suspense>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Delivery radius (km)')}>
                <input className="field" type="number" min={1} max={100} value={form.delivery_radius_km} onChange={(e) => setForm({ ...form, delivery_radius_km: Number(e.target.value) })} />
              </Field>
              <Field label={t('Commercial register (RC) number')} error={errs.rc_number}>
                <input className="field" value={form.rc_number} onChange={(e) => setForm({ ...form, rc_number: e.target.value })} dir="ltr" placeholder="16/00-1234567B21" />
              </Field>
            </div>
            <div>
              <span className="label">{t('Delivery zones (wilayas served + surcharge)')}</span>
              <div className="flex flex-wrap gap-1.5">
                {form.zones.map((z) => (
                  <span key={z.wilaya_id} className="chip h-8 gap-1">
                    {wName(z.wilaya_id)} {z.extra_fee ? `+${money(z.extra_fee, lang)}` : ''}
                    <button onClick={() => setForm({ ...form, zones: form.zones.filter((x) => x.wilaya_id !== z.wilaya_id) })} aria-label={t('Remove')}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {!form.zones.length && <span className="text-xs text-zinc-400">{t('No zones: delivers to any wilaya within the radius.')}</span>}
              </div>
              <div className="mt-2 flex gap-2">
                <select className="field h-10 flex-1" value={zoneW} onChange={(e) => setZoneW(Number(e.target.value))}>
                  {wilayas.map((x) => (
                    <option key={x.id} value={x.id}>
                      {lang === 'ar' ? x.name_ar : x.name_fr}
                    </option>
                  ))}
                </select>
                <input className="field h-10 w-28" type="number" min={0} value={zoneFee} onChange={(e) => setZoneFee(Number(e.target.value))} aria-label={t('Surcharge')} />
                <button type="button" className="btn btn-ghost h-10" onClick={() => setForm({ ...form, zones: [...form.zones.filter((x) => x.wilaya_id !== zoneW), { wilaya_id: zoneW, extra_fee: zoneFee }] })}>
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
            {!form.id && (
              <label className="flex items-start gap-3 rounded-2xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800">
                <input type="checkbox" className="mt-0.5 size-4" checked={form.authorized} onChange={(e) => setForm({ ...form, authorized: e.target.checked })} />
                <span>
                  <ShieldCheck className="me-1 inline size-4 text-brand-500" />
                  {t('I confirm I am the owner or have written authorization from this restaurant to publish its offers. An admin will verify before activation.')}
                  {errs.authorized && <span className="block text-xs text-red-500">{errs.authorized}</span>}
                </span>
              </label>
            )}
            <button className="btn btn-primary w-full" onClick={save} disabled={busy}>
              {busy && <Spinner className="size-4 text-white" />} {form.id ? t('Save changes') : t('Submit for authorization')}
            </button>
          </div>
        )}
      </Modal>

      {/* Menu manager */}
      <Modal open={!!menuOf} onClose={() => setMenuOf(null)} title={`${t('Menu')} — ${menuOf?.name ?? ''}`}>
        {menuOf && (
          <div className="space-y-4">
            <div className="space-y-2">
              {(menuOf.products || []).map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-800">
                  <span className="flex-1 text-sm font-medium">{p.name}</span>
                  <span className="text-sm font-semibold">{money(p.price, lang)}</span>
                  <button className="icon-btn btn-ghost size-8" onClick={() => setProd({ id: p.id, name: p.name, price: String(p.price), description: p.description || '', category_id: p.category_id ? String(p.category_id) : '' })} aria-label={t('Edit')}>
                    <Pencil className="size-3.5" />
                  </button>
                  <button className="icon-btn btn-danger size-8" onClick={() => delProduct(p)} aria-label={t('Delete')}>
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              {!menuOf.products?.length && <p className="text-sm text-zinc-500">{t('No menu items yet.')}</p>}
            </div>
            <div className="space-y-2 rounded-2xl border border-dashed border-zinc-300 p-3 dark:border-zinc-700">
              <p className="text-xs font-semibold text-zinc-500">{prod.id ? t('Edit item') : t('New menu item')}</p>
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <input className="field h-10" placeholder={t('Name')} value={prod.name} onChange={(e) => setProd({ ...prod, name: e.target.value })} />
                <input className="field h-10" type="number" placeholder={t('Price')} value={prod.price} onChange={(e) => setProd({ ...prod, price: e.target.value })} />
              </div>
              <select className="field h-10" value={prod.category_id} onChange={(e) => setProd({ ...prod, category_id: e.target.value })}>
                <option value="">{t('Category')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {catName(c, lang)}
                  </option>
                ))}
              </select>
              <button className="btn btn-primary btn-sm w-full" onClick={saveProduct}>
                {prod.id ? t('Save changes') : t('Add item')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
