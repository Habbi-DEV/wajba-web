import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt, ChevronRight } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useApi } from '../../lib/useApi';
import type { Order } from '../../lib/types';
import { money, timeAgo } from '../../lib/format';
import { STATUS_LABEL, STATUS_TONE } from '../../lib/status';
import { Badge, Empty, ErrorState, Segmented, Skeleton } from '../../components/ui';

export default function Orders() {
  const { t, lang } = usePrefs();
  const { data, loading, error, reload } = useApi<Order[]>('/api/me?r=orders');
  const [tab, setTab] = useState<'active' | 'past'>('active');
  const list = (data ?? []).filter((o) => (tab === 'active' ? !['delivered', 'rejected', 'cancelled'].includes(o.status) : ['delivered', 'rejected', 'cancelled'].includes(o.status)));

  return (
    <div className="pt-4 md:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('My orders')}</h1>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'active', label: t('Active') },
            { value: 'past', label: t('History') },
          ]}
        />
      </div>
      <div className="mt-5 space-y-3">
        {error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : loading ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-3xl" />)
        ) : list.length ? (
          list.map((o) => (
            <Link key={o.id} to={`/orders/${o.id}`} className="card flex items-center gap-4 p-4 transition hover:border-brand-300">
              <img src={o.order_items[0]?.image_url || o.restaurants?.logo_url || '/favicon.svg'} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-semibold">{o.restaurants?.name}</span>
                  <Badge tone={STATUS_TONE[o.status]}>{t(STATUS_LABEL[o.status])}</Badge>
                </div>
                <p className="truncate text-xs text-zinc-500">{o.order_items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  {o.code} · {timeAgo(o.created_at, lang)}
                </p>
              </div>
              <div className="text-end">
                <p className="font-display font-bold">{money(o.total, lang)}</p>
                <ChevronRight className="ms-auto mt-1 size-4 text-zinc-400 rtl:rotate-180" />
              </div>
            </Link>
          ))
        ) : (
          <Empty icon={Receipt} title={tab === 'active' ? t('No active orders') : t('No past orders yet')} action={<Link to="/" className="btn btn-primary">{t('Browse offers')}</Link>} />
        )}
      </div>
    </div>
  );
}
