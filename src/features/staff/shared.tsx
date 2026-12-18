// Shared pieces for the staff feature: types, labels, a small menu, video upload and playback.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Paperclip, Play } from 'lucide-react';
import { api, API_ROOT, ApiError, deviceInfo, errorText, serverUrl, tokenStore } from '@/lib/api';
import type { User } from '@/lib/types';
import { Modal, Pill, useToast } from '@/components/ui';
import './staff.css';

// ------------------------------------------------------------------ types

export interface VideoAsset {
  id: string;
  /** FILE = a lesson document or picture, PHOTO = a practice photo. */
  kind: 'LESSON' | 'PRACTICE' | 'FILE' | 'PHOTO' | 'COURSE_VIDEO' | 'COURSE_FILE';
  sizeBytes?: number | null;
  durationSeconds?: number | null;
  streamPath?: string | null;
  fileName?: string | null;
  contentType?: string | null;
}

export interface Lesson {
  id: number;
  title: string;
  description?: string | null;
  salonId?: number | null;
  createdByName?: string | null;
  createdAt?: string;
  assignedCount?: number;
  video?: VideoAsset | null;
  /** PDFs, pictures, slides, documents. */
  files?: VideoAsset[];
}

export interface Assignment {
  id: number;
  lessonId: number;
  assignedByName?: string | null;
  dueDate?: string | null;
  requirePractice?: boolean;
  watchedSeconds?: number | null;
  completed?: boolean;
  completedAt?: string | null;
  assignedAt?: string;
  lesson?: Lesson | null;
}

export interface Practice {
  id: number;
  assignmentId?: number | null;
  studentName?: string | null;
  title?: string | null;
  status: 'SUBMITTED' | 'GRADED' | string;
  grade?: number | null;
  feedback?: string | null;
  gradedByName?: string | null;
  gradedAt?: string | null;
  submittedAt?: string | null;
  video?: VideoAsset | null;
  photos?: VideoAsset[];
  /** From the school's practice activity list, e.g. "Roller set". */
  activity?: string | null;
}

export interface Student {
  userId: number;
  fullName: string;
  email?: string | null;
}

export interface Leave {
  id: number;
  userId: number;
  userName?: string | null;
  role?: string | null;
  salonId?: number | null;
  startDate: string;
  endDate: string;
  days?: number | null;
  type: string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | string;
  decidedByName?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  createdAt?: string;
  mentorName?: string | null;
  bookingsAffected?: number | null;
}

// ------------------------------------------------------------------ roles

export const isLicensedStylist = (u: User | null | undefined) =>
  !!u && u.roles.includes('ROLE_STYLIST') && u.licenseStatus === 'VERIFIED';

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

// ------------------------------------------------------------------ labels

/** "Nov 9" */
export function monthDay(d: Date | string | null | undefined): string {
  if (!d) return '';
  const x = typeof d === 'string' ? (d.length === 10 ? new Date(d + 'T00:00:00') : new Date(d)) : d;
  if (Number.isNaN(x.getTime())) return '';
  return x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function sizeLabel(bytes?: number | null): string {
  if (bytes == null) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(mb >= 10 ? 0 : 1)} MB` : bytes < 1024 ? "under 1 KB" : `${(bytes / 1024).toFixed(0)} KB`;
}

export function durationLabel(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Today's date (yyyy-mm-dd) in a salon's time zone. */
export function todayIn(timeZone?: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
}

// ------------------------------------------------------------------ menu

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

/** A small pop-up menu (like the app's popup menus). */
export function Menu({ label, trigger, items }: { label: string; trigger: ReactNode; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="staff-menu" ref={ref}>
      <button type="button" className="staff-menu-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {trigger}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="staff-menu-list" role="menu">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={it.danger ? 'danger' : ''}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ video upload

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function contentTypeFor(name: string, given: string): string {
  if (given && given.startsWith('video/')) return given;
  const n = name.toLowerCase();
  if (n.endsWith('.mov')) return 'video/quicktime';
  if (n.endsWith('.m4v')) return 'video/x-m4v';
  if (n.endsWith('.3gp')) return 'video/3gpp';
  if (n.endsWith('.webm')) return 'video/webm';
  return 'video/mp4';
}

/** Reads a video's length in this browser (null when it can't tell). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    let done = false;
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const finish = (s: number | null) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(s);
    };
    v.preload = 'metadata';
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : null);
    v.onerror = () => finish(null);
    setTimeout(() => finish(null), 4000);
    v.src = url;
  });
}

/**
 * Uploads a lesson or practice video (max 100 MB) with progress 0..1.
 * Returns the stored video: {id, kind, sizeBytes, durationSeconds, streamPath}.
 */
export async function uploadVideo(file: File, kind: 'LESSON' | 'PRACTICE' | 'COURSE_VIDEO', onProgress: (p: number) => void): Promise<VideoAsset> {
  if (file.size > MAX_VIDEO_BYTES) {
    throw new ApiError(`This video is ${(file.size / (1024 * 1024)).toFixed(0)} MB. Please record a shorter clip (the limit is 100 MB).`, 400);
  }
  const name = file.name || 'video.mp4';
  const typed = new File([file], name, { type: contentTypeFor(name, file.type) });
  const seconds = await readDuration(typed);
  const form = new FormData();
  form.append('file', typed, name);
  form.append('kind', kind);
  if (seconds) form.append('durationSeconds', String(seconds));

  return new Promise<VideoAsset>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_ROOT}/academy/videos`);
    xhr.setRequestHeader('Accept', 'application/json');
    const d = deviceInfo();
    xhr.setRequestHeader('X-Device-Id', d.deviceUniqueId);
    xhr.setRequestHeader('X-Device-Name', d.deviceName);
    xhr.setRequestHeader('X-Device-Model', d.deviceModel);
    xhr.setRequestHeader('X-Device-Type', d.deviceType);
    const t = tokenStore.get();
    if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(1, e.loaded / e.total));
    xhr.onerror = () => reject(new ApiError("Can't reach the server. Check your connection and try again.", 0));
    xhr.onload = () => {
      let json: { success?: boolean; message?: string; data?: VideoAsset; error?: string } = {};
      try {
        json = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        /* not JSON */
      }
      if (xhr.status < 200 || xhr.status >= 300 || json.success === false || !json.data) {
        const msg = json.message || json.error || (xhr.status === 413 ? 'This video is too large (the limit is 100 MB).' : `Something went wrong (${xhr.status}).`);
        reject(new ApiError(msg, xhr.status));
        return;
      }
      onProgress(1);
      resolve(json.data);
    };
    xhr.send(form);
  });
}

/** Upload progress card. */
export function UploadProgress({ stage, progress, note }: { stage: string; progress: number; note: string }) {
  return (
    <div className="card" role="status">
      <div className="row between">
        <p className="bold">{stage}</p>
        <p className="bold num" style={{ color: 'var(--bronze)' }}>{Math.round(progress * 100)}%</p>
      </div>
      <div className="progress" style={{ marginTop: 10 }}>
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="tiny muted" style={{ marginTop: 8 }}>{note}</p>
    </div>
  );
}

/** Hidden file inputs for "Record" (camera on phones) and "Choose file". */
export function useVideoPicker(onPick: (f: File) => void) {
  const record = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) onPick(f);
  };
  const inputs = (
    <>
      <input ref={record} type="file" accept="video/*" capture="environment" hidden onChange={handle} />
      <input ref={choose} type="file" accept="video/*" hidden onChange={handle} />
    </>
  );
  return { inputs, openRecord: () => record.current?.click(), openChoose: () => choose.current?.click() };
}

// ------------------------------------------------------------------ video tile

export function VideoTile({
  title, subtitle, duration, badge, onPlay, trailing, filesOnly,
}: { title: string; subtitle?: string; duration?: string; badge?: string | null; onPlay?: () => void; trailing?: ReactNode; filesOnly?: boolean }) {
  return (
    <div className="card staff-video">
      <button type="button" className="staff-video-thumb" onClick={onPlay} aria-label={filesOnly ? `${title}: files only` : `Play ${title}`} disabled={!onPlay}>
        {filesOnly ? <Paperclip size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
        {duration && <span className="staff-video-dur num">{duration}</span>}
      </button>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <p className="bold">{title}</p>
          {badge && <Pill tone="info">{badge}</Pill>}
        </div>
        {subtitle && <p className="small muted" style={{ marginTop: 2 }}>{subtitle}</p>}
      </div>
      {trailing && <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>{trailing}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ video player

export interface PlayRequest {
  title: string;
  streamPath: string;
  subtitle?: string | null;
  description?: string | null;
  /** A student's assignment: saves how far they watched; done at 90%. */
  assignmentId?: number | null;
  resumeSeconds?: number;
  alreadyCompleted?: boolean;
}

/**
 * Plays a stored Academy video. Browsers can't send the sign-in header with a video
 * request, so it first asks the server for a short-lived signed link.
 */
export function VideoPlayer({ play, onClose }: { play: PlayRequest | null; onClose: () => void }) {
  return (
    <Modal open={!!play} onClose={onClose} title={play?.title ?? ''} wide actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      {play && <PlayerBody key={play.streamPath} play={play} />}
    </Modal>
  );
}

function PlayerBody({ play }: { play: PlayRequest }) {
  const toast = useToast();
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(!!play.alreadyCompleted);
  const video = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);
  const doneRef = useRef(!!play.alreadyCompleted);

  useEffect(() => {
    let live = true;
    const id = /\/academy\/videos\/([^/]+)\/stream/.exec(play.streamPath)?.[1];
    (async () => {
      try {
        if (!id) throw new Error('This video link is not valid.');
        const r = await api.get<{ url: string }>(`/academy/videos/${id}/link`);
        if (live) setSrc(serverUrl(r.url));
      } catch (e) {
        if (live) setError(`This video could not be played. ${errorText(e)}`);
      }
    })();
    return () => {
      live = false;
    };
  }, [play.streamPath]);

  const save = (force = false) => {
    const v = video.current;
    const aid = play.assignmentId;
    if (!v || !aid) return;
    const secs = Math.floor(v.currentTime);
    if (!force && Math.abs(secs - lastSaved.current) < 5) return;
    lastSaved.current = secs;
    api.post(`/academy/my/assignments/${aid}/progress`, { watchedSeconds: secs, completed: doneRef.current }).catch(() => {
      /* progress is a convenience; never interrupt playback for it */
    });
  };

  // Save every 15 seconds and when the player closes.
  useEffect(() => {
    if (!play.assignmentId) return;
    const t = setInterval(() => save(), 15000);
    return () => {
      clearInterval(t);
      save(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play.assignmentId]);

  return (
    <div className="stack">
      <div className="staff-player">
        {error ? (
          <p className="staff-player-msg">{error}</p>
        ) : !src ? (
          <p className="staff-player-msg">Loading video…</p>
        ) : (
          <video
            ref={video}
            src={src}
            controls
            autoPlay
            playsInline
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              const r = play.resumeSeconds ?? 0;
              if (r > 5 && r < v.duration - 5) v.currentTime = r;
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (!play.assignmentId || doneRef.current) return;
              if (v.duration > 0 && v.currentTime >= v.duration * 0.9) {
                doneRef.current = true;
                setCompleted(true);
                save(true);
                toast('Lesson marked as watched');
              }
            }}
            onPause={() => save(true)}
            onError={() => setError('This video could not be played. The link may have expired; close and open it again.')}
          />
        )}
      </div>
      <div className="row between wrap">
        <h3 style={{ fontSize: 20 }}>{play.title}</h3>
        {completed && play.assignmentId != null && <Pill tone="ok">Watched</Pill>}
      </div>
      {play.subtitle && <p className="small muted">{play.subtitle}</p>}
      {play.description?.trim() && <p style={{ lineHeight: 1.5 }}>{play.description}</p>}
    </div>
  );
}
