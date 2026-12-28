// Title, pause, controls and results screens.
import { PixelBuffer } from '../core/pixels.js';
import { text, UI_W as W, UI_H as H } from './text.js';
import { VIEW_W, VIEW_H } from '../game/camera.js';
import { fill, tapped, words, menuButtons, toolKey, fullscreenKey, PADS } from '../core/hints.js';
import { toCanvas } from './renderer.js';
import { paintChunk, preparePieces } from './terrain.js';
import { clock, gapText, checkpointsOf, fitMark } from '../game/save.js';
import { zoneIndexAt } from '../game/level.js';
import { isWild, showsIntegrity } from './theme-schema.js';
import { GAMES, ORDER } from '../modes/games.js';
import { icon } from './match-draw.js';

export const SH = '#141030';
let logo = null, deck = null, mixed = null;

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

/** The bottom line of every menu: what the buttons do, and the version of the game. */
export function foot(ctx, app, hint) {
  const o = { shadow: SH }; if (hint) text(ctx, fill(app.input.device === 'touch' ? tapped(hint) : hint, app.input.device), W / 2, H - 14, '#d8d2f4', { ...o, align: 0.5 });
  text(ctx, 'V' + app.version + (app.devMode ? ' DEV' : ''), W - 10, H - 14, '#d8d2f4', { ...o, align: 1 });
}
export const NAV = '{OK}: SELECT   {BACK}: BACK';

export function drawTitle(app, r) {
  const ctx = r.ctx, ui = r.ui, t = r.t; ctx.globalAlpha = 1;
  // the places of the game drift by behind the logo
  const cyc = ['haven', 'dusk', 'lantern', 'garden', 'dawn', 'windward', 'calm', 'foundry', 'aurora', 'meadow', 'foothills'].filter((k) => app.themes[k]), n = cyc.length, per = 900, i = Math.floor(t / per) % n, j = (i + 1) % n, k = Math.max(0, ((t % per) - per + 160) / 160);
  if (t % per === 60) r.background(cyc[j]); // have the next place painted before its turn
  r.drawBg(ctx, r.background(cyc[i]), t * 1.6, null, 1);
  if (k > 0) { ctx.globalAlpha = k; r.drawBg(ctx, r.background(cyc[j]), t * 1.6, null, k); ctx.globalAlpha = 1; }
  if (!deck) { const lv = { zones: [{ x: 0, theme: 'haven', corruption: 0 }], loops: [], rails: [], terrain: [{ points: [[-2000, 70], [4000, 70], [4000, 700], [-2000, 700]] }] }; deck = cyc.map((n) => { lv.zones[0].theme = n; return toCanvas(paintChunk(lv, preparePieces(lv), app.themes, 0, 0)); }); }
  const fg = r.layer(), gx = -((t * 9) % 256), ground = blend(deck[i], deck[j], k); for (let x = gx; x < VIEW_W; x += 256) fg.drawImage(ground, x, VIEW_H - 148);
  const run = app.animations.animations.sprint; r.drawCell(fg, app.sheets.right, run.frames[(t >> 1) % run.frames.length], 235 + Math.sin(t * 0.013) * 36, VIEW_H - 78 - 29, {}); r.shine(cyc[i], cyc[j], k);
  if (app.screen !== 'title' && !app.splash) return; // another menu lies on top
  logo ??= buildLogo(); ui.drawImage(logo, Math.round((W - logo.width) / 2) + 4, 26 + Math.round(Math.sin(t * 0.03) * 3));
  text(ui, 'THE RACCOON', W / 2, 122, '#ffffff', { align: 0.5, scale: 3, shadow: SH });
  const rows = app.items.length; menu(ui, app, 426, rows > 6 ? 158 : 166, rows > 6 ? 19 : 26);
  if (app.notice && app.t < app.notice.until) { ui.fillStyle = '#141030e0'; ui.fillRect(0, 142, W, 17); text(ui, app.notice.text, W / 2, 147, '#8dffb0', { align: 0.5 }); }
  if (app.devMode) text(ui, `${toolKey(1)} DEV PANEL  ${toolKey(2)} ANIMATIONS  ${toolKey(3)} LEVELS  ${toolKey(4)} SOUND`, W / 2, H - 28, '#ffe81a', { align: 0.5, shadow: SH });
  foot(ui, app, app.input.device === 'keys' ? `{OK}: SELECT   ${fullscreenKey()}: FULLSCREEN   M: MUTE` : '{OK}: SELECT');
}

/** One ground tile turning into another. The two are added up by share, so no edge pops when the change is over. */
function blend(a, b, k) {
  if (k <= 0) return a;
  const c = (mixed ??= document.createElement('canvas')); c.width = a.width; c.height = a.height; const q = c.getContext('2d');
  q.globalAlpha = 1 - k; q.drawImage(a, 0, 0); q.globalCompositeOperation = 'lighter'; q.globalAlpha = k; q.drawImage(b, 0, 0); return c;
}

function menu(ctx, app, x, y, gap = 20) {
  app.items.forEach(([label], i) => { const on = i === app.menu; app.hit(i, x - 96, y + i * gap + 3 - gap / 2, 192, gap); if (on) { ctx.fillStyle = '#141030cc'; ctx.fillRect(x - 96, y + i * gap - 5, 192, 17); ctx.fillStyle = '#ffe81a'; ctx.fillRect(x - 96, y + i * gap - 5, 3, 17); ctx.fillRect(x + 93, y + i * gap - 5, 3, 17); } text(ctx, label, x, y + i * gap, on ? '#ffe81a' : '#ffffff', { align: 0.5, shadow: SH }); });
}

export function drawPause(app, r) {
  const ctx = r.ui, live = app.mode === 'online'; ctx.fillStyle = live ? '#0b081890' : '#0b0818b8'; ctx.fillRect(0, 0, W, H); if (live) text(ctx, 'THE OTHERS KEEP RUNNING', W / 2, 134, '#b3add9', { align: 0.5, shadow: SH });
  if (app.mode === 'campaign' && !app.world.finished) { const c = app.world.checkpoint, all = checkpointsOf(app.world.level); text(ctx, c ? `SAVED AT CHECKPOINT ${all.filter((o) => o.x <= c.x).length} OF ${all.length}` : app.campaignIndex > 0 ? 'SAVED AT THE START OF THIS LEVEL' : 'THE GAME SAVES AT EVERY CHECKPOINT', W / 2, 134, '#8dffb0', { align: 0.5, shadow: SH }); }
  text(ctx, live ? 'MENU' : 'PAUSED', W / 2, 92, '#19f0ff', { align: 0.5, scale: 4, shadow: SH }); menu(ctx, app, W / 2, 160, 22);
  foot(ctx, app, app.fromTool ? 'ESC: BACK TO THE TOOL' : '{OK}: SELECT   {PAUSE}: RESUME');
}

export function drawControls(app, r) {
  const ctx = r.ui, d = app.input.device, p = PADS[d], touch = d === 'touch'; ctx.fillStyle = '#0b0818dd'; ctx.fillRect(40, 14, W - 80, H - 36); text(ctx, touch ? 'CONTROLS: TOUCH SCREEN' : p ? 'CONTROLS: GAMEPAD' : 'CONTROLS: KEYBOARD', W / 2, 26, '#ffe81a', { align: 0.5, scale: 2 });
  const [run, jump, hit] = touch ? ['STICK, LEFT THUMB', 'A', 'B'] : p ? ['STICK / D-PAD', `${p[menuButtons(d).ok]} / ${p[menuButtons(d).back]}`, `${p[2]} / ${p[3]}`] : ['ARROWS / WASD', 'SPACE / Z', 'X / J / SHIFT'], J = words(d).JUMP, X = words(d).ATTACK;
  const rows = [[run, 'RUN, LOOK, CROUCH'], [jump, 'JUMP. AGAIN IN THE AIR: DOUBLE JUMP'], [hit, 'STAFF ATTACK ON THE GROUND'], [`${X} IN THE AIR`, 'AIR DASH. HOMES IN ON MARKED TARGETS'], [`DOWN + ${X} IN THE AIR`, 'GROUND POUND'], ['DOWN WHILE RUNNING', 'ROLL. GAINS SPEED DOWNHILL'], [`DOWN + ${p || touch ? J : 'JUMP'}, THEN RELEASE`, `SPIN DASH. TAP ${p || touch ? J : 'JUMP'} TO CHARGE`], ['PRESS INTO A WALL', 'WALL SLIDE. JUMP TO KICK OFF'], ['LAND ON A RAIL', 'GRIND. HOLD DOWN FOR SPEED'], ['HOVERBOARD', `${X} SPINS. JUMP AGAIN IN THE AIR FOR A TRICK`], touch ? ['BUTTON AT THE TOP RIGHT', 'PAUSE'] : p ? [p[4], 'PAUSE AND RESUME'] : ['ESC / M', 'PAUSE / MUTE']];
  rows.forEach(([a, b], i) => { text(ctx, a, 238, 56 + i * 21, '#9af4ff', { align: 1 }); text(ctx, b, 256, 56 + i * 21, '#ffffff'); });
  text(ctx, touch ? 'THE STICK IS WHEREVER YOUR LEFT THUMB COMES DOWN' : p ? 'PRESS A KEY TO SEE THE KEYBOARD CONTROLS' : 'PRESS A BUTTON ON A GAMEPAD TO SEE ITS CONTROLS', W / 2, 290, '#b3add9', { align: 0.5 });
  menu(ctx, app, W / 2, 309, 20); foot(ctx, app, '{BACK}: BACK');
}

export function drawOptions(app, r) {
  const ctx = r.ui, s = app.settings, items = app.items; ctx.fillStyle = '#0b0818d8'; ctx.fillRect(0, 0, W, H); text(ctx, 'OPTIONS', W / 2, 42, '#19f0ff', { align: 0.5, scale: 4, shadow: SH });
  items.forEach(([label, , , , value], i) => {
    const y = 100 + i * 29, on = i === app.menu, c = on ? '#ffe81a' : '#ffffff'; app.hit(i, 150, y - 11, 340, 29); if (on) { ctx.fillStyle = '#141030'; ctx.fillRect(150, y - 8, 340, 23); ctx.fillStyle = '#ffe81a'; ctx.fillRect(150, y - 8, 3, 23); ctx.fillRect(487, y - 8, 3, 23); }
    if (label === 'BACK') { text(ctx, label, W / 2, y, c, { align: 0.5, shadow: SH }); return; } text(ctx, label, 170, y, c, { shadow: SH });
    if (typeof value === 'number') { const k = label.toLowerCase(), v = s[k]; app.hit(i, 318, y - 11, 142, 29, (x) => app.setVolume(k, Math.ceil((x - 330) / 12))); for (let k = 0; k < 10; k++) { ctx.fillStyle = k < v && !s.muted ? (on ? '#ffe81a' : '#22d3ee') : '#2a2347'; ctx.fillRect(330 + k * 12, y - 2, 9, 11); } text(ctx, s.muted ? 'OFF' : v, 478, y, c, { align: 1 }); } else text(ctx, value, 478, y, value === 'OFF' && !on ? '#8d85b8' : c, { align: 1 });
  });
  text(ctx, items[app.menu]?.[5] ?? '', W / 2, 316, '#b3add9', { align: 0.5 });
  foot(ctx, app, 'LEFT AND RIGHT: CHANGE   {BACK}: BACK' + (app.input.device === 'keys' ? '   M: MUTE' : ''));
}

/** Asks before the save is erased, and then asks once more. */
export function drawReset(app, r) {
  const ctx = r.ui, last = app.resetStep === 2; ctx.fillStyle = '#0b0818ee'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = last ? '#ff5a5a' : '#ffc52e'; ctx.fillRect(0, 58, W, 2); ctx.fillRect(0, 226, W, 2);
  text(ctx, last ? 'ARE YOU REALLY SURE?' : 'RESET YOUR SAVED DATA?', W / 2, 80, last ? '#ff7a6a' : '#ffc52e', { align: 0.5, scale: 3, shadow: SH });
  const n = Object.keys(app.settings.best).length, m = Object.keys(app.settings.times).length, some = (k, w) => `${k} ${w}${k === 1 ? '' : 'S'}`;
  const lines = last ? ['THIS CANNOT BE UNDONE. YOU START OVER WITH ONLY THE FIRST LEVEL UNLOCKED.', '', `THIS ERASES ${some(n, 'BEATEN LEVEL')} AND ${some(m, 'TIME ATTACK RECORD')}`] : ['THIS ERASES YOUR UNLOCKED LEVELS, RANKS AND SCORES,', 'YOUR PLACE IN THE CAMPAIGN, AND YOUR BEST TIMES IN TIME ATTACK', '', 'YOUR OPTIONS STAY THE WAY THEY ARE'];
  if (app.world) lines.push('', 'THE LEVEL YOU ARE PLAYING ENDS TOO'); lines.forEach((l, i) => text(ctx, l, W / 2, 122 + i * 15, '#ffffff', { align: 0.5 }));
  menu(ctx, app, W / 2, 250, 28); text(ctx, last ? '2 / 2' : '1 / 2', W / 2, 312, '#8d85b8', { align: 0.5 }); foot(ctx, app, NAV);
}

const pct = (c) => Math.round(100 - c * 100);
const RANK = { S: '#ffe81a', A: '#8dffb0', B: '#19f0ff', C: '#ffc52e', D: '#ff9a7a' };

function padlock(ctx, x, y, c) { ctx.fillStyle = c; ctx.fillRect(x + 4, y, 12, 3); ctx.fillRect(x + 2, y + 2, 4, 10); ctx.fillRect(x + 14, y + 2, 4, 10); ctx.fillRect(x, y + 11, 20, 15); ctx.fillStyle = SH; ctx.fillRect(x + 8, y + 15, 4, 4); ctx.fillRect(x + 9, y + 18, 2, 4); }

/** A place of the game drifting by under a dark veil, with a heading. Returns the canvas for the menu. */
export function page(app, r, theme, title) {
  const ctx = r.ui; r.ctx.globalAlpha = 1; r.drawBg(r.ctx, r.background(theme), r.t * 1.2, null, 1); ctx.fillStyle = '#0b081866'; ctx.fillRect(0, 0, W, H);
  text(ctx, title, W / 2, 24, '#19f0ff', { align: 0.5, scale: 3, shadow: SH }); return ctx;
}
/** The frame of one card, and the pressable area with it. Returns its left edge, which shakes when the card is locked. */
function card(app, ctx, i, y, h) {
  const on = i === app.menu, x = 90 + (on && app.nudge > 0 ? Math.round(Math.sin(app.nudge) * 4) : 0); app.hit(i, 90, y, 460, h);
  ctx.fillStyle = on ? '#141030f0' : '#141030a8'; ctx.fillRect(x, y, 460, h); ctx.fillStyle = on ? '#ffe81a' : '#352d62'; ctx.fillRect(x, y, on ? 4 : 1, h); ctx.fillRect(x + (on ? 456 : 459), y, on ? 4 : 1, h); return x;
}
export function backRow(app, ctx, i, y) { const on = i === app.menu; app.hit(i, W / 2 - 60, y - 8, 120, 30); text(ctx, 'BACK', W / 2, y, on ? '#ffe81a' : '#ffffff', { align: 0.5, scale: 2, shadow: SH }); }

/** There is a saved game: where it is, and whether to go on with it. */
export function drawCampaign(app, r) {
  const m = app.saved; if (!m) return; const { level } = app.campaign[m.i], { at } = fitMark(m, level), all = checkpointsOf(level), n = at ? all.filter((c) => c.x <= at.x).length : 0;
  const ctx = page(app, r, level.zones[zoneIndexAt(level, (at ?? level.start).x)].theme, 'CAMPAIGN'), x = 90, y = 64, w = 460, h = 116; ctx.fillStyle = '#141030e0'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#19f0ff'; ctx.fillRect(x, y, w, 2);
  text(ctx, 'YOUR SAVED GAME', x + 66, y + 14, '#8dffb0'); text(ctx, m.i + 1, x + 34, y + 30, '#ffe81a', { align: 0.5, scale: 4 }); text(ctx, level.name, x + 66, y + 28, '#ffffff', { scale: 2, shadow: SH }); text(ctx, level.subtitle, x + 66, y + 49, '#b3add9');
  text(ctx, n ? `CHECKPOINT ${n} OF ${all.length}` : 'START OF THE LEVEL', x + 66, y + 70, '#9af4ff'); const gap = Math.min(16, Math.floor(262 / all.length)); all.forEach((c, i) => { ctx.fillStyle = i < n ? '#8dffb0' : '#352d62'; ctx.fillRect(x + 184 + i * gap, y + 70, gap - 4, 7); });
  [['TIME', clock(m.time)], ['VOLTS', m.volts], ['KNOCKOUTS', m.deaths]].forEach(([a, b], i) => { text(ctx, a, x + 66 + i * 118, y + 92, '#9af4ff'); text(ctx, String(b), x + 66 + i * 118 + [32, 38, 66][i], y + 92, '#ffffff'); });
  menu(ctx, app, W / 2, 206, 24); const hint = ['GO ON WHERE YOU LEFT OFF', 'START AGAIN AT LEVEL 1. THIS SAVED GAME STAYS UNTIL YOU REACH A CHECKPOINT'][app.menu]; if (hint) { ctx.fillStyle = '#141030cc'; ctx.fillRect(0, 285, W, 17); text(ctx, hint, W / 2, 290, '#ffffff', { align: 0.5 }); } foot(ctx, app, NAV);
}

/** Two columns of cards. What the chosen one is about stands below them. */
export function drawChallenge(app, r) {
  const ctx = page(app, r, 'dusk', 'CHALLENGE MODE'), games = [null, ...ORDER], n = games.length;
  games.forEach((g, i) => {
    const on = i === app.menu, x = 44 + (i % 2) * 284, y = 62 + (i >> 1) * 72, w = 268, h = 62; app.hit(i, x, y, w, h); ctx.fillStyle = on ? '#141030f0' : '#141030a8'; ctx.fillRect(x, y, w, h); ctx.fillStyle = on ? '#ffe81a' : '#352d62'; ctx.fillRect(x, y, on ? 4 : 1, h); ctx.fillRect(x + w - (on ? 4 : 1), y, on ? 4 : 1, h);
    icon(ctx, g, x + 32, y + 31, r.t, on); text(ctx, g ? GAMES[g].name : 'TIME ATTACK', x + 62, y + 24, on ? '#ffe81a' : '#ffffff', { scale: 2, shadow: SH });
  });
  const g = games[app.menu]; if (app.menu < n) text(ctx, g ? GAMES[g].line : 'PICK A LEVEL YOU HAVE UNLOCKED AND RACE THE CLOCK', W / 2, 286, g ? GAMES[g].color : '#8dffb0', { align: 0.5, shadow: SH }); backRow(app, ctx, n, 306); foot(ctx, app, NAV);
}

export function drawLevels(app, r) {
  const n = app.campaign.length, pick = app.campaign[Math.min(app.menu, n - 1)].level, ctx = page(app, r, pick.zones[0].theme, 'TIME ATTACK'), gap = Math.min(84, Math.floor((n > 5 ? 248 : 236) / n)), tall = gap - (n > 5 ? 4 : 8), small = tall < 60;
  app.campaign.forEach(({ file, level }, i) => {
    const on = i === app.menu, y = (small ? 54 : 58) + i * gap, best = app.settings.best[file], run = app.settings.times[file], beaten = app.beaten(i - 1), x = card(app, ctx, i, y, tall);
    if (small) { // more levels than tall cards have room for: the same facts in two lines
      const m = Math.round(tall / 2), grey = '#8d85b8', name = !beaten ? grey : on ? '#ffe81a' : '#ffffff'; text(ctx, i + 1, x + 34, y + m - 10, !beaten ? '#6d659a' : on ? '#ffe81a' : '#b3add9', { align: 0.5, scale: 3 }); text(ctx, level.name, x + 66, y + m - 13, name, { scale: 2, shadow: SH });
      if (!beaten) { text(ctx, 'LOCKED', x + 66, y + m + 6, '#ffc52e'); text(ctx, app.devMode ? 'OPEN ANYWAY IN DEV MODE' : `BEAT ${app.campaign[i - 1].level.name} IN THE CAMPAIGN`, x + 114, y + m + 6, '#b3add9'); padlock(ctx, x + 416, y + m - 10, on ? '#ffe81a' : grey); return; }
      text(ctx, level.subtitle, x + 66, y + m + 6, '#b3add9'); if (best) { text(ctx, 'RANK', x + 318, y + m + 6, '#9af4ff'); text(ctx, best.rank, x + 346, y + m + 6, RANK[best.rank]); }
      text(ctx, 'BEST TIME', x + 440, y + m - 13, '#9af4ff', { align: 1 }); text(ctx, run ? clock(run.time, true) : '-:--.--', x + 440, y + m - 1, run ? '#ffe81a' : '#6d659a', { align: 1, scale: 2, shadow: SH }); return;
    }
    text(ctx, i + 1, x + 34, y + 20, !beaten ? '#6d659a' : on ? '#ffe81a' : '#b3add9', { align: 0.5, scale: 4 }); text(ctx, level.name, x + 66, y + 14, !beaten ? '#8d85b8' : on ? '#ffe81a' : '#ffffff', { scale: 2, shadow: SH });
    if (!beaten) { text(ctx, 'LOCKED', x + 66, y + 35, '#ffc52e'); text(ctx, app.devMode ? 'OPEN ANYWAY IN DEV MODE' : `BEAT ${app.campaign[i - 1].level.name} IN THE CAMPAIGN`, x + 66, y + 50, '#b3add9'); padlock(ctx, x + 416, y + 22, on ? '#ffe81a' : '#8d85b8'); return; }
    text(ctx, level.subtitle, x + 66, y + 35, '#b3add9');
    if (best) { text(ctx, 'CAMPAIGN RANK', x + 66, y + 50, '#9af4ff'); text(ctx, best.rank, x + 150, y + 50, RANK[best.rank]); }
    text(ctx, 'BEST TIME', x + 440, y + 14, '#9af4ff', { align: 1 }); text(ctx, run ? clock(run.time, true) : '-:--.--', x + 440, y + 30, run ? '#ffe81a' : '#6d659a', { align: 1, scale: 2, shadow: SH });
  });
  if (app.nudge > 0) app.nudge -= 1;
  backRow(app, ctx, n, (small ? 56 : 66) + n * gap); foot(ctx, app, NAV);
}

/** The end of a time attack run. */
function drawRun(app, r) {
  const ctx = r.ui, q = app.resultT, k = Math.min(1, q / 26), { time, old, better, fair, diff } = app.result;
  ctx.fillStyle = '#0b0818'; ctx.globalAlpha = 0.78 * k; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  text(ctx, 'TIME ATTACK', W / 2, 34, '#19f0ff', { align: 0.5, scale: 2, shadow: SH }); text(ctx, app.world.level.name, W / 2, 60, '#ffffff', { align: 0.5 });
  if (q > 14) { text(ctx, 'YOUR TIME', W / 2, 92, '#9af4ff', { align: 0.5, shadow: SH }); text(ctx, clock(q < 68 ? time * (q - 14) / 54 : time, true), W / 2, 110, '#ffffff', { align: 0.5, scale: 6, shadow: SH }); }
  if (q > 78 && old !== null) { text(ctx, better ? 'OLD BEST' : 'BEST', 250, 182, '#9af4ff', { align: 1, shadow: SH }); text(ctx, clock(old, true), 266, 178, '#ffffff', { scale: 2, shadow: SH }); text(ctx, gapText(diff), 266 + 130, 178, diff < 0 ? '#8dffb0' : '#ff9a7a', { scale: 2, shadow: SH }); }
  if (q > 90) text(ctx, !fair ? 'NOT SAVED: DEV TOOLS WERE USED' : better ? 'NEW RECORD!' : 'NO NEW RECORD THIS TIME', W / 2, 218, !fair ? '#ffc52e' : better ? (q % 30 < 20 ? '#ffe81a' : '#ffffff') : '#b3add9', { align: 0.5, scale: better ? 3 : 1, shadow: SH });
  if (q >= 100) { buttons(app, ctx); foot(ctx, app, '{OK}: SELECT'); }
}
export function buttons(app, ctx) {
  const it = app.items, g = 170; it.forEach(([label], i) => { const x = W / 2 + (i - (it.length - 1) / 2) * g, on = i === app.menu; app.hit(i, x - 80, 300, 160, 29); if (on) { ctx.fillStyle = '#141030'; ctx.fillRect(x - 76, 304, 152, 21); ctx.fillStyle = '#ffe81a'; ctx.fillRect(x - 76, 304, 3, 21); ctx.fillRect(x + 73, 304, 3, 21); } text(ctx, label, x, 311, on ? '#ffe81a' : '#ffffff', { align: 0.5, shadow: SH }); });
}

export function drawResults(app, r) {
  if (app.run) return drawRun(app, r);
  const ctx = r.ui, w = app.world, s = w.stats, q = app.resultT, k = Math.min(1, q / 26);
  ctx.fillStyle = '#0b0818'; ctx.globalAlpha = 0.72 * k; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  text(ctx, 'FLASH SAVED THE DAY', W / 2, 34, '#19f0ff', { align: 0.5, scale: 2, shadow: SH }); text(ctx, w.level.name, W / 2, 60, '#ffffff', { align: 0.5 });
  const rows = [['TIME', clock(s.time)], ['VOLTS', `${s.volts} / ${w.voltTotal}`], ['ENEMIES', s.kills], ['HITS TAKEN', s.hits], ['KNOCKOUTS', s.deaths], ['BONUS', s.bonus], ['SCORE', s.score]];
  rows.forEach(([a, b], i) => { if (q > 14 + i * 9) { text(ctx, a, 170, 88 + i * 20, '#9af4ff', { shadow: SH }); text(ctx, String(b), 356, 88 + i * 20, '#ffffff', { align: 1, shadow: SH }); } });
  if (q > 90) { const j = Math.max(1, 14 - (q - 90)); text(ctx, 'RANK', 470, 90, '#ffe81a', { align: 0.5, scale: 2, shadow: SH }); text(ctx, s.rank, 470, 122, RANK[s.rank], { align: 0.5, scale: j > 4 ? 13 : 10, shadow: SH }); if (app.newBest) text(ctx, 'NEW BEST', 470, 202, '#8dffb0', { align: 0.5, shadow: SH }); }
  if (q > 78 && w.level.restore) { // what winning did for the place
    const z = w.level.zones, c = z[z.length - 1].corruption, u = Math.min(1, (q - 78) / 50), v = c - w.level.restore * u, x = 170, th = app.themes[z[z.length - 1].theme], wild = isWild(th), bar = showsIntegrity(th);
    if (bar) { text(ctx, wild ? 'LAND INTEGRITY' : 'CITY INTEGRITY', x, 238, '#8dffb0', { shadow: SH }); text(ctx, `${pct(c)}% > ${pct(Math.max(0, v))}%`, 470, 238, '#ffffff', { align: 1, shadow: SH });
    ctx.fillStyle = SH; ctx.fillRect(x, 252, 300, 10); ctx.fillStyle = '#22d3ee'; ctx.fillRect(x + 2, 254, 296 * (1 - c), 6); ctx.fillStyle = q % 30 < 20 ? '#8dffb0' : '#ffffff'; ctx.fillRect(x + 2 + 296 * (1 - c), 254, 296 * (c - Math.max(0, v)), 6); }
    if (u === 1) text(ctx, 'THE CORRUPTION FADES A LITTLE', W / 2, bar ? 270 : 252, '#8dffb0', { align: 0.5, shadow: SH });
  }
  if (q >= 100) { buttons(app, ctx); if (app.opened) text(ctx, `${app.opened} IS UNLOCKED FOR TIME ATTACK`, W / 2, 288, '#ffe81a', { align: 0.5, shadow: SH }); else if (app.campaignIndex === app.campaign.length - 1) text(ctx, 'TO BE CONTINUED', W / 2, 288, '#b3add9', { align: 0.5, shadow: SH }); foot(ctx, app, '{OK}: SELECT'); }
}
