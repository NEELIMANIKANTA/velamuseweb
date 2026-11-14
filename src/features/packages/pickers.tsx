// Form pieces shared by the Home & packages editors: the studio picker (admins) and the picture upload.
import { useRef, useState } from 'react';
import { Camera, ImageOff } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import type { Salon } from '@/lib/types';
import { Field, Thumb, useToast } from '@/components/ui';

/** Studio picker for admins: "All studios" or one. */
export function StudioField({ value, onChange, salons, id, hint }: { value: number | null; onChange: (v: number | null) => void; salons: Salon[]; id: string; hint: string }) {
  return (
    <Field label="Studio" htmlFor={id} hint={hint}>
      <select id={id} className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">All studios</option>
        {salons.map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
      </select>
    </Field>
  );
}

/** Picture upload with a preview (JPEG, PNG or WebP up to 5 MB). */
export function PicturePicker({ value, onChange, onBusy, label = 'Picture' }: { value: string | null; onChange: (url: string | null) => void; onBusy: (b: boolean) => void; label?: string }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  async function upload(f: File) {
    if (f.size > 5 * 1024 * 1024) return toast('This picture is larger than 5 MB. Please pick a smaller one.', true);
    const form = new FormData();
    form.append('file', f);
    setUploading(true);
    onBusy(true);
    try {
      const r = await api.upload<{ url: string }>('/catalog/images', form);
      onChange(r.url);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="pk-photo-pick">
        <Thumb url={value} w={120} h={72} label={value ? 'Picture' : undefined} />
        <div className="stack" style={{ gap: 6 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => file.current?.click()}>
              <Camera size={16} /> {uploading ? 'Uploading…' : value ? 'Change picture' : 'Add picture'}
            </button>
            {value && <button type="button" className="btn btn-text btn-sm" onClick={() => onChange(null)}><ImageOff size={16} /> Remove</button>}
          </div>
          <span className="tiny muted">JPEG, PNG or WebP, up to 5 MB. Wide pictures look best.</span>
        </div>
      </div>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void upload(f);
      }} />
    </div>
  );
}
