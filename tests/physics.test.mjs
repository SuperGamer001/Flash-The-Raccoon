import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { flatten, buildSegments, signedArea } from '../src/physics/geometry.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Body } from '../src/physics/body.js';
import { loopSegments } from '../src/game/level.js';

const P = JSON.parse(fs.readFileSync(new URL('../data/physics.json', import.meta.url)));
const poly = (points) => {
  let pts = flatten(points, true);
  if (signedArea(pts) < 0) pts = pts.reverse();
  return buildSegments(pts, true);
};
function world(...polys) { const c = new CollisionWorld(); polys.forEach((p) => c.add(poly(p))); return c; }
function drop(col, x, y) {
  const b = new Body(col, P); b.x = x; b.y = y; b.lastSafe = { x, y };
  for (let i = 0; i < 400 && !b.grounded; i++) { b.vy = Math.min(b.vy + P.gravity, P.maxFall); b.moveAir(); }
  return b;
}

test('smooth points reproduce a circular arc', () => {
  const pts = flatten([[0, 0], [100, 0, 1], [300, -200, 1], [300, -400]]);
  for (const p of pts) if (p.x > 101 && p.y < -1 && p.y > -199) {
    assert.ok(Math.abs(Math.hypot(p.x - 100, p.y + 200) - 200) < 2.5, `off arc at ${p.x},${p.y}`);
  }
});

test('lands on a flat floor with the feet exactly on it', () => {
  const b = drop(world([[0, 100], [1000, 100], [1000, 200], [0, 200]]), 300, 0);
  assert.ok(b.grounded); assert.ok(Math.abs(b.y + b.hr - 100) < 0.01);
});

test('never tunnels, at any speed or direction', () => {
  // thin 12px box room
  const col = world([[0, 0], [2000, 0], [2000, 12], [0, 12]], [[0, 800], [2000, 800], [2000, 812], [0, 812]],
    [[-12, 0], [0, 0], [0, 812], [-12, 812]], [[2000, 0], [2012, 0], [2012, 812], [2000, 812]]);
  for (let k = 0; k < 300; k++) {
    const b = new Body(col, P); b.x = 1000; b.y = 400;
    const a = (k / 300) * Math.PI * 2, v = 10 + (k % 7) * 12;
    b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
    for (let i = 0; i < 200; i++) { if (b.grounded) { b.moveGround(); } else { b.vy += P.gravity; b.moveAir(); } }
    assert.ok(b.x > 0 && b.x < 2000 && b.y > 0 && b.y < 800, `escaped at angle ${a} speed ${v}: ${b.x},${b.y}`);
  }
});

test('a wall stops the body at its width', () => {
  const col = world([[0, 100], [1000, 100], [1000, 200], [0, 200]], [[500, -100], [600, -100], [600, 150], [500, 150]]);
  const b = drop(col, 300, 0); b.gsp = 24;
  for (let i = 0; i < 30; i++) b.moveGround();
  assert.equal(b.pushing === 1 || b.gsp === 0, true);
  assert.ok(Math.abs(b.x - (500 - b.wr)) < 0.1, `x=${b.x}`);
});

test('low steps are climbed, tall ones are walls', () => {
  const mk = (h) => world([[0, 100], [500, 100], [500, 100 - h], [1000, 100 - h], [1000, 200], [0, 200]]);
  const low = drop(mk(10), 300, 0); low.gsp = 5; for (let i = 0; i < 60; i++) low.moveGround();
  assert.ok(low.x > 520 && Math.abs(low.y + low.hr - 90) < 0.01);
  const tall = drop(mk(24), 300, 0); tall.gsp = 5; for (let i = 0; i < 60; i++) tall.moveGround();
  assert.ok(tall.x < 500);
});

for (const [name, dir, r, v] of [['right', 1, 170, 14], ['left', -1, 170, 14], ['right, tight and fast', 1, 110, 27], ['left, huge', -1, 320, 22]]) {
  test(`runs a full loop: ${name}`, () => {
    const col = world([[0, 1000], [4000, 1000], [4000, 1100], [0, 1100]]);
    const { segments, gate } = loopSegments({ x: 2000, y: 1000, r });
    col.add(segments);
    const b = drop(col, 2000 - dir * 900, 900); b.loops = [gate]; b.gsp = v * dir;
    let top = 1e9, turned = 0, prev = b.angle;
    for (let i = 0; i < 400 && (b.x - 2000) * dir < 600; i++) {
      b.moveGround();
      assert.ok(b.grounded, `fell off at frame ${i} x=${b.x} y=${b.y}`);
      let d = b.angle - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      turned += d; prev = b.angle; top = Math.min(top, b.y);
    }
    assert.ok((b.x - 2000) * dir >= 600, 'never exited');
    assert.ok(Math.abs(Math.abs(turned) - Math.PI * 2) < 0.05, `turned ${turned}`);
    assert.ok(Math.abs(top - (1000 - 2 * r + b.hr)) < 3, `top ${top}`);
  });
}

test('runs off a ramp and keeps its momentum', () => {
  const col = world([[0, 500], [400, 500, 1], [700, 400, 1], [760, 370], [760, 700], [0, 700]]);
  const b = drop(col, 200, 400); b.gsp = 15;
  for (let i = 0; i < 200 && b.grounded; i++) b.moveGround();
  assert.ok(!b.grounded && b.x > 740); assert.ok(b.vy < -5 && b.vx > 11, `v=${b.vx},${b.vy}`);
});

test('one-way platforms: pass up, land down', () => {
  const col = new CollisionWorld();
  col.add(buildSegments([{ x: 0, y: 300 }, { x: 600, y: 300 }], false, { oneway: true, open: true }));
  const b = new Body(col, P); b.x = 300; b.y = 450; b.vy = -14;
  let above = false;
  for (let i = 0; i < 200 && !b.grounded; i++) { b.vy += P.gravity; b.moveAir(); if (b.y + b.hr < 300) above = true; }
  assert.ok(above && b.grounded && Math.abs(b.y + b.hr - 300) < 0.01);
});

test('fuzz: random terrain never swallows the body', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let stuck = 0;
  for (let run = 0; run < 40; run++) {
    const pts = [[0, 900]]; let x = 0, y = 900;
    while (x < 5000) { x += 60 + rnd() * 260; y = Math.max(300, Math.min(1200, y + (rnd() - 0.5) * 260)); pts.push(rnd() < 0.6 ? [x, y, 1] : [x, y]); }
    pts.push([x, 1600], [0, 1600]);
    const col = world(pts); const b = drop(col, 200, 100);
    for (let i = 0; i < 700; i++) {
      if (b.grounded) {
        b.gsp = Math.max(-26, Math.min(26, b.gsp + (rnd() < 0.8 ? 0.4 : -0.6) + P.slope * Math.sin(b.angle)));
        if (rnd() < 0.02) { b.leaveGround(); b.vy -= 9; } else b.moveGround();
      } else { b.vy = Math.min(b.vy + P.gravity, 24); b.moveAir(); }
      if (b.x < 60 || b.x > x - 60) break;
      if (b.ensureFree()) stuck++;
      assert.ok(Number.isFinite(b.x + b.y + b.gsp));
    }
  }
  assert.equal(stuck, 0);
});

test('the steep underside of a floating rock pushes the body aside: it never ends up inside', () => {
  for (const vx of [4, 9, 14, 20]) for (const vy of [-9, -2, 5]) for (let y = 330; y < 640; y += 30) {
    const col = new CollisionWorld(); col.add(buildSegments([[600, 300], [1200, 300], [900, 700]].map(([a, b]) => ({ x: a, y: b })), true)); // a wedge with its point down
    const b = new Body(col, P); b.x = 200; b.y = y; b.vx = vx; b.vy = vy;
    for (let i = 0; i < 160; i++) { b.vy = Math.min(b.vy + P.gravity, 24); b.moveAir(); assert.ok(!col.isInside(b.x, b.y, null), `inside at ${b.x}, ${b.y} from ${vx}, ${vy}, ${y}`); if (b.y > 1500 || b.grounded) break; }
  }
});
