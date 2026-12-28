// What the game remembers between visits, where the campaign goes on, and the clock of a time attack run. No DOM in here.

import { roleOf } from './entities.js';
import './wilds.js';

const OPTIONS = { glitch: true, light: true, fullscreen: false, music: 7, sound: 8, muted: false, name: '', color: 6, foes: 3, squad: 2, skill: 1, seek: 0 }; // name and color: for playing with friends. The last four: how the games of challenge mode are set up
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Read a save. One that cannot be read, or that comes from an older version, is filled up with the defaults. */
export function readSave(text) {
  let s; try { s = JSON.parse(text ?? '{}'); } catch { s = {}; }
  if (!isMap(s)) s = {};
  for (const [k, v] of Object.entries(OPTIONS)) if (typeof s[k] !== typeof v) s[k] = v;
  for (const k of ['best', 'times']) if (!isMap(s[k])) s[k] = {}; // campaign results, time attack records: { level file: ... }
  s.campaign = readMark(s.campaign);
  return s;
}

// ---- the auto save of the campaign ---------------------------------------------------------------
// A bookmark: { level: its file, at: the checkpoint or null for the start, time, volts, score, hits, deaths, kills,
// gone: which volts have been picked up, of: how many the level has, tools: dev tools were used }

const whole = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
/** The start of a level, with nothing done yet. */
export const freshMark = (level) => ({ level, at: null, time: 0, volts: 0, score: 0, hits: 0, deaths: 0, kills: 0, gone: [], of: 0, tools: false });
/** Where a World is right now: at its last checkpoint, as it was the moment Flash got there. */
export function mark(w, level, tools = false) {
  const { score, hits, deaths, kills } = w.stats, c = w.checkpoint, all = w.voltsPlaced;
  return { level, at: c && { x: c.x, y: c.y }, time: w.time, volts: w.player.volts, score, hits, deaths, kills, gone: all.flatMap((e, i) => (e.dead ? [i] : [])), of: all.length, tools };
}
/** Somebody stops between two checkpoints. They start again at the last one, but what it has cost them stays. */
export function leaveOff(m, w) {
  const dead = w.player.mode === 'dead'; return { ...m, time: Math.max(m.time, w.time), hits: w.stats.hits, deaths: w.stats.deaths, volts: dead ? 0 : Math.min(m.volts, w.player.volts), gone: dead ? [] : m.gone };
}
/** A bookmark as it comes out of a save: a clean copy, or null when it is not one. */
export function readMark(v) {
  if (!isMap(v) || typeof v.level !== 'string' || !v.level) return null; const m = freshMark(v.level); for (const k of ['time', 'volts', 'score', 'hits', 'deaths', 'kills', 'of']) m[k] = whole(v[k]);
  if (isMap(v.at) && Number.isFinite(v.at.x) && Number.isFinite(v.at.y)) m.at = { x: v.at.x, y: v.at.y }; if (Array.isArray(v.gone)) m.gone = v.gone.filter((i) => Number.isInteger(i) && i >= 0); m.tools = v.tools === true; return m;
}
/** The checkpoints of a level from left to right, as the place where Flash comes back. */
export const checkpointsOf = (level) => level.entities.filter((e) => roleOf(e.type) === 'checkpoint').map((e) => ({ x: e.x, y: e.y - 32 })).sort((a, b) => a.x - b.x);
/** The level may have changed since: go on at the checkpoint that is there now, or at the last one before it. */
export function fitMark(m, level) { if (!m.at) return m; const all = checkpointsOf(level); return { ...m, at: all.find((c) => c.x === m.at.x && c.y === m.at.y) ?? all.findLast((c) => c.x <= m.at.x) ?? null }; }
/** Forget everything the player has done: unlocked levels, ranks, scores, times and the place in the campaign. The options stay. */
export function eraseProgress(s) { s.best = {}; s.times = {}; s.campaign = null; return s; }

/** Frames as m:ss, or m:ss.cc. */
export function clock(frames, cents = false) {
  const f = Math.max(0, Math.round(frames)), s = Math.floor(f / 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` + (cents ? '.' + String(Math.floor(((f % 60) * 100) / 60)).padStart(2, '0') : '');
}
/** How far ahead (-) or behind (+). */
export const gapText = (d) => (d < 0 ? '-' : '+') + clock(Math.abs(d), true);

/** One try at a level against the clock. record is the best one so far: { time, splits: { checkpoint x: frames } }. */
export class Run {
  constructor(record = null) { this.record = record; this.splits = {}; this.last = null; }
  /** After every step of the world. The first touch of each checkpoint is a split time. */
  step(w) {
    const x = w.checkpoint?.x; if (x === undefined || x in this.splits) return;
    this.splits[x] = w.time; const old = this.record?.splits?.[x]; this.last = { frame: w.frame, time: w.time, diff: old === undefined ? null : w.time - old };
  }
  /** The result, and the record to keep from now on. fair is false when dev tools helped. */
  finish(w, fair = true) {
    const old = this.record?.time ?? null, time = w.time, better = fair && (old === null || time < old);
    return { time, old, better, fair, diff: old === null ? null : time - old, record: better ? { time, splits: this.splits } : this.record };
  }
}
