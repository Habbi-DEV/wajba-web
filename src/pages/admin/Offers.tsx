import { useState } from 'react';
import { Tag, Trash2, Sparkles } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { catName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import type { Offer } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import { Badge, Empty, ErrorState, Skeleton, Toggle, cx } from '../../components/ui';

export default function AdminOffers() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useApi<Offer[]>('/api/admin?r=offers');
  const [tab, setTab] = useState<'pending' | 'featured' | 'approved' | 'rejected'>('pending');
  const list = (data ?? []).filter((o) => (tab === 'featured' ? o.featured_request || o.featured : o.moderation === tab));

  const update = async (o: Offer, patch: Record<string, unknown>) => {
    try {
      await api('/api/admin?r=offers', { method: 'PUT', body: { id: o.id, ...patch } });
      setData((d) => (d ? d.map((x) => (x.id === o.id ? ({ ...x, ...patch, ...(patch.featured ? { featured_request: false } : {}) } as Offer) : x)) : d));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const del = async (o: Offer) => {
    if (!window.confirm(t('Delete "{n}"?', { n: o.title }))) return;
    await api(`/api/admin?r=offers&id=${o.id}`, { method: 'DELETE' });
    reload(true);
  };

  return (
    <div>
      <PageHead title={t('Offer moderation')} sub={t('Approve, reject, feature or remove offers')} />
      <div className="mb-4 flex flex-wrap gap-2">
        {(['pending', 'featured', 'approved', 'rejected'] as const).map((s) => (
          <button key={s} onClick={() => setTab(s)} className={cx('chip', tab === s && 'chip-active')}>
            {t(s === 'pending' ? 'In review' : s === 'featured' ? 'Featured requests' : s === 'approved' ? 'Approved' : 'Rejected')}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : loading ? (
        <Skeleton className="h-80 rounded-3xl" />
      ) : list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => (
            <div key={o.id} className="card overflow-hidden">
              <img src={o.image_url} alt="" className="aspect-[16/9] w-full object-cover" />
              <div className="p-4">
                <p className="text-xs text-zinc-500">
                  {o.restaurants?.name} · {o.categories?.icon} {catName(o.categories, lang)}
                </p>
                <h3 className="font-display font-semibold">{o.title}</h3>
                <p className="mt-1 text-sm">
                  <b className="text-brand-600">{money(o.offer_price, lang)}</b> <span className="text-xs text-zinc-400 line-through">{money(o.original_price, lang)}</span> <Badge tone="brand">-{o.discount_pct}%</Badge>
                </p>
                {o.featured_request && !o.featured && <Badge tone="amber" className="mt-2"><Sparkles className="size-3" /> {t('Featured requested')}</Badge>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {o.moderation !== 'approved' && (
                    <button className="btn btn-primary btn-sm" onClick={() => update(o, { moderation: 'approved' })}>
                      {t('Approve')}
                    </button>
                  )}
                  {o.moderation !== 'rejected' && (
                    <button className="btn btn-danger btn-sm" onClick={() => update(o, { moderation: 'rejected' })}>
                      {t('Reject')}
                    </button>
                  )}
                  <label className="flex items-center gap-1.5 text-xs font-semibold">
                    <Toggle checked={o.featured} onChange={(v) => update(o, { featured: v })} /> {t('Featured')}
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold">
                    <Toggle checked={o.active} onChange={(v) => update(o, { active: v })} /> {t('Active')}
                  </label>
                  <button className="icon-btn btn-danger ms-auto size-9" onClick={() => del(o)} aria-label={t('Delete')}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={Tag} title={t('Nothing here')} />
      )}
    </div>
  );
}
