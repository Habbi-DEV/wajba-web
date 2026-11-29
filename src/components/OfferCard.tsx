import { Link } from 'react-router-dom';
import { Bike, Clock, Heart, MapPin, Sparkles } from 'lucide-react';
import type { Offer } from '../lib/types';
import { usePrefs } from '../contexts/PrefsContext';
import { useFavs } from '../contexts/FavContext';
import { money } from '../lib/format';
import { cx, Skeleton } from './ui';

export function FavButton({ offerId, className = '' }: { offerId: number; className?: string }) {
  const { ids, toggle } = useFavs();
  const { t } = usePrefs();
  const on = ids.has(offerId);
  return (
    <button
      type="button"
      aria-label={on ? t('Remove from favorites') : t('Add to favorites')}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(offerId);
      }}
      className={cx('glass flex size-9 cursor-pointer items-center justify-center rounded-full border transition active:scale-90', className)}
    >
      <Heart className={cx('size-4 transition', on ? 'fill-brand-500 text-brand-500' : 'text-zinc-700 dark:text-zinc-200')} />
    </button>
  );
}

export function availability(o: Offer, t: (k: string, v?: Record<string, string | number>) => string) {
  if (o.stock <= 0) return { label: t('Sold out'), tone: 'text-red-500' };
  if (o.ends_at) {
    const h = (new Date(o.ends_at).getTime() - Date.now()) / 3600000;
    if (h < 24) return { label: t('Ends in {h}h', { h: Math.max(1, Math.round(h)) }), tone: 'text-amber-600 dark:text-amber-400' };
  }
  if (o.stock <= 5) return { label: t('Only {n} left', { n: o.stock }), tone: 'text-amber-600 dark:text-amber-400' };
  return { label: t('Available'), tone: 'text-emerald-600 dark:text-emerald-400' };
}

export function OfferCard({ offer: o, wide = false }: { offer: Offer; wide?: boolean }) {
  const { t, lang } = usePrefs();
  const av = availability(o, t);
  const soldOut = o.stock <= 0;
  return (
    <Link
      to={`/offer/${o.id}`}
      className={cx('card group flex flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift', wide && 'w-[260px] shrink-0 snap-start sm:w-[280px]')}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
        <img src={o.image_url} alt={o.title} loading="lazy" className={cx('size-full object-cover transition duration-500 group-hover:scale-105', soldOut && 'grayscale')} />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <div className="flex flex-col items-start gap-1.5">
            {o.discount_pct > 0 && <span className="rounded-xl bg-brand-500 px-2.5 py-1 font-display text-sm font-bold text-white shadow-glow">-{o.discount_pct}%</span>}
            {o.featured && (
              <span className="glass inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold text-brand-600 uppercase">
                <Sparkles className="size-3" /> {t('Featured')}
              </span>
            )}
          </div>
          <FavButton offerId={o.id} />
        </div>
        {soldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/40">
            <span className="rounded-xl bg-white px-3 py-1 text-xs font-bold text-red-600">{t('Sold out')}</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          {o.restaurants?.logo_url && <img src={o.restaurants.logo_url} alt="" className="size-5 shrink-0 rounded-full object-cover" />}
          <span className="truncate font-medium">{o.restaurants?.name}</span>
          {o.distance_km != null && (
            <span className="ms-auto inline-flex shrink-0 items-center gap-0.5">
              <MapPin className="size-3" />
              {o.distance_km} km
            </span>
          )}
        </div>
        <h3 className="line-clamp-2 font-display leading-snug font-semibold">{o.title}</h3>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-lg font-bold text-brand-600 dark:text-brand-400">{money(o.offer_price, lang)}</span>
          {o.original_price > o.offer_price && <span className="text-xs text-zinc-400 line-through">{money(o.original_price, lang)}</span>}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Bike className="size-3.5" />
            {o.delivery_fee === 0 ? t('Free delivery') : money(o.delivery_fee, lang)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {o.prep_minutes} min
          </span>
          <span className={cx('ms-auto font-semibold', av.tone)}>{av.label}</span>
        </div>
      </div>
    </Link>
  );
}

export function OfferCardSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div className={cx('card overflow-hidden', wide && 'w-[260px] shrink-0 sm:w-[280px]')}>
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  );
}
