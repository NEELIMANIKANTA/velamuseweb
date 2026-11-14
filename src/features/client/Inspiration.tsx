// Client "Inspiration": my board (own photos + saved looks) and the style gallery. The stylist sees the board
// at the consultation.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { BookmarkCheck, BookmarkPlus, Camera, ImagePlus, Info, MessageSquarePlus, Sparkles, Trash2 } from 'lucide-react';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Banner, Card, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Segmented, Spinner, useToast } from '@/components/ui';
import { pickSalon, savedSalonId, useSalons } from './shared';
import {
  IQK, MAX_BOARD_LOOKS, MAX_BOARD_PHOTOS, inspoApi, lookMeta, lookSrc, photoProblem, type BoardItem, type Look,
} from './inspirationApi';
import { BoardCard, GalleryBrowser, InsPicture } from './InspirationParts';
import './inspiration.css';

type Tab = 'board' | 'gallery';

/** The client's studio, chosen the same way as on Home. */
function useClientSalonId(): { salonId: number | null; salonName: string | null; loading: boolean } {
  const { user } = useAuth();
  const salons = useSalons();
  const salon = pickSalon(salons.data ?? [], savedSalonId(), user?.salonId);
  return { salonId: salon?.salonId ?? user?.salonId ?? null, salonName: salon?.name ?? null, loading: salons.isLoading };
}

export default function Inspiration() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'gallery' ? 'gallery' : 'board';
  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params);
    if (t === 'gallery') next.set('tab', 'gallery');
    else next.delete('tab');
    setParams(next, { replace: true });
  };
  const board = useQuery({
    queryKey: IQK.board,
    queryFn: inspoApi.board,
    // Photo links last an hour: fetch fresh ones well before that.
    staleTime: 20 * 60_000,
    refetchInterval: 40 * 60_000,
  });
  const studio = useClientSalonId();
  const [open, setOpen] = useState<Look | null>(null);
  const closeLook = useCallback(() => setOpen(null), []);

  return (
    <div style={{ maxWidth: 1100 }}>
      <PageHeader eyebrow="Your looks" title="Inspiration" sub="Save looks you love and add your own photos. Your stylist sees your board at your consultation, so you can show exactly what you mean." />
      <div style={{ marginBottom: 14 }}>
        <Segmented<Tab> label="Show" value={tab} onChange={setTab}
          options={[{ value: 'board', label: `My board${board.data ? ` (${board.data.length})` : ''}` }, { value: 'gallery', label: 'Style gallery' }]} />
      </div>
      {tab === 'board' ? (
        <MyBoard board={board} onBrowse={() => setTab('gallery')} />
      ) : studio.loading ? <Spinner /> : (
        <Section title={studio.salonName ? `Looks at ${studio.salonName.replace('Vela Muse ', '')}` : 'Looks'}>
          <GalleryBrowser salonId={studio.salonId} onOpen={setOpen} pickedIds={(board.data ?? []).filter((i) => i.kind === 'LOOK' && i.lookId != null).map((i) => i.lookId as number)} />
        </Section>
      )}
      {open && <LookDialog look={open} board={board.data ?? []} onClose={closeLook} />}
    </div>
  );
}

function MyBoard({ board, onBrowse }: { board: UseQueryResult<BoardItem[]>; onBrowse: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [removing, setRemoving] = useState<BoardItem | null>(null);
  const refreshedAt = useRef(0);
  const items = board.data ?? [];
  const photos = items.filter((i) => i.kind === 'PHOTO');
  const looks = items.filter((i) => i.kind === 'LOOK');
  const full = photos.length >= MAX_BOARD_PHOTOS;

  const del = useMutation({
    mutationFn: (i: BoardItem) => inspoApi.removeItem(i.id),
    onSuccess: () => {
      setRemoving(null);
      qc.invalidateQueries({ queryKey: IQK.board });
      toast('Removed from your board.');
    },
    onError: (e) => {
      setRemoving(null);
      toast(errorText(e), true);
    },
  });

  // A photo link expired (they last an hour): fetch fresh ones, at most once a minute.
  const refreshLinks = () => {
    if (Date.now() - refreshedAt.current < 60_000) return;
    refreshedAt.current = Date.now();
    void board.refetch();
  };

  function choose(f?: File) {
    if (!f) return;
    const problem = photoProblem(f);
    if (problem) return toast(problem, true);
    setPicked(f);
  }

  return (
    <>
      <Card>
        <div className="ins-upload">
          <span className="ic-round" aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 52, height: 52, borderRadius: 16, background: 'var(--warm)', color: 'var(--bronze)' }}>
            <ImagePlus size={24} />
          </span>
          <div className="stack" style={{ gap: 8, minWidth: 0 }}>
            <div>
              <p className="bold">Add your own photo</p>
              <p className="small muted">A screenshot or a photo of a look you like. JPEG, PNG or WebP, up to 5 MB. {photos.length} of {MAX_BOARD_PHOTOS} photos used.</p>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={full} onClick={() => file.current?.click()}>
                <Camera size={16} /> Add a photo
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onBrowse}><Sparkles size={16} /> Browse the style gallery</button>
            </div>
            {full && <p className="small" style={{ color: 'var(--warn-text)' }}>You have {MAX_BOARD_PHOTOS} photos. Remove one to add another.</p>}
          </div>
        </div>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
      </Card>

      <div style={{ marginTop: 12 }}>
        <Banner tone="info"><Info size={18} aria-hidden="true" /><span>Only you and the stylists at your studio can see your board. They look at it with you at your consultation.</span></Banner>
      </div>

      {board.isLoading ? <Spinner /> : board.error ? (
        <ErrorState error={errorText(board.error)} onRetry={() => board.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<Sparkles size={40} />} title="Your board is empty"
          message="Add a photo of a look you love, or save looks from the style gallery. Your stylist will see them at your consultation."
          action={<button className="btn btn-ghost btn-sm" onClick={onBrowse}>Browse the style gallery</button>} />
      ) : (
        <>
          {photos.length > 0 && (
            <Section title="My photos" count={photos.length}>
              <div className="ins-grid">
                {photos.map((i) => (
                  <BoardCard key={i.id} item={i} onBroken={refreshLinks}>
                    <div className="ins-acts">
                      <button type="button" className="btn btn-danger-text btn-sm" onClick={() => setRemoving(i)} aria-label="Remove this photo"><Trash2 size={15} /> Remove</button>
                    </div>
                  </BoardCard>
                ))}
              </div>
            </Section>
          )}
          {looks.length > 0 && (
            <Section title="Saved looks" count={looks.length}>
              <div className="ins-grid">
                {looks.map((i) => (
                  <BoardCard key={i.id} item={i}>
                    <div className="ins-acts">
                      <button type="button" className="btn btn-danger-text btn-sm" onClick={() => setRemoving(i)} aria-label={`Remove ${i.title}`}><Trash2 size={15} /> Remove</button>
                    </div>
                  </BoardCard>
                ))}
              </div>
              <p className="tiny muted" style={{ marginTop: 8 }}>{looks.length} of {MAX_BOARD_LOOKS} saved looks.</p>
            </Section>
          )}
        </>
      )}

      {picked && <PhotoDialog file={picked} onClose={() => setPicked(null)} />}
      <Confirm
        open={!!removing}
        title={removing?.kind === 'PHOTO' ? 'Remove this photo?' : `Remove "${removing?.title ?? ''}"?`}
        message={removing?.kind === 'PHOTO' ? "It's deleted from your board. Your stylist won't see it any more." : 'It comes off your board. You can save it again from the style gallery.'}
        confirm="Remove"
        danger
        busy={del.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && del.mutate(removing)}
      />
    </>
  );
}

/** Preview the chosen photo, add an optional note, upload. */
function PhotoDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [noting, setNoting] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const add = useMutation({
    mutationFn: () => inspoApi.addPhoto(file, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: IQK.board });
      toast('Photo added to your board.');
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title="Add to my board" actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={add.isPending} onClick={() => add.mutate()}>{add.isPending ? 'Adding…' : 'Add to my board'}</button>
      </>
    }>
      <div className="stack">
        {url && <img className="ins-preview" src={url} alt="The photo you chose" />}
        <NoteField id="ins-note" open={noting} onOpen={() => setNoting(true)} value={note} onChange={setNote} placeholder="e.g. I love the face-framing layers" />
      </div>
    </Modal>
  );
}

/** A look, big, with "Save to my board". */
function LookDialog({ look, board, onClose }: { look: Look; board: BoardItem[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [noting, setNoting] = useState(false);
  const saved = board.find((i) => i.kind === 'LOOK' && i.lookId === look.id);
  const save = useMutation({
    mutationFn: () => inspoApi.saveLook(look.id, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: IQK.board });
      toast(`"${look.title}" saved to your board.`);
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open wide onClose={onClose} title={look.title} actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Close</button>
        {saved ? (
          <button className="btn btn-primary" disabled><BookmarkCheck size={17} /> On your board</button>
        ) : (
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}><BookmarkPlus size={17} /> {save.isPending ? 'Saving…' : 'Save to my board'}</button>
        )}
      </>
    }>
      <div className="ins-big">
        <InsPicture src={lookSrc(look.imageUrl)} alt={look.title} />
        <div className="stack" style={{ gap: 10, minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <Pill tone="neutral">{look.category}</Pill>
            <Pill tone="neutral">{look.audience}</Pill>
            {look.length && look.length !== 'Any' && <Pill tone="neutral">{look.length}</Pill>}
          </div>
          {look.description && <p className="small" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{look.description}</p>}
          {look.tags.length > 0 && <p className="tiny muted" style={{ overflowWrap: 'anywhere' }}>{look.tags.join(' · ')}</p>}
          {!saved && (
            <NoteField id="look-note" open={noting} onOpen={() => setNoting(true)} value={note} onChange={setNote} placeholder="e.g. This color, but a bit shorter" />
          )}
          {saved && <p className="small muted">This look is on your board. Your stylist will see it at your consultation.</p>}
          <p className="tiny muted">{lookMeta(look)}</p>
        </div>
      </div>
    </Modal>
  );
}

/** "Add a note for your stylist" (a button first, so phones don't open the keyboard straight away). */
function NoteField({ id, open, onOpen, value, onChange, placeholder }: {
  id: string; open: boolean; onOpen: () => void; value: string; onChange: (v: string) => void; placeholder: string;
}) {
  if (!open) {
    return (
      <button type="button" className="btn btn-text btn-sm" style={{ justifySelf: 'start' }} onClick={onOpen}>
        <MessageSquarePlus size={16} /> Add a note for your stylist
      </button>
    );
  }
  return (
    <Field label="Note for your stylist (optional)" htmlFor={id} hint={`${value.length}/200`}>
      <input id={id} className="input" maxLength={200} autoFocus placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
