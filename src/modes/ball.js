// The volleyball. Between two hits it flies the same way on every computer, so a hit is all
// that has to be sent. Whoever hears of one later works out where the ball is by now.

import { BALL } from './games.js';
import { clamp } from '../core/math.js';

const GIVE = BALL.r * 0.5 + 3; // a net gives in a little
/** The longer a rally lasts, the faster everything about the ball gets. It still flies the same curves. */
const pace = (n) => 1 + Math.min(n, 24) * 0.022;

export class Ball {
  /** net: { x, y } on the ground. x0, x1: the walls */
  constructor(net, x0, x1) { Object.assign(this, { net, x0, x1 }); this.rally = 0; }

  /** A new rally: it hangs over the side that serves and drops at frame f. */
  serve(rally, side, f) { const { net } = this; this.start = f; this.set({ rally, n: 0, k: 0, side, by: null, f, x: net.x + (side ? 1 : -1) * 210, y: net.y - BALL.up - 60, vx: 0, vy: 0 }); }
  set(h) { this.hit = h; this.rally = h.rally; this.f = h.f; this.x = this.px = h.x; this.y = this.py = h.y; this.vx = h.vx; this.vy = h.vy; this.down = null; this.fall = BALL.gravity * pace(h.n) ** 2; }
  /** Somebody touched it. Of two hits with the same number the earlier one is right. Returns false for one that is too late. */
  take(h) { const o = this.hit; if (h.rally !== this.rally || h.n < o.n || (h.n === o.n && (h.f > o.f || (h.f === o.f && String(h.by) >= String(o.by))))) return false; this.set(h); return true; }

  /** On to frame f. */
  to(f) { for (let k = 0; this.f < f && k < 900; k++) this.step(); return this; }
  step() {
    this.f++; this.px = this.x; this.py = this.y; if (this.down) return; const { r } = BALL, { net } = this, top = net.y - BALL.net;
    this.vy += this.fall; this.x += this.vx; this.y += this.vy;
    if (this.x < this.x0 + r) { this.x = this.x0 + r; this.vx = Math.abs(this.vx) * 0.8; } if (this.x > this.x1 - r) { this.x = this.x1 - r; this.vx = -Math.abs(this.vx) * 0.8; }
    if (Math.abs(this.x - net.x) < GIVE && this.y > top - r * 0.6) { // into the net, or onto the top of it
      const s = Math.sign(this.px - net.x) || (this.vx > 0 ? -1 : 1); if (this.py < top - r * 0.5 && this.vy > 0) { this.vy = -Math.abs(this.vy) * 0.5; this.vx += (this.vx || s) > 0 ? 0.6 : -0.6; this.y = top - r * 0.6; } else { this.x = net.x + s * GIVE; this.vx = s * Math.abs(this.vx) * 0.45; }
    }
    if (this.y > net.y - r) { this.y = net.y - r; this.vx = this.vy = 0; this.down = { f: this.f, side: this.x < net.x ? 0 : 1 }; }
  }
  /** Where it comes down to height y, and when. Leaves the ball alone. */
  falls(y) { const b = Object.assign(Object.create(Ball.prototype), this); for (let k = 0; k < 400 && !b.down; k++) { b.step(); if (b.vy > 0 && b.y >= y) break; } return { x: b.x, y: b.y, f: b.f, side: b.x < this.net.x ? 0 : 1 }; }
  touches(side) { return this.hit.side === side && this.hit.n ? this.hit.k : 0; }

  /** What a touch by p does. how: 'bump', 'lob' with the staff or 'smash' in a dash. The staff always gets it over the net, and a smash is as flat as the net allows. */
  after(p, side, by, how, f) {
    const dir = side ? -1 : 1, top = this.net.y - BALL.net, off = this.x - p.x; let vx, vy;
    const g = BALL.gravity, d = Math.max(1, (this.net.x - this.x) * dir), wall = Math.max(1, d - GIVE), clear = top - BALL.r - 8, rise = (t) => (clear - this.y) / t - (g * t) / 2; // rise(t): how fast it has to go up or down to be just above the net after t frames
    if (how === 'smash') { vx = dir * 11; vy = clamp(rise(wall / 11), -8, 3.4); } else if (how === 'lob') {
      const far = d + clamp(d * 1.5, 60, 170), floor = this.net.y - BALL.r - this.y; for (vy = -7.4; vy > -11; vy -= 0.4) { const t = (-vy + Math.sqrt(vy * vy + 2 * g * floor)) / g; vx = (dir * far) / t; if (vy <= rise((wall / far) * t)) break; }
    } else { vx = Math.max(-3.6, Math.min(3.6, off * 0.1 + (p.x - p.px) * 0.3)); vy = p.grounded ? -6.9 : -7.4; }
    const s = pace(this.hit.n + 1); vx *= s; vy *= s; return { rally: this.rally, n: this.hit.n + 1, k: this.touches(side) + 1, side, by, f, x: this.x, y: Math.min(this.y, this.net.y - BALL.r - 4), vx, vy };
  }
}

/** A hit as it travels, and back. null when it is not one that team `side` could have made. */
export const packHit = (h) => [h.rally, h.n, h.k, h.f, ...[h.x, h.y, h.vx * 10, h.vy * 10].map((v) => Math.round(v * 10))];
export function readHit(a, by, side, net) {
  if (!Array.isArray(a) || a.length !== 8 || !a.every((v) => Number.isInteger(v) && Math.abs(v) < 1e7)) return null; const [rally, n, k, f] = a, [x, y, vx, vy] = [a[4] / 10, a[5] / 10, a[6] / 100, a[7] / 100];
  if (n < 1 || k < 1 || k > BALL.touches || Math.abs(vx) > 18 || Math.abs(vy) > 18 || (x - net.x) * (side ? 1 : -1) < -BALL.r - 6 || y > net.y || y < net.y - 1500) return null; return { rally, n, k, f, x, y, vx, vy, side, by };
}
