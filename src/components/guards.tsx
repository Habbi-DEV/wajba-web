import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePrefs } from '../contexts/PrefsContext';
import type { Role } from '../lib/types';
import { Empty, FullLoader } from './ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, profileError } = useAuth();
  const loc = useLocation();
  const { t } = usePrefs();
  if (loading) return <FullLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (profileError) return <Empty icon={ShieldAlert} title={t('Access restricted')} text={profileError} />;
  return <>{children}</>;
}

export function RoleRoute({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, profile, loading, profileError } = useAuth();
  const loc = useLocation();
  const { t } = usePrefs();
  if (loading) return <FullLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!profile || !roles.includes(profile.role))
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <Empty
          icon={ShieldAlert}
          title={t('Access restricted')}
          text={profileError || t('Your account does not have permission to open this area.')}
          action={
            <Link to="/" className="btn btn-primary">
              {t('Back to home')}
            </Link>
          }
        />
      </div>
    );
  return <>{children}</>;
}
