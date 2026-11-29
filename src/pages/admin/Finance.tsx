import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { fmtDate, money } from '../../lib/format';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Segmented, Skeleton, StatCard } from '../../components/ui';

interface Commission { id: number; amount: number; rate: number; status: string; created_at: string; restaurants: { name: string } | null; profiles: { full_name: string; email: string } | null; orders: { code: string; total: number } | null }
interface Sub { id: number; plan: string; price: number; status: string; created_at: string; ends_at: string | null; profiles: { full_name: string; email: string } | null }

export default function AdminFinance() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const [tab, setTab] = useState<'commissions' | 'subscriptions'>('commissions');
  const comms = useApi<Commission[]>('/api/admin?r=commissions');
  const subs = useApi<Sub[]>('/api/admin?r=subscriptions');

  const setComm = async (c: Commission, status: string) => {
    try {
      await api('/api/admin?r=commissions', { method: 'PUT', body: { id: c.id, status } });
      comms.reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const setSub = async (s: Sub, status: string) => {
    try {
      await api('/api/admin?r=subscriptions', { method: 'PUT', body: { id: s.id, status } });
      toast.success(t('Updated'));
      subs.reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const due = (comms.data ?? []).filter((c) => c.status === 'due').reduce((s, c) => s + c.amount, 0);
  const paid = (comms.data ?? []).filter((c) => c.status === 'paid').reduce((s, c) => s + c.amount, 0);

  return (
    <div>
      <PageHead
        title={t('Commissions & plans')}
        sub={t('Track platform revenue from orders and subscriptions')}
        action={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'commissions', label: t('Commissions') },
              { value: 'subscriptions', label: t('Subscriptions') },
            ]}
          />
        }
      />
      {tab === 'commissions' ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4">
            <StatCard icon={Wallet} label={t('Due from Livreurs')} value={money(due, lang)} tone="amber" />
            <StatCard icon={Wallet} label={t('Collected')} value={money(paid, lang)} tone="green" />
          </div>
          {comms.error ? (
            <ErrorState message={comms.error} onRetry={() => comms.reload()} />
          ) : comms.loading ? (
            <Skeleton className="h-64 rounded-3xl" />
          ) : comms.data!.length ? (
            <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
              {comms.data!.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  <div className="min-w-[160px] flex-1">
                    <p className="font-semibold">
                      {c.orders?.code} · {c.restaurants?.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {c.profiles?.full_name} · {fmtDate(c.created_at, lang, false)}
                    </p>
                  </div>
                  <span className="text-xs text-zinc-500">
                    {c.rate}% × {money((c.orders?.total ?? 0), lang)}
                  </span>
                  <b>{money(c.amount, lang)}</b>
                  <Badge tone={c.status === 'paid' ? 'green' : 'amber'}>{t(c.status === 'paid' ? 'Paid' : 'Due')}</Badge>
                  <button className="btn btn-ghost btn-sm" onClick={() => setComm(c, c.status === 'paid' ? 'due' : 'paid')}>
                    {c.status === 'paid' ? t('Mark due') : t('Mark paid')}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon={Wallet} title={t('No commissions yet')} />
          )}
        </>
      ) : subs.error ? (
        <ErrorState message={subs.error} onRetry={() => subs.reload()} />
      ) : subs.loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : subs.data!.length ? (
        <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
          {subs.data!.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-[160px] flex-1">
                <p className="font-semibold">{s.profiles?.full_name}</p>
                <p className="text-xs text-zinc-500">{s.profiles?.email}</p>
              </div>
              <span className="font-semibold uppercase">{s.plan}</span>
              <span>{money(s.price, lang)}</span>
              {s.ends_at && <span className="text-xs text-zinc-500">{t('until')} {fmtDate(s.ends_at, lang, false)}</span>}
              <Badge tone={s.status === 'active' ? 'green' : s.status === 'pending' ? 'amber' : 'zinc'}>{t(s.status[0].toUpperCase() + s.status.slice(1))}</Badge>
              {s.status !== 'active' && (
                <button className="btn btn-primary btn-sm" onClick={() => setSub(s, 'active')}>
                  {t('Activate (payment received)')}
                </button>
              )}
              {s.status === 'active' && (
                <button className="btn btn-danger btn-sm" onClick={() => setSub(s, 'cancelled')}>
                  {t('Cancel')}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={Wallet} title={t('No subscriptions yet.')} />
      )}
    </div>
  );
}
