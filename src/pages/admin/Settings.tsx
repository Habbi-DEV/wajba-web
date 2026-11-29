import { useEffect, useState } from 'react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useMeta } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { PageHead } from '../../layouts/DashShell';
import { ErrorState, Field, Skeleton, Spinner, Toggle } from '../../components/ui';

type S = Record<string, string | number | boolean | null>;

export default function AdminSettings() {
  const { t } = usePrefs();
  const meta = useMeta();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<S>('/api/admin?r=settings');
  const [s, setS] = useState<S | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setS(data), [data]);

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading || !s) return <Skeleton className="h-96 rounded-3xl" />;

  const num = (k: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className="field" type="number" value={String(s[k] ?? '')} onChange={(e) => setS({ ...s, [k]: e.target.value })} />
    </Field>
  );

  const save = async () => {
    setBusy(true);
    try {
      await api('/api/admin?r=settings', { method: 'PUT', body: s });
      toast.success(t('Settings saved'));
      meta.reload();
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHead title={t('Global settings')} sub={t('Business rules are applied server-side on every order')} />
      <div className="space-y-5">
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-display font-semibold sm:col-span-2">{t('Commission & monetization')}</h2>
          {num('commission_pct', t('Commission per completed order (%)'), t('Applied to the food subtotal'))}
          {num('pro_commission_pct', t('Pro subscriber commission (%)'))}
          {num('subscription_price', t('Pro subscription (DA / month)'))}
          {num('featured_fee', t('Featured offer fee (DA)'))}
          {num('sponsored_fee', t('Sponsored restaurant (DA / month)'))}
          {num('premium_price', t('Customer Premium (DA / month)'))}
          {num('premium_delivery_discount_pct', t('Premium delivery discount (%)'))}
        </section>
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-display font-semibold sm:col-span-2">{t('Operations')}</h2>
          {num('max_pending_orders', t('Max pending orders per customer'))}
          <Field label={t('Support phone')}>
            <input className="field" value={String(s.support_phone ?? '')} onChange={(e) => setS({ ...s, support_phone: e.target.value })} dir="ltr" />
          </Field>
          <Field label={t('Support email')}>
            <input className="field" value={String(s.support_email ?? '')} onChange={(e) => setS({ ...s, support_email: e.target.value })} dir="ltr" />
          </Field>
          <label className="flex items-center gap-3 text-sm sm:col-span-2">
            <Toggle checked={Boolean(s.auto_approve_offers)} onChange={(v) => setS({ ...s, auto_approve_offers: v })} /> {t('Auto-approve new offers from authorized restaurants')}
          </label>
          <label className="flex items-center gap-3 text-sm sm:col-span-2">
            <Toggle checked={Boolean(s.maintenance)} onChange={(v) => setS({ ...s, maintenance: v })} /> {t('Maintenance mode (pause new orders)')}
          </label>
        </section>
        <button className="btn btn-primary h-12 w-full sm:w-auto sm:px-8" onClick={save} disabled={busy}>
          {busy && <Spinner className="size-4 text-white" />} {t('Save settings')}
        </button>
      </div>
    </div>
  );
}
