import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import { compressImage } from '../lib/format';
import { usePrefs } from '../contexts/PrefsContext';
import { cx } from './ui';

export default function ImageUpload({ value, onChange, label, className = 'aspect-video' }: { value: string; onChange: (url: string) => void; label?: string; className?: string }) {
  const { t } = usePrefs();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onFile = async (file?: File) => {
    if (!file) return;
    setErr(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setErr(t('Only JPEG, PNG or WebP images'));
    if (file.size > 12 * 1024 * 1024) return setErr(t('Image is too large (max 12 MB)'));
    setBusy(true);
    try {
      const fileBase64 = await compressImage(file);
      const { url } = await api<{ url: string }>('/api/upload', { method: 'POST', body: { fileBase64, contentType: 'image/jpeg' } });
      onChange(url);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div
        className={cx(
          'group relative flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-zinc-200 bg-zinc-50 transition hover:border-brand-400 dark:border-zinc-700 dark:bg-zinc-800/50',
          className
        )}
        onClick={() => !busy && ref.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && ref.current?.click()}
      >
        {value ? <img src={value} alt="" className="absolute inset-0 size-full object-cover" /> : null}
        <div className={cx('relative flex flex-col items-center gap-1 text-xs font-semibold', value ? 'rounded-xl bg-zinc-950/60 px-3 py-2 text-white opacity-0 transition group-hover:opacity-100' : 'text-zinc-500')}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          {busy ? t('Uploading…') : value ? t('Replace') : t('Upload image')}
        </div>
        {value && !busy && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute end-2 top-2 flex size-7 items-center justify-center rounded-full bg-zinc-950/70 text-white"
            aria-label={t('Remove')}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {err && <p className="mt-1 text-xs font-medium text-red-500">{err}</p>}
    </div>
  );
}
