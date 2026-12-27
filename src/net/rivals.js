// The other players. Their positions come in a few times a second and a little late, so they
// are shown a moment in the past, where the way between two known positions can be filled in.
// No network, no clock and no drawing in here.

import { lerp, clamp, lerpAngle } from '../core/math.js';
import { unpack } from './snapshot.js';

const KEEP = 40, GUESS = 14; // moments remembered; frames to carry on in a straight line when nothing new comes
export const AWAY = 300; // frames of silence after which somebody counts as away
const JUMP = 90; // px a frame. Anything faster is a warp gate, a checkpoint or nonsense, and is not drawn as a movement

export class Rivals {
  constructor() { this.map = new Map(); this.round = 0; this.late = 24; }
  /** A new round: forget where everybody was. every is the number of frames between two messages. */
  reset(round, every) { this.map.clear(); this.round = round; this.setPace(every); }
  /** How far behind to show them: two messages, and a little for the way over the network. */
  setPace(every) { this.late = every * 2 + 8; }
  /** Only the people who are in the room. */
  keep(ids) { for (const id of this.map.keys()) if (!ids.has(id)) this.map.delete(id); }
  get(id) { return this.map.get(id)?.pose ?? null; }
  quiet(id) { const r = this.map.get(id); return r ? r.quiet : Infinity; }

  add(id, message) {
    const m = unpack(message); if (!m || m.round !== this.round) return false;
    let r = this.map.get(id); if (!r) this.map.set(id, (r = { list: [], at: null, pose: null, quiet: 0 }));
    const last = r.list.at(-1)?.frame ?? -1, fresh = m.samples.filter((q) => q.frame > last); if (!fresh.length) return false;
    if (fresh[0].frame > last + 1200 && r.list.length) return false; // twenty seconds ahead of the last one: nobody plays like that
    r.list.push(...fresh); if (r.list.length > KEEP) r.list.splice(0, r.list.length - KEEP); r.quiet = 0; return true;
  }

  /** Once for every frame of the game. */
  step() {
    for (const r of this.map.values()) {
      r.quiet++; const newest = r.list.at(-1).frame, goal = newest + r.quiet - 1 - this.late;
      if (r.at === null || Math.abs(goal - r.at) > 90) r.at = Math.max(goal, r.list[0].frame); else r.at += clamp(1 + (goal - r.at) * 0.04, 0.6, 1.6); // slip toward the right moment, too slowly to be seen
      const pose = this.poseAt(r), old = r.pose; if (!pose) continue;
      const far = !old || Math.hypot(pose.x - old.x, pose.y - old.y) > JUMP; pose.px = far ? pose.x : old.x; pose.py = far ? pose.y : old.y; r.pose = pose;
    }
  }
  poseAt(r) {
    const L = r.list; let k = L.length - 1; while (k > 0 && L[k].frame > r.at) k--;
    const a = L[k], b = L[k + 1];
    if (!b) { const t = clamp(r.at - a.frame, 0, GUESS); return { ...a, x: a.x + a.vx * t, y: a.y + (a.grounded ? 0 : a.vy * t) }; }
    const t = clamp((r.at - a.frame) / (b.frame - a.frame), 0, 1);
    if (Math.hypot(b.x - a.x, b.y - a.y) > JUMP * (b.frame - a.frame)) return { ...(t < 0.5 ? a : b) };
    return { ...(t < 0.5 ? a : b), x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), vx: lerp(a.vx, b.vx, t), vy: lerp(a.vy, b.vy, t), angle: lerpAngle(a.angle, b.angle, t) };
  }
}
