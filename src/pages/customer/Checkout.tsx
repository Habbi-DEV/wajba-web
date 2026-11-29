import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, Minus, Plus, ShoppingBag, Trash2, ShieldCheck, AlertCircle } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { isValidPhone, money } from '../../lib/format';
import type { Address, Order } from '../../lib/types';
import AddressFields, { type AddressValue } from '../../components/AddressFields';
import { Empty, Field, Skeleton, Spinner, cx } from '../../components/ui';
import { useWilayaName } from '../../contexts/MetaContext';

interface Quote {
  restaurant: { id: number; name: string; lat: number | null; lng: number | null };
  lines: { offer_id: number; title: string; unit_price: number; quantity: number; line_total: number; extras: { name: string; price: number }[] }[];
  subtotal: number;
  delivery_fee: number;
  delivery_discount: number;
  total: number;
  savings: number;
  distance_km: number | null;
}

export default function Checkout() {
  const { t, lang, wilayaId, geo } = usePrefs();
  const { profile, refreshProfile } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const wName = useWilayaName();
  const addrQ = useApi<Address[]>('/api/me?r=addresses');

  const [name, setName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [addr, setAddr] = useState<AddressValue>({ wilaya_id: wilayaId, commune: '', address: '', lat: geo?.lat ?? null, lng: geo?.lng ?? null });
  const [notes, setNotes] = useState('');
  const [save, setSave] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [placing, setPlacing] = useState(false);

  const itemsPayload = cart.items.map((i) => ({ offer_id: i.offer.id, quantity: i.qty, extras: i.extras }));
  const payloadKey = JSON.stringify([itemsPayload, addr.wilaya_id, addr.lat, addr.lng]);

  useEffect(() => {
    if (!cart.items.length) {
      setQuote(null);
      return;
    }
    setQuoting(true);
    const h = setTimeout(() => {
      api<Quote>('/api/me?r=quote', { method: 'POST', body: { items: itemsPayload, wilaya_id: addr.wilaya_id, lat: addr.lat, lng: addr.lng } })
        .then((q) => {
          setQuote(q);
          setQuoteErr(null);
        })
        .catch((e) => {
          setQuote(null);
          setQuoteErr(e.message);
        })
        .finally(() => setQuoting(false));
    }, 350);
    return () => clearTimeout(h);
  }, [payloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const validate = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = t('Please enter your full name');
    if (!isValidPhone(phone)) e.phone = t('Enter a valid Algerian mobile number (05/06/07…)');
    if (!addr.commune.trim()) e.commune = t('Commune is required');
    if (addr.address.trim().length < 5) e.address = t('Please enter a complete address');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const place = async () => {
    if (!validate()) return;
    setPlacing(true);
    try {
      const order = await api<Order>('/api/me?r=orders', {
        method: 'POST',
        body: { items: itemsPayload, customer_name: name, phone, ...addr, notes, save_address: save },
      });
      cart.clear();
      refreshProfile();
      toast.success(t('Order placed! Track it live.'));
      nav(`/orders/${order.id}`, { replace: true });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPlacing(false);
    }
  };

  if (!cart.items.length)
    return (
      <div className="pt-10">
        <Empty icon={ShoppingBag} title={t('Your cart is empty')} text={t('Discover today’s best deals and add something tasty.')} action={<Link to="/" className="btn btn-primary">{t('Browse offers')}</Link>} />
      </div>
    );

  return (
    <div className="pt-4 md:pt-8">
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('Checkout')}</h1>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {/* Items */}
          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-zinc-500">
              {t('Order from')} <span className="text-ink dark:text-white">{cart.items[0].offer.restaurant_name}</span>
            </h2>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {cart.items.map((i) => (
                <li key={i.key} className="flex items-center gap-3 py-3">
                  <img src={i.offer.image_url} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{i.offer.title}</p>
                    {i.extras.length > 0 && <p className="truncate text-xs text-zinc-500">+ {i.extras.join(', ')}</p>}
                    <p className="text-sm font-bold text-brand-600">{money(i.offer.offer_price, lang)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="icon-btn btn-ghost size-8" onClick={() => (i.qty <= 1 ? cart.remove(i.key) : cart.setQty(i.key, i.qty - 1))} aria-label={t('Decrease')}>
                      {i.qty <= 1 ? <Trash2 className="size-3.5 text-red-500" /> : <Minus className="size-3.5" />}
                    </button>
                    <span className="w-5 text-center font-bold">{i.qty}</span>
                    <button className="icon-btn btn-ghost size-8" onClick={() => cart.setQty(i.key, i.qty + 1)} disabled={i.qty >= Math.min(i.offer.max_qty, i.offer.stock)} aria-label={t('Increase')}>
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Customer */}
          <section className="card space-y-3 p-4">
            <h2 className="font-display font-semibold">{t('Your details')}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Full name')} error={errors.name}>
                <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </Field>
              <Field label={t('Phone')} error={errors.phone}>
                <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0550 12 34 56" autoComplete="tel" dir="ltr" />
              </Field>
            </div>
          </section>

          {/* Address */}
          <section className="card space-y-3 p-4">
            <h2 className="font-display font-semibold">{t('Delivery address')}</h2>
            {addrQ.loading ? (
              <Skeleton className="h-9 w-2/3" />
            ) : (
              (addrQ.data?.length ?? 0) > 0 && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto">
                  {addrQ.data!.map((a) => (
                    <button key={a.id} type="button" onClick={() => setAddr({ wilaya_id: a.wilaya_id, commune: a.commune, address: a.address, lat: a.lat, lng: a.lng })} className={cx('chip', addr.address === a.address && 'chip-active')}>
                      {a.label} · {a.commune}
                    </button>
                  ))}
                </div>
              )
            )}
            <AddressFields value={addr} onChange={setAddr} errors={errors} restaurantPin={quote?.restaurant.lat != null ? { lat: quote.restaurant.lat, lng: quote.restaurant.lng! } : null} />
            <Field label={t('Notes for the Livreur (optional)')}>
              <textarea className="field h-20 py-3" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="size-4" /> {t('Save this address')}
            </label>
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <h2 className="font-display text-lg font-semibold">{t('Order summary')}</h2>
            <div className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-brand-500 bg-brand-50/60 p-3 dark:bg-brand-500/10">
              <Banknote className="size-6 text-brand-600" />
              <div>
                <p className="text-sm font-semibold">{t('Cash on Delivery')}</p>
                <p className="text-xs text-zinc-500">{t('Pay the Livreur when your food arrives')}</p>
              </div>
            </div>
            {quoteErr && (
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-red-50 p-3 text-xs font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
                <AlertCircle className="size-4 shrink-0" /> {quoteErr}
              </p>
            )}
            <dl className="mt-4 space-y-2 text-sm">
              {quoting && !quote ? (
                <>
                  <Skeleton className="h-4" />
                  <Skeleton className="h-4" />
                  <Skeleton className="h-6" />
                </>
              ) : quote ? (
                <>
                  <div className="flex justify-between text-zinc-500">
                    <dt>{t('Food subtotal')}</dt>
                    <dd>{money(quote.subtotal, lang)}</dd>
                  </div>
                  <div className="flex justify-between text-zinc-500">
                    <dt>
                      {t('Delivery fee')} · {wName(addr.wilaya_id)}
                    </dt>
                    <dd>{money(quote.delivery_fee, lang)}</dd>
                  </div>
                  {quote.delivery_discount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <dt>{t('Premium delivery discount')}</dt>
                      <dd>-{money(quote.delivery_discount, lang)}</dd>
                    </div>
                  )}
                  {quote.distance_km != null && (
                    <div className="flex justify-between text-zinc-500">
                      <dt>{t('Distance')}</dt>
                      <dd>{quote.distance_km} km</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-dashed border-zinc-200 pt-3 font-display text-xl font-bold dark:border-zinc-700">
                    <dt>{t('Total')}</dt>
                    <dd>{money(quote.total, lang)}</dd>
                  </div>
                  {quote.savings > 0 && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{t('You save {x} with these offers', { x: money(quote.savings, lang) })}</p>}
                </>
              ) : null}
            </dl>
            <button className="btn btn-primary mt-5 h-12 w-full text-base" onClick={place} disabled={placing || !quote || quoting}>
              {placing ? <Spinner className="size-4 text-white" /> : null}
              {t('Confirm order')} {quote && `· ${money(quote.total, lang)}`}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-zinc-400">
              <ShieldCheck className="size-3.5" /> {t('Prices are verified by the server')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
