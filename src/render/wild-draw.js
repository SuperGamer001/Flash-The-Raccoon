// Draws what lives and grows on the planet's ground. renderer.js hands every entity to
// drawWild() first; false means it is one of the city's. Reads the simulation, never writes it.

import { text } from './text.js';
import { css, mix, bayer } from '../core/pixels.js';
import { isWild } from './theme-schema.js';
import { clamp, lerp, mod, hash2, TAU } from '../core/math.js';
import { drawPeak, drawSled } from './peak-draw.js';

const INK = '#1a1018';
const surface = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const made = new Map();
/** Pictures whose size comes from the level are painted once and kept. */
function cached(key, w, h, fn) { let c = made.get(key); if (!c) { c = surface(w, h); fn(c.getContext('2d')); if (made.size > 160) made.clear(); made.set(key, c); } return c; }

/** Stand a sprite on the ground: `bottom` is the row of the picture where the feet are. */
function stand(r, ctx, img, e, x, y, bottom, o = {}) { const k = bottom - img.height / 2 - e.hh, a = e.angle ?? 0; r.sprite(ctx, img, x + Math.sin(a) * k, y - Math.cos(a) * k, { flip: e.dir < 0, rot: a, ...o }); }
export const stars = (r, ctx, x, y, t, w = 14) => { for (let i = 0; i < 3; i++) { const a = t * 0.12 + i * 2.1; ctx.fillStyle = '#ffe23a'; ctx.fillRect(Math.round(x - r.cx + Math.cos(a) * w), Math.round(y - r.cy + Math.sin(a) * w * 0.3), 3, 3); } };

export function drawWild(r, ctx, e, w, x, y, t, flash) {
  const S = r.S, cx = r.cx, cy = r.cy, jig = t % 4 < 2 ? 1 : -1;
  switch (e.type) {
    case 'volt': case 'loosevolt': if (e.look !== 'bug') return false; /* bolts, as in the city, unless a volt is set to look like a bug */ if (e.type === 'loosevolt') { if (e.life > 60 || e.life % 4 < 2) r.sprite(ctx, S.bug[(t >> 1) % 4], e.x, e.y); } else r.sprite(ctx, S.bug[(t + (e.x | 0) >> 1) % 4], e.x + Math.round(Math.sin(t * 0.041 + e.x) * 2), e.y + Math.round(Math.sin(t * 0.07 + e.x * 0.05) * 3)); return true;
    case 'pod': r.sprite(ctx, S.pod[e.item][(t >> 4) % 2], x, y - 3 + Math.round(Math.sin(t * 0.05 + e.x))); return true;
    case 'campfire': r.sprite(ctx, S.campfire[e.on ? 1 + ((t >> 2) % 4) : 0], x, y + 7); if (e.on) for (let i = 0; i < 4; i++) { const k = mod(t + i * 17, 68); ctx.globalAlpha = 1 - k / 68; ctx.fillStyle = i % 2 ? '#ffb52e' : '#ffe98a'; ctx.fillRect(Math.round(x - cx + Math.sin(k * 0.1 + i * 2) * 9), Math.round(y - cy + 6 - k), 2, 2); } ctx.globalAlpha = 1; return true;
    case 'stonearch': drawArch(r, ctx, e, w, t); return true;
    case 'trailsign': r.sprite(ctx, S.trailsign[0], x, y - 2); r.signBubble(e, x, y); return true;
    case 'mushroom': { const k = e.fire > 14 ? 1 : 0, up = Math.cos(e.a) > 0.9, wob = e.fire > 0 && !k ? Math.sin(e.fire * 1.1) * e.fire * 0.35 : 0; r.sprite(ctx, S.mushroom[k], e.x + Math.sin(e.a) * (5 + wob), e.y - Math.cos(e.a) * (5 + wob), up ? {} : { rot: e.a }); return true; }
    case 'vine': drawVine(r, ctx, e, t); return true;
    case 'dandelion': { const k = e.gone > 0 ? clamp(1 - e.gone / 30, 0, 1) : 1; if (k > 0) { ctx.globalAlpha = k; r.sprite(ctx, S.glider[(t >> 4) % 2], x, y + 12 + Math.sin(t * 0.045 + e.x) * 4, { rot: Math.sin(t * 0.03 + e.x) * 0.1 }); ctx.globalAlpha = 1; } return true; }
    case 'geyser': case 'water': return true; // drawn before the ground, and after Flash
    case 'strider': if (e.cool === 0) r.sprite(ctx, S.striderIdle[0], x, y - 26 + (t % 90 < 45 ? 0 : 1), { flip: w.player.x < x - 60 }); return true;
    case 'nest': r.sprite(ctx, S.nest[0], x, y + 40); return true;
    case 'raft': drawRaft(r, ctx, e, x, y); return true;
    case 'lilypad': drawPad(r, ctx, e, x, y, t); return true;
    case 'leaf': if (e.vis > 0) { const L = Math.round(e.hw * 2); ctx.globalAlpha = e.vis; r.sprite(ctx, cached('leaf' + L, L + 20, 34, (q) => paintLeaf(q, L)), x, y + 8, { rot: e.lean }); ctx.globalAlpha = 1; } return true;
    case 'ledge': { const th = r.theme(e.d.x), L = Math.round(e.hw * 2); ctx.drawImage(cached(`ledge${L}${th.label}`, L + 2, 30, (q) => paintRock(q, th, L + 2, 30, L, true)), Math.round(x - e.hw - 1 - cx + (e.state === 1 ? jig : 0)), Math.round(y - 1 - cy)); return true; }
    case 'rockwall': { const th = r.theme(e.d.x), b = e.box; ctx.drawImage(cached(`rock${b.w}x${b.h}${th.label}`, b.w, b.h, (q) => paintRock(q, th, b.w, b.h, b.h, false)), Math.round(b.x - cx), Math.round(b.y - cy)); return true; }
    case 'thorns': drawThorns(r, ctx, e); return true;
    case 'mud': drawMud(r, ctx, e, t); return true;
    case 'boulder': { const n = e.next, k = clamp((e.get('period') - n) / 40, 0, 1); ctx.globalAlpha = k; r.sprite(ctx, (e.get('look') === 'snow' ? S.snowball : S.boulder)[0], x + (n < 34 ? jig : 0), y); ctx.globalAlpha = 1; return true; }
    case 'roller': { const img = (e.look === 'snow' ? S.snowball : S.boulder)[0], k = e.r / 26; ctx.save(); ctx.translate(Math.round(x - cx), Math.round(y - cy)); ctx.scale(k, k); ctx.rotate(e.turn); ctx.drawImage(img, -30, -30); ctx.restore(); return true; }
    case 'chestnuts': for (const q of e.rocks) if (q.warn > 0) { if (q.warn % 10 < 6) { ctx.fillStyle = '#5a7a1c'; ctx.fillRect(q.x - cx - 13, q.ey - cy - 3, 26, 3); text(ctx, '!', q.x - cx, q.ey - cy - 20, '#ffe23a', { align: 0.5, scale: 2, shadow: '#2a3a0c' }); } } else r.sprite(ctx, S.chestnut[0], q.x, q.y, { rot: q.y * 0.02 + q.s }); return true;
    case 'boar': { const run = e.state === 'charge', wind = e.state === 'wind'; stand(r, ctx, S.boar[(run ? t >> 1 : e.state === 'walk' ? t >> 3 : wind ? t >> 2 : 0) % 4], e, x + (wind ? jig : 0), y, 59, { flash: flash || (wind && t % 8 < 3) }); if (e.state === 'dazed') stars(r, ctx, x + e.dir * 22, y - 34, t); return true; }
    case 'quillback': stand(r, ctx, e.up ? S.quillbackUp[(t >> 3) % 2] : S.quillback[e.warn ? 0 : (t >> 3) % 4], e, x + (e.warn ? jig : 0), y, 49, { flash: flash || (e.warn && t % 10 < 3) }); if (e.reel) stars(r, ctx, x, y - 28, t); return true;
    case 'toad': stand(r, ctx, S.toad[e.state === 'hop' ? 1 : 0], e, x, y + (e.state === 'sit' && e.t > 50 ? 2 : 0), 42, { flash, rot: e.state === 'hop' ? clamp(e.vy * 0.05, -0.4, 0.4) * e.dir : e.angle }); return true;
    case 'wasp': r.sprite(ctx, S.wasp[(t >> 1) % 3], x + (e.state === 'aim' ? jig : 0), y, { flip: e.dir < 0, flash: flash || (e.state === 'aim' && t % 8 < 3), rot: e.state === 'sting' ? (Math.cos(e.a) < 0 ? e.a - Math.PI : e.a) : 0 }); return true;
    case 'shellback': if (e.state === 'walk') stand(r, ctx, S.shellback[(t >> 3) % 4], e, x, y, 46, { flash }); else stand(r, ctx, S.shell[0], e, x + (e.state === 'shell' && e.t > 210 ? jig : 0), y + (e.state === 'slide' ? (t >> 1) % 2 : 0), 33, { flash }); return true;
    case 'snapper': drawSnapper(r, ctx, e, x, y, t, flash); return true;
    case 'pike': if (e.soon) for (let i = 0; i < 5; i++) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(e.d.x - cx + Math.sin(t * 0.4 + i * 1.9) * 16), Math.round(e.d.y - cy - 2 - hash2(t >> 2, i) * 7), 3, 2); } r.sprite(ctx, S.pike[(t >> (e.out ? 2 : 3)) % 2], x, y, { flip: e.dir < 0, flash, rot: e.out ? (e.dir < 0 ? (e.a ?? 0) - Math.PI : e.a ?? 0) : Math.sin(t * 0.12) * 0.06 }); return true; // under water it swims in plain sight
    case 'mole': drawMole(r, ctx, e, x, y, t, flash); return true;
    case 'ram': { const low = e.state === 'tired', wind = e.state === 'wind'; stand(r, ctx, low ? S.ramLow[0] : S.ram[(t >> (e.state === 'thrust' ? 1 : 3)) % 4], e, x + (wind ? jig : 0), y, 63, { flash: flash || (wind && t % 8 < 3) }); if (low) stars(r, ctx, x + e.dir * 18, y - 32, t); return true; }
    case 'tusker': if (e.state !== 'sleep') drawTusker(r, ctx, e, x, y, t, flash); return true;
    case 'gravelmaw': if (e.state !== 'sleep') drawMaw(r, ctx, e, x, y, t, flash); return true;
    case 'freed': if (drawPeak(r, ctx, e, w, x, y, t, flash)) return true; if (e.kind === 'tusker') r.sprite(ctx, S.tuskerFree[(t >> (e.t > 60 ? 2 : 4)) % 4], x, y - 69, { flip: e.dir < 0 }); else clipped(ctx, e.floor - cy, () => { r.sprite(ctx, S.gravelbody[0], x, y + 40); r.sprite(ctx, S.gravelmawFree[0], x, y, { rot: -Math.PI / 2 + Math.sin(e.t * 0.09) * 0.4 }); }); return true;
    case 'shot': if (e.kind === 'clod') { r.sprite(ctx, S.clod[0], x, y, { rot: t * 0.12 }); return true; } if (e.kind === 'quill') { r.sprite(ctx, S.quill[0], x, y, { rot: Math.atan2(e.vy, e.vx) }); return true; } return drawPeak(r, ctx, e, w, x, y, t, flash);
    case 'wave': if (e.kind !== 'earth') return drawPeak(r, ctx, e, w, x, y, t, flash); for (let i = 0; i < 6; i++) { const h = 9 + ((t * 3 + i * 9) % 20), X = Math.round(x - cx - 18 + i * 6); ctx.fillStyle = INK; ctx.fillRect(X - 1, Math.round(y - cy + 11 - h), 8, h + 2); ctx.fillStyle = ['#7a5230', '#a8784a', '#5a3a22'][i % 3]; ctx.fillRect(X, Math.round(y - cy + 12 - h), 6, h); ctx.fillStyle = '#6cc03c'; ctx.fillRect(X, Math.round(y - cy + 12 - h), 6, 3); } return true;
  }
  return drawPeak(r, ctx, e, w, x, y, t, flash);
}

const clipped = (ctx, floor, fn) => { ctx.save(); ctx.beginPath(); ctx.rect(-4000, -4000, 9000, 4000 + floor); ctx.clip(); fn(); ctx.restore(); };

function drawArch(r, ctx, e, w, t) {
  const x = e.x - r.cx, y = e.y - r.cy; ctx.globalAlpha = w.finished ? 0.5 : 0.24; ctx.fillStyle = '#fff6c0'; ctx.fillRect(Math.round(x - 40), Math.round(y - 36), 80, 100);
  for (let i = 0; i < 26; i++) { const k = mod(t * (0.7 + hash2(i, 3) * 0.6) + i * 23, 110), a = Math.min(1, k / 16, (110 - k) / 16); ctx.globalAlpha = a * 0.9; ctx.fillStyle = ['#b4e65c', '#ffffff', '#ffe98a', '#8dffb0'][i % 4]; ctx.fillRect(Math.round(x + Math.sin(k * 0.06 + i * 1.7) * 36), Math.round(y + 62 - k * 0.92), i % 3 ? 3 : 5, 3); } ctx.globalAlpha = 1;
  r.sprite(ctx, r.S.stonearch[0], e.x, e.y - 10);
}

function drawVine(r, ctx, e, t) {
  const x0 = e.d.x - r.cx, y0 = e.d.y - r.cy, s = Math.sin(e.a), c = Math.cos(e.a), n = Math.floor(e.len / 3), slack = clamp(-e.va * 260, -14, 14); if (x0 < -e.len - 60 || x0 > r.vw + e.len + 60) return;
  const at = (q) => { const l = q * 3, b = Math.sin((l / e.len) * Math.PI) * slack; return [x0 + s * l + c * b, y0 + c * l - s * b]; };
  for (const [o, col, k] of [[0, INK, 7], [0, '#4a6a24', 5], [-1, '#86b040', 2]]) { ctx.fillStyle = col; for (let q = 0; q <= n; q++) { const [x, y] = at(q); ctx.fillRect(Math.round(x - k / 2 + o), Math.round(y - 2), k, 4); } }
  for (let q = 5; q < n; q += 7) { const [x, y] = at(q), d = (q / 7) & 1 ? 1 : -1; ctx.fillStyle = INK; ctx.fillRect(Math.round(x + (d > 0 ? 2 : -11)), Math.round(y - 3), 9, 6); ctx.fillStyle = d > 0 ? '#58ab42' : '#9cd85c'; ctx.fillRect(Math.round(x + (d > 0 ? 3 : -10)), Math.round(y - 2), 7, 4); }
  if (!e.held && e.cool === 0) { const [x, y] = at(n); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 0.12); ctx.strokeStyle = '#f4ffb0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  r.sprite(ctx, r.S.vineTip[0], e.d.x + s * e.len, e.d.y + c * e.len + 6, { rot: -e.a }); r.sprite(ctx, r.S.vineTip[0], e.d.x - 7, e.d.y - 6, { rot: 1.2 }); r.sprite(ctx, r.S.vineTip[0], e.d.x + 7, e.d.y - 6, { rot: -1.2 });
}

/** The vent and its column. Drawn before the ground, like the updrafts of the city. */
export function drawGeyser(r, ctx, e) {
  const w = e.get('width'), h = e.get('height') * e.level, x = e.x - r.cx, y = e.y - r.cy, t = r.t; if (x < -w - 60 || x > r.vw + w + 60 || y < -40 || y - e.get('height') > r.vh + 40) return;
  if (h > 4) {
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#a8e4f4'; for (let q = 0; q < h; q += 6) { const k = q / h, hw = (w / 2) * (0.34 + 0.4 * k) + Math.sin(q * 0.09 - t * 0.5) * 3; ctx.fillRect(Math.round(x - hw), Math.round(y - q - 6), Math.round(hw * 2), 6); } ctx.globalAlpha = 1;
    for (let i = 0; i < w / 3; i++) { const s = hash2(i, 5), q = mod(t * (7 + s * 5) + s * 900, h), k = q / h, X = (hash2(i, 6) - 0.5) * w * (0.4 + 0.5 * k); ctx.globalAlpha = 0.85; ctx.fillStyle = i % 3 ? '#ffffff' : '#7cd0ec'; ctx.fillRect(Math.round(x + X), Math.round(y - q), 2 + (i % 2), 10 + s * 14); }
    for (let i = 0; i < 12; i++) { const a = t * 0.05 + i * 2.4, R = 12 + hash2(i, 7) * 14; ctx.globalAlpha = 0.75; ctx.fillStyle = i % 2 ? '#ffffff' : '#c8f0fc'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * w * 0.42, y - h + Math.sin(a * 1.7) * 10, R * 0.6, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
  } else if (e.warn) for (let i = 0; i < 9; i++) { const k = mod(t * 2 + i * 9, 40); ctx.globalAlpha = 1 - k / 40; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x - 14 + hash2(i, 8) * 28), Math.round(y - 14 - k), 4, 4); }
  ctx.globalAlpha = 1; r.sprite(ctx, r.S.vent[0], e.x + (e.warn && t % 4 < 2 ? 1 : 0), e.y - 11);
}

const floors = new WeakMap();
/** The bed of a lake: how deep the water is every four pixels. The ground hides what is below it. */
function bed(e) { let f = floors.get(e); if (!f) { const { col } = e.w, h = e.get('height'), n = Math.ceil((e.hw * 2) / 4); f = new Float32Array(n); for (let i = 0; i < n; i++) { const x = e.x - e.hw + i * 4 + 2, hit = col.isInside(x, e.y + 2, null) ? { y: e.y } : col.raycast(x, e.y + 1, 0, 1, h, null, { solidOnly: true }); f[i] = hit ? Math.min(h, hit.y - e.y) : h; } floors.set(e, f); } return f; }

/** The depths, drawn before the ground: what is in the distance does not show through a lake. */
export function drawDepths(r, ctx, e) {
  const h = e.get('height'), x0 = Math.max(0, Math.round(e.x - e.hw - r.cx)), x1 = Math.min(r.vw, Math.round(e.x + e.hw - r.cx)), y = Math.round(e.y - r.cy), th = r.theme(e.x); if (x1 <= x0 || y > r.vh || y + h < 0) return;
  const g = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 420)); g.addColorStop(0, css(mix('#4aa4d4', th.sky[1], 0.35))); g.addColorStop(0.4, css(mix('#2470a8', th.sky[0], 0.25))); g.addColorStop(1, css(mix('#0e2c54', th.sky[0], 0.15))); ctx.fillStyle = g; ctx.fillRect(x0, y + 3, x1 - x0, h - 3);
  for (let i = Math.floor((r.cx + x0) / 120); i * 120 < r.cx + x1 + 200; i++) { const X = i * 120 + hash2(i, 43) * 80 - r.cx, w = 16 + hash2(i, 44) * 34, l = Math.min(h - 4, 90 + hash2(i, 45) * 190); ctx.globalAlpha = 0.07 + 0.04 * Math.sin(r.t * 0.02 + i * 2); ctx.fillStyle = '#e8fcff'; ctx.beginPath(); ctx.moveTo(clamp(X, x0, x1), y + 4); ctx.lineTo(clamp(X + w, x0, x1), y + 4); ctx.lineTo(clamp(X + w - l * 0.5, x0, x1), y + l); ctx.lineTo(clamp(X - l * 0.5, x0, x1), y + l); ctx.fill(); } ctx.globalAlpha = 1; // light from above
}

/** The water in front of Flash, and its surface. */
export function drawWater(r, ctx, e) {
  const h = e.get('height'), t = r.t, x0 = Math.max(0, Math.round(e.x - e.hw - r.cx)), x1 = Math.min(r.vw, Math.round(e.x + e.hw - r.cx)), y = Math.round(e.y - r.cy), f = bed(e), flow = e.get('flow'), th = r.theme(e.x); if (x1 <= x0 || y > r.vh + 8 || y + h < -8) return;
  const top = css(mix('#58b4e0', th.sky[1], 0.3)), low = css(mix('#123c6c', th.sky[0], 0.25)), g = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 420)); g.addColorStop(0, top); g.addColorStop(1, low); ctx.fillStyle = g; ctx.globalAlpha = 0.4; ctx.beginPath(); const at = (x) => f[clamp(Math.floor((x + r.cx - e.x + e.hw) / 4), 0, f.length - 1)], wave = (x) => Math.round(Math.sin((x + r.cx) * 0.035 - t * (0.05 + flow * 0.02)) * 1.6 + Math.sin((x + r.cx) * 0.013 + t * 0.031) * 1.6);
  for (let x = x0; x < x1; x += 4) { const d = at(x); if (d > 2) ctx.rect(x, y + wave(x), Math.min(4, x1 - x), d - wave(x)); } ctx.fill();
  for (let i = 0; i < (x1 - x0) / 26; i++) { const wx = Math.floor(r.cx / 26) * 26 + i * 26, s = hash2(wx, 41), X = Math.round(wx + mod(s * 50 + t * (0.15 + flow * 0.5), 26) - r.cx), Y = 12 + s * Math.min(h, 380); if (X < x0 || X > x1 || Y > at(X) - 6) continue; ctx.globalAlpha = 0.16 + 0.12 * Math.sin(t * 0.03 + wx); ctx.fillStyle = '#d8f8ff'; ctx.fillRect(X, y + Math.round(Y), 14 + s * 22, 2); }
  ctx.globalAlpha = 0.95; for (let x = x0; x < x1; x += 4) { if (at(x) <= 2) continue; const v = wave(x), k = hash2((x + r.cx - Math.round(t * (0.2 + flow * 0.6))) >> 3, 42); ctx.fillStyle = '#eafcff'; ctx.fillRect(x, y + v, Math.min(4, x1 - x), k > 0.6 ? 3 : 2); if (k > 0.8) { ctx.fillStyle = '#a8e4f4'; ctx.fillRect(x, y + v + 5, 4, 2); } }
  ctx.globalAlpha = 1;
}

function drawRaft(r, ctx, e, x, y) {
  const w = Math.round(e.hw * 2), X = Math.round(x - e.hw - r.cx), Y = Math.round(y - r.cy); ctx.globalAlpha = e.vis ?? 1;
  ctx.drawImage(cached('raft' + w, w + 4, 26, (q) => {
    for (const [oy, d] of [[9, 8], [0, 0]]) { q.fillStyle = INK; q.beginPath(); q.roundRect(d, oy, w + 4 - d * 2, 15, 7); q.fill(); q.fillStyle = oy ? '#6b4426' : '#9a6a3c'; q.beginPath(); q.roundRect(d + 1, oy + 1, w + 2 - d * 2, 13, 6); q.fill(); q.fillStyle = oy ? '#80502c' : '#c99a5e'; q.fillRect(d + 7, oy + 2, w - 12 - d * 2, 3); q.fillStyle = '#54321f'; for (let i = 14; i < w - 16; i += 23) q.fillRect(d + i, oy + 7 + ((i * 7) % 4), 12, 1); }
    for (const k of [0.18, 0.5, 0.82]) { q.fillStyle = INK; q.fillRect(w * k - 4, 0, 11, 24); q.fillStyle = '#e0c890'; q.fillRect(w * k - 3, 1, 9, 22); q.fillStyle = '#a8875a'; for (let i = 3; i < 22; i += 4) q.fillRect(w * k - 3, i, 9, 1); }
    for (const X2 of [5, w - 3]) { q.fillStyle = '#ecca90'; q.beginPath(); q.ellipse(X2, 7.5, 3.4, 5.6, 0, 0, 7); q.fill(); q.fillStyle = '#80502c'; q.beginPath(); q.ellipse(X2, 7.5, 1.4, 2.6, 0, 0, 7); q.fill(); }
  }), X - 2, Y - 1); ctx.globalAlpha = 1;
}

function drawPad(r, ctx, e, x, y, t) {
  const w = Math.round(e.hw * 2), k = e.sink / 46; if (k > 0.97) return; ctx.globalAlpha = 1 - k * 0.6;
  ctx.drawImage(cached('pad' + w, w + 8, 34, (q) => { const c = w / 2 + 4; for (const [col, dy, m] of [[INK, 17, 0], ['#2f7a38', 17, 1.4], ['#58ab42', 15, 3], ['#8cd050', 14, 7]]) { q.fillStyle = col; q.beginPath(); q.ellipse(c, dy, w / 2 + 2 - m, 8 - m * 0.55, 0, 0, 7); q.fill(); } q.strokeStyle = '#3c8c3c'; q.lineWidth = 1; for (let i = -3; i <= 3; i++) { q.beginPath(); q.moveTo(c, 14); q.lineTo(c + i * w * 0.13, i % 2 ? 9 : 19); q.stroke(); } if (w > 60) for (const [dx, dy, col] of [[-5, 0, '#ff9ac0'], [5, 0, '#ff9ac0'], [0, -4, '#ffd0e4'], [0, 1, '#ffe98a']]) { q.fillStyle = INK; q.beginPath(); q.arc(c + w * 0.3 + dx, 8 + dy, 5.5, 0, 7); q.fill(); q.fillStyle = col; q.beginPath(); q.arc(c + w * 0.3 + dx, 8 + dy, 4.4, 0, 7); q.fill(); } }), Math.round(x - w / 2 - 4 - r.cx), Math.round(y - 11 - r.cy + (e.ridden ? 0 : Math.sin(t * 0.05 + e.d.x) * 1.4))); ctx.globalAlpha = 1;
}

/** A leaf as long as a boat, curled up at both ends. */
function paintLeaf(q, w) {
  const c = w / 2 + 10; for (let i = 0; i <= w + 14; i++) { const u = (i / (w + 14)) * 2 - 1, y = 9 - Math.abs(u) ** 3 * 7, h = 13 * Math.sqrt(Math.max(0, 1 - u * u)) + 1, X = Math.round(c - (w + 14) / 2 + i); q.fillStyle = INK; q.fillRect(X, y - 1, 1, h + 3); q.fillStyle = '#b8e468'; q.fillRect(X, y, 1, 3); q.fillStyle = (i >> 1) % 9 === 0 ? '#d8f498' : u < -0.1 ? '#6cb83c' : '#4c9834'; q.fillRect(X, y + 3, 1, Math.max(0, h - 3)); if (h > 9) { q.fillStyle = '#2f7028'; q.fillRect(X, y + h - 2, 1, 2); } }
  q.fillStyle = INK; q.fillRect(w + 12, 0, 7, 5); q.fillStyle = '#9a6a3c'; q.fillRect(w + 12, 1, 6, 3);
}

function paintRock(q, th, w, h, size, shelf) {
  const R = th.rock.map(css), cap = th.cap.map(css), low = (x) => (shelf ? 14 + hash2(x >> 3, size, 5) * 13 * Math.min(1, Math.min(x, w - x) / 14) : h), n = shelf ? 2 : Math.max(1, Math.round(h / 34)), gap = h / n;
  for (let x = 0; x < w; x += 1) { const H = Math.round(low(x)); q.fillStyle = INK; q.fillRect(x, 0, 1, H); if (x < 1 || x > w - 2) continue; for (let y = 1; y < H - 1; y += 2) { const row = Math.floor(y / gap), off = (row % 2) * 17, u = (x + off + hash2(row, 7) * 8) % 38, v = y % gap; q.fillStyle = u < 1.5 || v < 1.5 ? INK : v < 5 || u < 4 ? R[2] : hash2(x >> 2, y >> 2, size) > 0.72 || v > gap - 6 ? R[0] : R[1]; q.fillRect(x, y, 1, 2); } }
  q.strokeStyle = INK; q.lineWidth = 2; for (let i = 0; i < (w * h) / 1400 + 2; i++) { let x = hash2(i, size) * w, y = hash2(i, size, 2) * (shelf ? 12 : h); q.beginPath(); q.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (hash2(i, k, 3) - 0.5) * 18; y += 3 + hash2(i, k, 4) * 7; q.lineTo(x, y); } q.stroke(); } // the cracks say that it will not hold
  if (shelf) for (let x = 1; x < w - 1; x++) { q.fillStyle = cap[2]; q.fillRect(x, 1, 1, 2); q.fillStyle = cap[1]; q.fillRect(x, 3, 1, hash2(x >> 1, 6) * 4); }
}

/** Briars. They have to be seen at full speed on any ground: a dark outline, pale thorns with red tips, and a red foot like the spikes in the city. */
function drawThorns(r, ctx, e) {
  const w = e.get('width'), s = e.get('side'); ctx.save(); ctx.translate(Math.round(e.x - r.cx), Math.round(e.y - r.cy)); ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[s]);
  ctx.drawImage(cached('thorns' + w, w + 12, 40, (q) => {
    const n = Math.max(1, Math.round(w / 16)), step = w / n, spikes = []; for (let i = 0; i < n; i++) spikes.push([6 + (i + 0.5) * step, 22 + Math.round(hash2(i, 1) * 9), Math.round((hash2(i, 2) - 0.5) * 7)]);
    const stems = []; for (let i = 0; i < w / 26; i++) stems.push([6 + i * 26, 10 + hash2(i, 3) * 6]);
    for (const [lw, col] of [[8, '#12040c'], [5, '#8a1f3a'], [2, '#e0566a']]) { q.strokeStyle = col; q.lineWidth = lw; for (const [x, h] of stems) { q.beginPath(); q.moveTo(Math.max(5, x - 8), 38); q.quadraticCurveTo(x + 13, 38 - h * 2, Math.min(w + 7, x + 34), 38); q.stroke(); } }
    for (const [x, h, lean] of spikes) for (let y = 0; y < h; y++) { const u = y / h, half = 0.6 + u * 6, X = x + lean * (1 - u), Y = 39 - h + y; q.fillStyle = '#12040c'; q.fillRect(Math.round(X - half - 1.5), Y, Math.round(half * 2 + 3), 1); q.fillStyle = y < h * 0.32 ? '#ff3048' : '#fff2dc'; q.fillRect(Math.round(X - half), Y, Math.max(1, Math.round(half)), 1); q.fillStyle = y < h * 0.32 ? '#c01030' : '#d8a888'; q.fillRect(Math.round(X), Y, Math.max(1, Math.round(half)), 1); }
    q.fillStyle = '#12040c'; q.fillRect(4, 36, w + 4, 4); q.fillStyle = '#ff3048'; q.fillRect(6, 37, w, 3);
  }), Math.round(-w / 2 - 6), -38); ctx.restore();
}

function drawMud(r, ctx, e, t) {
  const w = e.get('width'), x0 = Math.max(-4, Math.round(e.x - w / 2 - r.cx)), x1 = Math.min(r.vw + 4, Math.round(e.x + w / 2 - r.cx)), y = Math.round(e.y - r.cy);
  for (let x = x0; x < x1; x += 2) { const u = Math.min(x - Math.round(e.x - w / 2 - r.cx), Math.round(e.x + w / 2 - r.cx) - x), d = Math.min(14, 3 + u * 0.5), s = Math.round(Math.sin((x + r.cx) * 0.09 + t * 0.03) * 1.2); ctx.fillStyle = '#3a2414'; ctx.fillRect(x, y - 2 + s, 2, d + 2); ctx.fillStyle = '#8a5c34'; ctx.fillRect(x, y - 2 + s, 2, 2); ctx.fillStyle = '#5a3a20'; ctx.fillRect(x, y + s, 2, Math.max(0, d - 6)); }
  for (let i = 0; i < w / 46; i++) { const k = mod(t + hash2(i, 9) * 300, 90), X = Math.round(e.x - w / 2 + 14 + hash2(i, 10) * (w - 28) - r.cx); if (k < 40) { const q = Math.round(2 + k * 0.1); ctx.fillStyle = INK; ctx.fillRect(X - q - 1, y - q - 2, q * 2 + 2, q + 2); ctx.fillStyle = '#a87848'; ctx.fillRect(X - q, y - q - 1, q * 2, q); } }
}

function drawSnapper(r, ctx, e, x, y, t, flash) {
  const bx = e.d.x - r.cx, by = e.base - r.cy, hx = x - r.cx, hy = y - r.cy + 10, open = e.state === 'snap' || e.state === 'wind', bow = e.state === 'tired' ? 26 : 10 * Math.sin(t * 0.05);
  for (const [w, c] of [[9, INK], [7, '#2f7a38'], [3, '#8cd050']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + bow * e.dir, (by + hy) / 2 - (e.state === 'tired' ? 40 : 0), hx, hy); ctx.stroke(); }
  for (const s of [-1, 1]) { ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + s * 15, by - 21); ctx.lineTo(bx + s * 37, by - 10); ctx.lineTo(bx + s * 21, by); ctx.fill(); ctx.fillStyle = s < 0 ? '#9cd85c' : '#3f9440'; ctx.beginPath(); ctx.moveTo(bx + s * 2, by - 1); ctx.lineTo(bx + s * 15, by - 18); ctx.lineTo(bx + s * 33, by - 10); ctx.lineTo(bx + s * 20, by - 1); ctx.fill(); }
  const tired = e.state === 'tired', rot = tired ? 0.5 * e.dir : (-Math.PI / 2 + e.lean * 0.012) * 1; r.sprite(ctx, r.S.snapper[open ? 1 : 0], x + (e.state === 'wind' && t % 4 < 2 ? 1 : 0), y - (tired ? 0 : 4), { flash: flash || (e.state === 'wind' && t % 8 < 3), rot, flip: tired && e.dir < 0 }); if (tired) stars(r, ctx, x, y - 26, t);
}

function drawMole(r, ctx, e, x, y, t, flash) {
  const X = Math.round(x), show = e.up > 0.02; if (show) clipped(ctx, e.ground - r.cy + 1, () => r.sprite(ctx, r.S.mole[e.throwT > 0 ? 1 : 0], x, y - 4, { flip: e.dir < 0, flash }));
  if (e.state !== 'down' || show) r.sprite(ctx, r.S.mound[0], X + (e.state === 'warn' && t % 4 < 2 ? 1 : 0), e.ground - 6); else { ctx.fillStyle = '#5a3a22'; ctx.fillRect(X - r.cx - 12, Math.round(e.ground - r.cy) - 4, 24, 5); ctx.fillStyle = '#80502c'; ctx.fillRect(X - r.cx - 8, Math.round(e.ground - r.cy) - 6, 15, 3); }
}

function drawTusker(r, ctx, e, x, y, t, flash) {
  const S = r.S, cx = r.cx, cy = r.cy, run = e.state === 'charge' && e.t >= 46 && !e.daze, paw = e.state === 'charge' && e.t < 46, up = e.stand - e.y > 20;
  if (e.state === 'stomp' && up) { const k = clamp(1 - (e.stand - y) / 260, 0.3, 1); ctx.globalAlpha = 0.35; ctx.fillStyle = '#1a0c14'; ctx.beginPath(); ctx.ellipse(x - cx, e.floor - cy, 86 * k, 9 * k, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  if (paw && t % 8 < 5) { ctx.globalAlpha = 0.24; ctx.fillStyle = '#ff5a3a'; const a = e.dir > 0 ? x : e.x0, b = e.dir > 0 ? e.x1 : x; ctx.fillRect(a - cx, e.floor - 74 - cy, b - a, 74); ctx.globalAlpha = 1; }
  const rot = e.state === 'dying' ? 0 : up ? clamp((e.py - e.y) * -0.012, -0.2, 0.2) * e.dir : e.kickT > 0 ? -0.09 * e.dir : paw ? 0.05 * e.dir : 0;
  r.sprite(ctx, S.tusker[(run ? t >> 1 : paw ? (t >> 2) % 2 : t >> 3) % 4], x + (e.state === 'dying' ? (hash2(t, 9) - 0.5) * 10 : 0) - e.dir * 12, y - 25, { flip: e.dir < 0, flash, rot }); if (e.daze) stars(r, ctx, x + e.dir * 56, y - 62, t, 26);
}

/** The head goes first. The body follows the way it came, and the ground hides the rest. */
function drawMaw(r, ctx, e, x, y, t, flash) {
  const S = r.S, cy = r.cy, shake = e.state === 'dying' ? (hash2(t, 9) - 0.5) * 10 : 0, body = []; let px = x, py = y, need = 40; if (e.state === 'editor') py = y = e.floor - 90;
  for (const [qx, qy] of e.trail) { let d = Math.hypot(qx - px, qy - py); while (d >= need && body.length < 11) { const k = need / d; px = lerp(px, qx, k); py = lerp(py, qy, k); body.push([px, py]); d = Math.hypot(qx - px, qy - py); need = 34; } if (d < need) { need -= d; px = qx; py = qy; } if (need <= 0) need = 34; }
  while (body.length < 6) { const [lx, ly] = body.at(-1) ?? [x, y + 8]; body.push([lx, ly + 34]); } // standing still it reaches straight down
  clipped(ctx, e.floor - cy + 2, () => {
    for (let i = body.length - 1; i >= 0; i--) { const [bx, by] = body[i], [ax, ay] = body[i - 1] ?? [x, y]; r.sprite(ctx, S.gravelbody[i < 5 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3], bx + shake, by, { rot: Math.atan2(ay - by, ax - bx), flash: flash && i % 2 === 0 }); }
    const a = e.state === 'spit' && !e.under ? (e.side < 0 ? -0.35 : Math.PI + 0.35) : e.state === 'editor' ? -1.2 : e.a, back = Math.cos(a) < 0; r.sprite(ctx, S.gravelmaw[e.spitT > 0 || e.state === 'burst' || e.state === 'arc' || t % 40 < 8 ? 1 : 0], x + shake, y, { rot: back ? -a : a, up: back, flash });
  });
  if (e.under && e.state !== 'dying' && (e.state === 'burst' || e.state === 'spit' || e.state === 'arc')) for (let i = 0; i < 9; i++) { const h = 4 + hash2(t >> 1, i) * 16; ctx.fillStyle = INK; ctx.fillRect(Math.round(x - r.cx - 46 + i * 11), Math.round(e.floor - cy - h), 11, h + 2); ctx.fillStyle = ['#7a5230', '#a8784a', '#80848c'][i % 3]; ctx.fillRect(Math.round(x - r.cx - 45 + i * 11), Math.round(e.floor - cy - h + 1), 9, h); }
}

/** A herd of boars on the run, in a cloud of its own dust. */
/** One ball of dust, lit from the upper left, with a ragged edge. */
function paintPuff(q, R, seed) {
  const n = Math.ceil(R / 2), ramp = ['#8f6a48', '#ad8659', '#cba473', '#e2c08e', '#f3dab0'];
  for (let y = -n; y < n; y++) for (let x = -n; x < n; x++) {
    const a = Math.atan2(y, x), d = Math.hypot(x + 0.5, y + 0.5) / (n * (0.86 + 0.09 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 7 + seed * 2))), b = bayer(x + 64, y + 64);
    if (d > 1 || d > 0.84 && b < (d - 0.84) * 6) continue;
    q.fillStyle = ramp[clamp(Math.floor(2.2 - (x * 0.7 + y * 1.25) / n * 1.7 + (b - 0.5) * 1.1 - (d > 0.8 ? 0.5 : 0)), 0, 4)]; q.fillRect((x + n) * 2, (y + n) * 2, 2, 2);
  }
}
const PUFFS = [26, 38, 52, 66];

export function drawStampede(r, ctx, e) {
  const x = Math.round(e.wall - r.cx), t = r.t, fade = e.over ? clamp(1 - e.fadeT / 90, 0, 1) : 1, W = r.vw, H = r.vh, p = e.w.player, col = e.w.col;
  if (x < -110) { ctx.globalAlpha = fade * (0.4 + 0.2 * Math.sin(t * 0.3)); ctx.fillStyle = '#d8b080'; for (let y = H * 0.3; y < H; y += 12) ctx.fillRect(0, y, 4 + hash2(y, t >> 2, 3) * 14, 9); ctx.globalAlpha = 1; return; }
  let last = p.y + p.hr; const ground = (wx) => { const h = col.raycast(wx, p.y - 330, 0, 1, 900, null); if (h) last = h.y; return h ? h.y : null; };
  const puff = (k, seed, wx, y) => { const R = PUFFS[k], c = cached(`puff${k}-${seed}`, R * 2, R * 2, (q) => paintPuff(q, R, seed * 1.9)); ctx.drawImage(c, Math.round(wx - r.cx - R), Math.round(y - r.cy - R)); };
  ctx.globalAlpha = fade;
  if (x > 60) { const g = ctx.createLinearGradient(x - 420, 0, x - 20, 0); g.addColorStop(0, 'rgba(214,176,124,0.85)'); g.addColorStop(1, 'rgba(214,176,124,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, x, H); } // the air behind them is full of it
  // The dust rolls along the ground, higher the longer they have passed. Every column boils upwards.
  for (let i = Math.min(26, Math.ceil((x + 80) / 40)); i >= 0; i--) {
    const back = 46 + i * 40, wx = e.wall - back + Math.sin(t * 0.07 + i * 2.3) * 9; ground(wx); const top = Math.min(300, 34 + back * 0.62), n = 1 + Math.floor(top / 62);
    for (let j = n - 1; j >= 0; j--) { const h = hash2(i, j, 5), up = mod(t * 0.006 + h, 1); puff(clamp((j ? 1 : 0) + (back > 150 ? 1 : 0) + (h > 0.5 ? 1 : 0), 0, 3), (i * 3 + j) % 4, wx + (h - 0.5) * 34, last - 12 - (j + up) / n * top); }
  }
  for (let i = 8; i >= 0; i--) {
    const wx = e.wall - 24 - i * 44 + Math.sin(t * 0.08 + i * 1.7) * 14, g = ground(wx); if (g === null || wx - r.cx < -60 || wx - r.cx > W + 60) continue;
    const hop = Math.abs(Math.sin(t * 0.32 + i * 1.3)) * 9; r.sprite(ctx, r.S.boar[(t + i * 3 >> 1) % 4], wx, g - 29 - hop, { rot: Math.sin(t * 0.32 + i * 1.3) * 0.1 });
    if (i % 2 === 0) puff(0, i % 4, wx - 34, g - 8 - mod(t * 0.7 + i * 9, 22)); // kicked up by the hoofs
  }
  ctx.globalAlpha = 1;
}

/** What Flash rides or holds on to. `under` is drawn before him, the rest after. Returns how to draw him, if differently. */
export function drawMount(r, ctx, p, w, x, y, left) {
  const S = r.S; if (p.drift > 0) { r.sprite(ctx, S.glider[(w.frame >> 4) % 2], x + r.cx + p.facing * 3, y + r.cy - 80, { rot: clamp(p.vx * 0.03, -0.25, 0.25) }); return null; }
  if (p.sled) return drawSled(r, ctx, p, x, y, left);
  if (!p.steed) return null;
  const a = p.visAngle, n = [Math.sin(a), -Math.cos(a)], gx = x - n[0] * p.hr, gy = y - n[1] * p.hr, run = p.mode === 'grind' || !p.grounded ? 1 : Math.floor(mod((p.x * p.facing) / 30, 6)), idle = p.grounded && Math.abs(p.gsp) < 0.4;
  r.sprite(ctx, idle ? S.striderIdle[0] : S.strider[run], gx + n[0] * 48 + r.cx, gy + n[1] * 48 + r.cy, { flip: left, rot: a }); return [gx + n[0] * 82, gy + n[1] * 82];
}
