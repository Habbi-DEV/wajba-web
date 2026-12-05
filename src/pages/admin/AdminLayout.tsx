import { LayoutGrid, Users, Store, Tag, ClipboardList, Shapes, Wallet, MessageSquareWarning, Settings, TicketPercent } from 'lucide-react';
import DashShell from '../../layouts/DashShell';
import { usePrefs } from '../../contexts/PrefsContext';

export default function AdminLayout() {
  const { t } = usePrefs();
  return (
    <DashShell
      title={t('Admin')}
      nav={[
        { to: '/admin', label: t('Overview'), icon: LayoutGrid, end: true },
        { to: '/admin/users', label: t('Users'), icon: Users },
        { to: '/admin/restaurants', label: t('Restaurants'), icon: Store },
        { to: '/admin/offers', label: t('Offer moderation'), icon: Tag },
        { to: '/admin/orders', label: t('Orders'), icon: ClipboardList },
        { to: '/admin/catalog', label: t('Categories & banners'), icon: Shapes },
        { to: '/admin/finance', label: t('Commissions & plans'), icon: Wallet },
        { to: '/admin/coupons', label: t('Coupons'), icon: TicketPercent },
        { to: '/admin/complaints', label: t('Complaints'), icon: MessageSquareWarning },
        { to: '/admin/settings', label: t('Settings'), icon: Settings },
      ]}
    />
  );
}
