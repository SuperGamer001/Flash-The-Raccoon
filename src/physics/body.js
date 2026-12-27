// Momentum character body.
//
// On the ground, speed is a single scalar (gsp) along the surface, and sensors
// rotate with the surface so floors, walls and ceilings are all just "ground".
// In the air, speed is (vx, vy) and sensors are axis aligned.
// All motion is sub-stepped, so nothing tunnels even at the speed cap.

import { wrapAngle, lerpAngle } from '../core/math.js';

const STEP = 6;             // longest move between sensor checks, px
const STEP_UP = 16;         // highest ledge the feet snap onto, px
const GROUND_COS = 0.62;    // surfaces within ~52 deg of the current one are walkable
const FLOOR_NY = -0.5;      // airborne: at least this upward-facing counts as a floor
const OVERHANG_NY = 0.88;   // airborne and not rising: a slanted underside up to here holds a body off like a wall does

export class Body {
  constructor(collision, P) {
    this.col = collision;
    this.P = P;
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.gsp = 0;
    this.mir = 1;             // -1 while the sums are done in the mirrored world, see Player.mirror
    this.angle = 0;           // surface angle, 0 = flat, positive = downhill to the right
    this.grounded = false;
    this.layer = 1;           // bit 1 = path A, bit 2 = path B
    this.wr = P.bodyWidth;
    this.hr = P.bodyHeight;
    this.loops = [];          // loop gates in this level
    this.loopState = new Map();
    this.ground = null;       // segment underfoot
    this.balance = 0;         // -1 / 1 when the centre hangs over a ledge
    this.pushing = 0;
    this.wall = 0;            // airborne wall contact this frame
    this.hitCeiling = false;
    this.landed = false;
    this.landSpeed = 0;
    this.lastSafe = { x: 0, y: 0 };
    this.unstuckCount = 0;
    this.scrapes = false;     // sinking slowly: slanted undersides are felt as well
  }

  // ---- loops -------------------------------------------------------------
  // A loop is a full ring whose two lower flanks are never solid together.
  // Which one is solid depends only on where the body is, so it cannot desync.

  loopSide(gate) { return this.loopState.get(gate) ?? (this.x < gate.x ? 'R' : 'L'); }

  updateLoops() {
    for (const g of this.loops) {
      const dx = this.x - g.x, dy = this.y * this.mir - g.y;
      const lim = g.r + 70;
      if (dx > lim || dx < -lim || dy > lim || dy < -lim) this.loopState.set(g, dx < 0 ? 'R' : 'L');
      else if (dx * dx + dy * dy < g.r * g.r && dy < -g.r * 0.25) this.loopState.set(g, dx > 0 ? 'R' : 'L');
    }
  }

  // ---- shape -------------------------------------------------------------

  /** Change height while keeping the feet planted. */
  setHeight(hr) {
    if (hr === this.hr) return;
    const d = this.hr - hr;
    if (this.grounded) { this.x -= Math.sin(this.angle) * d; this.y += Math.cos(this.angle) * d; }
    else if (hr > this.hr) this.liftForHeight(hr);
    this.hr = hr;
  }

  liftForHeight(hr) {
    const h = this.col.raycast(this.x, this.y, 0, 1, hr, this);
    if (h && h.seg.ny <= FLOOR_NY && !h.seg.oneway) this.y -= hr - h.t;
  }

  /** Is there headroom for a taller body here? */
  hasRoom(hr) {
    const up = this.grounded ? this.angle : 0;
    const ux = Math.sin(up), uy = -Math.cos(up);
    const need = this.grounded ? hr * 2 - this.hr : hr;
    for (const o of [0, this.wr - 4, 4 - this.wr]) {
      if (this.col.raycast(this.x - uy * o, this.y + ux * o, ux, uy, need, this, { solidOnly: true })) return false;
    }
    return true;
  }

  // ---- ground ------------------------------------------------------------

  moveGround() {
    this.pushing = 0;
    const total = this.gsp;
    const n = Math.max(1, Math.ceil(Math.abs(total) / STEP));
    const step = total / n;
    for (let i = 0; i < n; i++) {
      this.updateLoops();
      if (step !== 0 && this.wallAhead(step)) { this.stick(Math.abs(step)); return; }
      this.x += Math.cos(this.angle) * step;
      this.y += Math.sin(this.angle) * step;
      if (!this.stick(Math.abs(step))) {
        this.leaveGround();
        if (i < n - 1) this.moveAir((n - 1 - i) / n);
        return;
      }
    }
  }

  leaveGround() {
    this.vx = Math.cos(this.angle) * this.gsp;
    this.vy = Math.sin(this.angle) * this.gsp;
    this.grounded = false;
    this.ground = null;
    this.balance = 0;
    this.angle = 0;
  }

  wallAhead(step) {
    const dir = Math.sign(step), c = Math.cos(this.angle), s = Math.sin(this.angle);
    const len = this.wr + Math.abs(step);
    const tx = c * dir, ty = s * dir;   // travel direction
    const ux = s, uy = -c;              // local up
    const low = Math.max(0, this.hr - STEP_UP + 1);
    let best = null;
    for (const o of [0, -low, low]) {
      const h = this.col.raycast(this.x + ux * o, this.y + uy * o, tx, ty, len, this, { solidOnly: true });
      if (!h) continue;
      if (h.seg.nx * ux + h.seg.ny * uy > GROUND_COS) continue; // a ramp, not a wall
      if (!best || h.t < best.t) best = h;
    }
    if (!best) return false;
    const move = best.t - this.wr;
    this.x += tx * move; this.y += ty * move;
    this.impact = Math.abs(this.gsp);
    this.gsp = 0;
    this.pushing = dir;
    return true;
  }

  /** Keep the feet on the surface. Returns false when there is nothing to stand on. */
  stick(stepLen = 0) {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const dx = -s, dy = c; // local down
    const len = this.hr + 10 + Math.min(6, stepLen);
    const probe = (o) => {
      const h = this.col.raycast(this.x + c * o, this.y + s * o, dx, dy, len, this, {
        filter: (g) => g.nx * -dx + g.ny * -dy > GROUND_COS,
      });
      if (!h) return null;
      if (h.t < this.hr - (h.seg.oneway ? 9 : STEP_UP)) return null;
      return h;
    };
    let hit = probe(0);
    this.balance = 0;
    if (!hit) {
      const a = probe(this.wr - 2), b = probe(2 - this.wr);
      hit = a && b ? (a.t < b.t ? a : b) : a || b;
      if (!hit) return false;
      if (!(a && b)) this.balance = a ? -1 : 1;
    }
    const nx = Math.sin(hit.angle), ny = -Math.cos(hit.angle);
    // distance to the surface plane; using the true face keeps ledges exact
    const dist = (this.x - hit.x) * hit.seg.nx + (this.y - hit.y) * hit.seg.ny;
    const fix = this.hr - dist;
    this.x += nx * fix; this.y += ny * fix;
    this.angle = wrapAngle(hit.angle);
    this.ground = hit.seg;
    return true;
  }

  // ---- air ---------------------------------------------------------------

  moveAir(frac = 1) {
    this.wall = 0;
    this.hitCeiling = false;
    const mx = this.vx * frac, my = this.vy * frac;
    const n = Math.max(1, Math.ceil(Math.hypot(mx, my) / STEP));
    for (let i = 0; i < n; i++) {
      this.updateLoops();
      const sx = (this.vx * frac) / n, sy = (this.vy * frac) / n;
      this.x += sx; this.y += sy;
      this.airWalls();
      // floors are tested even while rising: a fast flat jump can meet an uphill slope
      if (this.airFloor(sy)) return;
      if (this.vy < 0) { if (this.airCeiling()) return; } else if (this.scrapes && this.vx) this.airUnderside();
    }
  }

  airWalls() {
    const low = Math.max(0, this.hr - STEP_UP + 1), most = this.vy < 0 ? 0.5 : OVERHANG_NY;
    for (const dir of this.vx >= 0 ? [1, -1] : [-1, 1]) {
      let best = null;
      for (const o of [0, low, -low]) {
        const h = this.col.raycast(this.x, this.y + o, dir, 0, this.wr, this, {
          solidOnly: true, filter: (g) => g.ny > FLOOR_NY && (g.ny < 0.5 || (g.ny < most && !g.loop && !g.owner)),
        });
        if (h && (!best || h.t < best.t)) best = h;
      }
      if (!best) continue;
      this.x -= dir * (this.wr - best.t);
      if (this.vx * dir > 0) { this.impact = Math.abs(this.vx); this.vx = 0; }
      this.wall = dir;
    }
  }

  airFloor(stepY) {
    let best = null, centre = null;
    for (const o of [0, this.wr - 3, 3 - this.wr]) {
      const h = this.col.raycast(this.x + o, this.y, 0, 1, this.hr + 0.5, this, { filter: (g) => g.ny <= FLOOR_NY });
      if (!h) continue;
      if (this.vx * h.seg.nx + this.vy * h.seg.ny > 0.01) continue;        // moving away
      if (h.seg.oneway && this.vy < 0) continue;
      if (h.seg.oneway && h.t < this.hr - Math.max(8, stepY + 5)) continue; // still rising through it
      if (o !== 0 && h.t < this.hr - STEP_UP - 1) continue;                // that is a wall, not a step
      if (o === 0) centre = h;
      if (!best || h.t < best.t) best = h;
    }
    if (!best) return false;
    if (centre && centre.t <= best.t + 6) best = centre;
    this.y += best.t - this.hr;
    this.land(best);
    return true;
  }

  land(hit) {
    const a = wrapAngle(hit.angle), s = Math.sign(Math.sin(a)), deg = Math.abs(a) * 57.29578;
    this.landSpeed = this.vy;
    if (deg <= 23 || Math.abs(this.vx) > Math.abs(this.vy)) this.gsp = this.vx;
    else if (deg <= 45) this.gsp = this.vy * 0.5 * s;
    else this.gsp = this.vy * s;
    this.angle = a;
    this.ground = hit.seg;
    this.grounded = true;
    this.landed = true;
    this.vx = Math.cos(a) * this.gsp; this.vy = Math.sin(a) * this.gsp;
  }

  airCeiling() {
    let best = null;
    for (const o of [0, this.wr - 3, 3 - this.wr]) {
      const h = this.col.raycast(this.x + o, this.y, 0, -1, this.hr, this, { solidOnly: true, filter: (g) => g.ny >= 0.5 });
      if (!h || this.vx * h.seg.nx + this.vy * h.seg.ny >= 0) continue;
      if (!best || h.t < best.t) best = h;
    }
    if (!best) return false;
    const s = best.seg, deep = this.hr - best.t, caught = s.ny < 0.8 && Math.abs(this.vx * s.tx + this.vy * s.ty) > this.P.slipSpeed * 1.6;
    // the steep underside of a ledge: slide up along it instead of losing the jump
    if (!caught && s.ny < 0.76 && !s.loop && !s.owner) {
      this.x += (Math.sign(s.nx) * deep * s.ny) / Math.abs(s.nx);
      if (this.vx * s.nx < 0) { this.impact = Math.abs(this.vx); this.vx = 0; this.wall = -Math.sign(s.nx); }
      return false;
    }
    this.y += deep;
    this.hitCeiling = true;
    // curved ceilings (loops, half-pipes) can be caught and run along
    const along = this.vx * best.seg.tx + this.vy * best.seg.ty;
    if (best.seg.ny < 0.8 && Math.abs(along) > this.P.slipSpeed * 1.6 && !best.seg.owner) {
      this.gsp = along;
      this.angle = wrapAngle(best.angle);
      this.ground = best.seg;
      this.grounded = true;
      this.landed = true;
      this.landSpeed = 0;
      return true;
    }
    this.vy = 0;
    return false;
  }

  /** Sinking slowly against the slanted underside of a floating rock: slide down along it instead of into it. */
  airUnderside() {
    for (const o of [0, this.wr - 3, 3 - this.wr]) {
      const h = this.col.raycast(this.x + o, this.y, 0, -1, this.hr, this, { solidOnly: true, filter: (g) => g.ny >= 0.5 });
      if (h && this.vx * h.seg.nx + this.vy * h.seg.ny < 0) { this.y += this.hr - h.t; this.vx *= 0.9; }
    }
  }

  // ---- safety net ----------------------------------------------------------

  /** If geometry ever swallows the body, put it back where it last was valid. */
  ensureFree() {
    if (!this.col.isInside(this.x, this.y, this)) {
      this.lastSafe.x = this.x; this.lastSafe.y = this.y;
      return false;
    }
    this.unstuckCount++;
    for (let r = 4; r <= 64; r += 6) for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
      const x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r;
      if (!this.col.isInside(x, y, this)) { this.x = x; this.y = y; this.detach(); return true; }
    }
    this.x = this.lastSafe.x; this.y = this.lastSafe.y;
    this.detach();
    return true;
  }

  detach() {
    if (!this.grounded) return;
    this.leaveGround();
  }

  get speed() { return this.grounded ? Math.abs(this.gsp) : Math.hypot(this.vx, this.vy); }
}

export { lerpAngle };
