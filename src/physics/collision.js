// Static segment store with a uniform grid, plus moving colliders.
// Everything is queried by raycast: the character controller is sensor based.

const CELL = 128;
const key = (cx, cy) => (cx + 4096) * 16384 + (cy + 4096);

export class CollisionWorld {
  constructor() {
    this.segments = [];
    this.grid = new Map();
    this.dynamic = new Set(); // colliders: { segments, x, y, dx, dy, enabled }
    this.stamp = 0;
  }

  add(segs) {
    for (const s of segs) {
      this.segments.push(s);
      const x0 = Math.floor((Math.min(s.x1, s.x2) - 1) / CELL), x1 = Math.floor((Math.max(s.x1, s.x2) + 1) / CELL);
      const y0 = Math.floor((Math.min(s.y1, s.y2) - 1) / CELL), y1 = Math.floor((Math.max(s.y1, s.y2) + 1) / CELL);
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
        if ((x1 - x0) * (y1 - y0) > 4 && !segTouchesCell(s, cx, cy)) continue;
        const k = key(cx, cy);
        let cell = this.grid.get(k);
        if (!cell) this.grid.set(k, (cell = []));
        cell.push(s);
      }
    }
  }

  /**
   * Nearest hit along a ray. `body` supplies the layer and loop-gate state.
   * Segments are one-sided: only faces that oppose the ray count, unless
   * opts.anySide is set. Returns { t, x, y, seg, u, angle } or null.
   */
  raycast(ox, oy, dx, dy, len, body, opts = NO_OPTS) {
    const stamp = ++this.stamp;
    const ex = ox + dx * len, ey = oy + dy * len;
    const x0 = Math.floor(Math.min(ox, ex) / CELL), x1 = Math.floor(Math.max(ox, ex) / CELL);
    const y0 = Math.floor(Math.min(oy, ey) / CELL), y1 = Math.floor(Math.max(oy, ey) / CELL);
    let best = len, seg = null, bestU = 0; const slack = opts.exact ? 1e-9 : 0.0005; // a little past the ends, so nothing slips through a joint

    const test = (s, offX, offY) => {
      const facing = dx * s.nx + dy * s.ny;
      if (facing >= -1e-6 && !(opts.anySide && facing > 1e-6)) return;
      if (s.oneway && opts.solidOnly) return;
      if (body) {
        if (!(s.layer & body.layer)) return;
        if (s.gate && body.loopSide(s.gate) !== s.gateSide) return;
      }
      if (opts.filter && !opts.filter(s)) return;
      // solve o + d*t = p1 + e*u
      const px = s.x1 + offX - ox, py = s.y1 + offY - oy;
      const sx = s.x2 - s.x1, sy = s.y2 - s.y1;
      const det = dx * sy - dy * sx;
      if (det > -1e-9 && det < 1e-9) return;
      const t = (px * sy - py * sx) / det;
      if (t < 0 || t > best) return;
      const u = (px * dy - py * dx) / det;
      if (u < -slack || u > 1 + slack) return;
      best = t; seg = s; bestU = u;
    };

    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const cell = this.grid.get(key(cx, cy));
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const s = cell[i];
        if (s.mark === stamp) continue;
        s.mark = stamp;
        test(s, 0, 0);
      }
    }
    for (const c of this.dynamic) {
      if (!c.enabled || Math.abs(c.x - ox) > c.reach + len || Math.abs(c.y - oy) > c.reach + len) continue;
      for (const s of c.segments) test(s, c.x, c.y);
    }
    if (!seg) return null;
    const u = bestU < 0 ? 0 : bestU > 1 ? 1 : bestU;
    return { t: best, x: ox + dx * best, y: oy + dy * best, seg, u, angle: seg.a1 + (seg.a2 - seg.a1) * u };
  }

  /** True if the point is inside solid ground: the first face above it is a back face. */
  isInside(x, y, body) {
    const roof = (at) => { const h = this.raycast(at, y, 0, -1, 6000, body, INSIDE_OPTS); return !!h && -h.seg.ny > 0; };
    return roof(x) && roof(x + 0.37); // a ray that passes a corner exactly can meet the wrong side of it, so ask twice
  }

  /** Straight-down probe used for spawning and by the editor and the bot. */
  groundBelow(x, y, len, body = null) {
    return this.raycast(x, y, 0, 1, len, body);
  }
}

/**
 * The same world seen upside down. A body that falls upward uses the ordinary code in here:
 * its y, vy and angle change sign, and every hit comes back mirrored to match.
 */
export class Mirrored {
  constructor(col) { this.col = col; }
  raycast(ox, oy, dx, dy, len, body, opts = NO_OPTS) {
    const f = opts.filter, h = this.col.raycast(ox, -oy, dx, -dy, len, body, f ? { ...opts, filter: (s) => f(mirrorSegment(s)) } : opts);
    return h && { t: h.t, x: h.x, y: -h.y, seg: mirrorSegment(h.seg), u: h.u, angle: Math.PI - h.angle };
  }
  isInside(x, y, body) { return this.col.isInside(x, -y, body); }
  groundBelow(x, y, len, body = null) { return this.raycast(x, y, 0, 1, len, body); }
}
/** Mirrored left and right as well, so the solid side stays on the right hand of the direction of travel. */
const mirrorSegment = (s) => (s.mirrored ??= { nx: s.nx, ny: -s.ny, tx: -s.tx, ty: s.ty, oneway: s.oneway, open: s.open, layer: s.layer, gate: s.gate, loop: s.loop, piece: s.piece, owner: s.owner });

const NO_OPTS = {};
const INSIDE_OPTS = { anySide: true, solidOnly: true, exact: true, filter: (s) => !s.open };

function segTouchesCell(s, cx, cy) {
  const x0 = cx * CELL - 1, y0 = cy * CELL - 1, x1 = x0 + CELL + 2, y1 = y0 + CELL + 2;
  let t0 = 0, t1 = 1;
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  for (const [p, q] of [[-dx, s.x1 - x0], [dx, x1 - s.x1], [-dy, s.y1 - y0], [dy, y1 - s.y1]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}

/** Collider that follows an entity. Segments are stored relative to x, y. */
export function makeCollider(segments, x, y) {
  let reach = 0;
  for (const s of segments) reach = Math.max(reach, Math.abs(s.x1), Math.abs(s.y1), Math.abs(s.x2), Math.abs(s.y2));
  const c = { segments, x, y, dx: 0, dy: 0, reach: reach + 4, enabled: true };
  for (const s of segments) s.owner = c;
  return c;
}
