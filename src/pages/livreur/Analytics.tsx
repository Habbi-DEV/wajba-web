import { useState } from 'react';
import { BarChart3, Eye, Percent, TrendingUp, Wallet, CheckCircle2 } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useApi } from '../../lib/useApi';
import { money } from '../../lib/format';
import { PageHead } from '../../layouts/DashShell';
import { BarChart, Empty, ErrorState, Segmented, Skeleton, StatCard } from '../../components/ui';

interface A {
  days: { date: string; orders: number; delivered: number; revenue: number }[];
  totals: { orders: number; delivered: number; revenue: number; earnings: number; commission: number; views: number; conversion: number; acceptance: number };
  best: { title: string; qty: number; revenue: number }[];
  restaurants: { name: string; orders: number; revenue: number }[];
  offers: { title: string; views: number; orders: number; conversion: number }[];
}

export default function LivreurAnalytics() {
  const { t, lang } = usePrefs();
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useApi<A>(`/api/livreur?r=analytics&days=${days}`);
  const label = (d: string) => new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' });

  return (
    <div>
      <PageHead
        title={t('Analytics')}
        sub={t('Sales, views and conversion for your restaurants')}
        action={
          <Segmented
            value={days}
            onChange={setDays}
            options={[
              { value: 7, label: t('Week') },
              { value: 30, label: t('Month') },
              { value: 90, label: t('Quarter') },
            ]}
          />
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading || !data ? (
        <div className="grid gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-3xl" />
          ))}
          <Skeleton className="h-72 rounded-3xl lg:col-span-4" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard icon={TrendingUp} label={t('Revenue (delivered)')} value={money(data.totals.revenue, lang)} tone="brand" />
            <StatCard icon={Wallet} label={t('Your earnings')} value={money(data.totals.earnings, lang)} tone="green" />
            <StatCard icon={CheckCircle2} label={t('Orders / delivered')} value={`${data.totals.orders} / ${data.totals.delivered}`} hint={t('Acceptance rate {p}%', { p: data.totals.acceptance })} />
            <StatCard icon={Percent} label={t('Conversion rate')} value={`${data.totals.conversion}%`} hint={t('{n} total views', { n: data.totals.views })} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-4 font-display font-semibold">{t('Daily revenue')}</h2>
              <BarChart data={data.days.map((d) => ({ label: label(d.date), value: d.revenue }))} format={(v) => money(v, lang)} />
            </section>
            <section className="card p-5">
              <h2 className="mb-4 font-display font-semibold">{t('Daily orders')}</h2>
              <BarChart data={data.days.map((d) => ({ label: label(d.date), value: d.orders }))} />
            </section>
            <section className="card p-5">
              <h2 className="mb-3 font-display font-semibold">{t('Best-selling products')}</h2>
              {data.best.length ? (
                <ul className="space-y-3">
                  {data.best.map((b) => {
                    const max = data.best[0].qty || 1;
                    return (
                      <li key={b.title}>
                        <div className="flex justify-between text-sm">
                          <span className="truncate font-medium">{b.title}</span>
                          <span className="shrink-0 text-zinc-500">
                            {b.qty} · {money(b.revenue, lang)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(b.qty / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty icon={BarChart3} title={t('No sales in this period')} />
              )}
            </section>
            <section className="card p-5">
              <h2 className="mb-3 font-display font-semibold">{t('Popular restaurants')}</h2>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.restaurants.map((r) => (
                  <li key={r.name} className="flex justify-between py-2.5 text-sm">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-zinc-500">
                      {t('{n} orders', { n: r.orders })} · <b className="text-ink dark:text-white">{money(r.revenue, lang)}</b>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card overflow-x-auto p-5 lg:col-span-2">
              <h2 className="mb-3 font-display font-semibold">{t('Offer views & conversion')}</h2>
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-start text-xs text-zinc-500">
                    <th className="py-2 text-start font-medium">{t('Offer')}</th>
                    <th className="py-2 text-end font-medium">
                      <Eye className="inline size-3.5" /> {t('Views')}
                    </th>
                    <th className="py-2 text-end font-medium">{t('Sold')}</th>
                    <th className="py-2 text-end font-medium">{t('Conversion')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.offers.map((o) => (
                    <tr key={o.title}>
                      <td className="py-2.5 font-medium">{o.title}</td>
                      <td className="py-2.5 text-end">{o.views}</td>
                      <td className="py-2.5 text-end">{o.orders}</td>
                      <td className="py-2.5 text-end font-semibold text-brand-600">{o.conversion}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
