// Weather in front of the scene, and the rifts corruption tears into the sky.
// Everything is a function of time and position, so nothing has to be stored.

import { hash2, mod, clamp } from '../core/math.js';
import { VIEW_W, VIEW_H } from '../game/camera.js';

const W = VIEW_W, H = VIEW_H, X = W + 80, Y = H + 40;
const PETALS = ['#ffffff', '#ffd9ec', '#ffb8d8', '#f4fbe0'], LEAVES = ['#9cd85c', '#d8c848', '#e89a3c', '#5cab42'];

export function drawWeather(r, ctx, kind, cx, cy) {
  const t = r.t;
  if (r.wet > 0) { // rain fades in and out across zone borders
    ctx.fillStyle = '#c8dcff';
    for (let i = 0; i < 190 * r.wet; i++) {
      const s = 0.7 + hash2(i, 31) * 0.6, x = mod(hash2(i, 32) * X - t * 4.4 * s - cx * s, X) - 40, y = mod(hash2(i, 33) * Y + t * 15 * s - cy * s, Y) - 20;
      ctx.globalAlpha = 0.16 + 0.24 * hash2(i, 34); for (let q = 0; q < 4; q++) ctx.fillRect(Math.round(x - q), Math.round(y + q * 4), 1, 4);
    }
    ctx.globalAlpha = 1;
  }
  if (kind === 'petals') for (let i = 0; i < 52; i++) {
    const s = 0.6 + hash2(i, 41) * 0.8, x = mod(hash2(i, 42) * X + t * 1.9 * s - cx * s, X) - 40, y = mod(hash2(i, 43) * Y + t * 0.55 * s + Math.sin(t * 0.03 * s + i) * 22 - cy * s, Y) - 20, k = Math.sin(t * 0.11 + i * 2);
    ctx.globalAlpha = 0.85; ctx.fillStyle = PETALS[i % 4]; ctx.fillRect(Math.round(x), Math.round(y), k > 0 ? 4 : 2, k > 0 ? 2 : 3);
  } else if (kind === 'leaves') for (let i = 0; i < 34; i++) {
    const s = 0.6 + hash2(i, 44) * 0.8, x = mod(hash2(i, 45) * X + t * 1.3 * s + Math.sin(t * 0.025 * s + i) * 30 - cx * s, X) - 40, y = mod(hash2(i, 46) * Y + t * 0.95 * s - cy * s, Y) - 20, k = Math.sin(t * 0.08 + i * 2);
    ctx.globalAlpha = 0.9; ctx.fillStyle = LEAVES[i % 4]; ctx.fillRect(Math.round(x), Math.round(y), k > 0 ? 6 : 3, k > 0 ? 3 : 5); ctx.fillRect(Math.round(x) + (k > 0 ? 5 : 1), Math.round(y) - 1, 2, 2);
  } else if (kind === 'pollen') for (let i = 0; i < 46; i++) {
    const s = 0.5 + hash2(i, 47) * 0.7, x = mod(hash2(i, 48) * X + t * 0.5 * s + Math.sin(t * 0.013 + i) * 26 - cx * s, X) - 40, y = mod(hash2(i, 49) * Y - t * 0.12 * s + Math.cos(t * 0.017 + i * 1.3) * 18 - cy * s, Y) - 20;
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t * 0.04 + i); ctx.fillStyle = i % 4 ? '#fffbe0' : '#ffe98a'; ctx.fillRect(Math.round(x), Math.round(y), i % 5 ? 2 : 3, i % 5 ? 2 : 3);
  } else if (kind === 'snow') for (let i = 0; i < 110; i++) {
    const s = 0.5 + hash2(i, 54) * 0.9, x = mod(hash2(i, 55) * X - t * 0.8 * s + Math.sin(t * 0.02 + i) * 14 - cx * s, X) - 40, y = mod(hash2(i, 56) * Y + t * 1.5 * s - cy * s, Y) - 20, q = s > 1.1 ? 3 : 2;
    ctx.globalAlpha = 0.55 + s * 0.3; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x), Math.round(y), q, q);
  } else if (kind === 'ash') for (let i = 0; i < 76; i++) { // flakes that sink, and a few sparks that rise
    const up = i % 6 === 0, s = 0.5 + hash2(i, 57) * 0.8, x = mod(hash2(i, 58) * X + t * 0.35 * s + Math.sin(t * 0.016 + i) * 24 - cx * s, X) - 40, y = mod(hash2(i, 59) * Y + t * (up ? -0.7 : 0.6) * s - cy * s, Y) - 20, q = s > 0.95 ? 3 : 2;
    ctx.globalAlpha = up ? 0.55 + 0.4 * Math.sin(t * 0.07 + i) : 0.5 + s * 0.2; ctx.fillStyle = up ? '#ff8af4' : i % 3 ? '#c8bcc4' : '#8c808c'; ctx.fillRect(Math.round(x), Math.round(y), q, q);
  } else if (kind === 'fireflies') for (let i = 0; i < 60; i++) {
    const s = 0.5 + hash2(i, 51) * 0.7, x = mod(hash2(i, 52) * X + Math.sin(t * 0.011 + i) * 40 - cx * s, X) - 40, y = mod(hash2(i, 53) * Y + Math.cos(t * 0.013 + i * 1.7) * 26 - cy * s, Y) - 20, k = Math.max(0, Math.sin(t * 0.045 + i * 1.3));
    ctx.fillStyle = '#d8ff9a'; ctx.globalAlpha = k * 0.22; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 6, 6); ctx.globalAlpha = k; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  ctx.globalAlpha = 1;
}

/**
 * Small cracks in the sky. The first opens at about 4% corruption and another every
 * 2.5% after that; each one widens slowly, and all of them close as the city heals.
 */
export function drawRifts(ctx, c, cx, cy, t, alpha = 1) {
  for (let i = 0; i < 26; i++) {
    const open = clamp((c - 0.035 - i * 0.025) / 0.09, 0, 1); if (open <= 0) break;
    const x = mod(hash2(i, 61) * 2200 - cx * 0.045, 1300) - 170, y = 126 + hash2(i, 62) * 144 - clamp((cy - 1450) * 0.03, -15, 18), h = (22 + hash2(i, 63) * 34) * (0.45 + 0.55 * open), lean = (hash2(i, 64) - 0.5) * 0.9, wide = 1.2 + 6.5 * open * (0.7 + 0.3 * Math.sin(t * 0.03 + i));
    if (x < -40 || x > W + 40) continue;
    for (let q = -h; q < h; q += 2) {
      const u = q / h, jag = (hash2(i, Math.floor(q / 4), 65) - 0.5) * 7, w = Math.max(1, wide * (1 - u * u)), X = Math.round(x + q * lean + jag), Y = Math.round(y + q);
      ctx.globalAlpha = alpha * 0.9; ctx.fillStyle = '#ff7af4'; ctx.fillRect(Math.round(X - w - 1), Y, Math.round(w * 2 + 2), 2);
      ctx.fillStyle = '#1a0630'; if (w > 1.4) ctx.fillRect(Math.round(X - w), Y, Math.round(w * 2), 2);
    }
    ctx.fillStyle = '#ff7af4'; for (let k = 0; k < 3 * open; k++) { const a = mod(t * 0.4 + k * 31 + i * 17, 60); ctx.globalAlpha = alpha * (1 - a / 60) * 0.8; ctx.fillRect(Math.round(x + (hash2(i, k, 66) - 0.5) * 24 + a * lean * 0.4), Math.round(y - a * 0.7 + hash2(i, k, 67) * h), 2, 2); }
  }
  ctx.globalAlpha = alpha;
}
