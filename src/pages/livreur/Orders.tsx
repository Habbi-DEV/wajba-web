import { useEffect, useState } from 'react';
import { Phone, MapPin, Check, X, ArrowRight, ClipboardList, Navigation } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useWilayaName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Order, OrderStatus } from '../../lib/types';
import { money, timeAgo } from '../../lib/format';
import { NEXT_ACTION, STATUS_LABEL, STATUS_TONE, nextStatus } from '../../lib/status';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Field, Modal, Skeleton, Spinner, cx } from '../../components/ui';

const TABS = [
  { k: 'new', l: 'New', match: (s: OrderStatus) => s === 'pending' },
  { k: 'active', l: 'In progress', match: (s: OrderStatus) => ['accepted', 'preparing', 'ready', 'picked_up', 'on_the_way'].includes(s) },
  { k: 'done', l: 'Delivered', match: (s: OrderStatus) => s === 'delivered' },
  { k: 'closed', l: 'Rejected / cancelled', match: (s: OrderStatus) => ['rejected', 'cancelled'].includes(s) },
];

export default function LivreurOrders() {
  const { t, lang } = usePrefs();
  const wName = useWilayaName();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Order[]>('/api/livreur?r=orders');
  const [tab, setTab] = useState('new');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    const h = () => reload(true);
    window.addEventListener('wajba:orders', h);
    const iv = setInterval(h, 20000);
    return () => {
      window.removeEventListener('wajba:orders', h);
      clearInterval(iv);
    };
  }, [reload]);

  const move = async (o: Order, status: OrderStatus, why?: string) => {
    setBusyId(o.id);
    try {
      await api('/api/livreur?r=orders', { method: 'PUT', body: { id: o.id, status, reason: why } });
      toast.success(`${o.code}: ${t(STATUS_LABEL[status])}`);
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const current = TABS.find((x) => x.k === tab)!;
  const list = (data ?? []).filter((o) => current.match(o.status));

  return (
    <div>
      <PageHead title={t('Orders')} sub={t('New orders appear instantly with a sound alert')} />
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((x) => {
          const n = (data ?? []).filter((o) => x.match(o.status)).length;
          return (
            <button key={x.k} onClick={() => setTab(x.k)} className={cx('chip', tab === x.k && 'chip-active')}>
              {t(x.l)} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 rounded-3xl" />
          ))}
        </div>
      ) : list.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((o) => {
            const nxt = nextStatus(o.status);
            return (
              <div key={o.id} className={cx('card p-5', o.status === 'pending' && 'border-brand-300 ring-4 ring-brand-500/10')}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold">{o.code}</p>
                    <p className="text-xs text-zinc-500">
                      {o.restaurants?.name} · {timeAgo(o.created_at, lang)}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[o.status]}>{t(STATUS_LABEL[o.status])}</Badge>
                </div>

                <ul className="mt-3 space-y-1 text-sm">
                  {o.order_items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-2">
                      <span>
                        <b>{i.quantity}×</b> {i.title}
                        {i.extras?.length > 0 && <span className="text-xs text-zinc-500"> + {i.extras.map((e) => e.name).join(', ')}</span>}
                      </span>
                      <span className="shrink-0">{money(i.line_total, lang)}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 rounded-2xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800">
                  <p className="font-semibold">{o.customer_name}</p>
                  <p className="mt-1 flex items-start gap-1.5 text-zinc-600 dark:text-zinc-300">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" />
                    {o.address}, {o.commune}, {wName(o.wilaya_id)}
                  </p>
                  {o.notes && <p className="mt-1 text-xs text-zinc-500 italic">“{o.notes}”</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={`tel:${o.phone}`} className="btn btn-outline btn-sm">
                      <Phone className="size-3.5" /> <span dir="ltr">{o.phone}</span>
                    </a>
                    {o.lat != null && o.lng != null && (
                      <a href={`https://www.openstreetmap.org/directions?to=${o.lat}%2C${o.lng}`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                        <Navigation className="size-3.5" /> {t('Directions')}
                      </a>
                    )}
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-zinc-500">{t('Food')}</dt>
                    <dd className="font-semibold">{money(o.subtotal, lang)}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">{t('Delivery')}</dt>
                    <dd className="font-semibold">{money(o.delivery_fee, lang)}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">{t('Commission')}</dt>
                    <dd className="font-semibold text-red-500">-{money(o.commission, lang)}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">{t('Your earnings')}</dt>
                    <dd className="font-semibold text-emerald-600">{money(o.livreur_earnings, lang)}</dd>
                  </div>
                </dl>
                <p className="mt-2 font-display text-sm font-bold">
                  {t('Collect in cash')}: {money(o.total, lang)}
                </p>
                {o.reject_reason && <p className="mt-2 text-xs text-red-500">{o.reject_reason}</p>}

                <div className="mt-4 flex gap-2">
                  {o.status === 'pending' && (
                    <>
                      <button className="btn btn-danger flex-1" onClick={() => { setRejecting(o); setReason(''); }} disabled={busyId === o.id}>
                        <X className="size-4" /> {t('Reject')}
                      </button>
                      <button className="btn btn-primary flex-[2]" onClick={() => move(o, 'accepted')} disabled={busyId === o.id}>
                        {busyId === o.id ? <Spinner className="size-4 text-white" /> : <Check className="size-4" />} {t('Accept')}
                      </button>
                    </>
                  )}
                  {o.status !== 'pending' && nxt && NEXT_ACTION[nxt] && (
                    <button className="btn btn-primary w-full" onClick={() => move(o, nxt)} disabled={busyId === o.id}>
                      {busyId === o.id ? <Spinner className="size-4 text-white" /> : <ArrowRight className="size-4 rtl:rotate-180" />} {t(NEXT_ACTION[nxt]!)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty icon={ClipboardList} title={t('No orders in this tab')} />
      )}

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={`${t('Reject')} ${rejecting?.code ?? ''}`}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {['Out of stock', 'Restaurant closed', 'Outside delivery area', 'Too busy right now'].map((r) => (
              <button key={r} className={cx('chip', reason === t(r) && 'chip-active')} onClick={() => setReason(t(r))}>
                {t(r)}
              </button>
            ))}
          </div>
          <Field label={t('Reason (shared with the customer)')}>
            <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          </Field>
          <button
            className="btn btn-danger w-full"
            onClick={async () => {
              if (!rejecting) return;
              await move(rejecting, 'rejected', reason || t('Unavailable'));
              setRejecting(null);
            }}
          >
            {t('Confirm rejection')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
