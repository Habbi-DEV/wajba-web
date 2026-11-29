import { useState } from 'react';
import { Store, MapPin, FileText } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useWilayaName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Restaurant } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Field, Modal, Skeleton, Toggle, cx } from '../../components/ui';

export default function AdminRestaurants() {
  const { t } = usePrefs();
  const wName = useWilayaName();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Restaurant[]>('/api/admin?r=restaurants');
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [rejecting, setRejecting] = useState<Restaurant | null>(null);
  const [note, setNote] = useState('');
  const list = (data ?? []).filter((r) => r.status === tab);

  const update = async (id: number, patch: Record<string, unknown>) => {
    try {
      await api('/api/admin?r=restaurants', { method: 'PUT', body: { id, ...patch } });
      toast.success(t('Updated'));
      reload(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Restaurant authorization')} sub={t('Verify ownership/authorization before restaurants go live')} />
      <div className="mb-4 flex gap-2">
        {(['pending', 'approved', 'rejected'] as const).map((s) => (
          <button key={s} onClick={() => setTab(s)} className={cx('chip', tab === s && 'chip-active')}>
            {t(s === 'pending' ? 'Awaiting authorization' : s === 'approved' ? 'Authorized' : 'Rejected')} <span className="opacity-70">{(data ?? []).filter((r) => r.status === s).length}</span>
          </button>
        ))}
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : list.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex items-start gap-3">
                <img src={r.logo_url || '/favicon.svg'} alt="" className="size-14 rounded-2xl object-cover" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-semibold">{r.name}</h3>
                  <p className="flex items-center gap-1 text-xs text-zinc-500">
                    <MapPin className="size-3" /> {r.address}, {r.commune}, {wName(r.wilaya_id)}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
                    <FileText className="size-3" /> RC: <b dir="ltr">{r.rc_number}</b> · <span dir="ltr">{r.phone}</span>
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {t('Submitted by')}: <b>{r.profiles?.full_name}</b> ({r.profiles?.email})
                  </p>
                </div>
                <Badge tone={r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : 'red'}>{t(r.status === 'approved' ? 'Authorized' : r.status === 'pending' ? 'Pending' : 'Rejected')}</Badge>
              </div>
              {r.description && <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">{r.description}</p>}
              {r.admin_note && <p className="mt-2 text-xs text-red-500">{r.admin_note}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {r.status !== 'approved' && (
                  <button className="btn btn-primary btn-sm" onClick={() => update(r.id, { status: 'approved' })}>
                    {t('Authorize')}
                  </button>
                )}
                {r.status !== 'rejected' && (
                  <button className="btn btn-danger btn-sm" onClick={() => { setRejecting(r); setNote(''); }}>
                    {t('Reject')}
                  </button>
                )}
                {r.status === 'approved' && (
                  <>
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <Toggle checked={r.sponsored} onChange={(v) => update(r.id, { sponsored: v })} /> {t('Sponsored')}
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <Toggle checked={r.active} onChange={(v) => update(r.id, { active: v })} /> {t('Listed')}
                    </label>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={Store} title={t('Nothing here')} />
      )}
      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={`${t('Reject')} ${rejecting?.name ?? ''}`}>
        <Field label={t('Reason (sent to the Livreur)')}>
          <textarea className="field h-24 py-3" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <button
          className="btn btn-danger mt-3 w-full"
          onClick={async () => {
            if (!rejecting) return;
            await update(rejecting.id, { status: 'rejected', admin_note: note || t('Authorization could not be verified') });
            setRejecting(null);
          }}
        >
          {t('Confirm rejection')}
        </button>
      </Modal>
    </div>
  );
}
