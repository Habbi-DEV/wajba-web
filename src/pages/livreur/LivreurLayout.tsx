import { useEffect, useRef, useState } from 'react';
import { BarChart3, ClipboardList, Crown, LayoutGrid, Store, Tag, Clock } from 'lucide-react';
import DashShell from '../../layouts/DashShell';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import supabase from '../../lib/supabase';
import { api } from '../../lib/api';
import { beep } from '../../lib/format';
import type { Order } from '../../lib/types';

export default function LivreurLayout() {
  const { t } = usePrefs();
  const { profile, user } = useAuth();
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const known = useRef<Set<number> | null>(null);

  useEffect(() => {
    if (!user) return;
    const check = async () => {
      try {
        const orders = await api<Order[]>('/api/livreur?r=orders');
        const p = orders.filter((o) => o.status === 'pending');
        setPending(p.length);
        if (known.current) {
          const fresh = p.filter((o) => !known.current!.has(o.id));
          if (fresh.length) {
            beep();
            toast.info(`${t('New order')}: ${fresh[0].code}`);
            window.dispatchEvent(new CustomEvent('wajba:orders'));
          }
        }
        known.current = new Set(orders.map((o) => o.id));
      } catch {
        /* silent */
      }
    };
    check();
    const iv = setInterval(check, 15000);
    const ch = supabase
      .channel(`livreur-orders-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `livreur_id=eq.${user.id}` }, () => check())
      .subscribe();
    return () => {
      clearInterval(iv);
      supabase.removeChannel(ch);
    };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const banner =
    profile?.status === 'pending' ? (
      <div className="flex items-center gap-2 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:px-6 dark:bg-amber-500/10 dark:text-amber-300">
        <Clock className="size-4 shrink-0" /> {t('Your Livreur account is awaiting admin approval. You can explore the dashboard, but publishing is disabled until approval.')}
      </div>
    ) : null;

  return (
    <DashShell
      title={t('Livreur')}
      banner={banner}
      nav={[
        { to: '/livreur', label: t('Overview'), icon: LayoutGrid, end: true },
        { to: '/livreur/orders', label: t('Orders'), icon: ClipboardList, badge: pending },
        { to: '/livreur/offers', label: t('Offers'), icon: Tag },
        { to: '/livreur/restaurants', label: t('Restaurants'), icon: Store },
        { to: '/livreur/analytics', label: t('Analytics'), icon: BarChart3 },
        { to: '/livreur/plan', label: t('Plan & billing'), icon: Crown },
      ]}
    />
  );
}
