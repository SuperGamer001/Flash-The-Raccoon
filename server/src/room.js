// The rules of one room. It decides who is in, who is the host, when a round starts and
// which times count. Nothing in here talks to the network or looks at a clock: the caller
// says who is asking and what time it is, which makes every rule easy to test.

import { MAX_PLAYERS, COUNTDOWN, freeColor, cleanName, isColor } from '../../src/net/protocol.js';

export const GONE = 150e3; // ms without a sign of life before a seat is free again. Browsers slow down hidden tabs, so not too short
export const EMPTY = 600e3; // an empty room is forgotten after this
const SLACK = 180; // frames a finishing time may differ from the backend's own clock

export class Room {
  /** state is what save() gave back earlier, or null for a room that does not exist yet. */
  constructor(state = null) { this.s = state; }

  /** Do something for player `me`. Returns { error } or { view, changed, removed: ids that lost their seat }. */
  run(method, { me, now, ...a }) {
    if (!Object.hasOwn(ACTIONS, method)) return { error: 'bad-request' };
    if (method !== 'create' && (!this.s || this.over(now))) return { error: 'no-room' };
    const before = JSON.stringify(this.s), removed = method === 'create' ? [] : this.sweep(now), member = this.s?.players.find((p) => p.id === me);
    const no = (error) => { if (!removed.length) return { error }; this.s.rev++; return { error, view: this.view(), changed: true, removed }; }; // the others still have to hear about free seats
    if (method !== 'create' && method !== 'join' && !member) return no(this.s.banned.includes(me) ? 'removed' : 'not-member');
    if (member) member.seen = now;
    const r = ACTIONS[method].call(this, { me, now, member, ...a }) ?? {}; if (r.error) return no(r.error);
    const news = JSON.stringify({ ...this.s, players: this.s.players.map(({ seen, ...p }) => p), touched: 0 }) !== this.told(before); if (news) this.s.rev++;
    if (this.s.players.length) this.s.touched = now;
    return { view: this.view(), changed: news, removed: [...removed, ...(r.removed ?? [])] };
  }
  told(json) { const s = JSON.parse(json); return s ? JSON.stringify({ ...s, players: s.players.map(({ seen, ...p }) => p), touched: 0 }) : ''; }
  over(now) { return !this.s.players.length && now - this.s.touched > EMPTY; }
  /** People who closed the game without saying goodbye. */
  sweep(now) { const out = this.s.players.filter((p) => now - p.seen > GONE).map((p) => p.id); if (out.length) { this.s.players = this.s.players.filter((p) => !out.includes(p.id)); this.settle(); } return out; }
  /** The round is over once everybody who is still here has arrived. */
  settle() { const s = this.s; if (s.phase === 'running' && s.players.length && s.players.every((p) => s.round.results.some((q) => q.id === p.id))) s.phase = 'done'; }
  /** Two people with the same name would be hard to tell apart. */
  freeName(name, me) { const used = new Set(this.s.players.filter((p) => p.id !== me).map((p) => p.name)); let n = name; for (let k = 2; used.has(n); k++) n = name.slice(0, 8).trim() + ' ' + k; return n; }
  dress(p, name, color) {
    if (cleanName(name)) p.name = this.freeName(cleanName(name), p.id); if (isColor(color)) p.color = freeColor(color, this.s.players.filter((q) => q.id !== p.id).map((q) => q.color));
    const r = this.s.round?.results.find((q) => q.id === p.id); if (r) Object.assign(r, { name: p.name, color: p.color });
  }

  /** What everybody in the room may know. The first player in the list is the host. */
  view() {
    const s = this.s, L = s.level;
    return { code: s.code, id: s.id, rev: s.rev, phase: s.phase, level: { i: L.i, file: L.file, name: L.name, hash: L.hash }, players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color })), round: s.round && { n: s.round.n, seed: s.round.seed, startAt: s.round.startAt, results: s.round.results } };
  }
}

const ACTIONS = {
  create({ me, now, code, id, level, name, color }) {
    if (this.s && !this.over(now)) return { error: 'taken' };
    this.s = { code, id, rev: 0, phase: 'lobby', level, players: [], round: null, rounds: 0, banned: [], touched: now }; return ACTIONS.join.call(this, { me, now, name, color });
  },
  join({ me, now, name, color }) {
    const s = this.s; if (s.banned.includes(me)) return { error: 'removed' };
    let p = s.players.find((q) => q.id === me);
    if (!p) { if (s.players.length >= MAX_PLAYERS) return { error: 'full' }; p = { id: me, name: '', color: 0, seen: now }; s.players.push(p); p.color = freeColor(color, s.players.filter((q) => q !== p).map((q) => q.color)); if (!cleanName(name)) name = 'FLASH'; }
    this.dress(p, name, color); p.seen = now;
  },
  beat() {},
  dress({ member, name, color }) { this.dress(member, name, color); },
  leave({ me }) { this.s.players = this.s.players.filter((p) => p.id !== me); this.settle(); },
  level({ me, level }) { const e = this.hostOnly(me) ?? (this.s.phase === 'running' ? 'wrong-phase' : null); if (e) return { error: e }; this.s.level = level; this.s.phase = 'lobby'; },
  start({ me, now, seed }) {
    const s = this.s, e = this.hostOnly(me) ?? (s.phase === 'running' ? 'wrong-phase' : null); if (e) return { error: e };
    s.phase = 'running'; s.round = { n: ++s.rounds, seed, startAt: now + COUNTDOWN, results: [] };
  },
  /** Somebody says they reached the gate. Their own clock may be a little off, but not faster than ours, and nobody runs faster than Flash can. */
  finish({ me, now, member, round, frames }) {
    const s = this.s, r = s.round; if (s.phase !== 'running' || !r || r.n !== round) return { error: 'wrong-phase' }; if (!Number.isInteger(frames) || frames < 0) return { error: 'bad-request' };
    if (r.results.some((q) => q.id === me)) return; const real = Math.floor(((now - r.startAt) * 60) / 1000);
    if (real < s.level.floor || frames < s.level.floor) return { error: 'bad-time' };
    r.results.push({ id: me, name: member.name, color: member.color, frames: Math.max(real - SLACK, Math.min(real, frames)) }); r.results.sort((a, b) => a.frames - b.frames); this.settle();
  },
  end({ me }) { const e = this.hostOnly(me); if (e) return { error: e }; this.s.phase = 'lobby'; },
  kick({ me, who }) { const e = this.hostOnly(me); if (e) return { error: e }; if (who === me || !this.s.players.some((p) => p.id === who)) return { error: 'bad-request' }; this.s.players = this.s.players.filter((p) => p.id !== who); this.s.banned.push(who); this.settle(); return { removed: [who] }; },
};
Room.prototype.hostOnly = function (me) { return this.s.players[0]?.id === me ? null : 'not-host'; };
