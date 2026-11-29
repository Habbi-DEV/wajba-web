import { useState } from 'react';
import { MessageSquareWarning } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Modal, Skeleton, cx } from '../../components/ui';

interface C { id: number; subject: string; message: string; status: string; response: string | null; created_at: string; profiles: { full_name: string; email: string; phone: string | null } | null; orders: { code: string } | null }

export default function AdminComplaints() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<C[]>('/api/admin?r=complaints');
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [active, setActive] = useState<C | null>(null);
  const [resp, setResp] = useState('');
  const list = (data ?? []).filter((c) => c.status === tab);

  const resolve = async (status: string) => {
    if (!active) return;
    try {
      await api('/api/admin?r=complaints', { method: 'PUT', body: { id: active.id, status, response: resp } });
      toast.success(t('Updated'));
      setActive(null);
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Complaints & reports')} sub={t('Respond to customers and resolve issues')} />
      <div className="mb-4 flex gap-2">
        {(['open', 'resolved'] as const).map((s) => (
          <button key={s} onClick={() => setTab(s)} className={cx('chip', tab === s && 'chip-active')}>
            {t(s === 'open' ? 'Open' : 'Resolved')} <span className="opacity-70">{(data ?? []).filter((c) => c.status === s).length}</span>
          </button>
        ))}
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : list.length ? (
        <div className="space-y-3">
          {list.map((c) => (
            <button key={c.id} onClick={() => { setActive(c); setResp(c.response || ''); }} className="card block w-full cursor-pointer p-4 text-start transition hover:border-brand-300">
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 font-semibold">{c.subject}</p>
                {c.orders && <Badge>{c.orders.code}</Badge>}
                <Badge tone={c.status === 'open' ? 'amber' : 'green'}>{t(c.status === 'open' ? 'Open' : 'Resolved')}</Badge>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{c.message}</p>
              <p className="mt-2 text-xs text-zinc-400">
                {c.profiles?.full_name} · {c.profiles?.email} · {timeAgo(c.created_at, lang)}
              </p>
            </button>
          ))}
        </div>
      ) : (
        <Empty icon={MessageSquareWarning} title={t('Nothing here')} />
      )}
      <Modal open={!!active} onClose={() => setActive(null)} title={active?.subject ?? ''}>
        {active && (
          <div className="space-y-3">
            <p className="rounded-2xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800">{active.message}</p>
            <p className="text-xs text-zinc-500">
              {active.profiles?.full_name} · <span dir="ltr">{active.profiles?.phone}</span> · {active.profiles?.email}
            </p>
            <textarea className="field h-28 py-3" placeholder={t('Your response (sent as a notification)')} value={resp} onChange={(e) => setResp(e.target.value)} />
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => resolve('open')}>
                {t('Reply & keep open')}
              </button>
              <button className="btn btn-primary flex-1" onClick={() => resolve('resolved')}>
                {t('Resolve')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
