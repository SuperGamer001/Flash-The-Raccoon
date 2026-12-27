// Flash as he travels over the network: a short list of numbers per moment. Whatever comes
// in is checked here, because another player's game can send anything it likes. The result
// is only ever drawn. It never touches the world of the player who receives it.

import { STATE_INFO } from '../game/animator.js';

const F = { left: 1, grounded: 2, up: 4, overdrive: 8, shield: 16, hidden: 32, steed: 64, sled: 128, drift: 256, stun: 512, grind: 1024, out: 2048 };
const FAR = 1e6, MAX_SAMPLES = 24;

/** Flash right now: [frame, x, y, speed x, speed y, angle, height, pose, picture of the pose, flags]. */
export function take(p, frame) {
  let f = 0; const on = (k, v) => { if (v) f |= F[k]; };
  on('left', p.facing < 0); on('grounded', p.grounded); on('up', p.grav < 0); on('overdrive', p.overdrive > 0); on('shield', p.shield); on('hidden', p.mode === 'held' && !p.hang); on('steed', p.steed); on('sled', p.sled); on('drift', p.drift > 0); on('stun', p.stun > 0); on('grind', p.mode === 'grind'); on('out', p.mode === 'dead');
  const v = (a, b) => (Math.abs(a - b) > 90 ? 0 : Math.round((a - b) * 10)); // a warp gate or a checkpoint is not a speed
  return [frame, Math.round(p.x), Math.round(p.y), v(p.x, p.px), v(p.y, p.py), Math.round(p.visAngle * 100), Math.round(p.hr), p.anim.state, p.anim.i, f];
}
/** One moment, read back. null when it is not one. */
export function read(a) {
  if (!Array.isArray(a) || a.length !== 10) return null; const [frame, x, y, vx, vy, angle, hr, state, i, f] = a;
  for (const v of [frame, x, y, vx, vy, angle, hr, i, f]) if (!Number.isInteger(v)) return null;
  if (frame < 0 || frame > 1e7 || Math.abs(x) > FAR || Math.abs(y) > FAR || Math.abs(vx) > 900 || Math.abs(vy) > 900 || Math.abs(angle) > 700 || hr < 4 || hr > 60 || i < 0 || i > 99 || f < 0 || f > 4095) return null;
  if (typeof state !== 'string' || !Object.hasOwn(STATE_INFO, state)) return null;
  const flag = (k) => (f & F[k]) !== 0;
  return { frame, x, y, vx: vx / 10, vy: vy / 10, angle: angle / 100, hr, state, i, left: flag('left'), grounded: flag('grounded'), up: flag('up'), overdrive: flag('overdrive'), shield: flag('shield'), hidden: flag('hidden'), steed: flag('steed'), sled: flag('sled'), drift: flag('drift'), stun: flag('stun'), grind: flag('grind'), out: flag('out') };
}
/** Several moments in one message, with the round they belong to. at: frames since the start on the clock everybody shares, when the newest of them was now. */
export const pack = (round, samples, at) => ({ n: round, s: samples, ...(Number.isFinite(at) ? { t: Math.round(at * 10) / 10 } : {}) });
export function unpack(m) {
  if (!m || typeof m !== 'object' || !Number.isInteger(m.n) || !Array.isArray(m.s) || m.s.length > MAX_SAMPLES) return null;
  const out = []; for (const a of m.s) { const q = read(a); if (!q || (out.length && q.frame <= out.at(-1).frame)) return null; out.push(q); }
  return out.length ? { round: m.n, samples: out, at: Number.isFinite(m.t) ? m.t : null } : null; // version 0.2.0 does not say when
}
/** Is there anything new to tell the others? */
export const same = (a, b) => !!a && !!b && a.every((v, k) => k === 0 || v === b[k]);
