// Pieces shared by the client's Inspiration page and consultation step 03: look cards, board cards and the
// filterable style gallery.
import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ImageOff, Search, Sparkles, User as UserIcon } from 'lucide-react';
import { errorText } from '@/lib/api';
import { Empty, ErrorState, Pill, Spinner } from '@/components/ui';
import { IQK, STYLE_CATEGORIES, boardSrc, inspoApi, lookMeta, lookSrc, type BoardItem, type Look } from './inspirationApi';
import './inspiration.css';

/** A picture that falls back to a soft placeholder (and tells the parent, e.g. to refresh an expired link). */
export function InsPicture({ src, alt, placeholder, onBroken }: { src: string | null; alt: string; placeholder?: ReactNode; onBroken?: () => void }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return (
    <span className="ins-photo">
      {src && !broken ? (
        <img src={src} alt={alt} loading="lazy" onError={() => { setBroken(true); onBroken?.(); }} />
      ) : (
        <span className="ins-ph" aria-hidden={alt ? undefined : true}>{placeholder ?? <><ImageOff size={22} aria-hidden="true" /><span>No picture</span></>}</span>
      )}
    </span>
  );
}

export function LookCard({ look, onOpen, picked, badge, children }: { look: Look; onOpen: () => void; picked?: boolean; badge?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`ins-card${picked ? ' picked' : ''}`}>
      <button type="button" className="ins-open" onClick={onOpen} aria-pressed={picked === undefined ? undefined : picked}
        aria-label={`${look.title}, ${lookMeta(look)}${picked ? ', chosen' : ''}`}>
        <InsPicture src={lookSrc(look.imageUrl)} alt="" />
        {badge && <span className="ins-badge">{badge}</span>}
        {picked && <span className="ins-check" aria-hidden="true"><CheckCircle2 size={18} /></span>}
        <span className="ins-body">
          <span className="ins-title">{look.title}</span>
          <span className="ins-meta">{lookMeta(look)}</span>
        </span>
      </button>
      {children}
    </div>
  );
}

/** One item on a client's board (their photo or a saved look). */
export function BoardCard({ item, onOpen, picked, onBroken, children }: {
  item: BoardItem; onOpen?: () => void; picked?: boolean; onBroken?: () => void; children?: ReactNode;
}) {
  const photo = item.kind === 'PHOTO';
  const inner = (
    <>
      <InsPicture src={boardSrc(item.imageUrl)} alt="" onBroken={onBroken}
        placeholder={<><UserIcon size={22} aria-hidden="true" /><span>{photo ? 'Photo' : 'Look'}</span></>} />
      <span className="ins-badge"><Pill tone={photo ? 'info' : 'neutral'}>{photo ? 'Photo' : item.category || 'Look'}</Pill></span>
      {picked && <span className="ins-check" aria-hidden="true"><CheckCircle2 size={18} /></span>}
      <span className="ins-body">
        <span className="ins-title">{photo ? 'My photo' : item.title}</span>
        {item.note ? <span className="ins-note">“{item.note}”</span> : <span className="ins-meta">{photo ? 'Added by you' : 'From the style gallery'}</span>}
      </span>
    </>
  );
  return (
    <div className={`ins-card${picked ? ' picked' : ''}`}>
      {onOpen ? (
        <button type="button" className="ins-open" onClick={onOpen} aria-pressed={picked === undefined ? undefined : picked}
          aria-label={`${photo ? 'Client photo' : item.title}${item.note ? `: ${item.note}` : ''}${picked ? ', chosen' : ''}`}>{inner}</button>
      ) : (
        <div className="ins-open" style={{ cursor: 'default' }}>{inner}</div>
      )}
      {children}
    </div>
  );
}

export type AudienceFilter = 'All' | 'Women' | 'Men';

/** The style gallery with category chips, Women / Men / All and search. */
export function GalleryBrowser({ salonId, initialAudience = 'All', onOpen, pickedIds, enabled = true, tight, emptyHint }: {
  salonId: number | null;
  initialAudience?: AudienceFilter;
  onOpen: (l: Look) => void;
  pickedIds?: number[];
  enabled?: boolean;
  tight?: boolean;
  emptyHint?: string;
}) {
  const [category, setCategory] = useState('All');
  const [audience, setAudience] = useState<AudienceFilter>(initialAudience);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 300);
    return () => window.clearTimeout(t);
  }, [text]);
  const cat = category === 'All' ? '' : category;
  const aud = audience === 'All' ? '' : audience;
  const gallery = useQuery({
    queryKey: IQK.gallery(salonId, cat, aud, q),
    queryFn: () => inspoApi.gallery({ salonId, category: cat, audience: aud, q }),
    enabled,
    staleTime: 60_000,
  });
  const categories = gallery.data?.categories?.length ? gallery.data.categories : STYLE_CATEGORIES;
  const looks = gallery.data?.looks ?? [];
  const filtered = !!(cat || aud || q);
  return (
    <div>
      <div className="ins-filters">
        <div className="scroll-x" role="group" aria-label="Category">
          {['All', ...categories].map((c) => (
            <button key={c} type="button" className="chip" style={{ flex: '0 0 auto' }} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
        <div className="ins-filter-row">
          <div className="segmented" role="group" aria-label="Who the look is for">
            {(['All', 'Women', 'Men'] as AudienceFilter[]).map((a) => (
              <button key={a} type="button" aria-pressed={audience === a} onClick={() => setAudience(a)}>{a}</button>
            ))}
          </div>
          <label className="ins-search">
            <Search size={17} aria-hidden="true" />
            <input className="input" type="search" aria-label="Search looks" placeholder="Search: bob, curls, balayage…" value={text}
              onChange={(e) => setText(e.target.value)} />
          </label>
        </div>
      </div>
      {gallery.isLoading ? <Spinner /> : gallery.error ? (
        <ErrorState error={errorText(gallery.error)} onRetry={() => gallery.refetch()} />
      ) : looks.length === 0 ? (
        <Empty icon={<Sparkles size={36} />} title={filtered ? 'No looks match' : 'No looks yet'}
          message={filtered ? 'Try another category or word.' : emptyHint ?? 'The studio hasn’t added looks to the gallery yet.'} />
      ) : (
        <div className={`ins-grid${tight ? ' tight' : ''}`}>
          {looks.map((l) => <LookCard key={l.id} look={l} onOpen={() => onOpen(l)} picked={pickedIds ? pickedIds.includes(l.id) : undefined} />)}
        </div>
      )}
    </div>
  );
}
