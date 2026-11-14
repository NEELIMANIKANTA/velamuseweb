// Step 03: pick references from the client's inspiration board or the style gallery. Each pick is kept as a
// reference (max 5); the first one also becomes the reference photo when none is attached yet.
import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookHeart, Info, Sparkles, User as UserIcon, X } from 'lucide-react';
import { errorText } from '@/lib/api';
import { Empty, ErrorState, Modal, Pill, Spinner, useToast } from '@/components/ui';
import { IQK, boardSrc, inspoApi, lookSrc, type BoardItem, type Look } from '@/features/client/inspirationApi';
import { BoardCard, GalleryBrowser, InsPicture, type AudienceFilter } from '@/features/client/InspirationParts';
import type { Updater } from './data';
import { hasPhoto, MAX_INSPIRATION_REFS, type ConsultState, type InspirationRef, type Photo } from './model';
import { imageToJpegBase64, Label } from './parts';
import '@/features/client/inspiration.css';

/** The client has a real account email (not a walk-in or practice placeholder). */
export const hasClientAccount = (s: ConsultState) => {
  const e = s.clientEmail.trim().toLowerCase();
  return !s.practice && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && !e.includes('@vela.salon') && !e.startsWith('guest_') && !e.endsWith('@practice.velamuse.app');
};

/** Fetch a picture and turn it into the JPEG the AI takes (fails on servers that don't allow it, e.g. some https links). */
async function fetchPhoto(url: string, name: string): Promise<Photo> {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) throw new Error(`Picture not available (${res.status})`);
  const blob = await res.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Not a picture');
  const base64 = await imageToJpegBase64(new File([blob], name, { type: blob.type }));
  if (!base64) throw new Error('Could not read the picture');
  return { base64, name };
}

const sameRef = (a: Pick<InspirationRef, 'kind' | 'id'>, b: Pick<InspirationRef, 'kind' | 'id'>) => a.kind === b.kind && a.id === b.id;

export function InspirationRefsCard({ s, set }: { s: ConsultState; set: Updater }) {
  const toast = useToast();
  const [open, setOpen] = useState<'board' | 'gallery' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const refs = s.inspirationRefs ?? [];
  const locked = s.isSignedAndLocked;

  async function pick(ref: InspirationRef, pictureUrl: string | null) {
    if (refs.some((r) => sameRef(r, ref))) {
      set((p) => ({ ...p, inspirationRefs: (p.inspirationRefs ?? []).filter((r) => !sameRef(r, ref)) }));
      return;
    }
    if (refs.length >= MAX_INSPIRATION_REFS) return toast(`You can keep up to ${MAX_INSPIRATION_REFS} references. Remove one to add another.`, true);
    set((p) => ({ ...p, inspirationRefs: [...(p.inspirationRefs ?? []), ref].slice(0, MAX_INSPIRATION_REFS) }));
    setNote(null);
    if (hasPhoto(s.inspirationImage)) return;
    const name = ref.kind === 'CLIENT_PHOTO' ? 'Client photo from their board' : `${ref.title} (style gallery)`;
    if (!pictureUrl) {
      setNote(`"${ref.title}" is kept as a reference only. The AI uses attached photos only.`);
      return;
    }
    try {
      const photo = await fetchPhoto(pictureUrl, name);
      set((p) => (hasPhoto(p.inspirationImage) ? p : { ...p, inspirationImage: photo }));
      toast(`Attached as the reference look photo.`);
    } catch {
      setNote(`"${ref.title}" is kept as a reference only: its picture couldn't be attached. The AI uses attached photos only.`);
    }
  }

  return (
    <div className="card">
      <Label>Client's board & style gallery</Label>
      <p className="small muted" style={{ marginBottom: 10 }}>
        Pick looks the client saved or photos they added, or choose from the style gallery. The first pick becomes the reference photo when none is attached.
      </p>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={locked} onClick={() => setOpen('board')}><BookHeart size={15} /> Client's board</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={locked} onClick={() => setOpen('gallery')}><Sparkles size={15} /> Style gallery</button>
        <span className="tiny muted">{refs.length}/{MAX_INSPIRATION_REFS} chosen</span>
      </div>
      {refs.length > 0 && (
        <div className="ins-refs" style={{ marginTop: 12 }} aria-label="Chosen references">
          {refs.map((r) => (
            <div key={`${r.kind}-${r.id}`} className="ins-ref">
              {r.kind === 'LOOK' ? (
                <InsPicture src={lookSrc(r.imageUrl)} alt={r.title} />
              ) : (
                <InsPicture src={null} alt="" placeholder={<><UserIcon size={20} aria-hidden="true" /><span>Client photo</span></>} />
              )}
              <span className="tiny">{r.kind === 'CLIENT_PHOTO' ? 'Client photo from their board' : r.title}</span>
              {!locked && (
                <button type="button" className="ins-ref-x" aria-label={`Remove ${r.kind === 'CLIENT_PHOTO' ? 'client photo' : r.title}`}
                  onClick={() => set((p) => ({ ...p, inspirationRefs: (p.inspirationRefs ?? []).filter((x) => !sameRef(x, r)) }))}><X size={14} /></button>
              )}
            </div>
          ))}
        </div>
      )}
      {note && <p className="small muted row" role="status" style={{ marginTop: 10, gap: 6, alignItems: 'flex-start' }}><Info size={15} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} /> {note}</p>}
      {open === 'board' && <BoardPicker s={s} refs={refs} onPick={pick} onClose={close} />}
      {open === 'gallery' && <GalleryPicker s={s} refs={refs} onPick={pick} onClose={close} />}
    </div>
  );
}

type PickFn = (ref: InspirationRef, pictureUrl: string | null) => void;

function BoardPicker({ s, refs, onPick, onClose }: { s: ConsultState; refs: InspirationRef[]; onPick: PickFn; onClose: () => void }) {
  const account = hasClientAccount(s);
  const email = s.clientEmail.trim().toLowerCase();
  const q = useQuery({ queryKey: IQK.client(email), queryFn: () => inspoApi.clientBoard(email), enabled: account, staleTime: 10 * 60_000 });
  const refreshedAt = useRef(0);
  const refresh = () => {
    if (Date.now() - refreshedAt.current < 60_000) return;
    refreshedAt.current = Date.now();
    void q.refetch();
  };
  const items = q.data?.found ? q.data.items : [];
  const refOf = (i: BoardItem): InspirationRef | null =>
    i.kind === 'PHOTO'
      ? { kind: 'CLIENT_PHOTO', id: i.id, title: i.note?.trim() ? `Client photo: ${i.note.trim()}` : 'Client photo from their board', imageUrl: null }
      : i.lookId != null ? { kind: 'LOOK', id: i.lookId, title: i.title, imageUrl: i.imageUrl } : null;
  return (
    <Modal open wide onClose={onClose} title={q.data?.clientName ? `${q.data.clientName}'s board` : "Client's board"}
      actions={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
      {!account ? (
        <Empty icon={<BookHeart size={36} />} title="No board to show" message="This client has no account email, so there's no inspiration board to open." />
      ) : q.isLoading ? <Spinner /> : q.error ? (
        <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<BookHeart size={36} />} title="No board to show"
          message={q.data?.found ? "The client hasn't saved any looks or photos yet." : "This client hasn't shared an inspiration board with this studio yet."} />
      ) : (
        <>
          <p className="small muted" style={{ marginBottom: 10 }}>Tap to choose or remove. {refs.length}/{MAX_INSPIRATION_REFS} chosen.</p>
          <div className="ins-grid tight">
            {items.map((i) => {
              const ref = refOf(i);
              if (!ref) return null;
              const picked = refs.some((r) => sameRef(r, ref));
              return (
                <BoardCard key={i.id} item={i} picked={picked} onBroken={i.kind === 'PHOTO' ? refresh : undefined}
                  onOpen={() => onPick(ref, i.kind === 'PHOTO' ? boardSrc(i.imageUrl) : lookSrc(i.imageUrl))} />
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}

function GalleryPicker({ s, refs, onPick, onClose }: { s: ConsultState; refs: InspirationRef[]; onPick: PickFn; onClose: () => void }) {
  const audience: AudienceFilter = s.clientGender === 'Men' ? 'Men' : s.clientGender === 'Women' ? 'Women' : 'All';
  const pickLook = (l: Look) => onPick({ kind: 'LOOK', id: l.id, title: l.title, imageUrl: l.imageUrl }, lookSrc(l.imageUrl));
  return (
    <Modal open wide onClose={onClose} title="Style gallery" actions={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
      <p className="small muted" style={{ marginBottom: 10 }}>
        Looks at {s.salonName}. Tap to choose or remove. <Pill tone="neutral">{refs.length}/{MAX_INSPIRATION_REFS} chosen</Pill>
      </p>
      <GalleryBrowser salonId={s.salonId} initialAudience={audience} onOpen={pickLook} tight
        pickedIds={refs.filter((r) => r.kind === 'LOOK').map((r) => r.id)} emptyHint="The studio hasn’t added looks to the gallery yet." />
    </Modal>
  );
}
