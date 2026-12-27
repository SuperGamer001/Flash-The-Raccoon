// Snow, ice and crystal: what is new in the mountains and in the land behind them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { REGISTRY } from '../src/game/entities.js';
import '../src/game/wilds.js';
import { Bot } from '../tools/bot.mjs';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), physics = json('data/physics.json'), animations = json('data/animations.json');
const { RIGHT, JUMP } = BTN;
/** A long flat field with these things in it. Its surface is at y = 1000. */
function field(entities, { x = 0, y = 968, more = [] } = {}) {
  const w = new World({ format: 1, name: 'T', start: { x, y }, killY: 2400, zones: [{ x: -4000, theme: 'snowpass', corruption: 0.2 }], terrain: [{ id: 't', points: [[-3000, 1000], [30000, 1000], [30000, 1900], [-3000, 1900]] }, ...more], loops: [], rails: [], entities, decor: [] }, { physics, animations, seed: 1 });
  w.player.volts = 50; return w;
}
const run = (w, n, m = 0, until = () => false) => { for (let i = 0; i < n; i++) { w.step(typeof m === 'function' ? m(i) : m); if (until(w)) return i; } return -1; };
const find = (w, type) => w.entities.find((e) => e.type === type && !e.dead);

test('a sled runs by itself, goes through beasts and cracked rock, and stops in a snowdrift', () => {
  const w = field([{ type: 'sled', x: 120, y: 1000 }, { type: 'boar', x: 1500, y: 980 }, { type: 'quillback', x: 1800, y: 980 }, { type: 'rockwall', x: 2300, y: 1000 }, { type: 'snowdrift', x: 3400, y: 1000 }]), p = w.player;
  assert.ok(run(w, 120, RIGHT, () => p.board) >= 0); assert.ok(p.sled && !p.steed); run(w, 90, RIGHT); assert.ok(p.gsp > 11, `${p.gsp}`);
  run(w, 200, RIGHT, () => p.x > 2600); assert.ok(p.board && p.x > 2600, `lost it at ${p.x}`); assert.ok(!find(w, 'boar') && !find(w, 'quillback'), 'both beasts are gone'); assert.equal(w.stats.hits, 0);
  assert.ok(run(w, 200, RIGHT, () => !p.board) >= 0, 'the ride ends'); assert.ok(p.x > 3250 && !p.sled, `${p.x}`);
});

test('ice keeps the speed Flash has, and he can still jump on it', () => {
  const coast = (e) => { const w = field(e), p = w.player; run(w, 12); p.gsp = 9; run(w, 40); return p.gsp; }, ice = [{ type: 'ice', x: 600, y: 1000, width: 2400 }];
  const a = coast([]), b = coast(ice); assert.ok(b > a + 2, `${b} on ice, ${a} on snow`);
  const w = field(ice), p = w.player; run(w, 12); p.gsp = 9; w.step(JUMP); run(w, 6, JUMP); assert.ok(!p.grounded && p.vy < -5);
});

test('the wind at the back is as good as a boost pad', () => { const w = field([{ type: 'windrush', x: 200, y: 1000, power: 17 }]), p = w.player; run(w, 160, RIGHT, () => p.x > 330); assert.ok(p.gsp > 14, `${p.gsp}`); });

test('an icicle waits, cracks, and only then falls. A slash breaks it, and it grows again', () => {
  const roof = [{ id: 'r', points: [[-600, 500], [1600, 500], [1600, 650], [-600, 650]] }];
  let w = field([{ type: 'icicle', x: 700, y: 644 }], { more: roof }), e = find(w, 'icicle'), p = w.player; run(w, 200); assert.equal(e.state, 'hang');
  p.reset(700, 968); assert.ok(run(w, 10, 0, () => e.state === 'shake') >= 0); const warned = run(w, 60, 0, () => e.state === 'fall'); assert.ok(warned > 20, `${warned} frames to get away`);
  assert.ok(run(w, 80, 0, () => p.mode === 'hurt') >= 0, 'stood under it unharmed'); assert.equal(e.state, 'gone'); p.reset(200, 968); run(w, 400); assert.equal(e.state, 'hang'); assert.equal(e.y, 672);
  w = field([{ type: 'icicle', x: 400, y: 644 }], { more: roof }); p = w.player; run(w, 200, RIGHT); assert.equal(w.stats.hits, 0, 'whoever keeps running is through before it lands');
});

test('an owl hoots before it swoops, and can be hit like any beast', () => {
  const w = field([{ type: 'owl', x: 300, y: 820 }]), e = find(w, 'owl'), p = w.player; assert.ok(run(w, 100, 0, () => e.state === 'warn') >= 0); const t = run(w, 60, 0, () => e.state === 'swoop'); assert.ok(t >= 25, `${t}`);
  let low = 0; run(w, 90, 0, () => { low = Math.max(low, e.y); return e.state === 'perch'; }); assert.ok(low > 900, `came down to ${low}`); assert.ok(e.y < 860, 'and up again');
  const v = field([{ type: 'owl', x: 100, y: 820 }], { y: 700 }), q = v.player; q.reset(100, 700); q.ball = true; q.vy = 6; run(v, 40, 0, () => !find(v, 'owl')); assert.ok(!find(v, 'owl'), 'jumping on it is enough');
});

test('crystals grow in a beat with a warning before it, and are harmless in between', () => {
  const w = field([{ type: 'crystal', x: 500, y: 1000, on: 50, off: 110 }]), e = find(w, 'crystal'), p = w.player; let warned = 0, live = 0; run(w, 320, 0, () => { if (e.warn) warned++; if (e.live) live++; return false; }); assert.equal(live, 100); assert.ok(warned >= 60, `${warned}`);
  run(w, 400, 0, () => !e.live && e.ext === 0 && !e.warn); p.reset(500, 968); run(w, 20); assert.equal(w.stats.hits, 0); run(w, 160, 0, () => w.stats.hits > 0); assert.equal(w.stats.hits, 1);
  const v = field([{ type: 'sled', x: 60, y: 1000 }, { type: 'crystal', x: 1200, y: 1000, on: 600, off: 20 }]), q = v.player; run(v, 200, RIGHT, () => q.x > 1500); assert.ok(q.board && v.stats.hits === 0, 'a sled goes through them');
});

test('a ringing crystal makes the blocks of its color solid', () => {
  const w = field([{ type: 'chime', x: 200, y: 900, sets: 'amber' }, { type: 'shardrock', x: 900, y: 900, width: 96, color: 'amber' }]), b = find(w, 'shardrock'), p = w.player; run(w, 2); assert.equal(b.col.enabled, false);
  p.reset(200, 830); p.ball = true; p.vy = 5; run(w, 30, 0, () => w.color === 'amber'); run(w, 2); assert.equal(w.color, 'amber'); assert.equal(b.col.enabled, true);
});

test('a husk sits still until somebody is near, jumps once and has to rest', () => {
  const w = field([{ type: 'husk', x: 900, y: 980 }]), e = find(w, 'husk'), p = w.player; run(w, 200); assert.equal(e.state, 'still'); p.reset(680, 968); const t = run(w, 80, 0, () => e.state === 'leap'); assert.ok(t > 25, `${t}`);
  assert.ok(run(w, 90, 0, () => e.state === 'tired') > 0); assert.ok(Math.abs(e.y - 980) < 2, `lands at ${e.y}`); const v = field([{ type: 'husk', x: 100, y: 980 }]), q = v.player; q.reset(100, 880); q.ball = true; q.vy = 4; run(v, 40, 0, () => !find(v, 'husk')); assert.ok(!find(v, 'husk'));
});

test('an avalanche stays close behind a sled without catching it, and catches whoever stands still', () => {
  const things = [{ type: 'sled', x: 120, y: 1000 }, { type: 'tide', x: 400, y: 1000, length: 14000, speed: 7.5, lead: 700, near: 170, look: 'avalanche' }];
  const w = field(things), p = w.player, e = find(w, 'tide'); let close = 1e9, far = 0; run(w, 1100, RIGHT, () => { if (p.x > 5000) { close = Math.min(close, p.x - e.wall); far = Math.max(far, p.x - e.wall); } return p.x > 13000; }); assert.ok(p.x > 13000 && p.mode === 'free'); assert.ok(close > 150 && far < 420, `${close} to ${far}`);
  const v = field(things.slice(1)), q = v.player; run(v, 200, RIGHT, () => q.x > 900); assert.ok(run(v, 900, 0, () => q.mode === 'dead') > 60, 'no moment to get away');
});

test('the heart can only be hurt while it is open', () => {
  const w = field([{ type: 'hollowheart', x: 900, y: 1000 }]), p = w.player; run(w, 400, RIGHT, () => w.boss?.state === 'idle'); const b = w.boss; assert.ok(b, 'it woke up'); const strike = () => { p.reset(b.x, b.y - 10); p.ball = true; p.vy = 5; b.flash = 0; w.step(0); }, hp = b.hp;
  b.open = 0; strike(); assert.equal(b.hp, hp, 'closed'); w.god = true; run(w, 1200, 0, () => b.state === 'bare' && b.open === 1); strike(); assert.equal(b.hp, hp - 1, 'open');
});

for (const [type, name] of [['frostwing', 'frostwing'], ['hollowheart', 'splinter']]) test(`${REGISTRY[type].def.label} can be beaten, and the way out opens`, () => {
  const w = field([{ type, x: 900, y: 1000 }]), bot = new Bot(3); w.god = true; run(w, 60 * 110, () => (w.boss || w.player.x < 700 ? bot.think(w) : RIGHT), () => w.entities.some((e) => e.type === 'freed')); assert.ok(w.entities.some((e) => e.type === 'freed' && e.kind === name), type);
  run(w, 600); assert.ok(!w.boss && !w.camera.lock, `${type} lets go of the camera`);
});
