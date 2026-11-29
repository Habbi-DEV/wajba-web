import { Link } from 'react-router-dom';
import { Users, Bike, Store, Tag, TrendingUp, Wallet, Crown, MessageSquareWarning } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useApi } from '../../lib/useApi';
import { money } from '../../lib/format';
import { STATUS_LABEL, STATUS_TONE } from '../../lib/status';
import type { OrderStatus } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import { Badge, BarChart, ErrorState, Skeleton, StatCard } from '../../components/ui';

interface O {
  users: { customers: number; livreurs: number; pending_livreurs: number; suspended: number; premium: number };
  restaurants: { total: number; pending: number };
  offers: { total: number; pending: number; live: number };
  orders: { total: number; byStatus: Record<string, number> };
  gmv: number;
  commission: { due: number; paid: number };
  subscriptions: { active: number; pending: number; mrr: number };
  complaints_open: number;
  days: { date: string; orders: number; revenue: number; commission: number }[];
  top: { name: string; revenue: number }[];
}

export default function AdminOverview() {
  const { t, lang } = usePrefs();
  const { data, loading, error, reload } = useApi<O>('/api/admin?r=overview');
  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading || !data)
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-3xl" />
        ))}
      </div>
    );
  const label = (d: string) => new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'fr-FR', { day: 'numeric', month: 'short' });
  const alerts = [
    { n: data.users.pending_livreurs, l: t('Livreurs awaiting approval'), to: '/admin/users' },
    { n: data.restaurants.pending, l: t('Restaurants awaiting authorization'), to: '/admin/restaurants' },
    { n: data.offers.pending, l: t('Offers awaiting moderation'), to: '/admin/offers' },
    { n: data.subscriptions.pending, l: t('Subscription requests'), to: '/admin/finance' },
    { n: data.complaints_open, l: t('Open complaints'), to: '/admin/complaints' },
  ].filter((a) => a.n > 0);

  return (
    <div>
      <PageHead title={t('Platform overview')} sub={t('Real-time health of the Wajba marketplace')} />
      {alerts.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {alerts.map((a) => (
            <Link key={a.to + a.l} to={a.to} className="inline-flex items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300">
              <span className="flex size-6 items-center justify-center rounded-full bg-amber-500 text-xs text-white">{a.n}</span>
              {a.l}
            </Link>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={TrendingUp} label={t('GMV (delivered)')} value={money(data.gmv, lang)} tone="brand" />
        <StatCard icon={Wallet} label={t('Commission earned')} value={money(data.commission.due + data.commission.paid, lang)} hint={`${t('Due')}: ${money(data.commission.due, lang)}`} tone="green" />
        <StatCard icon={Crown} label={t('Subscriptions MRR')} value={money(data.subscriptions.mrr, lang)} hint={t('{n} active Pro', { n: data.subscriptions.active })} />
        <StatCard icon={MessageSquareWarning} label={t('Open complaints')} value={data.complaints_open} tone="amber" />
        <StatCard icon={Users} label={t('Customers')} value={data.users.customers} hint={t('{n} premium', { n: data.users.premium })} />
        <StatCard icon={Bike} label={t('Livreurs')} value={data.users.livreurs} hint={t('{n} pending', { n: data.users.pending_livreurs })} />
        <StatCard icon={Store} label={t('Restaurants')} value={data.restaurants.total} hint={t('{n} pending', { n: data.restaurants.pending })} />
        <StatCard icon={Tag} label={t('Live offers')} value={`${data.offers.live} / ${data.offers.total}`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="card p-5">
          <h2 className="mb-4 font-display font-semibold">{t('Orders — last 14 days')}</h2>
          <BarChart data={data.days.map((d) => ({ label: label(d.date), value: d.orders }))} />
          <h2 className="mt-6 mb-4 font-display font-semibold">{t('Platform commission — last 14 days')}</h2>
          <BarChart data={data.days.map((d) => ({ label: label(d.date), value: d.commission }))} format={(v) => money(v, lang)} height={110} />
        </section>
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-display font-semibold">{t('Orders by status')}</h2>
            <div className="flex flex-wrap gap-2">
              {Object.entries(data.orders.byStatus).map(([s, n]) => (
                <Badge key={s} tone={STATUS_TONE[s as OrderStatus]}>
                  {t(STATUS_LABEL[s as OrderStatus])}: {n}
                </Badge>
              ))}
            </div>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 font-display font-semibold">{t('Top restaurants')}</h2>
            <ul className="space-y-2 text-sm">
              {data.top.map((r, i) => (
                <li key={r.name} className="flex justify-between">
                  <span>
                    <b className="text-zinc-400">{i + 1}.</b> {r.name}
                  </span>
                  <b>{money(r.revenue, lang)}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
