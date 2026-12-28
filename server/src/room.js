// The rules of one room. It decides who is in, who is the host, when a round starts and
// which times count. Nothing in here talks to the network or looks at a clock: the caller
// says who is asking and what time it is, which makes every rule easy to test.

import { MAX_PLAYERS, COUNTDOWN, freeColor, cleanName, isColor } from '../../src/net/protocol.js';
import { GAMES } from '../../src/modes/games.js';
import { begin, act, tick, join, leave } from '../../src/modes/rules.js';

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
    const before = JSON.stringify(this.s), removed = method === 'create' ? [] : this.sweep(now); if (method !== 'create') this.settle(now); const member = this.s?.players.find((p) => p.id === me);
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
  sweep(now) { const out = this.s.players.filter((p) => now - p.seen > GONE).map((p) => p.id); if (out.length) this.drop(out, now); return out; }
  /** These people are not in the room anymore. */
  drop(ids, now) { const s = this.s; s.players = s.players.filter((p) => !ids.includes(p.id)); if (s.phase === 'running' && s.round.state) for (const id of ids) leave(s.round.game, s.round.state, id, now - s.round.startAt); this.settle(now); }
  /** A race is over once everybody who is still here has arrived, and a game in an arena when its rules say so. */
  settle(now) { const s = this.s; if (s.phase !== 'running') return; if (s.round.state) { if (tick(s.round.game, s.round.state, now - s.round.startAt).over !== null) s.phase = 'done'; } else if (s.players.length && s.players.every((p) => s.round.results.some((q) => q.id === p.id))) s.phase = 'done'; }
  /** Two people with the same name would be hard to tell apart. */
  freeName(name, me) { const used = new Set(this.s.players.filter((p) => p.id !== me).map((p) => p.name)); let n = name; for (let k = 2; used.has(n); k++) n = name.slice(0, 8).trim() + ' ' + k; return n; }
  dress(p, name, color) {
    if (cleanName(name)) p.name = this.freeName(cleanName(name), p.id); if (isColor(color)) p.color = freeColor(color, this.s.players.filter((q) => q.id !== p.id).map((q) => q.color));
    const r = this.s.round?.results.find((q) => q.id === p.id); if (r) Object.assign(r, { name: p.name, color: p.color });
  }

  /** What everybody in the room may know. The first player in the list is the host. */
  view() {
    const s = this.s, L = s.level;
    return { code: s.code, id: s.id, rev: s.rev, phase: s.phase, game: s.game, place: s.place, level: { i: L.i, file: L.file, name: L.name, hash: L.hash }, players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, team: p.team ?? null })), round: s.round && { n: s.round.n, game: s.round.game, state: s.round.state, seed: s.round.seed, startAt: s.round.startAt, results: s.round.results } };
  }
}

const ACTIONS = {
  create({ me, now, code, id, level, name, color }) {
    if (this.s && !this.over(now)) return { error: 'taken' };
    this.s = { code, id, rev: 0, phase: 'lobby', game: 'race', place: null, level, players: [], round: null, rounds: 0, banned: [], touched: now }; return ACTIONS.join.call(this, { me, now, name, color });
  },
  join({ me, now, name, color }) {
    const s = this.s; if (s.banned.includes(me)) return { error: 'removed' };
    let p = s.players.find((q) => q.id === me);
    if (!p) { if (s.players.length >= MAX_PLAYERS) return { error: 'full' }; p = { id: me, name: '', color: 0, seen: now }; s.players.push(p); p.color = freeColor(color, s.players.filter((q) => q !== p).map((q) => q.color)); if (!cleanName(name)) name = 'FLASH'; }
    this.dress(p, name, color); p.seen = now; if (s.phase === 'running' && s.round.state) join(s.round.game, s.round.state, me, now - s.round.startAt);
  },
  beat() {},
  dress({ member, name, color }) { this.dress(member, name, color); },
  leave({ me, now }) { this.drop([me], now); },
  /** Which game is next. place: the arena it is played in, or null for a race. */
  game({ me, game, place }) { const e = this.hostOnly(me) ?? (this.s.phase === 'running' ? 'wrong-phase' : null); if (e) return { error: e }; Object.assign(this.s, { game, place, phase: 'lobby' }); },
  /** Which team somebody would like to be in: 0, 1, or null when they do not mind. */
  team({ member, team }) { member.team = team === 0 || team === 1 ? team : null; },
  level({ me, level }) { const e = this.hostOnly(me) ?? (this.s.phase === 'running' ? 'wrong-phase' : null); if (e) return { error: e }; this.s.level = level; this.s.phase = 'lobby'; },
  start({ me, now, seed }) {
    const s = this.s, e = this.hostOnly(me) ?? (s.phase === 'running' ? 'wrong-phase' : null); if (e) return { error: e };
    if (s.players.length < GAMES[s.game].min) return { error: 'alone' }; const ids = s.players.map((p) => p.id), wish = Object.fromEntries(s.players.map((p) => [p.id, p.team ?? null]));
    s.phase = 'running'; s.round = { n: ++s.rounds, game: s.game, seed, startAt: now + COUNTDOWN, results: [], state: s.game === 'race' ? null : begin(s.game, ids, { seed, turn: s.rounds, wish }) };
  },
  /** Somebody says they reached the gate. Their own clock may be a little off, but not faster than ours, and nobody runs faster than Flash can. */
  finish({ me, now, member, round, frames }) {
    const s = this.s, r = s.round; if (s.phase !== 'running' || !r || r.n !== round || r.state) return { error: 'wrong-phase' }; if (!Number.isInteger(frames) || frames < 0) return { error: 'bad-request' };
    if (r.results.some((q) => q.id === me)) return; const real = Math.floor(((now - r.startAt) * 60) / 1000);
    if (real < s.level.floor || frames < s.level.floor) return { error: 'bad-time' };
    r.results.push({ id: me, name: member.name, color: member.color, frames: Math.max(real - SLACK, Math.min(real, frames)) }); r.results.sort((a, b) => a.frames - b.frames); this.settle(now);
  },
  /** Somebody did something in an arena: a touch, a flag, a point. What they may do is up to the rules, and they can only speak for themselves. */
  act({ me, now, round, a }) {
    const s = this.s, r = s.round; if (s.phase !== 'running' || !r?.state || r.n !== round) return { error: 'wrong-phase' }; const error = act(r.game, r.state, me, a, now - r.startAt); this.settle(now); if (error) return { error };
  },
  end({ me }) { const e = this.hostOnly(me); if (e) return { error: e }; this.s.phase = 'lobby'; },
  kick({ me, who, now }) { const e = this.hostOnly(me); if (e) return { error: e }; if (who === me || !this.s.players.some((p) => p.id === who)) return { error: 'bad-request' }; this.s.banned.push(who); this.drop([who], now); return { removed: [who] }; },
};
Room.prototype.hostOnly = function (me) { return this.s.players[0]?.id === me ? null : 'not-host'; };
