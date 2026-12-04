// Photo check for consultation photos (the phone app's photo_quality.dart uses the same maths and limits).
// Fixes what can be fixed safely (a photo that is clearly too dark: light only, never the colours) and names what
// can't, so the stylist can retake the photo. Colour casts are never "corrected": that would guess the hair colour.

export type PhotoProblem = 'blurry' | 'tooSmall' | 'compressed' | 'blackWhite' | 'tinted' | 'tooDark' | 'overexposed';
export type PhotoFix = 'brightened';

export const PROBLEM_TEXT: Record<PhotoProblem, string> = {
  blurry: 'It looks blurry, or smoothed by a beauty filter. Retake it with the hair in focus.',
  tooSmall: "It's very small, so details can't be read. Retake it, or choose the original photo.",
  compressed: "It's heavily compressed (often from being forwarded in a chat). Retake it, or use the original photo.",
  blackWhite: "It's black and white, so the hair colour can't be read. Retake it without a filter.",
  tinted: 'It has a strong blue tint or filter, so the hair colour may be wrong. Retake it in natural light, without a filter.',
  tooDark: "It's too dark to fix. Retake it in better light.",
  overexposed: 'Parts of it are washed out by bright light. Retake it away from direct light.',
};

/** Short words added to the photo's name, so the AI knows (it reads the name). */
export const PROBLEM_WORD: Record<PhotoProblem, string> = {
  blurry: 'blurry', tooSmall: 'very small', compressed: 'heavily compressed', blackWhite: 'black and white',
  tinted: 'colour tint or filter', tooDark: 'too dark', overexposed: 'overexposed',
};
export const FIX_WORD: Record<PhotoFix, string> = { brightened: 'brightened' };

export interface Measure {
  mean: number; p2: number; p98: number; dark: number; bright: number; variety: number; cast: number; myb: number; sharp: number;
}

// Limits found by testing real photos and 13 kinds of damaged copies (see docs/ai-test-report).
export const LIMITS = {
  minSide: 400, // px
  blurry: 0.15, // sharpness (detail relative to contrast) below this
  detailTile: 8, // only parts of the photo with at least this much contrast are judged for blur
  blocky: 1.6, // JPEG block edges this much stronger than the rest
  // True black and white has almost no colour at all; silver hair or a grey wall still has some.
  bwVariety: 1.2, bwCast: 1.2,
  // Only a blue tint is flagged: warm filters look like warm hair colours (copper, brown) in these numbers,
  // so they are left to the AI, which names them itself.
  coolTint: -15,
  darkMean: 60, darkP98: 120, darkClipMax: 0.35, // dark photos: fixable when less than this share is pure black
  overexposedClip: 0.35,
};

/** Light, colour and sharpness numbers for an RGBA image (use one about 512 px wide). */
export function measure(d: Uint8ClampedArray | Uint8Array, w: number, h: number): Measure {
  const n = w * h;
  const Y = new Float32Array(n);
  let srg = 0, srg2 = 0, syb = 0, syb2 = 0, dark = 0, bright = 0;
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    Y[i] = y;
    hist[Math.min(255, Math.round(y))]++;
    const rg = r - g, yb = 0.5 * (r + g) - b;
    srg += rg; srg2 += rg * rg; syb += yb; syb2 += yb * yb;
    if (y < 12) dark++;
    if (y > 245) bright++;
  }
  const mrg = srg / n, myb = syb / n;
  const variety = Math.sqrt(Math.max(0, srg2 / n - mrg * mrg) + Math.max(0, syb2 / n - myb * myb));
  const pct = (q: number) => {
    let c = 0;
    for (let v = 0; v < 256; v++) { c += hist[v]; if (c > n * q) return v; }
    return 255;
  };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Y[i];
  return {
    mean: sum / n, p2: pct(0.02), p98: pct(0.98), dark: dark / n, bright: bright / n,
    variety, cast: Math.sqrt(mrg * mrg + myb * myb), myb, sharp: sharpness(Y, w, h),
  };
}

/**
 * Detail relative to contrast (mean |Laplacian| ÷ spread) in the 3 sharpest tiles of a 4×4 grid, judging only tiles with real
 * content: a soft or plain background (whose camera noise looks "sharp") doesn't count, and light (blonde) or dark photos
 * aren't mistaken for blurry ones. A photo with no detailed part at all is not called blurry.
 */
function sharpness(Y: Float32Array, w: number, h: number): number {
  const T = 4, tiles: number[] = [];
  for (let ty = 0; ty < T; ty++) {
    for (let tx = 0; tx < T; tx++) {
      const x0 = Math.floor((tx * w) / T) + 1, x1 = Math.floor(((tx + 1) * w) / T) - 1;
      const y0 = Math.floor((ty * h) / T) + 1, y1 = Math.floor(((ty + 1) * h) / T) - 1;
      let l = 0, s = 0, s2 = 0, c = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * w;
        for (let x = x0; x < x1; x++) {
          const v = Y[row + x];
          l += Math.abs(4 * v - Y[row + x - 1] - Y[row + x + 1] - Y[row - w + x] - Y[row + w + x]);
          s += v; s2 += v * v;
          c++;
        }
      }
      const sd = c ? Math.sqrt(Math.max(0, s2 / c - (s / c) ** 2)) : 0;
      if (sd >= LIMITS.detailTile) tiles.push(l / c / sd);
    }
  }
  if (!tiles.length) return Infinity;
  tiles.sort((a, b) => b - a);
  const best = tiles.slice(0, 3);
  return best.reduce((a, b) => a + b, 0) / best.length;
}

/** JPEG 8×8 blockiness of a grayscale-able RGBA crop taken at the file's own size (≈1 normal, >1.6 heavy compression). */
export function blockiness(d: Uint8ClampedArray | Uint8Array, w: number, h: number): number {
  let edge = 0, inner = 0, ne = 0, ni = 0;
  const lum = (p: number) => 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  for (let y = 0; y < h; y++) {
    let prev = lum(y * w * 4);
    for (let x = 1; x < w; x++) {
      const v = lum((y * w + x) * 4);
      const diff = Math.abs(v - prev);
      if (x % 8 === 0) { edge += diff; ne++; } else { inner += diff; ni++; }
      prev = v;
    }
  }
  return ne && ni ? edge / ne / (inner / ni + 0.5) : 1;
}

/** What is wrong, and which light fix (if any) to try. `minSide` is the original photo's smaller side. */
export function assess(m: Measure, minSide: number, blocky: number): { problems: PhotoProblem[]; fix: PhotoFix | null } {
  const L = LIMITS;
  const problems: PhotoProblem[] = [];
  let fix: PhotoFix | null = null;
  if (minSide < L.minSide) problems.push('tooSmall');
  if (blocky > L.blocky) problems.push('compressed');
  problems.push(...colourProblems(m));
  if (m.mean < L.darkMean && m.p98 < L.darkP98) {
    if (m.dark > L.darkClipMax) problems.push('tooDark');
    else fix = 'brightened';
  } else if (m.bright > L.overexposedClip) {
    problems.push('overexposed');
  }
  // A light photo is never "stretched": that would darken blonde hair and change its level.
  return { problems, fix };
}

/** Black and white, or a strong colour tint / filter (judge a dark photo after brightening it). */
export function colourProblems(m: Measure): PhotoProblem[] {
  const L = LIMITS;
  if (m.mean < 20) return []; // too dark to judge colour
  if (m.variety < L.bwVariety && m.cast < L.bwCast) return ['blackWhite'];
  if (m.myb < L.coolTint) return ['tinted'];
  return [];
}

/**
 * Light-only fix, the same curve on red, green and blue (so the hair's colour is kept): stretch the darkest and lightest
 * 1% to the full range, then lift the mid-tones of a dark photo.
 */
export function adjustLight(d: Uint8ClampedArray, m: Measure, fix: PhotoFix): void {
  const n = d.length / 4;
  const hist = new Uint32Array(256);
  for (let p = 0; p < d.length; p += 4) hist[Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2])]++;
  const pct = (q: number) => {
    let c = 0;
    for (let v = 0; v < 256; v++) { c += hist[v]; if (c > n * q) return v; }
    return 255;
  };
  const lo = Math.min(pct(0.01), 60);
  const hi = Math.max(pct(0.995), lo + 40);
  const mid = (Math.min(255, Math.max(0, m.mean - lo)) * 255) / (hi - lo) / 255; // mean after stretching, 0..1
  const gamma = fix === 'brightened' && mid > 0 && mid < 0.42 ? Math.min(1, Math.max(0.45, Math.log(0.42) / Math.log(mid))) : 1;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const s = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    lut[v] = Math.round(255 * Math.pow(s, gamma));
  }
  for (let p = 0; p < d.length; p += 4) { d[p] = lut[d[p]]; d[p + 1] = lut[d[p + 1]]; d[p + 2] = lut[d[p + 2]]; }
}

export interface PhotoCheck {
  base64: string; // what to use: adjusted if a fix was applied
  originalBase64: string; // as picked (resized), to undo the fix
  fixes: PhotoFix[];
  problems: PhotoProblem[];
}

const MAX = 1024; // like the phone app's picker
const ANALYSE = 512;

function loadImage(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve({ img: i, url });
    i.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't an image we can read.")); };
    i.src = url;
  });
}

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not read the photo.');
  return { c, ctx };
}

const toBase64 = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';

/** Reads a picked photo: resizes it (max 1024 px, JPEG .85), checks it, and fixes light problems it safely can. */
export async function checkPhoto(file: File): Promise<PhotoCheck> {
  const { img, url } = await loadImage(file);
  try {
    const nw = img.naturalWidth, nh = img.naturalHeight;
    // JPEG blocks are only visible at the file's own size: test a centre crop at that size.
    const cw = Math.max(8, Math.floor(Math.min(nw, 512) / 8) * 8), ch = Math.max(8, Math.floor(Math.min(nh, 512) / 8) * 8);
    const ox = Math.floor((nw - cw) / 16) * 8, oy = Math.floor((nh - ch) / 16) * 8;
    const crop = canvasOf(cw, ch);
    crop.ctx.drawImage(img, ox, oy, cw, ch, 0, 0, cw, ch);
    const blocky = blockiness(crop.ctx.getImageData(0, 0, cw, ch).data, cw, ch);

    const scale = Math.min(1, MAX / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
    const big = canvasOf(w, h);
    big.ctx.fillStyle = '#FFFFFF';
    big.ctx.fillRect(0, 0, w, h);
    big.ctx.drawImage(img, 0, 0, w, h);
    const originalBase64 = toBase64(big.c);

    const measureCanvas = (src: HTMLCanvasElement) => {
      const s = Math.min(1, ANALYSE / Math.max(src.width, src.height));
      const sw = Math.max(3, Math.round(src.width * s)), sh = Math.max(3, Math.round(src.height * s));
      const small = canvasOf(sw, sh);
      small.ctx.drawImage(src, 0, 0, sw, sh);
      return measure(small.ctx.getImageData(0, 0, sw, sh).data, sw, sh);
    };
    const m = measureCanvas(big.c);
    const { problems, fix } = assess(m, Math.min(nw, nh), blocky);
    let base64 = originalBase64;
    let sharp = m.sharp;
    const fixes: PhotoFix[] = [];
    if (fix) {
      const data = big.ctx.getImageData(0, 0, w, h);
      adjustLight(data.data, m, fix);
      big.ctx.putImageData(data, 0, 0);
      base64 = toBase64(big.c);
      fixes.push(fix);
      const after = measureCanvas(big.c);
      sharp = after.sharp; // a dark photo looks soft until it is brightened
      // Colour is judged again on the fixed photo (a dark photo looks colourless before).
      const others = problems.filter((x) => x !== 'blackWhite' && x !== 'tinted');
      problems.length = 0;
      problems.push(...others, ...colourProblems(after));
    }
    if (sharp < LIMITS.blurry && !problems.includes('tooDark')) problems.push('blurry');
    return { base64, originalBase64, fixes, problems };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The photo's name with what the check found, e.g. "IMG_1.jpg (brightened by Vela Muse; kept although: blurry)". */
export function describedName(name: string, fixes: PhotoFix[], kept: PhotoProblem[]): string {
  const bits: string[] = [];
  if (fixes.length) bits.push(`${fixes.map((f) => FIX_WORD[f]).join(', ')} by Vela Muse`);
  if (kept.length) bits.push(`stylist kept it although: ${kept.map((p) => PROBLEM_WORD[p]).join(', ')}`);
  return bits.length ? `${name} (${bits.join('; ')})` : name;
}
