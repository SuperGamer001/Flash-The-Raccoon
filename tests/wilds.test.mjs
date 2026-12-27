// What is new on the planet's ground, and what must never turn up there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { REGISTRY } from '../src/game/entities.js';
import { zoneIndexAt } from '../src/game/level.js';
import { isWild } from '../src/render/theme-schema.js';
import { WILD_DECOR } from '../src/render/wild-sprites.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), physics = json('data/physics.json'), animations = json('data/animations.json'), themes = json('data/themes.json');
const { LEFT, RIGHT, DOWN, JUMP } = BTN;
/** A long flat field with these things in it. Its surface is at y = 1000. holes: [x0, x1, how deep]. */
function field(entities, { x = 0, y = 968, holes = [] } = {}) {
  const pts = [[-3000, 1000]]; for (const [a, b, d] of holes) pts.push([a, 1000], [a, 1000 + d], [b, 1000 + d], [b, 1000]); pts.push([9000, 1000], [9000, 1900], [-3000, 1900]);
  const w = new World({ format: 1, name: 'T', start: { x, y }, killY: 2400, zones: [{ x: -4000, theme: 'meadow', corruption: 0.2 }], terrain: [{ id: 't', points: pts }], loops: [], rails: [], entities, decor: [] }, { physics, animations, seed: 1 });
  w.player.volts = 50; return w;
}
const run = (w, n, m = 0, until = () => false) => { for (let i = 0; i < n; i++) { w.step(typeof m === 'function' ? m(i) : m); if (until(w)) return i; } return -1; };
const find = (w, type) => w.entities.find((e) => e.type === type);

test('on the ground there are no loops, no rails and nothing from the city', () => {
  for (const name of ['level4.json', 'level5.json', 'level6.json', 'level7.json']) {
    const L = json('data/levels/' + name), wildAt = (x) => { const z = L.zones[zoneIndexAt(L, x)]; return isWild(themes[z.theme]) && z.theme !== 'cloudfall'; }; // the clouds are still between the two
    for (const l of L.loops) assert.ok(!wildAt(l.x), `${name}: loop at ${l.x}`);
    for (const r of L.rails) for (const p of r.points) assert.ok(!wildAt(p[0]), `${name}: rail at ${p[0]}`);
    for (const e of L.entities) if (wildAt(e.x)) assert.ok(REGISTRY[e.type].def.wild || ['volts', 'tide'].includes(e.type), `${name}: ${e.type} at ${e.x}`);
    for (const e of L.entities) if (wildAt(e.x) && e.type === 'tide') assert.equal(e.look, { 'level6.json': 'avalanche', 'level7.json': 'null' }[name] ?? 'stampede');
    for (const d of L.decor) if (wildAt(d.x)) assert.ok(d.type in WILD_DECOR, `${name}: ${d.type} at ${d.x}`);
  }
  for (const name of ['level5.json', 'level6.json', 'level7.json']) { const L = json('data/levels/' + name); assert.equal(L.loops.length + L.rails.length, 0); assert.ok(L.zones.every((z) => isWild(themes[z.theme])), `${name} never leaves the ground`); }
  const L = json('data/levels/level5.json');
  const size = L.zones.map((z) => themes[z.theme].range), city = L.zones.map((z) => themes[z.theme].city); // the mountains come closer and the city stays behind
  for (let i = 1; i < size.length; i++) { assert.ok(size[i] >= size[i - 1], 'mountains'); assert.ok(city[i] <= city[i - 1], 'city'); }
});

test('nobody dies from falling in level 5: there is ground everywhere', () => {
  const L = json('data/levels/level5.json'), w = new World(L, { physics, animations, seed: 1 }), end = L.entities.find((e) => e.type === 'stonearch').x;
  for (let x = 40; x < end; x += 40) { const g = w.col.groundBelow(x, w.bounds.y0 - 200, 9000); assert.ok(g && g.y < w.killY(x), `nothing to land on at ${x}`); }
});

test('Flash catches a vine in the air, pumps it and flies off further than he could jump', () => {
  const w = field([{ type: 'vine', x: 260, y: 640, length: 240, swing: 30 }], { holes: [[120, 900, 300]] }), p = w.player;
  assert.ok(run(w, 200, () => RIGHT | (p.x > 90 ? JUMP : 0), () => p.hang) >= 0, 'never caught it'); assert.equal(p.mode, 'held');
  const v = p.hang; run(w, 600, () => (v.va > 0 ? RIGHT : LEFT), () => v.a > 0.6 && v.va > 0); w.step(RIGHT | JUMP); assert.equal(p.hang, null); assert.ok(p.vx > 6 && p.vy < -6, `${p.vx}, ${p.vy}`);
  run(w, 200, RIGHT, () => p.grounded); assert.ok(p.x > 900 && p.y < 1000, `landed at ${p.x}, ${p.y}`);
});

test('water: a slow Flash floats, dives and leaps out, a fast one runs across', () => {
  const lake = () => field([{ type: 'water', x: 1500, y: 1010, width: 1000, height: 300 }], { holes: [[1000, 2000, 310]] });
  let w = lake(), p = w.player; p.reset(1300, 960); run(w, 240); assert.ok(p.swim > 0 && Math.abs(p.y - 1018) < 14, `floats at ${p.y}`);
  run(w, 90, DOWN); assert.ok(p.y > 1090, `dives to ${p.y}`); run(w, 200); assert.ok(Math.abs(p.y - 1018) < 14, 'comes back up');
  w.step(JUMP); run(w, 12, JUMP); assert.ok(p.vy < -4 && p.y < 990, 'leaps out');
  w = lake(); p = w.player; p.reset(700, 971); run(w, 4); p.gsp = 16; assert.ok(run(w, 200, RIGHT, () => p.x > 2050) > 0); assert.ok(p.y < 1000, 'ran over it'); assert.equal(w.events.filter((e) => e.type === 'death').length, 0);
});

test('being hit in the water ends, although there is nothing to land on', () => {
  const w = field([{ type: 'water', x: 1500, y: 1010, width: 1000, height: 300 }], { holes: [[1000, 2000, 310]] }), p = w.player; p.reset(1500, 1010); run(w, 60); p.hurt(1400); assert.equal(p.mode, 'hurt'); run(w, 90); assert.equal(p.mode, 'free');
});

test('a dandelion carries Flash far over a gap, and he never ends up inside a rock on the way', () => {
  const w = field([{ type: 'dandelion', x: 90, y: 900, time: 420 }], { holes: [[140, 2300, 800]] }), p = w.player;
  assert.ok(run(w, 200, (i) => RIGHT | (p.x > 60 && p.grounded ? JUMP : 0), () => p.drift > 0) >= 0, 'never caught it'); const y = p.y; run(w, 200, RIGHT); assert.ok(p.x > 1200 && p.y - y < 400, `${p.x}, ${p.y - y}`);
  run(w, 400, RIGHT); assert.equal(w.events.filter((e) => e.type === 'unstuck').length, 0);
});

test('a geyser lifts whoever leans on the cliff beside it, and only while it blows', () => {
  const w = field([{ type: 'geyser', x: 435, y: 1000, width: 130, height: 550, power: 11, on: 130, off: 80 }]); w.level.terrain.push({ id: 'c', points: [[500, 580], [1200, 580], [1200, 1000], [500, 1000]] });
  const v = new World(w.level, { physics, animations, seed: 1 }), p = v.player; p.reset(440, 968); assert.ok(run(v, 500, RIGHT, () => p.grounded && p.y < 560) > 0, `stayed at ${p.x}, ${p.y}`);
  const e = find(v, 'geyser'), live = new Set(); run(v, 420, 0, () => { live.add(e.live); return false; }); assert.deepEqual([...live].sort(), [false, true]);
});

test('a mushroom throws higher after a ground pound', () => {
  const top = (pound) => { const w = field([{ type: 'mushroom', x: 0, y: 1000, power: 13 }], { y: 700 }), p = w.player; let y = 1e9, hit = false; run(w, 260, (i) => (pound && i === 4 ? DOWN | BTN.ACTION : 0), () => { if (p.vy < -5) hit = true; if (hit) y = Math.min(y, p.y); return hit && p.vy > 1; }); return y; };
  const a = top(false), b = top(true); assert.ok(a < 850, `${a}`); assert.ok(b < a - 80, `${b} after ${a}`);
});

test('a leaf goes down with Flash and comes back, and a lily pad sinks under him', () => {
  let w = field([{ type: 'leaf', x: 0, y: 500, drop: 300 }], { y: 440 }), e = find(w, 'leaf'), p = w.player; run(w, 60); assert.ok(p.grounded && e.state === 'fall'); run(w, 160); assert.ok(e.y > 780 && p.y > 740, `${e.y}, ${p.y}`);
  p.reset(900, 960); run(w, 400); assert.equal(e.state, 'wait'); assert.equal(Math.round(e.y), 500);
  w = field([{ type: 'water', x: 0, y: 1010, width: 600, height: 200 }, { type: 'lilypad', x: 0, y: 1004, hold: 40 }], { y: 940, holes: [[-300, 300, 220]] }); p = w.player; e = find(w, 'lilypad'); assert.ok(run(w, 60, 0, () => p.grounded) >= 0, 'landed on it'); run(w, 120); assert.ok(p.swim > 0, 'it went under');
});

test('mud holds a runner but not a roll, and a jump clears it', () => {
  const speed = (m) => { const w = field([{ type: 'mud', x: 500, y: 1000, width: 300 }]), p = w.player; run(w, 3); p.gsp = 9; p.x = 300; run(w, 4, RIGHT); if (m) w.step(DOWN); let least = 99; run(w, 80, m ? DOWN : RIGHT, () => { if (p.x > 380 && p.x < 640) least = Math.min(least, Math.abs(p.gsp)); return p.x > 640; }); return least; };
  assert.ok(speed(false) < 3.2, 'running'); assert.ok(speed(true) > 4, 'rolling');
});

test('a kicked shell clears beasts and cracked rock out of the way', () => {
  const w = field([{ type: 'shellback', x: 300, y: 980 }, { type: 'boar', x: 620, y: 980 }, { type: 'rockwall', x: 860, y: 1000 }]), s = find(w, 'shellback'), p = w.player; run(w, 2);
  s.damage(p, 'slash'); assert.equal(s.state, 'shell'); s.flash = 0; p.reset(200, 968); s.damage(p, 'slash'); assert.equal(s.state, 'slide'); assert.equal(s.dir, 1); run(w, 90);
  assert.ok(!w.entities.some((e) => e.type === 'boar'), 'boar'); assert.ok(!w.entities.some((e) => e.type === 'rockwall' && !e.dead && e.col?.enabled !== false), 'rock');
});

test('a strider runs by itself, flaps once in the air, and is gone after a hit', () => {
  const w = field([{ type: 'strider', x: 120, y: 1000 }]), p = w.player; run(w, 120, RIGHT, () => p.steed); assert.ok(p.board && p.steed); run(w, 120, RIGHT); assert.ok(p.gsp > 11, `${p.gsp}`);
  w.step(RIGHT | JUMP); run(w, 22, RIGHT); assert.ok(!p.grounded); const v = p.vy; w.step(RIGHT | JUMP); assert.ok(p.vy < v - 3, 'flap'); run(w, 200, RIGHT, () => p.grounded); p.hurt(p.x + 20); assert.ok(!p.steed && !p.board && p.mode === 'hurt');
});

test('rolling rocks hurt, and break on a spin', () => {
  const w = field([{ type: 'boulder', x: 700, y: 970, dir: -1, speed: 5, period: 60, range: 2000 }]), p = w.player; let hits = 0; run(w, 400, 0, () => { if (p.mode === 'hurt') hits++; return hits > 0; }); assert.ok(hits, 'stood in the way unharmed');
  const v = field([{ type: 'boulder', x: 700, y: 970, dir: -1, speed: 5, period: 60, range: 2000 }]), q = v.player; run(v, 10); q.gsp = 12; run(v, 200, (i) => (i < 2 ? RIGHT : DOWN), () => q.mode === 'hurt' || q.x > 660); assert.notEqual(q.mode, 'hurt');
});

test('both great beasts can be beaten, and then they are free', async () => {
  const { Bot } = await import('../tools/bot.mjs');
  for (const type of ['tusker', 'gravelmaw']) {
    const w = field([{ type, x: 900, y: 1000 }]), bot = new Bot(3); w.god = true; run(w, 60 * 90, () => (w.boss || w.player.x < 700 ? bot.think(w) : RIGHT), () => w.entities.some((e) => e.type === 'freed')); assert.ok(w.entities.some((e) => e.type === 'freed'), type);
    run(w, 600); assert.ok(!w.boss && !w.camera.lock, `${type} lets go of the camera`);
  }
});
