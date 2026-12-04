import { Link } from 'react-router-dom';
import { ArrowLeft, Database, Lock, Map, Smartphone, Server, Zap, Users, Wallet } from 'lucide-react';
import { usePrefs } from '../contexts/PrefsContext';
import { useMeta } from '../contexts/MetaContext';
import { money } from '../lib/format';

export default function About() {
  const { t, lang } = usePrefs();
  const { settings } = useMeta();
  const c = settings?.commission_pct ?? 10;
  const food = 650;
  const fee = 150;
  const com = Math.round((food * c) / 100);

  const blocks = [
    { icon: Users, title: t('Three connected environments'), text: t('Customer app, Livreur dashboard and Admin dashboard share one Supabase backend, one database and one authentication system. Access is role-based.') },
    { icon: Server, title: t('Serverless API'), text: t('All writes go through Vercel serverless functions that re-validate permissions, recompute prices, discounts, commissions and totals. Client prices are never trusted.') },
    { icon: Database, title: 'PostgreSQL', text: t('Normalized tables with foreign keys: profiles, restaurants, restaurant_permissions, categories, products, offers, offer_images, orders, order_items, addresses, delivery_zones, favorites, notifications, reviews, commissions, subscriptions, platform_settings, wilayas, communes.') },
    { icon: Lock, title: t('Security'), text: t('Row Level Security protects direct database access; the API uses per-request token verification, rate limiting, input & upload validation (magic-byte sniffing) and optimistic stock locking for order integrity.') },
    { icon: Zap, title: 'Realtime', text: t('Supabase Realtime pushes new orders to Livreurs and status changes to customers, with automatic polling fallback.') },
    { icon: Map, title: t('Maps & location'), text: t('All 58 wilayas with coordinates, commune suggestions, GPS geolocation, Haversine distance, delivery radius and per-wilaya delivery zones. Maps use OpenStreetMap via Leaflet (no API key required); Google Maps/Mapbox can be swapped in.') },
    { icon: Smartphone, title: t('Mobile apps'), text: t('This is a mobile-first web app (installable PWA-style). Native Android/iOS builds are planned with React Native + Expo reusing the same API and Supabase project; push notifications via Expo Push.') },
  ];

  return (
    <div className="mx-auto max-w-3xl pt-4 md:pt-8">
      <Link to="/profile" className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-500">
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('Back')}
      </Link>
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">{t('How Wajba works')}</h1>
      <p className="mt-2 text-zinc-500">{t('An Algerian food-deals marketplace connecting customers, restaurants and independent Livreurs.')}</p>

      <div className="card mt-6 p-5">
        <h2 className="flex items-center gap-2 font-display font-semibold">
          <Wallet className="size-5 text-brand-500" /> {t('Transparent money flow (example)')}
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
          {[
            [t('Food price'), money(food, lang)],
            [t('Delivery fee'), money(fee, lang)],
            [t('Customer total'), money(food + fee, lang)],
            [`${t('Commission')} ${c}%`, money(com, lang)],
            [t('Livreur earnings'), money(food + fee - com, lang)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-800">
              <dt className="text-[11px] text-zinc-500">{k}</dt>
              <dd className="font-display font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-zinc-500">{t('Commission, Pro subscription, featured offers, sponsored placements and Premium accounts are configurable by admins.')}</p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {blocks.map((b) => (
          <div key={b.title} className="card p-5">
            <b.icon className="size-6 text-brand-500" />
            <h3 className="mt-2 font-display font-semibold">{b.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-zinc-500">{b.text}</p>
          </div>
        ))}
      </div>

      <div className="card mt-6 p-5 text-sm">
        <h2 className="font-display font-semibold">{t('Environment variables')}</h2>
        <ul className="mt-2 space-y-1 font-mono text-xs text-zinc-600 dark:text-zinc-300" dir="ltr">
          <li>VITE_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL</li>
          <li>VITE_SUPABASE_ANON_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
          <li>SUPABASE_SERVICE_ROLE_KEY (server only)</li>
          <li>VITE_GOOGLE_CLIENT_ID, VITE_GOOGLE_AUTH_PROXY</li>
        </ul>
      </div>

      <p className="mt-6 text-center text-sm">
        <Link to="/privacy" className="font-semibold text-brand-600 underline">{t('Privacy Policy')}</Link>
      </p>
    </div>
  );
}
