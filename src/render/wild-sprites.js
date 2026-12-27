// Sprites of what lives and grows on the planet's ground, and its scenery. DOM-free.
// Beasts face right; the renderer flips them. sprites.js adds these to its own.

import { peakSprites, PEAK_DECOR, paintPeakDecor } from './peak-sprites.js';
import { PixelBuffer, mix } from '../core/pixels.js';
import { Rng, hash2, noise2, TAU, clamp } from '../core/math.js';

const INK = '#1a1018';
const WOOD = ['#3a2214', '#6b4426', '#9a6a3c', '#c99a5e', '#ecca90'];
const STONE = ['#34343c', '#565862', '#80848c', '#abb0b2', '#d8dcd6'];
const LEAF = ['#1c4a28', '#2f7a38', '#58ab42', '#9cd85c', '#e0f8a0'];
const FUR = ['#2c1a14', '#54321f', '#80502c', '#ae7a44', '#dcb27a'];
const BONE = ['#7a6650', '#b8a480', '#e6d8b4', '#fff8e0', '#ffffff'];
const GOLD = ['#6b3a08', '#c97a12', '#ffc52e', '#ffe98a', '#fffbe0'];
const RED = ['#5c1420', '#a82834', '#e2483c', '#ff9068', '#ffe0c0'];
const CORRUPT = '#ff3df0'; // the great beasts carry the corruption until Flash frees them

const make = (w, h, fn) => { const b = new PixelBuffer(w, h); fn(b); return b; };
const frames = (n, w, h, fn) => Array.from({ length: n }, (_, i) => make(w, h, (b) => fn(b, i, (i / n) * TAU)));
const eye = (b, x, y, c = '#ffffff', r = 2) => b.rect(x - 1, y - 2, r * 2, 5, INK).rect(x, y - 1, r, r, c);
/** A tapering limb in shades of `ramp`. */
const limb = (b, x0, y0, x1, y1, r0, r1, ramp) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) { const u = i / n; b.ball(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r0 + (r1 - r0) * u, r0 + (r1 - r0) * u, ramp); } };
/** Four legs in a walk. xs: where they join the body, y: how high, len: how long. */
const legs = (b, xs, y, len, a, ramp, stride = 5, thick = 3) => xs.forEach((x, k) => { const p = a + (k % 2 ? Math.PI : 0) + (k > 1 ? 0.6 : 0), s = Math.sin(p) * stride, up = Math.max(0, Math.cos(p)) * stride * 0.6; b.line(x, y, x + s * 0.4, y + len * 0.5, ramp[k % 2 ? 1 : 2], thick).line(x + s * 0.4, y + len * 0.5, x + s, y + len - up, ramp[k % 2 ? 1 : 2], thick).rect(x + s - 2, y + len - up - 1, 5, 3, ramp[0]); });
const fuzz = (b, ramp, n = 0.5) => b.map((c, x, y) => (hash2(x >> 1, y, 7) > 1 - n * 0.16 ? mix(c, ramp[0], 0.35) : c));

export function wildSprites() {
  const S = {};

  // ---- pickups and flow
  S.bug = frames(4, 26, 24, (b, i) => { // a volt with wings
    const w = [0, 3, 5, 3][i]; b.poly([[12, 11], [3, 3 + w], [2, 9 + w], [10, 14]], '#d8f6ff').poly([[14, 11], [23, 3 + w], [24, 9 + w], [16, 14]], '#a8e0f4');
    b.poly([[15, 6], [9, 14], [12.5, 14], [11, 22], [18, 12], [14.5, 12], [17, 6]], GOLD[2]).line(14, 8, 11, 13, GOLD[4]).rect(12, 4, 5, 3, WOOD[0]).outline('#5a2c00');
  });
  S.pod = Object.fromEntries(['volts', 'shield', 'overdrive'].map((item) => [item, frames(2, 42, 44, (b, i) => {
    b.ellipse(21, 23, 13, 14, (x, y, u, v) => mix({ volts: '#6a4a10', shield: '#0e4a6a', overdrive: '#6a1c14' }[item], '#fff6d0', clamp(0.2 + i * 0.1 - u * 0.2 - v * 0.35, 0, 0.8)));
    if (item === 'volts') b.poly([[23, 14], [15, 24], [20, 24], [18, 33], [27, 21], [22, 21], [26, 14]], GOLD[3]);
    if (item === 'shield') b.poly([[21, 14], [29, 17], [28, 25], [21, 32], [14, 25], [13, 17]], '#22d3ee').poly([[21, 17], [26, 19], [25, 24], [21, 29]], '#c8fbff');
    if (item === 'overdrive') b.poly([[14, 16], [22, 23], [14, 31], [14, 26], [17, 23], [14, 20]], RED[2]).poly([[21, 16], [29, 23], [21, 31], [21, 26], [24, 23], [21, 20]], GOLD[3]);
    for (const s of [-1, 1]) b.poly([[21 + s * 4, 42], [21 + s * 17, 32], [21 + s * 18, 14], [21 + s * 13, 6], [21 + s * 13, 26]], s < 0 ? LEAF[3] : LEAF[1]).line(21 + s * 15, 12, 21 + s * 12, 34, s < 0 ? LEAF[2] : LEAF[0]);
    b.poly([[12, 41], [21, 34], [30, 41]], LEAF[2]).rect(14, 40, 14, 3, LEAF[1]).outline(INK);
  })]));
  S.campfire = Array.from({ length: 5 }, (_, i) => make(56, 58, (b) => { // 0 is cold, the others burn
    for (const x of [6, 15, 24, 33, 42]) b.ball(x + 4, 52, 6, 5, STONE);
    b.line(12, 50, 40, 39, WOOD[1], 6).line(14, 48, 40, 38, WOOD[3], 2).line(44, 50, 16, 39, WOOD[1], 6).line(42, 48, 16, 38, WOOD[2], 2);
    if (i) { const f = (r, h, o, c) => { const p = []; for (let k = 0; k <= 8; k++) { const u = k / 8, t = Math.sin(u * Math.PI); p.push([28 - r + u * r * 2 + (k % 2 ? 0 : Math.sin(i * 1.6 + k + o) * 2), 44 - h * t * (k % 2 ? 0.62 : 1) * (0.86 + 0.14 * Math.sin(i * 2.3 + k * 1.7 + o))]); } b.poly(p, c); }; f(16, 38, 0, '#ff6a2a'); f(12, 29, 1, '#ffb52e'); f(7, 19, 2, '#fff2a0'); }
    else b.rect(24, 41, 3, 2, '#7a3020').rect(31, 42, 2, 2, '#7a3020');
    b.outline(INK);
  }));
  S.stonearch = [make(170, 160, (b) => {
    const slab = (x, y, w, h, s) => { b.rect(x, y, w, h, (STONE[2])).rect(x, y, w, 3, STONE[4]).rect(x, y, 4, h, STONE[3]).rect(x + w - 5, y, 5, h, STONE[1]).rect(x, y + h - 3, w, 3, STONE[0]); for (let i = 0; i < (w * h) / 60; i++) { const px = x + hash2(i, s) * w, py = y + hash2(i, s, 2) * h; b.over(px, py, STONE[1]).over(px + 1, py, STONE[1]); } };
    for (const [x, s] of [[14, 1], [128, 2]]) { slab(x, 114, 30, 40, s); slab(x + 3, 72, 25, 42, s + 5); slab(x - 1, 36, 29, 36, s + 9); for (let q = 0; q < 9; q++) b.line(x + 14, 86 + q * 0.4, x + 14 + Math.cos(q) * 6, 92 + Math.sin(q) * 6, '#9af4ff'); }
    b.poly([[2, 36], [10, 14], [58, 6], [112, 5], [162, 16], [168, 36], [120, 30], [52, 30]], (x, y) => (y < 10 + Math.abs(x - 85) * 0.1 ? STONE[4] : hash2(x >> 2, y >> 2, 4) > 0.8 ? STONE[1] : y > 28 ? STONE[1] : STONE[2]));
    for (let x = 4; x < 166; x++) { const y = 6 + Math.max(0, Math.abs(x - 85) - 27) * 0.17, n = noise2(x / 9, 1, 5) * 8; for (let q = 0; q < n; q++) b.over(x, y + q, q < 2 ? LEAF[3] : LEAF[2]); if (hash2(x, 3) > 0.86) for (let q = 0; q < hash2(x, 4) * 46; q++) b.px(x + Math.sin(q * 0.3 + x) * 2, y + 20 + q, q % 5 < 2 ? LEAF[3] : LEAF[1]); }
    b.outline(INK);
  })];
  S.trailsign = [make(44, 50, (b) => { b.rect(20, 14, 5, 35, WOOD[1]).rect(20, 14, 1, 35, WOOD[3]).poly([[3, 6], [32, 4], [42, 14], [32, 24], [3, 23]], (x, y) => (hash2(x >> 3, y, 3) > 0.7 ? WOOD[1] : y < 8 ? WOOD[4] : WOOD[3])); b.ellipse(18, 16, 4, 3.4, WOOD[0]); for (const [x, y] of [[12, 12], [16, 9], [21, 9], [25, 12]]) b.ellipse(x, y, 1.7, 2, WOOD[0]); for (let x = 12; x < 34; x++) if (hash2(x, 9) > 0.5) b.px(x, 48, LEAF[2]).px(x, 47, LEAF[3]); b.outline(INK); })];

  // ---- movement
  S.mushroom = [0, 1].map((flat) => make(76, 60, (b) => {
    const y = flat ? 34 : 24, ry = flat ? 14 : 21, rx = flat ? 36 : 31;
    b.poly([[28, y + 4], [48, y + 4], [52, 59], [24, 59]], (x) => (x < 32 ? BONE[3] : x > 44 ? BONE[1] : BONE[2])); for (const x of [30, 36, 42]) b.line(x, y + 8, x + (x - 38) * 0.2, 58, BONE[1]);
    b.ellipse(38, y + 4, rx - 3, 7, '#e8c8a0'); for (let x = -28; x <= 28; x += 4) b.line(38 + x * 0.3, y + 1, 38 + x, y + 6, BONE[1]);
    b.ellipse(38, y, rx, ry, (px, py, u, v) => (v > 0.22 ? undefined : v + u * 0.4 < -0.62 ? RED[3] : u > 0.55 ? RED[1] : RED[2])); for (const [x, q, r] of [[-20, 0.35, 5], [-6, 0.72, 6], [12, 0.6, 5], [24, 0.28, 4], [3, 0.2, 4], [-12, 0.12, 3]]) b.ellipse(38 + x, y - ry * q, r, r * 0.62, '#fff4e0'); b.outline(INK);
  }));
  S.vineTip = [make(34, 40, (b) => { b.ball(17, 12, 6, 7, LEAF); for (const [x, y, k] of [[6, 16, -1], [28, 18, 1], [9, 28, -1], [25, 30, 1], [17, 36, 0]]) b.poly([[17, 12], [x - 4, y - 3], [x + k * 4, y + 4], [x + 3, y - 4]], k < 0 ? LEAF[3] : LEAF[2]); b.outline(INK); })];
  const fluff = (b, cx, cy, r, i) => { b.ellipse(cx, cy, r, r, (x, y, u, v) => (Math.hypot(u, v) > 0.8 && hash2(x, y, i) > 0.62 ? undefined : (x + y) % 3 === 0 || hash2(x >> 1, y >> 1, 3) > 0.7 ? '#ffffff' : v > 0.3 ? '#c4d8e8' : '#e4f0f8')); for (let k = 0; k < 22; k++) { const a = (k / 22) * TAU + i * 0.04; b.line(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, cx + Math.cos(a) * r, cy + Math.sin(a) * r, k % 2 ? '#ffffff' : '#b0c8dc').rect(cx + Math.cos(a) * (r + 1) - 1, cy + Math.sin(a) * (r + 1) - 1, 2, 2, '#ffffff'); } b.ball(cx, cy, 4, 4, WOOD); };
  S.glider = frames(2, 56, 78, (b, i) => { b.line(28, 27, 28 + (i ? 1 : -1), 77, LEAF[2], 3).line(27, 27, 27 + (i ? 1 : -1), 77, LEAF[3]); fluff(b, 28, 27, 24, i); b.outline('#5a7088'); });
  S.vent = [make(96, 26, (b) => { b.poly([[2, 25], [18, 8], [30, 3], [66, 3], [78, 8], [94, 25]], (x, y) => (hash2(x >> 2, y >> 2, 6) > 0.74 ? STONE[1] : y < 7 ? STONE[4] : x < 34 ? STONE[3] : STONE[2])).ellipse(48, 6, 17, 4, '#123a4a').ellipse(48, 7, 13, 2.4, '#5ad0e0').outline(INK); })];
  const STR = ['#103a44', '#1c6a72', '#2ea39c', '#74d8bc', '#d8fce0'];
  /** A tall running bird. run: legs and neck in a gallop. */
  const bird = (b, a, run) => {
    const bob = run ? Math.round(Math.sin(a * 2) * 2) : 0, y = 44 + bob;
    for (const k of [1, 0]) { // the leg behind first
      const p = a + k * Math.PI, s = run ? Math.sin(p) : k ? -0.16 : 0.2, up = run ? Math.max(0, Math.cos(p)) : 0, hx = 44, kx = hx + s * 17 - 2, ky = y + 24 - up * 6, fx = hx + s * 30, fy = 98 - up * 24, c = k ? ['#7a3a10', '#a85a1c'] : ['#c9701c', '#ffb04a'];
      b.line(hx, y + 8, kx, ky, k ? STR[1] : STR[2], 8).line(kx, ky, fx, fy, c[0], 4).line(kx, ky, fx, fy, c[1], 2).line(fx - 3, fy, fx + 9, fy + (up > 0.3 ? 5 : 0), c[0], 3);
    }
    for (let k = 0; k < 5; k++) b.poly([[24, y - 6 + k * 3], [2 + k * 3, y - 24 + k * 9 + bob], [8 + k * 3, y - 14 + k * 8], [28, y + 6]], k % 2 ? RED[2] : GOLD[2]);
    b.ball(42, y, 23, 16, STR).poly([[28, y - 6], [50, y - 2], [40, y + 14], [20, y + 8]], STR[1]).line(24, y + 6, 40, y + 11, STR[3]).line(26, y + 1, 44, y + 6, STR[3]);
    limb(b, 58, y - 4, 72, y - 26 + (run ? 3 : 0), 7, 4.5, STR); b.ball(76, y - 31 + (run ? 3 : 0), 9, 8, STR); const hy = y - 31 + (run ? 3 : 0); b.poly([[83, hy - 3], [97, hy + 1], [83, hy + 5]], GOLD[2]).line(84, hy + 1, 96, hy + 1, GOLD[0]); for (const [o, h] of [[-4, 12], [0, 15], [4, 11]]) b.line(74 + o, hy - 6, 68 + o * 1.4, hy - 6 - h, o ? RED[2] : GOLD[2], 2); eye(b, 78, hy, '#ffffff'); b.rect(34, y - 17, 18, 4, WOOD[2]).rect(34, y - 17, 18, 1, WOOD[4]); b.outline(INK);
  };
  S.strider = frames(6, 104, 104, (b, i, a) => bird(b, a, true)); S.striderIdle = [make(104, 104, (b) => bird(b, 0, false))];
  S.nest = [make(110, 44, (b) => { for (const [x, c] of [[36, '#f4ecd0'], [54, '#e0f0e8'], [71, '#f4ecd0']]) b.ball(x, 16, 9, 12, ['#a89878', c, '#ffffff']); for (let i = 0; i < 90; i++) { const x = 6 + hash2(i, 1) * 90, y = 20 + hash2(i, 2) * 20, e = Math.abs(x - 55) / 55; if (y > 42 - e * 6) continue; b.line(x, y, x + 14 * (hash2(i, 3) - 0.2), y + 6 * (hash2(i, 4) - 0.5), WOOD[1 + (i % 4)], 2); } b.outline(INK); })];

  // ---- hazards
  S.boulder = [make(60, 60, (b) => { const p = []; for (let k = 0; k < 13; k++) { const a = (k / 13) * TAU, r = 25 + hash2(k, 5) * 3; p.push([30 + Math.cos(a) * r, 30 + Math.sin(a) * r]); } b.poly(p, (x, y) => { const v = noise2(x / 9, y / 9, 8) * 0.6 + (60 - x - y + 40) / 160; return Math.abs(noise2(x / 13, y / 11, 9) - 0.5) < 0.022 ? STONE[0] : v > 0.72 ? STONE[4] : v > 0.52 ? STONE[3] : v > 0.34 ? STONE[2] : STONE[1]; }); for (let i = 0; i < 26; i++) { const a = -2.4 + hash2(i, 3), r = 17 + hash2(i, 4) * 9; b.over(30 + Math.cos(a) * r, 30 + Math.sin(a) * r, LEAF[2]).over(31 + Math.cos(a) * r, 30 + Math.sin(a) * r, LEAF[3]); } b.outline(INK); })];
  S.chestnut = [make(44, 44, (b) => { for (let k = 0; k < 18; k++) { const a = (k / 18) * TAU, l = k % 2 ? 20 : 17; b.poly([[22 + Math.cos(a - 0.14) * 11, 22 + Math.sin(a - 0.14) * 11], [22 + Math.cos(a) * l, 22 + Math.sin(a) * l], [22 + Math.cos(a + 0.14) * 11, 22 + Math.sin(a + 0.14) * 11]], k % 3 ? '#a8c84a' : '#d8ec7a'); } b.ball(22, 22, 13, 13, ['#4a6a1c', '#7c9c2c', '#a8c84a', '#e0f08a']).poly([[16, 13], [24, 11], [28, 22], [24, 32], [17, 30], [20, 22]], '#5a2a10').poly([[19, 15], [24, 14], [25, 22], [22, 28]], '#9a5426').outline(INK); })];
  S.clod = [make(24, 24, (b) => { b.ball(12, 12, 9, 8, FUR).rect(6, 7, 3, 3, STONE[3]).rect(14, 13, 4, 3, STONE[2]).rect(10, 4, 2, 4, LEAF[2]).outline(INK); })];
  S.quill = [make(28, 10, (b) => { b.poly([[1, 3], [14, 3], [26, 5], [14, 7], [1, 7]], (x) => (x < 7 ? FUR[1] : x < 14 ? BONE[2] : x < 19 ? FUR[1] : BONE[3])).outline(INK); })];

  // ---- beasts
  S.boar = frames(4, 88, 62, (b, i, a) => {
    legs(b, [24, 30, 52, 58], 40, 18, a, FUR, 5, 4); b.line(10, 28, 4, 34 + (i % 2) * 3, FUR[1], 2).ball(38, 28, 28, 17, FUR);
    for (let k = 0; k < 13; k++) b.poly([[14 + k * 4, 17 - Math.sin(k / 4) * 5], [13 + k * 4, 5 - Math.sin(k / 4) * 5 + (k % 2) * 3], [19 + k * 4, 17 - Math.sin(k / 4) * 5]], k % 2 ? FUR[0] : FUR[1]);
    b.ball(64, 32, 16, 14, FUR).poly([[56, 21], [52, 10], [64, 18]], FUR[1]).ball(77, 37, 8, 7, ['#6a4030', '#a86c54', '#d89c80', '#f4c8ac']).rect(79, 34, 2, 3, INK).rect(82, 37, 2, 3, INK); b.poly([[70, 42], [80, 32], [79, 44], [74, 47]], BONE[3]).poly([[66, 43], [70, 36], [72, 45]], BONE[1]); eye(b, 66, 28, '#ffe23a'); fuzz(b, FUR).outline(INK);
  });
  const HOG = ['#241c2c', '#443450', '#6c5474', '#987c98', '#ccb4c4'];
  const hog = (b, i, a, up) => {
    legs(b, [22, 28, 42, 47], 36, 11, a, ['#3a2a20', '#7c5a40', '#a88058'], 3, 3); const n = up ? 15 : 12;
    for (let k = 0; k < n; k++) { const t = Math.PI + 0.12 + (k / (n - 1)) * (Math.PI - 0.55), l = up ? 27 + (k % 2) * 4 : 19 + (k % 2) * 2, back = up ? 0 : -0.42, c = Math.cos(t), s = Math.sin(t); b.poly([[32 + c * 11 - s * 3, 34 + s * 9 + c * 3], [32 + Math.cos(t + back) * l, 35 + Math.sin(t + back) * l * 0.95], [32 + c * 11 + s * 3, 34 + s * 9 - c * 3]], k % 2 ? BONE[up ? 3 : 1] : HOG[3]); }
    b.ball(32, 33, 18, 13, HOG).ball(51, 37, 9, 8, ['#7c5a40', '#a88058', '#d0a878', '#ecd0a4']).rect(58, 36, 4, 4, INK).ball(47, 28, 4, 4, ['#7c5a40', '#d0a878']); eye(b, 52, 35, up ? '#ff5a4a' : '#ffffff'); b.outline(INK);
  };
  S.quillback = frames(4, 66, 52, (b, i, a) => hog(b, i, a, false)); S.quillbackUp = frames(2, 66, 52, (b, i) => hog(b, i, 0, true));
  const TOAD = ['#26381c', '#44602a', '#6f8f38', '#a8c458', '#e4f09c'];
  S.toad = [make(60, 44, (b) => { b.ball(16, 34, 12, 8, TOAD).ball(44, 36, 9, 6, TOAD).ball(29, 26, 22, 15, TOAD).ellipse(33, 33, 15, 7, '#f0e8b0').ball(37, 13, 6, 6, TOAD).ball(24, 14, 6, 6, TOAD); for (const [x, y] of [[14, 20], [22, 24], [12, 28], [30, 20]]) b.ellipse(x, y, 2.4, 2, TOAD[1]); for (const x of [25, 38]) b.ellipse(x, 12, 4, 4, '#ffd84a').rect(x - 2, 11, 5, 2, INK); b.line(26, 28, 49, 26, TOAD[0]).rect(38, 40, 12, 3, TOAD[2]).rect(8, 40, 14, 3, TOAD[2]).outline(INK); }),
    make(60, 44, (b) => { b.line(20, 26, 6, 36, TOAD[1], 6).line(6, 36, 2, 42, TOAD[2], 4).line(40, 26, 50, 34, TOAD[2], 4).ball(30, 20, 21, 13, TOAD).ellipse(34, 26, 14, 6, '#f0e8b0').ball(42, 9, 6, 6, TOAD).ball(31, 8, 6, 6, TOAD); for (const x of [31, 43]) b.ellipse(x, 7, 4, 4, '#ffd84a').rect(x - 1, 6, 4, 2, INK); b.line(32, 20, 50, 19, TOAD[0]).outline(INK); })];
  S.wasp = frames(3, 72, 56, (b, i) => {
    const w = [-13, 2, 11][i]; for (const [x, o] of [[34, 0], [40, 4]]) b.poly([[x, 24], [x - 20, 12 + w + o], [x - 10, 6 + w * 0.8 + o], [x + 4, 20]], '#e0f8ff').line(x, 24, x - 16, 10 + w + o, '#7cc4d8');
    b.poly([[4, 42], [16, 30], [20, 38]], INK).ball(24, 33, 13, 9, ['#5a3000', '#c97a12', '#ffc52e', '#ffe98a']); for (const x of [15, 22, 29]) b.rect(x, 24, 4, 18, (INK)); b.map((c, x, y) => (x < 38 && y > 22 && Math.hypot((x - 24) / 13, (y - 33) / 9) > 1 && c === 0xff18101a && !(x < 20 && y > 30) ? 0 : c));
    b.ball(41, 27, 8, 8, ['#3a2000', '#8a5210', '#d89a2c']).ball(54, 25, 9, 9, ['#5a3000', '#c97a12', '#ffc52e', '#ffe98a']).ellipse(58, 23, 4, 5, '#7a1424').rect(58, 20, 2, 2, '#ffffff').line(56, 16, 62, 8, INK).line(59, 17, 67, 11, INK).line(40, 34, 36, 44, INK).line(44, 34, 43, 45, INK).line(48, 33, 50, 43, INK).outline(INK);
  });
  const SH = ['#3c2414', '#7a4a20', '#b8783a', '#e8b468', '#ffe6b0'];
  const dome = (b, cx, cy) => { b.ellipse(cx, cy, 22, 20, (x, y, u, v) => (v > 0.12 ? undefined : Math.abs(((x - cx + 40) % 13) - 6 + (((y - cy + 40) % 20) < 10 ? 0 : 6)) < 0.8 || Math.abs(((y - cy + 40) % 10) - 5) < 0.6 ? SH[0] : v + u * 0.5 < -0.5 ? SH[3] : u > 0.45 ? SH[1] : SH[2])).rect(cx - 23, cy + 1, 46, 5, SH[1]).rect(cx - 23, cy + 1, 46, 1, SH[4]); };
  S.shellback = frames(4, 68, 48, (b, i, a) => { const G = ['#28402c', '#4c7048', '#7ca468', '#b8d494']; legs(b, [18, 24, 38, 44], 34, 11, a, G, 3, 5); b.poly([[8, 36], [1, 40], [10, 40]], G[1]).ball(54, 29, 9, 8, G); eye(b, 57, 27); b.line(56, 33, 62, 32, G[0]); dome(b, 31, 30); b.outline(INK); });
  S.shell = [make(52, 34, (b) => { dome(b, 26, 23); b.rect(12, 25, 28, 4, INK).rect(15, 26, 3, 2, '#fff').rect(33, 26, 3, 2, '#fff').rect(5, 29, 42, 3, SH[1]).outline(INK); })];
  const JAW = ['#1c4a28', '#2f7a38', '#58ab42', '#a4dc5c'];
  S.snapper = [0, 1].map((open) => make(56, 50, (b) => {
    const g = open ? 13 : 3; for (const s of [-1, 1]) { b.poly([[6, 25 + s * 2], [14, 25 + s * (g + 9)], [32, 25 + s * (g + 13)], [50, 25 + s * (g + 4)], [44, 25 + s * g * 0.7], [14, 25 + s]], (x, y) => (s < 0 ? (y < 25 - g - 7 ? JAW[3] : JAW[2]) : y > 25 + g + 6 ? JAW[0] : JAW[1])); if (open) b.poly([[12, 25], [44, 25 + s * 8], [30, 25 + s * 13], [16, 25 + s * 8]], s < 0 ? '#d83a5c' : '#a82048'); for (let k = 0; k < 6; k++) b.poly([[17 + k * 5, 25 + s * g * (0.3 + k * 0.1)], [22 + k * 5, 25 + s * g * (0.35 + k * 0.1)], [20 + k * 5, 25 + s * (g * 0.35 + k * 0.8 - 5)]], BONE[3]); }
    for (const [x, y] of [[22, 25 - g - 6], [34, 25 - g - 7]]) b.ellipse(x, y, 2.5, 2, '#f4f0a0'); b.outline(INK);
  }));
  S.pike = frames(2, 80, 40, (b, i) => { const P = ['#1c3a44', '#34645c', '#6c9c6c', '#c8d898', '#f4f8d8'], f = i ? 5 : -5; b.poly([[12, 20], [0, 8 + f], [4, 20], [0, 32 + f]], P[1]).ball(38, 20, 30, 10, P).poly([[60, 14], [79, 18], [79, 21], [60, 27]], (x, y) => (y > 21 ? P[3] : P[2])).poly([[28, 11], [38, 1], [44, 11]], RED[1]).poly([[30, 29], [36, 38], [42, 29]], RED[1]); for (let k = 0; k < 8; k++) b.ellipse(14 + k * 6, 16 + (k % 2) * 4, 2, 1.5, P[3]); for (let k = 0; k < 5; k++) b.rect(64 + k * 3, 21, 1, 3, '#fff'); eye(b, 60, 16, '#ffe23a'); b.outline(INK); });
  S.mole = [0, 1].map((thr) => make(60, 60, (b) => { const M = ['#241c24', '#40343e', '#64525c', '#8c7880', '#b8a8a8'], P = ['#8a4450', '#c87880', '#f0b0ac', '#ffd8cc']; b.ball(30, 36, 18, 22, M).ellipse(32, 44, 10, 11, M[3]).ball(43, 28, 8, 6, P).rect(48, 25, 3, 3, INK).rect(26, 20, 16, 7, INK).rect(28, 21, 6, 5, '#9af4ff').rect(36, 21, 5, 5, '#9af4ff').line(12, 24, 26, 23, INK, 2); for (const s of [0, 1]) { const x = s ? 48 : 12, y = thr && s ? 14 : 38; b.ball(x, y, 7, 6, P); for (let k = 0; k < 3; k++) b.line(x + (s ? 4 : -4), y - 3 + k * 3, x + (s ? 10 : -10), y - 5 + k * 4, BONE[2], 2); } b.outline(INK); }));
  S.mound = [make(64, 22, (b) => { b.poly([[2, 21], [12, 10], [24, 5], [32, 2], [44, 6], [54, 12], [62, 21]], (x, y) => (hash2(x >> 1, y >> 1, 3) > 0.76 ? FUR[3] : y < 9 ? FUR[2] : FUR[1])).rect(18, 9, 4, 3, STONE[3]).rect(41, 13, 5, 3, STONE[2]).outline(INK); })];
  const WOOL = ['#6c6470', '#a8a0a4', '#dcd8d0', '#f8f4e8', '#ffffff'];
  const sheep = (b, a, low) => { legs(b, [22, 28, 46, 52], 44, 17, a, ['#2c2428', '#4c4044', '#6c5c5c'], low ? 1 : 5, 4); for (const [x, y, r] of [[22, 34, 14], [36, 30, 16], [50, 34, 13], [30, 40, 12], [44, 41, 11]]) b.ball(x, y, r, r * 0.86, WOOL); const hx = 66, hy = low ? 40 : 26; b.ball(hx, hy, 11, 10, ['#2c2428', '#4c4044', '#74625e', '#a08c80']).poly([[hx + 6, hy - 4], [hx + 17, hy + 3], [hx + 6, hy + 8]], '#74625e'); eye(b, hx + 5, hy - 2, low ? '#ffe23a' : '#ff5a4a'); for (let i = 0; i < 30; i++) { const t = -1.9 + i * 0.17, r = 13 - i * 0.29; b.ball(hx - 4 + Math.cos(t) * r * -1, hy + 1 + Math.sin(t) * r, 4.4 - i * 0.06, 4.4 - i * 0.06, i % 4 < 1 ? [BONE[0], BONE[1]] : BONE.slice(0, 4)); } b.outline(INK); };
  S.ram = frames(4, 92, 68, (b, i, a) => sheep(b, a, false)); S.ramLow = [make(92, 68, (b) => sheep(b, 0, true))];

  // ---- the great beasts
  const T = ['#1c1420', '#38283a', '#5a4048', '#82605a', '#b48e78'];
  const tusk = (b, i, a, clean) => {
    const bob = Math.round(Math.sin(a) * 2); legs(b, [52, 68, 122, 138], 104, 40, a, T, 12, 13);
    b.ball(92, 70 + bob, 66, 44, T); // the hump, with trees growing on it
    for (let k = 0; k < 22; k++) { const x = 32 + k * 5, y = 70 + bob - Math.sqrt(Math.max(0, 1 - ((x - 92) / 66) ** 2)) * 44; b.poly([[x, y + 8], [x - 5 + (k % 3), y - 9 - (k % 4) * 3], [x + 6, y + 6]], k % 2 ? T[1] : T[2]); }
    for (let i2 = 0; i2 < 130; i2++) { const x = 40 + hash2(i2, 1) * 86, y = 66 + bob - Math.sqrt(Math.max(0, 1 - ((x - 92) / 66) ** 2)) * 44 + hash2(i2, 2) * 15; b.over(x, y, LEAF[1 + (i2 % 3)]).over(x + 1, y, LEAF[1 + (i2 % 3)]).over(x, y + 1, LEAF[1]); }
    for (const [x, h] of [[66, 22], [84, 28], [102, 20]]) { const y = 28 + bob; b.rect(x - 1, y - 6, 3, 10, WOOD[1]); for (let q = 0; q < 3; q++) b.poly([[x - 9 + q * 2, y - 4 - q * 6], [x + 0.5, y - h + 2 - q * 1.5], [x + 10 - q * 2, y - 4 - q * 6]], LEAF[1 + q]); }
    b.ball(152, 82 + bob, 32, 29, T).poly([[136, 60 + bob], [126, 36 + bob], [152, 54 + bob]], T[1]).line(130, 42 + bob, 144, 56 + bob, T[3]).ball(180, 94 + bob, 15, 13, ['#4a2c2c', '#84544c', '#b8887a', '#e0b8a4']).rect(184, 88 + bob, 4, 6, INK).rect(190, 93 + bob, 3, 5, INK);
    for (const [x, y, k, c] of [[156, 104, 0.82, 1], [168, 106, 1, 2]]) b.poly([[x - 4, y + bob], [x + 12 * k, y + 8 * k + bob], [x + 34 * k, y - 6 * k + bob], [x + 38 * k, y - 34 * k + bob], [x + 24 * k, y - 12 * k + bob], [x + 6, y - 9 * k + bob]], (px, py) => (py > y + bob ? BONE[c - 1] : px < x + 14 ? BONE[c] : BONE[c + 1]));
    b.poly([[148, 74 + bob], [166, 78 + bob], [150, 81 + bob]], INK).rect(154, 76 + bob, 5, 3, clean ? '#8dffb0' : CORRUPT).line(144, 70 + bob, 168, 76 + bob, T[0], 3); for (let k = 0; k < 3; k++) b.line(128 + k * 7, 92 + bob, 124 + k * 9, 106 + bob, T[4], 2); fuzz(b, T, 0.6);
    if (!clean) for (const [x, y, l] of [[60, 58, 26], [96, 88, 30], [118, 60, 18], [80, 100, 16]]) { let px = x, py = y; for (let q = 0; q < l; q += 5) { const nx = px + 5, ny = py + (hash2(x, q) - 0.5) * 12; b.line(px, py + bob, nx, ny + bob, CORRUPT, 2); px = nx; py = ny; } }
    b.outline(INK);
  };
  S.tusker = frames(4, 214, 150, (b, i, a) => tusk(b, i, a, false)); S.tuskerFree = frames(4, 214, 150, (b, i, a) => tusk(b, i, a, true));
  // the worm looks to the right; the renderer turns it along its way
  const G = ['#241c28', '#4a3a40', '#7a6058', '#a88c74', '#dcc4a0'];
  const maw = (b, open, clean) => {
    b.ball(44, 56, 40, 38, G); for (let k = 0; k < 5; k++) for (let q = -1.15; q <= 1.15; q += 0.02) b.over(16 + k * 13 + Math.cos(q * 1.4) * 12, 56 + Math.sin(q) * 40, q < 0 ? G[1] : G[0]).over(17 + k * 13 + Math.cos(q * 1.4) * 12, 56 + Math.sin(q) * 40, q < 0 ? G[1] : G[0]);
    const g = open ? 26 : 9; for (const s of [-1, 1]) b.poly([[50, 56 + s * 4], [58, 56 + s * 36], [86, 56 + s * (g + 13)], [108, 56 + s * g], [88, 56 + s * g * 0.7]], (x, y) => (s < 0 ? (y < 56 - g - 6 ? G[4] : G[3]) : y > 56 + g + 5 ? G[1] : G[2]));
    b.poly([[52, 56], [92, 56 - g * 0.72], [84, 56], [92, 56 + g * 0.72]], '#5a1030').poly([[52, 56], [74, 56 - g * 0.4], [72, 56 + g * 0.4]], '#24040c'); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x = 64 + k * 7, y = 56 + s * g * (0.36 + k * 0.1); b.poly([[x, y], [x + 6, y + s * g * 0.08], [x + 3, y - s * (open ? 10 : 6)]], BONE[3 - (k % 2)]); }
    for (const [x, y] of [[58, 27], [70, 32], [48, 25]]) b.ellipse(x, y, 5, 4, INK).ellipse(x + 1, y, 3, 2.4, clean ? '#8dffb0' : CORRUPT).rect(x, y - 1, 2, 1, '#fff'); for (const [x, y, r] of [[18, 40, 7], [12, 60, 6], [22, 78, 7], [34, 24, 6]]) b.ball(x, y, r, r * 0.8, STONE); b.outline(INK);
  };
  S.gravelmaw = [0, 1].map((o) => make(114, 112, (b) => maw(b, o, false))); S.gravelmawFree = [make(114, 112, (b) => maw(b, 0, true))];
  S.gravelbody = [1, 0.86, 0.7, 0.52].map((k) => make(80, 80, (b) => { const r = 36 * k; b.ball(40, 40, r * 0.8, r, G).ring(40, 40, r * 0.55, r * 0.62, G[1]); for (const [a, q] of [[-2, 0.8], [-1.1, 0.86], [2, 0.76]]) b.ball(40 + Math.cos(a) * r * q * 0.8, 40 + Math.sin(a) * r * q, 7 * k, 6 * k, STONE); b.rect(38, 40 - r * 0.3, 4, r * 0.5, CORRUPT).outline(INK); }));
  return Object.assign(S, peakSprites());
}

// ---------------------------------------------------------------- scenery

export const WILD_DECOR = {
  oak: { label: 'Oak', w: 190, h: 210 }, pine: { label: 'Pine', w: 110, h: 220 }, sapling: { label: 'Young tree', w: 70, h: 96 }, bush: { label: 'Bush', w: 78, h: 44 }, fern: { label: 'Fern', w: 64, h: 40 }, blooms: { label: 'Wild flowers', w: 60, h: 34 },
  tallgrass: { label: 'Tall grass', w: 80, h: 46 }, reeds: { label: 'Reeds', w: 60, h: 78 }, stone: { label: 'Boulder', w: 74, h: 50 }, crag: { label: 'Crag', w: 130, h: 150 }, menhir: { label: 'Standing stone', w: 46, h: 104 }, stump: { label: 'Tree stump', w: 66, h: 44 },
  fallenlog: { label: 'Fallen log', w: 140, h: 48 }, toadstools: { label: 'Toadstools', w: 52, h: 36 }, bones: { label: 'Old bones', w: 190, h: 100 }, hive: { label: 'Wasp nest', w: 50, h: 62 }, trunk: { label: 'Giant trunk', w: 130, h: 620 }, canopy: { label: 'Leaf canopy', w: 230, h: 100 }, creepers: { label: 'Hanging creepers', w: 80, h: 110 }, falls: { label: 'Waterfall', w: 96, h: 360 }, ...PEAK_DECOR,
};

/** Paint one wild prop. Anchor is bottom centre, like the city's. Called by paintDecor. */
export function paintWildDecor(b, type, th, r, v) {
  if (type in PEAK_DECOR) return paintPeakDecor(b, type, th, r, v);
  const { w, h } = b, c = w / 2, base = h - 1, F = th.foliage, line = mix(F[0], '#0c0c18', 0.7), leaf = [mix(F[0], line, 0.35), F[0], F[1], F[2]], bark = [mix(th.trim[0], '#0c0c18', 0.35), th.trim[0], mix(th.trim[0], th.trim[1], 0.5), th.trim[1]], R = [mix(th.rock[0], '#0c0c18', 0.3), ...th.rock], snow = th.capStyle === 'snow', white = snow ? th.cap[2] : null, flowers = [th.accent, '#ffffff', th.glow, '#ff9ac0'];
  const crown = (x, y, q, k = 0.82) => { b.ellipse(x, y, q, q * k, (px, py, u, t) => { const n = noise2(px / 5, py / 4, 11 + v) * 0.55, l = 0.62 - u * 0.3 - t * 0.5 + (n - 0.27) * 0.9, d = Math.hypot(u, t); if (d > 0.86 && hash2(px >> 1, py >> 1, v) > 0.55) return undefined; if (white && t < -0.35 + n) return white; return leaf[clamp(Math.floor(l * 3.6), 0, 3)]; }); };
  const trunk = (x0, y0, w0, y1, w1, lean = 0) => { for (let y = y1; y <= y0; y++) { const t = (y - y1) / (y0 - y1), q = w1 + (w0 - w1) * t + Math.max(0, t - 0.85) * w0 * 2.4, x = x0 + lean * (1 - t); for (let k = -Math.round(q); k <= q; k++) { const u = k / q, n = noise2((x + k) / 3, y / 16, 12 + v); b.px(x + k, y, Math.abs(n - 0.5) < 0.06 ? bark[0] : u < -0.35 ? bark[3] : u > 0.4 ? bark[1] : bark[2]); } } };
  switch (type) {
    case 'oak': { const q = r.range(-14, 14); trunk(c, base, 11, h * 0.5, 8, q); for (const [x, y] of [[-46, 0.42], [44, 0.38], [-18, 0.3]]) b.line(c + q * 0.6, h * 0.6, c + x, h * y, bark[2], 6).line(c + q * 0.6, h * 0.6 + 2, c + x, h * y + 2, bark[1], 3); for (const [x, y, s] of [[-54, 0.42, 36], [54, 0.4, 36], [-28, 0.24, 42], [32, 0.22, 42], [0, 0.17, 34], [0, 0.4, 44], [-34, 0.46, 28], [40, 0.5, 24]]) crown(c + x * r.range(0.9, 1.05), h * y, s * r.range(0.9, 1.05)); break; }
    case 'pine': { trunk(c, base, 6, h * 0.2, 3); const n = 6; for (let i = 0; i < n; i++) { const t = i / (n - 1), y1 = h * 0.88 - t * h * 0.66, hw = (1 - t * 0.78) * 50 * r.range(0.9, 1.05), hh = 52 - t * 12; for (let y = 0; y < hh; y++) { const q = (y / hh) ** 1.25 * hw, py = y1 - hh + y; for (let k = -Math.ceil(q); k <= q; k++) { if (y > hh - 7 && hash2((c + k) >> 2, i, 13 + v) > 0.6 - (y - hh + 7) * -0.06) continue; const u = k / (q + 1), n2 = noise2((c + k) / 4, py / 5, 14 + v); b.px(c + k, py, white && y / hh < 0.6 && u < 0.45 && n2 > 0.34 ? (u < 0 ? white : th.cap[1]) : y > hh * 0.84 ? leaf[0] : u < -0.3 && n2 > 0.4 ? leaf[3] : u < 0.2 ? leaf[2] : n2 > 0.62 ? leaf[2] : leaf[1]); } } } break; }
    case 'sapling': trunk(c, base, 3, h * 0.4, 2, 4); for (const [x, y, s] of [[-14, 0.42, 16], [14, 0.4, 16], [2, 0.24, 20]]) crown(c + x, h * y, s); break;
    case 'bush': for (const [x, y, s] of [[-22, 0.66, 15], [22, 0.66, 15], [0, 0.5, 20], [-10, 0.7, 14], [12, 0.72, 13]]) crown(c + x, h * y, s * r.range(0.9, 1.05)); if (v % 2 && !snow) for (let i = 0; i < 12; i++) b.over(c + r.range(-30, 30), h * r.range(0.3, 0.9), th.accent).over(c + r.range(-30, 30), h * r.range(0.3, 0.9), th.accent); b.rect(6, base - 1, w - 12, 2, leaf[0]); break;
    case 'fern': for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.38, l = r.range(26, 36); for (let q = 0; q < l; q++) { const t = q / l, x = c + Math.cos(a) * q, y = base - 2 + Math.sin(a) * q + t * t * 14, s = (1 - t) * 6 + 1; b.px(x, y, leaf[3]); if (q % 3 === 0) b.line(x, y, x - s * 0.7, y + s * 0.6, leaf[i % 2 ? 2 : 1]).line(x, y, x + s * 0.7, y + s * 0.6, leaf[i % 2 ? 2 : 1]); } } break;
    case 'blooms': for (let i = 0; i < 13; i++) { const x = r.range(6, w - 6), l = r.range(10, 27), k = flowers[Math.floor(r.next() * 4)], y = base - l; b.line(x, base, x + 1, y, leaf[1]).line(x, base - l * 0.4, x + 4, base - l * 0.6, leaf[2]); if (i % 3) b.rect(x - 2, y - 1, 6, 3, k).rect(x - 1, y - 2, 4, 5, k).rect(x, y, 2, 1, '#ffd84a'); else b.poly([[x - 2, y + 3], [x - 2, y - 3], [x, y], [x + 1.5, y - 4], [x + 3, y], [x + 5, y - 3], [x + 5, y + 3]], k); } return b;
    case 'tallgrass': for (let i = 0; i < 46; i++) { const x = r.range(4, w - 4), l = r.range(14, 42), s = r.range(-9, 9); for (let q = 0; q < l; q++) { const t = q / l; b.px(x + s * t * t, base - q, t > 0.7 ? th.cap[2] : t > 0.3 ? th.cap[1] : th.cap[0]); } if (l > 32) b.rect(x + s - 1, base - l - 2, 2, 5, th.trim[1]); } return b;
    case 'reeds': for (let i = 0; i < 12; i++) { const x = r.range(8, w - 8), l = r.range(36, 72), s = r.range(-6, 6); for (let q = 0; q < l; q++) b.rect(x + s * (q / l) ** 2, base - q, i % 3 ? 2 : 1, 1, leaf[1 + (i % 3)]); if (i % 3) b.rect(x + s - 1, base - l - 2, 5, 13, '#6b4426').rect(x + s - 1, base - l - 2, 1, 13, '#a87a4a').rect(x + s + 1, base - l - 6, 1, 4, leaf[3]); } return b;
    case 'stone': case 'menhir': case 'crag': {
      const p = type === 'stone' ? [[2, base], [6, h * 0.5], [w * 0.28, h * 0.14], [w * 0.62, 3], [w * 0.88, h * 0.34], [w - 2, base]] : type === 'menhir' ? [[5, base], [8, h * 0.4], [13, 8], [25, 2], [37, 14], [40, h * 0.6], [43, base]] : [[2, base], [14, h * 0.62], [30, h * 0.54], [42, h * 0.2], [58, 4], [76, h * 0.16], [84, h * 0.42], [104, h * 0.5], [116, h * 0.76], [w - 2, base]];
      const q = p.map(([x, y], i) => [x + (i && i < p.length - 1 ? r.range(-4, 4) : 0), y + (i && i < p.length - 1 ? r.range(-2, 5) : 0)]);
      b.poly(q, (x, y) => { const n = noise2(x / 13, y / 11, 15 + v), k = noise2(x / 15 + 4, y / 19, 16 + v); return Math.abs(k - 0.5) < 0.02 ? R[0] : R[clamp(Math.floor((1.02 - (x / w) * 0.55 - (y / h) * 0.3 + (n - 0.5) * 0.7) * 4), 0, 3)]; });
      if (type === 'menhir') for (const [y, k] of [[34, 0], [50, 1], [66, 2]]) { if (k === 0) b.ring(c + 1, y, 5, 7, th.glow); else b.line(c - 6, y, c + 7, y + (k - 1) * 5, th.glow, 2).line(c, y - 5, c, y + 5, th.glow, 2); }
      for (let x = 0; x < w; x++) { let y = 0; while (y < h && !(b.get(x, y) >>> 24)) y++; const t = snow ? 5 + noise2(x / 7, 1, 17) * 8 : noise2(x / 9, 2 + v, 18) * 9 - 3; for (let k = 0; k < t && y + k < h; k++) b.over(x, y + k, snow ? (k < t * 0.7 ? th.cap[2] : th.cap[0]) : k < 1.5 ? th.cap[2] : th.cap[1]); } break;
    }
    case 'stump': trunk(c, base, 17, 12, 17); b.ellipse(c, 12, 18, 7, bark[3]).ring(c, 12, 11, 12, bark[1]).ellipse(c, 12, 9, 3.4, bark[2]).ellipse(c, 12, 4, 1.6, bark[1]); for (const s of [-1, 1]) b.poly([[c + s * 14, h * 0.6], [c + s * 32, base], [c + s * 10, base]], bark[1]); for (let i = 0; i < 14; i++) b.over(c + r.range(-18, 18), r.range(14, 30), leaf[2]); break;
    case 'fallenlog': b.poly([[14, 14], [w - 10, 10], [w - 10, 40], [14, 44]], (x, y) => { const n = noise2(x / 18, y / 3, 19); return Math.abs(n - 0.5) < 0.06 ? bark[0] : y < 20 ? bark[3] : y > 34 ? bark[1] : bark[2]; }).ellipse(15, 29, 9, 15, bark[3]).ellipse(15, 29, 6, 10, bark[1]).ellipse(15, 29, 3, 5, bark[0]).line(92, 14, 102, 0, bark[2], 5); for (let x = 22; x < w - 12; x++) { const t = noise2(x / 8, 3, 20 + v) * 11 - 3; for (let k = 0; k < t; k++) b.over(x, 11 + k, k < 2 ? leaf[3] : leaf[2]); } break;
    case 'toadstools': for (const [x, s, k] of [[13, 0.7, 0], [29, 1, 1], [42, 0.55, 2]]) { const y = base - 24 * s; b.rect(x - 3 * s, y, 6 * s, 24 * s, BONE[2]).rect(x - 3 * s, y, 2, 24 * s, BONE[3]).ellipse(x, y + 2, 11 * s, 11 * s, (px, py, u, t) => (t > 0.1 ? undefined : (px * 3 + py * 5) % 11 < 2 ? '#fff4e0' : u > 0.4 ? mix(th.accent, '#30101c', 0.35) : th.accent)); } break;
    case 'bones': for (let i = 0; i < 6; i++) { const x = 44 + i * 22, l = 82 - Math.abs(i - 2) * 13; for (let q = 0; q < 50; q++) { const t = q / 50; b.rect(x + Math.sin(t * 2.4) * 17, base - t * l, 5 - t * 3, 3, t > 0.5 ? BONE[3] : BONE[2]); } } for (let x = 34; x < w - 14; x += 10) b.ball(x, base - 3, 6, 5, BONE); b.ball(28, base - 20, 18, 16, BONE).poly([[24, base - 24], [2, base - 14], [2, base - 5], [26, base - 3]], (x, y) => (y < base - 12 ? BONE[3] : BONE[2])).poly([[34, base - 34], [22, base - 52], [42, base - 34]], BONE[2]).ellipse(26, base - 23, 5, 5, line).rect(5, base - 12, 3, 2, line); for (let k = 0; k < 5; k++) b.rect(4 + k * 5, base - 5, 3, 5, BONE[k % 2 ? 1 : 3]); break;
    case 'hive': for (let i = 0; i < 6; i++) { const y = 8 + i * 9, q = [12, 19, 23, 22, 17, 10][i]; b.ball(c, y, q, 7, ['#6a4a1c', '#b8883c', '#e4bc6c', '#fff0b0']); } b.ellipse(c, 38, 6, 6, INK); break;
    case 'trunk': for (let y = 0; y < h; y++) { const q = 44 + Math.max(0, (y - h + 70) / 70) ** 2 * 18; for (let k = -Math.round(q); k <= q; k++) { const u = k / q, n = noise2((c + k) / 7, y / 44, 21 + v) * 0.65 + noise2((c + k) / 3, y / 17, 22) * 0.35; b.px(c + k, y, Math.abs(n - 0.5) < 0.035 ? bark[0] : u > 0.62 || u < -0.93 ? bark[0] : u < -0.4 ? bark[3] : u > 0.25 ? bark[1] : bark[2]); } } for (let i = 0; i < 5; i++) { const y = r.range(60, h - 90); b.ellipse(c + r.range(-20, 14), y, 9, 13, bark[0]).ellipse(c + r.range(-20, 14), y + 2, 5, 8, bark[1]); } for (let i = 0; i < 260; i++) { const y = r.range(0, h), x = c - r.range(26, 44); b.over(x, y, leaf[2]).over(x + 1, y, leaf[3]).over(x, y + 1, leaf[1]); } return b.outline(line);
    case 'canopy': for (const [x, y, s] of [[-78, 0.55, 34], [78, 0.55, 34], [-40, 0.4, 42], [40, 0.4, 42], [0, 0.42, 48], [-60, 0.7, 26], [58, 0.72, 26], [0, 0.72, 30]]) crown(c + x, h * y, s * r.range(0.9, 1.05), 0.72); break;
    case 'creepers': for (let i = 0; i < 7; i++) { const x = 8 + i * 11 + r.range(-3, 3), l = r.range(40, 104); for (let q = 0; q < l; q++) { const o = Math.sin(q * 0.09 + i) * 3; b.px(x + o, q, leaf[1]); if (q % 7 === 2) b.rect(x + o - 4, q, 4, 3, leaf[2]).rect(x + o + 1, q + 3, 4, 3, leaf[3]); } if (i % 2) b.rect(x + Math.sin(l * 0.09 + i) * 3 - 2, l, 5, 4, th.accent); } return b;
    case 'falls': for (let y = 0; y < h; y++) for (let x = 8; x < w - 8; x++) { const n = noise2(x / 4, y / 60, 23 + v) * 0.7 + noise2(x / 2, y / 24, 24) * 0.3, e = Math.min(x - 8, w - 9 - x); if (e < 4 && hash2(x, y >> 3, 25) > 0.5) continue; b.px(x, y, n > 0.66 ? '#ffffff' : n > 0.5 ? '#c8f0fc' : n > 0.36 ? '#88d0ec' : '#58a8d4'); } for (let i = 0; i < 50; i++) b.ball(r.range(4, w - 4), h - r.range(2, 18), r.range(3, 9), r.range(2, 6), ['#b8e4f4', '#ffffff']); return b;
  }
  return b.outline(line);
}
