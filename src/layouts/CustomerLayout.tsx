import { NavLink, Outlet, Link } from 'react-router-dom';
import { Home, Search, ShoppingBag, Receipt, User, Heart } from 'lucide-react';
import { usePrefs } from '../contexts/PrefsContext';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { useMeta } from '../contexts/MetaContext';
import { LangSwitch, Logo, ThemeToggle } from '../components/Brand';
import NotificationBell from '../components/NotificationBell';
import { cx } from '../components/ui';

export default function CustomerLayout() {
  const { t } = usePrefs();
  const { count } = useCart();
  const { user, profile } = useAuth();
  const { settings } = useMeta();

  const tabs = [
    { to: '/', icon: Home, label: t('Home'), end: true },
    { to: '/search', icon: Search, label: t('Explore') },
    { to: '/checkout', icon: ShoppingBag, label: t('Cart'), badge: count },
    { to: '/orders', icon: Receipt, label: t('Orders') },
    { to: '/profile', icon: User, label: t('Profile') },
  ];

  return (
    <div className="min-h-dvh">
      {settings?.maintenance && (
        <div className="bg-amber-500 px-4 py-2 text-center text-xs font-semibold text-white">{t('Ordering is temporarily paused for maintenance')}</div>
      )}
      <header className="glass sticky top-0 z-40 hidden border-b md:block">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
          <Link to="/">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1">
            {[
              { to: '/', l: t('Home'), end: true },
              { to: '/search', l: t('Explore') },
              { to: '/orders', l: t('Orders') },
              { to: '/favorites', l: t('Favorites') },
            ].map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cx('rounded-xl px-3 py-2 text-sm font-semibold transition', isActive ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/10' : 'text-zinc-600 hover:text-ink dark:text-zinc-400 dark:hover:text-white')
                }
              >
                {n.l}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            {profile?.role === 'livreur' && (
              <Link to="/livreur" className="btn btn-outline btn-sm">
                {t('Livreur dashboard')}
              </Link>
            )}
            {profile?.role === 'admin' && (
              <Link to="/admin" className="btn btn-outline btn-sm">
                {t('Admin')}
              </Link>
            )}
            <LangSwitch />
            <ThemeToggle />
            {user && <NotificationBell />}
            <Link to="/checkout" className="icon-btn btn-ghost relative" aria-label={t('Cart')}>
              <ShoppingBag className="size-[18px]" />
              {count > 0 && <span className="absolute -end-0.5 -top-0.5 flex size-[18px] items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">{count}</span>}
            </Link>
            {user ? (
              <Link to="/profile" className="flex size-10 items-center justify-center rounded-2xl bg-ink font-display text-sm font-bold text-white dark:bg-white dark:text-ink">
                {(profile?.full_name || user.email || '?').slice(0, 1).toUpperCase()}
              </Link>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                {t('Sign in')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-safe pb-32 sm:px-6 md:pb-16">
        <Outlet />
      </main>

      <nav className="glass fixed inset-x-3 bottom-3 z-40 rounded-[28px] border shadow-lift md:hidden" aria-label="Main">
        <div className="grid grid-cols-5 px-1 pb-safe pt-1.5">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) => cx('relative flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-semibold transition', isActive ? 'text-brand-600 dark:text-brand-400' : 'text-zinc-500')}
            >
              {({ isActive }) => (
                <>
                  <span className={cx('flex h-8 w-12 items-center justify-center rounded-2xl transition', isActive && 'bg-brand-50 dark:bg-brand-500/15')}>
                    <tab.icon className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                  </span>
                  {tab.label}
                  {!!tab.badge && (
                    <span className="absolute end-3 top-0 flex size-[18px] items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-zinc-950">
                      {tab.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <Link to="/favorites" className="sr-only">
        <Heart /> {t('Favorites')}
      </Link>
    </div>
  );
}
