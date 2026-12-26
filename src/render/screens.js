// Title, pause, controls and results screens.
import { PixelBuffer } from '../core/pixels.js';
import { text } from './text.js';
import { toCanvas } from './renderer.js';
import { paintChunk, preparePieces } from './terrain.js';
import { corruptionArc } from '../game/level.js';

const W = 640, H = 360, SH = '#141030';
let logo = null, deck = null;

/** The cyan block letters with the fat yellow outline from the FLASH cover art. */
function buildLogo() {
  const L = { F: ['11111', '10000', '11110', '10000', '10000'], L: ['10000', '10000', '10000', '10000', '11111'], A: ['11111', '10001', '11111', '10001', '10001'], S: ['11111', '10000', '11111', '00001', '11111'], H: ['10001', '10001', '11111', '10001', '10001'] };
  const k = 13, b = new PixelBuffer(5 * (5 * k + k) + 30, 5 * k + 40), m = new PixelBuffer(b.w, b.h);
  [...'FLASH'].forEach((c, i) => L[c].forEach((r, y) => [...r].forEach((v, x) => { if (v === '1') m.rect(14 + i * 6 * k + x * k, 14 + y * k, k, k, '#19f0ff'); })));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.get(x, y) >>> 24) b.ellipse(x + 3, y + 8, 9, 9, '#2a1450');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.get(x, y) >>> 24) b.ellipse(x, y, 8, 8, '#ffe81a');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.get(x, y) >>> 24) b.px(x, y, y < 32 ? '#a8fbff' : y > 62 ? '#0cc4e0' : '#19f0ff');
  return toCanvas(b);
}

export function drawTitle(app, r) {
  const ctx = r.ctx, t = r.t; ctx.globalAlpha = 1;
  // the places of the game drift by behind the logo
  const cyc = ['haven', 'dusk', 'lantern', 'garden', 'dawn', 'windward', 'calm'].filter((k) => app.themes[k]), n = cyc.length, per = 900, i = Math.floor(t / per) % n, k = Math.max(0, ((t % per) - per + 160) / 160);
  r.drawBg(ctx, r.background(cyc[i]), t * 1.6, 1500, 1);
  if (k > 0) { ctx.globalAlpha = k; r.drawBg(ctx, r.background(cyc[(i + 1) % n]), t * 1.6, 1500, k); ctx.globalAlpha = 1; }
  if (!deck) { const lv = { zones: [{ x: 0, theme: 'haven', corruption: 0 }], loops: [], rails: [], terrain: [{ points: [[-2000, 70], [4000, 70], [4000, 700], [-2000, 700]] }] }; deck = cyc.map((n) => { lv.zones[0].theme = n; return toCanvas(paintChunk(lv, preparePieces(lv), app.themes, 0, 0)); }); }
  const gx = -((t * 9) % 256); for (let x = gx; x < W; x += 256) ctx.drawImage(deck[i], x, H - 122);
  const run = app.animations.animations.sprint; r.drawCell(ctx, app.sheets.right, run.frames[(t >> 1) % run.frames.length], 150 + Math.sin(t * 0.013) * 24, H - 52 - 29, {});
  logo ??= buildLogo(); ctx.drawImage(logo, Math.round((W - logo.width) / 2) + 4, 26 + Math.round(Math.sin(t * 0.03) * 3));
  text(ctx, 'THE RACOON', W / 2, 122, '#ffffff', { align: 0.5, scale: 3, shadow: SH });
  if (app.screen === 'title') { menu(ctx, app, 426, 170); text(ctx, 'F1 DEV PANEL  F2 ANIMATIONS  F3 LEVELS  F4 SOUND  F11 FULLSCREEN  M MUTE', W / 2, H - 14, '#ffffff', { align: 0.5, shadow: SH }); }
}

function menu(ctx, app, x, y, gap = 20) {
  app.items.forEach(([label], i) => { const on = i === app.menu; if (on) { ctx.fillStyle = '#141030cc'; ctx.fillRect(x - 96, y + i * gap - 5, 192, 17); ctx.fillStyle = '#ffe81a'; ctx.fillRect(x - 96, y + i * gap - 5, 3, 17); ctx.fillRect(x + 93, y + i * gap - 5, 3, 17); } text(ctx, label, x, y + i * gap, on ? '#ffe81a' : '#ffffff', { align: 0.5, shadow: SH }); });
}

export function drawPause(app, r) {
  const ctx = r.ctx; ctx.fillStyle = '#0b0818b8'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 92, '#19f0ff', { align: 0.5, scale: 4, shadow: SH }); menu(ctx, app, W / 2, 160, 22);
  text(ctx, app.fromTool ? 'ESC: BACK TO THE TOOL' : 'ESC: RESUME', W / 2, H - 30, '#b3add9', { align: 0.5 });
}

export function drawControls(app, r) {
  const ctx = r.ctx; ctx.fillStyle = '#0b0818dd'; ctx.fillRect(40, 20, W - 80, H - 40); text(ctx, 'CONTROLS', W / 2, 32, '#ffe81a', { align: 0.5, scale: 2 });
  const rows = [['ARROWS / WASD', 'RUN, LOOK, CROUCH'], ['SPACE / Z', 'JUMP. AGAIN IN THE AIR: DOUBLE JUMP'], ['X / J / SHIFT', 'STAFF ATTACK ON THE GROUND'], ['X IN THE AIR', 'AIR DASH. HOMES IN ON MARKED TARGETS'], ['DOWN + X IN THE AIR', 'GROUND POUND'], ['DOWN WHILE RUNNING', 'ROLL. GAINS SPEED DOWNHILL'], ['DOWN + JUMP, THEN RELEASE', 'SPIN DASH. TAP JUMP TO CHARGE'], ['PRESS INTO A WALL', 'WALL SLIDE. JUMP TO KICK OFF'], ['LAND ON A RAIL', 'GRIND. HOLD DOWN FOR SPEED'], ['HOVERBOARD', 'X SPINS. JUMP AGAIN IN THE AIR FOR A TRICK'], ['ESC / M', 'PAUSE / MUTE']];
  rows.forEach(([a, b], i) => { text(ctx, a, 226, 64 + i * 22, '#9af4ff', { align: 1 }); text(ctx, b, 246, 64 + i * 22, '#ffffff'); });
  text(ctx, 'GAMEPADS WORK TOO.  PRESS JUMP TO GO BACK', W / 2, H - 38, '#b3add9', { align: 0.5 });
}

export function drawOptions(app, r) {
  const ctx = r.ctx, s = app.settings; ctx.fillStyle = '#0b0818d8'; ctx.fillRect(0, 0, W, H); text(ctx, 'OPTIONS', W / 2, 70, '#19f0ff', { align: 0.5, scale: 4, shadow: SH });
  app.items.forEach(([label], i) => {
    const y = 140 + i * 30, on = i === app.menu, c = on ? '#ffe81a' : '#ffffff'; if (on) { ctx.fillStyle = '#141030'; ctx.fillRect(150, y - 8, 340, 23); ctx.fillStyle = '#ffe81a'; ctx.fillRect(150, y - 8, 3, 23); ctx.fillRect(487, y - 8, 3, 23); }
    if (label === 'BACK') { text(ctx, label, W / 2, y, c, { align: 0.5, shadow: SH }); return; } text(ctx, label, 170, y, c, { shadow: SH });
    if (i < 2) { const v = [s.music, s.sound][i]; for (let k = 0; k < 10; k++) { ctx.fillStyle = k < v && !s.muted ? (on ? '#ffe81a' : '#22d3ee') : '#2a2347'; ctx.fillRect(330 + k * 12, y - 2, 9, 11); } text(ctx, s.muted ? 'OFF' : v, 470, y, c, { align: 1 }); } else text(ctx, s.glitch ? 'ON' : 'OFF', 470, y, c, { align: 1 });
  });
  text(ctx, 'LEFT AND RIGHT TO CHANGE.  M MUTES EVERYTHING', W / 2, H - 40, '#b3add9', { align: 0.5 });
}

const clock = (f) => { const s = Math.floor(f / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, pct = (c) => Math.round(100 - c * 100);
const RANK = { S: '#ffe81a', A: '#8dffb0', B: '#19f0ff', C: '#ffc52e', D: '#ff9a7a' };

export function drawLevels(app, r) {
  const ctx = r.ctx, t = r.t, n = app.campaign.length, pick = app.campaign[Math.min(app.menu, n - 1)].level, theme = pick.zones[0].theme; ctx.globalAlpha = 1;
  r.drawBg(ctx, r.background(theme), t * 1.2, 1500, 1); ctx.fillStyle = '#0b081866'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHOOSE A LEVEL', W / 2, 26, '#19f0ff', { align: 0.5, scale: 3, shadow: SH });
  app.campaign.forEach(({ file, level }, i) => {
    const on = i === app.menu, y = 70 + i * 84, a = corruptionArc(level), b = app.settings.best[file]; ctx.fillStyle = on ? '#141030f0' : '#141030a8'; ctx.fillRect(90, y, 460, 72); ctx.fillStyle = on ? '#ffe81a' : '#352d62'; ctx.fillRect(90, y, on ? 4 : 1, 72); ctx.fillRect(on ? 546 : 549, y, on ? 4 : 1, 72);
    text(ctx, i + 1, 124, y + 20, on ? '#ffe81a' : '#b3add9', { align: 0.5, scale: 4 }); text(ctx, level.name, 156, y + 14, on ? '#ffe81a' : '#ffffff', { scale: 2, shadow: SH }); text(ctx, level.subtitle, 156, y + 35, '#b3add9');
    text(ctx, `CITY INTEGRITY ${pct(a.start)}% > ${pct(a.peak)}%`, 156, y + 52, '#9af4ff'); if (b) { text(ctx, b.rank, 516, y + 12, RANK[b.rank], { align: 0.5, scale: 5, shadow: SH }); text(ctx, clock(b.time), 516, y + 54, '#ffffff', { align: 0.5 }); }
  });
  const y = 78 + n * 84, on = app.menu === n; text(ctx, 'BACK', W / 2, y, on ? '#ffe81a' : '#ffffff', { align: 0.5, scale: 2, shadow: SH });
}

export function drawResults(app, r) {
  const ctx = r.ctx, w = app.world, s = w.stats, q = app.resultT, k = Math.min(1, q / 26);
  ctx.fillStyle = '#0b0818'; ctx.globalAlpha = 0.72 * k; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  text(ctx, 'FLASH SAVED THE DAY', W / 2, 34, '#19f0ff', { align: 0.5, scale: 2, shadow: SH }); text(ctx, w.level.name, W / 2, 60, '#ffffff', { align: 0.5 });
  const rows = [['TIME', clock(s.time)], ['VOLTS', `${s.volts} / ${w.voltTotal}`], ['ENEMIES', s.kills], ['HITS TAKEN', s.hits], ['KNOCKOUTS', s.deaths], ['BONUS', s.bonus], ['SCORE', s.score]];
  rows.forEach(([a, b], i) => { if (q > 14 + i * 9) { text(ctx, a, 170, 88 + i * 20, '#9af4ff', { shadow: SH }); text(ctx, String(b), 356, 88 + i * 20, '#ffffff', { align: 1, shadow: SH }); } });
  if (q > 90) { const j = Math.max(1, 14 - (q - 90)); text(ctx, 'RANK', 470, 90, '#ffe81a', { align: 0.5, scale: 2, shadow: SH }); text(ctx, s.rank, 470, 122, RANK[s.rank], { align: 0.5, scale: j > 4 ? 13 : 10, shadow: SH }); if (app.newBest) text(ctx, 'NEW BEST', 470, 202, '#8dffb0', { align: 0.5, shadow: SH }); }
  if (q > 78 && w.level.restore) { // what winning did for the city
    const z = w.level.zones, c = z[z.length - 1].corruption, u = Math.min(1, (q - 78) / 50), v = c - w.level.restore * u, x = 170; text(ctx, 'CITY INTEGRITY', x, 238, '#8dffb0', { shadow: SH }); text(ctx, `${pct(c)}% > ${pct(Math.max(0, v))}%`, 470, 238, '#ffffff', { align: 1, shadow: SH });
    ctx.fillStyle = SH; ctx.fillRect(x, 252, 300, 10); ctx.fillStyle = '#22d3ee'; ctx.fillRect(x + 2, 254, 296 * (1 - c), 6); ctx.fillStyle = q % 30 < 20 ? '#8dffb0' : '#ffffff'; ctx.fillRect(x + 2 + 296 * (1 - c), 254, 296 * (c - Math.max(0, v)), 6); if (u === 1) text(ctx, 'THE CORRUPTION FADES A LITTLE', W / 2, 270, '#8dffb0', { align: 0.5, shadow: SH });
  }
  if (q >= 100) { const it = app.items, g = 170; it.forEach(([label], i) => { const x = W / 2 + (i - (it.length - 1) / 2) * g, on = i === app.menu; if (on) { ctx.fillStyle = '#141030'; ctx.fillRect(x - 76, 304, 152, 21); ctx.fillStyle = '#ffe81a'; ctx.fillRect(x - 76, 304, 3, 21); ctx.fillRect(x + 73, 304, 3, 21); } text(ctx, label, x, 311, on ? '#ffe81a' : '#ffffff', { align: 0.5, shadow: SH }); }); if (app.campaignIndex === app.campaign.length - 1) text(ctx, 'TO BE CONTINUED', W / 2, 338, '#b3add9', { align: 0.5, shadow: SH }); }
}
