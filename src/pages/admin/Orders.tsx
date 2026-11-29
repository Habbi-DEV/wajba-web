import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useWilayaName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { money, timeAgo } from '../../lib/format';
import { FLOW, STATUS_LABEL, STATUS_TONE } from '../../lib/status';
import type { Order, OrderStatus } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Skeleton, cx } from '../../components/ui';

const ALL: OrderStatus[] = [...FLOW, 'rejected', 'cancelled'];

export default function AdminOrders() {
  const { t, lang } = usePrefs();
  const wName = useWilayaName();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useApi<Order[]>(`/api/admin?r=orders${status ? `&status=${status}` : ''}`);

  const change = async (o: Order, s: string) => {
    if (!s || s === o.status) return;
    if (!window.confirm(t('Override status of {c} to {s}?', { c: o.code, s: t(STATUS_LABEL[s as OrderStatus]) }))) return;
    try {
      await api('/api/admin?r=orders', { method: 'PUT', body: { id: o.id, status: s } });
      toast.success(t('Updated'));
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Order monitoring')} sub={t('All marketplace orders with financial breakdown')} />
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        <button onClick={() => setStatus('')} className={cx('chip', !status && 'chip-active')}>
          {t('All')}
        </button>
        {ALL.map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cx('chip', status === s && 'chip-active')}>
            {t(STATUS_LABEL[s])}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : data && data.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-800/50">
              <tr>
                {['Order', 'Customer', 'Restaurant', 'Food', 'Delivery', 'Commission', 'Total', 'Status'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-medium">
                    {t(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {data.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3">
                    <b>{o.code}</b>
                    <p className="text-[11px] text-zinc-400">{timeAgo(o.created_at, lang)}</p>
                  </td>
                  <td className="px-4 py-3">
                    {o.customer_name}
                    <p className="text-[11px] text-zinc-400">
                      {o.commune}, {wName(o.wilaya_id)}
                    </p>
                  </td>
                  <td className="px-4 py-3">{o.restaurants?.name}</td>
                  <td className="px-4 py-3">{money(o.subtotal, lang)}</td>
                  <td className="px-4 py-3">{money(o.delivery_fee, lang)}</td>
                  <td className="px-4 py-3 text-emerald-600">{money(o.commission, lang)}</td>
                  <td className="px-4 py-3 font-semibold">{money(o.total, lang)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Badge tone={STATUS_TONE[o.status]}>{t(STATUS_LABEL[o.status])}</Badge>
                      {o.status !== 'delivered' && (
                        <select className="field h-8 w-28 rounded-xl px-2 text-xs" value="" onChange={(e) => change(o, e.target.value)} aria-label={t('Override')}>
                          <option value="">{t('Override')}</option>
                          {ALL.filter((s) => s !== o.status).map((s) => (
                            <option key={s} value={s}>
                              {t(STATUS_LABEL[s])}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={ClipboardList} title={t('No orders')} />
      )}
    </div>
  );
}
