// What level 3 adds: gravity gates, dash rings, warp gates, colour switches, maces, magnet drones and the Lodestar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { normalizeLevel, emptyLevel } from '../src/game/level.js';
import { validateLevel } from '../src/game/validate.js';
import { REGISTRY } from '../src/game/entities.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json');
/** A floor at y = 1000 and, if asked for, a ceiling with its underside at y = 700. */
function hall(entities, { roof = true, x = 300, more = [] } = {}) {
  const l = emptyLevel('t'); l.start = { x, y: 960 }; l.entities = entities; l.killY = 3000;
  l.terrain = [{ id: 't1', points: [[0, 1000], [6000, 1000], [6000, 1200], [0, 1200]] }, ...(roof ? [{ id: 't2', points: [[0, 500], [6000, 500], [6000, 700], [0, 700]], under: true }] : []), ...more];
  return new World(normalizeLevel(l), { physics, animations, seed: 3 });
}
const until = (w, mask, done, max = 600) => { for (let i = 0; i < max; i++) { w.step(typeof mask === 'function' ? mask(w, i) : mask); if (done(w)) return i; } return -1; };

test('nothing that stands still is drawn between two places', () => {
  const types = Object.keys(REGISTRY).filter((t) => t !== 'volts'); // every kind of object, also the ones that shift themselves when they are made
  for (const type of types) {
    const w = hall([{ type, x: 900, y: 1000 }], { roof: false, x: 700 }), e = w.entities[0]; if (!e) continue; w.god = true;
    assert.equal(e.px, e.x, type + ' when it is made'); assert.equal(e.py, e.y, type + ' when it is made');
    for (let i = 0; i < 40; i++) { const x = e.x, y = e.y; w.step(0); if (e.dead) break; if (e.x === x && e.y === y) assert.ok(e.px === e.x && e.py === e.y, `${type} stands still but is drawn from ${e.px},${e.py} to ${e.x},${e.y}`); }
  }
  const w = hall([{ type: 'checkpoint', x: 500, y: 1000 }]); until(w, BTN.RIGHT, () => w.checkpoint); w.respawn(); const c = w.entities[0]; assert.equal(c.py, c.y, 'after a respawn too');
});

test('behind a gravity gate Flash falls up, runs along the ceiling and comes back down', () => {
  const w = hall([{ type: 'flip', x: 900, y: 850, height: 300 }, { type: 'flip', x: 3200, y: 850, height: 300, right: 'down', left: 'up' }]), p = w.player;
  until(w, BTN.RIGHT, () => p.x > 850); assert.equal(p.grav, 1); const v = p.gsp;
  assert.ok(until(w, BTN.RIGHT, () => p.grav < 0 && p.grounded) > 0); assert.ok(Math.abs(p.y - 700 - p.hr) < 0.5, `feet on the ceiling, y ${p.y}`); assert.ok(p.gsp >= v - 0.5, 'and as fast as before');
  let low = Infinity, high = 0; until(w, (q, i) => BTN.RIGHT | (i < 20 ? BTN.JUMP : 0), () => { low = Math.min(low, p.y); high = Math.max(high, p.y); return p.grounded && p.y > 700 && high > 800; }); assert.ok(high > 820 && high < 940, `a jump goes down from there, to ${high}`); assert.ok(low >= 716, 'and never into the ceiling');
  until(w, BTN.RIGHT, () => p.x > 3250); assert.equal(p.grav, 1); until(w, 0, () => p.grounded); assert.ok(Math.abs(p.y + p.hr - 1000) < 0.5);
  // walking back through the first gate from behind does nothing, because it wants him down on that side
  until(w, BTN.LEFT, () => p.x < 3150, 900); assert.equal(p.grav, -1); assert.equal(w.events.filter((e) => e.type === 'unstuck').length, 0);
});

test('upside down is the same game: same speed, same jump, same moves', () => {
  const run = (over) => {
    const w = hall([], { x: 400 }), p = w.player; if (over) { w.dev({ type: 'gravity' }); p.y = 732; } until(w, 0, () => p.grounded); until(w, 0, () => Math.abs(p.gsp) < 0.01 && w.frame > 80);
    const out = [], base = p.y; for (let i = 0; i < 420; i++) { w.step(BTN.RIGHT | (i % 100 < 14 ? BTN.JUMP : 0) | (i % 140 === 60 ? BTN.ACTION : 0) | (i % 210 > 190 ? BTN.DOWN : 0)); out.push([p.x, (p.y - base) * p.grav, p.anim.state].join()); } return out.map((s) => s.split(',').map((v) => (Number.isFinite(+v) ? (+v).toFixed(6).replace('-0.000000', '0.000000') : v)).join());
  };
  assert.deepEqual(run(true), run(false));
});

test('falling up past the last ceiling costs a life, and brings Flash back the right way up', () => {
  const w = hall([{ type: 'checkpoint', x: 500, y: 1000 }, { type: 'flip', x: 900, y: 850, height: 300 }], { roof: false }), p = w.player;
  until(w, BTN.RIGHT, () => p.grav < 0); assert.ok(until(w, 0, () => w.stats.deaths) >= 0); assert.ok(until(w, 0, () => p.mode === 'free' && p.grounded) > 0); assert.equal(p.grav, 1); assert.ok(Math.abs(p.x - 500) < 5);
});

test('getting hurt, springs and boost pads work on the ceiling', () => {
  const w = hall([{ type: 'spikes', x: 700, y: 700, side: 'down' }, { type: 'booster', x: 1600, y: 700, mount: 'ceiling', power: 20 }, { type: 'spring', x: 3300, y: 700, angle: 180, power: 12 }, { type: 'skitter', x: 2600, y: 720, mount: 'ceiling' }], { x: 400 }), p = w.player; w.dev({ type: 'gravity' }); p.volts = 9;
  assert.ok(until(w, BTN.RIGHT, () => p.mode === 'hurt') > 0); assert.ok(p.vy > 0, 'knocked away from the ceiling'); until(w, 0, () => p.grounded); assert.ok(p.y < 740);
  p.x = 1300; until(w, BTN.RIGHT, () => p.gsp > 19, 200); assert.ok(p.gsp > 19); const s = w.entities.find((e) => e.type === 'skitter'); assert.ok(Math.abs(s.y - 713) < 3, `the skitter hangs at ${s.y}`);
  s.dead = true; p.invuln = 0; until(w, BTN.RIGHT, () => p.x > 3200); until(w, BTN.RIGHT, () => !p.grounded, 60); assert.ok(p.vy > 9, `thrown down at ${p.vy}`);
});

test('a dash ring always throws the same way, however fast Flash arrives', () => {
  for (const v of [3, 12, 26]) { const w = hall([{ type: 'hoop', x: 900, y: 800, angle: 45, power: 15 }], { roof: false }), p = w.player; w.dev({ type: 'teleport', x: 850, y: 800 }); p.vx = v; p.vy = -1; p.doubleUsed = p.dashUsed = true; assert.ok(until(w, 0, () => w.entities[0].cool > 0, 60) >= 0, `flew past at ${v}`); assert.ok(Math.abs(p.vx - 15 * Math.SQRT1_2) < 0.01 && Math.abs(p.vy + 15 * Math.SQRT1_2) < 0.01); assert.ok(!p.doubleUsed && !p.dashUsed); }
});

test('a warp gate keeps the speed, turns it, and does not send Flash back at once', () => {
  const w = hall([{ type: 'portal', x: 900, y: 955, link: 4, angle: -90 }, { type: 'portal', x: 4000, y: 300, link: 4, angle: 0 }]), p = w.player; until(w, 0, () => p.grounded); p.gsp = 14; const cam = w.camera.x - p.x;
  assert.ok(until(w, BTN.RIGHT, () => p.x > 3000) > 0); const v = -p.vy; assert.ok(v > 12 && v < 16, `leaves upward at ${v}`); assert.ok(Math.abs(p.x - 4000) < 12); assert.ok(Math.abs(w.camera.x - p.x - cam) < 220, 'the camera comes along'); assert.equal(p.px, p.x);
  until(w, 0, () => false, 30); assert.ok(p.x > 3000); assert.ok(p.y < 300);
  const bad = normalizeLevel(emptyLevel('t')); bad.entities = [{ type: 'goal', x: 1000, y: 1000 }, { type: 'portal', x: 500, y: 950, link: 2 }]; assert.match(validateLevel(bad).map((q) => q.text).join(), /pair number 2/);
});

test('colour switches swap which blocks are solid, and never close one around Flash', () => {
  const w = hall([{ type: 'toggle', x: 700, y: 965 }, { type: 'colorblock', x: 1500, y: 900, color: 'cyan', width: 200 }, { type: 'colorblock', x: 2500, y: 940, color: 'amber', width: 100, height: 60 }], { roof: false }), p = w.player, [t, a, b] = w.entities;
  assert.ok(a.solid && !b.solid); w.dev({ type: 'teleport', x: 1500, y: 860 }); until(w, 0, () => p.grounded); assert.ok(p.y < 880, 'stands on the solid one');
  w.dev({ type: 'teleport', x: 640, y: 960 }); until(w, 0, () => p.grounded); until(w, (q, i) => (i === 0 ? BTN.ACTION : 0), () => t.hit > 0, 40); w.step(0); assert.equal(w.color, 'amber'); assert.ok(!a.solid && b.solid);
  t.hit = 0; w.color = 'cyan'; w.step(0); w.dev({ type: 'teleport', x: 2500, y: 965 }); w.color = 'amber'; for (let i = 0; i < 30; i++) w.step(0); assert.ok(!b.solid, 'waits while Flash is inside'); until(w, BTN.RIGHT, () => b.solid, 200); assert.ok(b.solid && p.x > 2550); assert.equal(w.events.filter((e) => e.type === 'unstuck').length, 0);
});

test('a mace hits only where its ball is', () => {
  const w = hall([{ type: 'mace', x: 600, y: 860, length: 110, period: 120 }], { roof: false }), p = w.player, m = w.entities[0]; w.dev({ type: 'teleport', x: 600, y: 970 }); p.volts = 3;
  assert.ok(until(w, 0, () => p.mode === 'hurt', 140) >= 0); const near = Math.min(...[0].map((i) => { const [x, y] = m.ball(i); return Math.hypot(x - p.x, y - p.y); })); assert.ok(near < 60);
});

test('a magnet drone pulls while it is on, and one hit finishes it', () => {
  const w = hall([{ type: 'magnet', x: 700, y: 860, range: 0 }], { roof: false, x: 560 }), p = w.player, m = w.entities[0]; w.god = true;
  until(w, 0, () => m.on); const x = p.x; until(w, 0, () => !m.on); assert.ok(p.x > x + 15, `pulled ${p.x - x}`); m.damage(p, 'slash'); assert.ok(m.dead);
});

test('the Lodestar turns the arena over, and lets go of gravity when it is beaten', () => {
  const w = hall([{ type: 'lodestar', x: 1400, y: 1000, width: 860, ceiling: 300 }], { x: 900 }), p = w.player; w.god = true; until(w, BTN.RIGHT, () => w.boss, 400); const b = w.boss; assert.ok(b);
  assert.ok(until(w, 0, () => p.grav < 0, 500) > 0, 'flips first'); until(w, 0, () => p.grounded); assert.ok(p.y < 740); for (let i = 0; i < b.maxHp; i++) { b.flash = 0; b.damage(p, 'slash'); }
  w.step(0); assert.equal(p.grav, 1); until(w, 0, () => !w.boss); assert.equal(w.boss, null); until(w, 0, () => p.grounded); assert.ok(p.y > 950);
});
