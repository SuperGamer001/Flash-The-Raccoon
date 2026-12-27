// PLAY WITH FRIENDS, between the menus and the session: what the rows do, when a round
// begins, what is sent while playing and what the renderer needs to show the others.

import { Problem, COLORS, NAME_KEYS, CODE_KEYS, NAME_MAX, CODE_LENGTH, cleanName, cleanCode, isColor, freeColor, sendEvery, hashLevel, SAMPLE_EVERY } from './protocol.js';
import { Session } from './session.js';
import { take, pack, same } from './snapshot.js';
import { AWAY } from './rivals.js';
import { PADS } from '../core/hints.js';

export const KEYS_WIDE = 10; // letters in one row of the screen keyboard
const KEEP = 'ftr-online'; // where the pass lies. Apart from the save, so erasing that does not make you somebody new
let lib = null;
const loadAbly = () => (lib ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'src/net/vendor/ably.min.js'; s.onload = () => ok(globalThis.AblyPubSub); s.onerror = () => { lib = null; no(new Problem('offline')); }; document.head.append(s); }));

/** Where the backend is. The desktop app and GitHub Pages read data/online.json. Without an address in there, a website asks the server it came from, except on GitHub Pages, which only has files, and dev mode tries this computer. */
export function serverFor(config, place, dev) {
  const local = /^https?:$/.test(place.protocol) && !/\.github\.io$/.test(place.hostname) ? place.origin : ''; if (local && /^(localhost|127\.0\.0\.1)$/.test(place.hostname)) return local;
  const set = String(config?.server ?? '').trim().replace(/\/+$/, ''), full = set && !/^https?:\/\//i.test(set) ? 'https://' + set : set; return (isAbly(full) ? '' : full) || local || (dev ? 'http://localhost:8787' : '');
}
/** Easy to mix up: Ably has an address of its own, but the game has to know the one of our server. */
export const isAbly = (address) => /^(https?:\/\/)?([\w-]+\.)*(ably|ably-realtime)\.(io|net|com)([:/]|$)/i.test(String(address ?? '').trim());

export class Online {
  constructor(app, server, mixedUp = false) {
    this.app = app; this.server = server; this.mixedUp = mixedUp; this.busy = null; this.note = null; this.typing = null; this.wish = {}; this.round = 0; this.mine = [];
    this.session = new Session({ server, loadAbly, keep: { get: () => localStorage.getItem(KEEP), set: (t) => localStorage.setItem(KEEP, t) }, on: { room: (r, old) => this.onRoom(r, old), gone: (words) => { this.home(); this.say(words, '#ff9a7a'); } } });
    addEventListener('pagehide', () => this.session.leave(true));
  }
  get room() { return this.session.room; }
  /** A round is on the screen, whichever menu lies on top of it. */
  get live() { return this.app.mode === 'online' && !!this.app.world; }
  get color() { const c = this.app.settings.color; return isColor(c) ? c : 6; }
  get name() { return cleanName(this.app.settings.name); }

  say(text, color = '#ffc52e', ms = 6000) { this.note = { text, color, until: Date.now() + ms }; }
  get told() { return this.note && Date.now() < this.note.until ? this.note : null; }
  async run(words, fn) {
    if (this.busy) return; this.busy = words;
    try { await fn(); } catch (e) { if (!(e instanceof Problem)) console.error(e); this.say(e instanceof Problem ? e.message : 'SOMETHING WENT WRONG', '#ff9a7a'); } finally { this.busy = null; }
  }
  save() { this.app.applySettings(); }

  // ---- menus ---------------------------------------------------------------------

  rows(screen) {
    const a = this.app, s = this.session, back = ['BACK', () => a.goBack()], tint = (c) => COLORS[c].name;
    switch (screen) {
      case 'online': if (!this.server) return [back];
        return [['NAME', () => this.type('name'), null, false, this.name || 'CHOOSE ONE'], ['COLOR', () => this.tint(1), (d) => this.tint(d), false, tint(this.color)],
          ['CREATE A ROOM', () => this.named(() => this.enter(null))], ['JOIN A ROOM', () => this.named(() => this.type('code'))], back];
      case 'typing': return [...this.typing.keys].map((c) => [c, () => this.letter(c)]).concat([this.typing.text ? ['DELETE', () => this.erase()] : ['BACK', () => a.goBack()], ['DONE', () => this.done()]]);
      case 'lobby': { const color = ['COLOR', () => this.tint(1), (d) => this.tint(d), false, tint(this.wish.color ?? s.self?.color ?? this.color)], out = ['LEAVE ROOM', () => this.leave()];
        return s.host ? [['LEVEL', () => this.pick(1), (d) => this.pick(d), false, this.levelName], ['START', () => this.begin()], color, ['REMOVE A PLAYER', () => a.go('kick'), null, this.room.players.length < 2], out] : [color, out]; }
      case 'kick': return [...this.room.players.filter((p) => p.id !== s.me).map((p) => [p.name, () => { a.go('lobby', 3); this.run('ONE MOMENT', () => s.kick(p.id)); }]), back];
      case 'pause': return [['RESUME', () => a.resume()], ['LAST CHECKPOINT', () => { a.dev({ type: 'respawn' }); a.resume(); }], ['OPTIONS', () => a.options()], ...(s.host ? [['END THIS ROUND', () => this.run('ONE MOMENT', () => s.end())]] : []), ['LEAVE ROOM', () => this.leave()]];
      case 'results': return [...(s.host ? [['NEXT ROUND', () => this.run('ONE MOMENT', () => s.end())]] : []), ['LEAVE ROOM', () => this.leave()]];
    }
    return null;
  }
  get levelName() { const w = this.wish.level; return w === undefined ? this.room.level.name : this.app.campaign[w].level.name; }

  /** Ask for a name first if there is none yet. */
  named(then) { if (this.name) then(); else this.type('name', then); }
  type(kind, then = null) { const code = kind === 'code'; this.typing = { kind, then, keys: code ? CODE_KEYS : NAME_KEYS, max: code ? CODE_LENGTH : NAME_MAX, text: code ? '' : this.name }; this.note = null; this.app.go('typing', code || !this.name ? 0 : NAME_KEYS.length + 1); }
  letter(c) { const t = this.typing; if (!t.keys.includes(c)) return false; if (t.text.length >= t.max) return false; t.text += c; if (t.text.length === t.max) this.app.menu = t.keys.length + 1; return true; }
  erase() { const t = this.typing; t.text = t.text.slice(0, -1); }
  /** A key of the real keyboard while a name or a code is typed. Enter stays with the menu: after typing, DONE is chosen. */
  key(e) {
    const t = this.typing, a = this.app; if (/^Arrow|^Enter$|^Escape$|^F\d/.test(e.key)) return false; if (e.ctrlKey || e.metaKey || e.altKey) return true;
    if (e.key === 'Backspace' || e.key === 'Delete') { this.erase(); a.audio.play('back'); } else if (e.key.length === 1 && this.letter(e.key.toUpperCase())) { a.menu = t.keys.length + 1; a.audio.play('move'); }
    a.input.clear(); e.preventDefault(); return true; // W, A, S, D, X and the space bar also steer and jump: not now
  }
  /** Move over the screen keyboard: rows of ten letters, and DELETE and DONE below them. */
  steer(at, x, y) {
    const n = this.typing.keys.length, w = KEYS_WIDE, last = Math.floor((n - 1) / w);
    if (at >= n) { if (x) return at === n ? n + 1 : n; if (y) return y < 0 ? Math.min(n - 1, last * w + (at === n ? 2 : 7)) : at === n ? 2 : 7; return at; }
    let row = Math.floor(at / w), col = at % w; const size = (r) => Math.min(w, n - r * w); if (x) col = (col + x + size(row)) % size(row); if (y) { row += y; if (row > last || row < 0) return row < 0 || col > 4 ? n + 1 : n; col = Math.min(col, size(row) - 1); } return row * w + col;
  }
  done() {
    const t = this.typing, a = this.app;
    if (t.kind === 'name') { const n = cleanName(t.text); if (!n) { this.say('TYPE A NAME FIRST'); return; } a.settings.name = n; this.save(); a.go('online', 0); t.then?.(); return; }
    const code = cleanCode(t.text); if (code.length < CODE_LENGTH) { this.say(`A CODE HAS ${CODE_LENGTH} LETTERS AND NUMBERS`); return; } this.enter(code);
  }
  /** Back out of a menu. True when that is all there is to do. */
  back() {
    const a = this.app;
    if (a.screen === 'online') { a.go('title', a.titleRow('PLAY WITH FRIENDS')); return true; }
    if (a.screen === 'typing') { if (PADS[a.input.device] && this.typing.text) this.erase(); else a.go('online', this.typing.kind === 'code' ? 3 : 0); return true; }
    if (a.screen === 'kick') { a.go('lobby', 3); return true; }
    if (a.screen === 'lobby' || a.screen === 'results') { a.menu = a.items.length - 1; return true; } // never leave a room by accident
    return false;
  }

  enter(code) { this.app.go('online', code ? 3 : 2); return this.run(code ? 'JOINING' : 'OPENING A ROOM', () => this.session.enter(code, { name: this.name, color: this.color, level: 0 })); }
  leave() { this.session.leave(); this.home(); }
  home() { this.round = 0; this.wish = {}; if (this.app.tool) return; this.app.toTitle('online'); }
  begin() { this.run('STARTING', async () => { clearTimeout(this.wish.t); if (this.wish.level !== undefined) await this.session.setLevel(this.wish.level); await this.session.start(); }); }

  /** The next color, or in a room the next one nobody else has. */
  tint(d) {
    const s = this.session, others = this.room ? this.room.players.filter((p) => p.id !== s.me).map((p) => p.color) : [], n = COLORS.length; let c = this.wish.color ?? s.self?.color ?? this.color;
    do c = (c + d + n) % n; while (others.includes(c)); this.app.settings.color = c; this.save(); if (this.room) { this.wish.color = c; this.soon(() => s.dress(this.name || s.self.name, c)); }
  }
  /** The host looks through the levels they have unlocked themselves. */
  pick(d) { const a = this.app, n = a.campaign.length; let i = this.wish.level ?? this.room.level.i; do i = (i + d + n) % n; while (!a.unlocked(i)); this.wish.level = i; this.soon(() => this.session.setLevel(i)); }
  /** Wait until somebody has stopped pressing left and right before telling everybody. */
  soon(fn) { clearTimeout(this.wish.t); this.wish.t = setTimeout(async () => { const w = this.wish; try { await fn(); } catch (e) { this.say(e.message, '#ff9a7a'); } if (this.wish === w) this.wish = {}; }, 350); }

  // ---- the room changes -------------------------------------------------------------

  onRoom(r, old) {
    const a = this.app, me = this.session.me;
    if (old) {
      for (const p of r.players) if (!old.players.some((q) => q.id === p.id)) this.say(`${p.name} JOINED`, COLORS[p.color].hex, 4000);
      for (const p of old.players) if (!r.players.some((q) => q.id === p.id)) this.say(`${p.name} LEFT`, COLORS[p.color].hex, 4000);
      if (old.host !== r.host && r.host === me) { this.say('YOU ARE THE HOST NOW', '#ffe81a'); if (a.screen === 'lobby' || a.screen === 'results' || a.screen === 'pause') a.menu = 0; }
      if (a.screen === 'kick') { if (r.host !== me || r.players.length < 2) a.go('lobby', 0); else a.menu = Math.min(a.menu, r.players.length - 1); }
    }
    if (r.phase === 'running' && r.round.n !== this.round) this.play(r); else if (!old || (r.phase === 'lobby' && this.live)) { if (a.tool) a.closeTool(false); a.toTitle('lobby'); a.menu = this.session.host ? 1 : 0; }
  }
  /** Load the level and wait for the start. */
  async play(r) {
    const a = this.app; this.round = r.round.n;
    try {
      const f = await fetch('data/levels/' + r.level.file); if (!f.ok) throw new Problem('old-game'); const level = await f.json(); if (hashLevel(level, JSON.parse(a.stock)) !== r.level.hash) throw new Problem('old-game'); // everybody has to run through the same place
      if (this.room?.round?.n !== r.round.n || this.room.phase !== 'running') return; if (a.tool) a.closeTool(false);
      this.mine = []; this.last = null; this.sent = 0; this.arrived = false; this.note = null; a.start(level, { name: r.level.file, mode: 'online', seed: r.round.seed });
    } catch (e) { a.toTitle('lobby'); this.say(e instanceof Problem ? e.message : 'THE LEVEL COULD NOT BE LOADED', '#ff9a7a', 12e3); }
  }

  // ---- while playing ------------------------------------------------------------------

  /** Frames since the start on the clock everybody shares. Negative while the countdown runs. */
  get clock() { return Math.floor(this.session.frames); }
  get waiting() { return this.live && !this.app.world.frame && this.clock < 0; }
  /** After every step of the world. */
  step(w) {
    const s = this.session, r = this.room?.round; if (!r) return; const p = w.player, f = w.frame; s.rivals.step(w.col);
    if (!w.finished && Math.abs(this.clock - w.time) > 20) w.time = Math.max(0, this.clock); // a slow computer or a hidden tab does not stop the clock
    if (f % SAMPLE_EVERY === 0 && w.finished < 150) {
      const a = take(p, f), old = this.last; if (!same(old, a)) { if (old && old[0] < f - SAMPLE_EVERY) this.mine.push([f - SAMPLE_EVERY, ...old.slice(1)]); this.mine.push(a); this.last = a; } else if (f - this.sent >= 60 && !this.mine.length) { this.mine.push(a); this.last = a; } // standing still is told once a second
      if (this.mine.length && f - this.sent >= sendEvery(this.room.players.length)) { s.send(pack(r.n, this.mine.splice(0).slice(-20), s.frames)); this.sent = f; }
    }
    if (w.finished && !this.arrived) { this.arrived = true; if (this.app.devLog.some((d) => d.type !== 'respawn')) this.say('NOT COUNTED: DEV TOOLS WERE USED'); else this.report(r.n, w.time); }
  }
  /** Tell the backend about reaching the gate. A bad line gets a few more tries. */
  async report(n, frames, tries = 5) {
    try { await this.session.finish(n, frames); } catch (e) { if (e.code === 'offline' && tries > 1 && this.room?.round?.n === n) setTimeout(() => this.report(n, frames, tries - 1), 2000); else if (e.code !== 'wrong-phase') this.say(e.message, '#ff9a7a'); }
  }
  /** Everything the renderer has to know. */
  scene(w) {
    const s = this.session, r = this.room; if (!r) return null; const start = w.level.start.x, end = w.bounds.x1, c = this.clock, results = r.round?.results ?? [];
    const people = r.players.map((p) => {
      const me = p.id === s.me, pose = me ? null : s.rivals.get(p.id), i = results.findIndex((q) => q.id === p.id), x = me ? w.player.x : pose?.x ?? start;
      return { id: p.id, name: p.name, hex: COLORS[p.color].hex, me, pose, place: i + 1, away: !me && (s.rivals.quiet(p.id) > AWAY || !s.here.has(p.id)) && i < 0 && c > 300, way: Math.max(0, Math.min(1, (x - start) / (end - start))) };
    }).sort((a, b) => (a.place || 99) - (b.place || 99) || b.way - a.way);
    return { people, dye: this.dye(s.self?.color), count: this.waiting ? Math.ceil(-c / 60) : 0, go: !this.waiting && w.frame < 50, line: s.line, note: this.told };
  }
  dye(c) { return c === undefined || COLORS[c].name === 'SILVER' ? null : COLORS[c].hex; }
}
