import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Bike, ShoppingBag, ShieldCheck } from 'lucide-react';
import supabase from '../lib/supabase';
import { signInWithGoogle } from '../lib/googleAuth';
import { useAuth } from '../contexts/AuthContext';
import { usePrefs } from '../contexts/PrefsContext';
import { isValidPhone } from '../lib/format';
import { LangSwitch, Logo, ThemeToggle } from '../components/Brand';
import { Field, Spinner, cx } from '../components/ui';

const DEMO = [
  { label: 'Customer', email: 'customer@wajba.dz', icon: ShoppingBag },
  { label: 'Livreur', email: 'livreur@wajba.dz', icon: Bike },
  { label: 'Admin', email: 'admin@wajba.dz', icon: ShieldCheck },
];

export default function Login() {
  const { t } = usePrefs();
  const { user, profile, profileError } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const next = sp.get('next');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [role, setRole] = useState<'customer' | 'livreur'>('customer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user && profile) nav(next || (profile.role === 'admin' ? '/admin' : profile.role === 'livreur' ? '/livreur' : '/'), { replace: true });
  }, [user, profile, next, nav]);
  useEffect(() => {
    if (profileError) setMsg({ kind: 'error', text: profileError });
  }, [profileError]);

  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErrs({ email: t('Enter a valid email') });
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'info', text: t('If an account exists for this email, a reset link has been sent.') });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) er.email = t('Enter a valid email');
    if (password.length < 6) er.password = t('Password must be at least 6 characters');
    if (mode === 'up') {
      if (name.trim().length < 2) er.name = t('Please enter your full name');
      if (!isValidPhone(phone)) er.phone = t('Enter a valid Algerian mobile number (05/06/07…)');
    }
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name, phone, role } } });
        if (error) throw error;
        if (!data.session) setMsg({ kind: 'info', text: t('Account created! Check your inbox to confirm your email, then sign in.') });
      }
    } catch (err) {
      setMsg({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-zinc-50 dark:bg-night">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(249_115_22/0.18),transparent)]" />
      <header className="relative mx-auto flex w-full max-w-md items-center justify-between px-5 pt-5 pt-safe">
        <Link to="/" className="icon-btn btn-ghost" aria-label={t('Back')}>
          <ArrowLeft className="size-5 rtl:rotate-180" />
        </Link>
        <div className="flex gap-2">
          <LangSwitch />
          <ThemeToggle />
        </div>
      </header>
      <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative mx-auto w-full max-w-md flex-1 px-5 pt-6 pb-10">
        <Logo />
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight">{mode === 'in' ? t('Welcome back') : t('Create your account')}</h1>
        <p className="mt-1 text-sm text-zinc-500">{t('Algeria’s best food deals, delivered.')}</p>

        <div className="mt-6 grid grid-cols-2 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-900">
          {(['in', 'up'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={cx('h-10 cursor-pointer rounded-xl text-sm font-semibold transition', mode === m ? 'bg-white shadow-soft dark:bg-zinc-800' : 'text-zinc-500')}>
              {m === 'in' ? t('Sign in') : t('Sign up')}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3" noValidate>
          {mode === 'up' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {(['customer', 'livreur'] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={cx('card flex cursor-pointer flex-col items-start gap-1 p-3 text-start transition', role === r && 'border-brand-500 ring-4 ring-brand-500/15')}
                  >
                    {r === 'customer' ? <ShoppingBag className="size-5 text-brand-500" /> : <Bike className="size-5 text-brand-500" />}
                    <span className="text-sm font-semibold">{r === 'customer' ? t('I want to order') : t('I am a Livreur')}</span>
                    <span className="text-[11px] text-zinc-500">{r === 'customer' ? t('Find deals & order') : t('Manage restaurants & deliveries')}</span>
                  </button>
                ))}
              </div>
              <Field label={t('Full name')} error={errs.name}>
                <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </Field>
              <Field label={t('Phone')} error={errs.phone} hint={role === 'livreur' ? t('Livreur accounts are reviewed by an admin before activation.') : undefined}>
                <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0550 12 34 56" dir="ltr" />
              </Field>
            </>
          )}
          <Field label={t('Email')} error={errs.email}>
            <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" />
          </Field>
          <Field label={t('Password')} error={errs.password}>
            <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} dir="ltr" />
          </Field>
          {mode === 'in' ? (
            <button type="button" onClick={forgot} disabled={busy} className="-mt-2 text-xs font-semibold text-brand-600 hover:underline">{t('Forgot password?')}</button>
          ) : null}
          {msg && <p className={cx('rounded-2xl p-3 text-sm', msg.kind === 'error' ? 'bg-red-50 text-red-600 dark:bg-red-500/10' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10')}>{msg.text}</p>}
          <button className="btn btn-primary h-12 w-full text-base" disabled={busy}>
            {busy && <Spinner className="size-4 text-white" />}
            {mode === 'in' ? t('Sign in') : t('Create account')}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-zinc-400">
          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          {t('or')}
          <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <button onClick={() => signInWithGoogle('Wajba')} className="btn btn-outline h-12 w-full">
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
            <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.2-4.8 3.2-8Z" />
            <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z" />
            <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9l3.7-2.7Z" />
            <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4Z" />
          </svg>
          {t('Continue with Google')}
        </button>

        <div className="card mt-6 p-4">
          <p className="text-xs font-semibold text-zinc-500">{t('Demo accounts (password: wajba2026)')}</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {DEMO.map((d) => (
              <button
                key={d.email}
                type="button"
                onClick={() => {
                  setMode('in');
                  setEmail(d.email);
                  setPassword('wajba2026');
                }}
                className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl bg-zinc-100 p-2.5 text-xs font-semibold transition hover:bg-brand-50 hover:text-brand-600 dark:bg-zinc-800"
              >
                <d.icon className="size-4" />
                {t(d.label)}
              </button>
            ))}
          </div>
        </div>
      </motion.main>
    </div>
  );
}
