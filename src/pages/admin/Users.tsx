import { useState } from 'react';
import { Search, Users as UsersIcon } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { fmtDate } from '../../lib/format';
import type { Profile } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Skeleton, cx } from '../../components/ui';

export default function AdminUsers() {
  const { t, lang } = usePrefs();
  const { user } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const { data, loading, error, reload, setData } = useApi<Profile[]>(`/api/admin?r=users${role ? `&role=${role}` : ''}`);
  const list = (data ?? []).filter((u) => !q || `${u.full_name} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()));

  const update = async (u: Profile, patch: Partial<Profile>) => {
    try {
      const res = await api<Profile>('/api/admin?r=users', { method: 'PUT', body: { id: u.id, ...patch } });
      setData((d) => (d ? d.map((x) => (x.id === u.id ? res : x)) : d));
      toast.success(t('Updated'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Users')} sub={t('Approve Livreurs, suspend accounts and manage premium plans')} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {['', 'customer', 'livreur', 'admin'].map((r) => (
          <button key={r} onClick={() => setRole(r)} className={cx('chip', role === r && 'chip-active')}>
            {t(r === '' ? 'All' : r === 'customer' ? 'Customers' : r === 'livreur' ? 'Livreurs' : 'Admins')}
          </button>
        ))}
        <div className="relative ms-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
          <input className="field h-10 ps-9" placeholder={t('Search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : list.length ? (
        <div className="card divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
          {list.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex size-10 items-center justify-center rounded-2xl bg-zinc-100 font-display font-bold dark:bg-zinc-800">{(u.full_name || '?').slice(0, 1)}</div>
              <div className="min-w-[180px] flex-1">
                <p className="font-semibold">
                  {u.full_name} {u.id === user?.id && <span className="text-xs text-zinc-400">({t('you')})</span>}
                </p>
                <p className="text-xs text-zinc-500">
                  {u.email} · <span dir="ltr">{u.phone || '—'}</span> · {fmtDate(u.created_at, lang, false)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="brand">{t(u.role === 'livreur' ? 'Livreur' : u.role === 'admin' ? 'Admin' : 'Customer')}</Badge>
                <Badge tone={u.status === 'active' ? 'green' : u.status === 'pending' ? 'amber' : 'red'}>{t(u.status === 'active' ? 'Active' : u.status === 'pending' ? 'Pending approval' : 'Suspended')}</Badge>
                {u.plan !== 'free' && <Badge tone="amber">{u.plan}</Badge>}
              </div>
              {u.id !== user?.id && u.role !== 'admin' && (
                <div className="flex flex-wrap gap-2">
                  {u.status !== 'active' && (
                    <button className="btn btn-primary btn-sm" onClick={() => update(u, { status: 'active' })}>
                      {u.status === 'pending' ? t('Approve') : t('Reactivate')}
                    </button>
                  )}
                  {u.status !== 'suspended' && (
                    <button className="btn btn-danger btn-sm" onClick={() => window.confirm(t('Suspend {n}?', { n: u.full_name })) && update(u, { status: 'suspended' })}>
                      {t('Suspend')}
                    </button>
                  )}
                  {u.role === 'customer' && (
                    <button className="btn btn-ghost btn-sm" onClick={() => update(u, { plan: u.plan === 'premium' ? 'free' : 'premium' })}>
                      {u.plan === 'premium' ? t('Remove premium') : t('Make premium')}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={UsersIcon} title={t('No users found')} />
      )}
    </div>
  );
}
