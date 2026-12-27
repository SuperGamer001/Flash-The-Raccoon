// Rules that make a run feel fair: rides that are easy to catch and hard to stop, shields that forgive, items that open on touch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { normalizeLevel, emptyLevel, withoutCorruption, corruptionAt } from '../src/game/level.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json'), { RIGHT, JUMP, DOWN } = BTN;
/** Flat ground at y = 1000, or the terrain that is asked for. */
function field(entities, terrain) {
  const l = emptyLevel('t'); l.start = { x: 200, y: 960 }; l.entities = entities; l.killY = 3000; l.terrain = terrain ?? [{ id: 't1', points: [[0, 1000], [9000, 1000], [9000, 1300], [0, 1300]] }];
  return new World(normalizeLevel(l), { physics, animations, seed: 3 });
}
const run = (w, n, m = 0, done = null) => { for (let i = 0; i < n; i++) { w.step(typeof m === 'function' ? m(i) : m); if (done?.(w)) return i; } return -1; };

test('whoever jumps over a strider still lands on its back, also from a double jump', () => {
  for (const twice of [false, true]) {
    const w = field([{ type: 'strider', x: 700, y: 1000 }]), p = w.player; run(w, 5); p.x = 440; p.gsp = 9;
    run(w, 60, (i) => (i < 20 || (twice && i > 22) ? RIGHT | JUMP : RIGHT), () => p.steed); assert.ok(p.steed, twice ? 'double jump' : 'jump');
  }
});

test('a ride goes through everything smaller than a boss and keeps its speed', () => {
  for (const type of ['strider', 'board']) {
    const foes = type === 'board' ? ['skitter', 'lancer', 'urchin', 'turret', 'lancer'] : ['boar', 'ram', 'shellback', 'quillback', 'toad'];
    const w = field([{ type, x: 260, y: 1000 }, ...foes.map((t, i) => ({ type: t, x: 1800 + i * 160, y: 980 })), { type: 'boulder', x: 3400, y: 960, dir: -1, speed: 5, period: 60, range: 1500 }]), p = w.player; p.volts = 9;
    let least = 99; run(w, 400, RIGHT, () => { if (p.x > 1500) least = Math.min(least, p.gsp); return p.x > 3300; });
    assert.ok(p.board && p.x > 3300, `${type}: still riding at ${Math.round(p.x)}`); assert.ok(least > 12, `${type}: slowed down to ${least}`); assert.equal(w.stats.hits, 0); assert.ok(w.stats.kills >= foes.length, `${type}: ${w.stats.kills} knocked over`);
  }
});

test('a wall stops a hoverboard, but Flash stays on it and hops over', () => {
  const w = field([{ type: 'board', x: 260, y: 1000 }], [{ id: 'a', points: [[0, 1000], [1500, 1000], [1500, 910], [6000, 910], [6000, 1300], [0, 1300]] }]), p = w.player;
  run(w, 300, RIGHT, () => p.board && p.gsp < 1 && p.x > 1400); assert.ok(p.board); run(w, 120, (i) => (i < 24 ? RIGHT | JUMP : RIGHT)); assert.ok(p.board && p.x > 1600, `${p.x}`);
});

test('hitting a shield or raised quills costs nothing: Flash is thrown well back, dizzy for a moment', () => {
  for (const [d, x] of [[{ type: 'lancer', x: 700, y: 980, dir: -1 }, 560], [{ type: 'ram', x: 700, y: 980, dir: -1 }, 560], [{ type: 'quillback', x: 700, y: 980, calm: 20, up: 600, offset: 40 }, 560]]) {
    const w = field([d]), p = w.player; run(w, 3); p.reset(x, 970); p.volts = 7; run(w, 2); p.gsp = 9; let far = 0, dizzy = 0; const from = run(w, 60, DOWN, () => p.stun > 0), at = p.x; assert.ok(from >= 0, `${d.type}: no bounce`);
    run(w, 70, 0, () => { dizzy += p.stun > 0; far = Math.max(far, at - p.x); }); assert.ok(far > 170, `${d.type}: thrown ${Math.round(far)}`); assert.ok(dizzy > 12 && dizzy < 40, `${dizzy}`); assert.equal(p.volts, 7); assert.equal(w.stats.hits, 0); assert.equal(p.mode, 'free');
  }
});

test('walking into a shield is as harmless as hitting it, the thrust of the lance is not', () => {
  const w = field([{ type: 'lancer', x: 700, y: 980, dir: -1 }]), e = w.entities[0], p = w.player; run(w, 3); p.reset(640, 970); p.volts = 7; run(w, 4, RIGHT); run(w, 40, RIGHT, () => p.stun > 0); assert.ok(p.stun > 0); assert.equal(p.volts, 7);
  const v = field([{ type: 'lancer', x: 700, y: 980, dir: -1 }]), l = v.entities[0], q = v.player; run(v, 3); q.reset(600, 970); q.volts = 7; run(v, 2); l.go('thrust'); run(v, 30, 0, () => q.mode === 'hurt'); assert.equal(q.mode, 'hurt'); assert.ok(e);
});

test('capsules open on touch, standing still or at top speed, and one in the air has to be jumped for', () => {
  for (const v of [2, 26]) { const w = field([{ type: 'capsule', x: 600, y: 1000, item: 'shield' }]), p = w.player; run(w, 3); p.gsp = v; run(w, 260, RIGHT, () => p.x > 640); assert.ok(p.shield, `at speed ${v}`); assert.ok(p.grounded, 'no hop'); }
  const w = field([{ type: 'pod', x: 600, y: 870, item: 'volts' }]), p = w.player; run(w, 3); run(w, 200, RIGHT, () => p.x > 700); assert.equal(p.volts, 0); p.reset(540, 970); run(w, 3); p.gsp = 4; run(w, 40, RIGHT | JUMP); assert.equal(p.volts, 10);
});

test('a jump that comes up a little short still makes the ledge, one that misses it by far does not', () => {
  const at = (up) => { const w = field([], [{ id: 'a', points: [[0, 1000], [900, 1000], [900, 1300], [0, 1300]] }, { id: 'b', points: [[1100, 1000 - up], [3000, 1000 - up], [3000, 1300], [1100, 1300]] }]), p = w.player; p.reset(1060, 960); p.vx = 8; p.vy = 1; run(w, 40, RIGHT); return p; };
  const good = at(30), bad = at(110); assert.ok(good.grounded && good.x > 1150 && good.gsp > 6, `${good.x} ${good.gsp}`); assert.ok(bad.x < 1100, `${bad.x}`);
});

test('a pike never vanishes: under water it swims back to where it jumps from', () => {
  const w = field([{ type: 'water', x: 1000, y: 1000, width: 900, height: 200 }, { type: 'pike', x: 900, y: 1000, height: 160, range: 220, period: 200 }], [{ id: 'a', points: [[0, 1000], [550, 1000], [550, 1200], [1450, 1200], [1450, 1000], [3000, 1000], [3000, 1400], [0, 1400]] }]), e = w.entities.find((q) => q.type === 'pike');
  let step = 0, deep = 0, x = e.x, y = e.y; run(w, 700, 0, () => { step = Math.max(step, w.frame > 2 ? Math.hypot(e.x - x, e.y - y) : 0); x = e.x; y = e.y; deep = Math.max(deep, y - 1000); }); assert.ok(step < 24, `jumps ${step}`); assert.ok(deep > 30 && deep < 100, `${deep}`);
});

test('time attack is played on the same course without any corruption', () => {
  for (const c of json('data/campaign.json').levels) { const l = json('data/levels/' + c), q = withoutCorruption(l); assert.equal(q.terrain, l.terrain); assert.equal(q.entities, l.entities); assert.equal(q.restore, 0); for (let x = 0; x < 90000; x += 5000) assert.equal(corruptionAt(q, x), 0); assert.ok(l.zones.some((z) => z.corruption > 0), 'the campaign keeps it'); }
});
