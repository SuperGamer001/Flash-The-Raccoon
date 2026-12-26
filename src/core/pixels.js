// Tiny software rasteriser for crisp pixel art. No anti-aliasing, no DOM:
// the game uploads the result to a canvas, the CLI writes it to a PNG.

import { clamp } from './math.js';

const cache = new Map();
/** '#rrggbb' (or an already packed number) -> packed little-endian RGBA. */
export function C(c) {
  if (typeof c === 'number') return c;
  let v = cache.get(c);
  if (v === undefined) {
    const n = parseInt(c.slice(1), 16);
    v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    cache.set(c, v);
  }
  return v;
}
export function mix(a, b, t) {
  a = C(a); b = C(b);
  t = clamp(t, 0, 1);
  const r = (a & 255) + ((b & 255) - (a & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const l = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  return (0xff000000 | (l << 16) | (g << 8) | r) >>> 0;
}
export const css = (c) => { c = C(c); return `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`; };

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** Pick from a colour ramp with ordered dithering between neighbours. v in 0..1. */
export function rampAt(ramp, v, x, y) {
  const f = clamp(v, 0, 0.9999) * (ramp.length - 1), i = Math.floor(f);
  return C(f - i > bayer(x, y) ? ramp[Math.min(i + 1, ramp.length - 1)] : ramp[i]);
}

export class PixelBuffer {
  constructor(w, h) {
    this.w = w | 0; this.h = h | 0;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
    this.u32 = new Uint32Array(this.data.buffer);
  }
  px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.u32[y * this.w + x] = C(c); return this; }
  get(x, y) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.u32[y * this.w + x] : 0; }
  /** Set a pixel only where something is already drawn. */
  over(x, y, c) { if (this.get(x, y) >>> 24) this.px(x, y, c); return this; }
  tint(x, y, c, a) { const o = this.get(x, y); if (o >>> 24) this.px(x, y, mix(o, c, a)); return this; }

  fill(c) { this.u32.fill(C(c)); return this; }
  rect(x, y, w, h, c) {
    c = C(c);
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    if (x1 > x0) for (let j = y0; j < y1; j++) this.u32.fill(c, j * this.w + x0, j * this.w + x1);
    return this;
  }
  clear(x, y, w, h) { for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.u32[j * this.w + i] = 0; return this; }
  frame(x, y, w, h, c) { return this.rect(x, y, w, 1, c).rect(x, y + h - 1, w, 1, c).rect(x, y, 1, h, c).rect(x + w - 1, y, 1, h, c); }

  line(x0, y0, x1, y1, c, w = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); c = C(c);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, o = (w - 1) >> 1;
    let e = dx + dy;
    for (let n = 0; n < 20000; n++) {
      if (w === 1) this.px(x0, y0, c); else this.rect(x0 - o, y0 - o, w, w, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  }

  /** Filled polygon. `c` may be a colour or (x, y) => colour. pts: [[x, y], ...] */
  poly(pts, c) {
    const fn = typeof c === 'function' ? c : null, col = fn ? 0 : C(c);
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    y0 = Math.max(0, Math.ceil(y0 - 0.5)); y1 = Math.min(this.h - 1, Math.floor(y1 - 0.5));
    const xs = [];
    for (let y = y0; y <= y1; y++) {
      const yc = y + 0.5; xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5));
        if (fn) for (let x = xa; x <= xb; x++) { const q = fn(x, y); if (q !== undefined) this.u32[y * this.w + x] = C(q); }
        else if (xb >= xa) this.u32.fill(col, y * this.w + xa, y * this.w + xb + 1);
      }
    }
    return this;
  }

  ellipse(cx, cy, rx, ry, c) {
    const fn = typeof c === 'function' ? c : null, col = fn ? 0 : C(c);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
      if (u * u + v * v <= 1) { const q = fn ? fn(x, y, u, v) : col; if (q !== undefined) this.px(x, y, q); }
    }
    return this;
  }
  /** Shaded ball or egg: ramp runs dark -> light, lit from the upper left. */
  ball(cx, cy, rx, ry, ramp, lx = -0.45, ly = -0.6) {
    return this.ellipse(cx, cy, rx, ry, (x, y, u, v) => {
      const z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), l = u * lx + v * ly + z * 0.66;
      return rampAt(ramp, clamp(0.5 + l * 0.52, 0, 1), x, y);
    });
  }
  ring(cx, cy, r0, r1, c, a0 = -Math.PI, a1 = Math.PI) {
    c = C(c);
    for (let y = Math.floor(cy - r1); y <= cy + r1; y++) for (let x = Math.floor(cx - r1); x <= cx + r1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (d <= r1 && d >= r0 && a >= a0 && a <= a1) this.px(x, y, c);
    }
    return this;
  }

  /** Vertical dithered gradient. stops: [[t, colour], ...] */
  gradient(x, y, w, h, stops) {
    for (let j = 0; j < h; j++) {
      const t = h > 1 ? j / (h - 1) : 0;
      let k = 0; while (k + 2 < stops.length && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], u = clamp((t - t0) / (t1 - t0 || 1), 0, 1);
      const n = 10, f = u * n, i = Math.floor(f), a = mix(c0, c1, i / n), b = mix(c0, c1, (i + 1) / n);
      for (let q = 0; q < w; q++) this.px(x + q, y + j, f - i > bayer(q, j) ? b : a);
    }
    return this;
  }

  /** One-pixel outline around everything drawn so far. */
  outline(c, diag = false) {
    c = C(c);
    const src = this.u32.slice(), w = this.w, h = this.h, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x] >>> 24 !== 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (src[y * w + x] >>> 24) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || (diag && (on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1)))) this.u32[y * w + x] = c;
    }
    return this;
  }

  blit(src, dx, dy, { flip = false, wrap = false } = {}) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.u32[y * src.w + (flip ? src.w - 1 - x : x)];
      if (c >>> 24) { let X = Math.round(dx) + x; if (wrap) X = ((X % this.w) + this.w) % this.w; this.px(X, Math.round(dy) + y, c); }
    }
    return this;
  }
  map(fn) { for (let i = 0; i < this.u32.length; i++) if (this.u32[i] >>> 24) this.u32[i] = C(fn(this.u32[i], i % this.w, (i / this.w) | 0)); return this; }
}

/** Build a dark -> light ramp around a base colour, hue-shifted like hand-made pixel art. */
export function rampOf(base, { dark = '#120a2a', light = '#ffffff', n = 5, contrast = 0.62 } = {}) {
  const out = [], mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) out.push(i < mid ? mix(base, dark, ((mid - i) / mid) * contrast) : mix(base, light, ((i - mid) / mid) * contrast * 0.75));
  return out;
}
