// All generated sprites: enemies, gadgets, pickups and scenery. DOM-free.
// Characters face right; the renderer flips them.

import { PixelBuffer, C, mix, bayer } from '../core/pixels.js';
import { plotText } from '../core/font.js';
import { Rng, hash2, TAU, clamp } from '../core/math.js';
import { wildSprites, WILD_DECOR, paintWildDecor } from './wild-sprites.js';

const INK = '#0b0818';
const IRON = ['#15102a', '#2a2347', '#473e74', '#7269ab', '#b3add9'];
const STEEL = ['#232a3a', '#465368', '#7c8ca1', '#b9c7d6', '#f1f7fb'];
const RED = ['#5a0a18', '#b3182a', '#ff3b3b', '#ff9a7a', '#fff0d8'];
const GOLD = ['#6b3a08', '#c97a12', '#ffc52e', '#ffe98a', '#fffbe0'];
const CYAN = ['#083a55', '#0e7fa6', '#22d3ee', '#9af4ff', '#ffffff'];
const AMBER = ['#5a2a04', '#b35f0a', '#ffa92e', '#ffdc7a', '#fffbe0'];
const VIO = ['#1a0630', '#4a1580', '#9a2fe0', '#e07bff', '#ffe0ff'];

const make = (w, h, fn) => { const b = new PixelBuffer(w, h); fn(b); return b; };
const frames = (n, w, h, fn) => Array.from({ length: n }, (_, i) => make(w, h, (b) => fn(b, i, i / n)));
const eye = (b, x, y, r = 3) => { b.ellipse(x, y, r + 1, r + 1, INK).ball(x, y, r, r, RED).px(x - 1, y - 1, '#ffffff'); };

/** Shift rows and leave coloured fringes: what corruption does to a picture. */
export function glitch(src, amount, seed = 1) {
  const pad = 10, b = new PixelBuffer(src.w + pad * 2, src.h);
  for (let y = 0; y < src.h; y++) {
    const band = Math.floor(y / 3), on = hash2(band, seed, 5) < amount * 0.55, o = on ? Math.round((hash2(band, seed, 6) - 0.5) * 18 * amount) : 0;
    if (on) for (let x = 0; x < src.w; x++) if (src.u32[y * src.w + x] >>> 24) { b.px(x + pad + o - 2, y, '#41f0ff'); b.px(x + pad + o + 2, y, '#ff3df0'); }
    for (let x = 0; x < src.w; x++) { const c = src.u32[y * src.w + x]; if (!(c >>> 24)) continue; b.px(x + pad + o, y, hash2(x >> 2, y >> 2, seed) < amount * 0.13 ? (hash2(x >> 2, y >> 2, seed + 1) > 0.6 ? '#ff3df0' : '#0b0616') : c); }
  }
  b.pad = pad;
  return b;
}

export function buildSprites() {
  const S = {};

  // ---- pickups
  S.volt = frames(8, 20, 22, (b, i) => {
    const k = Math.cos((i / 8) * TAU), w = Math.max(0.16, Math.abs(k)), X = (x) => 10 + (x - 10) * w;
    b.poly([[X(12), 2], [X(4), 12], [X(9.5), 12], [X(7), 20], [X(16), 9], [X(10.5), 9], [X(14.5), 2]], k > 0 ? GOLD[2] : GOLD[1]);
    if (w > 0.4) b.line(X(12), 3, X(6), 11, GOLD[4]);
    b.outline('#5a2c00');
  });
  S.capsule = Object.fromEntries(['volts', 'shield', 'overdrive'].map((item) => [item, frames(2, 38, 42, (b, i) => {
    b.rect(5, 32, 28, 8, STEEL[1]).rect(5, 32, 28, 2, STEEL[3]).rect(8, 36, 22, 2, i ? '#22d3ee' : '#0e7fa6').rect(9, 2, 20, 4, STEEL[2]).rect(9, 2, 20, 1, STEEL[4]);
    b.ellipse(19, 19, 15, 15, (x, y, u, v) => mix('#12304a', '#8fe8ff', clamp(0.25 - u * 0.25 - v * 0.4 + (Math.hypot(u, v) > 0.86 ? 0.35 : 0), 0, 0.8)));
    if (item === 'volts') b.poly([[21, 9], [13, 20], [18, 20], [16, 29], [25, 17], [20, 17], [24, 9]], GOLD[2]).line(20, 10, 15, 18, GOLD[4]);
    if (item === 'shield') b.poly([[19, 9], [27, 12], [26, 21], [19, 28], [12, 21], [11, 12]], CYAN[2]).poly([[19, 12], [24, 14], [23, 20], [19, 25]], CYAN[3]);
    if (item === 'overdrive') { b.poly([[12, 11], [20, 19], [12, 27], [12, 22], [15, 19], [12, 16]], RED[2]); b.poly([[19, 11], [27, 19], [19, 27], [19, 22], [22, 19], [19, 16]], GOLD[2]); }
    b.rect(11, 9, 3, 6, '#ffffff').outline(INK);
  })]));
  S.checkpoint = frames(2, 40, 78, (b, i) => {
    b.rect(12, 70, 16, 6, STEEL[1]).rect(12, 70, 16, 1, STEEL[3]).rect(18, 24, 4, 46, STEEL[2]).rect(18, 24, 1, 46, STEEL[4]).rect(21, 24, 1, 46, STEEL[1]);
    b.ball(20, 14, 11, 11, i ? ['#0d5c3a', '#1fc46a', '#8dffb0', '#ffffff'] : ['#3a0a18', '#8f1c30', '#ff5a5a', '#ffd0c0']).rect(8, 22, 24, 3, STEEL[2]).rect(10, 25, 20, 2, STEEL[1]);
    b.poly([[20, 6], [15, 15], [19, 15], [17, 21], [25, 12], [21, 12], [23, 6]], i ? '#ffffff' : '#5a1020').outline(INK);
  });
  S.goal = frames(4, 130, 144, (b, i) => {
    for (const x of [6, 106]) { b.rect(x, 30, 18, 108, STEEL[1]).rect(x, 30, 4, 108, STEEL[3]).rect(x + 13, 30, 5, 108, STEEL[0]).rect(x - 4, 134, 26, 8, STEEL[2]).rect(x - 4, 134, 26, 1, STEEL[4]); for (let y = 40; y < 130; y += 12) b.rect(x + 6, y, 6, 6, (y / 12 + i) % 4 < 1 ? '#ffffff' : '#0e7fa6'); }
    b.poly([[2, 32], [22, 8], [108, 8], [128, 32]], (x, y) => (y < 11 ? STEEL[4] : y > 27 ? STEEL[0] : STEEL[2])); b.rect(32, 13, 66, 14, INK); plotText(b, 'SKY GATE', 42, 17, i % 2 ? '#22d3ee' : '#9af4ff'); b.outline(INK);
  });
  S.sign = [make(40, 48, (b) => { b.rect(18, 26, 4, 20, STEEL[1]).rect(18, 26, 1, 20, STEEL[3]).rect(2, 4, 36, 23, STEEL[1]).rect(4, 6, 32, 19, '#0e2f45').rect(2, 4, 36, 1, STEEL[4]); plotText(b, 'I', 18, 12, '#9af4ff'); b.rect(8, 10, 7, 2, '#22d3ee').rect(8, 14, 5, 2, '#22d3ee').rect(8, 18, 7, 2, '#22d3ee').rect(26, 10, 6, 2, '#22d3ee').rect(28, 14, 4, 2, '#22d3ee').rect(26, 18, 6, 2, '#22d3ee').outline(INK); })];

  // ---- gadgets
  S.spring = [0, 1].map((up) => make(40, 40, (b) => {
    const y = up ? 6 : 22; b.rect(6, 33, 28, 6, STEEL[1]).rect(6, 33, 28, 1, STEEL[3]);
    for (let q = y + 6, k = 0; q < 33; q += up ? 5 : 3, k++) b.line(12, q, 28, q + (up ? 3 : 1), k % 2 ? STEEL[3] : STEEL[2], 2);
    b.rect(4, y, 32, 7, RED[2]).rect(4, y, 32, 2, RED[3]).rect(4, y + 5, 32, 2, RED[1]).poly([[20, y + 1], [26, y + 5], [14, y + 5]], '#fff6d0').outline(INK);
  }));
  S.booster = frames(4, 62, 16, (b, i) => {
    b.poly([[4, 13], [9, 5], [53, 5], [58, 13]], STEEL[1]).rect(9, 5, 45, 1, STEEL[4]);
    for (let k = 0; k < 4; k++) { const x = 12 + k * 11, on = k === i || k === (i + 3) % 4, c = on ? (k === i ? '#ffffff' : GOLD[2]) : GOLD[1]; b.poly([[x, 6], [x + 5, 6], [x + 9, 9.5], [x + 5, 13], [x, 13], [x + 4, 9.5]], c); }
    b.outline(INK);
  });
  S.fan = frames(3, 72, 22, (b, i) => { b.rect(2, 8, 68, 12, STEEL[1]).rect(2, 8, 68, 2, STEEL[3]).rect(6, 12, 60, 5, INK); const w = [54, 34, 12][i]; b.rect(36 - w / 2, 4, w, 3, STEEL[3]).rect(34, 3, 4, 6, STEEL[2]); for (let k = 0; k < 6; k++) b.rect(9 + k * 10, 13, 5, 3, '#0e7fa6'); b.outline(INK); });
  S.board = [make(70, 18, (b) => { b.poly([[3, 6], [12, 3], [58, 3], [67, 6], [60, 11], [10, 11]], (x, y) => (y < 5 ? '#7ff5e4' : y < 8 ? '#25c9b8' : '#128a86')).rect(16, 11, 8, 3, STEEL[1]).rect(46, 11, 8, 3, STEEL[1]).outline(INK); })];
  // points up; the renderer turns it
  S.cannon = [make(54, 74, (b) => {
    b.poly([[13, 14], [41, 14], [44, 52], [36, 64], [18, 64], [10, 52]], (x) => (x < 18 ? STEEL[3] : x < 24 ? STEEL[4] : x < 34 ? STEEL[2] : STEEL[1]));
    for (const y of [22, 44]) b.rect(10, y, 34, 6, GOLD[1]).rect(10, y, 34, 1, GOLD[3]).rect(10, y + 5, 34, 1, GOLD[0]);
    b.poly([[8, 4], [46, 4], [43, 15], [11, 15]], (x, y) => (y < 6 ? RED[3] : x > 36 ? RED[1] : RED[2])).rect(14, 5, 26, 3, INK).poly([[27, 30], [33, 38], [21, 38]], '#ffffff').outline(INK);
  })];
  S.cannonBase = [make(60, 34, (b) => { b.poly([[4, 32], [14, 8], [46, 8], [56, 32]], (x, y) => (y < 10 ? STEEL[3] : x < 22 ? STEEL[2] : STEEL[1])).ball(30, 12, 11, 11, STEEL).ball(30, 12, 5, 5, GOLD).rect(8, 27, 44, 3, CYAN[1]).rect(8, 27, 44, 1, CYAN[3]).outline(INK); })];
  S.bumper = [0, 1].map((on) => make(52, 52, (b) => {
    b.ball(26, 26, 23, 23, STEEL).ellipse(26, 26, 18, 18, on ? '#ffffff' : RED[1]).ball(26, 26, 16, 16, on ? ['#ff9a7a', '#ffc52e', '#ffe98a', '#ffffff'] : RED);
    const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 4.5 : 10; p.push([26.5 + Math.cos(a) * r, 26.5 + Math.sin(a) * r]); } b.poly(p, on ? RED[2] : GOLD[3]); b.outline(INK);
  }));
  S.board_end = [make(50, 90, (b) => { b.rect(4, 82, 42, 6, STEEL[1]).rect(4, 82, 42, 1, STEEL[4]).rect(8, 14, 5, 68, STEEL[2]).rect(37, 14, 5, 68, STEEL[2]).rect(4, 6, 42, 9, STEEL[1]).rect(4, 6, 42, 1, STEEL[4]); plotText(b, 'RETURN', 8, 7, '#7ff5e4'); b.poly([[17, 40], [33, 40], [25, 54]], '#25c9b8').rect(22, 26, 6, 14, '#25c9b8').outline(INK); })];

  // ---- enemies
  S.skitter = frames(4, 48, 36, (b, i) => {
    for (let k = 0; k < 3; k++) { const a = Math.sin(((i / 4) + k / 3) * TAU), x = 13 + k * 10; b.line(x, 22, x - 3 + a * 3, 27, IRON[2], 2).line(x - 3 + a * 3, 27, x - 1 + a * 5, 32 - Math.max(0, Math.cos(((i / 4) + k / 3) * TAU)) * 3, IRON[3], 2); }
    b.ball(22, 17, 18, 12, IRON).rect(4, 21, 36, 4, IRON[1]).rect(4, 21, 36, 1, '#ff9a3a');
    b.line(15, 6, 13, 20, IRON[0]).line(26, 6, 27, 20, IRON[0]).rect(8, 14, 3, 2, '#ff9a3a').rect(19, 9, 4, 2, IRON[4]);
    b.ball(38, 18, 7, 7, IRON).line(40, 11, 45, 6, IRON[3]).px(45, 5, RED[2]).px(46, 5, RED[2]); eye(b, 40, 18, 3); b.outline(INK);
  });
  S.urchin = frames(4, 52, 40, (b, i) => {
    for (let k = 0; k < 7; k++) { const a = Math.PI + (k / 6) * Math.PI, c = Math.cos(a), s = Math.sin(a), n = [-s, c]; b.poly([[24 + c * 12 + n[0] * 4, 25 + s * 10 + n[1] * 4], [24 + c * 25, 25 + s * 22], [24 + c * 12 - n[0] * 4, 25 + s * 10 - n[1] * 4]], k % 2 ? STEEL[3] : STEEL[4]); }
    b.ball(24, 25, 17, 13, ['#2a0f12', '#5c1f1c', '#a33a22', '#ee7a34', '#ffc06a']).rect(5, 27, 38, 6, IRON[1]).rect(5, 27, 38, 1, IRON[4]);
    for (let k = 0; k < 4; k++) { const x = 9 + k * 10; b.ball(x, 34, 4.5, 4.5, STEEL); const a = (i / 4) * (TAU / 4) + k; b.line(x, 34, x + Math.cos(a) * 3, 34 + Math.sin(a) * 3, INK); }
    b.rect(30, 20, 12, 5, INK).rect(33, 21, 3, 3, GOLD[2]).rect(38, 21, 3, 3, GOLD[2]).outline(INK);
  });
  S.gazer = frames(3, 52, 48, (b, i) => {
    const w = [0, 2, 1][i]; for (const s of [-1, 1]) b.poly([[26 + s * 14, 16], [26 + s * 25, 10 - w], [26 + s * 23, 22], [26 + s * 14, 26]], s < 0 ? IRON[3] : IRON[2]);
    b.poly([[21, 36], [31, 36], [28 + (i % 2), 43 + w], [24, 43 + w]], i ? '#ffb23a' : '#ff6a2a').rect(18, 32, 16, 5, IRON[1]).ball(26, 21, 16, 16, IRON).ring(26, 21, 11, 13, IRON[0]).ellipse(26, 21, 11, 11, '#f3e8ff').rect(24, 1, 3, 5, IRON[3]).rect(23, 1, 5, 2, RED[2]).outline(INK);
  });
  S.bat = frames(4, 72, 48, (b, i) => {
    const f = [-15, -4, 11, 0][i], c = '#140f22', e = '#4a3a78';
    for (const s of [-1, 1]) { const X = (x) => 36 + s * x; b.poly([[X(4), 22], [X(15), 15 + f * 0.6], [X(33), 20 + f], [X(28), 27 + f * 0.8], [X(23), 24 + f * 0.7], [X(18), 31 + f * 0.4], [X(12), 27], [X(6), 32]], c); b.line(X(4), 22, X(15), 15 + f * 0.6, e).line(X(15), 15 + f * 0.6, X(33), 20 + f, e); b.poly([[X(3), 15], [X(8), 4], [X(9), 17]], c); }
    b.ball(36, 23, 9, 11, ['#0b0716', '#1b1430', '#33265a', '#5a489a']); b.poly([[29, 18], [35, 21], [35, 23], [30, 22]], '#ffffff').poly([[43, 18], [37, 21], [37, 23], [42, 22]], '#ffffff').px(33, 21, RED[2]).px(39, 21, RED[2]).px(32, 21, RED[2]).px(40, 21, RED[2]);
    b.poly([[33, 29], [34, 29], [33.5, 33]], '#fff').poly([[38, 29], [39.5, 29], [39, 33]], '#fff').outline(mix(c, '#7a5cff', 0.35));
  });
  S.turret = [make(44, 32, (b) => { b.poly([[4, 30], [10, 18], [34, 18], [40, 30]], (x, y) => (y < 20 ? STEEL[3] : x < 16 ? STEEL[2] : STEEL[1])).ball(22, 17, 12, 12, IRON).rect(8, 25, 28, 2, '#ff9a3a').outline(INK); })];
  S.barrel = [make(30, 14, (b) => { b.rect(4, 3, 20, 8, STEEL[2]).rect(4, 3, 20, 2, STEEL[4]).rect(4, 9, 20, 2, STEEL[1]).rect(22, 1, 6, 12, STEEL[1]).rect(22, 1, 6, 2, STEEL[3]).rect(26, 5, 2, 4, RED[2]).outline(INK); })];
  S.wraith = frames(4, 60, 68, (b, i) => {
    const sway = [0, 2, 0, -2][i], p = [[30, 6], [41, 14], [44, 30], [47, 44]]; for (let k = 0; k <= 8; k++) p.push([47 - k * 4.3, (k % 2 ? 50 : 62) + ((k + i) % 3) * 2 + sway * 0.5]); p.push([14, 40], [16, 28], [19, 14]);
    b.poly(p, (x, y) => (x < 26 && y < 40 ? VIO[1] : (y + i * 2) % 9 === 0 ? VIO[2] : (x + y) % 2 && y > 40 ? VIO[1] : VIO[0]));
    b.poly([[22, 18], [30, 12], [39, 18], [38, 30], [30, 34], [22, 30]], '#05030c').poly([[25, 20], [30, 24], [25, 25]], '#ff3df0').poly([[37, 20], [32, 24], [37, 25]], '#ff3df0').px(27, 23, '#fff').px(35, 23, '#fff');
    b.poly([[45, 30], [56, 36 + sway], [53, 41 + sway], [44, 38]], VIO[1]).poly([[15, 30], [4, 37 - sway], [7, 42 - sway], [16, 38]], VIO[1]).outline('#ff3df0');
  }).map((b, i) => glitch(b, 0.4, i + 3));
  S.warden = frames(2, 172, 140, (b, i) => {
    const c = 86; // horned, winged machine: the black armoured shape from the red-sky cover
    for (const s of [-1, 1]) { const X = (x) => c + s * x; b.poly([[X(28), 44], [X(60), 14 + i * 3], [X(84), 34 + i * 4], [X(70), 46 + i * 3], [X(76), 66], [X(56), 64], [X(54), 86], [X(32), 78]], (x, y) => (y < 34 ? IRON[2] : (x + y) % 11 < 1 ? IRON[3] : IRON[0])); b.line(X(28), 44, X(60), 14 + i * 3, IRON[4]).line(X(60), 14 + i * 3, X(84), 34 + i * 4, IRON[4]); b.poly([[X(14), 28], [X(24), 0], [X(32), 34]], IRON[1]).line(X(16), 26, X(24), 1, IRON[4]); b.poly([[X(20), 92], [X(34), 98], [X(28), 120], [X(16), 128], [X(12), 100]], (x) => (s * (x - c) > 24 ? IRON[2] : IRON[1])).rect(Math.min(X(14), X(26)), 118, 12, 4, '#ff9a3a'); }
    b.ball(c, 62, 42, 42, IRON).ring(c, 62, 30, 34, IRON[0]).ring(c, 62, 28, 30, '#ff9a3a').ellipse(c, 62, 28, 28, '#0a0616').rect(c - 40, 92, 80, 6, IRON[1]).rect(c - 40, 92, 80, 1, IRON[4]); for (let k = 0; k < 7; k++) b.rect(c - 34 + k * 11, 94, 5, 3, k % 2 ? RED[2] : RED[1]);
    b.line(c - 30, 30, c - 16, 46, IRON[4]).line(c + 30, 30, c + 16, 46, IRON[2]).outline(INK);
  });
  S.wardenEye = [make(40, 40, (b) => { b.ball(20, 20, 17, 17, ['#7a0a20', '#ff2a3a', '#ff7a4a', '#ffe6a0', '#ffffff'], 0, 0).ellipse(20, 20, 4, 12, '#24040c').rect(13, 12, 4, 4, '#fff'); })];
  // a kite-shaped machine that rides the wind
  S.ray = frames(4, 84, 46, (b, i) => {
    const f = [-9, -2, 7, -2][i];
    b.poly([[8, 22], [30, 15], [22, 6 + f], [46, 14], [70, 18], [78, 23], [68, 28], [40, 32]], (x, y) => (y < 17 ? IRON[3] : IRON[2])).poly([[26, 24], [20, 34 - f], [44, 31], [56, 26]], IRON[1]);
    b.poly([[2, 21], [26, 20], [26, 25]], IRON[2]).ball(56, 22, 17, 8, ['#1b2a4a', '#2f4f7c', '#5b8fc0', '#a9dcf0']).rect(38, 27, 26, 2, GOLD[2]); for (let k = 0; k < 4; k++) b.rect(40 + k * 6, 27, 2, 2, INK);
    b.line(22, 6 + f, 46, 14, IRON[4]).poly([[62, 17], [71, 20], [64, 23]], INK).rect(65, 19, 3, 2, RED[2]).outline(INK);
  });
  const knight = (b, i, low) => {
    const s = Math.round(Math.sin((i / 4) * TAU) * 3);
    for (const [x, q] of [[24, s], [36, -s]]) b.rect(x, 44, 5, 8, IRON[2]).rect(x + (q > 0 ? 2 : 0), 52 - Math.max(0, q), 9, 5, IRON[1]).rect(x + (q > 0 ? 2 : 0), 52 - Math.max(0, q), 9, 1, IRON[4]);
    b.poly([[18, 22], [22, 46], [42, 46], [46, 22]], (x) => (x < 26 ? IRON[3] : x < 38 ? IRON[2] : IRON[1])).rect(18, 38, 28, 3, GOLD[1]).ball(32, 15, 11, 11, IRON).poly([[24, 5], [14, 1], [18, 12]], RED[1]).poly([[24, 5], [14, 1], [26, 9]], RED[2]);
    b.rect(30, 12, 13, 5, INK).rect(35, 13, 6, 3, low ? GOLD[2] : RED[2]);
    if (low) { b.line(36, 34, 62, 52, STEEL[3], 3).poly([[44, 40], [58, 40], [60, 56], [50, 60], [42, 54]], (x) => (x < 50 ? CYAN[2] : CYAN[1])); }
    else { b.rect(34, 33, 36, 4, STEEL[3]).rect(34, 33, 36, 1, STEEL[4]).poly([[68, 30], [82, 35], [68, 40]], STEEL[4]); b.poly([[46, 14], [58, 18], [60, 38], [52, 54], [46, 50]], (x, y) => (x < 49 ? CYAN[3] : y < 20 ? CYAN[3] : CYAN[1])).line(53, 20, 53, 48, CYAN[3]).line(48, 32, 59, 32, CYAN[3]); }
    b.outline(INK);
  };
  S.lancer = frames(4, 86, 62, (b, i) => knight(b, i, false)); S.lancerLow = [make(86, 62, (b) => knight(b, 0, true))];
  // half storm bird, half turbine
  S.tempest = frames(4, 210, 146, (b, i) => {
    const c = 105, f = [0, 5, 9, 5][i], N = ['#0d1424', '#1d2b48', '#34507c', '#5f8ec0', '#b9e2f6'];
    for (const s of [-1, 1]) { const X = (x) => c + s * x; for (let k = 0; k < 5; k++) b.poly([[X(30), 52 + k * 7], [X(62 + k * 3), 22 + k * 13 + f], [X(100 - k * 7), 26 + k * 19 + f * 1.5], [X(60 - k * 2), 44 + k * 12 + f]], (x, y) => (Math.abs(x - c) > 88 - k * 7 ? GOLD[2] : (x + y) % 9 < 1 ? N[3] : k % 2 ? N[2] : N[1])); b.line(X(28), 50, X(62), 21 + f, N[4], 2).line(X(62), 21 + f, X(100), 26 + f * 1.5, N[4]); b.poly([[X(12), 24], [X(18), 2], [X(28), 30]], N[2]).line(X(14), 22, X(18), 3, N[4]); }
    b.poly([[c - 16, 100], [c, 142], [c + 16, 100]], (x) => (x < c ? N[2] : N[1])).poly([[c - 30, 96], [c - 24, 126], [c - 10, 104]], N[1]).poly([[c + 30, 96], [c + 24, 126], [c + 10, 104]], N[1]);
    b.ball(c, 66, 41, 41, N).ring(c, 66, 31, 35, INK).ring(c, 66, 29, 31, GOLD[2]).ellipse(c, 66, 29, 29, '#08101e');
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + (i / 4) * (TAU / 6); b.poly([[c + Math.cos(a) * 8, 66 + Math.sin(a) * 8], [c + Math.cos(a) * 28, 66 + Math.sin(a) * 28], [c + Math.cos(a + 0.42) * 28, 66 + Math.sin(a + 0.42) * 28]], k % 2 ? N[3] : N[2]); }
    b.poly([[c - 12, 104], [c, 122], [c + 12, 104], [c, 98]], GOLD[2]).poly([[c, 98], [c + 12, 104], [c, 122]], GOLD[1]).outline(INK);
  });
  S.tempestEye = [make(30, 30, (b) => { b.ball(15, 15, 12, 12, ['#6a3a00', '#ffb52e', '#ffe98a', '#ffffff'], 0, 0).ellipse(15, 15, 3, 9, '#1a0c02').rect(10, 9, 3, 3, '#fff'); })];
  // a ring seen from the side; it throws upward here and the renderer turns it. [far half, near half]
  S.hoop = [0, 1].map((near) => frames(4, 76, 40, (b, i) => {
    for (let y = 0; y < 40; y++) for (let x = 0; x < 76; x++) {
      const u = (x - 37.5) / 34, v = (y - 19.5) / 12, d = Math.hypot(u, v); if ((v >= 0) !== !!near || d > 1.06 || d < 0.74) continue;
      const a = Math.atan2(v, u), lamp = Math.floor((a + Math.PI) / (TAU / 16)); b.px(x, y, d > 0.98 ? CYAN[1] : d < 0.8 ? CYAN[0] : (lamp + i) % 4 === 0 ? '#ffffff' : (lamp + i) % 4 === 1 ? GOLD[3] : near ? CYAN[3] : CYAN[2]);
    }
    b.outline(INK);
  }));
  // a gate that faces right
  S.portal = [CYAN, AMBER].map((P) => frames(6, 56, 108, (b, i) => {
    for (let y = 0; y < 108; y++) for (let x = 0; x < 56; x++) {
      const u = (x - 27.5) / 22, v = (y - 53.5) / 48, d = Math.hypot(u, v); if (d > 1.08) continue;
      const a = Math.atan2(v, u), swirl = Math.sin(a * 3 + d * 9 - (i / 6) * TAU);
      b.px(x, y, d > 1 ? STEEL[1] : d > 0.9 ? (Math.floor((a + 4) * 6 + i) % 3 ? STEEL[3] : P[3]) : d > 0.84 ? P[4] : swirl > 0.55 ? P[3] : swirl > -0.2 ? P[2] : swirl > -0.7 ? P[1] : P[0]);
    }
    for (const y of [2, 100]) b.rect(17, y, 22, 7, STEEL[1]).rect(17, y, 22, 2, STEEL[4]).rect(25, y + 3, 6, 3, P[2]);
    b.outline(INK);
  }));
  S.flipEnd = [0, 1].map((up) => make(44, 18, (b) => { b.poly([[2, 16], [8, 5], [36, 5], [42, 16]], (x, y) => (y < 7 ? STEEL[4] : x < 14 ? STEEL[2] : STEEL[1])).rect(10, 2, 24, 4, up ? '#b48cff' : '#5af0c0').rect(12, 10, 20, 3, INK).rect(14, 11, 5, 1, STEEL[4]).rect(24, 11, 5, 1, STEEL[4]).outline(INK); }));
  S.toggle = Object.fromEntries([['cyan', CYAN], ['amber', AMBER]].map(([k, P]) => [k, frames(2, 46, 46, (b, i) => {
    b.ball(23, 23, 20, 20, STEEL).ellipse(23, 23, 16, 16, INK).ball(23, 23, 14, 14, i ? [P[3], P[4], '#ffffff', '#ffffff'] : P); for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + (q / 4) * TAU; b.rect(22 + Math.cos(a) * 18, 22 + Math.sin(a) * 18, 3, 3, GOLD[2]); }
    b.rect(12, 16, 22, 14, INK).rect(13, 17, 20, 12, i ? '#ffffff' : P[4]).rect(15, 19, 7, 8, P[2]).rect(24, 19, 7, 8, P[2]).outline(INK); // a picture of the blocks it turns on
  })]));
  S.mace = [make(48, 48, (b) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, c = Math.cos(a), s = Math.sin(a); b.poly([[24 + c * 13 - s * 4, 24 + s * 13 + c * 4], [24 + c * 22, 24 + s * 22], [24 + c * 13 + s * 4, 24 + s * 13 - c * 4]], c + s < 0 ? STEEL[4] : STEEL[2]); } b.ball(24, 24, 15, 15, IRON).rect(11, 23, 26, 2, RED[2]).ball(24, 24, 5, 5, RED).outline(INK); })];
  S.pivot = [make(24, 24, (b) => { b.ball(12, 12, 10, 10, STEEL).ball(12, 12, 4, 4, GOLD).outline(INK); })];
  // a horseshoe magnet with an eye in the bend; hangs with the poles down
  S.magnet = frames(4, 58, 58, (b, i) => {
    const on = i > 1, k = i % 2;
    for (let y = 0; y < 44; y++) for (let x = 0; x < 58; x++) { const u = x - 28.5, v = y - 24.5, d = v < 0 ? Math.hypot(u, v) : Math.abs(u); if (d > 21 || d < 9.5 || y > 41) continue; const tip = y > 33, l = d > 19 ? 1 : u < -12 ? 3 : 2; b.px(x, y, tip ? STEEL[l + 1] : RED[l]); }
    b.rect(8, 33, 11, 1, INK).rect(38, 33, 11, 1, INK).ball(28.5, 21, 11, 11, IRON).ellipse(28.5, 21, 7, 7, '#f3e8ff'); eye(b, 30, 21, 3);
    b.poly([[4, 18], [8, 12], [8, 24]], IRON[3]).poly([[53, 18], [49, 12], [49, 24]], IRON[2]).outline(INK);
    if (on) for (let q = 0; q < 3; q++) for (const [x0, s] of [[13, 1], [43, -1]]) b.line(x0 + s * q * 5, 45 + ((q + k) % 2) * 5, x0 + s * (q * 5 + 5), 45 + ((q + k + 1) % 2) * 5, q % 2 ? '#ffffff' : CYAN[3], 2);
  });
  // a compass the size of a house: four needles around a turning ring, poles in red and blue
  S.lodestar = frames(4, 200, 180, (b, i) => {
    const c = 100, m = 90, f = [0, 2, 4, 2][i];
    for (const [a, l, w, P] of [[0, 84, 15, RED], [Math.PI, 84, 15, CYAN], [Math.PI / 2, 92, 13, IRON], [-Math.PI / 2, 92, 13, IRON]]) { // up, down, right, left
      const s = Math.sin(a), k = -Math.cos(a), P2 = (q, o) => [c + s * q + k * o, m + k * q - s * o]; b.poly([P2(24, -w), P2(l - f, 0), P2(24, 0)], P[3]).poly([P2(24, w), P2(l - f, 0), P2(24, 0)], P[1]); }
    for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + (q / 4) * TAU, s = Math.sin(a), k = -Math.cos(a); b.poly([[c + s * 34 + k * 8, m + k * 34 - s * 8], [c + s * (58 + f), m + k * (58 + f)], [c + s * 34 - k * 8, m + k * 34 + s * 8]], q % 2 ? GOLD[1] : GOLD[2]); }
    b.ball(c, m, 41, 41, ['#101426', '#232c4c', '#3f4f80', '#7488c0', '#d0dcff']).ring(c, m, 30, 35, INK);
    for (let q = 0; q < 24; q++) { const a = ((q + i / 4) / 24) * TAU; b.rect(c - 1 + Math.cos(a) * 32.5, m - 1 + Math.sin(a) * 32.5, 2, 2, q % 6 === 0 ? RED[2] : GOLD[3]); }
    b.ring(c, m, 28, 30, GOLD[2]).ellipse(c, m, 28, 28, '#070a16').ring(c, m, 18, 19, '#232c4c').outline(INK);
  });
  S.lodestarEye = [make(34, 34, (b) => { b.ball(17, 17, 14, 14, ['#3a0a5a', '#a02ae0', '#ff7af4', '#ffffff'], 0, 0).poly([[17, 5], [20, 17], [17, 29], [14, 17]], '#1a0428').rect(11, 10, 4, 4, '#fff'); })];
  S.orb = frames(4, 18, 18, (b, i) => { b.ball(9, 9, 6 + (i % 2), 6 + (i % 2), ['#7a0f7a', '#e020d0', '#ff3df0', '#ffd0ff'], -0.3, -0.5); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + i * 0.4; b.px(9 + Math.cos(a) * 8, 9 + Math.sin(a) * 8, '#ffb0f4'); } });
  S.bolt = frames(2, 20, 10, (b, i) => { b.rect(2, 3, 15, 4, i ? '#ffb23a' : '#ff7a2a').rect(6, 4, 11, 2, '#fff6c0').outline('#7a1a08'); });
  S.rock = frames(4, 44, 44, (b, i) => { const p = []; for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + i * (TAU / 36) * 2.25, r = 13 + hash2(k, 5) * 7; p.push([22 + Math.cos(a) * r, 22 + Math.sin(a) * r]); } b.poly(p, (x, y) => { const v = (x + y) / 44; return hash2(x >> 2, y >> 2, i) > 0.9 ? '#ff7a3a' : v < 0.85 ? '#7c6a72' : v < 1.15 ? '#54434e' : '#33262f'; }).outline('#ff5a36'); });
  return Object.assign(S, wildSprites());
}

// ---------------------------------------------------------------- scenery

const SIGNS = { wood: ['HARBOR', 'DOCK 4', 'WELCOME', 'FISH'], grass: ['HAVEN', 'SKY 7', 'RISE UP', 'FRESH AIR'], plate: ['LINE 7', 'LAST BUS', 'DELAYED', 'GO HOME'], rust: ['EVACUATE', 'NO SIGNAL', 'SECTOR 0', 'HELP US'], crystal: ['ERR0R', 'IT SEES', 'N U L L', '???'] };

export const DECOR = {
  tree: { label: 'Tree', w: 64, h: 78 }, lamp: { label: 'Lamp', w: 30, h: 76 }, house: { label: 'Pod house', w: 104, h: 74 }, antenna: { label: 'Antenna', w: 44, h: 110 },
  planter: { label: 'Planter', w: 56, h: 30 }, billboard: { label: 'Billboard', w: 96, h: 84 }, thruster: { label: 'Island engine', w: 64, h: 92 }, crate: { label: 'Crates', w: 64, h: 50 },
  pipe: { label: 'Pipes', w: 90, h: 44 }, wreck: { label: 'Wreckage', w: 110, h: 52 }, crystal: { label: 'Null crystal', w: 60, h: 74 }, arch: { label: 'Arch', w: 150, h: 120 }, column: { label: 'Broken column', w: 44, h: 104 },
  lantern: { label: 'Paper lantern', w: 44, h: 88 }, turbine: { label: 'Wind turbine', w: 120, h: 190 }, bollard: { label: 'Mooring posts', w: 72, h: 34 }, airship: { label: 'Moored airship', w: 132, h: 118 }, ...WILD_DECOR,
};

/** Paint one prop in a theme's colours. Anchor is bottom centre. */
export function paintDecor(type, th, variant = 0) {
  const d = DECOR[type]; if (!d) return new PixelBuffer(1, 1);
  const { w, h } = d, b = new PixelBuffer(w, h), r = new Rng(variant * 31 + type.length * 7 + 3), c = w / 2, B = th.body, T = th.trim, F = th.foliage, g = th.glow, line = mix(B[0], '#05040c', 0.65), base = h - 1, st = th.capStyle;
  if (type in WILD_DECOR) return paintWildDecor(b, type, th, r, variant);
  const leaves = [mix(F[0], line, 0.3), F[0], F[1], F[2]];
  const post = (x, y, hh, ww = 4) => b.rect(x, y, ww, hh, B[2]).rect(x, y, 1, hh, B[3]).rect(x + ww - 1, y, 1, hh, B[1]);
  switch (type) {
    case 'tree':
      if (st === 'crystal') { for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.36, l = r.range(30, 62); b.poly([[c - 4, base], [c + Math.cos(a) * l * 0.5 - 4, base + Math.sin(a) * l * 0.5], [c + Math.cos(a) * l, base + Math.sin(a) * l], [c + Math.cos(a) * l * 0.5 + 4, base + Math.sin(a) * l * 0.5], [c + 4, base]], i % 2 ? F[1] : F[0]); b.line(c, base, c + Math.cos(a) * l, base + Math.sin(a) * l, F[2]); } break; }
      b.poly([[c - 4, base], [c - 2, h * 0.45], [c + 2, h * 0.45], [c + 5, base]], mix(F[0], '#5a3418', 0.65)).line(c, h * 0.62, c + 13, h * 0.42, mix(F[0], '#5a3418', 0.65), 2).line(c, h * 0.7, c - 14, h * 0.5, mix(F[0], '#5a3418', 0.65), 2);
      if (st === 'rust') { for (let i = 0; i < 7; i++) { const a = r.range(-2.8, -0.35), l = r.range(14, 30); b.line(c, h * 0.46, c + Math.cos(a) * l, h * 0.46 + Math.sin(a) * l, F[1], 1); } break; }
      for (const [x, y, q] of [[-14, 0.42, 14], [13, 0.36, 14], [0, 0.24, 17], [-6, 0.44, 13], [8, 0.5, 11]]) b.ball(c + x, h * y, q, q * 0.86, leaves);
      break;
    case 'lamp': post(c - 2, 16, h - 18); b.rect(c - 6, base - 4, 12, 5, B[1]).rect(c - 6, base - 4, 12, 1, B[3]).poly([[c - 11, 14], [c - 7, 6], [c + 7, 6], [c + 11, 14]], B[2]).rect(c - 9, 14, 18, 3, st === 'rust' && variant % 2 ? line : g).rect(c - 4, 3, 8, 3, T[0]); break;
    case 'house': {
      b.ellipse(c, h - 8, 47, 58, (x, y, u, v) => (y > h - 8 ? undefined : u < -0.45 ? B[3] : u > 0.4 ? B[1] : B[2])); b.rect(c - 48, h - 10, 96, 9, T[0]).rect(c - 48, h - 10, 96, 1, T[1]).rect(c - 36, h - 34, 72, 2, B[1]);
      b.ellipse(c, h - 9, 11, 21, (x, y) => (y > h - 11 ? undefined : x < c ? mix(g, B[0], 0.35) : mix(g, B[0], 0.55))); for (const x of [-28, 28]) b.ellipse(c + x, h - 24, 7, 7, line).ellipse(c + x, h - 24, 5, 5, st === 'rust' && x < 0 ? B[0] : th.accent).rect(c + x - 5, h - 25, 10, 1, line); b.line(c, 2, c, 16, B[2], 2).rect(c - 1, 1, 3, 3, g); break;
    }
    case 'antenna': post(c - 2, 18, h - 20, 5); for (let y = 30; y < h - 10; y += 14) b.line(c - 9, y + 12, c + 10, y, B[1]).line(c - 9, y, c + 10, y + 12, B[1]); b.rect(c - 10, base - 5, 22, 6, B[1]).rect(c - 10, base - 5, 22, 1, B[3]).ball(c + 8, 26, 12, 9, [B[0], B[1], B[3], T[1]]).line(c + 8, 26, c + 17, 16, B[3]).line(c, 4, c, 20, B[3]).rect(c - 1, 2, 3, 3, RED[2]); break;
    case 'planter': for (let i = 0; i < 7; i++) { const x = 8 + i * 7, q = r.range(4, 8); if (st === 'crystal') b.poly([[x - 3, h - 12], [x, h - 14 - q * 1.6], [x + 3, h - 12]], F[i % 3]); else if (st !== 'rust' || i % 2) b.ball(x, h - 14, q, q, leaves); if (st === 'grass' && i % 2) b.rect(x - 1, h - 20, 3, 3, i % 4 === 1 ? th.accent : '#ff7aa8'); } b.rect(4, h - 12, w - 8, 11, B[2]).rect(4, h - 12, w - 8, 2, T[1]).rect(4, h - 5, w - 8, 2, g); break;
    case 'billboard': { post(c - 26, 44, h - 46); post(c + 22, 44, h - 46); b.rect(3, 4, w - 6, 42, B[1]).rect(5, 6, w - 10, 38, st === 'rust' ? '#1a0d12' : mix(g, '#0a1020', 0.8)).rect(3, 4, w - 6, 1, B[3]); const tx = (SIGNS[st] ?? SIGNS.wood)[variant % 4]; for (let y = 8; y < 44; y += 2) b.rect(6, y, w - 12, 1, mix(b.get(8, y), g, 0.12)); plotText(b, tx, Math.round(c - (tx.length * 6 - 1) / 2), 15, st === 'rust' ? RED[2] : '#ffffff'); b.rect(12, 28, w - 24, 2, g).rect(12, 33, (w - 24) * r.range(0.3, 0.9), 2, th.accent).rect(12, 38, (w - 24) * r.range(0.3, 0.9), 2, g); break; }
    case 'thruster': b.rect(c - 18, 2, 36, 12, B[1]).rect(c - 18, 2, 36, 2, B[3]).poly([[c - 14, 14], [c + 14, 14], [c + 20, 30], [c - 20, 30]], (x) => (x < c - 6 ? B[2] : x > c + 8 ? B[0] : B[1])).rect(c - 20, 28, 40, 3, T[0]); for (let y = 31; y < h; y++) { const t = (y - 31) / (h - 31), ww = 17 * (1 - t * 0.55); for (let x = -ww; x <= ww; x++) { const v = (1 - t) * (1 - Math.abs(x) / (ww + 1)) * 1.5; if (v > bayer(x + 50, y)) b.px(c + x, y, v > 0.95 ? '#ffffff' : v > 0.5 ? mix(g, '#ffffff', 0.35) : g); } } return b;
    case 'crate': for (const [x, y] of [[4, 25], [32, 25], [18, 1]]) if (variant % 3 || y > 1) b.rect(x, y, 26, 24, B[2]).frame(x, y, 26, 24, B[3]).rect(x + 3, y + 3, 20, 18, B[1]).line(x + 3, y + 3, x + 22, y + 20, B[2], 2).rect(x + 9, y + 9, 8, 6, th.accent); break;
    case 'pipe': for (const [y, q] of [[h - 14, 10], [h - 30, 8]]) { b.rect(2, y, w - 4, q, B[2]).rect(2, y + 1, w - 4, 2, B[3]).rect(2, y + q - 2, w - 4, 2, B[1]); for (const x of [12, 44, 76]) b.rect(x, y - 2, 5, q + 4, T[0]).rect(x, y - 2, 1, q + 4, T[1]); } b.rect(24, h - 44, 8, 20, B[1]).rect(22, h - 44, 12, 4, T[0]).rect(60, h - 12, 8, 3, g); break;
    case 'wreck': b.poly([[2, base], [14, h - 24], [40, h - 34], [70, h - 26], [106, base]], (x, y) => ((x * 3 + y * 5) % 23 < 2 ? B[0] : x < 40 ? B[2] : B[1])).poly([[30, h - 28], [52, 4], [58, 6], [48, h - 24]], B[2]).poly([[70, h - 24], [92, h - 46], [95, h - 43], [80, h - 18]], B[1]).line(20, h - 14, 46, h - 22, T[0], 2).rect(56, h - 18, 9, 4, g).rect(26, h - 10, 5, 3, '#ff8a3a'); break;
    case 'crystal': for (let i = 0; i < 5; i++) { const x = c + (i - 2) * 10, l = [28, 48, 68, 42, 24][i] * r.range(0.8, 1.05), k = (i - 2) * 5; b.poly([[x - 6, base], [x - 7 + k, base - l * 0.7], [x + k, base - l], [x, base]], F[2]).poly([[x, base], [x + k, base - l], [x + 7 + k, base - l * 0.66], [x + 6, base]], F[1]); } break;
    case 'arch': for (const x of [8, w - 30]) b.rect(x, 30, 22, h - 31, B[2]).rect(x, 30, 4, h - 31, B[3]).rect(x + 17, 30, 5, h - 31, B[1]).rect(x + 7, 44, 6, 44, g).rect(x - 5, base - 7, 32, 8, T[0]); b.poly([[2, 32], [24, 6], [w - 24, 6], [w - 2, 32], [w - 30, 32], [w - 38, 20], [38, 20], [30, 32]], (x, y) => (y < 9 ? T[1] : B[2])); break;
    case 'lantern': { const L = [mix(th.accent, '#7a2a10', 0.45), th.accent, mix(th.accent, '#ffffff', 0.45), '#fffbe0']; post(c - 12, 6, h - 8); b.rect(c - 12, 6, 26, 3, B[3]).rect(c - 15, base - 4, 10, 5, B[1]); b.line(c + 11, 9, c + 11, 16, line); b.ball(c + 11, 28, 10, 12, L, 0, 0).rect(c + 4, 15, 14, 3, T[0]).rect(c + 4, 39, 14, 2, T[0]).line(c + 11, 41, c + 11, 49, th.accent); for (const o of [-5, 0, 5]) b.line(c + 11 + o, 19, c + 11 + o, 37, mix(L[1], '#7a2a10', 0.25)); break; }
    case 'turbine': b.poly([[c - 6, base], [c - 2, 60], [c + 2, 60], [c + 6, base]], (x) => (x < c - 1 ? '#f4fbff' : x > c + 2 ? mix(B[1], '#b9c7d6', 0.55) : '#cfdde8')).rect(c - 12, base - 6, 24, 7, B[1]).rect(c - 12, base - 6, 24, 1, B[3]).rect(c - 5, 52, 12, 9, '#cfdde8').rect(c - 5, 52, 12, 2, '#ffffff').rect(c - 3, 100, 6, 3, th.accent); break; // the renderer adds turning blades
    case 'bollard': for (const x of [8, 54]) b.rect(x, 8, 10, h - 9, B[2]).rect(x, 8, 3, h - 9, B[3]).rect(x + 7, 8, 3, h - 9, B[1]).rect(x - 2, 5, 14, 5, T[0]).rect(x - 2, 5, 14, 1, T[1]); for (let x = 16; x < 56; x++) { const y = 14 + Math.round(9 * (1 - ((x - 36) / 20) ** 2)); b.rect(x, y, 1, 3, (x >> 1) % 2 ? '#e8d0a0' : '#a8875a'); } break;
    case 'airship': { const H = [mix(T[0], line, 0.35), T[0], mix(T[0], T[1], 0.6), T[1]]; b.line(c - 28, 62, c - 40, base, '#c9b48a').line(c + 24, 62, c + 34, base, '#c9b48a'); b.ball(c, 30, 60, 26, H); for (const q of [-34, -12, 12, 34]) for (let y = 4; y < 57; y++) { const x = Math.round(c + q * Math.sqrt(Math.max(0, 1 - ((y - 30) / 27) ** 2))); b.over(x, y, H[0]); } b.poly([[c - 54, 24], [c - 65, 12], [c - 65, 48], [c - 54, 36]], th.accent).rect(c - 40, 28, 80, 4, th.accent); b.poly([[c - 26, 58], [c + 26, 58], [c + 18, 74], [c - 20, 74]], (x, y) => (y < 60 ? B[3] : B[1])); for (const q of [-16, -4, 8]) b.rect(c + q, 63, 7, 5, g); break; }
    case 'column': post(c - 11, 20, h - 26, 22); b.poly([[c - 11, 22], [c - 6, 8], [c, 16], [c + 6, 4], [c + 11, 22]], B[2]); for (let y = 26; y < h - 8; y += 5) b.rect(c - 6, y, 2, 4, B[1]).rect(c + 1, y, 2, 4, B[1]); b.rect(c - 16, base - 7, 32, 8, T[0]).rect(c - 16, base - 7, 32, 1, T[1]); break;
  }
  return b.outline(line);
}
