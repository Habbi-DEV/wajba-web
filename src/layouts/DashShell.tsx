import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import type { ComponentType, ReactNode } from 'react';
import { LogOut, Store } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePrefs } from '../contexts/PrefsContext';
import { LangSwitch, Logo, ThemeToggle } from '../components/Brand';
import NotificationBell from '../components/NotificationBell';
import { cx } from '../components/ui';

export interface NavItem { to: string; label: string; icon: ComponentType<{ className?: string }>; end?: boolean; badge?: number }

export default function DashShell({ title, nav, banner }: { title: string; nav: NavItem[]; banner?: ReactNode }) {
  const { profile, signOut } = useAuth();
  const { t } = usePrefs();
  const go = useNavigate();
  const out = async () => {
    await signOut();
    go('/login');
  };

  return (
    <div className="min-h-dvh">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-zinc-200 bg-white lg:flex dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex h-16 items-center gap-2 px-5">
          <Logo />
          <span className="rounded-lg bg-zinc-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-zinc-500 uppercase dark:bg-zinc-800">{title}</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition',
                  isActive ? 'bg-brand-500 text-white shadow-glow' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900'
                )
              }
            >
              <n.icon className="size-[18px]" />
              <span className="flex-1">{n.label}</span>
              {!!n.badge && <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
          <Link to="/" className="btn btn-ghost btn-sm w-full">
            <Store className="size-4" /> {t('Customer app')}
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-ink font-display text-sm font-bold text-white dark:bg-white dark:text-ink">{(profile?.full_name || '?').slice(0, 1)}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{profile?.full_name}</p>
              <p className="truncate text-[11px] text-zinc-500">{profile?.email}</p>
            </div>
            <button onClick={out} className="icon-btn btn-ghost size-9" aria-label={t('Sign out')}>
              <LogOut className="size-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:ps-64">
        <header className="glass sticky top-0 z-20 border-b pt-safe">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <Link to={nav[0].to} className="lg:hidden">
              <Logo compact />
            </Link>
            <span className="font-display font-semibold lg:hidden">{title}</span>
            <div className="ms-auto flex items-center gap-2">
              <LangSwitch className="hidden sm:inline-flex" />
              <ThemeToggle />
              <NotificationBell />
              <button onClick={out} className="icon-btn btn-ghost lg:hidden" aria-label={t('Sign out')}>
                <LogOut className="size-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
          <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cx('inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition', isActive ? 'bg-brand-500 text-white' : 'text-zinc-600 dark:text-zinc-400')
                }
              >
                <n.icon className="size-4" />
                {n.label}
                {!!n.badge && <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
              </NavLink>
            ))}
            <LangSwitch className="ms-2 sm:hidden" />
          </nav>
        </header>
        {banner}
        <main className="mx-auto max-w-7xl px-4 py-6 pb-safe sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-zinc-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
