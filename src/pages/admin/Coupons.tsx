import { useState } from 'react';
import { TicketPercent, Trash2 } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Field, Skeleton, Toggle } from '../../components/ui';

interface Coupon {
  id: number; code: string; kind: 'percent' | 'fixed'; value: number; max_discount: number | null; min_subtotal: number;
  max_uses: number | null; used_count: number; starts_at: string | null; expires_at: string | null; active: boolean;
}

const EMPTY = { code: '', kind: 'percent', value: '10', max_discount: '', min_subtotal: '0', max_uses: '', expires_at: '' };

export default function AdminCoupons() {
  const { t } = usePrefs();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Coupon[]>('/api/admin?r=coupons');
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string) => setF((x) => ({ ...x, [k]: v }));

  const create = async () => {
    setBusy(true);
    try {
      await api('/api/admin?r=coupons', { method: 'POST', body: { ...f, expires_at: f.expires_at ? new Date(`${f.expires_at}T23:59:59`).toISOString() : null } });
      toast.success(t('Saved'));
      setF(EMPTY);
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (c: Coupon, active: boolean) => {
    try {
      await api('/api/admin?r=coupons', { method: 'PUT', body: { id: c.id, active } });
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const remove = async (c: Coupon) => {
    try {
      await api(`/api/admin?r=coupons&id=${c.id}`, { method: 'DELETE' });
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Coupons')} sub={t('Discounts on the food subtotal (never on delivery). One use per customer.')} />
      <div className="card mb-6 grid gap-3 p-4 sm:grid-cols-3">
        <Field label={t('Code')}><input className="field" dir="ltr" value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="WELCOME10" /></Field>
        <Field label={t('Type')}>
          <select className="field" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            <option value="percent">{t('Percent (%)')}</option>
            <option value="fixed">{t('Fixed amount (DA)')}</option>
          </select>
        </Field>
        <Field label={t('Value')}><input className="field" type="number" value={f.value} onChange={(e) => set('value', e.target.value)} /></Field>
        {f.kind === 'percent' && <Field label={t('Max discount (DA)')}><input className="field" type="number" value={f.max_discount} onChange={(e) => set('max_discount', e.target.value)} /></Field>}
        <Field label={t('Minimum order (DA)')}><input className="field" type="number" value={f.min_subtotal} onChange={(e) => set('min_subtotal', e.target.value)} /></Field>
        <Field label={t('Max uses')}><input className="field" type="number" value={f.max_uses} onChange={(e) => set('max_uses', e.target.value)} placeholder={t('Unlimited')} /></Field>
        <Field label={t('Expires on')}><input className="field" type="date" value={f.expires_at} onChange={(e) => set('expires_at', e.target.value)} /></Field>
        <div className="flex items-end sm:col-span-3">
          <button className="btn btn-primary" disabled={busy} onClick={create}>{t('Create coupon')}</button>
        </div>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-40 rounded-3xl" />
      ) : data?.length ? (
        <div className="space-y-3">
          {data.map((c) => (
            <div key={c.id} className="card flex flex-wrap items-center gap-3 p-4">
              <Badge tone="brand"><span dir="ltr">{c.code}</span></Badge>
              <p className="flex-1 text-sm">
                {c.kind === 'percent' ? `${c.value}%` : `${c.value} DA`}
                {c.min_subtotal ? ` · ${t('min')} ${c.min_subtotal} DA` : ''}
                {c.expires_at ? ` · ${new Date(c.expires_at).toLocaleDateString()}` : ''}
                {' · '}{c.used_count}{c.max_uses ? `/${c.max_uses}` : ''} {t('uses')}
              </p>
              <Toggle checked={c.active} onChange={(v) => toggle(c, v)} />
              {c.used_count === 0 && (
                <button className="btn btn-ghost" aria-label={t('Delete')} onClick={() => remove(c)}><Trash2 className="size-4" /></button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={TicketPercent} title={t('No coupons yet')} />
      )}
    </div>
  );
}
