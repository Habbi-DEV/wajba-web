import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { catName, useMeta } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Banner, Category } from '../../lib/types';
import { PageHead } from '../../layouts/DashShell';
import ImageUpload from '../../components/ImageUpload';
import { Badge, ErrorState, Field, Modal, Skeleton, Spinner, Toggle } from '../../components/ui';

const emptyCat = { id: 0, slug: '', name_en: '', name_fr: '', name_ar: '', icon: '🍽️', sort: 0, active: true };
const emptyBanner = { id: 0, title: '', subtitle: '', image_url: '', link: '/search', sort: 0, active: true };

export default function AdminCatalog() {
  const { t, lang } = usePrefs();
  const meta = useMeta();
  const toast = useToast();
  const cats = useApi<Category[]>('/api/admin?r=categories');
  const banners = useApi<Banner[]>('/api/admin?r=banners');
  const [cat, setCat] = useState<typeof emptyCat | null>(null);
  const [ban, setBan] = useState<typeof emptyBanner | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (r: 'categories' | 'banners', body: { id: number }) => {
    setBusy(true);
    try {
      await api(`/api/admin?r=${r}`, { method: body.id ? 'PUT' : 'POST', body });
      toast.success(t('Saved'));
      setCat(null);
      setBan(null);
      (r === 'categories' ? cats : banners).reload(true);
      meta.reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const del = async (r: 'categories' | 'banners', id: number) => {
    if (!window.confirm(t('Delete this item?'))) return;
    try {
      await api(`/api/admin?r=${r}&id=${id}`, { method: 'DELETE' });
      (r === 'categories' ? cats : banners).reload(true);
      meta.reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHead title={t('Categories & banners')} sub={t('Control discovery on the customer home screen')} />
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">{t('Food categories')}</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setCat({ ...emptyCat, sort: (cats.data?.length ?? 0) + 1 })}>
            <Plus className="size-4" /> {t('Add')}
          </button>
        </div>
        {cats.error ? (
          <ErrorState message={cats.error} onRetry={() => cats.reload()} />
        ) : cats.loading ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {cats.data!.map((c) => (
              <div key={c.id} className="card flex flex-col items-center gap-1 p-4 text-center">
                <span className="text-3xl">{c.icon}</span>
                <p className="text-sm font-semibold">{catName(c, lang)}</p>
                <p className="text-[11px] text-zinc-400">/{c.slug}</p>
                {!c.active && <Badge tone="zinc">{t('Inactive')}</Badge>}
                <div className="mt-2 flex gap-1">
                  <button className="icon-btn btn-ghost size-8" onClick={() => setCat({ ...c })} aria-label={t('Edit')}>
                    <Pencil className="size-3.5" />
                  </button>
                  <button className="icon-btn btn-danger size-8" onClick={() => del('categories', c.id)} aria-label={t('Delete')}>
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">{t('Promotional banners')}</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setBan({ ...emptyBanner })}>
            <Plus className="size-4" /> {t('Add')}
          </button>
        </div>
        {banners.error ? (
          <ErrorState message={banners.error} onRetry={() => banners.reload()} />
        ) : banners.loading ? (
          <Skeleton className="h-40 rounded-3xl" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {banners.data!.map((b) => (
              <div key={b.id} className="card overflow-hidden">
                <div className="relative h-36">
                  <img src={b.image_url} alt="" className="size-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/80 to-transparent p-4 text-white">
                    <p className="font-display text-lg font-bold">{b.title}</p>
                    <p className="text-xs text-white/80">{b.subtitle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 p-3 text-xs">
                  <code className="text-zinc-500">{b.link}</code>
                  {!b.active && <Badge>{t('Inactive')}</Badge>}
                  <button className="icon-btn btn-ghost ms-auto size-8" onClick={() => setBan({ ...b, subtitle: b.subtitle || '' })} aria-label={t('Edit')}>
                    <Pencil className="size-3.5" />
                  </button>
                  <button className="icon-btn btn-danger size-8" onClick={() => del('banners', b.id)} aria-label={t('Delete')}>
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal open={!!cat} onClose={() => setCat(null)} title={cat?.id ? t('Edit category') : t('New category')}>
        {cat && (
          <div className="space-y-3">
            <div className="grid grid-cols-[80px_1fr_80px] gap-3">
              <Field label={t('Icon')}>
                <input className="field text-center text-xl" value={cat.icon} onChange={(e) => setCat({ ...cat, icon: e.target.value })} />
              </Field>
              <Field label="Slug">
                <input className="field" value={cat.slug} onChange={(e) => setCat({ ...cat, slug: e.target.value })} dir="ltr" />
              </Field>
              <Field label={t('Order')}>
                <input className="field" type="number" value={cat.sort} onChange={(e) => setCat({ ...cat, sort: Number(e.target.value) })} />
              </Field>
            </div>
            <Field label="English">
              <input className="field" value={cat.name_en} onChange={(e) => setCat({ ...cat, name_en: e.target.value })} dir="ltr" />
            </Field>
            <Field label="Français">
              <input className="field" value={cat.name_fr} onChange={(e) => setCat({ ...cat, name_fr: e.target.value })} dir="ltr" />
            </Field>
            <Field label="العربية">
              <input className="field" value={cat.name_ar} onChange={(e) => setCat({ ...cat, name_ar: e.target.value })} dir="rtl" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Toggle checked={cat.active} onChange={(v) => setCat({ ...cat, active: v })} /> {t('Active')}
            </label>
            <button className="btn btn-primary w-full" disabled={busy} onClick={() => save('categories', cat)}>
              {busy && <Spinner className="size-4 text-white" />} {t('Save')}
            </button>
          </div>
        )}
      </Modal>

      <Modal open={!!ban} onClose={() => setBan(null)} title={ban?.id ? t('Edit banner') : t('New banner')}>
        {ban && (
          <div className="space-y-3">
            <ImageUpload value={ban.image_url} onChange={(v) => setBan({ ...ban, image_url: v })} className="aspect-[5/2]" />
            <Field label={t('Title')}>
              <input className="field" value={ban.title} onChange={(e) => setBan({ ...ban, title: e.target.value })} />
            </Field>
            <Field label={t('Subtitle')}>
              <input className="field" value={ban.subtitle} onChange={(e) => setBan({ ...ban, subtitle: e.target.value })} />
            </Field>
            <div className="grid grid-cols-[1fr_90px] gap-3">
              <Field label={t('Link (internal path)')}>
                <input className="field" value={ban.link} onChange={(e) => setBan({ ...ban, link: e.target.value })} dir="ltr" placeholder="/search?category=pizza" />
              </Field>
              <Field label={t('Order')}>
                <input className="field" type="number" value={ban.sort} onChange={(e) => setBan({ ...ban, sort: Number(e.target.value) })} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Toggle checked={ban.active} onChange={(v) => setBan({ ...ban, active: v })} /> {t('Active')}
            </label>
            <button className="btn btn-primary w-full" disabled={busy} onClick={() => save('banners', ban)}>
              {busy && <Spinner className="size-4 text-white" />} {t('Save')}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
