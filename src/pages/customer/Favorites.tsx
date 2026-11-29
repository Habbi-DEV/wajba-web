import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useFavs } from '../../contexts/FavContext';
import { useApi } from '../../lib/useApi';
import type { Offer } from '../../lib/types';
import { OfferCard, OfferCardSkeleton } from '../../components/OfferCard';
import { Empty, ErrorState } from '../../components/ui';

export default function Favorites() {
  const { t } = usePrefs();
  const { ids } = useFavs();
  const { data, loading, error, reload } = useApi<{ id: number; offers: Offer | null }[]>('/api/me?r=favorites');
  const list = (data ?? []).map((f) => f.offers).filter((o): o is Offer => Boolean(o) && ids.has(o!.id));

  return (
    <div className="pt-4 md:pt-8">
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('Favorites')}</h1>
      <div className="mt-5">
        {error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : loading ? (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <OfferCardSkeleton key={i} />
            ))}
          </div>
        ) : list.length ? (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {list.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        ) : (
          <Empty icon={Heart} title={t('No favorites yet')} text={t('Tap the heart on any offer to save it here.')} action={<Link to="/search" className="btn btn-primary">{t('Explore offers')}</Link>} />
        )}
      </div>
    </div>
  );
}
