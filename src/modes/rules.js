// The rules of the games in an arena: who is it, who was found, who has the flag, what the
// score is. The backend runs them for a round with friends, and the game itself runs the
// very same ones against the computer. There is no network, no clock and no picture in here.
//
// t is always the time since the start of the round in ms. The state is plain JSON. tick()
// does whatever only time does, so everybody who has the state comes to the same result.

import { GAMES } from './games.js';

export const TAG = { long: 120e3, hold: 1200, safe: 3000 };
export const HIDE = { count: 20e3, long: 90e3 };
export const FLAG = { long: 240e3, goal: 3, lie: 12e3, safe: 2500, head: 1800, free: 2500, far: 2000 }; // free: for this long a flag that fell can only be picked up again by those who had it. head: the start somebody gets who has just taken a flag. far: nobody carries a flag across in less, ms
export const VOLLEY = { long: 300e3, goal: 7, quick: 400 };

const rest = (s, list) => s.ids.filter((id) => !list.includes(id));
const add = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };

/** Two teams of about the same size. wish: { id: 0 or 1 } for those who care. Whoever came first gets their wish first. */
export function split(ids, wish = {}) {
  const most = Math.ceil(ids.length / 2), teams = {}, size = [0, 0], put = (id, k) => { teams[id] = k; size[k]++; };
  for (const id of ids) if ((wish[id] === 0 || wish[id] === 1) && size[wish[id]] < most) put(id, wish[id]);
  for (const id of ids) if (!(id in teams)) put(id, size[0] <= size[1] ? 0 : 1); return teams;
}
/** The smaller team, for somebody who comes in late. */
const smaller = (s) => { const n = [0, 0]; for (const id of s.ids) n[s.teams[id]]++; return n[0] <= n[1] ? 0 : 1; };

const RULES = {
  tag: {
    begin: (s, { seed }) => { const n = s.ids.length >= 6 ? 2 : 1; Object.assign(s, { ends: TAG.long, it: [], from: {}, sum: {}, hold: {}, safe: {}, tags: {} }); for (let i = 0; i < n; i++) { const id = s.ids[(seed + i * 3) % s.ids.length]; if (!s.it.includes(id)) { s.it.push(id); s.from[id] = 0; } } },
    act(s, id, a, t) {
      if (a.do !== 'tag') return 'bad-request'; const who = a.who; if (!s.it.includes(id) || !s.ids.includes(who) || s.it.includes(who) || t < (s.hold[id] ?? 0) || t < (s.safe[who] ?? 0)) return 'not-now';
      this.free(s, id, t); s.it.push(who); s.from[who] = t; s.hold[who] = t + TAG.hold; s.safe[id] = t + TAG.safe; add(s.tags, id);
    },
    free(s, id, t) { s.it = s.it.filter((q) => q !== id); add(s.sum, id, t - s.from[id]); delete s.from[id]; },
    /** Latecomers begin with as much time as the others have on average. */
    join: (s, id, t) => { const n = s.ids.length - 1; s.sum[id] = n ? Math.round(rest(s, [id]).reduce((q, o) => q + timeAsIt(s, o, t), 0) / n) : 0; s.safe[id] = t + TAG.safe; },
    leave(s, id, t) { if (!s.it.includes(id)) return; this.free(s, id, t); if (!s.it.length && s.ids.length) { const who = s.ids[0]; s.it.push(who); s.from[who] = t; s.hold[who] = t + TAG.hold; } },
    tick() {},
    rank: (s, id, t) => -timeAsIt(s, id, t),
  },

  hide: {
    /** Everybody takes turns at seeking first. first: who has to seek, when somebody wanted to. */
    begin: (s, { turn, first }) => { Object.assign(s, { ends: HIDE.count + HIDE.long, from: HIDE.count, first: [], seek: [], found: {}, finds: {} }); const n = s.ids.length >= 6 ? 2 : 1; if (first && s.ids.includes(first)) s.first.push(first); for (let i = 0; s.first.length < n; i++) { const id = s.ids[(turn - 1 + i) % s.ids.length]; if (!s.first.includes(id)) s.first.push(id); } s.seek = [...s.first]; },
    act(s, id, a, t) { if (a.do !== 'find') return 'bad-request'; if (!s.seek.includes(id) || !s.ids.includes(a.who) || s.seek.includes(a.who) || t < s.from) return 'not-now'; s.found[a.who] = t; s.seek.push(a.who); add(s.finds, id); },
    join: (s, id, t) => { if (t >= s.from) { s.seek.push(id); s.found[id] = s.from; } },
    leave(s, id) { s.seek = s.seek.filter((q) => q !== id); s.first = s.first.filter((q) => q !== id); if (!s.seek.length && s.ids.length > 1) { s.seek.push(s.ids[0]); s.first.push(s.ids[0]); } },
    tick: (s, t) => { if (t >= s.from && !rest(s, s.seek).length) over(s, Math.max(s.from, ...Object.values(s.found))); },
    /** Somebody nobody found is ahead of everybody. If all were found, the first seekers are. */
    rank: (s, id) => { const all = !rest(s, s.seek).length; return s.first.includes(id) ? (all ? 1e9 : -1) : id in s.found ? s.found[id] : 1e8; },
  },

  flag: {
    begin: (s) => Object.assign(s, { ends: FLAG.long, score: [0, 0], flags: [home(), home()], caps: {}, hits: {}, safe: {}, struck: {} }),
    act(s, id, a, t) {
      const mine = s.teams[id], theirs = 1 - mine, has = s.flags[theirs].by === id, at = Number.isInteger(a.x) && Number.isInteger(a.y) && Math.abs(a.x) < 1e5 && Math.abs(a.y) < 1e5;
      switch (a.do) {
        case 'take': { const f = s.flags[theirs]; if (f.at === 'held' || t < (s.struck[id] ?? 0) + 900) return 'not-now'; Object.assign(f, { fresh: f.at === 'home', at: 'held', by: id, t }); s.safe[id] = t + FLAG.head; return; }
        case 'back': if (s.flags[mine].at !== 'down' || t < s.flags[mine].t + FLAG.free) return 'not-now'; s.flags[mine] = home(); return;
        case 'score': if (!has || s.flags[mine].at !== 'home') return 'not-now'; if (s.flags[theirs].fresh && t - s.flags[theirs].t < FLAG.far) return 'bad-time'; s.flags[theirs] = home(); s.score[mine]++; add(s.caps, id); if (s.score[mine] >= FLAG.goal) over(s, t); return;
        case 'hit': { const who = a.who; if (!s.ids.includes(who) || s.teams[who] !== theirs || t < (s.safe[who] ?? 0) || !at) return 'not-now'; s.safe[who] = t + FLAG.safe; s.struck[who] = t; add(s.hits, id); const f = s.flags[mine]; if (f.by === who) Object.assign(f, { at: 'down', by: null, x: a.x, y: a.y, t }); return; }
        default: return 'bad-request';
      }
    },
    join: (s, id) => { s.teams[id] = smaller(s); },
    leave: (s, id) => { for (const f of s.flags) if (f.by === id) Object.assign(f, home()); },
    tick: (s, t) => { for (const f of s.flags) if (f.at === 'down' && t >= f.t + FLAG.lie) Object.assign(f, home()); },
    rank: (s, id) => s.score[s.teams[id]] - s.score[1 - s.teams[id]],
  },

  volley: {
    begin: (s, { seed }) => Object.assign(s, { ends: VOLLEY.long, score: [0, 0], rally: 1, serve: seed % 2, at: 0, points: {} }),
    /** The ball came down. Whoever sees it says so, and the first one counts. by: who touched it last. */
    act(s, id, a, t) {
      if (a.do !== 'point') return 'bad-request'; if (a.rally !== s.rally || (a.side !== 0 && a.side !== 1) || t < s.at + VOLLEY.quick) return 'not-now';
      s.score[a.side]++; s.rally++; s.serve = a.side; s.at = Math.round(t); if (s.ids.includes(a.by) && s.teams[a.by] === a.side) add(s.points, a.by); if (s.score[a.side] >= VOLLEY.goal) over(s, t);
    },
    join: (s, id) => { s.teams[id] = smaller(s); }, leave() {}, tick() {},
    rank: (s, id) => s.score[s.teams[id]] - s.score[1 - s.teams[id]],
  },
};
const home = () => ({ at: 'home', by: null, x: 0, y: 0, t: 0, fresh: true });
const over = (s, t) => { s.over ??= Math.round(t); };

/** How long somebody has been it by now, ms. */
export const timeAsIt = (s, id, t) => (s.sum[id] ?? 0) + (id in s.from ? Math.max(0, Math.min(t, s.ends) - s.from[id]) : 0);
export const hiders = (s) => rest(s, s.seek);

/** A new round. turn counts the rounds of this game, wish is who wants to be in which team. */
export function begin(game, ids, { seed = 1, turn = 1, wish = {}, first = null } = {}) {
  const s = { ids: [...ids], over: null, ends: 0 }; if (GAMES[game].teams) s.teams = split(ids, wish); RULES[game].begin(s, { seed, turn, first }); return s;
}
/** Bring the state up to date. */
export function tick(game, s, t) { if (s.over !== null) return s; RULES[game].tick(s, t); if (t >= s.ends) over(s, s.ends); return s; }
/** Somebody did something. Returns what is wrong with it, or null when it counts. */
export function act(game, s, id, a, t) {
  tick(game, s, t); if (s.over !== null || t < 0) return 'wrong-phase'; if (!a || typeof a !== 'object' || !s.ids.includes(id)) return 'bad-request';
  const wrong = RULES[game].act(s, id, a, Math.round(t)) ?? null; if (!wrong) tick(game, s, t); return wrong;
}
export function join(game, s, id, t) { tick(game, s, t); if (s.over !== null || s.ids.includes(id)) return; s.ids.push(id); RULES[game].join(s, id, Math.max(0, Math.round(t))); }
/** One player cannot play alone, and neither can one team. */
export function leave(game, s, id, t) {
  tick(game, s, t); if (s.over !== null || !s.ids.includes(id)) return; t = Math.max(0, Math.round(t)); s.ids = s.ids.filter((q) => q !== id); RULES[game].leave(s, id, t);
  if (s.ids.length < 2 || (s.teams && new Set(s.ids.map((q) => s.teams[q])).size < 2)) over(s, t); else tick(game, s, t);
}
/** Everybody from first to last: [{ id, place, score }]. The same score is the same place. */
export function standings(game, s, t) {
  const at = s.over ?? t, list = s.ids.map((id) => ({ id, score: RULES[game].rank(s, id, at) })).sort((a, b) => b.score - a.score); list.forEach((q, i) => { q.place = i && list[i - 1].score === q.score ? list[i - 1].place : i + 1; }); return list;
}

// ---- over the network -------------------------------------------------------------------

const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= 40, int = (v) => Number.isInteger(v) && Math.abs(v) < 1e9, ids = (v) => Array.isArray(v) && v.length <= 8 && v.every(id);
const map = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 64 && Object.entries(v).every(([k, n]) => id(k) && int(n)), pair = (v) => Array.isArray(v) && v.length === 2 && v.every(int), side = (v) => v === 0 || v === 1;
const flag = (f) => !!f && ['home', 'held', 'down'].includes(f.at) && (f.by === null || id(f.by)) && int(f.x) && int(f.y) && int(f.t) && typeof f.fresh === 'boolean';
const SHAPE = {
  tag: { it: ids, from: map, sum: map, hold: map, safe: map, tags: map }, hide: { from: int, first: ids, seek: ids, found: map, finds: map },
  flag: { score: pair, flags: (v) => Array.isArray(v) && v.length === 2 && v.every(flag), caps: map, hits: map, safe: map, struck: map }, volley: { score: pair, rally: int, serve: side, at: int, points: map },
};
/** A state as it came in: a clean copy, or null when it is not one. */
export function readState(game, v) {
  const shape = { ids, ends: int, over: (o) => o === null || int(o), ...(GAMES[game]?.teams ? { teams: (o) => map(o) && Object.values(o).every(side) } : {}), ...SHAPE[game] }; if (!SHAPE[game] || !v || typeof v !== 'object') return null;
  const out = {}; for (const [k, ok] of Object.entries(shape)) { if (!ok(v[k])) return null; out[k] = structuredClone(v[k]); } if (out.teams && !out.ids.every((q) => q in out.teams)) return null; return out;
}
