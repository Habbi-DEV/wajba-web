import { useState } from 'react';
import { Crown, Check, Sparkles, Megaphone } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { fmtDate, money } from '../../lib/format';
import { PageHead } from '../../layouts/DashShell';
import { Badge, ErrorState, Skeleton, Spinner } from '../../components/ui';

interface Sub { id: number; plan: string; price: number; status: string; starts_at: string | null; ends_at: string | null; created_at: string }
interface P { subscriptions: Sub[]; plan: string; price: number; commission_pct: number; pro_commission_pct: number; featured_fee: number; sponsored_fee: number }

export default function LivreurPlan() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const { refreshProfile } = useAuth();
  const { data, loading, error, reload } = useApi<P>('/api/livreur?r=subscription');
  const [busy, setBusy] = useState(false);

  const subscribe = async () => {
    setBusy(true);
    try {
      await api('/api/livreur?r=subscription', { method: 'POST', body: { plan: 'pro' } });
      toast.success(t('Subscription requested. An admin will activate it after payment.'));
      reload(true);
      refreshProfile();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading || !data) return <Skeleton className="h-80 rounded-3xl" />;
  const hasOpen = data.subscriptions.some((s) => ['pending', 'active'].includes(s.status));

  return (
    <div>
      <PageHead title={t('Plan & billing')} sub={t('Reduce your commission and boost visibility')} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <p className="text-sm font-semibold text-zinc-500">{t('Free')}</p>
          <p className="mt-1 font-display text-3xl font-bold">0 DA</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex gap-2"><Check className="size-4 text-emerald-500" /> {t('{p}% commission per completed order', { p: data.commission_pct })}</li>
            <li className="flex gap-2"><Check className="size-4 text-emerald-500" /> {t('Unlimited offers')}</li>
          </ul>
          {data.plan !== 'pro' && <Badge tone="green" className="mt-5">{t('Current plan')}</Badge>}
        </div>
        <div className="relative overflow-hidden rounded-3xl bg-ink p-6 text-white shadow-lift dark:bg-zinc-900">
          <div className="absolute -end-10 -top-10 size-40 rounded-full bg-brand-500/30 blur-2xl" />
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-400"><Crown className="size-4" /> Pro</p>
          <p className="mt-1 font-display text-3xl font-bold">{money(data.price, lang)}<span className="text-base font-medium text-zinc-400"> / {t('month')}</span></p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex gap-2"><Check className="size-4 text-brand-400" /> {t('Only {p}% commission', { p: data.pro_commission_pct })}</li>
            <li className="flex gap-2"><Check className="size-4 text-brand-400" /> {t('Priority support')}</li>
            <li className="flex gap-2"><Check className="size-4 text-brand-400" /> {t('Pro badge on your profile')}</li>
          </ul>
          {data.plan === 'pro' ? (
            <Badge tone="brand" className="mt-5">{t('Current plan')}</Badge>
          ) : (
            <button className="btn btn-primary mt-5 w-full" onClick={subscribe} disabled={busy || hasOpen}>
              {busy && <Spinner className="size-4 text-white" />} {hasOpen ? t('Request pending') : t('Upgrade to Pro')}
            </button>
          )}
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card flex gap-3 p-5">
          <Sparkles className="size-6 shrink-0 text-brand-500" />
          <div>
            <p className="font-semibold">{t('Featured offers')}</p>
            <p className="text-sm text-zinc-500">{t('Request featured placement on any offer ({x} per offer). Admin approves.', { x: money(data.featured_fee, lang) })}</p>
          </div>
        </div>
        <div className="card flex gap-3 p-5">
          <Megaphone className="size-6 shrink-0 text-brand-500" />
          <div>
            <p className="font-semibold">{t('Sponsored restaurant')}</p>
            <p className="text-sm text-zinc-500">{t('Appear first in restaurant lists for {x}/month. Contact support.', { x: money(data.sponsored_fee, lang) })}</p>
          </div>
        </div>
      </div>
      <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Subscription history')}</h2>
      <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
        {data.subscriptions.length ? (
          data.subscriptions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span className="font-semibold uppercase">{s.plan}</span>
              <span>{money(s.price, lang)}</span>
              <span className="text-zinc-500">{s.ends_at ? `${t('until')} ${fmtDate(s.ends_at, lang, false)}` : fmtDate(s.created_at, lang, false)}</span>
              <Badge tone={s.status === 'active' ? 'green' : s.status === 'pending' ? 'amber' : 'zinc'}>{t(s.status[0].toUpperCase() + s.status.slice(1))}</Badge>
            </div>
          ))
        ) : (
          <p className="p-4 text-sm text-zinc-500">{t('No subscriptions yet.')}</p>
        )}
      </div>
    </div>
  );
}
