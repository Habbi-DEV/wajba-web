import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePrefs } from '../contexts/PrefsContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import supabase from '../lib/supabase';
import type { Notification } from '../lib/types';
import { cx } from './ui';

export function useUnread() {
  const { user } = useAuth();
  const toast = useToast();
  const [count, setCount] = useState(0);
  const load = useCallback(async () => {
    if (!user) return setCount(0);
    try {
      const list = await api<Notification[]>('/api/me?r=notifications');
      setCount(list.filter((n) => !n.read).length);
    } catch {
      /* silent */
    }
  }, [user]);
  useEffect(() => {
    load();
    if (!user) return;
    const iv = setInterval(load, 30000);
    const ch = supabase
      .channel(`notif-${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, (p) => {
        toast.info((p.new as Notification).title);
        load();
      })
      .subscribe();
    return () => {
      clearInterval(iv);
      supabase.removeChannel(ch);
    };
  }, [load, user]); // eslint-disable-line react-hooks/exhaustive-deps
  return count;
}

export default function NotificationBell({ className = '' }: { className?: string }) {
  const count = useUnread();
  const { t } = usePrefs();
  return (
    <Link to="/notifications" className={cx('icon-btn btn-ghost relative', className)} aria-label={t('Notifications')}>
      <Bell className="size-[18px]" />
      {count > 0 && (
        <span className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-zinc-950">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
