// Draws what lives in the mountains and behind them. wild-draw.js asks here for everything it does not know. Reads the simulation, never writes it.

import { clamp, mod, hash2 } from '../core/math.js';
import { crystalRow, DARK } from './peak-sprites.js';

const INK = '#1a1018', made = new Map();
const cached = (key, w, h, fn) => { let c = made.get(key); if (!c) { c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); fn(c.getContext('2d')); if (made.size > 120) made.clear(); made.set(key, c); } return c; };
const clipped = (ctx, floor, fn) => { ctx.save(); ctx.beginPath(); ctx.rect(-4000, -4000, 9000, 4000 + floor); ctx.clip(); fn(); ctx.restore(); };
const row = (w, h) => made.get(`crystals${w}x${h}`) ?? ((b) => cached(`crystals${w}x${h}`, b.w, b.h, (q) => q.putImageData(new ImageData(b.data, b.w, b.h), 0, 0)))(crystalRow(w, h));
const glow = (ctx, x, y, R, color, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); ctx.globalAlpha = 1; };

export function drawPeak(r, ctx, e, w, x, y, t, flash) {
  const S = r.S, cx = r.cx, cy = r.cy, jig = t % 4 < 2 ? 1 : -1, X = Math.round(x - cx), Y = Math.round(y - cy);
  switch (e.type) {
    case 'windrush': { const d = +e.get('dir'); for (let i = 0; i < 7; i++) { const k = mod(t * 5 + i * 31, 130), a = Math.sin((k / 130) * Math.PI), q = 10 + i * 5; ctx.globalAlpha = a * 0.9; ctx.fillStyle = i % 3 ? '#ffffff' : '#8fe8ff'; const px = X + d * (k - 66); ctx.fillRect(Math.round(px), Y - q, 24, 3); if (i % 2) { ctx.fillRect(Math.round(px + d * 22), Y - q - 6, 3, 8); ctx.fillRect(Math.round(px + d * 14), Y - q - 7, 10, 3); } } ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { ctx.fillStyle = mod((t >> 3) - i, 3) === 0 ? '#ffffff' : '#5ac8f0'; const px = X + d * (i * 18 - 20); ctx.beginPath(); ctx.moveTo(px, Y - 15); ctx.lineTo(px + d * 11, Y - 8); ctx.lineTo(px, Y - 1); ctx.lineTo(px + d * 4, Y - 8); ctx.fill(); } return true; }
    case 'sled': if (e.cool === 0) r.sprite(ctx, S.sled[0], x, y + 8, {}); return true;
    case 'snowdrift': r.sprite(ctx, S.snowdrift[0], x, e.d.y - 21); return true;
    case 'ice': drawIce(r, ctx, e, t); return true;
    case 'icicle': if (e.state !== 'gone' || e.grow > 0) { const k = e.grow, img = S.icicle[0]; ctx.save(); ctx.translate(X + (e.state === 'shake' ? jig * 2 : 0), Math.round(e.state === 'fall' ? y - cy - 33 : e.d.y - cy - 2)); ctx.scale(k, k); ctx.drawImage(img, -15, 0); ctx.restore(); if (e.state === 'shake' && t % 6 < 3) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) ctx.fillRect(X - 10 + i * 6, Math.round(e.d.y - cy + 4 + hash2(t, i) * 40), 2, 2); } } return true;
    case 'owl': r.sprite(ctx, e.state === 'swoop' ? S.owl[(t >> 2) % 4] : e.state === 'warn' ? S.owl[(t >> 1) % 4] : S.owl[(t >> 3) % 4], x + (e.state === 'warn' ? jig : 0), y, { flash: flash || (e.state === 'warn' && t % 8 < 3), rot: e.state === 'swoop' ? clamp((e.y - e.py) * 0.05, -0.4, 0.4) * e.dir : 0 }); return true;
    case 'crystal': {
      const W = Math.round(e.hw * 2), H = Math.round(e.tall), img = row(W, H), shown = Math.round(H * e.ext); if (e.warn) { const k = 0.5 + 0.5 * Math.sin(t * 0.7); if (!r.outlining) glow(ctx, X, Y, W * 0.8, 'rgba(255,90,240,0.9)', 0.35 + k * 0.4); for (let i = 0; i < W / 9; i++) { const h = 4 + hash2(t >> 2, i) * 9; ctx.fillStyle = i % 2 ? DARK[3] : DARK[4]; ctx.fillRect(X - e.hw + 4 + i * 9, Y - h, 3, h); } }
      else if (e.ext === 0) for (let i = 0; i < W / 14; i++) { ctx.fillStyle = INK; ctx.fillRect(Math.round(X - e.hw + 4 + i * 14), Y - 7, 7, 8); ctx.fillStyle = DARK[2 + (i % 2)]; ctx.fillRect(Math.round(X - e.hw + 5 + i * 14), Y - 6, 5, 7); }
      if (shown > 0) clipped(ctx, Y + 2, () => ctx.drawImage(img, X - W / 2 - 10, Y - shown - 6)); return true;
    }
    case 'chime': { const c = e.get('sets') === 'swap' ? (w.color === 'cyan' ? 'amber' : 'cyan') : e.get('sets'); if (e.homing) glow(ctx, X, Y, 46, c === 'cyan' ? 'rgba(80,220,255,0.7)' : 'rgba(255,180,70,0.7)', 0.5 + 0.2 * Math.sin(t * 0.08)); else ctx.globalAlpha = 0.6; r.sprite(ctx, S.chime[c][e.hit > 12 ? 1 : 0], x, y); ctx.globalAlpha = 1; return true; }
    case 'shardrock': { const c = e.get('color'), W = Math.round(e.hw * 2), H = Math.round(e.hh * 2), P = c === 'cyan' ? ['#0a3a5c', '#1488b8', '#3cd8f4', '#a8f4ff'] : ['#5c2c04', '#c46a10', '#ffb03a', '#ffe09a'], k = e.k; ctx.globalAlpha = 0.24 + k * 0.76; ctx.drawImage(cached(`shard${c}${W}x${H}`, W, H, (q) => paintShards(q, W, H, P)), Math.round(x - e.hw - cx), Y); if (k < 1) { ctx.globalAlpha = 0.8; ctx.strokeStyle = P[2]; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.strokeRect(Math.round(x - e.hw - cx) + 1, Y + 1, W - 2, H - 2); ctx.setLineDash([]); } ctx.globalAlpha = 1; return true; }
    case 'husk': { const m = e.state === 'leap' ? 2 : e.state === 'still' ? 0 : 1; r.sprite(ctx, S.husk[m], x + (e.state === 'wake' ? jig : 0), y - 16, { flip: e.dir < 0, flash: flash || (e.state === 'wake' && t % 8 < 3), rot: m === 2 ? clamp(e.vy * 0.03, -0.25, 0.25) * e.dir : e.angle ?? 0 }); if (e.state === 'tired') for (let i = 0; i < 3; i++) { const a = t * 0.12 + i * 2.1; ctx.fillStyle = '#ffe23a'; ctx.fillRect(Math.round(X + Math.cos(a) * 16), Math.round(Y - 50 + Math.sin(a) * 5), 3, 3); } return true; }
    case 'frostwing': if (e.state !== 'sleep') { const sit = e.tired > 0 || (e.state === 'gale' && e.t > 52 && t % 16 < 8), low = e.state === 'sweep' && e.t >= 46 && !e.tired; if (e.state === 'sweep' && e.t < 46 && t % 8 < 5) { ctx.globalAlpha = 0.22; ctx.fillStyle = '#ff5a3a'; ctx.fillRect(e.x0 - cx, e.floor - 96 - cy, e.x1 - e.x0, 96); ctx.globalAlpha = 1; } r.sprite(ctx, sit ? S.frostwingSit[0] : S.frostwing[(t >> (e.flapT > 0 || e.state === 'gale' ? 1 : 2)) % 4], x + (e.state === 'dying' ? (hash2(t, 9) - 0.5) * 10 : 0), y - 8 - Math.max(0, 64 - (e.floor - y)) + (e.tired > 0 ? Math.round(Math.sin(t * 0.2) * 2) : 0), { flash, rot: low ? 0.22 * e.dir : e.state === 'gale' && !e.tired && e.t > 52 ? -0.1 * e.dir : 0 }); if (e.tired > 0) for (let i = 0; i < 3; i++) { const a = t * 0.12 + i * 2.1; ctx.fillStyle = '#ffe23a'; ctx.fillRect(Math.round(X + Math.cos(a) * 34), Math.round(Y - 88 + Math.sin(a) * 9), 4, 4); } } return true;
    case 'hollowheart': if (e.state !== 'sleep') drawHeart(r, ctx, e, x, y, t, flash); return true;
    case 'freed': if (e.kind === 'frostwing') { r.sprite(ctx, S.frostwingFree[(t >> 2) % 4], x, y, { rot: 0.12 }); return true; } if (e.kind === 'splinter') { glow(ctx, X, Y, 70, 'rgba(255,90,240,0.9)', 0.7); r.sprite(ctx, S.splinter[0], x, y, { rot: Math.sin(t * 0.09) * 0.3 }); return true; } return false;
    case 'shot': if (e.kind === 'ice') { r.sprite(ctx, S.iceshot[0], x, y); return true; } if (e.kind === 'shard') { r.sprite(ctx, S.shardshot[0], x, y, { rot: Math.atan2(e.vy, e.vx) + Math.PI / 2 }); return true; } return false;
    case 'wave': if (e.kind !== 'crystal') return false; { const img = row(40, 44); clipped(ctx, Y + 13, () => ctx.drawImage(img, X - 30, Y - 36 + ((t >> 1) % 3) * 3)); } return true;
  }
  return false;
}

/** Frozen ground: pale glass over whatever lies below, with streaks of light that stand still while Flash moves. */
function drawIce(r, ctx, e, t) {
  const x0 = Math.max(-4, Math.round(e.x - e.hw - r.cx)), x1 = Math.min(r.vw + 4, Math.round(e.x + e.hw - r.cx)); if (x1 <= x0) return; const h = Math.max(40, e.hh);
  e.top ??= (() => { const n = Math.ceil((e.hw * 2) / 4) + 1, f = new Float32Array(n); for (let i = 0; i < n; i++) { const hit = e.w.col.raycast(e.x - e.hw + i * 4, e.y - h, 0, 1, h * 2, null, { filter: (g) => !g.owner }); f[i] = hit ? hit.y : NaN; } return f; })();
  for (let x = x0; x < x1; x += 2) { const wx = x + r.cx, i = clamp(Math.round((wx - e.x + e.hw) / 4), 0, e.top.length - 1), g = e.top[i]; if (!(g > -1e9)) continue; const y = Math.round(g - r.cy), edge = Math.min(wx - (e.x - e.hw), e.x + e.hw - wx), d = Math.min(12, 3 + edge * 0.4), s = mod(wx * 0.9 + Math.floor(g), 74); ctx.fillStyle = '#5ab4e4'; ctx.fillRect(x, y - 1, 2, d + 1); ctx.fillStyle = s < 7 || (s > 12 && s < 15) ? '#ffffff' : '#a8e4fa'; ctx.fillRect(x, y + 1, 2, d - 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 2, 2, 3); }
  for (let i = 0; i < e.hw / 60; i++) { const wx = e.x - e.hw + hash2(i, 51) * e.hw * 2, k = mod(t + hash2(i, 52) * 200, 120); if (k > 20) continue; const g = e.top[clamp(Math.round((wx - e.x + e.hw) / 4), 0, e.top.length - 1)], l = Math.round(Math.sin((k / 20) * Math.PI) * 5), px = Math.round(wx - r.cx), py = Math.round(g - r.cy) - 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(px - l, py, l * 2 + 1, 1); ctx.fillRect(px, py - l, 1, l * 2 + 1); }
}

function paintShards(q, w, h, P) {
  q.fillStyle = INK; q.fillRect(0, 0, w, h); q.fillStyle = P[1]; q.fillRect(2, 2, w - 4, h - 4); const n = Math.max(1, Math.round(w / 22)), s = (w - 4) / n;
  for (let i = 0; i < n; i++) { const x = 2 + i * s, m = x + s * (0.3 + hash2(i, w) * 0.4); q.fillStyle = P[2]; q.beginPath(); q.moveTo(x, 2); q.lineTo(x + s, 2); q.lineTo(m, h - 2); q.fill(); q.fillStyle = P[0]; q.beginPath(); q.moveTo(x + s, 2); q.lineTo(x + s, h - 2); q.lineTo(m, h - 2); q.fill(); q.strokeStyle = P[3]; q.lineWidth = 1; q.beginPath(); q.moveTo(x, 2); q.lineTo(m, h - 2); q.stroke(); }
  q.fillStyle = P[3]; q.fillRect(2, 2, w - 4, 3); q.fillStyle = '#ffffff'; q.fillRect(4, 2, w * 0.4, 1);
}

/** Two halves of black rock around something that beats. They move apart when it is open. */
function drawHeart(r, ctx, e, x, y, t, flash) {
  const S = r.S, X = Math.round(x - r.cx), Y = Math.round(y - r.cy), beat = Math.max(0, Math.sin(t * 0.13)) ** 4, gap = Math.round(6 + e.open * 34 + beat * 3), shake = e.state === 'dying' ? (hash2(t, 9) - 0.5) * 12 : 0; if (e.state === 'editor') e.open = 0.5;
  if (e.state === 'quake' && e.t < 72 && t % 8 < 5) { ctx.globalAlpha = 0.24; ctx.fillStyle = '#ff5a3a'; ctx.fillRect(X - 44, Y + 40, 88, Math.max(0, e.floor - r.cy - Y - 40)); ctx.globalAlpha = 1; }
  glow(ctx, X, Y, 120 + beat * 40, 'rgba(255,70,240,0.9)', 0.35 + e.open * 0.4); r.sprite(ctx, S.heartcore[(t >> 3) % 4], x + shake, y, { flash });
  r.sprite(ctx, S.heartshell[0], x - gap - 26 + shake, y, { rot: -e.open * 0.16 }); r.sprite(ctx, S.heartshell[1], x + gap + 26 + shake, y, { rot: e.open * 0.16 });
  if (e.open < 0.5) for (let i = 0; i < 5; i++) { const k = mod(t * 1.2 + i * 24, 120); ctx.globalAlpha = 1 - k / 120; ctx.fillStyle = i % 2 ? '#ff8af4' : '#ffffff'; ctx.fillRect(Math.round(X + Math.sin(i * 2 + k * 0.05) * 14), Math.round(Y + 60 - k), 3, 3); } ctx.globalAlpha = 1;
}

/** Snow on its way down the mountain: a front that boils, with blocks of ice and broken trees in it. */
export function drawAvalanche(r, ctx, e) {
  const x = Math.round(e.wall - r.cx), t = r.t, fade = e.over ? clamp(1 - e.fadeT / 90, 0, 1) : 1, H = r.vh, p = e.w.player, col = e.w.col;
  if (x < -150) { ctx.globalAlpha = fade * (0.5 + 0.2 * Math.sin(t * 0.3)); ctx.fillStyle = '#ffffff'; for (let y = H * 0.2; y < H; y += 10) ctx.fillRect(0, y, 4 + hash2(y, t >> 2, 3) * 16, 8); ctx.globalAlpha = 1; return; }
  ctx.globalAlpha = fade; const g = ctx.createLinearGradient(x - 380, 0, x - 10, 0); g.addColorStop(0, 'rgba(240,247,255,0.96)'); g.addColorStop(1, 'rgba(240,247,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, Math.max(0, x), H);
  let last = p.y + p.hr; const ground = (wx) => { const h = col.raycast(wx, p.y - 360, 0, 1, 1000, null); if (h) last = h.y; return last; };
  const puff = (R, wx, y, k) => { const c = cached(`snowpuff${R}-${k}`, R * 2, R * 2, (q) => { for (let j = -R; j < R; j += 2) for (let i = -R; i < R; i += 2) { const a = Math.atan2(j, i), d = Math.hypot(i, j) / (R * (0.86 + 0.09 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 7 + k * 2))); if (d > 1) continue; q.fillStyle = ['#8fa8d0', '#b8cce8', '#dce8f8', '#f4f9ff', '#ffffff'][clamp(Math.floor(2.4 - (i * 0.7 + j * 1.25) / R * 1.7 + (hash2(i, j, k) - 0.5) * 0.9), 0, 4)]; q.fillRect(i + R, j + R, 2, 2); } }); ctx.drawImage(c, Math.round(wx - r.cx - R), Math.round(y - r.cy - R)); };
  for (let i = Math.min(22, Math.ceil((x + 120) / 44)); i >= 0; i--) { const back = i * 44, wx = e.wall - back - 20 + Math.sin(t * 0.09 + i * 2.1) * 10, y0 = ground(wx), top = Math.min(330, 60 + back * 0.85), n = 2 + Math.floor(top / 58); for (let j = n - 1; j >= 0; j--) { const h = hash2(i, j, 6), up = mod(t * 0.01 + h, 1); puff([30, 42, 56, 70][clamp((back > 90 ? 1 : 0) + (h > 0.5 ? 1 : 0) + (j > 1 ? 1 : 0), 0, 3)], wx + (h - 0.5) * 40, y0 - 14 - ((j + up) / n) * top, (i + j) % 4); } if (i % 3 === 1) { const a = t * 0.14 + i, img = i % 2 ? r.S.snowball[0] : r.S.boulder[0]; r.sprite(ctx, img, wx + 22, y0 - 40 - Math.abs(Math.sin(a)) * 40, { rot: a }); } }
  for (let i = 0; i < 26; i++) { const k = mod(t * (3 + hash2(i, 61) * 3) + i * 13, 90); ctx.fillStyle = i % 3 ? '#ffffff' : '#c4d8f0'; ctx.fillRect(Math.round(x - 10 + k), Math.round(last - r.cy - 10 - hash2(i, 62) * 150 - k * 0.6 + k * k * 0.02), 4, 4); } ctx.globalAlpha = 1;
}

/** The sled under Flash. Called by drawMount. */
export function drawSled(r, ctx, p, x, y, left) { const n = [Math.sin(p.visAngle), -Math.cos(p.visAngle)], gx = x - n[0] * p.hr, gy = y - n[1] * p.hr; r.sprite(ctx, r.S.sled[0], gx + n[0] * 10 + r.cx, gy + n[1] * 10 + r.cy, { flip: left, rot: p.visAngle }); return [x + n[0] * 14, y + n[1] * 14]; }
