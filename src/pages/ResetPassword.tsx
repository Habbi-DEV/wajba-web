import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import supabase from '../lib/supabase';
import { usePrefs } from '../contexts/PrefsContext';
import { Logo } from '../components/Brand';
import { Field, Spinner } from '../components/ui';

/** Landing page of the password-recovery email link (Supabase puts a recovery session in the URL). */
export default function ResetPassword() {
  const { t } = usePrefs();
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [checked, setChecked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev, session) => {
      if (ev === 'PASSWORD_RECOVERY' || (ev === 'SIGNED_IN' && session)) setReady(true);
    });
    supabase.auth.getSession().then(({ data: d }) => {
      if (d.session) setReady(true);
      setChecked(true);
    });
    const timer = setTimeout(() => setChecked(true), 2500);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return setErr(t('Password must be at least 6 characters'));
    if (password !== confirm) return setErr(t('Passwords do not match'));
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(error.message);
    setDone(true);
    await supabase.auth.signOut();
    setTimeout(() => nav('/login', { replace: true }), 2500);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-zinc-50 px-5 dark:bg-night">
      <div className="w-full max-w-md space-y-5">
        <Link to="/" className="inline-block"><Logo /></Link>
        <h1 className="font-display text-2xl font-extrabold">{t('Reset your password')}</h1>
        {done ? (
          <p className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">{t('Password updated. You can now sign in with your new password.')}</p>
        ) : !checked ? (
          <Spinner />
        ) : !ready ? (
          <div className="space-y-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('This reset link is invalid or has expired. Request a new one from the sign-in page.')}</p>
            <Link to="/login" className="btn btn-primary">{t('Sign in')}</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('New password')}>
              <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" dir="ltr" />
            </Field>
            <Field label={t('Confirm password')}>
              <input className="field" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" dir="ltr" />
            </Field>
            {err ? <p className="text-sm font-semibold text-red-600">{err}</p> : null}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? t('Loading…') : t('Save changes')}</button>
          </form>
        )}
      </div>
    </div>
  );
}
