import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Tag, Minus, Sparkles, Eye, ShoppingCart, X } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { catName, useMeta } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { discountPct, money, toLocalInput } from '../../lib/format';
import type { Extra, Offer, Restaurant } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import ImageUpload from '../../components/ImageUpload';
import { Badge, Empty, ErrorState, Field, Modal, Skeleton, Spinner, Toggle, cx } from '../../components/ui';

interface FormState {
  id: number;
  restaurant_id: string;
  category_id: string;
  product_id: string;
  title: string;
  description: string;
  image_url: string;
  images: string[];
  original_price: string;
  offer_price: string;
  delivery_fee: string;
  prep_minutes: string;
  max_qty: string;
  stock: string;
  starts_at: string;
  ends_at: string;
  active: boolean;
  featured_request: boolean;
  extras: Extra[];
}

const blank: FormState = {
  id: 0,
  restaurant_id: '',
  category_id: '',
  product_id: '',
  title: '',
  description: '',
  image_url: '',
  images: [],
  original_price: '',
  offer_price: '',
  delivery_fee: '150',
  prep_minutes: '25',
  max_qty: '5',
  stock: '50',
  starts_at: '',
  ends_at: '',
  active: true,
  featured_request: false,
  extras: [],
};

export default function LivreurOffers() {
  const { t, lang } = usePrefs();
  const { profile } = useAuth();
  const { categories, settings } = useMeta();
  const toast = useToast();
  const offersQ = useApi<Offer[]>('/api/livreur?r=offers');
  const restQ = useApi<Restaurant[]>('/api/livreur?r=restaurants');
  const [form, setForm] = useState<FormState | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'live' | 'inactive' | 'pending'>('all');
  const [restFilter, setRestFilter] = useState('');

  const restaurants = restQ.data ?? [];
  const rate = profile?.plan === 'pro' ? settings?.pro_commission_pct ?? 6 : settings?.commission_pct ?? 10;

  const list = useMemo(
    () =>
      (offersQ.data ?? []).filter((o) => {
        if (restFilter && o.restaurant_id !== Number(restFilter)) return false;
        if (filter === 'live') return o.active && o.moderation === 'approved';
        if (filter === 'inactive') return !o.active;
        if (filter === 'pending') return o.moderation !== 'approved';
        return true;
      }),
    [offersQ.data, filter, restFilter]
  );

  const open = (o?: Offer) => {
    setErrs({});
    if (!o) return setForm({ ...blank, restaurant_id: restaurants[0] ? String(restaurants[0].id) : '', category_id: categories[0] ? String(categories[0].id) : '' });
    setForm({
      id: o.id,
      restaurant_id: String(o.restaurant_id),
      category_id: String(o.category_id),
      product_id: o.product_id ? String(o.product_id) : '',
      title: o.title,
      description: o.description || '',
      image_url: o.image_url,
      images: (o.offer_images || []).sort((a, b) => a.sort - b.sort).map((x) => x.url),
      original_price: String(o.original_price),
      offer_price: String(o.offer_price),
      delivery_fee: String(o.delivery_fee),
      prep_minutes: String(o.prep_minutes),
      max_qty: String(o.max_qty),
      stock: String(o.stock),
      starts_at: toLocalInput(o.starts_at),
      ends_at: toLocalInput(o.ends_at),
      active: o.active,
      featured_request: o.featured_request,
      extras: o.extras || [],
    });
  };

  const orig = Number(form?.original_price) || 0;
  const price = Number(form?.offer_price) || 0;
  const fee = Number(form?.delivery_fee) || 0;
  const commission = Math.round((price * rate) / 100);

  const save = async () => {
    if (!form) return;
    const e: Record<string, string> = {};
    if (!form.restaurant_id) e.restaurant_id = t('Select a restaurant');
    if (form.title.trim().length < 3) e.title = t('Title is required (3+ characters)');
    if (!form.image_url) e.image_url = t('Please upload a food image');
    if (orig < 50) e.original_price = t('Enter the original price');
    if (price < 10) e.offer_price = t('Enter the offer price');
    else if (price > orig) e.offer_price = t('Offer price cannot exceed the original price');
    if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) e.ends_at = t('Expiration must be after the start date');
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api('/api/livreur?r=offers', {
        method: form.id ? 'PUT' : 'POST',
        body: {
          ...form,
          starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
          ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
          product_id: form.product_id || null,
        },
      });
      toast.success(form.id ? t('Offer updated') : t('Offer published'));
      setForm(null);
      offersQ.reload(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const quick = async (o: Offer, patch: Record<string, unknown>) => {
    offersQ.setData((d) => (d ? d.map((x) => (x.id === o.id ? ({ ...x, ...patch } as Offer) : x)) : d));
    try {
      await api('/api/livreur?r=offers', { method: 'PUT', body: { id: o.id, quick: true, ...patch } });
    } catch (e) {
      toast.error((e as Error).message);
      offersQ.reload(true);
    }
  };
  const del = async (o: Offer) => {
    if (!window.confirm(t('Delete "{n}"?', { n: o.title }))) return;
    try {
      await api(`/api/livreur?r=offers&id=${o.id}`, { method: 'DELETE' });
      offersQ.reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const products = restaurants.find((r) => r.id === Number(form?.restaurant_id))?.products ?? [];

  return (
    <div>
      <PageHead
        title={t('Offers')}
        sub={t('Create promotions, manage stock and availability')}
        action={
          <button className="btn btn-primary" onClick={() => open()} disabled={!restaurants.length}>
            <Plus className="size-4" /> {t('New offer')}
          </button>
        }
      />
      {!restQ.loading && !restaurants.length && <p className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('Add a restaurant first to create offers.')}</p>}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(['all', 'live', 'inactive', 'pending'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cx('chip', filter === f && 'chip-active')}>
            {t(f === 'all' ? 'All' : f === 'live' ? 'Live' : f === 'inactive' ? 'Inactive' : 'Moderation')}
          </button>
        ))}
        <select className="field ms-auto h-9 w-auto rounded-full text-xs" value={restFilter} onChange={(e) => setRestFilter(e.target.value)}>
          <option value="">{t('All restaurants')}</option>
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {offersQ.error ? (
        <ErrorState message={offersQ.error} onRetry={() => offersQ.reload()} />
      ) : offersQ.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-80 rounded-3xl" />
          ))}
        </div>
      ) : list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => (
            <div key={o.id} className={cx('card overflow-hidden', !o.active && 'opacity-70')}>
              <div className="relative aspect-[16/9] bg-zinc-100 dark:bg-zinc-800">
                <img src={o.image_url} alt="" className="size-full object-cover" />
                <span className="absolute start-3 top-3 rounded-xl bg-brand-500 px-2 py-0.5 font-display text-sm font-bold text-white">-{o.discount_pct}%</span>
                <div className="absolute end-3 top-3 flex gap-1">
                  {o.moderation !== 'approved' && <Badge tone={o.moderation === 'pending' ? 'amber' : 'red'}>{t(o.moderation === 'pending' ? 'In review' : 'Rejected')}</Badge>}
                  {o.featured && (
                    <Badge tone="brand">
                      <Sparkles className="size-3" /> {t('Featured')}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="p-4">
                <p className="text-xs text-zinc-500">
                  {o.restaurants?.name} · {o.categories?.icon} {catName(o.categories, lang)}
                </p>
                <h3 className="mt-0.5 line-clamp-1 font-display font-semibold">{o.title}</h3>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display font-bold text-brand-600">{money(o.offer_price, lang)}</span>
                  <span className="text-xs text-zinc-400 line-through">{money(o.original_price, lang)}</span>
                  <span className="ms-auto flex items-center gap-2 text-[11px] text-zinc-500">
                    <Eye className="size-3" /> {o.views} <ShoppingCart className="size-3" /> {o.orders_count}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-zinc-50 p-2 dark:bg-zinc-800">
                  <span className="ps-1 text-xs font-semibold">{t('Stock')}</span>
                  <div className="flex items-center gap-2">
                    <button className="icon-btn size-7 bg-white dark:bg-zinc-900" onClick={() => quick(o, { stock: Math.max(0, o.stock - 1) })} aria-label={t('Decrease')}>
                      <Minus className="size-3" />
                    </button>
                    <span className={cx('w-8 text-center text-sm font-bold', o.stock === 0 && 'text-red-500')}>{o.stock}</span>
                    <button className="icon-btn size-7 bg-white dark:bg-zinc-900" onClick={() => quick(o, { stock: o.stock + 1 })} aria-label={t('Increase')}>
                      <Plus className="size-3" />
                    </button>
                    <button className="btn btn-ghost h-7 rounded-lg px-2 text-[11px]" onClick={() => quick(o, { stock: o.stock + 10 })}>
                      +10
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Toggle checked={o.active} onChange={(v) => quick(o, { active: v })} label={t('Active')} />
                  <span className="text-xs font-medium">{o.active ? t('Active') : t('Inactive')}</span>
                  <button className="btn btn-ghost btn-sm ms-auto" onClick={() => open(o)}>
                    <Pencil className="size-3.5" /> {t('Edit')}
                  </button>
                  <button className="icon-btn btn-danger size-9" onClick={() => del(o)} aria-label={t('Delete')}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={Tag} title={t('No offers here')} />
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? t('Edit offer') : t('New offer')} wide>
        {form && (
          <div className="grid gap-5 md:grid-cols-[1fr_260px]">
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('Restaurant')} error={errs.restaurant_id}>
                  <select className="field" value={form.restaurant_id} onChange={(e) => setForm({ ...form, restaurant_id: e.target.value, product_id: '' })}>
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} {r.status !== 'approved' ? `(${t('Awaiting authorization')})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('Category')}>
                  <select className="field" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {catName(c, lang)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {products.length > 0 && (
                <Field label={t('Based on menu item (optional)')}>
                  <select
                    className="field"
                    value={form.product_id}
                    onChange={(e) => {
                      const p = products.find((x) => x.id === Number(e.target.value));
                      setForm({ ...form, product_id: e.target.value, ...(p ? { title: form.title || p.name, original_price: String(p.price), category_id: p.category_id ? String(p.category_id) : form.category_id } : {}) });
                    }}
                  >
                    <option value="">—</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {money(p.price, lang)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label={t('Offer title')} error={errs.title}>
                <input className="field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={100} />
              </Field>
              <Field label={t('Description')}>
                <textarea className="field h-20 py-3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1000} />
              </Field>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label={t('Original price')} error={errs.original_price}>
                  <input className="field" type="number" min={0} value={form.original_price} onChange={(e) => setForm({ ...form, original_price: e.target.value })} />
                </Field>
                <Field label={t('Offer price')} error={errs.offer_price}>
                  <input className="field" type="number" min={0} value={form.offer_price} onChange={(e) => setForm({ ...form, offer_price: e.target.value })} />
                </Field>
                <Field label={t('Delivery fee')}>
                  <input className="field" type="number" min={0} value={form.delivery_fee} onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })} />
                </Field>
                <Field label={t('Prep time (min)')}>
                  <input className="field" type="number" min={5} value={form.prep_minutes} onChange={(e) => setForm({ ...form, prep_minutes: e.target.value })} />
                </Field>
                <Field label={t('Max per order')}>
                  <input className="field" type="number" min={1} max={50} value={form.max_qty} onChange={(e) => setForm({ ...form, max_qty: e.target.value })} />
                </Field>
                <Field label={t('Stock')}>
                  <input className="field" type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
                </Field>
                <Field label={t('Starts')} className="col-span-2 sm:col-span-1">
                  <input className="field px-2 text-xs" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
                </Field>
                <Field label={t('Expires')} error={errs.ends_at} className="col-span-2 sm:col-span-1">
                  <input className="field px-2 text-xs" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
                </Field>
              </div>

              <div>
                <span className="label">{t('Extras (optional add-ons)')}</span>
                <div className="space-y-2">
                  {form.extras.map((x, i) => (
                    <div key={i} className="flex gap-2">
                      <input className="field h-10 flex-1" value={x.name} placeholder={t('Name')} onChange={(e) => setForm({ ...form, extras: form.extras.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} />
                      <input className="field h-10 w-28" type="number" value={x.price} onChange={(e) => setForm({ ...form, extras: form.extras.map((y, j) => (j === i ? { ...y, price: Number(e.target.value) } : y)) })} />
                      <button className="icon-btn btn-ghost size-10" onClick={() => setForm({ ...form, extras: form.extras.filter((_, j) => j !== i) })} aria-label={t('Remove')}>
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ ...form, extras: [...form.extras, { name: '', price: 50 }] })} disabled={form.extras.length >= 12}>
                    <Plus className="size-3.5" /> {t('Add extra')}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 rounded-2xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800">
                <label className="flex items-center gap-2">
                  <Toggle checked={form.active} onChange={(v) => setForm({ ...form, active: v })} /> {t('Available')}
                </label>
                <label className="flex items-center gap-2">
                  <Toggle checked={form.featured_request} onChange={(v) => setForm({ ...form, featured_request: v })} /> {t('Request featured placement')}
                  {settings && <span className="text-xs text-zinc-500">({money(settings.featured_fee, lang)})</span>}
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <ImageUpload label={t('Main food image')} value={form.image_url} onChange={(v) => setForm({ ...form, image_url: v })} className="aspect-square" />
              {errs.image_url && <p className="text-xs text-red-500">{errs.image_url}</p>}
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => (
                  <ImageUpload
                    key={i}
                    value={form.images[i] || ''}
                    onChange={(v) => {
                      const imgs = [...form.images];
                      imgs[i] = v;
                      setForm({ ...form, images: imgs.filter((x, j) => x || j < i) });
                    }}
                    className="aspect-square"
                  />
                ))}
              </div>
              <div className="rounded-3xl bg-ink p-4 text-sm text-white dark:bg-zinc-800">
                <p className="mb-2 text-xs font-semibold tracking-wider text-zinc-400 uppercase">{t('Live price breakdown')}</p>
                <dl className="space-y-1.5">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">{t('Original')}</dt>
                    <dd className="line-through">{money(orig, lang)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">{t('Offer')}</dt>
                    <dd>{money(price, lang)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">{t('Discount')}</dt>
                    <dd className="font-bold text-brand-400">{discountPct(orig, price)}%</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">{t('Delivery')}</dt>
                    <dd>{money(fee, lang)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-1.5 font-display text-base font-bold">
                    <dt>{t('Customer total')}</dt>
                    <dd>{money(price + fee, lang)}</dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="text-zinc-400">
                      {t('Commission')} ({rate}%)
                    </dt>
                    <dd>-{money(commission, lang)}</dd>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-emerald-400">
                    <dt>{t('Your earnings')}</dt>
                    <dd>{money(price + fee - commission, lang)}</dd>
                  </div>
                </dl>
              </div>
              <button className="btn btn-primary w-full" onClick={save} disabled={busy}>
                {busy && <Spinner className="size-4 text-white" />} {form.id ? t('Save changes') : t('Publish offer')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
