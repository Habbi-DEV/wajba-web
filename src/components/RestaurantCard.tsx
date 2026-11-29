import { Link } from 'react-router-dom';
import { MapPin, Megaphone, Star } from 'lucide-react';
import type { Restaurant } from '../lib/types';
import { usePrefs } from '../contexts/PrefsContext';
import { money } from '../lib/format';
import { useWilayaName } from '../contexts/MetaContext';

export function RestaurantCard({ r }: { r: Restaurant }) {
  const { t, lang } = usePrefs();
  const wName = useWilayaName();
  return (
    <Link to={`/restaurant/${r.id}`} className="card group w-[240px] shrink-0 snap-start overflow-hidden transition hover:shadow-lift sm:w-[260px]">
      <div className="relative h-28 overflow-hidden bg-zinc-100 dark:bg-zinc-800">
        {r.cover_url && <img src={r.cover_url} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/60 to-transparent" />
        {r.sponsored && (
          <span className="glass absolute start-3 top-3 inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase">
            <Megaphone className="size-3 text-brand-500" /> {t('Sponsored')}
          </span>
        )}
        {!!r.max_discount && <span className="absolute end-3 top-3 rounded-lg bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">{t('up to')} -{r.max_discount}%</span>}
      </div>
      <div className="relative px-4 pb-4">
        <img src={r.logo_url || '/favicon.svg'} alt="" className="-mt-6 mb-2 size-12 rounded-2xl border-4 border-white object-cover dark:border-zinc-900" />
        <h3 className="truncate font-display font-semibold">{r.name}</h3>
        <div className="mt-1 flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Star className="size-3.5 fill-amber-400 text-amber-400" />
            {Number(r.rating).toFixed(1)} <span className="text-zinc-400">({r.rating_count})</span>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPin className="size-3.5 shrink-0" />
            {r.distance_km != null ? `${r.distance_km} km` : wName(r.wilaya_id)}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          {t('{n} offers', { n: r.offers_count ?? 0 })}
          {r.min_price != null && <> · {t('from')} <b className="text-ink dark:text-white">{money(r.min_price, lang)}</b></>}
        </p>
      </div>
    </Link>
  );
}
