// Sprites and scenery of the mountains and of the land behind them. DOM-free, like wild-sprites.js, which adds these to its own.

import { PixelBuffer, mix } from '../core/pixels.js';
import { hash2, noise2, TAU, clamp } from '../core/math.js';

const INK = '#1a1018', CORRUPT = '#ff3df0';
export const ICE = ['#2a5a8c', '#5aa0d0', '#9ad4f0', '#d4f4ff', '#ffffff'];
export const DARK = ['#2a0a3c', '#6a1c8c', '#b83ae0', '#ff8af4', '#ffe4ff'];
const SNOW = ['#7c98c4', '#b4cae6', '#dceaf8', '#f6fbff', '#ffffff'], WOOD = ['#3a2214', '#6b4426', '#9a6a3c', '#c99a5e', '#ecca90'], GOLD = ['#6b3a08', '#c97a12', '#ffc52e', '#ffe98a', '#fffbe0'], ASH = ['#1e1a24', '#3a3440', '#5c5560', '#857c84', '#b4aaac'];

const make = (w, h, fn) => { const b = new PixelBuffer(w, h); fn(b); return b; };
const frames = (n, w, h, fn) => Array.from({ length: n }, (_, i) => make(w, h, (b) => fn(b, i, (i / n) * TAU)));
/** One long crystal from its foot to its tip: a light side, a dark side and a bright edge between them. */
const prism = (b, x, y, len, wide, lean, C) => {
  const tx = x + Math.sin(lean) * len, ty = y - Math.cos(lean) * len, sx = x + Math.sin(lean) * len * 0.74, sy = y - Math.cos(lean) * len * 0.74, nx = Math.cos(lean) * wide, ny = Math.sin(lean) * wide;
  b.poly([[x - nx * 0.8, y - ny * 0.8], [sx - nx, sy - ny], [tx, ty], [sx + nx, sy + ny], [x + nx * 0.8, y + ny * 0.8]], C[1]).poly([[x - nx * 0.8, y - ny * 0.8], [sx - nx, sy - ny], [tx, ty], [sx - nx * 0.1, sy + 2], [x - nx * 0.1, y]], C[2]).poly([[sx - nx, sy - ny], [tx, ty], [sx - nx * 0.1, sy + 2]], C[3]).line(sx - nx * 0.1, sy + 2, x - nx * 0.1, y, C[3]).line(sx - nx * 0.1, sy + 2, tx, ty, C[4]);
};
/** A wing seen from the front: feathers like a fan. lift: how far up it is held. */
const wing = (b, x, y, s, lift, len, n, C, tip) => { for (let k = n - 1; k >= 0; k--) { const a = lift - k * 0.23, l = len * (1 - k * 0.075), tx = x + s * Math.cos(a) * l, ty = y - Math.sin(a) * l, ox = Math.sin(a) * 5 * s, oy = Math.cos(a) * 5; b.poly([[x - ox, y - oy], [tx - ox * 1.3, ty - oy * 1.3], [tx + s * Math.cos(a) * 6, ty - Math.sin(a) * 6], [tx + ox * 1.3, ty + oy * 1.3], [x + ox, y + oy]], k % 2 ? C[2] : C[1]).line(x, y, tx, ty, C[3]).line(x + (tx - x) * 0.78, y + (ty - y) * 0.78, tx, ty, tip, 3); } };

export function peakSprites() {
  const S = {};
  S.sled = [make(100, 36, (b) => { // a slab of bark, curled up in front
    b.poly([[4, 16], [70, 18], [84, 13], [93, 3], [98, 8], [92, 21], [78, 29], [8, 28]], (x, y) => { const n = noise2(x / 11, y / 2.4, 31); return y > 24 ? WOOD[0] : Math.abs(n - 0.5) < 0.05 ? WOOD[0] : n > 0.56 ? WOOD[3] : WOOD[2]; }).line(6, 16, 70, 18, WOOD[4], 2).line(70, 18, 84, 13, WOOD[4], 2).line(84, 13, 93, 4, WOOD[4], 2);
    for (const x of [20, 52]) b.rect(x, 15, 6, 14, '#e0c890').rect(x, 18, 6, 1, '#a8875a').rect(x, 23, 6, 1, '#a8875a'); for (let x = 8; x < 82; x += 3) b.rect(x, 28, 3, 2 + (hash2(x, 3) * 3 | 0), SNOW[3]); b.outline(INK);
  })];
  S.snowdrift = [make(140, 50, (b) => { b.poly([[2, 49], [18, 32], [40, 16], [66, 6], [92, 13], [116, 30], [138, 49]], (x, y) => { const n = noise2(x / 12, y / 7, 32) + (50 - y) / 60; return n > 1 ? SNOW[4] : n > 0.72 ? SNOW[3] : n > 0.42 ? SNOW[2] : SNOW[1]; }); b.line(52, 40, 88, 12, WOOD[1], 5).line(52, 39, 86, 12, WOOD[3], 2).poly([[78, 10], [98, 2], [104, 14], [90, 22]], '#e2483c').line(80, 11, 96, 5, '#ff9068', 2).outline('#5a7098'); })];
  S.icicle = [make(30, 66, (b) => { b.rect(3, 0, 24, 5, SNOW[3]).rect(5, 4, 20, 2, SNOW[1]); for (const [x, l, q] of [[8, 26, 4], [22, 34, 4], [15, 60, 7]]) for (let y = 0; y < l; y++) { const k = (1 - y / l) ** 0.8 * q + 0.4; for (let u = -k; u <= k; u++) b.px(x + u, 5 + y, u < -k * 0.3 ? ICE[4] : u < k * 0.35 ? ICE[2] : ICE[1]); } b.outline('#1c4470'); })];
  S.snowball = [make(60, 60, (b) => { b.ellipse(30, 30, 26, 26, (x, y, u, v) => { const n = noise2(x / 7, y / 7, 33) * 0.7 - u * 0.4 - v * 0.6; return Math.hypot(u, v) > 0.93 && hash2(x, y) > 0.5 ? undefined : n > 0.75 ? SNOW[4] : n > 0.35 ? SNOW[3] : n > 0 ? SNOW[2] : SNOW[1]; }).line(14, 24, 22, 18, WOOD[2], 2).rect(38, 36, 5, 3, '#80848c').rect(24, 42, 4, 2, WOOD[1]).outline('#46608c'); })];
  S.iceshot = [make(20, 34, (b) => { b.poly([[4, 8], [10, 1], [16, 8], [11, 33], [9, 33]], ICE[2]).poly([[4, 8], [10, 1], [10, 32]], ICE[4]).line(10, 2, 10, 30, ICE[3]).outline('#1c4470'); })];
  S.shardshot = [make(26, 26, (b) => { b.poly([[13, 1], [20, 10], [16, 24], [10, 24], [6, 10]], DARK[2]).poly([[13, 1], [6, 10], [10, 24], [13, 12]], DARK[3]).line(13, 2, 13, 22, DARK[4]).outline(DARK[0]); })];
  S.splinter = [make(34, 56, (b) => { prism(b, 17, 52, 46, 9, 0, DARK); b.poly([[17, 54], [11, 40], [23, 40]], DARK[1]).outline('#fff0ff'); })];

  /** An owl from the front. k: size, wings: how far up, null: folded. */
  const owl = (b, cx, cy, k, lift, clean, big) => {
    const q = (v) => v * k; if (lift !== null) for (const s of [-1, 1]) wing(b, cx + s * q(17), cy - q(10), s, lift, q(66), big ? 8 : 6, SNOW, big ? '#4a5c84' : '#6c80a8');
    b.poly([[cx - q(9), cy + q(24)], [cx - q(13), cy + q(44)], [cx, cy + q(38)], [cx + q(13), cy + q(44)], [cx + q(9), cy + q(24)]], SNOW[1]);
    b.ball(cx, cy + q(4), q(23), q(28), SNOW); if (lift === null) for (const s of [-1, 1]) b.poly([[cx + s * q(14), cy - q(14)], [cx + s * q(27), cy + q(2)], [cx + s * q(20), cy + q(30)], [cx + s * q(12), cy + q(16)]], s < 0 ? SNOW[2] : SNOW[1]);
    for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) if ((r + i) % 2 === 0) b.line(cx + i * q(6) - q(2), cy + q(4 + r * 6), cx + i * q(6), cy + q(6 + r * 6), '#6c80a8', Math.max(1, Math.round(k))).line(cx + i * q(6), cy + q(6 + r * 6), cx + i * q(6) + q(2), cy + q(4 + r * 6), '#6c80a8', Math.max(1, Math.round(k)));
    const hy = cy - q(23); b.ball(cx, hy, q(22), q(18), SNOW); for (const s of [-1, 1]) b.poly([[cx + s * q(8), hy - q(12)], [cx + s * q(20), hy - q(big ? 34 : 24)], [cx + s * q(19), hy - q(6)]], SNOW[s < 0 ? 3 : 1]);
    for (const s of [-1, 1]) { b.ellipse(cx + s * q(9), hy + q(1), q(9), q(9.5), SNOW[4]).ellipse(cx + s * q(9), hy + q(1), q(6), q(6), INK).ellipse(cx + s * q(9), hy + q(1), q(5), q(5), clean ? '#ffd84a' : CORRUPT).ellipse(cx + s * q(8.4), hy + q(1), q(2.4), q(2.8), INK).rect(cx + s * q(9) - q(3), hy - q(2), Math.max(1, q(1.6)), Math.max(1, q(1.6)), '#ffffff').line(cx + s * q(2), hy - q(5), cx + s * q(17), hy - q(10), '#4a5c84', Math.max(1, Math.round(q(2)))); }
    b.poly([[cx - q(4), hy + q(4)], [cx + q(4), hy + q(4)], [cx, hy + q(13)]], GOLD[2]).line(cx, hy + q(5), cx, hy + q(12), GOLD[0]); for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) b.poly([[cx + s * q(9) + i * q(4) - q(2), cy + q(29)], [cx + s * q(9) + i * q(4) + q(2), cy + q(29)], [cx + s * q(9) + i * q(4.6), cy + q(39)]], GOLD[i ? 1 : 2]);
    if (!clean && big) for (const [x, y, l] of [[-18, -4, 5], [6, 8, 6], [-6, 22, 4]]) { let px = cx + q(x), py = cy + q(y); for (let i = 0; i < l; i++) { const nx = px + q(3.4), ny = py + (hash2(x + 40, i) - 0.5) * q(9); b.line(px, py, nx, ny, CORRUPT, 2); px = nx; py = ny; } }
    b.outline(big ? '#141c34' : INK);
  };
  const beat = [1.15, 0.45, -0.25, 0.4];
  S.owl = frames(4, 104, 86, (b, i) => owl(b, 52, 44, 0.66, beat[i], true, false)); S.owlSit = [make(104, 86, (b) => owl(b, 52, 44, 0.66, null, true, false))];
  S.frostwing = frames(4, 300, 220, (b, i) => owl(b, 150, 118, 1.7, beat[i], false, true)); S.frostwingSit = [make(300, 220, (b) => owl(b, 150, 118, 1.7, -0.75, false, true))]; S.frostwingFree = frames(4, 300, 220, (b, i) => owl(b, 150, 118, 1.7, beat[i], true, true));

  S.husk = [0, 1, 2].map((m) => make(76, 74, (b) => { // still, awake, leaping
    const up = m ? 0 : 8, W = (x, y) => { const n = noise2(x / 3.4, y / 15, 35); return Math.abs(n - 0.5) < 0.05 ? ASH[0] : n > 0.56 ? ASH[3] : ASH[2]; };
    if (m === 2) for (const [x, s] of [[22, -1], [34, -0.4], [44, 0.5], [54, 1]]) b.line(x, 54, x + s * 8, 64, ASH[1], 5).line(x + s * 8, 64, x + s * 14, 71, ASH[2], 3); else for (const [x, s] of [[20, -1], [30, -0.5], [46, 0.5], [56, 1]]) b.poly([[x - 5, 56], [x + 5, 56], [x + s * 14, 73], [x + s * 6, 73]], ASH[m ? 2 : 1]);
    b.poly([[17, 24 + up], [23, 17 + up], [30, 24 + up], [38, 14 + up], [45, 22 + up], [54, 16 + up], [60, 26 + up], [61, 60], [15, 60]], W); if (m) { b.line(17, 34, 4, 20, ASH[2], 5).line(4, 20, 2, 8, ASH[2], 3).line(4, 20, 12, 10, ASH[2], 3).line(59, 34, 71, 22, ASH[1], 5).line(71, 22, 74, 10, ASH[1], 3).line(71, 22, 63, 12, ASH[1], 3); }
    const y = 36 + up * 0.6; for (const x of [28, 47]) b.poly([[x - 7, y - (m ? 6 : 2)], [x + 7, y + (x < 40 ? 2 : -2) - (m ? 4 : 2)], [x + 5, y + 5], [x - 5, y + 5]], INK).ellipse(x, y + 1, 3, m ? 3 : 1.6, CORRUPT).rect(x - 1, y, 2, 2, '#ffffff');
    if (m) b.poly([[25, 48], [32, 45], [38, 49], [44, 45], [51, 48], [47, 56], [30, 56]], INK).poly([[30, 50], [38, 53], [46, 50], [43, 55], [33, 55]], '#6a1c8c'); for (let i = 0; i < 4; i++) prism(b, 22 + i * 11, 22 + up + (i % 2) * 3, 11 + (i % 2) * 6, 3, (i - 1.5) * 0.24, DARK); b.outline(INK);
  }));
  const TINT = { cyan: ['#0a3a5c', '#1488b8', '#3cd8f4', '#a8f4ff', '#ffffff'], amber: ['#5c2c04', '#c46a10', '#ffb03a', '#ffe09a', '#ffffff'] };
  S.chime = Object.fromEntries(Object.entries(TINT).map(([k, C]) => [k, [0, 1].map((hit) => make(56, 70, (b) => { if (hit) b.ellipse(28, 34, 27, 32, (x, y) => ((x + y) % 3 ? undefined : C[3])); prism(b, 28, 60, 54, 9, 0, C); prism(b, 18, 62, 32, 6, -0.4, C); prism(b, 38, 62, 36, 6, 0.4, C); b.poly([[12, 69], [18, 58], [38, 58], [45, 69]], ASH[2]).line(18, 58, 38, 58, ASH[4]).outline(INK); }))]));

  // the heart: a shell of black rock in two halves, and what beats inside
  S.heartshell = [-1, 1].map((s) => make(96, 170, (b) => {
    const X = (x) => 48 + s * (x - 48); for (const [x, y, l, w, a] of [[70, 44, 40, 8, 0.7], [78, 84, 38, 8, 1.4], [70, 122, 36, 7, 2.2], [54, 28, 34, 7, 0.25]]) prism(b, X(x), y, l * 0.72, w, a * s, DARK);
    b.poly([[X(20), 24], [X(44), 12], [X(66), 30], [X(80), 62], [X(80), 104], [X(64), 138], [X(40), 158], [X(20), 148], [X(28), 120], [X(18), 96], [X(29), 70], [X(18), 46]], (x, y) => { const n = noise2(x / 12, y / 13, 36 + s), e = noise2(x / 17 + 3, y / 14, 37); return Math.abs(e - 0.5) < 0.022 ? CORRUPT : n + (s < 0 ? (96 - x) / 170 : (96 - x) / 200) - y / 420 > 0.86 ? ASH[3] : n > 0.5 ? ASH[2] : n > 0.32 ? ASH[1] : ASH[0]; }).outline(INK);
  }));
  S.heartcore = frames(4, 84, 110, (b, i, a) => { const k = 1 + Math.sin(a) * 0.07; b.poly([[42, 55 - 46 * k], [42 + 24 * k, 55 - 26 * k], [42 + 27 * k, 55 + 8 * k], [42, 55 + 46 * k], [42 - 27 * k, 55 + 8 * k], [42 - 24 * k, 55 - 26 * k]], DARK[2]).poly([[42, 55 - 46 * k], [42 - 24 * k, 55 - 26 * k], [42 - 27 * k, 55 + 8 * k], [38, 58]], DARK[3]).poly([[42 + 24 * k, 55 - 26 * k], [42 + 27 * k, 55 + 8 * k], [42, 55 + 46 * k], [46, 58]], DARK[1]).poly([[42, 55 - 30 * k], [42 + 12 * k, 55 - 8 * k], [42, 55 + 26 * k], [42 - 12 * k, 55 - 8 * k]], DARK[4]).line(42, 55 - 46 * k, 42, 55 + 46 * k, '#ffffff').outline(DARK[0]); });
  return S;
}

/** A row of crystals out of the ground, painted for the size it has in the level. */
export function crystalRow(w, h, C = DARK) { return make(w + 20, h + 8, (b) => { const n = Math.max(2, Math.round(w / 17)); for (const front of [0, 1]) for (let i = 0; i < n; i++) { if (i % 2 !== front) continue; const u = n > 1 ? i / (n - 1) : 0.5; prism(b, 10 + 7 + u * (w - 14), h + 8, h * (front ? 0.96 : 0.74) * (0.86 + hash2(i, w) * 0.14), 6 + hash2(i, 4) * 3, (u - 0.5) * 0.5, C); } b.outline(C[0]); }); }

// ---------------------------------------------------------------- scenery

export const PEAK_DECOR = {
  icespire: { label: 'Ice spire', w: 96, h: 170 }, stalagmite: { label: 'Dripstone', w: 70, h: 130 }, cairn: { label: 'Cairn', w: 54, h: 66 }, snowman: { label: 'Snowman', w: 64, h: 86 }, deadtree: { label: 'Dead tree', w: 150, h: 210 }, darkshards: { label: 'Dark crystals', w: 120, h: 120 },
};

export function paintPeakDecor(b, type, th, r, v) {
  const { w, h } = b, c = w / 2, base = h - 1, R = [mix(th.rock[0], '#0c0c18', 0.3), ...th.rock], line = '#141828';
  switch (type) {
    case 'icespire': for (const [x, l, q, a] of [[c - 20, h * 0.6, 11, -0.22], [c + 22, h * 0.52, 10, 0.26], [c, h * 0.92, 15, r.range(-0.05, 0.05)], [c - 32, h * 0.32, 7, -0.4], [c + 35, h * 0.28, 7, 0.44]]) prism(b, x, base, l, q, a, ICE); return b.outline('#1c4470');
    case 'stalagmite': for (const [x, l, q] of [[c - 17, h * r.range(0.45, 0.6), 11], [c + 18, h * r.range(0.35, 0.5), 10], [c, h * 0.96, 15]]) for (let y = 0; y < l; y++) { const k = (y / l) ** 0.85 * q + 0.6 + (noise2(y / 7, x, 41) - 0.5) * 3; for (let u = -k; u <= k; u++) { const n = noise2((x + u) / 6, y / 12, 42 + v); b.px(x + u, base - l + y, u < -k * 0.4 ? R[3] : u > k * 0.45 ? R[0] : n > 0.55 ? R[2] : R[1]); } } for (let i = 0; i < 9; i++) b.over(c + r.range(-14, 6), h * r.range(0.25, 0.9), th.glow); break;
    case 'cairn': for (const [y, q, k] of [[h - 9, 24, 9], [h - 23, 18, 8], [h - 36, 14, 7], [h - 47, 9, 6], [h - 56, 6, 5]]) b.ball(c + r.range(-3, 3), y, q, k, R); break;
    case 'snowman': b.ball(c, h - 20, 23, 20, SNOW).ball(c, h - 47, 16, 14, SNOW).ball(c, h - 66, 12, 11, SNOW).line(c + 14, h - 50, c + 30, h - 60, WOOD[1], 2).line(c - 14, h - 50, c - 29, h - 44, WOOD[1], 2).rect(c - 5, h - 70, 3, 3, INK).rect(c + 3, h - 70, 3, 3, INK).poly([[c, h - 66], [c + 13, h - 63], [c, h - 62]], '#ff8a2a').rect(c - 13, h - 58, 26, 4, th.accent).rect(c + 6, h - 56, 5, 13, th.accent); break;
    case 'deadtree': { const bark = [ASH[0], ASH[1], ASH[2], ASH[3]], limb = (x0, y0, a, l, q, d) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l, n = Math.ceil(l); for (let i = 0; i <= n; i++) { const u = i / n, k = q * (1 - u * 0.55), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u; b.rect(x - k, y - 1, k * 2, 3, bark[1]).rect(x - k, y - 1, Math.max(1, k * 0.8), 3, bark[noise2(x / 5, y / 9, 43) > 0.5 ? 3 : 2]); } if (d) for (const s of [-1, 1]) limb(x1, y1, a + s * r.range(0.35, 0.8), l * r.range(0.5, 0.7), q * 0.52, d - 1); }; for (const s of [-1, 1]) b.poly([[c + s * 5, base - 26], [c + s * 26, base], [c, base]], bark[1]); limb(c, base, -Math.PI / 2 + r.range(-0.08, 0.08), h * 0.42, 9, 3); break; }
    case 'darkshards': for (const [x, l, q, a] of [[c - 30, h * 0.5, 9, -0.5], [c + 32, h * 0.56, 9, 0.46], [c - 11, h * 0.78, 11, -0.16], [c + 13, h * 0.94, 13, 0.12], [c + 44, h * 0.26, 6, 0.8], [c - 44, h * 0.24, 6, -0.8]]) prism(b, x, base, l * r.range(0.9, 1), q, a, [mix(th.rock[0], '#0c0c18', 0.5), mix(th.rock[0], DARK[0], 0.35), mix(th.rock[1], DARK[1], 0.25), mix(th.rock[1], DARK[1], 0.5), mix(th.rock[2], DARK[2], 0.35)]); return b.outline('#0c0816'); // dull on purpose: what glows is dangerous
  }
  return b.outline(line);
}
