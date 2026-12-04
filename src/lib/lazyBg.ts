// Background photos that download only when they come near the screen, then fade in.
// Usage: <span className="photo" {...lazyBg(src)} />  (pass sized(src, 480) for small cards).
import type { CSSProperties } from 'react';

const ATTR = 'data-bg';

const observer: IntersectionObserver | null =
  typeof window !== 'undefined' && 'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            const el = e.target as HTMLElement;
            observer?.unobserve(el);
            show(el, el.getAttribute(ATTR));
          }
        },
        { rootMargin: '300px 300px' },
      )
    : null;

function show(el: HTMLElement, src: string | null) {
  if (!src || el.dataset.bgShown === src) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = img.onerror = () => {
    if (el.getAttribute(ATTR) !== src) return; // the photo changed while this one loaded
    el.style.backgroundImage = `url("${src}")`;
    el.dataset.bgShown = src;
    el.classList.remove('lazy-in');
    void el.offsetWidth; // restart the fade when a new photo replaces an old one
    el.classList.add('lazy-in');
  };
  img.src = src;
}

/** Spread onto an element that shows `src` as its background photo. */
export function lazyBg(src: string | null | undefined, extra?: CSSProperties): { style?: CSSProperties; ref?: (el: HTMLElement | null) => void; [ATTR]?: string } {
  if (!src) {
    // The photo was removed: clear one this helper set earlier.
    const clear = (el: HTMLElement | null) => {
      if (el?.dataset.bgShown) { el.style.backgroundImage = ''; delete el.dataset.bgShown; }
    };
    return { style: extra, ref: clear };
  }
  if (!observer) return { style: { ...extra, backgroundImage: `url("${src}")` } };
  return {
    style: extra,
    [ATTR]: src,
    ref: (el) => {
      if (!el) return;
      if (el.dataset.bgShown === src) return;
      observer.observe(el);
    },
  };
}

/** Ask the image service for a smaller copy where it supports it (Unsplash and Pexels `w=`); other links are unchanged. */
export function sized(src: string | null | undefined, width: number): string | null {
  if (!src) return null;
  try {
    const u = new URL(src);
    if (u.hostname !== 'images.unsplash.com' && u.hostname !== 'images.pexels.com') return src;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const want = Math.round((width * dpr) / 80) * 80;
    const have = Number(u.searchParams.get('w')) || Infinity;
    if (want >= have) return src;
    u.searchParams.set('w', String(want));
    return u.toString();
  } catch {
    return src;
  }
}
