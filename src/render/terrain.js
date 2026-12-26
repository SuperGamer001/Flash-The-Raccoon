// Turns collision outlines into pixel-art ground. Surfaces are shaded by distance
// to the walkable edge and position along it, so plating and grass follow curves.
// DOM-free: returns PixelBuffers.

import { PixelBuffer, C, mix, bayer } from '../core/pixels.js';
import { hash2, noise2, clamp, mod } from '../core/math.js';
import { buildSegments, flatten } from '../physics/geometry.js';
import { pieceOutline, corruptionAt, zoneIndexAt } from '../game/level.js';
import { WILD_CAPS, WILD_BODIES, wildCap, wildBody, wildGrowth, wildBridge, markSeams } from './wild-terrain.js';

export const CHUNK = 256;
const BAND = 30;

/** Pre-digest a level into paintable pieces. */
export function preparePieces(level) {
  const out = [];
  for (const t of level.terrain) {
    const pts = pieceOutline(t);
    const segs = buildSegments(pts, !t.open, {});
    // the "cap" is every walkable edge plus whatever curves smoothly out of it
    segs.forEach((s) => { s.cap = s.ny < -0.35 || (!!t.under && s.ny > 0.35); }); // `under` plates the underside too: a place to run upside down
    const n = segs.length, link = (a, b) => { let d = Math.abs(a.angle - b.angle); if (d > Math.PI) d = Math.PI * 2 - d; return d < 0.4; };
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n * 2; k++) { const i = pass ? n * 2 - 1 - k : k, a = segs[i % n], b = segs[(i + (pass ? n - 1 : 1)) % n]; if (a.cap && !b.cap && !t.open && b.ny < 0.35 && link(a, b)) b.cap = true; }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    out.push({ t, zone: zoneIndexAt(level, mx), kind: t.open ? 'bridge' : 'solid', pts, segs, x0: Math.min(...xs) - 8, x1: Math.max(...xs) + 8, y0: Math.min(...ys) - 12, y1: Math.max(...ys) + 26 });
  }
  for (const r of level.rails) {
    const pts = flatten(r.points, false), segs = buildSegments(pts, false, {}), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    out.push({ t: r, zone: zoneIndexAt(level, (Math.min(...xs) + Math.max(...xs)) / 2), kind: 'rail', pts, segs, x0: Math.min(...xs) - 8, x1: Math.max(...xs) + 8, y0: Math.min(...ys) - 8, y1: Math.max(...ys) + 40 });
  }
  markSeams(out);
  return out;
}

/** Paint one chunk. Returns null when nothing is there. */
export function paintChunk(level, pieces, themes, cx, cy) {
  const X0 = cx * CHUNK, Y0 = cy * CHUNK, X1 = X0 + CHUNK, Y1 = Y0 + CHUNK;
  const hit = pieces.filter((p) => p.x0 < X1 && p.x1 > X0 && p.y0 < Y1 && p.y1 > Y0);
  if (!hit.length) return null;
  const buf = new PixelBuffer(CHUNK, CHUNK);
  const corr = [corruptionAt(level, X0), corruptionAt(level, X1)];
  const themeOf = (p) => themes[p.t.theme] ?? themes[level.zones[p.zone]?.theme] ?? Object.values(themes)[0];
  for (const p of hit) if (p.kind === 'rail') paintRail(buf, p, themeOf(p), X0, Y0);
  for (const p of hit) {
    if (p.kind === 'rail') continue;
    const th = themeOf(p);
    if (p.kind === 'bridge') paintBridge(buf, p, th, X0, Y0); else paintSolid(buf, p, th, X0, Y0, corr);
  }
  return buf;
}

const depthBuf = new Float32Array(CHUNK * CHUNK), alongBuf = new Float32Array(CHUNK * CHUNK), edgeBuf = new Float32Array(CHUNK * CHUNK);

function paintSolid(buf, p, th, X0, Y0, corr) {
  const N = CHUNK;
  depthBuf.fill(1e9); edgeBuf.fill(1e9);
  const caps = [], wild = WILD_BODIES.has(th.bodyStyle);
  for (const s of p.segs) {
    if (wild && s.seam) continue;
    const lx = Math.min(s.x1, s.x2), hx = Math.max(s.x1, s.x2), ly = Math.min(s.y1, s.y2), hy = Math.max(s.y1, s.y2);
    if (s.cap && s.ny < -0.05 && hx >= X0 && lx <= X0 + N && ly <= Y0 + N) caps.push(s);
    const R = s.cap ? BAND : 6;
    if (hx < X0 - R || lx > X0 + N + R || hy < Y0 - R || ly > Y0 + N + R) continue;
    const ax = Math.max(0, Math.floor(lx - R - X0)), bx = Math.min(N - 1, Math.ceil(hx + R - X0)), ay = Math.max(0, Math.floor(ly - R - Y0)), by = Math.min(N - 1, Math.ceil(hy + R - Y0));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const wx = x + X0 + 0.5 - s.x1, wy = y + Y0 + 0.5 - s.y1;
      const u = wx * s.tx + wy * s.ty, cu = u < 0 ? 0 : u > s.len ? s.len : u, d = Math.hypot(wx - s.tx * cu, wy - s.ty * cu), i = y * N + x;
      if (s.cap) { if (d < depthBuf[i]) { depthBuf[i] = d; alongBuf[i] = s.along + cu; } } else if (d < edgeBuf[i]) edgeBuf[i] = d;
    }
  }
  // vertical depth below the surface, for shading far from the edge
  const col = new Float32Array(N);
  const tops = Array.from({ length: N }, () => []);
  for (const s of caps) {
    const a = s.x1 <= s.x2 ? s : { x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1 };
    for (let x = Math.max(0, Math.floor(a.x1 - X0)); x < Math.min(N, Math.ceil(a.x2 - X0) + 1); x++) tops[x].push(a.y1 + clamp((x + X0 - a.x1) / (a.x2 - a.x1 || 1), 0, 1) * (a.y2 - a.y1));
  }
  const pal = palette(th);
  const poly = p.pts.map((q) => [q.x - X0, q.y - Y0]);
  const station = p.t.style === 'station', wide = p.x1 - p.x0 > p.y1 - p.y0;
  buf.poly(poly, (x, y) => {
    const i = y * N + x, wx = x + X0, wy = y + Y0;
    let v = 1e9;
    for (const ty of tops[x]) { const d = wy - ty; if (d > -3 && d < v) v = d; }
    col[x] = v;
    const d = depthBuf[i], along = alongBuf[i], deep = Math.min(v, 400);
    const c = corr[0] + (corr[1] - corr[0]) * (x / N);
    let q;
    if (d < 1e8) q = capPixel(pal, d, along, wx, wy, c);
    if (q === undefined) q = wild ? wildBody(pal, wx, wy, Math.min(v, 900), edgeBuf[i], wide) : bodyPixel(pal, wx, wy, deep, edgeBuf[i], station);
    if (c > 0.02 && d > 3) { const z = corruptPixel(pal, wx, wy, c, d); if (z !== undefined) q = z; }
    if (edgeBuf[i] < 1.4 && d > 3) q = pal.line;
    return q;
  });
  growth(buf, p, pal, X0, Y0, corr);
}

const palCache = new Map();
function palette(th) {
  const k = JSON.stringify([th.body, th.cap, th.trim, th.glow, th.accent, th.rock, th.capStyle, th.bodyStyle, th.foliage]);
  let p = palCache.get(k);
  if (!p) {
    const c = (a) => a.map(C);
    p = { body: c(th.body), cap: c(th.cap), trim: c(th.trim), rock: c(th.rock), foliage: c(th.foliage), glow: C(th.glow), accent: C(th.accent), glowDim: mix(th.glow, th.body[0], 0.55), line: mix(th.body[0], '#05040c', 0.6), dark: mix(th.body[0], '#05040c', 0.35), capStyle: th.capStyle, bodyStyle: th.bodyStyle };
    if (palCache.size > 40) palCache.clear();
    palCache.set(k, p);
  }
  return p;
}
export { palette };

function capPixel(P, d, s, wx, wy, c) {
  const k = Math.floor(s);
  if (WILD_CAPS.has(P.capStyle)) return wildCap(P, d, s);
  switch (P.capStyle) {
    case 'grass': {
      const t = 6 + hash2(k >> 2, 1) * 6 + Math.sin(s * 0.09) * 2;
      if (d < 1.5) return P.cap[2];
      if (d < t * 0.55) return hash2(k, Math.floor(d), 3) > 0.35 ? P.cap[1] : P.cap[2];
      if (d < t) return hash2(k, Math.floor(d), 4) > 0.5 ? P.cap[0] : P.cap[1];
      if (d < t + 1.5) return P.line;
      if (d < 17) return d < t + 3 ? P.trim[1] : mod(k, 96) < 2 ? P.line : P.trim[0];
      if (d < 20) return mod(k, 96) < 60 && mod(k, 96) > 8 ? P.glow : P.dark;
      if (d < 21.5) return P.dark;
      return undefined;
    }
    case 'wood': {
      const m = mod(k, 30), n = hash2(Math.floor(k / 30), 6);
      if (d < 1.5) return P.cap[2];
      if (d < 10) return m < 1.2 ? P.line : m < 3 && d < 6 && d > 3 ? P.dark : hash2(Math.floor(d) + Math.floor(k / 30) * 9, (k + n * 40) >> 3, 7) > 0.68 ? P.cap[0] : n > 0.7 ? P.cap[2] : P.cap[1];
      if (d < 11.5) return P.line;
      if (d < 15) return mod(k, 90) < 66 ? P.trim[d < 12.6 ? 1 : 0] : P.dark;
      if (d < 16) return P.line;
      if (d < 21) return mod(k, 90) > 70 && mod(k, 90) < 84 ? P.glow : undefined;
      return undefined;
    }
    case 'plate': {
      const m = mod(k, 160);
      if (d < 1.5) return P.cap[2];
      if (d < 9) {
        if (m < 40) return mod(s + d, 14) < 7 ? P.trim[1] : P.line;
        if (mod(m, 40) < 1.2) return P.line;
        return d < 3 ? P.cap[1] : mod(m, 40) > 36 && d > 4 && d < 6 ? P.cap[2] : P.cap[0];
      }
      if (d < 10.5) return P.line;
      if (d < 13) return m > 50 && mod(m, 22) < 15 ? P.glow : P.dark;
      if (d < 15) return P.trim[0];
      if (d < 16) return P.line;
      return undefined;
    }
    case 'rust': {
      const n = hash2(k >> 3, 5), t = 7 + n * 7;
      if (d < 1.6) return hash2(k >> 1, 9) > 0.12 ? P.cap[2] : P.cap[1];
      if (d < t) {
        if (Math.abs(mod(s + Math.sin(d * 0.9) * 4 + n * 9, 74) - 30) < 1.2) return d < t * 0.7 ? P.glow : P.trim[0];
        return hash2(k >> 1, Math.floor(d) >> 1, 7) > 0.78 ? P.trim[0] : d < 4 ? P.cap[1] : P.cap[0];
      }
      if (d < t + 2) return P.line;
      if (d < 20) return hash2(k >> 2, Math.floor(d) >> 1, 8) > 0.72 ? P.trim[0] : P.body[1];
      return undefined;
    }
    default: { // crystal
      const n = hash2(k >> 3, 6), t = 5 + Math.floor(n * 4) * 4;
      if (d < 1.8) return n > 0.8 ? P.trim[1] : P.cap[2];
      if (d < 4) return P.cap[1];
      if (d < t) return mod(k >> 2, 5) === 0 ? P.trim[0] : P.cap[0];
      if (d < t + 1.6) return P.line;
      if (d < 22) return hash2(k >> 3, Math.floor(d) >> 2, 2) > 0.86 ? P.glow : undefined;
      return undefined;
    }
  }
}

function bodyPixel(P, wx, wy, v, edge, station) {
  const B = P.body;
  // city plating on top fades into raw rock below
  const rockLine = station ? 1e9 : 118 + noise2(wx / 40, 3, 2) * 54;
  if (v > rockLine) {
    if (v < rockLine + 2) return P.line;
    const n = noise2(wx / 34 + wy / 90, wy / 22, 11) * 0.65 + noise2(wx / 9, wy / 7, 12) * 0.35;
    const l = clamp(n * 1.25 - (v - rockLine) / 420 + (edge < 4 ? 0.2 : 0), 0, 0.99) * 3, i = Math.floor(l);
    return l - i > bayer(wx, wy) * 0.8 + 0.1 ? P.rock[Math.min(2, i + 1)] : P.rock[i];
  }
  const shade = clamp(0.66 - v / 300, 0.08, 0.66);
  const lit = (o) => { const f = clamp(shade + o, 0, 0.99) * 3, i = Math.floor(f); return f - i > bayer(wx, wy) ? B[Math.min(3, i + 1)] : B[i]; };
  switch (P.bodyStyle) {
    case 'panel': {
      const row = Math.floor(wy / 40), x = wx + (row & 1) * 32, cx = Math.floor(x / 64), px = mod(x, 64), py = mod(wy, 40), h = hash2(cx, row, 21);
      if (px < 1 || py < 1) return P.dark;
      if (px < 2 || py < 2) return lit(0.2);
      if ((px === 4 || px === 60) && (py === 4 || py === 36)) return P.dark;
      if (h > 0.8 && px > 14 && px < 50 && py > 10 && py < 30) { if (px < 16 || px > 47 || py < 12 || py > 27) return P.dark; return mod(px, 11) < 8 ? (h > 0.92 ? P.accent : P.glow) : P.dark; }
      if (h > 0.62 && h < 0.7 && px > 10 && px < 54 && py > 10 && py < 30) return mod(py, 4) < 2 ? P.dark : lit(0.08);
      return lit((h - 0.5) * 0.16);
    }
    case 'girder': {
      const x = mod(wx, 80), y = mod(wy, 60), d1 = Math.abs(x * 0.75 - y), d2 = Math.abs((80 - x) * 0.75 - y);
      if (x < 6 || y < 6) return x < 1 || y < 1 || x === 5 || y === 5 ? P.dark : (x === 3 && mod(y, 12) === 9) ? P.dark : lit(0.22);
      if (d1 < 4 || d2 < 4) return d1 < 1 || d2 < 1 ? lit(0.24) : lit(0.1);
      const h = hash2(Math.floor(wx / 80), Math.floor(wy / 60), 31);
      if (h > 0.76 && x > 28 && x < 52 && y > 22 && y < 40) return mod(y, 6) < 3 ? P.glow : P.dark;
      return mix(lit(-0.3), P.line, 0.45);
    }
    case 'hull': { // riveted ship plating with portholes
      const row = Math.floor(wy / 22), py = mod(wy, 22), w = 130, x = wx + hash2(row, 14) * w, px = mod(x, w), gx = Math.floor(wx / 150), gy = Math.floor(wy / 88), dx = mod(wx, 150) - 75, dy = mod(wy, 88) - 44, h = hash2(gx, gy, 61);
      if (h > 0.45) { const r = Math.hypot(dx, dy); if (r < 13) return r > 11.5 ? P.line : r > 8.5 ? (dy < 0 ? P.trim[1] : P.trim[0]) : r > 7.5 ? P.line : dx + dy < -3 && r < 6 ? mix(P.glow, C('#ffffff'), 0.4) : h > 0.7 ? P.glow : P.glowDim; }
      if (py < 1) return P.dark;
      if (py < 2) return lit(0.24);
      if (px < 1) return P.dark;
      if (py === 5 && mod(x, 13) < 2) return P.dark;
      return lit((hash2(row, Math.floor(x / w), 15) - 0.5) * 0.14);
    }
    case 'plate': {
      const row = Math.floor(wy / 52), w = 74, x = wx + hash2(row, 4) * w, cx = Math.floor(x / w), px = mod(x, w), py = mod(wy, 52), h = hash2(cx, row, 41);
      const crack = Math.abs(noise2(wx / 26, wy / 26, 42) - 0.5);
      if (crack < 0.012) return v < 90 ? P.glow : P.trim[0];
      if (crack < 0.024) return P.line;
      if (px < 2 || py < 2) return P.dark;
      if (px < 3 || py < 3) return lit(0.18);
      if (h > 0.78 && py > 20 && py < 26) return mod(px, 8) < 3 ? P.accent : P.dark;
      return hash2(wx >> 1, wy >> 1, 5) > 0.93 ? P.trim[0] : lit((h - 0.5) * 0.24);
    }
    default: { // glitch
      const row = Math.floor(wy / 12), sh = Math.floor((hash2(row, 7) - 0.5) * 30), x = wx + sh, h = hash2(Math.floor(x / 24), row, 51);
      if (mod(wy, 12) < 1) return P.line;
      if (h > 0.93) return mod(x, 24) < 14 ? P.glowDim : P.dark;
      if (h > 0.88) return mod(x, 6) < 3 ? P.trim[0] : P.dark;
      return lit((h - 0.6) * 0.4);
    }
  }
}

/** Noise level above which ground rots, for 65 steps of corruption: a third as much ground as corruption, then faster. */
const ROT = (() => {
  const s = []; for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) s.push(noise2((x * 5) / 22, (y * 5) / 16, 71) * 0.62 + noise2((x * 5) / 6, (y * 5) / 5, 72) * 0.38);
  s.sort((a, b) => b - a); return Array.from({ length: 65 }, (_, i) => { const c = i / 64; return i ? s[Math.min(s.length - 1, Math.floor(s.length * (0.3 * c + 0.22 * c * c)))] : 9; });
})();

/** Digital rot. Spreads through the ground as corruption rises. */
function corruptPixel(P, wx, wy, c, d) {
  const qx = wx >> 2, qy = wy >> 2;
  const n = noise2(qx / 22, qy / 16, 71) * 0.62 + noise2(qx / 6, qy / 5, 72) * 0.38;
  const e = n - ROT[Math.min(64, Math.round(c * 64))];
  if (e < 0) return undefined;
  if (e < 0.022) return hash2(qx, qy, 73) > 0.4 ? MAGENTA : CYAN;
  if (d < 12 && hash2(qx, 1) > 0.5) return undefined;
  const h = hash2(qx, qy, 74);
  return h > 0.95 ? MAGENTA_D : h > 0.7 ? VOID2 : VOID;
}
const MAGENTA = C('#ff3df0'), CYAN = C('#41f0ff'), MAGENTA_D = C('#7a1c86'), VOID = C('#0b0616'), VOID2 = C('#180c2c');

/** Grass blades, rivets and shards that stick out of the surface. */
function growth(buf, p, P, X0, Y0, corr) {
  for (const s of p.segs) {
    if (!s.cap || s.ny > -0.6) continue;
    if (Math.max(s.x1, s.x2) < X0 - 10 || Math.min(s.x1, s.x2) > X0 + CHUNK + 10 || Math.min(s.y1, s.y2) > Y0 + CHUNK + 14 || Math.max(s.y1, s.y2) < Y0 - 14) continue;
    for (let i = 0; i < s.len; i++) {
      const k = Math.floor(s.along + i), x = s.x1 + s.tx * i - X0, y = s.y1 + s.ty * i - Y0;
      if (WILD_CAPS.has(P.capStyle)) wildGrowth(buf, x, y, k, P);
      else if (P.capStyle === 'grass') { const h = Math.floor(hash2(k, 81) ** 2 * 6); for (let q = 1; q <= h; q++) buf.px(x + (q > 3 ? 1 : 0), y - q, q === h ? P.cap[2] : P.cap[1]); }
      else if (P.capStyle === 'crystal' && hash2(k >> 3, 82) > 0.8) { const w = Math.abs(mod(k, 8) - 4), h = Math.floor((4 - w) * (1 + hash2(k >> 3, 83) * 2.4)); for (let q = 1; q <= h; q++) buf.px(x, y - q, mod(k, 8) < 4 ? P.cap[2] : P.cap[1]); }
      else if (P.capStyle === 'plate' && mod(k, 80) < 3) buf.px(x, y - 1, P.cap[1]);
    }
  }
}

function paintBridge(buf, p, th, X0, Y0) {
  const P = palette(th);
  if (WILD_BODIES.has(th.bodyStyle)) return wildBridge(buf, p, P, X0, Y0, CHUNK);
  for (const s of p.segs) for (let i = 0; i < s.len; i += 0.5) {
    const x = s.x1 + s.tx * i - X0, k = Math.floor(s.along + i);
    if (x < -2 || x > CHUNK + 2) continue;
    const y = s.y1 + s.ty * i - Y0, m = mod(k, 48);
    buf.px(x, y, P.trim[1]).px(x, y + 1, P.trim[1]).px(x, y + 2, P.trim[0]).px(x, y + 3, P.body[2]).px(x, y + 4, m < 2 ? P.line : P.body[2]).px(x, y + 5, P.body[1]).px(x, y + 6, P.line);
    if (m > 12 && m < 36) buf.px(x, y + 7, P.glow).px(x, y + 8, P.glowDim);
    if (m > 20 && m < 28) for (let q = 9; q < 14; q++) if (hash2(k, q) > 0.4) buf.px(x, y + q, P.glowDim);
  }
}

function paintRail(buf, p, th, X0, Y0) {
  const P = palette(th), total = p.segs.reduce((a, s) => a + s.len, 0);
  for (const s of p.segs) for (let i = 0; i < s.len; i += 0.5) {
    const k = s.along + i, x = s.x1 + s.tx * i - X0, y = s.y1 + s.ty * i - Y0;
    if (x < -14 || x > CHUNK + 14 || y < -40 || y > CHUNK + 14) continue;
    if (mod(k, 130) < 0.5) { // hover emitters carry the rail
      for (let q = 5; q < 15; q++) buf.rect(x - 2, y + q, 5, 1, P.body[1]);
      buf.rect(x - 7, y + 14, 15, 5, P.line).rect(x - 6, y + 15, 13, 3, P.body[2]).rect(x - 4, y + 19, 9, 2, P.glow);
      for (let q = 21; q < 32; q++) for (let w = -3; w <= 3; w++) if (hash2(q * 7 + w, k) > (q - 18) / 13) buf.px(x + w, y + q, P.glowDim);
    }
  }
  for (const [o, c, w] of [[2, P.line, 7], [1, P.trim[0], 5], [0, P.trim[1], 3], [-1, C('#ffffff'), 1]]) for (const s of p.segs) for (let i = 0; i < s.len; i += 0.5) {
    const x = s.x1 + s.tx * i - X0, y = s.y1 + s.ty * i - Y0, h = (w - 1) / 2;
    if (x > -8 && x < CHUNK + 8 && y > -8 && y < CHUNK + 12) buf.rect(x - h, y + o - h + 1, w, w, w === 1 && mod(s.along + i, 40) > 26 ? P.glow : c);
  }
  for (const [s, e] of [[p.segs[0], 0], [p.segs[p.segs.length - 1], 1]]) if (total) buf.ball((e ? s.x2 : s.x1) - X0, (e ? s.y2 : s.y1) - Y0 + 2, 6, 6, [P.line, P.trim[0], P.trim[1]]);
}

/** A loop is its own sprite: `front` holds the flank that passes in front of Flash. */
export function paintLoop(level, loop, themes) {
  const th = themes[loop.theme] ?? themes[level.zones[zoneIndexAt(level, loop.x)].theme], P = palette(th);
  const T = 34, R = loop.r + T + 2, size = R * 2, back = new PixelBuffer(size, size), front = new PixelBuffer(size, size);
  const c = corruptionAt(level, loop.x);
  for (let y = 0; y < Math.min(size, R + loop.r + 3); y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - R, dy = y + 0.5 - R, d = Math.hypot(dx, dy) - loop.r;
    if (d < 0 || d > T) continue;
    const s = (Math.atan2(dy, dx) + Math.PI) * loop.r, wx = Math.round(loop.x + dx), wy = Math.round(loop.y - loop.r + dy);
    let q = capPixel(P, d, s, wx, wy, c);
    if (q === undefined || d > 22) { const m = mod(s, 44); q = d > T - 1.5 ? P.line : d > T - 3.5 ? P.trim[0] : m < 2 ? P.line : m > 16 && m < 30 && d > 23 && d < 29 ? P.glow : P.body[d < 26 ? 2 : 1]; }
    if (d > 3 && c > 0.02) q = corruptPixel(P, wx, wy, c * 0.8, d) ?? q;
    back.px(x, y, q);
    if (dx < -loop.r * 0.35) front.px(x, y, q);
  }
  return { back, front, R };
}
