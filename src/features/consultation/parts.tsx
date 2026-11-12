import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Eraser, Star } from 'lucide-react';
import type { Tone } from '@/components/ui';
import { Pill } from '@/components/ui';
import { severityTone, type Conflict } from './model';

export function StepHead({ badge, title, sub }: { badge: string; title: string; sub: string }) {
  return (
    <div>
      <span className="cs-badge">{badge}</span>
      <h2 className="title" style={{ marginTop: 10 }}>{title}</h2>
      <p className="cs-sub">{sub}</p>
    </div>
  );
}

export function Label({ children, id, danger }: { children: ReactNode; id?: string; danger?: boolean }) {
  return <p className={`cs-label ${danger ? 'danger' : ''}`} id={id}>{children}</p>;
}

/** Single choice; tapping the chosen one again clears it (as the mobile ChoiceChips do). */
export function OneOf({ options, value, onChange, label }: { options: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" className="chip" aria-pressed={value === o} onClick={() => onChange(value === o ? '' : o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function ManyOf({ options, values, onToggle, label, variant }: { options: string[]; values: string[]; onToggle: (v: string) => void; label: string; variant?: 'love' | 'avoid' }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" className={`chip ${variant ? `cs-${variant}` : ''}`} aria-pressed={values.includes(o)} onClick={() => onToggle(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function Range({ id, value, min, max, step, onChange, left, right, label }: {
  id: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; left: string; right: string; label: string;
}) {
  return (
    <div>
      <input id={id} className="cs-range" type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))} />
      <div className="cs-range-ends"><span>{left}</span><span>{right}</span></div>
    </div>
  );
}

export function NextBar({ onBack, onNext, label, busy, disabled, backLabel = 'Back' }: {
  onBack?: () => void; onNext: () => void; label: string; busy?: boolean; disabled?: boolean; backLabel?: string;
}) {
  return (
    <div className="cs-actions">
      {onBack ? (
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={18} /> {backLabel}
        </button>
      ) : <span />}
      <div className="right">
        <button type="button" className="btn btn-primary" onClick={onNext} disabled={busy || disabled}>
          {label} <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

export function RiskItem({ c, showGuideline }: { c: Conflict; showGuideline?: boolean }) {
  const tone = severityTone(c.severity || 'Notice');
  return (
    <div className={`cs-risk ${tone}`}>
      <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
        <p className="bold" style={{ minWidth: 0 }}>{c.title}</p>
        <Pill tone={tone as Tone}>{(c.severity || 'Note').toUpperCase()}</Pill>
      </div>
      {c.desc && <p className="small muted" style={{ marginTop: 4 }}>{c.desc}</p>}
      {c.action && <p className="small" style={{ marginTop: 6 }}><b>{showGuideline ? 'Guideline:' : 'Action:'}</b> {c.action}</p>}
    </div>
  );
}

export function Stars({ value, onChange, disabled, label }: { value: number; onChange: (v: number) => void; disabled?: boolean; label: string }) {
  return (
    <div className="cs-stars" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" aria-label={`${i} of 5`} aria-pressed={i <= value} disabled={disabled} onClick={() => onChange(i)}>
          <Star size={26} fill={i <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ photos

/** Reads an image file into a JPEG (max 1024 px, quality .85, like the mobile picker) as base64 without prefix. */
export async function imageToJpegBase64(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file isn't an image we can read."));
      i.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not read the photo.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const jpegSrc = (b64: string) => `data:image/jpeg;base64,${b64}`;
export const pngSrc = (b64: string) => (b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`);

// ------------------------------------------------------------------ signature pad

export interface SignaturePadHandle {
  isEmpty: () => boolean;
  clear: () => void;
  /** Black ink on white as a base64 PNG (no prefix), or null if nothing was drawn. */
  toPngBase64: () => string | null;
}

type Pt = { x: number; y: number };

export const SignaturePad = forwardRef<SignaturePadHandle, { label: string; height?: number; disabled?: boolean; hintText?: string; clearText?: string }>(function SignaturePad(
  { label, height = 140, disabled, hintText = 'Sign here', clearText = 'Clear' },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Pt[][]>([]);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  const [width, setWidth] = useState(0);

  const redraw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    paint(ctx, strokes.current);
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => setWidth(c.clientWidth));
    ro.observe(c);
    setWidth(c.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !width) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = Math.round(width * ratio);
    c.height = Math.round(height * ratio);
    redraw();
  }, [width, height, redraw]);

  useImperativeHandle(ref, () => ({
    isEmpty: () => strokes.current.every((s) => s.length === 0),
    clear: () => {
      strokes.current = [];
      setEmpty(true);
      redraw();
    },
    toPngBase64: () => {
      const c = canvas.current;
      if (!c || strokes.current.every((s) => s.length === 0)) return null;
      const w = c.clientWidth || width;
      const out = document.createElement('canvas');
      out.width = Math.round(w * 2);
      out.height = Math.round(height * 2);
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.scale(2, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, height);
      paint(ctx, strokes.current);
      return out.toDataURL('image/png').split(',')[1] ?? null;
    },
  }), [height, redraw, width]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <div>
      <div className="row between" style={{ marginBottom: 6 }}>
        <p className="cs-label" style={{ margin: 0 }}>{label}</p>
        <button type="button" className="btn btn-text btn-sm" disabled={empty || disabled}
          onClick={() => { strokes.current = []; setEmpty(true); redraw(); }}>
          <Eraser size={15} /> {clearText}
        </button>
      </div>
      <div className="cs-sig">
        <canvas
          ref={canvas}
          style={{ height }}
          role="img"
          aria-label={`${label}: sign with your finger, a stylus or the mouse`}
          onPointerDown={(e) => {
            if (disabled) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            strokes.current.push([point(e)]);
            setEmpty(false);
            redraw();
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const s = strokes.current[strokes.current.length - 1];
            s.push(point(e));
            redraw();
          }}
          onPointerUp={() => { drawing.current = false; }}
          onPointerCancel={() => { drawing.current = false; }}
        />
        <span className="line" aria-hidden="true" />
        {empty && <span className="hint" aria-hidden="true">{hintText}</span>}
      </div>
    </div>
  );
});

function paint(ctx: CanvasRenderingContext2D, strokes: Pt[][]) {
  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0].x, s[0].y, 1.4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
    ctx.stroke();
  }
}
