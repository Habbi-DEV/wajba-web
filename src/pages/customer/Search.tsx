import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X, SearchX, Store, Star } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { catName, useMeta, useOrigin } from '../../contexts/MetaContext';
import { useApi } from '../../lib/useApi';
import type { Offer, Restaurant } from '../../lib/types';
import { OfferCard, OfferCardSkeleton } from '../../components/OfferCard';
import { Empty, ErrorState, cx } from '../../components/ui';
import { money } from '../../lib/format';

const SORTS = [
  { v: '', l: 'Recommended' },
  { v: 'cheapest', l: 'Cheapest' },
  { v: 'discount', l: 'Highest discount' },
  { v: 'nearest', l: 'Nearest' },
  { v: 'popular', l: 'Most popular' },
  { v: 'newest', l: 'Newest' },
];

export default function SearchPage() {
  const { t, lang } = usePrefs();
  const { categories } = useMeta();
  const origin = useOrigin();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const sort = sp.get('sort') || '';
  const category = sp.get('category') || '';
  const max = Number(sp.get('max') || 0);
  const [text, setText] = useState(q);
  const [maxDraft, setMaxDraft] = useState(max || 3000);

  useEffect(() => setText(q), [q]);
  useEffect(() => {
    const h = setTimeout(() => {
      if (text !== q) update({ q: text });
    }, 350);
    return () => clearTimeout(h);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch: Record<string, string | number>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === 0) n.delete(k);
      else n.set(k, String(v));
    }
    setSp(n, { replace: true });
  };

  const params = new URLSearchParams({ r: 'offers', lat: origin.lat.toFixed(3), lng: origin.lng.toFixed(3) });
  if (q) params.set('q', q);
  if (sort) params.set('sort', sort);
  if (category) params.set('category', category);
  if (max) params.set('max', String(max));
  const { data, loading, error, reload } = useApi<{ offers: Offer[]; restaurants: Restaurant[] }>(`/api/public?${params}`);

  return (
    <div className="pt-4 md:pt-8">
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('Explore offers')}</h1>
      <div className="relative mt-4">
        <SearchIcon className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-zinc-400" />
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Search restaurants, meals, offers…')} className="field h-14 rounded-3xl ps-12 pe-12" aria-label={t('Search')} />
        {text && (
          <button onClick={() => setText('')} className="absolute end-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800" aria-label={t('Clear')}>
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
        {SORTS.map((s) => (
          <button key={s.v} onClick={() => update({ sort: s.v })} className={cx('chip', sort === s.v && 'chip-active')}>
            {t(s.l)}
          </button>
        ))}
      </div>
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
        <button onClick={() => update({ category: '' })} className={cx('chip', !category && 'chip-active')}>
          {t('All categories')}
        </button>
        {categories.map((c) => (
          <button key={c.id} onClick={() => update({ category: c.slug })} className={cx('chip', category === c.slug && 'chip-active')}>
            <span aria-hidden>{c.icon}</span> {catName(c, lang)}
          </button>
        ))}
      </div>

      <div className="card mt-4 flex flex-wrap items-center gap-4 p-4">
        <label className="flex flex-1 items-center gap-3 text-sm">
          <span className="shrink-0 font-semibold">{t('Max price')}</span>
          <input
            type="range"
            min={200}
            max={3000}
            step={50}
            value={maxDraft}
            onChange={(e) => setMaxDraft(Number(e.target.value))}
            onMouseUp={() => update({ max: maxDraft >= 3000 ? 0 : maxDraft })}
            onTouchEnd={() => update({ max: maxDraft >= 3000 ? 0 : maxDraft })}
            onKeyUp={() => update({ max: maxDraft >= 3000 ? 0 : maxDraft })}
            className="min-w-0 flex-1"
          />
          <span className="w-24 shrink-0 text-end font-display font-bold text-brand-600">{maxDraft >= 3000 ? t('Any') : money(maxDraft, lang)}</span>
        </label>
        {(q || sort || category || max) && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setText('');
              setMaxDraft(3000);
              setSp(new URLSearchParams(), { replace: true });
            }}
          >
            {t('Reset filters')}
          </button>
        )}
      </div>

      {data && data.restaurants.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-zinc-500">{t('Restaurants')}</h2>
          <div className="no-scrollbar flex gap-3 overflow-x-auto">
            {data.restaurants.map((r) => (
              <Link key={r.id} to={`/restaurant/${r.id}`} className="card flex shrink-0 items-center gap-3 p-3 pe-5">
                <img src={r.logo_url || '/favicon.svg'} alt="" className="size-11 rounded-2xl object-cover" />
                <div>
                  <p className="font-semibold">{r.name}</p>
                  <p className="flex items-center gap-1 text-xs text-zinc-500">
                    <Star className="size-3 fill-amber-400 text-amber-400" /> {Number(r.rating).toFixed(1)} {r.distance_km != null && `· ${r.distance_km} km`}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        {!loading && data && <p className="mb-3 text-sm text-zinc-500">{t('{n} offers found', { n: data.offers.length })}</p>}
        {error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : loading ? (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <OfferCardSkeleton key={i} />
            ))}
          </div>
        ) : data && data.offers.length ? (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.offers.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        ) : (
          <Empty icon={data?.restaurants.length ? Store : SearchX} title={t('No offers match your search')} text={t('Try a different keyword or remove some filters.')} />
        )}
      </div>
    </div>
  );
}
