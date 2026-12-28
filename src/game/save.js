// What the game remembers between visits, and the clock of a time attack run. No DOM in here.

const OPTIONS = { glitch: true, light: true, fullscreen: false, music: 7, sound: 8, muted: false, name: '', color: 6, foes: 3, squad: 2, skill: 1, seek: 0 }; // name and color: for playing with friends. The last four: how the games of challenge mode are set up
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Read a save. One that cannot be read, or that comes from an older version, is filled up with the defaults. */
export function readSave(text) {
  let s; try { s = JSON.parse(text ?? '{}'); } catch { s = {}; }
  if (!isMap(s)) s = {};
  for (const [k, v] of Object.entries(OPTIONS)) if (typeof s[k] !== typeof v) s[k] = v;
  for (const k of ['best', 'times']) if (!isMap(s[k])) s[k] = {}; // campaign results, time attack records: { level file: ... }
  return s;
}
/** Forget everything the player has done: unlocked levels, ranks, scores and times. The options stay. */
export function eraseProgress(s) { s.best = {}; s.times = {}; return s; }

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
