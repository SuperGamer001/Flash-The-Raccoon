// The backend: one function from a Request to a Response. It does not know where it runs.
// worker.js puts it on Cloudflare and local.mjs on your own computer.
//
//   POST /v1/guest                        a new player: { id, pass }
//   POST /v1/rooms                        open a room  { protocol, name, color, level }
//   POST /v1/rooms/CODE/join              { protocol, name, color }
//   POST /v1/rooms/CODE/token             an Ably token for this player and this room
//   POST /v1/rooms/CODE/beat | leave | dress | game | level | team | start | finish | act | end | kick
//
// Everything but the first needs "Authorization: Bearer <pass>".

import { PROTOCOL, Problem, CODE_KEYS, CODE_LENGTH, isCode, channelsOf, hashLevel } from '../../src/net/protocol.js';
import { GAMES, isGame } from '../../src/modes/games.js';
import { readKey, makePass, readPass, ablyToken, randomId, TOKEN_FOR } from './auth.js';
import { Ably } from './ably.js';

const DESKTOP = 'ftr://app', BODY_MAX = 4000, TOP_SPEED = 27; // px a frame: maxGroundSpeed in data/physics.json
const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((b) => CODE_KEYS[b % CODE_KEYS.length]).join('');

/**
 * env     ABLY_API_KEY, and ALLOWED_ORIGINS for websites other than this one, separated by commas
 * rooms   run(code, method, args) on the one Room with that code
 * json    json(path) reads a file of the game, such as data/campaign.json
 * limit   limit(kind, who) is false when somebody asks too often
 */
export function createApp({ env, rooms, json, limit = async () => true, later = (p) => p, realtime = null, ably = null, clock = Date.now, log = console.error }) {
  const key = readKey(env.ABLY_API_KEY), line = ably ?? (key && new Ably(key)), friends = String(env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);

  async function levelInfo(i) {
    const list = (await json('data/campaign.json')).levels, file = Number.isInteger(i) ? list[i] : null; if (!file) throw new Problem('bad-level');
    const [level, physics] = await Promise.all([json('data/levels/' + file), json('data/physics.json')]);
    return { i, file, name: String(level.name).slice(0, 40), hash: hashLevel(level, physics), floor: Math.floor((level.zones.at(-1).x - level.start.x) / TOP_SPEED) }; // even at top speed all the way, nobody is at the end sooner
  }
  /** The arena of a game, or null for a race. */
  async function placeOf(game) {
    if (!isGame(game)) throw new Problem('bad-game'); const file = GAMES[game].arena; if (!file) return null;
    const [level, physics] = await Promise.all([json('data/arenas/' + file), json('data/physics.json')]); return { file, hash: hashLevel(level, physics) };
  }
  /** Tell the room, and take the tokens of whoever lost their seat. The players hear about it a moment later if Ably is slow. */
  function announce(r) {
    const jobs = [], twice = (fn) => fn().catch(fn); if (r.changed) jobs.push(twice(() => line.publish(channelsOf(r.view.id).server, 'room', r.view))); if (r.removed?.length) jobs.push(twice(() => line.revoke(r.removed))); // news that arrives late is harmless: the game ignores anything older than what it knows
    if (jobs.length) later(Promise.allSettled(jobs).then((all) => { for (const q of all) if (q.status === 'rejected') log('ably: ' + q.reason?.message); }));
  }
  async function act(code, method, args) { const r = await rooms.run(code, method, args); if (r.view) announce(r); if (r.error) throw new Problem(r.error, { 'no-room': 404, removed: 403, 'not-member': 403, 'not-host': 403, full: 409, taken: 409, 'wrong-phase': 409, 'not-now': 409, alone: 409 }[r.error] ?? 400); return r.view; }

  async function answer(request, path, ip) {
    if (!key) throw new Problem('not-set-up', 503);
    const now = clock(), text = await request.text(); let body = {}; if (text.length > BODY_MAX) throw new Problem('bad-request', 413); if (text) { try { body = JSON.parse(text); } catch { throw new Problem('bad-request'); } } if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem('bad-request');
    if (path === '/v1/guest') { if (!(await limit('guest', ip))) throw new Problem('slow', 429); const id = 'p' + randomId(); return { id, pass: await makePass(key, id, now), now }; }
    const me = await readPass(key, /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1], now); if (!me) throw new Problem('bad-pass', 401);
    if (!(await limit('call', me))) throw new Problem('slow', 429);
    const m = /^\/v1\/rooms(?:\/([A-Z0-9]+)\/([a-z]+))?$/.exec(path); if (!m) throw new Problem('bad-request', 404);
    const [, code, what] = m, { name, color } = body, who = { me, now }, opens = !code || what === 'join'; if (code && !isCode(code)) throw new Problem('no-room', 404);
    if (opens && body.protocol !== PROTOCOL) throw new Problem('old-game', 409);
    if (opens && !(await limit('guest', 'join ' + ip))) throw new Problem('slow', 429); // guessing codes has to be hopeless
    if (!code) {
      const level = await levelInfo(body.level ?? 0), id = randomId(15);
      for (let k = 0; k < 5; k++) try { const c = newCode(); return { room: await act(c, 'create', { ...who, code: c, id, level, name, color }), now }; } catch (e) { if (e.code !== 'taken') throw e; }
      throw new Problem('broken', 500);
    }
    switch (what) {
      case 'join': case 'dress': return { room: await act(code, what, { ...who, name, color }), now };
      case 'beat': case 'leave': case 'end': return { room: await act(code, what, who), now };
      case 'token': { const room = await act(code, 'beat', who); return { room, token: await ablyToken(key, me, room.id, now), lasts: TOKEN_FOR, realtime, now }; } // still a member? Then another ten minutes
      case 'level': return { room: await act(code, 'level', { ...who, level: await levelInfo(body.level) }), now };
      case 'game': return { room: await act(code, 'game', { ...who, game: body.game, place: await placeOf(body.game) }), now };
      case 'team': return { room: await act(code, 'team', { ...who, team: body.team }), now };
      case 'act': return { room: await act(code, 'act', { ...who, round: body.round, a: body.a }), now };
      case 'start': return { room: await act(code, 'start', { ...who, seed: crypto.getRandomValues(new Uint32Array(1))[0] % 1e9 }), now };
      case 'finish': return { room: await act(code, 'finish', { ...who, round: body.round, frames: body.frames }), now };
      case 'kick': return { room: await act(code, 'kick', { ...who, who: String(body.who ?? '') }), now };
      default: throw new Problem('bad-request', 404);
    }
  }

  /** ip is where the request came from, for the limits. */
  return async function handle(request, ip = '') {
    const url = new URL(request.url), origin = request.headers.get('origin'), good = !origin || origin === url.origin || origin === DESKTOP || friends.includes(origin);
    const headers = { 'cache-control': 'no-store', vary: 'Origin', 'x-content-type-options': 'nosniff', ...(origin && good ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } : {}) };
    const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...headers, 'content-type': 'application/json' } });
    if (!good) return say({ error: 'bad-origin' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return say({ error: 'bad-request' }, 405);
    try { return say(await answer(request, url.pathname, ip)); }
    catch (e) { if (e instanceof Problem) return say({ error: e.code }, e.status); log(e.stack ?? e); return say({ error: 'broken' }, 500); }
  };
}

/** Rooms in memory, for one computer. Cloudflare keeps them in worker.js. */
export class RoomsHere {
  constructor(Room) { this.Room = Room; this.map = new Map(); }
  async run(code, method, args) {
    for (const [c, r] of this.map) if (r.s && r.over(args.now)) this.map.delete(c);
    let r = this.map.get(code); if (!r) { r = new this.Room(); if (method === 'create') this.map.set(code, r); } return structuredClone(r.run(method, args));
  }
}
/** At most `most` tries in a minute for everybody who asks. */
export function limiter(most, clock = Date.now) {
  let seen = new Map(), since = clock(); return (who) => { if (clock() - since > 60e3) { seen = new Map(); since = clock(); } const n = (seen.get(who) ?? 0) + 1; seen.set(who, n); return n <= most; };
}
