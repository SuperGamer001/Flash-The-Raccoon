// Turns authored control points into collision segments.
//
// A point is [x, y] (corner) or [x, y, 1] (smooth). The rule is deliberately
// simple so curves are predictable in the editor:
//   * a span between two SMOOTH points is a curve
//   * every other span is a straight line
//   * a smooth point next to a straight span is tangent to it
// So corner -> smooth -> smooth -> corner is a perfectly rounded bend.

const EPS = 1e-6;

function unit(dx, dy) {
  const l = Math.hypot(dx, dy);
  return l < EPS ? [0, 0] : [dx / l, dy / l];
}

function tangentAt(pts, i, closed) {
  const n = pts.length;
  const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
  const next = closed ? pts[(i + 1) % n] : pts[i + 1];
  const p = pts[i];
  const curvedIn = prev && prev[2] && p[2];
  const curvedOut = next && next[2] && p[2];
  if (prev && !curvedIn) return unit(p[0] - prev[0], p[1] - prev[1]);
  if (next && !curvedOut) return unit(next[0] - p[0], next[1] - p[1]);
  if (!prev && next) return unit(next[0] - p[0], next[1] - p[1]);
  if (!next && prev) return unit(p[0] - prev[0], p[1] - prev[1]);
  // both neighbours are curves: weight by proximity, so unevenly spaced points stay round
  const d0 = Math.hypot(p[0] - prev[0], p[1] - prev[1]) || EPS;
  const d1 = Math.hypot(next[0] - p[0], next[1] - p[1]) || EPS;
  return unit(
    ((p[0] - prev[0]) / d0) * d1 + ((next[0] - p[0]) / d1) * d0,
    ((p[1] - prev[1]) / d0) * d1 + ((next[1] - p[1]) / d1) * d0);
}

/** Flatten control points to a dense polyline of {x, y}. */
export function flatten(points, closed = false, step = 14) {
  const out = [];
  const n = points.length;
  if (!n) return out;
  const push = (x, y) => {
    const l = out[out.length - 1];
    if (!l || Math.abs(l.x - x) > 0.01 || Math.abs(l.y - y) > 0.01) out.push({ x, y });
  };
  push(points[0][0], points[0][1]);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const a = points[i], b = points[(i + 1) % n];
    if (a[2] && b[2]) {
      const ta = tangentAt(points, i, closed);
      const tb = tangentAt(points, (i + 1) % n, closed);
      const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const theta = Math.acos(Math.max(-1, Math.min(1, ta[0] * tb[0] + ta[1] * tb[1])));
      // this handle length reproduces a circular arc exactly when the tangents allow one
      const m = chord / Math.max(0.35, Math.cos(theta / 4) ** 2);
      const steps = Math.max(2, Math.ceil(chord / step), Math.ceil(theta / 0.1));
      for (let k = 1; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        push(h00 * a[0] + h10 * m * ta[0] + h01 * b[0] + h11 * m * tb[0],
             h00 * a[1] + h10 * m * ta[1] + h01 * b[1] + h11 * m * tb[1]);
      }
    }
    push(b[0], b[1]);
  }
  if (closed && out.length > 1) {
    const f = out[0], l = out[out.length - 1];
    if (Math.abs(f.x - l.x) < 0.02 && Math.abs(f.y - l.y) < 0.02) out.pop();
  }
  return out;
}

export function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/**
 * Build one-sided segments from a polyline. Walking along the points, the solid
 * is on the right-hand side (screen space, y down), so a floor runs left -> right.
 */
export function buildSegments(pts, closed, props = {}) {
  const segs = [];
  const n = pts.length;
  const count = closed ? n : n - 1;
  let along = 0;
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    segs.push({
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      tx: dx / len, ty: dy / len, nx: dy / len, ny: -dx / len,
      len, along, angle: Math.atan2(dy, dx), a1: 0, a2: 0, mark: 0,
      oneway: false, layer: 3, gate: null, piece: null, owner: null, ...props,
    });
    along += len;
  }
  // Blend angles across gentle joints so the character rotates continuously.
  const m = segs.length;
  for (let i = 0; i < m; i++) {
    const s = segs[i];
    const p = closed ? segs[(i - 1 + m) % m] : segs[i - 1];
    const q = closed ? segs[(i + 1) % m] : segs[i + 1];
    s.a1 = p ? blend(p.angle, s.angle, s.angle) : s.angle;
    s.a2 = q ? blend(s.angle, q.angle, s.angle) : s.angle;
  }
  return segs;
}

function blend(a, b, self) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) > 0.45) return self; // a real corner, keep it sharp
  let r = a + d / 2;
  while (r - self > Math.PI) r -= Math.PI * 2;
  while (r - self < -Math.PI) r += Math.PI * 2;
  return r;
}

export function pointInPolygon(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function polylineLength(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}
