// Home carousel slides and service packages: data helpers and the pieces shown on the client and visitor Home.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ChevronLeft, ChevronRight, Clock, ExternalLink, Pause, Play, Store, Ticket } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { lazyBg, sized } from '@/lib/lazyBg';
import { minutesLabel, usd } from '@/lib/format';
import { Banner, Pill, Thumb } from '@/components/ui';
import { photoSrc } from '@/features/client/shared';
import type { LinkType, MyPackage, Pkg, PublicHome, Slide } from './types';
import './packages.css';

export const PQK = {
  home: (salonId: number | null) => ['public', 'home', salonId] as const,
  pkg: (id: number) => ['public', 'package', id] as const,
  mine: ['client', 'packages', 'mine'] as const,
  banners: (salonId: number | null) => ['content', 'banners', salonId] as const,
  packages: (salonId: number | null) => ['content', 'packages', salonId] as const,
  holders: (id: number) => ['content', 'holders', id] as const,
};

/** Slides and packages showing now for a studio (plus every-studio ones). No sign-in needed. */
export function usePublicHome(salonId: number | null, enabled = true) {
  return useQuery({
    queryKey: PQK.home(salonId),
    queryFn: () => api.get<PublicHome>(`/public/home${salonId ? `?salonId=${salonId}` : ''}`, { auth: false }),
    enabled,
    staleTime: 60_000,
  });
}

export function usePackage(id: number | null) {
  return useQuery({
    queryKey: PQK.pkg(id ?? 0),
    queryFn: () => api.get<Pkg>(`/public/packages/${id}`, { auth: false }),
    enabled: id != null,
    // A hidden or removed package answers 400/404: no point asking again.
    retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2,
  });
}

/** The signed-in client's sets of visits. */
export function useMyPackages(enabled = true) {
  return useQuery({ queryKey: PQK.mine, queryFn: () => api.get<MyPackage[]>('/packages/mine'), enabled, staleTime: 30_000 });
}

export const isOneVisit = (p: Pick<Pkg, 'kind'>) => p.kind === 'BUNDLE';

/** "One visit" or "5 visits". */
export function kindLabel(p: Pick<Pkg, 'kind' | 'visits' | 'items'>): string {
  if (p.kind === 'BUNDLE') return 'One visit';
  const n = p.visits ?? p.items.reduce((s, i) => s + (i.quantity || 0), 0);
  return `${n} visit${n === 1 ? '' : 's'}`;
}

/** "Use within 90 days" / "No end date". */
export function validLabel(days?: number | null): string {
  if (!days) return 'No end date';
  if (days % 365 === 0) return `Use within ${days / 365} year${days === 365 ? '' : 's'}`;
  if (days % 30 === 0 && days >= 60) return `Use within ${days / 30} months`;
  return `Use within ${days} days`;
}

export const studioLabel = (x: { salonId: number | null; salonName?: string | null }) => (x.salonId == null ? 'All studios' : x.salonName ?? 'One studio');

/** Short line under a package name: what's in it. */
export function packageMeta(p: Pkg): string {
  if (p.kind === 'BUNDLE') {
    return [`${p.items.length} services`, p.durationMinutes ? minutesLabel(p.durationMinutes) : null].filter(Boolean).join(' · ');
  }
  return [p.items.length === 1 ? p.items[0].serviceName : `${p.items.length} services`, validLabel(p.validDays)].join(' · ');
}

const DEFAULT_BUTTON: Record<LinkType, string> = {
  NONE: '',
  SERVICE: 'See service',
  PACKAGE: 'See package',
  PAGE: 'Open',
  CATEGORY: 'See services',
  MEMBERSHIP: 'See membership',
  BOOK: 'Book a visit',
  URL: 'Learn more',
};
export const buttonLabel = (s: Pick<Slide, 'linkType' | 'buttonText'>) => (s.linkType === 'NONE' ? '' : (s.buttonText ?? '').trim() || DEFAULT_BUTTON[s.linkType]);

/** Only https links open from a slide. */
export const safeUrl = (v?: string | null) => (v && /^https:\/\//i.test(v.trim()) ? v.trim() : null);

// ------------------------------------------------------------------ one slide (also the live preview in the editor)

export function SlideView({
  slide, onAction, active = true, preview = false, load = true,
}: { slide: Pick<Slide, 'title' | 'subtitle' | 'imageUrl' | 'buttonText' | 'linkType' | 'linkValue'>; onAction?: () => void; active?: boolean; preview?: boolean; load?: boolean }) {
  const src = photoSrc(slide.imageUrl);
  // A copy as wide as the screen (the slide spans the page, up to the content width).
  const shown = load ? sized(src, typeof window === 'undefined' ? 1240 : Math.min(window.innerWidth, 1240)) : null;
  const label = buttonLabel(slide);
  const url = slide.linkType === 'URL' ? safeUrl(slide.linkValue) : null;
  const tab = active ? 0 : -1;
  let button: ReactNode = null;
  if (label) {
    if (preview) button = <span className="btn btn-gold btn-sm pk-slide-btn" aria-hidden="true">{label}</span>;
    else if (slide.linkType === 'URL') {
      button = url ? (
        <a className="btn btn-gold btn-sm pk-slide-btn" href={url} target="_blank" rel="noreferrer" tabIndex={tab}>
          {label} <ExternalLink size={15} aria-hidden="true" />
        </a>
      ) : null;
    } else {
      button = <button type="button" className="btn btn-gold btn-sm pk-slide-btn" tabIndex={tab} onClick={onAction}>{label}</button>;
    }
  }
  return (
    <div className={`pk-slide ${src ? 'has-photo' : ''}`} style={shown ? { backgroundImage: `url("${shown}")` } : undefined}>
      <div className="pk-slide-body">
        <h2 className="pk-slide-title">{slide.title || (preview ? 'Your title' : '')}</h2>
        {slide.subtitle && <p className="pk-slide-text">{slide.subtitle}</p>}
        {button}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the carousel

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Picture slides at the top of Home: auto-advances every 5 seconds (not with reduced motion), pauses on hover, focus
 * or the pause button, swipes on touch, arrow keys move between slides. Renders nothing without slides.
 */
export function HomeCarousel({ slides, onAction }: { slides: Slide[]; onAction: (s: Slide) => void }) {
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [stopped, setStopped] = useState(reducedMotion);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;
  const i = n ? Math.min(index, n - 1) : 0;
  const go = useCallback((to: number) => setIndex(((to % n) + n) % n), [n]);
  const playing = n > 1 && !stopped && !hover && !focus;
  // Download a slide's photo only when it is shown or next, so the first slide's photo loads first.
  const [reach, setReach] = useState(0);
  useEffect(() => {
    setReach((r) => Math.max(r, i));
    const t = window.setTimeout(() => setReach((r) => Math.max(r, i + 1)), 1500);
    return () => window.clearTimeout(t);
  }, [i]);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setIndex((x) => (x + 1) % n);
    }, 5000);
    return () => window.clearInterval(t);
  }, [playing, n]);

  if (!n) return null;
  return (
    <section
      className="pk-car"
      aria-roledescription="carousel"
      aria-label="Highlights"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
      onKeyDown={(e) => {
        if (n < 2) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      }}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t || n < 2) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? i + 1 : i - 1);
      }}
    >
      <div className="pk-car-view">
        <div className="pk-car-track" style={{ transform: `translateX(-${i * 100}%)` }} aria-live={playing ? 'off' : 'polite'}>
          {slides.map((s, k) => (
            <div key={s.id} className="pk-car-item" role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== i}>
              <SlideView slide={s} active={k === i} load={k <= reach || k === (i - 1 + n) % n} onAction={() => onAction(s)} />
            </div>
          ))}
        </div>
        {n > 1 && (
          <>
            <button type="button" className="pk-car-arrow prev" aria-label="Previous slide" onClick={() => go(i - 1)}><ChevronLeft size={20} /></button>
            <button type="button" className="pk-car-arrow next" aria-label="Next slide" onClick={() => go(i + 1)}><ChevronRight size={20} /></button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="pk-car-foot">
          <div className="pk-dots" role="group" aria-label="Choose a slide">
            {slides.map((s, k) => (
              <button key={s.id} type="button" className="pk-dot" aria-label={`Slide ${k + 1}: ${s.title}`} aria-current={k === i ? 'true' : undefined} onClick={() => go(k)} />
            ))}
          </div>
          <button type="button" className="pk-car-pause" aria-label={stopped ? 'Play slides' : 'Pause slides'} onClick={() => setStopped((x) => !x)}>
            {stopped ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ package cards

export function PriceLine({ p, size = 20 }: { p: Pick<Pkg, 'price' | 'regularPrice' | 'savings'>; size?: number }) {
  const save = p.savings != null && p.savings > 0 ? p.savings : null;
  return (
    <span className="pk-price-line">
      <span className="cl-price" style={{ fontSize: size }}>{usd(p.price)}</span>
      {save != null && p.regularPrice != null && <span className="cl-strike">{usd(p.regularPrice)}</span>}
      {save != null && <Pill tone="ok">Save {usd(save)}</Pill>}
    </span>
  );
}

export function PackageCard({ p, onOpen, footer }: { p: Pkg; onOpen?: () => void; footer?: ReactNode }) {
  const src = photoSrc(p.imageUrl);
  const body = (
    <>
      <span className="pk-photo" {...lazyBg(sized(src, 340))} role="img" aria-label={p.name}>
        {!src && <Ticket size={28} aria-hidden="true" />}
        <span className="pk-kind"><Pill tone={p.kind === 'BUNDLE' ? 'dark' : 'info'}>{kindLabel(p)}</Pill></span>
      </span>
      <span className="pk-card-body">
        <span className="pk-name">{p.name}</span>
        <span className="small muted pk-meta">{packageMeta(p)}</span>
        <PriceLine p={p} size={18} />
      </span>
    </>
  );
  if (!onOpen) return <div className="pk-card">{body}{footer}</div>;
  return (
    <div className="pk-card">
      <button type="button" className="pk-card-open" onClick={onOpen}>{body}</button>
      {footer}
    </div>
  );
}

/** The "Packages" section on Home. */
export function PackageRow({ packages, onOpen }: { packages: Pkg[]; onOpen: (p: Pkg) => void }) {
  return (
    <div className="pk-row">
      {packages.map((p) => <PackageCard key={p.id} p={p} onOpen={() => onOpen(p)} />)}
    </div>
  );
}

// ------------------------------------------------------------------ package details (client page and visitor sheet)

export function PackageInfo({ p, showPicture = true }: { p: Pkg; showPicture?: boolean }) {
  const one = isOneVisit(p);
  const save = p.savings != null && p.savings > 0 ? p.savings : null;
  return (
    <div className="stack">
      {showPicture && photoSrc(p.imageUrl) && <Thumb url={p.imageUrl} w="100%" h={220} radius={18} label={p.name} />}
      <div className="row wrap" style={{ gap: 6 }}>
        <Pill tone={one ? 'dark' : 'info'}>{kindLabel(p)}</Pill>
        <span className="row small muted" style={{ gap: 4 }}><Store size={15} aria-hidden="true" /> {studioLabel(p)}</span>
      </div>
      {p.description && <p className="pk-desc">{p.description}</p>}
      {p.available === false && (
        <Banner tone="warn"><span>Some of these services aren't offered right now, so this package can't be booked or bought at the moment.</span></Banner>
      )}

      <div>
        <p className="cl-label" style={{ marginTop: 6 }}>{one ? 'All in one visit' : "What's included"}</p>
        <ul className="pk-items">
          {p.items.map((it) => (
            <li key={it.serviceId} className={it.available === false ? 'off' : undefined}>
              <Thumb url={it.imageUrl} size={44} radius={10} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: 'block', overflowWrap: 'anywhere' }}>
                  {!one && it.quantity > 1 ? `${it.quantity} × ` : ''}{it.serviceName}
                </span>
                <span className="tiny muted">
                  {[it.durationMinutes ? minutesLabel(it.durationMinutes) : null, it.available === false ? 'Not offered right now' : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              {it.price != null && <span className="small muted num">{!one && it.quantity > 1 ? `${usd(it.price)} each` : usd(it.price)}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="pk-sum">
        {p.regularPrice != null && (
          <div className="row between"><span className="muted">Separately</span><span className="num">{usd(p.regularPrice)}</span></div>
        )}
        <div className="row between"><span className="bold">Package price</span><span className="cl-price" style={{ fontSize: 22 }}>{usd(p.price)}</span></div>
        {save != null && <div className="row between"><span className="bold" style={{ color: 'var(--ok-text)' }}>You save</span><span className="bold num" style={{ color: 'var(--ok-text)' }}>{usd(save)}</span></div>}
        <div className="row small muted" style={{ gap: 6, marginTop: 4 }}>
          {one ? (
            <><Clock size={15} aria-hidden="true" /> {p.durationMinutes ? `About ${minutesLabel(p.durationMinutes)} in the chair, booked as one visit` : 'Booked as one visit'}</>
          ) : (
            <><CalendarCheck size={15} aria-hidden="true" /> {`${kindLabel(p)}, paid upfront · ${validLabel(p.validDays)}${p.validDays ? ' of buying' : ''}`}</>
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the client's own sets of visits

const STATUS: Record<string, { label: string; tone: 'ok' | 'neutral' | 'danger' }> = {
  ACTIVE: { label: 'Active', tone: 'ok' },
  USED_UP: { label: 'All used', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
};
export const purchaseStatus = (s: string) => STATUS[s] ?? { label: s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' '), tone: 'neutral' as const };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Feb 10, 2027" from a date or a UTC timestamp. */
export function dayLabel(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00' : /[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z');
  return Number.isNaN(d.getTime()) ? '' : `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** One set of visits: visits left per service, expiry, and a Book button per service with visits left. */
export function MyPackageCard({ m, onBook }: { m: MyPackage; onBook?: (serviceId: number) => void }) {
  const st = purchaseStatus(m.status);
  const active = m.status === 'ACTIVE';
  return (
    <div className="card pk-mine">
      <div className="row between wrap" style={{ gap: 8, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 18, overflowWrap: 'anywhere' }}>{m.packageName}</h3>
          <p className="small muted row" style={{ gap: 4, marginTop: 2 }}><Store size={14} aria-hidden="true" /> {studioLabel(m)}</p>
        </div>
        <Pill tone={st.tone}>{st.label}</Pill>
      </div>
      <p className="small" style={{ marginTop: 8 }}>
        <span className="bold">{m.visitsLeft} of {m.visitsTotal} visits left</span>
        {m.expiresAt ? <span className="muted"> · {m.status === 'EXPIRED' ? 'Ended' : 'Use by'} {dayLabel(m.expiresAt)}</span> : <span className="muted"> · No end date</span>}
      </p>
      <ul className="pk-credits">
        {m.credits.map((c) => (
          <li key={c.serviceId}>
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="small bold" style={{ display: 'block', overflowWrap: 'anywhere' }}>{c.serviceName}</span>
              <span className="progress" aria-hidden="true"><span style={{ width: `${c.total ? (c.left / c.total) * 100 : 0}%` }} /></span>
              <span className="tiny muted">{c.left} of {c.total} left</span>
            </span>
            {active && c.left > 0 && onBook && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onBook(c.serviceId)} aria-label={`Book ${c.serviceName} with this package`}>Book</button>
            )}
          </li>
        ))}
      </ul>
      {m.manual && <p className="tiny muted" style={{ marginTop: 8 }}>Added by the studio.</p>}
    </div>
  );
}

export function NoPackagesYet() {
  return (
    <p className="small muted">
      You don't have any packages yet. Studios offer them on <Link to="/app/home" className="bold">Home</Link>.
    </p>
  );
}
