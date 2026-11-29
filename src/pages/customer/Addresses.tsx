import { useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { usePrefs } from '../../contexts/PrefsContext';
import { useWilayaName } from '../../contexts/MetaContext';
import { useToast } from '../../contexts/ToastContext';
import { useApi } from '../../lib/useApi';
import { api } from '../../lib/api';
import type { Address } from '../../lib/types';
import AddressFields, { type AddressValue } from '../../components/AddressFields';
import { Empty, ErrorState, Field, Modal, Skeleton, Spinner } from '../../components/ui';

export default function Addresses() {
  const { t, wilayaId } = usePrefs();
  const wName = useWilayaName();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Address[]>('/api/me?r=addresses');
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('Home');
  const [addr, setAddr] = useState<AddressValue>({ wilaya_id: wilayaId, commune: '', address: '', lat: null, lng: null });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!addr.commune.trim()) e.commune = t('Commune is required');
    if (addr.address.trim().length < 5) e.address = t('Please enter a complete address');
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api('/api/me?r=addresses', { method: 'POST', body: { label, ...addr } });
      toast.success(t('Address saved'));
      setOpen(false);
      setAddr({ wilaya_id: wilayaId, commune: '', address: '', lat: null, lng: null });
      reload(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const del = async (id: number) => {
    if (!window.confirm(t('Delete this address?'))) return;
    await api(`/api/me?r=addresses&id=${id}`, { method: 'DELETE' });
    reload(true);
  };

  return (
    <div className="mx-auto max-w-2xl pt-4 md:pt-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold tracking-tight">{t('Saved addresses')}</h1>
        <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
          <Plus className="size-4" /> {t('Add')}
        </button>
      </div>
      <div className="mt-5 space-y-3">
        {error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : loading ? (
          [0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-3xl" />)
        ) : data && data.length ? (
          data.map((a) => (
            <div key={a.id} className="card flex items-center gap-3 p-4">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10">
                <MapPin className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.label}</p>
                <p className="truncate text-sm text-zinc-500">
                  {a.address}, {a.commune}, {wName(a.wilaya_id)}
                </p>
              </div>
              <button className="icon-btn btn-danger size-9" onClick={() => del(a.id)} aria-label={t('Delete')}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))
        ) : (
          <Empty icon={MapPin} title={t('No saved addresses')} text={t('Save your home or office for faster checkout.')} />
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={t('New address')}>
        <div className="space-y-3">
          <Field label={t('Label')}>
            <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('Home, Office…')} maxLength={30} />
          </Field>
          <AddressFields value={addr} onChange={setAddr} errors={errs} />
          <button className="btn btn-primary w-full" onClick={save} disabled={busy}>
            {busy && <Spinner className="size-4 text-white" />} {t('Save address')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
