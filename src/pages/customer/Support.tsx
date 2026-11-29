import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LifeBuoy, Mail, Phone } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useMeta } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Order } from '../../lib/types';
import { timeAgo } from '../../lib/format';
import { Badge, Empty, ErrorState, Field, Skeleton, Spinner } from '../../components/ui';

interface Complaint { id: number; subject: string; message: string; status: string; response: string | null; created_at: string; order_id: number | null }

export default function Support() {
  const { t, lang } = usePrefs();
  const { settings } = useMeta();
  const toast = useToast();
  const [sp] = useSearchParams();
  const list = useApi<Complaint[]>('/api/me?r=complaints');
  const orders = useApi<Order[]>('/api/me?r=orders');
  const [orderId, setOrderId] = useState(sp.get('order') || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (subject.trim().length < 3) er.subject = t('Please add a subject');
    if (message.trim().length < 10) er.message = t('Please describe the problem (10 characters minimum)');
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await api('/api/me?r=complaints', { method: 'POST', body: { subject, message, order_id: orderId || null } });
      toast.success(t('Ticket sent. Our team will reply soon.'));
      setSubject('');
      setMessage('');
      list.reload(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl pt-4 md:pt-8">
      <h1 className="font-display text-2xl font-bold tracking-tight">{t('Help & support')}</h1>
      {settings && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {settings.support_phone && (
            <a href={`tel:${settings.support_phone}`} className="card flex items-center gap-2 p-4 text-sm font-semibold">
              <Phone className="size-4 text-brand-500" /> <span dir="ltr">{settings.support_phone}</span>
            </a>
          )}
          {settings.support_email && (
            <a href={`mailto:${settings.support_email}`} className="card flex items-center gap-2 truncate p-4 text-sm font-semibold">
              <Mail className="size-4 shrink-0 text-brand-500" /> <span className="truncate">{settings.support_email}</span>
            </a>
          )}
        </div>
      )}
      <form onSubmit={submit} className="card mt-4 space-y-3 p-5">
        <h2 className="font-display font-semibold">{t('Report a problem')}</h2>
        <Field label={t('Related order (optional)')}>
          <select className="field" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">{t('None')}</option>
            {(orders.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.code} — {o.restaurants?.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Subject')} error={errs.subject}>
          <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} />
        </Field>
        <Field label={t('Message')} error={errs.message}>
          <textarea className="field h-28 py-3" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
        </Field>
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy && <Spinner className="size-4 text-white" />} {t('Send')}
        </button>
      </form>
      <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('My tickets')}</h2>
      <div className="space-y-3">
        {list.error ? (
          <ErrorState message={list.error} onRetry={() => list.reload()} />
        ) : list.loading ? (
          <Skeleton className="h-20 rounded-3xl" />
        ) : list.data && list.data.length ? (
          list.data.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{c.subject}</p>
                <Badge tone={c.status === 'open' ? 'amber' : 'green'}>{t(c.status === 'open' ? 'Open' : 'Resolved')}</Badge>
              </div>
              <p className="mt-1 text-sm text-zinc-500">{c.message}</p>
              {c.response && <p className="mt-2 rounded-xl bg-brand-50 p-3 text-sm dark:bg-brand-500/10"><b>{t('Support')}:</b> {c.response}</p>}
              <p className="mt-2 text-[11px] text-zinc-400">{timeAgo(c.created_at, lang)}</p>
            </div>
          ))
        ) : (
          <Empty icon={LifeBuoy} title={t('No tickets yet')} />
        )}
      </div>
    </div>
  );
}
