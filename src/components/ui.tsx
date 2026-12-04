import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarX, Inbox } from 'lucide-react';
import { serverUrl } from '@/lib/api';
import { lazyBg, sized } from '@/lib/lazyBg';
import { initials } from '@/lib/format';

// ------------------------------------------------------------------ layout

export function PageHeader({ eyebrow, title, sub, actions }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </header>
  );
}

export function Section({ title, count, action, children }: { title: ReactNode; count?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="section-title">
        <h2>
          {title}
          {count != null && <span className="count">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = '', onClick, style }: { children: ReactNode; className?: string; onClick?: () => void; style?: React.CSSProperties }) {
  if (onClick) {
    return (
      <div
        className={`card link ${className}`}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        style={style}
      >
        {children}
      </div>
    );
  }
  return (
    <div className={`card ${className}`} style={style}>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: string; onClick?: () => void }) {
  return (
    <Card onClick={onClick}>
      <div className="stat">
        <span className="label">{label}</span>
        <span className="value num">{value}</span>
        {hint && <span className="hint">{hint}</span>}
      </div>
    </Card>
  );
}

export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'dark';
export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function toneFor(status?: string | null): Tone {
  switch ((status ?? '').toUpperCase()) {
    case 'SIGNED':
    case 'COMPLETED':
    case 'GRADED':
    case 'APPROVED':
    case 'VERIFIED':
    case 'ACTIVE':
      return 'ok';
    case 'CONFIRMED':
    case 'IN_PROGRESS':
    case 'REQUESTED':
    case 'SUBMITTED':
    case 'OFFERED':
      return 'info';
    case 'PENDING':
    case 'WAITING':
    case 'DRAFT':
      return 'warn';
    case 'CANCELLED':
    case 'REJECTED':
    case 'EXPIRED':
    case 'INACTIVE':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function Avatar({ name, url, size = 40 }: { name?: string | null; url?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const src = url && !broken ? (url.startsWith('data:') ? url : serverUrl(url)) : null;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {src ? <img src={src} alt="" onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

/** Service photo (server-hosted /catalog/images/... or https), or a soft placeholder. */
export function Thumb({ url, size = 64, w, h, radius = 12, label }: { url?: string | null; size?: number; w?: number | string; h?: number | string; radius?: number; label?: string }) {
  const src = url ? (url.startsWith('/catalog/images/') ? serverUrl(url) : /^https:\/\//.test(url) ? url : null) : null;
  return (
    <div
      className="thumb"
      role={label ? 'img' : undefined}
      aria-label={label}
      {...lazyBg(sized(src, typeof (w ?? size) === 'number' ? (w ?? size) as number : 640), { width: w ?? size, height: h ?? size, borderRadius: radius })}
    >
      {!src && <span className="tiny bold">VELA</span>}
    </div>
  );
}

export function DateBlock({ date, dark }: { date: Date; dark?: boolean }) {
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getMonth()];
  const w = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
  return (
    <div className={`dateblock ${dark ? 'dark' : ''}`} aria-hidden="true">
      <span className="m">{w}</span>
      <span className="d">{date.getDate()}</span>
      <span className="m">{m}</span>
    </div>
  );
}

// ------------------------------------------------------------------ states

export function Spinner() {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function Empty({ icon, title, message, action }: { icon?: ReactNode; title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon ?? <Inbox size={40} />}
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="empty">
      <CalendarX size={36} />
      <h3>Couldn't load this</h3>
      <p>{error}</p>
      {onRetry && (
        <button className="btn btn-ghost btn-sm" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Renders loading / error / content for a query-like object. */
export function Load<T>({ q, children }: { q: { isLoading: boolean; error: unknown; data: T | undefined; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorState error={(q.error as Error).message} onRetry={() => q.refetch()} />;
  if (q.data === undefined) return null;
  return <>{children(q.data)}</>;
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode }) {
  return (
    <div className={`banner ${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ forms

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <span className="switch">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </span>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ modal

export function Modal({ open, onClose, title, children, actions, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; actions?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button');
    first?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref}>
        <h2>{title}</h2>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Confirm({
  open, title, message, confirm = 'Confirm', danger, busy, onConfirm, onClose, children,
}: { open: boolean; title: string; message?: ReactNode; confirm?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Keep it
          </button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onConfirm}>
            {busy ? 'Working…' : confirm}
          </button>
        </>
      }
    >
      {message && <div className="muted">{message}</div>}
      {children}
    </Modal>
  );
}

// ------------------------------------------------------------------ toasts

export type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; text: string; error?: boolean; action?: ToastAction };
const ToastCtx = createContext<(text: string, error?: boolean, action?: ToastAction) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, error?: boolean, action?: ToastAction) => {
    const id = Date.now() + Math.random();
    let added = false;
    setItems((x) => {
      // The same message twice at once (e.g. a screen and the plan notice) shows once, keeping any action.
      const same = x.find((t) => t.text === text);
      if (same) return action && !same.action ? x.map((t) => (t === same ? { ...t, action } : t)) : x;
      added = true;
      return [...x.slice(-2), { id, text, error, action }];
    });
    setTimeout(() => added && setItems((x) => x.filter((t) => t.id !== id)), action ? 9000 : error ? 6000 : 3500);
  }, []);
  const dismiss = (id: number) => setItems((x) => x.filter((t) => t.id !== id));
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.error ? 'error' : ''}`}>
            {t.text}
            {t.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  dismiss(t.id);
                  t.action!.onClick();
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** toast('Saved') or toast(message, true) for an error; an optional action adds a button (e.g. "See plans"). */
export const useToast = () => useContext(ToastCtx);
