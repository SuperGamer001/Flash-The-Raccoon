// Everything on the screen that has to do with other players: Flash in their colors, their
// names, the list of who is where, and the menus of PLAY WITH FRIENDS.

import { Animator } from '../game/animator.js';
import { VIEW_W, VIEW_H } from '../game/camera.js';
import { COLORS, MAX_PLAYERS } from '../net/protocol.js';
import { GAMES, TEAMS } from '../modes/games.js';
import { icon } from './match-draw.js';
import { KEYS_WIDE } from '../net/online.js';
import { text, UI_W as W, UI_H as H } from './text.js';
import { clock } from '../game/save.js';
import { lerp, clamp } from '../core/math.js';
import { page, backRow, foot, buttons, NAV, SH } from './screens.js';

const U = W / VIEW_W;
export const ordinal = (n) => n + (['TH', 'ST', 'ND', 'RD'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'TH');
const dyeOf = (hex) => (hex === '#ffffff' ? null : hex);

/** Give a rival's pose the shape of a player, as far as drawing goes. */
function puppet(r, id, q, t) {
  const all = (r.puppets ??= new Map()); let p = all.get(id); if (!p) all.set(id, (p = { anim: new Animator(r.animData), invuln: 0, slash: 0, board: false, hang: null }));
  const def = r.animData.states[q.state] ?? r.animData.states.idle; p.anim.state = q.state; p.anim.anim = def.anim; p.anim.i = Math.min(q.i, p.anim.def.frames.length - 1); p.anim.t = 0; p.anim.advance(q.since * (def.rate ? clamp(Math.hypot(q.vx, q.vy) / def.rate, 0.35, 4) : 1)); // the picture moves on too until the next message
  return Object.assign(p, { x: q.x, y: q.y, px: q.px, py: q.py, vx: q.vx, gsp: q.vx, hr: q.hr, visAngle: q.angle, facing: q.left ? -1 : 1, grav: q.up ? -1 : 1, grounded: q.grounded, mode: q.hidden ? 'held' : q.grind ? 'grind' : q.out ? 'dead' : 'free', steed: q.steed, sled: q.sled, drift: q.drift ? 1 : 0, shield: q.shield, stun: q.stun ? 1 : 0, overdrive: q.overdrive ? 540 - (t % 360) : 0 });
}

/** Where somebody is: a friend's pose, or the real thing when the computer plays them right here. null when there is nothing to see. */
const placeOf = (m, scene) => (scene.arena && !scene.arena.sees(m.id) ? null : m.pose ?? m.body ?? null);
/** The others, behind our own Flash. */
export function drawRivals(r, ctx, w, scene) {
  for (const m of scene.people) {
    const q = placeOf(m, scene); if (!q || Math.abs(q.x - r.cx - VIEW_W / 2) > VIEW_W / 2 + 120 || Math.abs(q.y - r.cy - VIEW_H / 2) > VIEW_H / 2 + 120) continue;
    ctx.globalAlpha = 1; r.drawRacer(ctx, m.body ?? puppet(r, m.id, q, w.frame), m.w ?? w, dyeOf(m.hex));
  }
}

/** Names over heads. They come before everything else, so a sign that is being read lies on top of them. */
export function drawNames(r, ctx, scene) {
  const a = scene.arena, taken = (x, y) => (a ? !a.s.teams && x < 132 && y < 20 + scene.people.length * 12 : x < 132 && y > 38 && y < 52 + scene.people.length * 12); // where the list is
  for (const m of scene.people) {
    const q = placeOf(m, scene); if (!q || q.hidden || (m.body && q.mode === 'held' && !q.hang) || (a?.game === 'hide' && a.s.seek.includes(a.me) && !a.s.seek.includes(m.id))) continue; const x = (lerp(q.px, q.x, r.alpha) - r.cx) * U, feet = (lerp(q.py, q.y, r.alpha) - r.cy) * U; let y = feet - (q.steed ? 98 : a?.game === 'tag' && a.s.it.includes(m.id) ? 66 : 40) * (q.up || q.grav < 0 ? -0.8 : 1);
    if (taken(x, y)) y = feet + 26; if (taken(x, y) || x < -30 || x > W + 30 || y < -10 || y > H + 10) continue;
    text(ctx, m.name, x, y, m.away ? '#b3add9' : m.hex, { align: 0.5, shadow: SH });
  }
}

/** The list on the left, the countdown and whatever there is to say. */
export function drawOnlineHud(ctx, w, scene) {
  const waits = scene.people.some((m) => !m.place);
  scene.people.forEach((m, i) => {
    const y = 50 + i * 12, c = m.away ? '#8d85b8' : '#ffffff'; ctx.fillStyle = SH; ctx.fillRect(11, y - 1, 9, 9); ctx.fillStyle = m.hex; ctx.fillRect(12, y, 7, 7);
    text(ctx, m.name, 25, y, m.me ? '#ffe81a' : c, { shadow: SH }); text(ctx, m.place ? ordinal(m.place) : m.away ? 'AWAY' : Math.floor(m.way * 100) + '%', 116, y, m.place ? '#8dffb0' : c, { align: 1, shadow: SH });
  });
  if (scene.count) { text(ctx, scene.count > 3 ? 'GET READY' : String(scene.count), W / 2, scene.count > 3 ? 150 : 130, '#ffe81a', { align: 0.5, scale: scene.count > 3 ? 4 : 9, shadow: SH }); } else if (scene.go) text(ctx, 'GO!', W / 2, 130, '#8dffb0', { align: 0.5, scale: 8, shadow: SH });
  if (scene.line === 'lost' && w.frame % 60 < 42) text(ctx, 'RECONNECTING', W / 2, 14, '#ffc52e', { align: 0.5, shadow: SH }); else if (scene.note) text(ctx, scene.note.text, W / 2, 14, scene.note.color, { align: 0.5, shadow: SH });
  if (w.finished > 60 && waits) text(ctx, 'WAITING FOR THE OTHERS', W / 2, H - 34, '#ffffff', { align: 0.5, shadow: SH });
}

// ---- menus ---------------------------------------------------------------------------

const say = (app, ctx, y) => { const o = app.online, n = o.busy ? { text: o.busy + '...'.slice(0, 1 + ((app.t >> 4) % 3)), color: '#9af4ff' } : o.told; if (n) text(ctx, n.text, W / 2, y, n.color, { align: 0.5, shadow: SH }); };

/** Rows with a label on the left and a value on the right. */
export function list(app, ctx, x, y, w, gap) {
  app.items.forEach(([label, , adjust, locked, value], i) => {
    const on = i === app.menu, top = y + i * gap, mid = top - 6 + Math.floor((gap - 3 - 7) / 2), c = locked ? '#6d659a' : on ? '#ffe81a' : '#ffffff', dx = on && app.nudge > 0 ? Math.round(Math.sin(app.nudge) * 3) : 0; app.hit(i, x, top - 7, w, gap);
    ctx.fillStyle = on ? '#141030f0' : '#14103090'; ctx.fillRect(x, top - 6, w, gap - 3); if (on) { ctx.fillStyle = '#ffe81a'; ctx.fillRect(x, top - 6, 3, gap - 3); ctx.fillRect(x + w - 3, top - 6, 3, gap - 3); }
    if (value === undefined) { text(ctx, label, x + w / 2 + dx, mid, c, { align: 0.5, shadow: SH }); return; } text(ctx, label, x + 12, mid, c, { shadow: SH });
    const k = label === 'COLOR' ? COLORS.find((q) => q.name === value) : label === 'TEAM' ? TEAMS.find((q) => q.name === value) : null, right = x + w - 12; text(ctx, adjust && on ? `< ${value} >` : value, right, mid, k ? k.hex : c, { align: 1, shadow: SH });
  });
  if (app.nudge > 0) app.nudge -= 1;
}
/** Flash on a menu, one and a half times as large as in the game. */
function model(app, r, ctx, x, feet, hex, state = 'idle', t = r.t) { const d = app.animations, a = d.animations[d.states[state].anim], ticks = Array.isArray(a.ticks) ? a.ticks[0] : a.ticks; r.drawCell(ctx, app.sheets.right, a.frames[Math.floor(t / ticks) % a.frames.length], x, feet - 29, { dye: dyeOf(hex) }); }

export function drawOnline(app, r) {
  const o = app.online, ctx = page(app, r, 'dawn', 'PLAY WITH FRIENDS');
  if (!o.server) {
    ['PLAYING WITH FRIENDS DOES NOT WORK IN THIS COPY OF THE GAME.', '', ...(app.devMode ? [o.mixedUp ? 'THE ADDRESS IN DATA/ONLINE.JSON BELONGS TO ABLY, NOT TO THE SERVER.' : 'DATA/ONLINE.JSON HAS NO ADDRESS OF A SERVER.', 'SEE SERVER/README.MD'] : ['GET THE NEWEST VERSION AND TRY AGAIN.'])].forEach((l, i) => text(ctx, l, W / 2, 130 + i * 16, '#ffffff', { align: 0.5, shadow: SH })); backRow(app, ctx, 0, 280); foot(ctx, app, NAV); return;
  }
  const hex = COLORS[o.color].hex; ctx.fillStyle = '#141030a8'; ctx.fillRect(84, 84, 150, 164); ctx.fillStyle = hex; ctx.fillRect(84, 84, 150, 3); ctx.fillRect(84, 245, 150, 3); model(app, r, ctx, 159, 206, hex, 'run'); text(ctx, o.name || '?', 159, 222, hex, { align: 0.5, scale: 2, shadow: SH });
  list(app, ctx, 262, 98, 294, 31); text(ctx, `RACES, TAG, HIDE AND SEEK, FLAGS AND VOLLEYBALL FOR UP TO ${MAX_PLAYERS} PLAYERS`, W / 2, 272, '#b3add9', { align: 0.5, shadow: SH }); say(app, ctx, 296);
  foot(ctx, app, [0, 1].includes(app.menu) ? (app.menu ? 'LEFT AND RIGHT: CHANGE   {BACK}: BACK' : '{OK}: CHANGE   {BACK}: BACK') : NAV);
}

/** A keyboard on the screen, for gamepads and fingers. A real one just types. */
export function drawTyping(app, r) {
  const { kind, keys, max, text: word } = app.online.typing, code = kind === 'code', ctx = page(app, r, 'dawn', code ? 'JOIN A ROOM' : 'YOUR NAME'), n = keys.length, k = 34, x0 = (W - KEYS_WIDE * k) / 2, y0 = 126, last = Math.floor((n - 1) / KEYS_WIDE);
  const w = 26, left = (W - max * w) / 2; for (let i = 0; i < max; i++) { const x = left + i * w, here = i === word.length; ctx.fillStyle = '#141030d0'; ctx.fillRect(x + 1, 62, w - 3, 34); ctx.fillStyle = here && r.t % 40 < 24 ? '#ffe81a' : '#6d659a'; ctx.fillRect(x + 1, 94, w - 3, 2); if (word[i]) text(ctx, word[i], x + w / 2 - 0.5, 69, '#ffffff', { align: 0.5, scale: 3 }); }
  [...keys].forEach((c, i) => { const x = x0 + (i % KEYS_WIDE) * k, y = y0 + Math.floor(i / KEYS_WIDE) * 30, on = i === app.menu; app.hit(i, x, y, k, 30); ctx.fillStyle = on ? '#ffe81a' : '#141030c0'; ctx.fillRect(x + 2, y + 2, k - 4, 26); text(ctx, c === ' ' ? 'SPC' : c, x + k / 2, y + (c === ' ' ? 12 : 8), on ? '#141030' : '#ffffff', { align: 0.5, scale: c === ' ' ? 1 : 2 }); });
  [word ? 'DELETE' : 'BACK', 'DONE'].forEach((l, j) => { const i = n + j, x = x0 + j * KEYS_WIDE * k / 2, y = y0 + (last + 1) * 30 + 4, on = i === app.menu, bw = KEYS_WIDE * k / 2; app.hit(i, x, y, bw, 28); ctx.fillStyle = on ? '#ffe81a' : '#141030c0'; ctx.fillRect(x + 2, y, bw - 4, 26); text(ctx, l, x + bw / 2, y + 6, on ? '#141030' : j ? '#8dffb0' : '#ffffff', { align: 0.5, scale: 2 }); });
  say(app, ctx, 106); foot(ctx, app, app.input.device === 'touch' ? `TAP ${code ? 'THE CODE YOUR FRIEND SEES' : 'YOUR NAME'}` : app.input.device === 'keys' ? `TYPE ${code ? 'THE CODE YOUR FRIEND SEES' : 'YOUR NAME'}   ENTER: DONE   ESC: BACK` : '{OK}: SELECT   {BACK}: DELETE');
}

export function drawLobby(app, r) {
  const o = app.online, room = o.room; if (!room) return; const G = GAMES[o.game], pick = app.campaign[o.wish.level ?? room.level.i]?.level, ctx = page(app, r, (G.arena ? { tag: 'lantern', hide: 'wildwood', flag: 'windward', volley: 'calm' }[o.game] : pick?.zones[0].theme) ?? 'dawn', ''), s = o.session;
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = room.players[i], x = 18 + (i % 4) * 80, y = 34 + Math.floor(i / 4) * 136, me = p?.id === s.me, hex = p && COLORS[me ? o.wish.color ?? p.color : p.color].hex, here = p && (me ? s.line === 'on' : s.here.has(p.id)); ctx.fillStyle = p ? '#141030c8' : '#14103060'; ctx.fillRect(x, y, 76, 130); ctx.fillStyle = p ? hex : '#352d62'; ctx.fillRect(x, y, 76, 2); ctx.fillRect(x, y + 128, 76, 2);
    if (!p) { text(ctx, 'FREE', x + 38, y + 62, '#6d659a', { align: 0.5 }); continue; } if (me) { ctx.fillRect(x, y, 2, 130); ctx.fillRect(x + 74, y, 2, 130); }
    ctx.globalAlpha = here ? 1 : 0.45; model(app, r, ctx, x + 40, y + 94, hex, 'idle', r.t + i * 37); ctx.globalAlpha = 1; const side = G.teams ? (me && o.wish.team !== undefined ? o.wish.team : p.team) : null; if (side !== null) { ctx.fillStyle = TEAMS[side].hex; ctx.fillRect(x + 2, y + 2, 72, 11); text(ctx, TEAMS[side].name, x + 38, y + 4, SH, { align: 0.5 }); } text(ctx, p.name, x + 38, y + 102, hex, { align: 0.5, shadow: SH }); text(ctx, !here ? (me ? 'CONNECTING' : 'AWAY') : i === 0 ? 'HOST' : me ? 'YOU' : 'READY', x + 38, y + 115 + (G.teams ? 3 : 0), !here ? '#ffc52e' : i === 0 ? '#ffe81a' : '#b3add9', { align: 0.5 });
  }
  const x = 350, w = 272, mid = x + w / 2; text(ctx, 'ROOM CODE', mid, 36, '#9af4ff', { align: 0.5, shadow: SH }); text(ctx, room.code, mid, 52, '#ffffff', { align: 0.5, scale: 6, shadow: SH }); text(ctx, 'YOUR FRIENDS JOIN WITH THIS CODE', mid, 104, '#b3add9', { align: 0.5, shadow: SH });
  if (!s.host) { icon(ctx, o.game, x + 22, 146, r.t, true); text(ctx, G.name, x + 48, 138, G.color, { scale: 2, shadow: SH }); text(ctx, G.arena ? G.line : room.level.name, mid, 166, '#ffffff', { align: 0.5, shadow: SH }); text(ctx, room.phase === 'running' ? 'A ROUND IS RUNNING' : `${room.players[0].name} STARTS THE ROUND`, mid, 184, '#ffe81a', { align: 0.5, shadow: SH }); }
  list(app, ctx, x, s.host ? 126 : 204, w, 29); say(app, ctx, 316); foot(ctx, app, app.items[app.menu]?.[2] ? 'LEFT AND RIGHT: CHANGE' : '{OK}: SELECT');
}

export function drawKick(app, r) { const ctx = page(app, r, 'dusk', 'REMOVE WHO?'); list(app, ctx, 190, 84, 260, 26); text(ctx, 'THEY CANNOT COME BACK INTO THIS ROOM', W / 2, 300, '#b3add9', { align: 0.5, shadow: SH }); foot(ctx, app, NAV); }

/** Who arrived when, while the last ones are still running. */
export function drawStandings(app, r) {
  const o = app.online, v = app.versus, room = o.room, ctx = r.ui; ctx.fillStyle = '#0b0818d0'; ctx.fillRect(0, 0, W, H); if (!room && !v) return; const people = v ? v.people : room.players, done = v ? v.places().map((q) => ({ ...q, ...people.find((p) => p.id === q.id) })) : room.round?.results ?? [], rest = people.filter((p) => !done.some((q) => q.id === p.id)), mine = v ? 'me' : o.session.me, first = done.findIndex((q) => q.id === mine);
  text(ctx, first < 0 ? (rest.length ? 'STILL RUNNING' : 'ALL HERE') : first === 0 ? 'YOU WIN' : `YOU ARE ${ordinal(v ? done[first].place : first + 1)}`, W / 2, 26, first === 0 ? '#8dffb0' : '#19f0ff', { align: 0.5, scale: 3, shadow: SH }); text(ctx, app.world?.level.name ?? room?.level.name, W / 2, 54, '#ffffff', { align: 0.5 });
  [...done, ...rest].slice(0, 9).forEach((p, i) => {
    const y = 74 + i * 24, hex = p.hex ?? COLORS[p.color].hex, me = p.id === mine, at = done[i], x = 150, w = 340; ctx.fillStyle = me ? '#241c4cf0' : '#141030c0'; ctx.fillRect(x, y, w, 21); ctx.fillStyle = hex; ctx.fillRect(x, y, 4, 21);
    text(ctx, at ? ordinal(i + 1) : '-', x + 16, y + 7, i === 0 && at ? '#ffe81a' : '#ffffff'); text(ctx, p.name, x + 56, y + 4, hex, { scale: 2, shadow: SH }); if (!at) { text(ctx, 'RUNNING', x + w - 12, y + 7, '#b3add9', { align: 1 }); return; }
    text(ctx, clock(at.frames, true), x + w - 12, y + 4, '#ffffff', { align: 1, scale: 2 });
  });
  say(app, ctx, 288); buttons(app, ctx); foot(ctx, app, v || o.session.host ? '{OK}: SELECT' : `${room.players[0].name} STARTS THE NEXT ROUND`);
}
