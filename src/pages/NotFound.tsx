import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { usePrefs } from '../contexts/PrefsContext';
import { Empty } from '../components/ui';

export default function NotFound() {
  const { t } = usePrefs();
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Empty icon={Compass} title={t('Page not found')} text={t('This page doesn’t exist or was moved.')} action={<Link to="/" className="btn btn-primary">{t('Back to home')}</Link>} />
    </div>
  );
}
