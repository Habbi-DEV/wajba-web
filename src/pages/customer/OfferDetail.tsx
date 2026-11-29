import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bike, Clock, MapPin, Minus, Phone, Plus, Share2, ShoppingBag, Star, MessageCircle, CalendarClock, Package } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { catName, useOrigin, useWilayaName } from '../../contexts/MetaContext';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import type { Offer, Review } from '../../lib/types';
import { fmtDate, money } from '../../lib/format';
import { FavButton, OfferCard, availability } from '../../components/OfferCard';
import { ErrorState, Skeleton, Stars, cx } from '../../components/ui';

export default function OfferDetail() {
  const { id } = useParams();
  const { t, lang } = usePrefs();
  const origin = useOrigin();
  const wName = useWilayaName();
  const cart = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const { data, loading, error, reload } = useApi<{ offer: Offer; reviews: Review[]; more: Offer[] }>(
    `/api/public?r=offer&id=${id}&lat=${origin.lat.toFixed(3)}&lng=${origin.lng.toFixed(3)}`
  );
  const [qty, setQty] = useState(1);
  const [extras, setExtras] = useState<string[]>([]);
  const [img, setImg] = useState(0);

  useEffect(() => {
    setQty(1);
    setExtras([]);
    setImg(0);
    window.scrollTo(0, 0);
  }, [id]);

  if (loading)
    return (
      <div className="grid gap-6 pt-4 md:grid-cols-2 md:pt-8">
        <Skeleton className="aspect-square rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  if (error || !data) return <div className="pt-8"><ErrorState message={error || 'Not found'} onRetry={() => reload()} /></div>;

  const o = data.offer;
  const r = o.restaurants!;
  const images = [o.image_url, ...(o.offer_images || []).sort((a, b) => a.sort - b.sort).map((x) => x.url)].filter(Boolean);
  const limit = Math.max(1, Math.min(o.max_qty, o.stock));
  const extrasTotal = (o.extras || []).filter((e) => extras.includes(e.name)).reduce((s, e) => s + e.price, 0);
  const food = (o.offer_price + extrasTotal) * qty;
  const total = food + o.delivery_fee;
  const saved = (o.original_price - o.offer_price) * qty;
  const av = availability(o, t);
  const canOrder = Boolean(o.available);

  const addToCart = (go: boolean) => {
    let res = cart.add(o, qty, extras);
    if (res === 'conflict') {
      if (!window.confirm(t('Your cart contains items from another restaurant. Replace them?'))) return;
      cart.replace(o, qty, extras);
      res = 'ok';
    }
    if (go) nav('/checkout');
    else toast.success(t('Added to cart'));
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: o.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(t('Link copied'));
      }
    } catch {
      /* user cancelled */
    }
  };

  const wa = r.phone ? `https://wa.me/213${r.phone.replace(/^0/, '')}?text=${encodeURIComponent(`${t('Hello, about your offer')}: ${o.title}`)}` : null;

  return (
    <div className="pt-3 md:pt-8">
      <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
        {/* Gallery */}
        <div className="-mx-4 sm:mx-0">
          <div className="relative aspect-square overflow-hidden bg-zinc-100 sm:rounded-3xl dark:bg-zinc-800">
            <img src={images[img]} alt={o.title} className="size-full object-cover" />
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
              <button onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} className="glass flex size-10 items-center justify-center rounded-full border" aria-label={t('Back')}>
                <ArrowLeft className="size-5 rtl:rotate-180" />
              </button>
              <div className="flex gap-2">
                <button onClick={share} className="glass flex size-9 items-center justify-center rounded-full border" aria-label={t('Share')}>
                  <Share2 className="size-4" />
                </button>
                <FavButton offerId={o.id} />
              </div>
            </div>
            {o.discount_pct > 0 && <span className="absolute start-4 bottom-4 rounded-2xl bg-brand-500 px-3 py-1.5 font-display text-lg font-bold text-white shadow-glow">-{o.discount_pct}%</span>}
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 px-4 sm:px-0">
              {images.map((u, i) => (
                <button key={i} onClick={() => setImg(i)} className={cx('size-16 overflow-hidden rounded-2xl border-2 transition', img === i ? 'border-brand-500' : 'border-transparent opacity-70')}>
                  <img src={u} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {o.categories && (
              <Link to={`/search?category=${o.categories.slug}`} className="chip h-7">
                {o.categories.icon} {catName(o.categories, lang)}
              </Link>
            )}
            <span className={cx('font-semibold', av.tone)}>{canOrder ? av.label : t('Unavailable')}</span>
          </div>
          <h1 className="mt-3 font-display text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{o.title}</h1>

          <div className="mt-4 flex items-end gap-3">
            <span className="font-display text-3xl font-extrabold text-brand-600 dark:text-brand-400">{money(o.offer_price, lang)}</span>
            <span className="pb-1 text-base text-zinc-400 line-through">{money(o.original_price, lang)}</span>
            {o.original_price > o.offer_price && (
              <span className="mb-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                {t('Save {x}', { x: money(o.original_price - o.offer_price, lang) })}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="card p-3">
              <Bike className="mx-auto mb-1 size-4 text-brand-500" />
              <b className="block">{o.delivery_fee === 0 ? t('Free') : money(o.delivery_fee, lang)}</b>
              <span className="text-zinc-500">{t('Delivery')}</span>
            </div>
            <div className="card p-3">
              <Clock className="mx-auto mb-1 size-4 text-brand-500" />
              <b className="block">{o.prep_minutes} min</b>
              <span className="text-zinc-500">{t('Preparation')}</span>
            </div>
            <div className="card p-3">
              <Package className="mx-auto mb-1 size-4 text-brand-500" />
              <b className="block">{o.stock}</b>
              <span className="text-zinc-500">{t('In stock')}</span>
            </div>
          </div>

          {/* Restaurant */}
          <Link to={`/restaurant/${r.id}`} className="card mt-4 flex items-center gap-3 p-3 transition hover:border-brand-300">
            <img src={r.logo_url || '/favicon.svg'} alt="" className="size-12 rounded-2xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{r.name}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <Star className="size-3 fill-amber-400 text-amber-400" /> {Number(r.rating).toFixed(1)} ({r.rating_count})
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3" /> {r.commune}, {wName(r.wilaya_id)} {o.distance_km != null && `· ${o.distance_km} km`}
                </span>
              </p>
            </div>
          </Link>

          {o.description && <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{o.description}</p>}
          {o.ends_at && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-zinc-500">
              <CalendarClock className="size-3.5" /> {t('Offer valid until {d}', { d: fmtDate(o.ends_at, lang) })}
            </p>
          )}

          {/* Extras */}
          {o.extras?.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-semibold">{t('Available extras')}</h3>
              <div className="space-y-2">
                {o.extras.map((e) => {
                  const on = extras.includes(e.name);
                  return (
                    <label key={e.name} className={cx('flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition', on ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-500/10' : 'border-zinc-200 dark:border-zinc-800')}>
                      <input type="checkbox" checked={on} onChange={() => setExtras(on ? extras.filter((x) => x !== e.name) : [...extras, e.name])} className="size-4" />
                      <span className="flex-1 text-sm font-medium">{e.name}</span>
                      <span className="text-sm font-semibold text-zinc-500">+{money(e.price, lang)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Order panel */}
          <div className="card sticky bottom-24 z-10 mt-6 p-4 md:static">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{t('Quantity')}</span>
              <div className="flex items-center gap-3">
                <button className="icon-btn btn-ghost size-9" onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} aria-label={t('Decrease')}>
                  <Minus className="size-4" />
                </button>
                <span className="w-6 text-center font-display text-lg font-bold" aria-live="polite">
                  {qty}
                </span>
                <button className="icon-btn btn-ghost size-9" onClick={() => setQty(Math.min(limit, qty + 1))} disabled={qty >= limit} aria-label={t('Increase')}>
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
            <dl className="mt-3 space-y-1.5 border-t border-dashed border-zinc-200 pt-3 text-sm dark:border-zinc-700">
              <div className="flex justify-between text-zinc-500">
                <dt>{t('Food')}</dt>
                <dd>{money(food, lang)}</dd>
              </div>
              <div className="flex justify-between text-zinc-500">
                <dt>{t('Delivery fee')}</dt>
                <dd>{money(o.delivery_fee, lang)}</dd>
              </div>
              {saved > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <dt>{t('You save')}</dt>
                  <dd>-{money(saved, lang)}</dd>
                </div>
              )}
              <div className="flex justify-between pt-1 font-display text-lg font-bold">
                <dt>{t('Total')}</dt>
                <dd>{money(total, lang)}</dd>
              </div>
            </dl>
            <div className="mt-3 grid grid-cols-[auto_auto_1fr] gap-2">
              {r.phone && (
                <a href={`tel:${r.phone}`} className="icon-btn btn-ghost size-11" aria-label={t('Call restaurant')}>
                  <Phone className="size-4" />
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" className="icon-btn btn-ghost size-11" aria-label="WhatsApp">
                  <MessageCircle className="size-4" />
                </a>
              )}
              <div className="col-start-3 flex gap-2">
                <button className="btn btn-outline flex-1 px-3" disabled={!canOrder} onClick={() => addToCart(false)} aria-label={t('Add to cart')}>
                  <ShoppingBag className="size-4" />
                  <span className="hidden min-[400px]:inline">{t('Add')}</span>
                </button>
                <button className="btn btn-primary flex-[2]" disabled={!canOrder} onClick={() => addToCart(true)}>
                  {canOrder ? t('Order now') : t('Unavailable')}
                </button>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-zinc-400">{t('Cash on delivery · Final price verified at checkout')}</p>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-10">
        <h2 className="mb-3 font-display text-lg font-bold">{t('Customer reviews')}</h2>
        {data.reviews.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.reviews.map((rv) => (
              <div key={rv.id} className="card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{rv.profiles?.full_name || t('Customer')}</span>
                  <Stars value={rv.rating} />
                </div>
                {rv.comment && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{rv.comment}</p>}
                <p className="mt-2 text-[11px] text-zinc-400">{fmtDate(rv.created_at, lang, false)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">{t('No reviews yet.')}</p>
        )}
      </section>

      {data.more.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-display text-lg font-bold">{t('More from {r}', { r: r.name })}</h2>
          <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
            {data.more.map((m) => (
              <OfferCard key={m.id} offer={m} wide />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
