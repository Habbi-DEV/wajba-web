import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronDown, MapPin, Search, SlidersHorizontal, ArrowRight, Flame, Tag, Wallet, Clock3, Store, UtensilsCrossed } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { catName, useMeta, useOrigin, useWilayaName } from '../../contexts/MetaContext';
import { useApi } from '../../lib/useApi';
import type { Offer, Restaurant } from '../../lib/types';
import { OfferCard, OfferCardSkeleton } from '../../components/OfferCard';
import { RestaurantCard } from '../../components/RestaurantCard';
import LocationSheet from '../../components/LocationSheet';
import NotificationBell from '../../components/NotificationBell';
import { ThemeToggle } from '../../components/Brand';
import { Empty, ErrorState, Skeleton } from '../../components/ui';

function Row({ title, icon, to, children }: { title: string; icon: ReactNode; to: string; children: ReactNode }) {
  const { t } = usePrefs();
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight sm:text-xl">
          <span className="flex size-8 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/10">{icon}</span>
          {title}
        </h2>
        <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400">
          {t('See all')} <ArrowRight className="size-3.5 rtl:rotate-180" />
        </Link>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">{children}</div>
    </section>
  );
}

export default function Home() {
  const { t, lang, geo } = usePrefs();
  const { profile } = useAuth();
  const meta = useMeta();
  const origin = useOrigin();
  const wName = useWilayaName();
  const { wilayaId } = usePrefs();
  const nav = useNavigate();
  const [locOpen, setLocOpen] = useState(false);
  const [q, setQ] = useState('');
  const qs = `lat=${origin.lat.toFixed(3)}&lng=${origin.lng.toFixed(3)}`;
  const offersQ = useApi<{ offers: Offer[] }>(`/api/public?r=offers&${qs}`);
  const restQ = useApi<Restaurant[]>(`/api/public?r=restaurants&${qs}`);
  const offers = offersQ.data?.offers ?? [];

  const sections = useMemo(() => {
    const inStock = offers.filter((o) => o.stock > 0);
    const nearby = inStock.filter((o) => o.distance_km != null && o.distance_km <= 30).sort((a, b) => b.discount_pct - a.discount_pct);
    return {
      nearby,
      cheapest: [...inStock].sort((a, b) => a.offer_price - b.offer_price).slice(0, 10),
      discounts: [...inStock].sort((a, b) => b.discount_pct - a.discount_pct).slice(0, 10),
      recent: [...offers].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 10),
      featured: inStock.filter((o) => o.featured).slice(0, 10),
    };
  }, [offers]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');
  const first = profile?.full_name?.split(' ')[0];

  // Banner auto-advance
  const bannerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bannerRef.current;
    if (!el || meta.banners.length < 2) return;
    const iv = setInterval(() => {
      const w = el.clientWidth;
      const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
      const atEnd = Math.abs(el.scrollLeft) + w >= el.scrollWidth - 10;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + dir * w, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(iv);
  }, [meta.banners.length]);

  const skeletonRow = (
    <>
      {[0, 1, 2, 3].map((i) => (
        <OfferCardSkeleton key={i} wide />
      ))}
    </>
  );

  return (
    <div className="pt-4 md:pt-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setLocOpen(true)} className="group flex min-w-0 cursor-pointer items-center gap-2 text-start">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-glow">
            <MapPin className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-medium text-zinc-500">{t('Deliver to')}</span>
            <span className="flex items-center gap-1 truncate font-display font-semibold">
              {geo ? t('Current location') + ' · ' : ''}
              {wName(wilayaId)}
              <ChevronDown className="size-4 text-zinc-400 transition group-hover:translate-y-0.5" />
            </span>
          </span>
        </button>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          {profile && <NotificationBell />}
        </div>
      </div>

      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 font-display text-[28px] leading-tight font-bold tracking-tight sm:text-4xl">
        {greet}
        {first ? `, ${first}` : ''} 👋
        <span className="block text-zinc-400 dark:text-zinc-500">{t('Hungry for a good deal?')}</span>
      </motion.h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          nav(`/search?q=${encodeURIComponent(q)}`);
        }}
        className="mt-5 flex gap-2"
        role="search"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-zinc-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search restaurants, meals, offers…')} className="field h-14 rounded-3xl ps-12 shadow-soft" aria-label={t('Search')} />
        </div>
        <Link to="/search" className="icon-btn size-14 rounded-3xl bg-ink text-white dark:bg-white dark:text-ink" aria-label={t('Filters')}>
          <SlidersHorizontal className="size-5" />
        </Link>
      </form>

      {/* Banners */}
      <div ref={bannerRef} className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto">
        {meta.loading
          ? <Skeleton className="h-44 w-full shrink-0 rounded-3xl sm:h-56" />
          : meta.banners.map((b) => (
              <Link key={b.id} to={b.link} className="relative h-44 w-full shrink-0 snap-center overflow-hidden rounded-3xl sm:h-56 md:w-[calc(50%-8px)]">
                <img src={b.image_url} alt="" className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/85 via-zinc-950/40 to-transparent rtl:bg-gradient-to-l" />
                <div className="relative flex h-full max-w-[75%] flex-col justify-end p-5 text-white">
                  <span className="mb-2 w-fit rounded-lg bg-brand-500 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase">{t('Promo')}</span>
                  <h3 className="font-display text-xl leading-tight font-bold sm:text-2xl">{b.title}</h3>
                  {b.subtitle && <p className="mt-1 line-clamp-2 text-xs text-white/80 sm:text-sm">{b.subtitle}</p>}
                </div>
              </Link>
            ))}
      </div>

      {/* Categories */}
      <section className="mt-7">
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
          {meta.loading
            ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[88px] w-20 shrink-0 rounded-3xl" />)
            : meta.categories.map((c) => (
                <Link key={c.id} to={`/search?category=${c.slug}`} className="card flex w-20 shrink-0 flex-col items-center gap-1.5 px-2 py-3 transition hover:-translate-y-0.5 hover:border-brand-300">
                  <span className="text-3xl" aria-hidden>
                    {c.icon}
                  </span>
                  <span className="w-full truncate text-center text-[11px] font-semibold">{catName(c, lang)}</span>
                </Link>
              ))}
        </div>
      </section>

      {offersQ.error && (
        <div className="mt-8">
          <ErrorState message={offersQ.error} onRetry={() => offersQ.reload()} />
        </div>
      )}

      {!offersQ.error && (
        <>
          <Row title={t('Best deals nearby')} icon={<MapPin className="size-4" />} to="/search?sort=nearest">
            {offersQ.loading ? (
              skeletonRow
            ) : sections.nearby.length ? (
              sections.nearby.map((o) => <OfferCard key={o.id} offer={o} wide />)
            ) : (
              <div className="card w-full">
                <Empty icon={UtensilsCrossed} title={t('No deals near {w} yet', { w: wName(wilayaId) })} text={t('Try another wilaya or explore the best offers across Algeria.')} action={<button className="btn btn-primary btn-sm" onClick={() => setLocOpen(true)}>{t('Change location')}</button>} />
              </div>
            )}
          </Row>

          {sections.featured.length > 0 && (
            <Row title={t('Featured offers')} icon={<Flame className="size-4" />} to="/search">
              {sections.featured.map((o) => (
                <OfferCard key={o.id} offer={o} wide />
              ))}
            </Row>
          )}

          <Row title={t('Cheapest meals')} icon={<Wallet className="size-4" />} to="/search?sort=cheapest">
            {offersQ.loading ? skeletonRow : sections.cheapest.map((o) => <OfferCard key={o.id} offer={o} wide />)}
          </Row>

          <Row title={t('Highest discounts')} icon={<Tag className="size-4" />} to="/search?sort=discount">
            {offersQ.loading ? skeletonRow : sections.discounts.map((o) => <OfferCard key={o.id} offer={o} wide />)}
          </Row>

          <Row title={t('Popular restaurants')} icon={<Store className="size-4" />} to="/search?sort=popular">
            {restQ.loading
              ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 w-[240px] shrink-0 rounded-3xl" />)
              : (restQ.data ?? []).map((r) => <RestaurantCard key={r.id} r={r} />)}
          </Row>

          <Row title={t('Recent offers')} icon={<Clock3 className="size-4" />} to="/search?sort=newest">
            {offersQ.loading ? skeletonRow : sections.recent.map((o) => <OfferCard key={o.id} offer={o} wide />)}
          </Row>
        </>
      )}

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}
