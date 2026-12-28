// Everything that is only seen in the games against others: the net, the flags, the bushes to
// hide in, what is on the screen while a game runs, its page in challenge mode and its results.

import { VIEW_W, VIEW_H } from '../game/camera.js';
import { GAMES, TEAMS, BALL } from '../modes/games.js';
import { timeAsIt, hiders, HIDE, FLAG } from '../modes/rules.js';
import { verdict, deeds } from '../modes/words.js';
import { standings } from '../modes/rules.js';
import { clock } from '../game/save.js';
import { text, UI_W as W, UI_H as H } from './text.js';
import { lerp, clamp } from '../core/math.js';
import { fill } from '../core/hints.js';
import { page, foot, buttons, NAV, SH } from './screens.js';
import { list, ordinal } from './online-draw.js';

const U = W / VIEW_W;
const box = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
/** A disc in square pixels of two. */
function disc(c, x, y, r, color) { c.fillStyle = color; for (let q = -r; q < r; q += 2) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (q + 1) * (q + 1))) / 2) * 2; c.fillRect(Math.round(x) - w, Math.round(y) + q, w * 2, 2); } }

// ---- in the world ---------------------------------------------------------------------

function flag(r, c, x, y, hex, t, small = false) {
  const X = Math.round(x - r.cx), Y = Math.round(y - r.cy), h = small ? 58 : 84; box(c, X - 2, Y - h, 4, h, '#e8e4ff'); box(c, X + 1, Y - h, 1, h, '#8d85b8'); disc(c, X, Y - h - 2, 4, '#ffe81a');
  for (let i = 0; i < 36; i += 2) { const w = Math.round(Math.sin(t * 0.12 - i * 0.16) * (1 + i / 12)); box(c, X + 2 + i, Y - h + 4 + w, 2, 24, hex); box(c, X + 2 + i, Y - h + 4 + w, 2, 2, '#ffffff'); box(c, X + 2 + i, Y - h + 24 + w, 2, 4, '#14103055'); }
}
/** Behind everybody. */
export function drawArenaBack(r, c, w, a) {
  const t = a.link.frame, near = (x, m = 80) => x > r.cx - m && x < r.cx + VIEW_W + m;
  if (a.game !== 'volley') for (const [x, d] of [[a.x0 + 6, 1], [a.x1 - 6, -1]]) if (near(x)) for (let i = 0; i < 5; i++) { const k = 0.5 + 0.5 * Math.sin(t * 0.06 + i); c.globalAlpha = (0.5 - i * 0.09) * (0.6 + k * 0.4); box(c, x - r.cx + d * i * 5 - 1, 0, 3, VIEW_H, i ? '#22d3ee' : '#c8fbff'); } c.globalAlpha = 1; // where the arena ends
  if (a.game === 'volley') {
    const X = a.spots.net.x - r.cx, Y = a.spots.net.y - r.cy, h = BALL.net; box(c, X - 4, Y - h - 6, 8, h + 6, '#141030'); box(c, X - 2, Y - h - 4, 4, h + 4, '#e8e4ff'); for (let y = 0; y < h - 40; y += 10) box(c, X - 3, Y - h + y + 6, 6, 2, '#8d85b8'); box(c, X - 5, Y - h - 6, 10, 6, '#ffe81a');
    for (const [k, x] of [[0, 30], [1, VIEW_W - 34]]) box(c, a.x0 - r.cx + x, Y - 2, 4, 2, TEAMS[k].hex);
  }
  if (a.game === 'flag') a.spots.flags.forEach(([x, y], k) => { if (!near(x)) return; const X = x - r.cx, Y = y - r.cy; c.globalAlpha = 0.22 + 0.08 * Math.sin(t * 0.08); box(c, X - 44, Y - 6, 88, 6, TEAMS[k].hex); c.globalAlpha = 0.9; box(c, X - 44, Y - 2, 88, 2, TEAMS[k].hex); c.globalAlpha = 1; box(c, X - 12, Y - 8, 24, 8, '#352d62'); box(c, X - 10, Y - 8, 20, 2, '#8d85b8'); const f = a.s.flags[k]; if (f.at !== 'held') { const q = a.flagAt(k); flag(r, c, q.x, q.y, TEAMS[k].hex, t); } });
}
/** In front of everybody. */
export function drawArenaFront(r, c, w, a) {
  const t = a.link.frame, near = (x) => x > r.cx - 90 && x < r.cx + VIEW_W + 90;
  if (a.game === 'hide') {
    const mine = a.tucked(a.me), p = w.player; a.spots.hideouts.forEach((h, i) => {
      if (!near(h.x)) return; const art = r.decorArt({ type: h.look, x: h.x, y: h.y }), since = t - (a.rustle[i] ?? -99), shake = since < 26 ? Math.round(Math.sin(since * 1.3) * (4 - since / 7)) : a.breath(i) ? Math.round(Math.sin(t * 0.9) * 1.6) : 0;
      c.globalAlpha = mine === i ? 0.62 : 1; c.drawImage(art, Math.round(h.x - art.width / 2 - r.cx) + shake, Math.round(h.y - art.height + 3 - r.cy)); c.globalAlpha = 1;
      if (since < 40) for (let k = 0; k < 6; k++) { const q = since / 40; c.globalAlpha = 1 - q; box(c, h.x - r.cx + (k - 2.5) * (8 + q * 14), h.y - r.cy - 34 - Math.sin(q * 3) * 26 + k * 3, 4, 3, k % 2 ? '#9af46a' : '#4f9a3a'); } c.globalAlpha = 1;
      if (Math.abs(h.x - p.x) < 60 && Math.abs(h.y - p.y - p.hr) < 40 && mine !== i) { const seek = a.s.seek.includes(a.me); if (!seek || t >= (HIDE.count * 60) / 1000) text(r.ui, fill(seek ? '{ATTACK}: SEARCH' : 'DOWN: HIDE', r.device), (h.x - r.cx) * U, (h.y - r.cy - 74) * U, '#ffffff', { align: 0.5, shadow: SH }); }
    });
    if (mine >= 0) text(r.ui, 'HIDDEN', (p.x - r.cx) * U, (p.y - r.cy) * U - 34, '#8dffb0', { align: 0.5, shadow: SH });
  }
  if (a.game === 'flag') a.s.flags.forEach((f, k) => { if (f.at !== 'held') return; const b = a.body(f.by); if (b) flag(r, c, lerp(b.px, b.x, r.alpha) - b.facing * 9, lerp(b.py, b.y, r.alpha) + 18, TEAMS[k].hex, t, true); });
  if (a.game === 'volley') drawBall(r, c, a, t);
  // everybody wears the color of the team, so a small arrow says which one is you
  if (a.s.teams && a.s.over === null) { const p = w.player, x = lerp(p.px, p.x, r.alpha) - r.cx, y = lerp(p.py, p.y, r.alpha) - r.cy - 66; for (let i = 0; i < 6; i++) box(c, x - 12 + i * 2, y - 2 + i * 2, 24 - i * 4, 4, SH); for (let i = 0; i < 4; i++) box(c, x - 8 + i * 2, y + i * 2, 16 - i * 4, 2, '#ffe81a'); }
  // whoever is it has an arrow over the head
  if (a.game === 'tag') for (const id of a.s.it) { const b = a.body(id); if (!b) continue; const x = lerp(b.px, b.x, r.alpha) - r.cx, y = lerp(b.py, b.y, r.alpha) - r.cy - 84 + Math.sin(t * 0.15) * 4; for (let i = 0; i < 8; i++) box(c, x - 14 + i * 2, y + i * 2, 28 - i * 4, 2, i < 1 ? '#ffffff' : '#ff5f57'); }
}
function drawBall(r, c, a, t) {
  const b = a.ball, wait = b.start - t, x = lerp(b.px, b.x, r.alpha) - r.cx, y = lerp(b.py, b.y, r.alpha) - r.cy, R = BALL.r, floor = a.spots.net.y - r.cy;
  c.globalAlpha = 0.3; const s = clamp(1 - (floor - y) / 420, 0.25, 1); box(c, x - R * s, floor - 2, Math.round(R * 2 * s), 3, SH); c.globalAlpha = 1; // its shadow says where it will come down
  if (a.pop && t - a.pop.f < 14) { const k = (t - a.pop.f) / 14; c.globalAlpha = 1 - k; c.strokeStyle = a.pop.how === 'smash' ? '#ffe81a' : '#ffffff'; c.lineWidth = 3; c.beginPath(); c.arc(a.pop.x - r.cx, a.pop.y - r.cy, R + k * 26, 0, 7); c.stroke(); c.globalAlpha = 1; }
  if (Math.abs(b.vx) > 10 && !b.down) for (let i = 1; i < 5; i++) { c.globalAlpha = 0.28 - i * 0.05; disc(c, x - b.vx * i * 1.6, y - b.vy * i * 1.6, R - i * 2, '#ffe81a'); } c.globalAlpha = 1;
  disc(c, x, y, R + 2, SH); disc(c, x, y, R, '#ffffff'); const q = b.x * 0.04; for (let i = 0; i < 3; i++) { const g = q + (i * Math.PI * 2) / 3; disc(c, x + Math.cos(g) * 9, y + Math.sin(g) * 9, 6, i ? (i > 1 ? '#ff5f57' : '#ffc52e') : '#4fb4ff'); } disc(c, x - 6, y - 7, 4, '#ffffff');
  if (y < -R) { const X = clamp(x, 20, VIEW_W - 20); for (let i = 0; i < 9; i++) box(c, X - 2 - i, 10 + i * 2, 4 + i * 2, 2, '#ffe81a'); text(r.ui, Math.round(-y / 10), X * U, 24, '#ffffff', { align: 0.5, shadow: SH }); } // above the picture
  if (wait > 0 && a.s.over === null) { c.globalAlpha = 0.5; c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 9, -1.57, -1.57 + (wait / BALL.wait) * 6.28); c.stroke(); c.globalAlpha = 1; }
}

// ---- on the screen --------------------------------------------------------------------

/** An arrow at the edge of the picture for something outside of it. */
function pointer(r, c, x, y, color, label, rows = 0) {
  const X = (x - r.cx) * U, Y = (y - r.cy) * U, m = 26; if (X > 0 && X < W && Y > 0 && Y < H) return; const px = clamp(X, m, W - m), py = clamp(Y, rows && px < 160 ? rows * 12 + 32 : 70, H - 60), a = Math.atan2(Y - py, X - px);
  for (const [grow, hue] of [[1, SH], [0, color]]) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const u = 9 - i * 1.6, v = s * i; box(c, px + Math.cos(a) * u - Math.sin(a) * v - 1 - grow, py + Math.sin(a) * u + Math.cos(a) * v - 1 - grow, 3 + grow * 2, 3 + grow * 2, hue); } if (label) text(c, label, clamp(px, 34, W - 34), py + 13, color, { align: 0.5, shadow: SH });
}
export function drawArenaHud(r, c, w, scene) {
  const a = scene.arena, s = a.s, t = a.link.frame, left = a.left, counting = a.game === 'hide' && a.t < s.from, me = a.me, color = (id) => scene.people.find((p) => p.id === id)?.hex ?? '#ffffff', name = (id) => (id === me ? 'YOU' : a.nameOf(id));
  if (counting && s.seek.includes(me) && !scene.count) { c.fillStyle = '#0b0818'; c.fillRect(0, 0, W, H); text(c, 'NO PEEKING', W / 2, 92, '#19f0ff', { align: 0.5, scale: 4, shadow: SH }); text(c, Math.ceil(left), W / 2, 146, '#ffe81a', { align: 0.5, scale: 9, shadow: SH }); text(c, `${some(hiders(s).length)} LOOKING FOR A PLACE TO HIDE`, W / 2, 238, '#ffffff', { align: 0.5 }); return; }
  // time and score at the top
  const secs = Math.ceil(left), clockText = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, late = !counting && secs <= 10 && s.over === null; if (s.score) {
    [0, 1].forEach((k) => { const d = k ? 1 : -1, x = W / 2 + d * 58, big = t - a.flash < 40 && t % 8 < 4; box(c, k ? x - 22 : x - 22, 8, 44, 24, '#141030c0'); box(c, x - 22, 30, 44, 2, TEAMS[k].hex); text(c, s.score[k], x, 12, big ? '#ffffff' : TEAMS[k].hex, { align: 0.5, scale: 2, shadow: SH }); if (s.teams[me] === k) text(c, 'YOU', x, 36, '#ffe81a', { align: 0.5, shadow: SH }); });
    if (a.game === 'flag') s.flags.forEach((f, k) => { const x = W / 2 + (k ? 1 : -1) * 104, on = f.at === 'home' || t % 30 < 20; if (on) { box(c, x - 6, 11, 2, 18, '#ffffff'); box(c, x - 4, 11, 12, 8, TEAMS[k].hex); } if (f.at !== 'home') text(c, f.at === 'held' ? 'TAKEN' : Math.ceil(Math.max(0, FLAG.lie - (a.t - f.t)) / 1000), x, 36, TEAMS[k].hex, { align: 0.5, shadow: SH }); });
    if (a.game === 'volley' && !a.ball.down && a.ball.hit.n) { const k = a.ball.hit.side, n = a.ball.touches(k); for (let i = 0; i < BALL.touches; i++) box(c, W / 2 + (k ? 1 : -1) * 104 - 13 + i * 10, 17, 7, 7, i < n ? '#ffe81a' : '#141030c0'); }
  }
  text(c, clockText, W / 2, 12, late ? (t % 20 < 10 ? '#ff5f57' : '#ffffff') : '#ffffff', { align: 0.5, scale: 2, shadow: SH }); if (counting) text(c, 'THEY ARE COMING', W / 2, 32, '#ffc52e', { align: 0.5, shadow: SH });
  // who is how far
  const rows = a.game === 'tag' ? standings('tag', s, a.t).map((q) => [q.id, s.it.includes(q.id) ? 'IT' : clock((timeAsIt(s, q.id, a.t) * 60) / 1000), s.it.includes(q.id) ? '#ff5f57' : '#ffffff']) : a.game === 'hide' ? s.ids.map((id) => [id, s.seek.includes(id) ? 'SEEKS' : 'HIDES', s.seek.includes(id) ? '#ff5f57' : '#8dffb0']) : [];
  if (rows.length) { c.fillStyle = '#0b081890'; c.fillRect(6, 6, 122, rows.length * 12 + 8); }
  rows.forEach(([id, word, hue], i) => { const y = 12 + i * 12; box(c, 11, y - 1, 9, 9, SH); box(c, 12, y, 7, 7, color(id)); text(c, name(id), 25, y, id === me ? '#ffe81a' : '#ffffff', { shadow: SH }); text(c, word, 122, y, hue, { align: 1, shadow: SH }); });
  // what is outside of the picture
  if (s.over === null && !scene.count) {
    if (a.game === 'tag') { if (s.it.includes(me)) { const p = w.player, q = a.foes(me).filter((id) => !s.it.includes(id)).map((id) => [id, a.body(id)]).filter(([, b]) => b).sort((x, y) => Math.hypot(x[1].x - p.x, x[1].y - p.y) - Math.hypot(y[1].x - p.x, y[1].y - p.y))[0]; if (q) pointer(r, c, q[1].x, q[1].y, color(q[0]), a.nameOf(q[0]), rows.length); } else for (const id of s.it) { const b = a.body(id); if (b) pointer(r, c, b.x, b.y, '#ff5f57', 'IT', rows.length); } }
    if (a.game === 'flag') for (const k of [0, 1]) { const f = a.flagAt(k); if (s.flags[k].by !== me) pointer(r, c, f.x, f.y - 30, TEAMS[k].hex, s.flags[k].at === 'held' ? 'FLAG!' : 'FLAG'); }
  }
  const n = a.news, age = n ? t - n.f : 999; if (n && age < n.long && !scene.count) { const vis = Math.min(1, (n.long - age) / 20, (age + 4) / 8), half = n.text.length * 6 + 14; c.globalAlpha = vis * 0.6; c.fillStyle = '#0b0818'; c.fillRect(W / 2 - half, 55, half * 2, 27); c.globalAlpha = vis; text(c, n.text, W / 2, 62, n.color, { align: 0.5, scale: 2, shadow: SH }); c.globalAlpha = 1; }
  if (s.over !== null) { const v = verdict(a.game, s, me, a.nameOf); c.fillStyle = '#0b0818b0'; c.fillRect(0, 122, W, 62); c.fillStyle = v.color; c.fillRect(0, 122, W, 2); c.fillRect(0, 182, W, 2); text(c, v.text, W / 2, 140, v.color, { align: 0.5, scale: v.text.length > 22 ? 3 : 4, shadow: SH }); return; }
  if (scene.count) { text(c, scene.count > 3 ? 'GET READY' : scene.count, W / 2, scene.count > 3 ? 130 : 110, '#ffe81a', { align: 0.5, scale: scene.count > 3 ? 4 : 9, shadow: SH }); const how = [...GAMES[a.game].how, ...(s.teams ? [`YOU PLAY FOR ${TEAMS[s.teams[me]]?.name}`] : a.game === 'hide' ? [s.seek.includes(me) ? 'YOU SEEK' : 'YOU HIDE'] : [])]; c.fillStyle = '#0b0818c0'; c.fillRect(0, 262, W, 16 + how.length * 15); how.forEach((l, i) => text(c, l, W / 2, 272 + i * 15, i > 1 ? (s.teams ? TEAMS[s.teams[me]]?.hex ?? '#ffffff' : '#ffc52e') : '#ffffff', { align: 0.5 })); } else if (scene.go) text(c, a.game === 'hide' ? 'HIDE!' : 'GO!', W / 2, 130, '#8dffb0', { align: 0.5, scale: 8, shadow: SH });
  if (scene.line === 'lost' && w.frame % 60 < 42) text(c, 'RECONNECTING', W / 2, H - 30, '#ffc52e', { align: 0.5, shadow: SH }); else if (scene.note) text(c, scene.note.text, W / 2, H - 30, scene.note.color, { align: 0.5, shadow: SH });
}
const some = (n) => (n === 1 ? 'ONE IS' : `${n} ARE`);

// ---- menus ------------------------------------------------------------------------------

/** A small picture of a game. on: it is chosen, so it moves. */
export function icon(c, game, x, y, t, on) {
  const G = GAMES[game]?.color, k = on ? t : 0, man = (dx, color, hop = 0, h = 14) => { disc(c, x + dx, y - 6 - hop, 6, color); box(c, x + dx - 6, y + 2 - hop, 12, h, color); };
  switch (game) {
    case 'race': for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) box(c, x - 12 + i * 6, y - 14 + j * 6 + Math.round(Math.sin(k * 0.12 - i * 0.6) * 2), 6, 6, (i + j) % 2 ? SH : i + j ? '#ffffff' : G); box(c, x - 15, y - 17, 3, 36, '#e8e4ff'); break;
    case 'tag': man(-9, G, k % 24 < 12 && on ? 3 : 0); man(10, '#8d85b8', k % 24 >= 12 ? 3 : 0); break;
    case 'hide': disc(c, x, y - 3, 6, '#ffffff'); box(c, x - 5, y - 5, 3, 4, SH); box(c, x + 2, y - 5, 3, 4, SH); for (const [dx, dy, r] of [[-12, 8, 8], [12, 8, 8], [0, 6 + (on && k % 80 < 40 ? 2 : 0), 10]]) disc(c, x + dx, y + dy, r, G); box(c, x - 18, y + 14, 36, 4, '#4f9a3a'); break;
    case 'flag': box(c, x - 12, y - 17, 3, 36, '#e8e4ff'); for (let i = 0; i < 24; i += 2) box(c, x - 9 + i, y - 15 + Math.round(Math.sin(k * 0.12 - i * 0.2) * 2), 2, 16, G); break;
    case 'volley': { box(c, x - 1, y - 2, 3, 21, '#e8e4ff'); box(c, x - 4, y - 3, 9, 3, '#ffe81a'); const a = on ? (k * 0.05) % 2 : 0.5, u = a > 1 ? 2 - a : a; disc(c, x - 14 + u * 28, y - 6 - Math.sin(u * Math.PI) * 10, 6, '#ffffff'); disc(c, x - 14 + u * 28, y - 6 - Math.sin(u * Math.PI) * 10, 3, G); break; }
    default: box(c, x - 3, y - 19, 6, 5, '#8dffb0'); disc(c, x, y + 1, 16, '#8dffb0'); disc(c, x, y + 1, 12, SH); { const a = k * 0.05; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x + Math.sin(a) * 9, y + 1 - Math.cos(a) * 9); c.stroke(); }
  }
}

/** The page of one game in challenge mode: what it is about and how hard it is going to be. */
export function drawSetup(app, r) {
  const G = GAMES[app.game], race = app.game === 'race', c = page(app, r, race ? app.campaign[app.raceLevel].level.zones[0].theme : { tag: 'lantern', hide: 'wildwood', flag: 'windward', volley: 'calm' }[app.game], G.name);
  c.fillStyle = '#141030b0'; c.fillRect(100, 58, 440, 58); c.fillStyle = G.color; c.fillRect(100, 58, 440, 2); c.fillRect(100, 114, 440, 2); icon(c, app.game, 132, 86, r.t, true); G.how.forEach((l, i) => text(c, l, 162, 76 + i * 15, '#ffffff'));
  list(app, c, 170, 136, 300, 32); foot(c, app, app.items[app.menu]?.[2] ? 'LEFT AND RIGHT: CHANGE   {BACK}: BACK' : NAV);
}

/** How a round in an arena ended. */
export function drawTally(app, r) {
  const o = app.party, a = o.arena, s = a.s, c = r.ui, people = o.scene(app.world)?.people ?? [], v = verdict(a.game, s, a.me, a.nameOf), online = app.mode === 'online'; c.fillStyle = '#0b0818d0'; c.fillRect(0, 0, W, H);
  text(c, v.text, W / 2, 24, v.color, { align: 0.5, scale: 3, shadow: SH }); text(c, v.won && !/^YOU/.test(v.text) ? `${GAMES[a.game].name}. WELL DONE` : GAMES[a.game].name, W / 2, 54, '#ffffff', { align: 0.5 });
  standings(a.game, s, s.over).slice(0, 8).forEach((q, i) => {
    const p = people.find((m) => m.id === q.id), y = 74 + i * 25, x = 130, w = 380, me = q.id === a.me; c.fillStyle = me ? '#241c4cf0' : '#141030c0'; c.fillRect(x, y, w, 22); c.fillStyle = p?.hex ?? '#6d659a'; c.fillRect(x, y, 4, 22);
    text(c, ordinal(q.place), x + 16, y + 8, q.place === 1 ? '#ffe81a' : '#ffffff'); text(c, me && !online ? 'YOU' : a.nameOf(q.id), x + 54, y + 5, p?.hex ?? '#b3add9', { scale: 2, shadow: SH }); text(c, deeds(a.game, s, q.id), x + w - 12, y + 8, '#ffffff', { align: 1 });
  });
  buttons(app, c); foot(c, app, !online || o.session.host ? '{OK}: SELECT' : `${o.room?.players[0]?.name ?? ''} STARTS THE NEXT ROUND`);
}
