// What the game and the backend agree on. Both load this file, so it uses nothing from
// the browser, Electron or Node. Raise PROTOCOL when an older game could not play along.

import { isGame, GAMES } from '../modes/games.js';
import { readState } from '../modes/rules.js';

export const PROTOCOL = 2; // 2: games in arenas, and races without the boss
export const MAX_PLAYERS = 8;
export const NAME_MAX = 10, CODE_LENGTH = 6;
export const COUNTDOWN = 5000; // from pressing start to the first step, ms: long enough to load the level

/** The tints of Flash. The last one is his own fur. More than there are seats, so everybody can have their own. */
export const COLORS = [
  { name: 'RED', hex: '#ff4d4d' }, { name: 'ORANGE', hex: '#ff9330' }, { name: 'YELLOW', hex: '#ffe234' }, { name: 'LIME', hex: '#a6f03c' },
  { name: 'GREEN', hex: '#2fcf6b' }, { name: 'AQUA', hex: '#2ee8d6' }, { name: 'SKY', hex: '#4fb4ff' }, { name: 'BLUE', hex: '#5568ff' },
  { name: 'PURPLE', hex: '#a25bff' }, { name: 'PINK', hex: '#ff6fd0' }, { name: 'BROWN', hex: '#b5763f' }, { name: 'SILVER', hex: '#ffffff' },
];
export const isColor = (i) => Number.isInteger(i) && i >= 0 && i < COLORS.length;
const rgb = (c) => [1, 3, 5].map((k) => parseInt(COLORS[c].hex.slice(k, k + 2), 16)), apart = (a, b) => { const p = rgb(a), q = rgb(b), r = (p[0] + q[0]) / 512; return (2 + r) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (3 - r) * (p[2] - q[2]) ** 2; }; // about as different as they look
/** The color somebody wants. If it is taken, the free one that looks least like all the others in the room. */
export function freeColor(want, taken) {
  if (isColor(want) && !taken.includes(want)) return want; const free = COLORS.map((_, i) => i).filter((i) => !taken.includes(i)); if (!taken.length || !free.length) return 0;
  const far = (c) => Math.min(...taken.map((t) => apart(c, t))); return free.reduce((a, b) => (far(b) > far(a) ? b : a));
}

export const NAME_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.!';
export const CODE_KEYS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // nothing that looks like something else
const only = (text, keys) => [...String(text ?? '').normalize('NFKD').toUpperCase()].filter((c) => keys.includes(c)).join('');
/** A name as the game can write it, or '' when nothing is left of it. */
export const cleanName = (v) => (typeof v === 'string' ? only(v, NAME_KEYS).replace(/ +/g, ' ').trim().slice(0, NAME_MAX).trim() : '');
export const cleanCode = (v) => (typeof v === 'string' ? only(v, CODE_KEYS).slice(0, CODE_LENGTH) : '');
export const isCode = (v) => typeof v === 'string' && v.length === CODE_LENGTH && cleanCode(v) === v;

/** The two channels of a room. Only the backend may write to `server`; players write their moves to `moves`. */
export const channelsOf = (roomId) => ({ server: `flash:${roomId}:server`, moves: `flash:${roomId}:moves` });
/** What the Ably token of a player allows. Nothing outside of this one room. */
export function capabilityOf(roomId) { const c = channelsOf(roomId); return { [c.server]: ['subscribe', 'presence'], [c.moves]: ['subscribe', 'publish'] }; }

/** Ably's free plan takes 50 messages a second on one channel. Together the players of a room stay below this. */
const PER_SECOND = 42;
export const SAMPLE_EVERY = 3; // frames between two positions inside a message
/** Frames between two messages of one player. Ten a second in a small room, five in a full one. */
export const sendEvery = (players) => Math.max(6, Math.ceil((Math.max(1, players) * 60) / PER_SECOND));

/** A fingerprint of everything that decides how a level plays. Two games may only meet when theirs are the same. */
export function hashLevel(level, physics) {
  const s = JSON.stringify([physics, level]); let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
  return [a, b].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/** What can go wrong, in words for the player. The backend only ever sends the short name. */
export const PROBLEMS = {
  'old-game': 'YOUR GAME IS A DIFFERENT VERSION. GET THE NEWEST ONE', 'no-room': 'THERE IS NO ROOM WITH THIS CODE', full: `THIS ROOM IS FULL. ${MAX_PLAYERS} PLAYERS IS THE MOST`,
  removed: 'YOU WERE REMOVED FROM THIS ROOM', 'not-member': 'YOU ARE NOT IN THIS ROOM ANYMORE', 'not-host': 'ONLY THE HOST CAN DO THAT', 'bad-level': 'THIS LEVEL DOES NOT EXIST ON THE SERVER', 'bad-game': 'THE SERVER DOES NOT KNOW THIS GAME', alone: 'THIS GAME NEEDS AT LEAST TWO PLAYERS', 'not-now': 'TOO LATE FOR THAT',
  'bad-time': 'THIS TIME CANNOT BE RIGHT', 'wrong-phase': 'TOO LATE FOR THAT', slow: 'TOO MANY TRIES. WAIT A MINUTE', 'not-set-up': 'THE SERVER HAS NO ABLY KEY YET', offline: 'THE SERVER DOES NOT ANSWER',
  'bad-pass': 'PLEASE TRY AGAIN', 'bad-request': 'THE SERVER DID NOT UNDERSTAND THAT', 'bad-origin': 'THIS WEBSITE MAY NOT USE THE SERVER', broken: 'SOMETHING WENT WRONG ON THE SERVER',
};
export class Problem extends Error { constructor(code, status = 400) { super(PROBLEMS[code] ?? code); this.code = code; this.status = status; } }

const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max, int = (v, lo = 0, hi = 1e9) => Number.isInteger(v) && v >= lo && v <= hi;
/** The state of a room as it came over the network: a clean copy, or null when it is not one. */
export function readRoom(v) {
  if (!v || typeof v !== 'object' || !isCode(v.code) || !str(v.id, 40) || !int(v.rev) || !['lobby', 'running', 'done'].includes(v.phase)) return null;
  const L = v.level, A = v.place, R = v.round, P = v.players, file = (o) => !!o && str(o.file, 60) && /^[\w-]+\.json$/.test(o.file) && str(o.hash, 20); if (!isGame(v.game) || !file(L) || !str(L.name, 60) || !int(L.i, 0, 99) || (GAMES[v.game].arena ? !file(A) : A !== null)) return null;
  if (!Array.isArray(P) || P.length > MAX_PLAYERS || !P.every((p) => p && str(p.id, 40) && cleanName(p.name) === p.name && p.name && isColor(p.color) && [null, 0, 1].includes(p.team ?? null))) return null;
  if (R && (!int(R.n, 1) || !int(R.seed) || !int(R.startAt, 0, 1e14) || !Array.isArray(R.results) || !R.results.every((q) => q && str(q.id, 40) && cleanName(q.name) === q.name && isColor(q.color) && int(q.frames)))) return null;
  const state = R && R.game !== 'race' ? readState(R.game, R.state) : null; if (R && (!isGame(R.game) || (R.game !== 'race' && !state))) return null;
  return {
    game: v.game, place: A && { file: A.file, hash: A.hash }, code: v.code, id: v.id, rev: v.rev, phase: v.phase, host: P[0]?.id ?? null, level: { i: L.i, file: L.file, name: L.name, hash: L.hash },
    players: P.map((p) => ({ id: p.id, name: p.name, color: p.color, team: p.team ?? null })), round: R ? { n: R.n, game: R.game, state, seed: R.seed, startAt: R.startAt, results: R.results.map((q) => ({ id: q.id, name: q.name, color: q.color, frames: q.frames })) } : null,
  };
}
