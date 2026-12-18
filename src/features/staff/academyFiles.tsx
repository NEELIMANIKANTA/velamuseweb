// Academy extras shared by educators and students: lesson files (PDFs, pictures, slides, documents),
// practice photos, classes and the school's practice activity list.
import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { File as FileIcon, FileSpreadsheet, FileText, Image as ImageIcon, Presentation } from 'lucide-react';
import { api, ApiError, errorText, serverUrl } from '@/lib/api';
import { useToast } from '@/components/ui';
import { sizeLabel, type VideoAsset } from './shared';

// ------------------------------------------------------------------ types

export interface StudentClass {
  id: number;
  salonId: number;
  name: string;
  description?: string | null;
  studentIds: number[];
  students: { userId: number; fullName: string }[];
  createdByName?: string | null;
}

export interface Activities {
  salonId: number | null;
  custom: boolean;
  activities: string[];
  /** Practical goal per activity (only those with a goal). */
  goals?: Record<string, number>;
  canEdit: boolean;
}

export const useClasses = (enabled = true) =>
  useQuery({ queryKey: ['staff', 'classes'], queryFn: () => api.get<StudentClass[]>('/academy/classes'), enabled });

export const useActivities = () =>
  useQuery({ queryKey: ['staff', 'activities'], queryFn: () => api.get<Activities>('/academy/activities'), staleTime: 5 * 60_000 });

// ------------------------------------------------------------------ upload

export const LESSON_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.txt';
export const MAX_LESSON_FILES = 10;
export const MAX_PRACTICE_PHOTOS = 6;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

/** A lesson file (FILE), a practice photo (PHOTO) or a marketplace course file or cover (COURSE_FILE). */
export async function uploadAcademyFile(file: File, kind: 'FILE' | 'PHOTO' | 'COURSE_FILE'): Promise<VideoAsset> {
  const max = kind === 'PHOTO' ? MAX_PHOTO_BYTES : MAX_FILE_BYTES;
  if (file.size > max) {
    throw new ApiError(`${file.name} is ${(file.size / (1024 * 1024)).toFixed(0)} MB. The limit is ${max / (1024 * 1024)} MB.`, 400);
  }
  const form = new FormData();
  form.append('file', file, file.name || (kind === 'PHOTO' ? 'photo.jpg' : 'file'));
  form.append('kind', kind);
  return api.upload<VideoAsset>('/academy/files', form);
}

/** Opens a file or photo in a new tab (a short-lived signed link, so no sign-in header is needed). */
export async function openAcademyFile(asset: VideoAsset, onError: (msg: string) => void) {
  // Open the tab right away (inside the click), then point it at the file: browsers block late pop-ups.
  const w = window.open('about:blank', '_blank');
  try {
    const r = await api.get<{ url: string }>(`/academy/videos/${asset.id}/link`);
    const url = serverUrl(r.url);
    if (w) {
      w.opener = null;
      w.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (e) {
    w?.close();
    onError(errorText(e));
  }
}

function iconFor(a: VideoAsset) {
  const t = a.contentType ?? '';
  if (t.startsWith('image/')) return <ImageIcon size={18} aria-hidden="true" />;
  if (t.includes('presentation') || t.includes('powerpoint')) return <Presentation size={18} aria-hidden="true" />;
  if (t.includes('sheet') || t.includes('excel')) return <FileSpreadsheet size={18} aria-hidden="true" />;
  if (t === 'application/pdf' || t.includes('word') || t.startsWith('text/')) return <FileText size={18} aria-hidden="true" />;
  return <FileIcon size={18} aria-hidden="true" />;
}

/** The lesson's files as buttons that open them. */
export function FileList({ files, onOpened }: { files?: VideoAsset[] | null; onOpened?: () => void }) {
  const toast = useToast();
  if (!files?.length) return null;
  return (
    <div className="academy-files">
      {files.map((f) => (
        <button key={f.id} type="button" className="academy-file" onClick={() => { openAcademyFile(f, (m) => toast(m, true)); onOpened?.(); }}
          aria-label={`Open ${f.fileName ?? 'file'}`}>
          {iconFor(f)}
          <span className="grow ellipsis">{f.fileName ?? 'File'}</span>
          <span className="tiny muted">{sizeLabel(f.sizeBytes)}</span>
        </button>
      ))}
    </div>
  );
}

/** One practice photo, loaded through a signed link. */
function Photo({ photo, alt }: { photo: VideoAsset; alt: string }) {
  const toast = useToast();
  const link = useQuery({
    queryKey: ['academy', 'link', photo.id],
    queryFn: () => api.get<{ url: string }>(`/academy/videos/${photo.id}/link`),
    staleTime: 60 * 60_000,
  });
  return (
    <button type="button" className="academy-photo" onClick={() => openAcademyFile(photo, (m) => toast(m, true))} aria-label={`Open ${alt} full size`}>
      {link.data ? <img src={serverUrl(link.data.url)} alt={alt} loading="lazy" /> : <span className="tiny muted">{link.error ? 'Not available' : 'Loading…'}</span>}
    </button>
  );
}

export function PhotoGrid({ photos, label }: { photos?: VideoAsset[] | null; label: string }) {
  if (!photos?.length) return null;
  return (
    <div className="academy-photos">
      {photos.map((p, i) => <Photo key={p.id} photo={p} alt={`${label}, photo ${i + 1} of ${photos.length}`} />)}
    </div>
  );
}

/** Hidden file inputs for lesson files or practice photos. */
export function useFilesPicker(accept: string, onPick: (files: File[]) => void, camera = false) {
  const choose = useRef<HTMLInputElement>(null);
  const shoot = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length) onPick(list);
  };
  return {
    openChoose: () => choose.current?.click(),
    openCamera: () => shoot.current?.click(),
    inputs: (
      <>
        <input ref={choose} type="file" accept={accept} multiple hidden onChange={handle} />
        {camera && <input ref={shoot} type="file" accept="image/*" capture="environment" hidden onChange={handle} />}
      </>
    ),
  };
}
