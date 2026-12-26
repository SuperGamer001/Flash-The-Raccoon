// The colors a sky throws on whatever stands in front of it (Options: Sky lighting).

import { clamp, lerp } from '../core/math.js';

const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lights = new WeakMap();
/** How a theme's sky lights what stands in front of it. */
export function lightOf(th) {
  const key = th.sky.join() + th.sun + th.sunColor + th.sunX + th.sunY; let L = lights.get(th); if (L?.key === key) return L;
  const sky = th.sky.map(rgbOf), bright = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, day = clamp((bright(sky[1]) + bright(sky[2]) + bright(sky[3])) / 3, 0, 1);
  // a filter with the hue of a patch of sky: strong at dusk and at night, light in the middle of the day
  const filter = (c) => { const top = Math.max(...c, 1), k = 0.52 - day * 0.14, dim = 0.88 + 0.12 * day; return c.map((v) => Math.round(255 * dim * (1 - k + (k * v) / top))); }, between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const own = { sun: [0.75, 0.55], flare: [0.8, 0.5], moon: [0.45, 0.5], planet: [0.35, 0.38], eye: [0.6, 0.45], none: [0, 0.16] }[th.sun] ?? [0.5, 0.4];
  L = { key, top: filter(between(sky[0], sky[1], 0.6)), mid: filter(sky[2]), low: filter(between(sky[2], sky[1], 0.5)), sun: rgbOf(th.sunColor), warm: own[0], rim: own[1], x: th.sunX * 1.5, y: th.sunY * 1.5 }; lights.set(th, L); return L;
}
/** On the way from one sky to the next. */
export function mixLight(a, b, t) { if (t <= 0 || a === b) return a; const m = (p, q) => (Array.isArray(p) ? p.map((v, i) => Math.round(lerp(v, q[i], t))) : lerp(p, q, t)); return Object.fromEntries(Object.keys(a).filter((k) => k !== 'key').map((k) => [k, m(a[k], b[k])])); }
