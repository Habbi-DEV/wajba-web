import { Link } from 'react-router-dom';
import { BellOff, CheckCheck } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Notification } from '../../lib/types';
import { timeAgo } from '../../lib/format';
import { Empty, ErrorState, Skeleton, cx } from '../../components/ui';

export default function Notifications() {
  const { t, lang } = usePrefs();
  const { data, loading, error, reload } = useApi<Notification[]>('/api/me?r=notifications');
  const markAll = async () => {
    await api('/api/me?r=notifications', { method: 'PUT', body: {} });
    reload(true);
  };
  const markOne = (id: number) => api('/api/me?r=notifications', { method: 'PUT', body: { id } }).then(() => reload(true));
  const unread = (data ?? []).filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-2xl pt-4 md:pt-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold tracking-tight">{t('Notifications')}</h1>
        {unread > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={markAll}>
            <CheckCheck className="size-4" /> {t('Mark all read')}
          </button>
        )}
      </div>
      <div className="mt-5 space-y-2">
        {error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : loading ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)
        ) : data && data.length ? (
          data.map((n) => (
            <Link
              key={n.id}
              to={n.link || '#'}
              onClick={() => !n.read && markOne(n.id)}
              className={cx('card flex items-start gap-3 p-4 transition hover:border-brand-300', !n.read && 'border-brand-200 bg-brand-50/50 dark:border-brand-500/30 dark:bg-brand-500/5')}
            >
              <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-zinc-300 dark:bg-zinc-700' : 'bg-brand-500')} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{n.title}</p>
                <p className="text-sm text-zinc-500">{n.body}</p>
              </div>
              <span className="shrink-0 text-[11px] text-zinc-400">{timeAgo(n.created_at, lang)}</span>
            </Link>
          ))
        ) : (
          <Empty icon={BellOff} title={t('You’re all caught up')} />
        )}
      </div>
    </div>
  );
}
