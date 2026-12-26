// The two studio logos, redrawn as pixel art for a black screen. DOM-free.

import { PixelBuffer, C, mix, rampAt } from '../core/pixels.js';
import { plotText, textWidth } from '../core/font.js';

const cubic = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };

/** A shaded disc with two square links, blue over orange at one crossing and under it at the other. */
export function interlinked() {
  const D = 82, w = 150, b = new PixelBuffer(w, D + 22), x0 = (w - D) / 2, r = D / 2;
  const disc = ['#1626e0', '#1a33e6', '#2f45e0', '#5560dc', '#7c80e2', '#a3a5f0'];
  b.ellipse(x0 + r, r, r, r, (x, y, u, v) => rampAt(disc, 1 - Math.hypot(u, v) ** 1.35, x, y));
  const link = (x, y, s, c) => { // six pixels thick, lit from the upper left
    const lit = mix(c, '#ffffff', 0.35), dim = mix(c, '#000000', 0.35);
    for (let k = 0; k < 6; k++) b.frame(x + k, y + k, s - 2 * k, s - 2 * k, c);
    b.rect(x, y, s, 1, lit).rect(x, y, 1, s, lit).rect(x + 6, y + s - 6, s - 12, 1, lit).rect(x + s - 6, y + 6, 1, s - 12, lit);
    b.rect(x, y + s - 1, s, 1, dim).rect(x + s - 1, y, 1, s, dim).rect(x + 5, y + 5, s - 10, 1, dim).rect(x + 5, y + 5, 1, s - 10, dim);
  };
  const s = 44, ax = x0 + 7, ay = 7, bx = ax + 24, by = ay + 24, blue = '#0f8fd0';
  link(ax, ay, s, blue);
  const over = []; for (let y = by - 1; y < by + 7; y++) for (let x = ax + s - 6; x < ax + s; x++) over.push([x, y, b.get(x, y)]);
  link(bx, by, s, '#ffa51a');
  for (const [x, y, c] of over) b.px(x, y, c);
  const name = 'INTERLINKED CREATIONS'; plotText(b, name, Math.round((w - textWidth(name)) / 2), D + 13, '#f0f6fc');
  return b;
}

// the planet and its ring, as cubic curves on the 330 x 165 sheet of the original
const PLANET = [
  [[75.6, 78.6], [60.7, 85.9, 38.1, 104.7, 32.2, 114.6], [47.1, 100.5, 62.2, 92.6, 74.9, 85.3], [80.4, 67.1, 115.3, 42.2, 156, 48.5], [189.5, 53.8, 213.9, 77.6, 222.9, 104.6], [211.2, 111.9, 206.3, 115.8, 186.4, 125.5], [185.1, 126.1, 161.3, 138, 129, 147.6], [181.5, 136.1, 221.2, 116, 222.3, 115.4], [245.5, 104.5, 270.9, 89, 286.2, 73.7], [311.1, 48.5, 304.8, 31.2, 277.7, 25.4], [248.5, 19.1, 203.8, 28, 187.2, 32.9], [165.2, 19.6, 137, 19.6, 115, 30.5], [86.2, 44.7, 75.7, 72.4, 75.6, 78.6]],
  [[205.6, 47.1], [273.2, 46.1, 257.6, 78.5, 226, 102.4], [226.5, 77.6, 217, 60.5, 205.6, 47.1]],
];
const LETTERS = {
  P: ['111111110', '111111111', '000000011', '110000011', '111111111', '111111110', '110000000', '110000000', '110000000'],
  K: ['110000011', '110000110', '110001100', '110011000', '110110000', '110011000', '110001100', '110000110', '110000011'],
  G: ['011111111', '111111111', '110000000', '110000000', '110001111', '110001111', '110000011', '111111111', '011111111'],
  A: ['000010000', '000111000', '000111000', '001101100', '001101100', '011000110', '011000110', '110000011', '110000011'],
  M: ['110000011', '111000111', '111101111', '110111011', '110010011', '110000011', '110000011', '110000011', '110000011'],
  E: ['111111111', '111111111', '000000000', '111111110', '111111110', '110000000', '110000000', '111111111', '111111111'],
  S: ['011111111', '111111111', '110000000', '111111110', '011111111', '000000011', '000000011', '111111111', '111111110'],
};

export function pkGames() {
  const k = 0.52, w = 176, b = new PixelBuffer(w, 104), ox = -1.5, oy = -9;
  const ramp = ['#2b3cf0', '#1f62f5', '#3f72ff', '#6b6cf8', '#9a66f8', '#c960fb', '#f158fe', '#ff7dff'], at = (u, x, y) => rampAt(ramp, u, x, y);
  const outline = ([p0, ...curves]) => { const out = [p0]; let p = p0; for (const c of curves) { for (let i = 1; i <= 24; i++) out.push([0, 1].map((q) => cubic(p[q], c[q], c[q + 2], c[q + 4], i / 24))); p = [c[4], c[5]]; } return out.map(([x, y]) => [x * k + ox, y * k + oy]); };
  // the gap between planet and ring stays black, and tracing the outline keeps the thin tips in one piece
  const body = new PixelBuffer(w, 104), gap = new PixelBuffer(w, 104); const edge = outline(PLANET[0]); body.poly(edge, '#ffffff'); edge.forEach((p, i) => i && body.line(...edge[i - 1].map(Math.floor), ...p.map(Math.floor), '#ffffff')); gap.poly(outline(PLANET[1]), '#ffffff');
  for (let y = 0; y < 104; y++) for (let x = 0; x < w; x++) if (body.get(x, y) && !gap.get(x, y)) b.px(x, y, at((x - 14) / 142, x, y));
  for (let y = 103; y >= 0; y--) for (let x = 0; x < w; x++) if (b.get(x, y) && !b.get(x, y - 1)) b.px(x, y, mix(b.get(x, y), '#ffffff', 0.45)); // a lit upper edge
  [...'PK GAMES'].forEach((c, i) => LETTERS[c]?.forEach((row, y) => [...row].forEach((v, x) => { const X = 4 + i * 22.4 + x; if (v === '1') b.px(X, 94 + y, rampAt(ramp, Math.round((1 - (4 + i * 22.4) / w) * 7) / 7.001, 0, 0)); })));
  return b;
}
