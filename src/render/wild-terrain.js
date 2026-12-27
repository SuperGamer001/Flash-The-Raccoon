// The ground of the planet: turf, moss, bare stone and snow over soil, cliffs and bark.
// terrain.js asks here for the surface and wall styles the city does not have. DOM-free.

import { mix, bayer } from '../core/pixels.js';
import { hash2, noise2, clamp, mod } from '../core/math.js';

export const WILD_CAPS = new Set(['turf', 'moss', 'stone', 'snow']), WILD_BODIES = new Set(['soil', 'cliff', 'bark']);

/** Where bare stone has a little grass on it. */
const grassy = (k) => noise2(k / 46, 1, 91) > 0.52;

/** The surface. d: distance from the edge, k: whole pixels along it. undefined = the wall shows. */
export function wildCap(P, d, s) {
  const k = Math.floor(s), q = Math.floor(d);
  switch (P.capStyle) {
    case 'turf': {
      const t = 8 + noise2(k / 17, 0, 92) * 8 + hash2(k >> 1, 93) * 5;
      if (d < 1.6) return P.cap[2];
      if (d < t * 0.45) return hash2(k, q >> 1, 94) > 0.42 ? P.cap[1] : P.cap[2];
      if (d < t) return hash2(k, q >> 2, 95) > d / t - 0.25 ? P.cap[1] : P.cap[0];
      if (d < t + 1.6) return mix(P.cap[0], P.body[0], 0.65);
      return d < t + 6 && hash2(k >> 1, q >> 1, 96) > (d - t) / 6 ? P.body[0] : undefined;
    }
    case 'moss': {
      const n = noise2(k / 38, 2, 97), t = n > 0.38 ? 3 + (n - 0.38) * 18 + hash2(k >> 1, 98) * 4 : 0;
      if (d < t) return d < 1.6 ? P.cap[2] : hash2(k, q, 99) > 0.4 ? P.cap[1] : P.cap[0];
      if (d < t + 1.4 && t) return P.line;
      return d < 1.6 ? P.trim[1] : d < 4 ? P.body[3] : undefined;
    }
    case 'stone': {
      if (grassy(k)) { const t = 3 + noise2(k / 9, 3, 101) * 5 + hash2(k >> 1, 102) * 3; if (d < t) return d < 1.6 ? P.cap[2] : hash2(k, q, 103) > 0.45 ? P.cap[1] : P.cap[0]; if (d < t + 1.4) return P.line; }
      if (d < 1.6) return P.rock[2];
      if (d < 6) return mod(k + (hash2(k >> 5, 104) * 20 | 0), 32) < 1.2 ? P.line : d < 3 ? mix(P.rock[2], P.rock[1], 0.4) : hash2(k >> 2, q >> 1, 105) > 0.5 ? P.rock[1] : P.body[3];
      return undefined;
    }
    default: { // snow
      const t = 9 + noise2(k / 24, 4, 106) * 10 + noise2(k / 6, 5, 107) * 4;
      if (d < t * 0.62) return hash2(k, q, 108) > 0.985 ? P.cap[1] : P.cap[2];
      if (d < t) return d / t > bayer(k, q) * 0.5 + 0.55 ? P.cap[0] : P.cap[1];
      return d < t + 1.4 ? P.line : undefined;
    }
  }
}

/** What the ground is made of. v: depth below the surface, wide: the piece lies rather than stands (a branch, not a trunk). */
export function wildBody(P, wx, wy, v, edge, wide) {
  const B = P.body, lit = (f) => { f = clamp(f, 0, 0.99) * 3; const i = Math.floor(f); return f - i > bayer(wx, wy) ? B[Math.min(3, i + 1)] : B[i]; };
  if (P.bodyStyle === 'bark') {
    const a = wide ? wx : wy, b = wide ? wy : wx, n = noise2(a / 52, b / 5, 111) * 0.62 + noise2(a / 15, b / 2.6, 112) * 0.38, cx = Math.floor(a / 130), cy = Math.floor(b / 46), h = hash2(cx, cy, 113);
    if (h > 0.7) { const u = (a - cx * 130 - 40 - h * 40) / 13, w = (b - cy * 46 - 22) / 7, r = Math.hypot(u, w); if (r < 1) return r < 0.35 ? P.line : r < 0.62 ? B[1] : r < 0.82 ? P.line : B[3]; }
    if (Math.abs(n - 0.5) < 0.028) return P.line;
    return lit((wide ? 0.72 - v / 110 : 0.58 - v / 1400) + (n - 0.5) * 0.7 + (edge < 5 ? -0.14 : 0));
  }
  if (P.bodyStyle === 'cliff') {
    // blocks with cracks between them, squashed so that they lie in rough layers
    const gx = wx / 44 + noise2(wx / 60, wy / 60, 114) * 0.7, gy = wy / 27 + noise2(wx / 70, wy / 50, 115) * 0.7, ix = Math.floor(gx), iy = Math.floor(gy); let d1 = 9, d2 = 9, id = 0, ox = 0, oy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = ix + i, Y = iy + j, u = X + 0.15 + hash2(X, Y, 116) * 0.7 - gx, w = Y + 0.15 + hash2(X, Y, 117) * 0.7 - gy, q = u * u + w * w; if (q < d1) { d2 = d1; d1 = q; id = hash2(X, Y, 118); ox = u; oy = w; } else if (q < d2) d2 = q; }
    const gap = Math.sqrt(d2) - Math.sqrt(d1), deep = clamp(0.62 - v / 640, 0.14, 0.62);
    if (gap < 0.05) return v < 260 || id > 0.4 ? P.line : B[0];
    return lit(deep + (id - 0.5) * 0.26 + (ox + oy) * 0.2 + (gap < 0.13 && oy > 0 ? 0.16 : 0) + (noise2(wx / 5, wy / 4, 119) - 0.5) * 0.16);
  }
  // soil: layers, stones, roots under the grass, and now and then something very old
  const cx = Math.floor(wx / 52), cy = Math.floor(wy / 38), h = hash2(cx, cy, 121), layer = noise2(wx / 90, wy / 10, 122), deep = clamp(0.6 - v / 560, 0.1, 0.6);
  if (h > 0.56) {
    const r = 3.5 + (h - 0.56) * 17, u = (wx - cx * 52 - 14 - hash2(cx, cy, 123) * 24) / r, w = (wy - cy * 38 - 12 - hash2(cx, cy, 124) * 14) / (r * 0.72), q = Math.hypot(u, w);
    if (h > 0.985 && q < 1.1) return Math.sin(Math.atan2(w, u) + q * 14) > 0.2 ? P.trim[1] : P.trim[0]; // a shell from an old sea
    if (q < 1) return q > 0.84 ? P.line : u + w < -0.55 ? P.rock[2] : u + w < 0.35 ? P.rock[1] : P.rock[0];
  }
  if (v < 74) { const root = Math.abs(mod(wx + Math.sin(v * 0.11 + Math.floor(wx / 88)) * 9 + hash2(Math.floor(wx / 88), 125) * 40, 88) - 44); if (root < 1.6 - v / 60 && hash2(Math.floor(wx / 88), 126) > 0.35) return P.trim[0]; }
  if (Math.abs(layer - 0.5) < 0.02) return lit(deep - 0.2);
  return lit(deep + (layer - 0.5) * 0.3 + (noise2(wx / 4, wy / 3, 127) - 0.5) * 0.18 + (edge < 4 ? 0.1 : 0));
}

/** Blades, flowers and tufts that stand on the surface. k: position along it. */
export function wildGrowth(buf, x, y, k, P) {
  const blade = (h, lean) => { for (let q = 1; q <= h; q++) buf.px(x + (q > h * 0.6 ? lean : 0), y - q, q > h * 0.7 ? P.cap[2] : q > h * 0.35 ? P.cap[1] : P.cap[0]); };
  if (P.capStyle === 'turf') {
    blade(Math.floor(hash2(k, 131) ** 2 * (4 + 9 * noise2(k / 30, 6, 132))), hash2(k, 133) > 0.5 ? 1 : -1);
    if (hash2(k, 134) > 0.984) { const h = 5 + Math.floor(hash2(k, 135) * 6), c = [P.accent, 0xffffffff, P.glow][Math.floor(hash2(k, 136) * 3)]; for (let q = 1; q < h; q++) buf.px(x, y - q, P.cap[0]); buf.px(x - 1, y - h, c).px(x + 1, y - h, c).px(x, y - h - 1, c).px(x, y - h + 1, c).px(x, y - h, P.trim[1]); }
  } else if (P.capStyle === 'moss') { if (noise2(k / 38, 2, 97) > 0.45) blade(Math.floor(hash2(k, 137) ** 3 * 7), 0); } else if (P.capStyle === 'stone') { if (grassy(k)) blade(Math.floor(hash2(k, 138) ** 2 * 8), hash2(k, 139) > 0.5 ? 1 : -1); } else if (hash2(k, 140) > 0.988) for (let q = 0; q < 3; q++) buf.line(x, y + 1, x + (q - 1) * 3, y - 4 - hash2(k, q, 141) * 5, P.trim[q === 1 ? 1 : 0]);
}

/** Jump-through walkways: a branch, a fallen log or a thin shelf of rock. */
export function wildBridge(buf, p, P, X0, Y0, size) {
  const branch = P.bodyStyle === 'bark', shelf = P.bodyStyle === 'cliff', T = p.segs.reduce((a, s) => a + s.len, 0);
  for (const s of p.segs) for (let i = 0; i < s.len; i += 0.5) {
    const x = s.x1 + s.tx * i - X0, k = Math.floor(s.along + i), y = s.y1 + s.ty * i - Y0; if (x < -12 || x > size + 12) continue;
    const end = Math.min(k, T - k), h = shelf ? 7 + noise2(k / 11, 7, 142) * 9 * Math.min(1, end / 30) : 9 + noise2(k / 40, 8, 143) * 3 - Math.max(0, 5 - end) * 0.8;
    for (let q = 0; q < h; q++) {
      const v = q / h, n = shelf ? hash2(k >> 3, q >> 2, 144) : noise2(k / 24, q / 1.8, 145);
      buf.px(x, y + q, q >= h - 1.2 ? P.line : shelf ? (v < 0.2 ? P.rock[2] : n > 0.55 ? P.rock[1] : P.rock[0]) : Math.abs(n - 0.5) < 0.05 ? P.line : v < 0.22 ? P.trim[1] : v < 0.62 ? mix(P.trim[1], P.trim[0], 0.45 + v * 0.5) : P.trim[0]);
    }
    if (noise2(k / 26, 9, 146) > 0.4) { const m = 2 + hash2(k >> 1, 147) * 3; for (let q = 0; q < m; q++) buf.px(x, y + q, q < 1 ? P.cap[2] : P.cap[1]); if (Number.isInteger(i)) for (let q = 1; q < hash2(k, 148) ** 3 * 7; q++) buf.px(x, y - q, P.cap[1]); }
    if (branch && Number.isInteger(i) && hash2(k, 149) > 0.955) { const l = 7 + hash2(k, 150) * 16; for (let q = 0; q < l; q++) { const o = Math.sin(q * 0.4 + k) * 1.5; buf.px(x + o, y + h + q, P.foliage[0]); if (q % 4 === 1) buf.rect(x + o - 2, y + h + q, 5, 2, P.foliage[1 + (q >> 2) % 2]); } }
  }
  if (!shelf) for (const [s, e] of [[p.segs[0], 0], [p.segs[p.segs.length - 1], 1]]) buf.ellipse((e ? s.x2 : s.x1) - X0, (e ? s.y2 : s.y1) - Y0 + 5, 3.5, 5, P.trim[1]).ellipse((e ? s.x2 : s.x1) - X0, (e ? s.y2 : s.y1) - Y0 + 5, 1.6, 2.6, P.trim[0]);
}

/** Marks the walls that touch a neighbour, so that no line shows where two pieces of ground meet. */
export function markSeams(pieces) {
  const inside = (pts, x, y) => { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) on = !on; } return on; }, solid = pieces.filter((p) => p.kind === 'solid' && !p.t.ghost);
  for (const p of solid) p.segs = p.segs.flatMap((s) => {
    if (s.cap || s.len < 1) return [s]; const reach = (u) => { const x = s.x1 + s.tx * s.len * u + s.nx * 3, y = s.y1 + s.ty * s.len * u + s.ny * 3; return solid.some((q) => q !== p && x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && inside(q.pts, x, y)); };
    if (reach(0.5) || (s.len > 60 && reach(0.12) && reach(0.88))) { s.seam = true; return [s]; }
    if (s.len < 60) return [s];
    // a neighbour that covers a part of it: only that part is a seam
    const n = Math.ceil(s.len / 12), on = Array.from({ length: n }, (_, i) => reach((i + 0.5) / n)); if (!on.includes(true)) return [s];
    const out = []; for (let i = 0, j; i < n; i = j) { for (j = i; j < n && on[j] === on[i]; j++); const a = (s.len * i) / n, b = (s.len * j) / n; out.push({ ...s, x1: s.x1 + s.tx * a, y1: s.y1 + s.ty * a, x2: s.x1 + s.tx * b, y2: s.y1 + s.ty * b, len: b - a, along: s.along + a, seam: on[i] }); }
    return out;
  });
}
