// The other players. Their positions come in a few times a second and are already a little
// old by then, so everybody is shown where they should be right now: the last known moment,
// carried on for as long as the message was on its way. When the next message knows better,
// the picture glides over to it. No network, no clock and no drawing in here.

import { lerp, clamp, lerpAngle, wrapAngle } from '../core/math.js';
import { unpack } from './snapshot.js';

const KEEP = 40; // moments remembered
export const AWAY = 300; // frames of silence after which somebody counts as away
const JUMP = 90; // px a frame. Anything faster is a warp gate, a checkpoint or nonsense, and is not drawn as a movement
/** How the guessing works, in frames and shares. tests/online.test.mjs measures what it is worth. */
export const TUNE = {
  way: 4, // how old a message is when nobody says, as from a game of version 0.2.0
  lead: 20, // carry on for this long when nothing new comes, then come to rest
  rest: 6,
  old: 45, // older than this is a clock that is wrong
  trust: 0.2, // how fast the guess of where their game is follows the messages
  glide: 0.25, // how much of a wrong guess is put right in one frame, and how softly that begins
  soft: 0.5,
  snap: 260, // px. Further off than this is not a wrong guess
  flat: 0.9, // radians. Up to this slope the feet are kept on the ground
  bend: 0.8, // how much of a curve in the ground goes on
};

export class Rivals {
  constructor() { this.map = new Map(); this.round = 0; }
  /** A new round: forget where everybody was. */
  reset(round) { this.map.clear(); this.round = round; }
  /** Only the people who are in the room. */
  keep(ids) { for (const id of this.map.keys()) if (!ids.has(id)) this.map.delete(id); }
  get(id) { return this.map.get(id)?.pose ?? null; }
  quiet(id) { const r = this.map.get(id); return r ? r.quiet : Infinity; }

  /** clock: frames since the start on the clock everybody shares. With it and the time in the message we know how old the message is. */
  add(id, message, clock = null) {
    const m = unpack(message); if (!m || m.round !== this.round) return false;
    let r = this.map.get(id); if (!r) this.map.set(id, (r = { list: [], now: null, pose: null, quiet: 0, cx: 0, cy: 0 }));
    const last = r.list.at(-1)?.frame ?? -1, fresh = m.samples.filter((q) => q.frame > last); if (!fresh.length) return false;
    if (fresh[0].frame > last + 1200 && r.list.length) return false; // twenty seconds ahead of the last one: nobody plays like that
    r.list.push(...fresh); if (r.list.length > KEEP) r.list.splice(0, r.list.length - KEEP); r.quiet = 0;
    const now = r.list.at(-1).frame + (m.at !== null && Number.isFinite(clock) ? clamp(clock - m.at, 0, TUNE.old) : TUNE.way); r.now = r.now === null || Math.abs(now - r.now) > 30 ? now : r.now + (now - r.now) * TUNE.trust; return true;
  }

  /** Once for every frame of the game. col: the ground of the level, so nobody is guessed into it. */
  step(col = null) {
    for (const r of this.map.values()) {
      r.quiet++; r.now++; const q = poseAt(r.list, r.now, col), old = r.pose; r.pose = q;
      if (!old || Math.hypot(q.x - old.x, q.y - old.y) > TUNE.snap) { q.px = q.x; q.py = q.y; r.cx = r.cy = 0; continue; }
      const x = old.x + q.vx, y = old.y + q.vy; r.cx += ((q.x - x) * TUNE.glide - r.cx) * TUNE.soft; r.cy += ((q.y - y) * TUNE.glide - r.cy) * TUNE.soft; q.px = old.x; q.py = old.y; q.x = x + r.cx; q.y = y + r.cy; q.angle = lerpAngle(old.angle, q.angle, 0.5);
    }
  }
}

/** Where somebody was, is or should be at a frame of their own game. */
function poseAt(L, at, col) {
  let k = L.length - 1; while (k > 0 && L[k].frame > at) k--; const a = L[k], b = L[k + 1]; if (!b) return ahead(a, L[k - 1], at - a.frame, col);
  const t = clamp((at - a.frame) / (b.frame - a.frame), 0, 1); if (Math.hypot(b.x - a.x, b.y - a.y) > JUMP * (b.frame - a.frame)) return { ...(t < 0.5 ? a : b), since: 0 };
  return { ...(t < 0.5 ? a : b), since: t < 0.5 ? at - a.frame : 0, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), vx: lerp(a.vx, b.vx, t), vy: lerp(a.vy, b.vy, t), angle: lerpAngle(a.angle, b.angle, t) };
}
/** Carry on from the last known moment for n frames. before: the moment ahead of it, which tells how the speed was changing. */
function ahead(a, before, n, col) {
  const late = Math.max(0, n - TUNE.lead), left = Math.exp(-late / TUNE.rest); if (late) n = TUNE.lead + TUNE.rest * (1 - left);
  const q = { ...a, since: n }; if (n <= 0 || a.hidden) return q; const d = before && a.frame - before.frame <= 12 && before.grounded === a.grounded ? a.frame - before.frame : 0;
  if (a.grounded || a.grind) { // along the ground, and around the curve it was in
    const v = Math.hypot(a.vx, a.vy), h = Math.atan2(a.vy, a.vx), w = d ? clamp(wrapAngle(a.angle - before.angle) / d, -0.12, 0.12) * TUNE.bend : 0, turn = w * n; q.angle = a.angle + turn;
    if (Math.abs(turn) > 0.01) { q.x += (v / w) * (Math.sin(h + turn) - Math.sin(h)); q.y -= (v / w) * (Math.cos(h + turn) - Math.cos(h)); } else { q.x += a.vx * n; q.y += a.vy * n; } q.vx = v * Math.cos(h + turn); q.vy = v * Math.sin(h + turn);
  } else { // through the air, falling as fast as before
    const g = d ? clamp((a.vy - before.vy) / d, -1, 1) : 0; q.x += a.vx * n; q.y += a.vy * n + (g * n * n) / 2; q.vy = a.vy + g * n;
  }
  if (col) stop(col, a, q); q.vx *= left; q.vy *= left; return q;
}
/** Not through a wall, and not into the ground after a fall. */
function stop(col, a, q) {
  const dx = q.x - a.x, side = Math.abs(dx) > 1 && Math.abs(a.angle) < 0.6 && !a.up ? col.raycast(a.x, a.y - 8, Math.sign(dx), 0, Math.abs(dx) + 10, null, { solidOnly: true, filter: steep }) : null; if (side) { q.x = side.x - Math.sign(dx) * 10; q.vx = 0; }
  if (a.grounded && !a.up && Math.abs(a.angle) < TUNE.flat && !a.grind) { // keep the feet on it. In loops and under ceilings the curve has to do
    const up = 26 + Math.abs(q.x - a.x) * 0.3, h = col.raycast(q.x, q.y - up, 0, 1, up + a.hr + 26, null, { filter: floor }); if (h) { q.y = h.y - a.hr; q.angle = h.angle; } return;
  }
  if (a.grounded || a.grind || a.up || q.y <= a.y) return; const h = col.raycast(q.x, a.y, 0, 1, q.y - a.y + a.hr, null); if (h) { q.y = h.y - a.hr; q.vy = 0; }
}
const steep = (s) => Math.abs(s.nx) > 0.9, floor = (s) => s.ny < -0.5;
