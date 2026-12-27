// Backdrops of the planet's ground. The city hangs in the sky and shrinks with every zone,
// the mountains grow. background.js calls this for wild themes. DOM-free.
//
// A layer is { buf, px, py, y, drift } as in background.js. `sink: [y0, y1]` replaces y: the layer
// moves from y0 at the highest ground of the zone to y1 at the lowest, so the land comes closer on the way down.

import { PixelBuffer, mix, bayer, rampAt } from '../core/pixels.js';
import { VIEW_H as H } from '../game/camera.js';
import { Rng, clamp, lerp, noise2, hash2, mod } from '../core/math.js';

const haze = (cols, th, k) => cols.map((c) => mix(c, th.sky[2], k));

export function wildLayers(th, seed, { tower }) {
  const rng = new Rng(seed * 131 + 7), layers = [], range = (th.range ?? 40) / 100, city = (th.city ?? 0) / 100, add = (buf, px, py, y, more = {}) => layers.push({ buf, px, py, y, drift: 0, ...more }), sub = () => new Rng(rng.int(1, 1e6));
  if (th.skyline === 'valley') {
    if (city > 0) add(skyCity(sub(), th, 1500, 330, lerp(0.5, 1.15, city), 0.22, tower), 0.06, 0, 0, { sink: [120, -190] });
    add(clouds(sub(), th, 1400, 150, 11, 26, 0.45), 0.04, 0.02, 0, { sink: [300, 120], drift: 0.05 });
    add(mountains(sub(), th, 1500, 150, range, 0.52), 0.03, 0, 0, { sink: [452, 214] });
    add(country(sub(), th, 1700, 420), 0.05, 0, 0, { sink: [540, 300] });
    add(clouds(sub(), th, 1700, 190, 9, 40, 0.2), 0.12, 0.04, 0, { sink: [360, 40], drift: 0.12 });
    add(clouds(sub(), th, 2000, 230, 8, 62, 0), 0.3, 0.1, 0, { sink: [420, -230], drift: 0.2 });
    return layers;
  }
  if (th.skyline === 'forest') {
    if (city > 0) add(skyCity(sub(), th, 1500, 240, lerp(0.3, 0.8, city), 0.55, tower), 0.03, 0.03, 12);
    add(clouds(sub(), th, 1500, 140, 8, 28, 0.35), 0.04, 0.03, 60, { drift: 0.06 });
    add(woods(sub(), th, 1300, H + 170, 0.66, 30), 0.09, 0.12, -80);
    add(woods(sub(), th, 1700, H + 170, 0.4, 52), 0.19, 0.2, -80);
    add(woods(sub(), th, 2300, H + 170, 0.14, 86), 0.36, 0.3, -80);
    return layers;
  }
  if (th.skyline === 'cavern') {
    add(cavern(sub(), th, 1400, H + 170, 0.62, 0.55), 0.06, 0.1, -80);
    add(cavern(sub(), th, 1900, H + 170, 0.34, 0.95), 0.15, 0.18, -80);
    add(cavern(sub(), th, 2500, H + 170, 0.06, 1.6), 0.32, 0.28, -80);
    return layers;
  }
  // the bigger the mountains, the smaller and paler the city
  if (city > 0) add(skyCity(sub(), th, 1700, 250, lerp(0.16, 0.95, city), lerp(0.7, 0.3, city), tower), 0.02, 0.02, lerp(58, 18, city));
  add(clouds(sub(), th, 1500, 120, 8, 24, 0.42), 0.03, 0.02, lerp(210, 120, range), { drift: 0.05 });
  const h1 = Math.round(lerp(60, 455, range)); add(mountains(sub(), th, 2100, h1, range, lerp(0.5, 0.06, range)), lerp(0.03, 0.07, range), 0.06, 432 - h1);
  if (range > 0.3) add(clouds(sub(), th, 1600, 110, 7, 30, 0.25), 0.075, 0.08, lerp(330, 250, range), { drift: 0.09 });
  if (range > 0.55) { const h2 = Math.round(lerp(40, 250, (range - 0.55) / 0.45)); add(mountains(sub(), { ...th, far: th.far.map((c, i) => mix(c, i < 2 ? th.mid[i] : c, 0.35)) }, 2400, h2, range * 0.7, 0.04), 0.11, 0.1, 452 - h2); }
  add(hills(sub(), th, 1900, 200, 0.36, 38, 7), 0.13, 0.12, 350); add(hills(sub(), th, 2300, 220, 0.18, 52, 13), 0.21, 0.18, 372); add(hills(sub(), th, 2900, 250, 0, 60, 24), 0.36, 0.3, 398);
  return layers;
}

/** A ridge that joins up with itself at the ends of the strip. */
const ridge = (seed, w, steps) => (x) => { let v = 0, sum = 0; for (const [len, amp] of steps) { const n = Math.max(1, Math.round(w / len)), q = (mod(x, w) / w) * n, i = Math.floor(q), a = hash2(i % n, n, seed), b = hash2((i + 1) % n, n, seed); v += amp * lerp(a, b, q - i); sum += amp; } return v / sum; };

function mountains(rng, th, w, h, range, fade) {
  const b = new PixelBuffer(w, h + 90), [lit, shade] = haze(th.far, th, fade), snow = mix(th.far[2], th.sky[2], fade * 0.8), dim = mix(shade, snow, 0.5), dark = mix(shade, '#101830', 0.18), peaks = [], n = Math.max(4, Math.round(w / lerp(230, 430, range))), rough = ridge(rng.int(1, 999), w, [[60, 1], [26, 0.6], [11, 0.3]]), foot = mix(shade, th.sky[2], 0.55), low = ridge(rng.int(1, 999), w, [[300, 1], [130, 0.6], [50, 0.25]]);
  for (let i = 0; i < n; i++) peaks.push({ x: ((i + rng.range(0.15, 0.85)) / n) * w, h: h * (i % 3 === 0 ? rng.range(0.84, 0.98) : rng.range(0.42, 0.78)), l: rng.range(0.85, 1.35), r: rng.range(0.85, 1.35) });
  for (let x = 0; x < w; x++) {
    let top = 0, who = peaks[0], side = 0; // the highest slope over this column, and which side of its peak we are on
    for (const p of peaks) { const d = mod(x - p.x + w / 2, w) - w / 2, q = p.h - Math.abs(d) / (d < 0 ? p.l : p.r) * lerp(1.1, 0.98, range); if (q > top) { top = q; who = p; side = d; } }
    top = Math.max(h * (0.06 + low(x) * 0.3), top) + (rough(x) - 0.5) * h * 0.09; const y0 = Math.round(h - top), line = h * lerp(0.62, 0.42, range);
    for (let y = y0; y < h + 90; y++) {
      const up = h - y, fold = side + (noise2(x / 21, y / 17, 151) - 0.5) * 60 * range + Math.sin(y * 0.06 + who.x) * 9 * range, sun = fold < 0, cover = up > line + (noise2(x / 9, y / 12, 152) - 0.5) * h * 0.2 + (sun ? -6 : 10);
      let c = cover ? (sun ? snow : dim) : sun ? lit : shade; const crag = noise2(x / 5 + y / 9, y / 13, 153);
      if (!cover && crag > 0.7) c = sun ? shade : dark; else if (cover && crag > 0.8) c = sun ? dim : shade; else if (!cover && sun && crag < 0.2) c = mix(lit, snow, 0.35);
      const mist = clamp((y - h * 0.55) / (h * 0.45 + 60), 0, 1); b.px(x, y, mist * 0.95 > bayer(x, y) ? mix(c, foot, 0.7) : c);
    }
  }
  return b;
}

/** Fair weather clouds: loose heaps with flat undersides, no sea of cloud any more. */
function clouds(rng, th, w, h, n, size, fade) {
  const b = new PixelBuffer(w, h), [light, mid, low] = haze(th.cloud, th, fade), puffs = [];
  for (let i = 0; i < n; i++) {
    const x = ((i + rng.range(0.1, 0.9)) / n) * w, s = size * rng.range(0.6, 1.2), y = rng.range(0.45, 0.85) * h, k = rng.int(5, 9), peak = rng.range(-0.4, 0.4);
    for (let j = 0; j < k; j++) { const u = (j / (k - 1)) * 2 - 1; puffs.push([x + u * s * k * 0.24, y, s * (1 - Math.abs(u - peak) * 0.6) * rng.range(0.7, 1.05)]); }
  }
  for (const [m, up, c] of [[1, 0, low], [0.9, 0.13, mid], [0.68, 0.3, light]]) for (const [x, y, r] of puffs) for (const o of [-w, 0, w]) if (x + o > -r * 2 && x + o < w + r * 2) b.ellipse(x + o - r * (1 - m) * 0.5, y - r * up, r * m, r * m * 0.8, (px, py) => (py > y + r * 0.12 ? undefined : c));
  return b;
}

/** Rolling land with trees along the top. tree: how tall they are, dense: how far apart. */
function hills(rng, th, w, h, fade, relief, dense) {
  const b = new PixelBuffer(w, h), cols = haze(th.mid, th, fade), leaf = haze(th.foliage, th, fade), dark = mix(cols[1], '#0c1420', 0.16), form = ridge(rng.int(1, 999), w, [[520, 1], [240, 0.5], [90, 0.12]]), Y = (x) => 62 + form(x) * relief * 1.7, tall = lerp(9, 34, 1 - fade / 0.4), snowy = th.capStyle === 'snow', own = rng.int(200, 900);
  for (let x = 0; x < w; x++) for (let y = Math.round(Y(x)); y < h; y++) { const d = y - Y(x), n = noise2(x / 34, y / 9, 161) + noise2(x / 8, y / 4, 162) * 0.3; b.px(x, y, d < 2 ? cols[2] : n - d / 210 > 0.62 + bayer(x, y) * 0.2 ? (n > 1.02 ? cols[2] : cols[0]) : d / 190 > bayer(x, y) * 0.8 + 0.15 ? dark : cols[1 - (n > 0.5 ? 1 : 0)]); }
  const conifer = th.skyline === 'peaks' && (th.range ?? 40) > 70;
  for (let x = rng.range(0, 20); x < w; x += rng.range(0.35, 1.7) * dense) {
    const group = noise2(x / 130, 5, own); if (group < 0.4) { x += dense * 2; continue; } const t = tall * rng.range(0.6, 1.15), y = Y(x) + 3;
    if (conifer || rng.chance(0.3)) { for (let q = 0; q < t; q++) { const hw = ((q % (t / 3.2)) / (t / 3.2)) * t * 0.16 + (q / t) * t * 0.16 + 0.6; for (let u = -Math.ceil(hw); u <= hw; u++) b.px(mod(x + u, w), y - t + q, snowy && u < 0 && q % (t / 3.2) < t / 9 ? mix(th.cap[2], th.sky[2], fade) : u < -hw * 0.2 ? leaf[1] : leaf[0]); } }
    else { b.rect(x - 1, y - t * 0.4, 2, t * 0.4 + 2, mix(leaf[0], '#2a1a14', 0.4)); for (const o of [-w, 0, w]) if (x + o > -t && x + o < w + t) b.ball(x + o, y - t * 0.62, t * 0.42, t * 0.38, [dark, leaf[0], leaf[1], leaf[2]]).ball(x + o - t * 0.22, y - t * 0.42, t * 0.27, t * 0.23, [dark, leaf[0], leaf[1]]); }
  }
  return b;
}

/** Trunks and crowns, from the roof of the forest to its floor. Light falls in from above. */
function woods(rng, th, w, h, fade, thick) {
  const b = new PixelBuffer(w, h), leaf = haze(th.foliage, th, fade), [bark, barkD] = haze([mix(th.trim[1], th.mid[1], 0.35), mix(th.trim[0], th.mid[1], 0.3)], th, fade), dark = mix(leaf[0], '#0a1a1a', 0.25 * (1 - fade)), k = thick / 52, crown = ridge(rng.int(1, 999), w, [[190 * k + 60, 1], [70 * k + 20, 0.6], [22, 0.25]]), floor = ridge(rng.int(1, 999), w, [[400, 1], [120, 0.4]]);
  const wrap = (x, r, fn) => { for (const o of [-w, 0, w]) if (x + o > -r && x + o < w + r) fn(x + o); };
  for (let x = rng.range(0, thick); x < w - thick; x += thick * rng.range(2.1, 4.6)) {
    const t = thick * rng.range(0.55, 1) * 0.5, lean = rng.range(-0.05, 0.05), y1 = h * 0.82 + floor(x) * 40;
    for (let y = 0; y < y1 + 12; y++) { const flare = Math.max(0, (y - y1 + thick) / thick) ** 2 * t * 0.9, c = x + (y - h / 2) * lean + Math.sin(y * 0.02 + x) * 2, hw = t + flare; for (let q = Math.ceil(-hw); q <= hw; q++) { const u = q / hw, n = noise2((c + q) / (3 * k + 1), y / 26, 171); b.px(mod(c + q, w), y, u < -0.82 ? barkD : Math.abs(n - 0.5) < 0.07 ? barkD : u < -0.2 ? mix(bark, th.sky[3], 0.18 * (1 - fade)) : u > 0.45 ? barkD : bark); } }
    for (let i = 0; i < 2; i++) { const y = h * rng.range(0.3, 0.6), s = rng.chance(0.5) ? 1 : -1, l = thick * rng.range(1, 2); b.line(x + s * t, y, x + s * (t + l), y - l * 0.5, barkD, Math.max(2, Math.round(3 * k))); const r = thick * 0.42; wrap(x + s * (t + l), r * 2, (X) => b.ball(X, y - l * 0.5, r, r * 0.7, [dark, leaf[0], leaf[1], leaf[2]]).ball(X - s * r * 0.7, y - l * 0.4, r * 0.6, r * 0.45, [dark, leaf[0], leaf[1]])); }
  }
  // the roof of leaves, and undergrowth at the foot of it all
  for (let x = 0; x < w; x++) { const y1 = h * 0.12 + crown(x) * h * 0.2; for (let y = 0; y < y1 + 16; y++) { const n = noise2(x / (9 * k + 4), y / (7 * k + 3), 172) * 0.7 + noise2(x / 5, y / 4, 173) * 0.3, e = y1 - y; if (e < 16 && n * 26 > e + 14) continue; if (e < 0 && n < 0.62) continue; b.px(x, y, n > 0.68 ? leaf[2] : n > 0.5 ? leaf[1] : n > 0.32 ? leaf[0] : dark); } }
  for (let x = 0; x < w; x++) { const y0 = h * 0.8 + floor(x) * 34; for (let y = Math.round(y0); y < h; y++) { const d = y - y0, n = noise2(x / (8 * k + 4), y / (6 * k + 3), 174) * 0.75 + noise2(x / 4, y / 3, 175) * 0.25; if (d < 14 && n * 24 < 14 - d) continue; b.px(x, y, d > 60 + n * 50 ? dark : n > 0.66 ? leaf[2] : n > 0.46 ? leaf[1] : leaf[0]); } }
  return b;
}

/** Roof and floor of a cave with an opening between them: dripstone, pillars, and crystals that glow. size: how close it is. */
function cavern(rng, th, w, h, fade, size) {
  const b = new PixelBuffer(w, h), [hi, lo] = haze(th.mid, th, fade), mid = mix(hi, lo, 0.5), dark = mix(lo, '#05060f', 0.45 * (1 - fade)), rim = mix(hi, haze([th.mid[2]], th, fade)[0], 0.5), shine = haze([th.glow, th.accent], th, fade * 0.7), form = (a, q) => ridge(rng.int(1, 999), w, [[430 * size + 90, 1], [150 * size + 30, 0.45], [34, 0.12]]), up = form(), low = form(), top = new Float32Array(w), bot = new Float32Array(w);
  for (let x = 0; x < w; x++) { top[x] = h * (0.13 + up(x) * 0.17 * (0.6 + size * 0.4)); bot[x] = h * (0.93 - low(x) * 0.2); }
  const spike = (edge, dir, x, l, q) => { const at = edge[Math.round(mod(x, w)) % w]; for (let u = -Math.ceil(q); u <= q; u++) { const i = mod(Math.round(x + u), w), v = at + dir * (l * (1 - Math.abs(u) / (q + 1)) ** 1.7 - 6); edge[i] = dir > 0 ? Math.max(edge[i], v) : Math.min(edge[i], v); } };
  for (let x = rng.range(0, 40); x < w; x += rng.range(26, 110) * size + 14) { const l = rng.range(24, 150) * size * (rng.chance(0.25) ? 1.5 : 0.8); spike(top, 1, x, l, l * rng.range(0.1, 0.17) + 4); if (rng.chance(0.62)) { const k = l * rng.range(0.4, 0.8); spike(bot, -1, x + rng.range(-9, 9), k, k * 0.2 + 5); } }
  for (let x = rng.range(200, 500); x < w - 200; x += rng.range(520, 900) * Math.max(0.7, size)) { const q = rng.range(16, 30) * size + 5; for (let u = -Math.ceil(q * 3); u <= q * 3; u++) { const i = mod(Math.round(x + u), w), k = Math.abs(u) / q, m = h * 0.55; if (k <= 1) { top[i] = m + 1; bot[i] = m; } else { const s = ((3 - k) / 2) ** 3 * h * 0.18; top[i] = Math.max(top[i], h * 0.3 + s * 0.6 - (k - 1) * 90); bot[i] = Math.min(bot[i], h * 0.8 - s * 0.5 + (k - 1) * 70); } } }
  for (let x = 0; x < w; x++) {
    const a = mod(x + 3, w), c = mod(x - 3, w), st = top[a] - top[c], sb = bot[c] - bot[a];
    for (let y = 0; y < h; y++) {
      const e = top[x] > bot[x] ? 30 : y < top[x] ? top[x] - y : y >= bot[x] ? y - bot[x] : -1; if (e < 0) continue; const slope = y < top[x] ? st : sb, n = noise2(x / (15 * size + 6), y / (24 * size + 8), 191) * 0.7 + noise2(x / 6, y / 7, 192) * 0.3;
      b.px(x, y, e < 1.5 + size ? (slope >= 0 ? rim : mid) : e / (150 * size + 60) + (n - 0.5) * 0.8 > bayer(x, y) * 0.5 + 0.55 ? dark : slope > 4 && e < 40 * size + 12 ? (n > 0.35 ? hi : mid) : slope < -4 && e < 40 * size + 12 ? (n > 0.6 ? mid : lo) : n > 0.62 ? hi : n > 0.42 ? mid : lo);
    }
  }
  for (let i = 0; i < w / 170; i++) { // crystals in the rock
    const x = rng.range(30, w - 30), down = rng.chance(0.4), y = down ? top[Math.round(x)] - 4 : bot[Math.round(x)] + 5, col = shine[rng.chance(0.75) ? 0 : 1];
    for (let j = 0; j < 4; j++) { const a = (j - 1.5) * 0.42 + rng.range(-0.1, 0.1), l = rng.range(12, 30) * size + 5, q = 2.4 * size + 1, tx = x + Math.sin(a) * l, ty = y + (down ? 1 : -1) * Math.cos(a) * l; b.poly([[x + j * 3 - q, y], [tx, ty], [x + j * 3 + q, y]], mix(col, lo, 0.35)).line(x + j * 3, y, tx, ty, mix(col, '#ffffff', 0.35 * (1 - fade)), size > 1 ? 2 : 1); }
  }
  return b;
}

/** Fields, woods and a river, seen from high above: rows lie closer together the further away they are. */
function country(rng, th, w, h) {
  const b = new PixelBuffer(w, h), [light, dark, dry] = haze(th.mid, th, 0.2), leaf = haze(th.foliage, th, 0.24), water = mix(th.sky[1], '#ffffff', 0.35), s = rng.int(1, 999), bend = ridge(s, w, [[380, 1], [170, 0.45]]);
  for (let y = 0; y < h; y++) {
    const near = (y + 14) / h, z = 1 / near, fade = clamp(1.05 - near * 1.7, 0, 0.85), row = 26 * near; // z: how far away this row is
    for (let x = 0; x < w; x++) {
      const u = x / (90 * near + 8), v = z * 7, cell = hash2(Math.floor(u + Math.floor(v) * 0.37), Math.floor(v), s), wood = noise2(x / (70 * near + 14), z * 4.5, s + 1), grain = noise2(x / (9 * near + 2), z * 60, s + 2);
      let c = cell > 0.72 ? dry : cell > 0.4 ? light : mix(light, dark, 0.45); if (mod(u + Math.floor(v) * 0.37, 1) < 0.05 || mod(v, 1) < 0.07) c = dark;
      if (wood > 0.56) c = grain > 0.62 ? leaf[1] : grain > 0.35 ? leaf[0] : mix(leaf[0], '#10202a', 0.25);
      const mid = w * 0.42 + (bend(z * 160) - 0.5) * 620 * near + Math.sin(z * 2.1) * 120 * near, d = Math.abs(mod(x - mid + w / 2, w) - w / 2); if (d < row * 0.9 + 1) c = d < row * 0.75 ? (grain > 0.6 ? '#ffffff' : water) : mix(dark, water, 0.3);
      b.px(x, y, fade > bayer(x, y) ? mix(c, th.sky[2], 0.72) : mix(c, th.sky[2], fade * 0.5));
    }
  }
  return b;
}

/** What Flash left behind: city islands high in the air. k: size, fade: how pale. */
function skyCity(rng, th, w, h, k, fade, tower) {
  const b = new PixelBuffer(w, h), wall = haze([mix('#8fa8c8', th.sky[1], 0.2), mix('#64809f', th.sky[1], 0.2), '#fff2b8'], th, fade), rock = haze(['#4c5a70', '#6d7c90', '#93a2b2'], th, fade), one = (cx, top, s, main) => {
    const iw = 210 * s * k, dep = iw * 0.36;
    for (let q = -0.4; q < 0.4;) { const u = 1 - Math.abs(q) * 2, bw = rng.range(11, 24) * s * k, bh = (18 + u * (main ? 130 : 74) * rng.range(0.5, 1)) * s * k; tower(b, rng, th, cx + q * iw, top + 2, bw, bh, wall, rng.pick(['blocks', 'spires', 'domes', 'blocks'])); q += (bw / iw) * rng.range(0.8, 1.5); }
    const under = [[cx - iw / 2, top], [cx + iw / 2, top]]; for (let i = 0; i <= 6; i++) { const u = i / 6; under.push([cx + iw * (0.5 - u) + rng.range(-3, 3), top + 3 * k + dep * Math.sin(u * Math.PI) ** 0.8 * rng.range(0.6, 1.1)]); }
    b.poly(under, (x, y) => rampAt(rock, clamp(0.95 - (y - top) / dep + (noise2(x / 9, y / 6, 181) - 0.5) * 0.8, 0, 1), x, y)).rect(cx - iw / 2, top - 1, iw, Math.max(1, 2 * k), mix('#f0f8ff', th.sky[2], fade));
  };
  for (const [x, y, s, main] of [[0.24, 0.66, 1.15, 1], [0.38, 0.46, 0.5], [0.12, 0.42, 0.42], [0.62, 0.55, 0.8], [0.76, 0.74, 0.45], [0.9, 0.5, 0.6]]) one(x * w, h * y, s, main);
  return b;
}

