import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, LifeBuoy, MapPin, XCircle, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { usePrefs } from '../../contexts/PrefsContext';
import { useToast } from '../../contexts/ToastContext';
import { useWilayaName } from '../../contexts/MetaContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import supabase from '../../lib/supabase';
import type { Order } from '../../lib/types';
import { fmtDate, money } from '../../lib/format';
import { FLOW, STATUS_ICON, STATUS_LABEL, STATUS_TONE } from '../../lib/status';
import { Badge, ErrorState, Skeleton, Spinner, cx } from '../../components/ui';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export default function OrderTrack() {
  const { id } = useParams();
  const { t, lang } = usePrefs();
  const toast = useToast();
  const wName = useWilayaName();
  const { data: o, loading, error, reload } = useApi<Order>(`/api/me?r=order&id=${id}`);
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Realtime + polling fallback
  useEffect(() => {
    const ch = supabase
      .channel(`order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => reload(true))
      .subscribe();
    const iv = setInterval(() => reload(true), 12000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(iv);
    };
  }, [id, reload]);

  if (loading)
    return (
      <div className="space-y-4 pt-6">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  if (error || !o) return <div className="pt-8"><ErrorState message={error || 'Not found'} onRetry={() => reload()} /></div>;

  const terminal = ['rejected', 'cancelled'].includes(o.status);
  const idx = FLOW.indexOf(o.status);
  const at = (s: string) => o.status_history?.find((h) => h.status === s)?.at;

  const cancel = async () => {
    if (!window.confirm(t('Cancel this order?'))) return;
    setBusy(true);
    try {
      await api(`/api/me?r=order&id=${o.id}`, { method: 'PUT', body: { action: 'cancel' } });
      toast.success(t('Order cancelled'));
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const review = async () => {
    setBusy(true);
    try {
      await api('/api/me?r=review', { method: 'POST', body: { order_id: o.id, rating, comment } });
      toast.success(t('Thanks for your review!'));
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-4 md:pt-8">
      <Link to="/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-500">
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('My orders')}
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {t('Order')} {o.code}
          </h1>
          <p className="text-sm text-zinc-500">{fmtDate(o.created_at, lang)}</p>
        </div>
        <Badge tone={STATUS_TONE[o.status]} className="px-3 py-1 text-xs">
          {t(STATUS_LABEL[o.status])}
        </Badge>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {/* Timeline */}
          <section className="card p-5">
            {terminal ? (
              <div className="flex items-start gap-3 text-red-600">
                <XCircle className="size-6 shrink-0" />
                <div>
                  <p className="font-semibold">{o.status === 'cancelled' ? t('This order was cancelled') : t('The restaurant could not accept this order')}</p>
                  {o.reject_reason && <p className="text-sm text-zinc-500">{o.reject_reason}</p>}
                </div>
              </div>
            ) : (
              <ol className="relative">
                {FLOW.map((s, i) => {
                  const Icon = STATUS_ICON[s];
                  const done = i <= idx;
                  const current = i === idx;
                  return (
                    <li key={s} className="relative flex gap-4 pb-6 last:pb-0">
                      {i < FLOW.length - 1 && <span className={cx('absolute start-[19px] top-10 h-[calc(100%-2.5rem)] w-0.5', i < idx ? 'bg-brand-500' : 'bg-zinc-200 dark:bg-zinc-800')} />}
                      <motion.span
                        initial={false}
                        animate={current ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                        transition={current ? { repeat: Infinity, duration: 1.8 } : {}}
                        className={cx('relative z-10 flex size-10 shrink-0 items-center justify-center rounded-2xl', done ? 'bg-brand-500 text-white shadow-glow' : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800')}
                      >
                        <Icon className="size-5" />
                      </motion.span>
                      <div className="pt-1.5">
                        <p className={cx('font-semibold', !done && 'text-zinc-400')}>{t(STATUS_LABEL[s])}</p>
                        {at(s) && <p className="text-xs text-zinc-500">{fmtDate(at(s)!, lang)}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {o.status === 'delivered' && (
            <section className="card p-5">
              <h2 className="font-display font-semibold">{t('Rate your experience')}</h2>
              {o.review ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-zinc-500">
                  <Star className="size-4 fill-amber-400 text-amber-400" /> {o.review.rating}/5 — {o.review.comment || t('Thanks for your review!')}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => setRating(n)} aria-label={`${n}`}>
                        <Star className={cx('size-8 transition', n <= rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-300')} />
                      </button>
                    ))}
                  </div>
                  <textarea className="field h-20 py-3" placeholder={t('Tell others about the food and delivery')} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
                  <button className="btn btn-primary" onClick={review} disabled={busy}>
                    {t('Submit review')}
                  </button>
                </div>
              )}
            </section>
          )}

          {o.lat != null && o.lng != null && (
            <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
              <MapPicker value={{ lat: o.lat, lng: o.lng }} center={{ lat: o.lat, lng: o.lng }} readOnly secondary={o.restaurants?.lat != null ? { lat: o.restaurants.lat!, lng: o.restaurants.lng! } : null} />
            </Suspense>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <img src={o.restaurants?.logo_url || '/favicon.svg'} alt="" className="size-12 rounded-2xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{o.restaurants?.name}</p>
                {o.livreur && (
                  <p className="text-xs text-zinc-500">
                    {t('Livreur')}: {o.livreur.full_name}
                  </p>
                )}
              </div>
              {(o.livreur?.phone || o.restaurants?.phone) && (
                <a href={`tel:${o.livreur?.phone || o.restaurants?.phone}`} className="icon-btn btn-primary" aria-label={t('Call')}>
                  <Phone className="size-4" />
                </a>
              )}
            </div>
            <ul className="mt-4 space-y-2 border-t border-zinc-100 pt-4 text-sm dark:border-zinc-800">
              {o.order_items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3">
                  <span>
                    {i.quantity}× {i.title}
                    {i.extras?.length > 0 && <span className="block text-xs text-zinc-500">+ {i.extras.map((e) => e.name).join(', ')}</span>}
                  </span>
                  <span className="shrink-0 font-medium">{money(i.line_total, lang)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-dashed border-zinc-200 pt-4 text-sm dark:border-zinc-700">
              <div className="flex justify-between text-zinc-500">
                <dt>{t('Food subtotal')}</dt>
                <dd>{money(o.subtotal, lang)}</dd>
              </div>
              <div className="flex justify-between text-zinc-500">
                <dt>{t('Delivery fee')}</dt>
                <dd>{money(o.delivery_fee, lang)}</dd>
              </div>
              <div className="flex justify-between font-display text-lg font-bold">
                <dt>{t('Total (cash)')}</dt>
                <dd>{money(o.total, lang)}</dd>
              </div>
              {o.savings > 0 && <p className="text-xs font-semibold text-emerald-600">{t('You saved {x}', { x: money(o.savings, lang) })}</p>}
            </dl>
          </div>
          <div className="card p-5 text-sm">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" />
              <span>
                {o.customer_name} · <span dir="ltr">{o.phone}</span>
                <br />
                {o.address}, {o.commune}, {wName(o.wilaya_id)}
              </span>
            </p>
            {o.notes && <p className="mt-2 rounded-xl bg-zinc-50 p-2 text-xs text-zinc-500 dark:bg-zinc-800">{o.notes}</p>}
          </div>
          <div className="flex gap-2">
            {o.status === 'pending' && (
              <button className="btn btn-danger flex-1" onClick={cancel} disabled={busy}>
                {busy ? <Spinner className="size-4" /> : <XCircle className="size-4" />} {t('Cancel order')}
              </button>
            )}
            <Link to={`/support?order=${o.id}`} className="btn btn-outline flex-1">
              <LifeBuoy className="size-4" /> {t('Report a problem')}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
