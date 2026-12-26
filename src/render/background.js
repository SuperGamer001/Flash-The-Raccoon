// Parallax backgrounds, generated per theme. DOM-free.
// Each layer is a horizontally tiling strip with its own scroll factor.

import { PixelBuffer, C, mix, bayer, rampAt } from '../core/pixels.js';
import { VIEW_W, VIEW_H } from '../game/camera.js';
import { Rng, clamp, noise2, hash2, TAU, mod } from '../core/math.js';
import { isWild } from './theme-schema.js';
import { wildLayers } from './wild-background.js';

const W = VIEW_W, H = VIEW_H, K = H / 360, R = 1.35; // themes place the sun on a 640x360 picture; R is how much the sun itself grows

export function buildBackground(th, seed = 1) {
  if (isWild(th)) return { sky: paintSky(th, new Rng(seed + 5)), layers: wildLayers(th, seed, { tower }), th };
  const rng = new Rng(seed * 97 + 13);
  const layers = [];
  const add = (buf, px, py, y, drift = 0) => layers.push({ buf, px, py, y, drift });
  const horizon = th.sky[3];
  add(cloudBank(new Rng(rng.s + 1), th, 1350, 170, 20, 32, mixAll(th.cloud, horizon, 0.45)), 0.03, 0.02, 326, 0.05);
  add(skyline(new Rng(rng.s + 2), th, 1600, 290, 'far'), 0.07, 0.04, 188);
  add(cloudBank(new Rng(rng.s + 3), th, 1800, 180, 16, 44, mixAll(th.cloud, horizon, 0.2)), 0.12, 0.07, 380, 0.1);
  add(islands(new Rng(rng.s + 4), th, 2400, 450, 0.32), 0.18, 0.1, 90);
  add(islands(new Rng(rng.s + 5), th, 3000, 510, 0), 0.32, 0.18, 105);
  add(cloudBank(new Rng(rng.s + 6), th, 2200, 230, 14, 64, th.cloud), 0.46, 0.3, 466, 0.2);
  return { sky: paintSky(th, new Rng(seed + 5)), layers, th };
}

const mixAll = (cols, to, t) => cols.map((c) => mix(c, to, t));

function paintSky(th, rng) {
  const b = new PixelBuffer(W, H);
  b.gradient(0, 0, W, H, [[0, th.sky[0]], [0.36, th.sky[1]], [0.64, th.sky[2]], [0.86, th.sky[3]], [1, mix(th.sky[3], '#ffffff', 0.12)]]);
  const x = Math.round(th.sunX * K), y = Math.round(th.sunY * K), sc = th.sunColor;
  if (th.sun !== 'sun' && th.sun !== 'none') for (let i = 0; i < 280; i++) { const sx = rng.int(0, W - 1), sy = Math.floor(rng.next() ** 1.7 * 190 * K), c = mix(b.get(sx, sy), '#ffffff', rng.range(0.25, 0.9)); b.px(sx, sy, c); if (rng.chance(0.08)) b.px(sx - 1, sy, mix(b.get(sx - 1, sy), c, 0.5)).px(sx + 1, sy, mix(b.get(sx + 1, sy), c, 0.5)).px(sx, sy - 1, mix(b.get(sx, sy - 1), c, 0.5)).px(sx, sy + 1, mix(b.get(sx, sy + 1), c, 0.5)); }
  const glow = (r, c, k) => b.ellipse(x, y, r * K, r * K, (px, py, u, v) => { const a = (1 - Math.hypot(u, v)) * k, q = Math.floor(a * 9 + bayer(px, py)) / 9; return mix(b.get(px, py), c, q); });
  if (th.sun === 'sun') { glow(150, sc, 0.75); b.ellipse(x, y, 30 * R, 30 * R, mix(sc, '#ffffff', 0.35)).ellipse(x, y, 26 * R, 26 * R, '#ffffff'); }
  if (th.sun === 'moon') {
    glow(170, sc, 0.42); const ramp = [mix(sc, th.sky[1], 0.45), mix(sc, th.sky[1], 0.2), sc, '#ffffff'];
    b.ball(x, y, 40 * R, 40 * R, ramp, -0.5, -0.45); for (let i = 0; i < 11; i++) { const a = rng.range(0, TAU), d = rng.range(4, 30) * R, r = rng.range(2.5, 7) * R; b.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r, r * 0.85, (px, py, u, v) => mix(b.get(px, py), th.sky[2], v < -0.3 ? 0.4 : 0.22)); }
  }
  if (th.sun === 'flare') { // the burning ringed sun from the concept art
    glow(230, sc, 0.7);
    const flame = (r, a, n, c) => { const p = []; for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * TAU, q = (r + (i & 1 ? a * (0.5 + hash2(i, n)) : 0)) * R; p.push([x + Math.cos(t + (i & 1 ? 0.05 : 0)) * q, y + Math.sin(t + (i & 1 ? 0.05 : 0)) * q]); } b.poly(p, c); };
    flame(84, 20, 44, '#ffc21f'); b.ellipse(x, y, 82 * R, 82 * R, '#e8352a'); flame(66, 10, 40, '#f56a4e'); b.ellipse(x, y, 62 * R, 62 * R, '#e8352a'); flame(48, 11, 34, '#ffb23a'); b.ball(x, y, 49 * R, 49 * R, ['#ff9a2a', '#ffc93a', '#fff0a0'], 0, 0);
  }
  if (th.sun === 'planet') { // a world coming apart
    glow(170, '#ff7a4a', 0.4);
    const ramp = ['#1c1420', '#3a2f3d', '#665a68', sc, '#c9c2c8'], r = 66 * R;
    b.ellipse(x, y, r, r, (px, py, u, v) => {
      const crack = Math.abs(noise2(px / 15, py / 13, 5) - 0.5), split = u * 0.8 + v * 0.5 + (noise2(px / 9, py / 9, 6) - 0.5) * 0.35;
      if (Math.abs(split - 0.32) < 0.075) return undefined;
      if (crack < 0.02) return '#ff6a36';
      const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      return rampAt(ramp, clamp(0.45 - u * 0.35 - v * 0.4 + z * 0.3 + (noise2(px / 8, py / 5, 7) - 0.5) * 0.3, 0, 1), px, py);
    });
    for (let i = 0; i < 26; i++) { const a = rng.range(-0.7, 1.2), d = r + rng.range(6, 90) * R, s = rng.range(1.5, 8) * R * (1 - (d - r) / (130 * R)), qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d * 0.7; b.poly([[qx - s, qy], [qx - s * 0.2, qy - s], [qx + s, qy - s * 0.3], [qx + s * 0.4, qy + s]], rng.pick(ramp.slice(1, 4))); }
  }
  if (th.sun === 'eye') { // something in the core is looking back
    glow(210, sc, 0.5); b.ellipse(x, y, 74 * R, 74 * R, '#07030f').ring(x, y, 74 * R, 77 * R, sc).ring(x, y, 82 * R, 82 * R + 1, mix(sc, th.sky[2], 0.5));
    b.ellipse(x, y, 60 * R, 27 * R, '#2a0b48').ellipse(x, y, 57 * R, 23 * R, '#f2d8ff').ball(x, y, 21 * R, 21 * R, ['#3a0a55', '#b01cc0', '#ff6af4', '#ffd0ff'], 0, -0.4).ellipse(x, y, 5 * R, 17 * R, '#07030f').rect(x - 12, y - 15, 6, 5, '#ffffff');
    const o = Math.round(70 * R); for (let i = 0; i < 40; i++) { const w = rng.int(6, 80), hy = y + rng.int(-104, 104); const row = []; for (let k = 0; k < w; k++) row.push(b.get(x - o + k * 2, hy)); const ox = rng.int(-80, 80); row.forEach((c, k) => b.px(x - o + k * 2 + ox, hy, mix(c, rng.chance(0.5) ? sc : '#41f0ff', 0.25))); }
  }
  return b;
}

function cloudBank(rng, th, w, h, n, size, cols) {
  const b = new PixelBuffer(w, h), puffs = [];
  for (let i = 0; i < n; i++) {
    const x = (i / n) * w + rng.range(-20, 20), y = h * rng.range(0.34, 0.6), k = rng.int(4, 7), s = size * rng.range(0.7, 1.25);
    for (let j = 0; j < k; j++) puffs.push([x + (j - k / 2) * s * 0.75, y + rng.range(-0.1, 0.35) * s, s * rng.range(0.45, 0.95) * (1 - Math.abs(j - k / 2) / k)]);
  }
  const pass = (ox, oy, m, c) => { for (const [x, y, r] of puffs) for (const wrap of [-w, 0, w]) if (x + wrap > -r * 2 && x + wrap < w + r * 2) b.ellipse(x + wrap + ox * r, y + oy * r, r * m, r * m * 0.86, c); };
  pass(0, 0, 1, cols[2]);
  for (let x = 0; x < w; x++) { let y = 0; while (y < h && !b.get(x, y)) y++; for (let q = Math.max(y, h * 0.55); q < h; q++) b.px(x, q, cols[2]); } // solid below: a sea of cloud
  pass(-0.05, -0.1, 0.88, cols[1]); pass(-0.14, -0.24, 0.62, cols[0]);
  for (let y = Math.floor(h * 0.62); y < h; y++) for (let x = 0; x < w; x++) { const t = (y - h * 0.62) / (h * 0.38); if (noise2(x / 26, y / 7, 4) * 0.8 + t * 0.5 < bayer(x, y) * 0.7 + 0.12) b.px(x, y, cols[1]); }
  return b;
}

function skyline(rng, th, w, h, which) {
  const b = new PixelBuffer(w, h), pal = th[which];
  let x = 0;
  while (x < w - 30) { const bw = rng.int(16, 52), bh = rng.range(0.2, 0.55) * h; tower(b, rng, th, x + bw / 2, h - 24, bw, bh, pal, (th.skyline === 'spires' && rng.chance(0.5)) || (th.skyline === 'turbines' && rng.chance(0.35)) ? 'blocks' : th.skyline); x += bw * rng.range(0.7, 1.3) * (th.skyline === 'turbines' ? 1.5 : 1); }
  for (const f of [0.28, 0.76]) tower(b, rng, th, w * f, h - 20, 165, h * 0.9, pal, ['shards', 'turbines'].includes(th.skyline) ? th.skyline : th.skyline === 'blocks' ? 'domes' : 'spires');
  b.rect(0, h - 26, w, 26, pal[0]);
  for (let y = 0; y < 26; y++) for (let q = 0; q < w; q++) if (y / 26 > bayer(q, y)) b.px(q, h - 26 + y, mix(pal[0], th.sky[3], 0.5));
  return b;
}

/** One building. pal = [wall, shade, window]. */
function tower(b, rng, th, x, base, w, h, pal, kind) {
  const [wall, shade, win] = pal, light = mix(wall, '#ffffff', 0.16), dark = mix(shade, '#000000', 0.18);
  x = Math.round(x); base = Math.round(base);
  const lights = (x0, x1, y0, y1, gx, gy, p = 0.6) => { for (let yy = y0; yy < y1; yy += gy) for (let xx = x0; xx < x1; xx += gx) if (rng.chance(p) && b.get(xx, yy) >>> 24) b.px(xx, yy, win).px(xx, yy + 1, win); };
  if (kind === 'spires') { // mound, neck, disc and needle, as in the pencil sketch
    const top = base - h, nw = w * 0.13, dy = top + h * 0.24;
    b.poly([[x - w / 2, base], [x - w * 0.3, base - h * 0.2], [x - nw * 1.3, base - h * 0.42], [x + nw * 1.3, base - h * 0.42], [x + w * 0.3, base - h * 0.2], [x + w / 2, base]], (px) => (px < x - w * 0.12 ? light : px > x + w * 0.14 ? shade : wall));
    b.poly([[x - nw, base - h * 0.4], [x - nw * 0.8, dy], [x + nw * 0.8, dy], [x + nw, base - h * 0.4]], (px) => (px < x - 1 ? wall : shade));
    b.poly([[x - w * 0.27, dy + h * 0.02], [x - w * 0.2, dy - h * 0.05], [x + w * 0.2, dy - h * 0.05], [x + w * 0.27, dy + h * 0.02], [x + w * 0.17, dy + h * 0.09], [x - w * 0.17, dy + h * 0.09]], (px, py) => (py < dy ? light : px > x + w * 0.08 ? shade : wall));
    b.poly([[x - nw * 0.7, dy - h * 0.05], [x, top], [x + nw * 0.7, dy - h * 0.05]], wall);
    lights(x - Math.floor(w * 0.22), x + w * 0.22, Math.round(dy + 2), Math.round(dy + 4), 5, 4, 0.95); lights(x - Math.floor(w * 0.28), x + w * 0.28, Math.round(base - h * 0.17), base - 6, 7, 8, 0.5);
  } else if (kind === 'domes') { // riveted bullet towers from the red-sky cover
    const half = (t) => (w / 2) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.3)), 0.62), top = base - h;
    for (let y = top; y < base; y++) { const t = (base - y) / h, hw = half(t); for (let q = Math.ceil(-hw); q <= hw; q++) { const u = q / (hw || 1), sp = Math.abs(u + 0.12) < 0.09; b.px(x + q, y, sp ? light : u < -0.45 ? wall : u > 0.4 ? dark : u > 0.05 ? shade : wall); } }
    for (const t of [0.34, 0.66]) { const y = Math.round(base - h * t), hw = half(t) + 3, bh = Math.max(3, h * 0.045); b.rect(x - hw, y, hw * 2, bh, dark).rect(x - hw, y, hw * 2, 1, light); }
    for (const u of [-0.62, -0.3, 0.32, 0.66]) for (let t = 0.05; t < 0.92; t += 5 / h) if (rng.chance(0.72)) b.over(x + half(t) * u, base - h * t, win);
    for (let i = 0; i < w / 9; i++) { const t = rng.range(0.06, 0.8), px = Math.round(x + half(t) * rng.range(-0.7, 0.6)), py = Math.round(base - h * t), s = rng.int(3, 8); for (let k = 0; k < s; k++) b.over(px + k, py, dark).over(px, py + k, dark); }
    b.line(x, top - h * 0.1, x, top + 2, wall, 1);
  } else if (kind === 'turbines') {
    const r = Math.min(h * 0.42, w * 1.1), hub = base - h + r, a0 = rng.range(0, 2);
    b.poly([[x - w * 0.09 - 1, base], [x - 1, hub], [x + 2, hub], [x + w * 0.09 + 1, base]], (px) => (px <= x ? light : shade)).ellipse(x, base, w * 0.4, h * 0.09, (px, py) => (py > base ? undefined : px < x ? wall : shade));
    for (let i = 0; i < 3; i++) { const a = a0 + (i / 3) * TAU, q = [-Math.sin(a), Math.cos(a)], k = Math.max(1, r * 0.055); b.poly([[x + q[0] * k, hub + q[1] * k], [x + Math.cos(a) * r, hub + Math.sin(a) * r], [x - q[0] * k, hub - q[1] * k]], i ? light : wall); }
    b.ellipse(x, hub, 2.5, 2.5, win);
  } else if (kind === 'shards') {
    const lean = rng.range(-0.25, 0.25) * w, top = base - h, k = rng.range(0.2, 0.5);
    b.poly([[x - w / 2, base], [x - w * 0.36 + lean * 0.5, base - h * k], [x + lean, top], [x + w * 0.2 + lean * 0.7, base - h * (k + 0.24)], [x + w / 2, base]], (px, py) => (px < x + lean * ((base - py) / h) ? light : (py >> 3) % 7 === 0 ? dark : shade));
    for (let i = 0; i < h / 14; i++) { const y = rng.int(top, base - 1), o = rng.int(-9, 9); const row = []; for (let q = -w; q < w; q++) row.push(b.get(x + q, y)); b.clear(x - w, y, w * 2, 1); row.forEach((c, q) => { if (c >>> 24) b.px(x - w + q + o, y, c).px(x - w + q + o, y + 1, rng.chance(0.06) ? win : c); }); }
  } else {
    let y = base, bw = w; const tiers = rng.int(1, 3);
    for (let i = 0; i < tiers; i++) {
      const th2 = (h / tiers) * rng.range(0.8, 1.1), hw = bw / 2;
      b.rect(x - hw, y - th2, bw, th2 + 1, wall).rect(x + hw * 0.35, y - th2, hw * 0.65 + 1, th2 + 1, shade).rect(x - hw, y - th2, bw, 1, light).rect(x - hw, y - th2, 1, th2, light);
      lights(Math.round(x - hw + 3), x + hw - 2, Math.round(y - th2 + 4), Math.round(y - 3), 5, 6, 0.48); y = Math.round(y - th2); bw *= rng.range(0.5, 0.8);
    }
    if (rng.chance(0.6)) b.line(x, y - rng.int(6, 22), x, y, wall);
    else if (rng.chance(0.5)) b.ball(x, y, bw * 0.5, bw * 0.4, [dark, shade, wall, light]);
  }
}

/** Floating city islands. haze 0 = near and crisp. */
function islands(rng, th, w, h, haze) {
  const b = new PixelBuffer(w, h), H0 = (c) => mix(c, th.sky[2], haze), pal = th.mid.map((c, i) => (i === 2 ? mix(c, th.sky[2], haze * 0.6) : H0(c)));
  const rock = th.rock.map((c) => mix(H0(c), th.mid[0], 0.25)), leaf = th.foliage.map(H0), dead = th.capStyle !== 'grass';
  let x = rng.range(20, 90);
  while (x < w - 260) {
    const iw = rng.range(150, 350) * (haze ? 0.62 : 1), top = Math.round(h * rng.range(0.42, 0.68)), mid = x + iw / 2, dep = iw * rng.range(0.34, 0.5);
    for (let k = 0, q = x + iw * 0.12; q < x + iw * 0.88; k++) { const u = 1 - Math.abs(q - mid) / (iw / 2), bw = rng.range(13, 37) * (haze ? 0.7 : 1), bh = (30 + u * rng.range(46, 160)) * (haze ? 0.62 : 1); tower(b, rng, th, q, top + 2, bw, Math.min(bh, top - 6), pal, th.skyline === 'spires' ? rng.pick(['blocks', 'domes', 'spires', 'blocks']) : rng.chance(0.6) ? th.skyline : 'blocks'); q += bw * rng.range(0.8, 1.7); }
    const under = [[x, top], [x + iw, top]], n = 7;
    for (let i = 0; i <= n; i++) { const u = i / n; under.push([x + iw * (1 - u) + (i && i < n ? rng.range(-7, 7) : 0), top + 7 + dep * Math.sin(u * Math.PI) ** 0.75 * rng.range(0.55, 1.1)]); }
    b.poly(under, (px, py) => { const v = clamp(0.95 - (py - top) / dep + (noise2(px / 13 + py / 40, py / 8, 9) - 0.5) * 0.9 - ((px - x) / iw) * 0.25, 0, 1); return rampAt(rock, v, px, py); });
    b.rect(x - 2, top - 1, iw + 4, 4, H0(th.trim[0])).rect(x - 2, top - 1, iw + 4, 1, H0(th.trim[1])).rect(x + 4, top + 5, iw - 8, 1, mix(th.glow, th.sky[2], haze * 0.6));
    if (!dead) for (let q = x; q < x + iw; q += rng.range(5, 15)) { const r = rng.range(2.5, 6) * (haze ? 0.7 : 1); b.ball(q, top - r * 0.7, r, r * 0.9, leaf); }
    for (const u of [0.3, 0.7]) { const ex = x + iw * u, ey = top + dep * 0.55; b.rect(ex - 5, ey, 10, 6, pal[1]); for (let q = 0; q < 16; q++) for (let k = -4; k <= 4; k++) if (hash2(k + ex, q) > q / 15) b.px(ex + k * (1 - q / 24), ey + 6 + q, mix(th.glow, th.sky[2], haze)); }
    if (th.capStyle === 'rust' || th.capStyle === 'crystal') for (let i = 0; i < 9; i++) { const s = rng.range(2, 7), qx = x + rng.range(-20, iw + 20), qy = top + dep * rng.range(0.7, 1.5); b.poly([[qx - s, qy], [qx, qy - s], [qx + s, qy + s * 0.2], [qx, qy + s]], rng.pick(rock)); }
    x += iw + rng.range(50, 190);
  }
  return b;
}
