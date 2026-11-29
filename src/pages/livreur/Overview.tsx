import { Link } from 'react-router-dom';
import { ClipboardList, CheckCircle2, Clock, Tag, Wallet, TrendingUp, ArrowRight, Store } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useApi } from '../../lib/useApi';
import type { Offer, Order } from '../../lib/types';
import { money, timeAgo } from '../../lib/format';
import { STATUS_LABEL, STATUS_TONE } from '../../lib/status';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Skeleton, StatCard } from '../../components/ui';

interface Overview {
  stats: { total: number; pending: number; active: number; completed: number; rejected: number; active_offers: number; sales: number; earnings: number; commission: number; restaurants: number; pending_restaurants: number };
  recent: Order[];
  popular: Offer[];
  commission_pct: number;
}

export default function LivreurOverview() {
  const { t, lang } = usePrefs();
  const { data, loading, error, reload } = useApi<Overview>('/api/livreur?r=overview');

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading || !data)
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-3xl" />
        ))}
      </div>
    );
  const s = data.stats;

  return (
    <div>
      <PageHead
        title={t('Overview')}
        sub={t('Commission rate: {p}% of food price', { p: data.commission_pct })}
        action={
          <Link to="/livreur/offers" className="btn btn-primary">
            <Tag className="size-4" /> {t('New offer')}
          </Link>
        }
      />
      {s.restaurants === 0 && (
        <div className="card mb-6 flex flex-wrap items-center gap-4 p-5">
          <Store className="size-8 text-brand-500" />
          <div className="flex-1">
            <p className="font-semibold">{t('Add your first restaurant')}</p>
            <p className="text-sm text-zinc-500">{t('Restaurants must be authorized by an admin before their offers go live.')}</p>
          </div>
          <Link to="/livreur/restaurants" className="btn btn-primary btn-sm">
            {t('Add restaurant')}
          </Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={Wallet} label={t('Earnings')} value={money(s.earnings, lang)} hint={t('After platform commission')} tone="brand" />
        <StatCard icon={TrendingUp} label={t('Sales')} value={money(s.sales, lang)} hint={t('Commission: {x}', { x: money(s.commission, lang) })} />
        <StatCard icon={ClipboardList} label={t('Total orders')} value={s.total} />
        <StatCard icon={Clock} label={t('Pending orders')} value={s.pending} tone="amber" hint={t('{n} in progress', { n: s.active })} />
        <StatCard icon={CheckCircle2} label={t('Completed')} value={s.completed} tone="green" />
        <StatCard icon={Tag} label={t('Active offers')} value={s.active_offers} />
        <StatCard icon={Store} label={t('Restaurants')} value={s.restaurants} hint={s.pending_restaurants ? t('{n} awaiting approval', { n: s.pending_restaurants }) : undefined} />
        <StatCard icon={ClipboardList} label={t('Rejected / cancelled')} value={s.rejected} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display font-semibold">{t('Recent orders')}</h2>
            <Link to="/livreur/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
              {t('See all')} <ArrowRight className="size-3.5 rtl:rotate-180" />
            </Link>
          </div>
          {data.recent.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {data.recent.map((o) => (
                <li key={o.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {o.code} · {o.customer_name}
                    </p>
                    <p className="truncate text-xs text-zinc-500">{o.order_items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}</p>
                  </div>
                  <div className="text-end">
                    <Badge tone={STATUS_TONE[o.status]}>{t(STATUS_LABEL[o.status])}</Badge>
                    <p className="mt-1 text-[11px] text-zinc-400">{timeAgo(o.created_at, lang)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={ClipboardList} title={t('No orders yet')} />
          )}
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-display font-semibold">{t('Popular offers')}</h2>
          {data.popular.length ? (
            <ul className="space-y-3">
              {data.popular.map((o, i) => (
                <li key={o.id} className="flex items-center gap-3">
                  <span className="w-4 font-display text-sm font-bold text-zinc-400">{i + 1}</span>
                  <img src={o.image_url} alt="" className="size-11 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{o.title}</p>
                    <p className="text-xs text-zinc-500">
                      {t('{n} sold', { n: o.orders_count })} · {t('{n} views', { n: o.views })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={Tag} title={t('No offers yet')} />
          )}
        </section>
      </div>
    </div>
  );
}
