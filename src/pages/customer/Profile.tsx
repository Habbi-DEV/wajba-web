import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, Heart, Info, LayoutDashboard, LifeBuoy, LogOut, MapPin, Moon, Receipt, Shield, Languages, Pencil, Crown, UserRound } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useMeta } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../lib/api';
import { isValidPhone, money } from '../../lib/format';
import { LangSwitch } from '../../components/Brand';
import { Badge, Field, FullLoader, Modal, Spinner, Toggle } from '../../components/ui';
import type { Lang } from '../../lib/types';

function Row({ icon: Icon, label, to, onClick, right }: { icon: typeof Bell; label: string; to?: string; onClick?: () => void; right?: React.ReactNode }) {
  const inner = (
    <>
      <span className="flex size-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        <Icon className="size-[18px]" />
      </span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      {right ?? <ChevronRight className="size-4 text-zinc-400 rtl:rotate-180" />}
    </>
  );
  const cls = 'flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-zinc-50 dark:hover:bg-zinc-800/50';
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  if (onClick) return <button onClick={onClick} className={`${cls} cursor-pointer`}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export default function Profile() {
  const { t, lang, setLang, dark, setDark } = usePrefs();
  const { user, profile, loading, signOut, refreshProfile } = useAuth();
  const { settings } = useMeta();
  const toast = useToast();
  const nav = useNavigate();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  if (loading) return <FullLoader />;

  if (!user || !profile)
    return (
      <div className="pt-6 md:pt-10">
        <div className="card overflow-hidden">
          <div className="bg-gradient-to-br from-brand-500 to-brand-600 p-6 text-white">
            <UserRound className="size-10" />
            <h1 className="mt-3 font-display text-2xl font-bold">{t('Welcome to Wajba')}</h1>
            <p className="mt-1 text-sm text-white/80">{t('Sign in to order, save favorites and track deliveries in real time.')}</p>
            <Link to="/login" className="btn mt-5 bg-white text-brand-600 hover:bg-brand-50">
              {t('Sign in or create account')}
            </Link>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            <Row icon={Languages} label={t('Language')} right={<LangSwitch />} />
            <Row icon={Moon} label={t('Dark mode')} right={<Toggle checked={dark} onChange={setDark} label={t('Dark mode')} />} />
            <Row icon={Info} label={t('How Wajba works')} to="/about" />
          </div>
        </div>
      </div>
    );

  const openEdit = () => {
    setName(profile.full_name || '');
    setPhone(profile.phone || '');
    setErrs({});
    setEdit(true);
  };
  const save = async () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = t('Please enter your full name');
    if (phone && !isValidPhone(phone)) e.phone = t('Enter a valid Algerian mobile number (05/06/07…)');
    setErrs(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await api('/api/me?r=profile', { method: 'PUT', body: { full_name: name, phone } });
      await refreshProfile();
      toast.success(t('Profile updated'));
      setEdit(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const changeLang = (l: Lang) => {
    setLang(l);
    api('/api/me?r=profile', { method: 'PUT', body: { language: l } }).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-2xl pt-4 md:pt-8">
      <div className="card flex items-center gap-4 p-5">
        <div className="flex size-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-400 to-brand-600 font-display text-2xl font-bold text-white shadow-glow">
          {(profile.full_name || '?').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-xl font-bold">{profile.full_name}</h1>
          <p className="truncate text-sm text-zinc-500">{profile.email}</p>
          <p className="text-sm text-zinc-500" dir="ltr">
            {profile.phone || t('No phone yet')}
          </p>
          <div className="mt-1 flex gap-1.5">
            <Badge tone="brand">{t(profile.role === 'livreur' ? 'Livreur' : profile.role === 'admin' ? 'Admin' : 'Customer')}</Badge>
            {profile.plan !== 'free' && (
              <Badge tone="amber">
                <Crown className="size-3" /> {profile.plan}
              </Badge>
            )}
            {profile.status !== 'active' && <Badge tone="amber">{t(profile.status === 'pending' ? 'Pending approval' : 'Suspended')}</Badge>}
          </div>
        </div>
        <button className="icon-btn btn-ghost" onClick={openEdit} aria-label={t('Edit profile')}>
          <Pencil className="size-4" />
        </button>
      </div>

      {profile.role === 'customer' && profile.plan !== 'premium' && settings && (
        <div className="mt-4 flex items-center gap-3 rounded-3xl bg-ink p-4 text-white dark:bg-zinc-900">
          <Crown className="size-8 shrink-0 text-brand-400" />
          <p className="text-sm">
            <b>Wajba Premium</b> — {t('{p}% off every delivery for {x}/month. Ask support to activate.', { p: settings.premium_delivery_discount_pct, x: money(settings.premium_price, lang) })}
          </p>
        </div>
      )}

      {(profile.role === 'livreur' || profile.role === 'admin') && (
        <Link to={profile.role === 'admin' ? '/admin' : '/livreur'} className="btn btn-primary mt-4 h-12 w-full">
          <LayoutDashboard className="size-4" /> {profile.role === 'admin' ? t('Open admin dashboard') : t('Open Livreur dashboard')}
        </Link>
      )}

      <div className="card mt-4 divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
        <Row icon={Receipt} label={t('Order history')} to="/orders" />
        <Row icon={Heart} label={t('Favorites')} to="/favorites" />
        <Row icon={MapPin} label={t('Saved addresses')} to="/addresses" />
        <Row icon={Bell} label={t('Notifications')} to="/notifications" />
      </div>
      <div className="card mt-4 divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
        <Row icon={Languages} label={t('Language')} right={<LangSwitch />} />
        <Row icon={Moon} label={t('Dark mode')} right={<Toggle checked={dark} onChange={setDark} label={t('Dark mode')} />} />
      </div>
      <div className="card mt-4 divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
        <Row icon={LifeBuoy} label={t('Help & support')} to="/support" />
        <Row icon={Shield} label={t('How Wajba works')} to="/about" />
        <Row icon={Shield} label={t('Privacy Policy')} to="/privacy" />
        <Row
          icon={LogOut}
          label={t('Sign out')}
          onClick={async () => {
            await signOut();
            nav('/');
          }}
          right={<span />}
        />
      </div>
      <span className="hidden">{lang}</span>

      <Modal open={edit} onClose={() => setEdit(false)} title={t('Edit profile')}>
        <div className="space-y-3">
          <Field label={t('Full name')} error={errs.name}>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t('Phone')} error={errs.phone} hint={t('Used by the Livreur to reach you')}>
            <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" />
          </Field>
          <Field label={t('Language')}>
            <select className="field" value={lang} onChange={(e) => changeLang(e.target.value as Lang)}>
              <option value="fr">Français</option>
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </Field>
          <button className="btn btn-primary w-full" onClick={save} disabled={saving}>
            {saving && <Spinner className="size-4 text-white" />} {t('Save changes')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
