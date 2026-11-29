import { useParams, useNavigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { ArrowLeft, Clock, MapPin, Phone, Star, Megaphone, Truck } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useOrigin, useWilayaName } from '../../contexts/MetaContext';
import { useApi } from '../../lib/useApi';
import type { Offer, Product, Restaurant, Review } from '../../lib/types';
import { OfferCard } from '../../components/OfferCard';
import { Badge, Empty, ErrorState, Skeleton, Stars } from '../../components/ui';
import { fmtDate, money } from '../../lib/format';
import { UtensilsCrossed } from 'lucide-react';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export default function RestaurantPage() {
  const { id } = useParams();
  const { t, lang } = usePrefs();
  const origin = useOrigin();
  const wName = useWilayaName();
  const nav = useNavigate();
  const { data, loading, error, reload } = useApi<{ restaurant: Restaurant; offers: Offer[]; products: Product[]; reviews: Review[] }>(
    `/api/public?r=restaurant&id=${id}&lat=${origin.lat.toFixed(3)}&lng=${origin.lng.toFixed(3)}`
  );

  if (loading)
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-48 rounded-3xl" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-40" />
      </div>
    );
  if (error || !data) return <div className="pt-8"><ErrorState message={error || 'Not found'} onRetry={() => reload()} /></div>;
  const r = data.restaurant;

  return (
    <div className="pt-3 md:pt-8">
      <div className="relative -mx-4 h-52 overflow-hidden sm:mx-0 sm:h-64 sm:rounded-3xl">
        {r.cover_url && <img src={r.cover_url} alt="" className="size-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 to-zinc-950/10" />
        <button onClick={() => nav(-1)} className="glass absolute start-4 top-4 flex size-10 items-center justify-center rounded-full border" aria-label={t('Back')}>
          <ArrowLeft className="size-5 rtl:rotate-180" />
        </button>
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-5 text-white">
          <img src={r.logo_url || '/favicon.svg'} alt="" className="size-16 rounded-2xl border-2 border-white object-cover" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-bold">{r.name}</h1>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-white/80">
              <span className="inline-flex items-center gap-1">
                <Star className="size-4 fill-amber-400 text-amber-400" /> {Number(r.rating).toFixed(1)} ({r.rating_count})
              </span>
              {r.distance_km != null && <span>{r.distance_km} km</span>}
              {r.sponsored && (
                <span className="inline-flex items-center gap-1">
                  <Megaphone className="size-3.5" /> {t('Sponsored')}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          {r.description && <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{r.description}</p>}
          <h2 className="mt-6 mb-3 font-display text-lg font-bold">{t('Current offers')}</h2>
          {data.offers.length ? (
            <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-3">
              {data.offers.map((o) => (
                <OfferCard key={o.id} offer={o} />
              ))}
            </div>
          ) : (
            <Empty icon={UtensilsCrossed} title={t('No active offers right now')} />
          )}

          {data.products.length > 0 && (
            <>
              <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Menu')}</h2>
              <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.products.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium">{p.name}</p>
                      {p.description && <p className="truncate text-xs text-zinc-500">{p.description}</p>}
                    </div>
                    <span className="shrink-0 font-display font-semibold">{money(p.price, lang)}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Customer reviews')}</h2>
          {data.reviews.length ? (
            <div className="space-y-3">
              {data.reviews.map((rv) => (
                <div key={rv.id} className="card p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{rv.profiles?.full_name || t('Customer')}</span>
                    <Stars value={rv.rating} />
                  </div>
                  {rv.comment && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{rv.comment}</p>}
                  <p className="mt-1 text-[11px] text-zinc-400">{fmtDate(rv.created_at, lang, false)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-500">{t('No reviews yet.')}</p>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card space-y-3 p-4 text-sm">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" /> {r.address}, {r.commune}, {wName(r.wilaya_id)}
            </p>
            {r.opening_hours && (
              <p className="flex items-center gap-2">
                <Clock className="size-4 text-brand-500" /> {r.opening_hours}
              </p>
            )}
            <p className="flex items-center gap-2">
              <Truck className="size-4 text-brand-500" /> {t('Delivers within {k} km', { k: r.delivery_radius_km })}
            </p>
            {r.delivery_zones && r.delivery_zones.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {r.delivery_zones.map((z) => (
                  <Badge key={z.wilaya_id} tone="brand">
                    {wName(z.wilaya_id)}
                    {z.extra_fee ? ` +${z.extra_fee}` : ''}
                  </Badge>
                ))}
              </div>
            )}
            {r.phone && (
              <a href={`tel:${r.phone}`} className="btn btn-outline w-full">
                <Phone className="size-4" /> {r.phone}
              </a>
            )}
          </div>
          {r.lat != null && r.lng != null && (
            <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
              <MapPicker value={{ lat: r.lat, lng: r.lng }} center={{ lat: r.lat, lng: r.lng }} readOnly zoom={14} />
            </Suspense>
          )}
        </aside>
      </div>
    </div>
  );
}
