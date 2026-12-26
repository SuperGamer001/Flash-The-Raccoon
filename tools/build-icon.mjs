// Draws assets/icon.png, the icon of the installers, the window and the taskbar: Flash's head
// as a gray silhouette, with only his mask and his eyes in it. He looks past the viewer, up to
// the left.   node tools/build-icon.mjs
import { fileURLToPath } from 'node:url';
import { PixelBuffer, C } from '../src/core/pixels.js';
import { writePNG } from './png.mjs';

const N = 64, K = 16, OUT = fileURLToPath(new URL('../assets/icon.png', import.meta.url)); // 64 fat pixels a side, 1024 in the file
const GRAY = '#9a9ca8', BLACK = '#08060e', WHITE = '#ffffff', BLUE = '#2f9bff', NIGHT = '#1b1730';

/** Everything is drawn level and then turned a little, so the nose points up at the corner. */
const TURN = 0.2, c = Math.cos(TURN) * 0.92, s = Math.sin(TURN) * 0.92, turn = (pts) => pts.map(([x, y]) => [31.5 + (x - 32) * c - (y - 32) * s, 34 + (x - 32) * s + (y - 32) * c]);
const HEAD = turn([
  [2.5, 42], [4.5, 38.5], [9.5, 37], [10, 32.5], // the snout and the brow
  [7, 34], [8, 28], [0.5, 28.5], [8, 22], [1.5, 15], [12.5, 15], [10, 5], [20, 10.5], [25.5, 0.5], [31, 9.5], [39.5, 3.5], [40.5, 16], // hair
  [46, 11.5], [57.5, 0.5], [59.5, 12], [55, 26], // the ear
  [53.5, 34], [60, 38.5], [54.5, 41], [58, 48], [50.5, 47.5], [50.5, 55.5], [43, 51], [37, 55], [30, 51.5], [20, 51], [10, 48]]); // fur of the cheek, and the chin
const MASK = turn([[11.5, 38.5], [13, 33], [17, 29], [20, 32], [24.5, 27], [28, 31], [33.5, 26.5], [37, 30.5], [43, 27], [50, 31], [51.5, 36], [47, 43], [39, 46.5], [30, 45], [25, 41], [20.5, 43.2], [14, 43]]);
const EYES = [[[14, 42], [14.5, 34.5], [18.5, 34.5], [22, 37.5], [21, 43]], [[27, 42.5], [26.5, 34.5], [43, 32], [41.5, 39], [35.5, 44]]].map(turn), IRIS = [[16, 33, 3, 5], [28, 34, 5, 6]]; // blue and white, and the blue sits in the upper left corners

const art = new PixelBuffer(N, N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = 13, dx = Math.max(r - x - 0.5, x + 0.5 - (N - r), 0), dy = Math.max(r - y - 0.5, y + 0.5 - (N - r), 0); if (Math.hypot(dx, dy) <= r) art.px(x, y, NIGHT); } // the tile
art.poly(HEAD, GRAY); art.poly(MASK, BLACK);
for (const e of EYES) art.poly(e, WHITE);
for (const [x, y, w, h] of IRIS) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (art.get(x + i, y + j) === C(WHITE)) art.px(x + i, y + j, BLUE);

const big = new PixelBuffer(N * K, N * K);
for (let y = 0; y < N * K; y++) for (let x = 0; x < N * K; x++) big.u32[y * N * K + x] = art.u32[(y / K | 0) * N + (x / K | 0)];
writePNG(OUT, big); console.log(OUT);
