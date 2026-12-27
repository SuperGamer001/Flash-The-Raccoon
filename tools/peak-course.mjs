// Course parts for the mountains, used by the generators of levels 6 and 7. They hold to one rule: fast stretches have
// nothing on them that hurts, and whatever hurts stands behind a small wall, where Flash has slowed down and can see it.

import { WildCourse, throwFor } from './wild-course.mjs';

export { throwFor };
const R = Math.round;

export class PeakCourse extends WildCourse {
  bolts(x, y, n, o = {}) { return this.add('volts', x, y, { count: n, gap: 42, ...o }); }
  /** bare: no plants on the slopes, for caves. */
  hill(t, k) { return this.bare ? t : this.hillside(t, k); }

  /** A small wall in two steps, too high to run up. The land behind it stays up there. */
  wall(t) { return t.volt(3, { dx: -34, dy: -120, angle: -90, gap: 36 }).step(-84).flat(84).step(-102); }

  /**
   * Room to brake, a small wall, and beasts on the level ground behind it. foes: [type, distance to the next one, props].
   * after: how much level ground follows, for whatever comes next.
   */
  stop(foes, { run = 460, after = 260, fire = true, sign, item, pods = -60 } = {}) {
    const t = this.next(0, 0); t.flat(run); if (fire) t.put('campfire', -210, 0); if (sign) t.put('trailsign', -120, 0, { text: sign });
    this.wall(t); t.flat(240); for (const [type, room = 250, o = {}] of foes) t.put(type, 0, type === 'wasp' || type === 'owl' ? -150 : type === 'rockwall' || type === 'crystal' || type === 'mud' || type === 'thorns' ? 0 : -20, o).flat(room);
    if (item) t.put('pod', pods, 0, { item }); t.flat(after); return this.hill(t.end());
  }
  /** Nothing but speed. fill(track) shapes the land. volts from a to b along the ground. */
  fast(fill, a, b) { const t = this.next(0, 0); fill(t); this.hill(t.end()); if (b) t.trail(a, b); return t; }

  /** A cliff with a geyser at its foot. The water reaches right up to the rock, so leaning on it is fine. */
  lift(t, height, o = {}) { return t.put('geyser', -62, 0, { width: 130, height: height + 130, power: 11, on: 150, off: 70, ...o }).volt(4, { dx: -62, dy: -110, angle: -90, gap: Math.max(40, R((height - 60) / 4)) }).step(-height); }

  /** A hollow on the way of a ride. A jump clears it; whoever misses the jump drops in, and the floor curves back up to the far side, so the ride goes on. */
  dip(gap, dy = 0) {
    const { x, y } = this, low = 110 + Math.max(0, dy), flat = Math.min(200, R(gap * 0.36)); this.bolts(x + 40, y - 150, 8, { arc: 60, gap: R((gap + 40) / 8) });
    const t = this.island(x - 10, y + low); t.flat(flat).ease(gap + 10 - flat, dy - low).flat(10).end({ depth: 420, flatBottom: true }); this.x = x + gap; this.y = y + dy; return t;
  }
  /** One stretch of a ride, from cut to cut. */
  ride(gap, dy, fill, a, b) { this.dip(gap, dy); return this.fast(fill, a, b); }

  /** Ice on a finished track, in pieces so that every slope is covered. */
  ice(t, xa, xb) {
    const step = 420; for (let x = xa; x < xb; x += step) {
      const e = Math.min(xb, x + step + 56), w = Math.max(48, Math.round((e - x) / 16) * 16); let lo = Infinity, hi = -Infinity; for (let q = x; q <= e; q += 6) { const y = t.surfaceY(q); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      this.add('ice', x + w / 2, (lo + hi) / 2, { width: w, height: Math.min(1200, Math.ceil((hi - lo + 90) / 20) * 20) });
    }
    return t;
  }
  /** Rock overhead along a finished track. clear: how much room there is. icicles: where they hang, from the start of the track. */
  roof(t, clear = 400, { icicles = [], x0 = t.x0 - 6, x1 = t.x + 6, props = {} } = {}) {
    const low = (x) => { let m = Infinity; for (let q = x - 130; q <= x + 130; q += 20) m = Math.min(m, t.surfaceY(Math.max(t.x0, Math.min(t.x, q)))); return m; }, pts = [], n = Math.max(2, Math.round((x1 - x0) / 170));
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; pts.push([x, low(x) - clear + (i % n ? this.rng.range(-34, 20) : 0)]); }
    const top = Math.min(...pts.map((p) => p[1])) - 760; this.piece({ id: this.id('t'), points: [[x0, top], [x1, top], ...pts.reverse()].map((p) => p.map(R)), ...(this.base.style ? { style: this.base.style } : {}) });
    const y = (x) => { for (let i = 1; i < pts.length; i++) { const a = pts[i], b = pts[i - 1]; if (x >= a[0] && x <= b[0]) return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]); } return pts[0][1]; };
    for (const d of icicles) this.add('icicle', t.x0 + d, y(t.x0 + d) - 6, props);
    return t;
  }
}
