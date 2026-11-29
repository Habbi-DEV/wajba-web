import { Moon, Sun } from 'lucide-react';
import { usePrefs } from '../contexts/PrefsContext';
import type { Lang } from '../lib/types';
import { cx } from './ui';

export function Logo({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <span className="relative flex size-9 items-center justify-center rounded-2xl bg-brand-500 shadow-glow">
        <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 11h16a8 8 0 0 1-16 0Z" />
          <path d="M9 7.5c0-1.5 1-2 1-3.5M13.5 7.5c0-1.5 1-2 1-3.5" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-xl font-extrabold tracking-tight">
          wajba<span className="text-brand-500">.</span>
        </span>
      )}
    </span>
  );
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { dark, setDark, t } = usePrefs();
  return (
    <button onClick={() => setDark(!dark)} className={cx('icon-btn btn-ghost', className)} aria-label={t('Toggle dark mode')}>
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}

export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang } = usePrefs();
  const opts: { v: Lang; l: string }[] = [
    { v: 'fr', l: 'FR' },
    { v: 'en', l: 'EN' },
    { v: 'ar', l: 'ع' },
  ];
  return (
    <div className={cx('inline-flex rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-800', className)} role="group" aria-label="Language">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => setLang(o.v)}
          className={cx(
            'h-8 min-w-8 cursor-pointer rounded-xl px-2 text-xs font-bold transition',
            lang === o.v ? 'bg-white text-brand-600 shadow-soft dark:bg-zinc-950' : 'text-zinc-500'
          )}
          aria-pressed={lang === o.v}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}
