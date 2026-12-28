// Rules that make a run feel fair: rides that are easy to catch and hard to stop, shields that forgive, items that open on touch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { normalizeLevel, emptyLevel, withoutCorruption, corruptionAt } from '../src/game/level.js';
import { BTN } from '../src/core/input.js';
import { showsIntegrity } from '../src/render/theme-schema.js';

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

const GUARDS = [{ type: 'lancer', x: 700, y: 980, dir: -1 }, { type: 'ram', x: 700, y: 980, dir: -1 }, { type: 'quillback', x: 700, y: 980, calm: 20, up: 600, offset: 40 }];
/** Flash rolls into whoever holds up a guard. Ends in the frame of the blow. */
function blow(d) { const w = field([d]), p = w.player; run(w, 3); p.reset(560, 970); p.volts = 7; run(w, 2); p.gsp = 9; assert.ok(run(w, 60, DOWN, () => p.stun > 0) >= 0, `${d.type}: no bounce`); return w; }

test('hitting a shield or raised quills: Flash hops back a little, and whoever holds it is knocked much farther', () => {
  for (const d of GUARDS) {
    const w = blow(d), p = w.player, e = w.entities[0], at = p.x, was = e.x; let hop = 0, back = 0, dizzy = 0, dazed = 0;
    run(w, 70, 0, () => { dizzy += p.stun > 0; dazed += e.reel > 0; hop = Math.max(hop, at - p.x); back = Math.max(back, e.x - was); });
    assert.ok(hop > 20 && hop < 80, `${d.type}: Flash hops ${Math.round(hop)} px`); assert.ok(back > hop * 1.5 && back < 200, `${d.type}: knocked back ${Math.round(back)} px`); assert.ok(dizzy < 14, `Flash waits ${dizzy} frames`); assert.ok(dazed > 40 && dazed < 70, `${d.type} is dizzy for ${dazed} frames`);
    assert.equal(p.volts, 7); assert.equal(w.stats.hits, 0); assert.equal(p.mode, 'free'); assert.equal(e.dead, false);
  }
});

test('whoever is dizzy from a blow on the shield hurts nobody and can be beaten from the front', () => {
  for (const d of GUARDS) {
    const w = blow(d), p = w.player, e = w.entities[0]; run(w, 24, 0); p.reset(e.x, e.y); p.volts = 7; w.step(0); assert.equal(w.stats.hits, 0, `${d.type}: touching it is harmless`); assert.ok(e.homing, 'a dash finds it');
    p.reset(e.x - 60, 970); run(w, 2); p.gsp = 9; run(w, 12, DOWN, () => e.dead); assert.ok(e.dead, `${d.type}: beaten while dizzy`);
  }
  const w = field([{ type: 'lancer', x: 1100, y: 980, dir: -1 }], [{ id: 'a', points: [[0, 1000], [1180, 1000], [1180, 1300], [0, 1300]] }]), e = w.entities[0], p = w.player; run(w, 3); p.reset(1000, 970); run(w, 2); p.gsp = 9; run(w, 60, DOWN, () => p.stun > 0); run(w, 60); assert.ok(e.x < 1180 && Math.abs(e.y - 975) < 4, 'not over the edge');
});

test('a guard that a boss holds up still throws Flash well clear', () => {
  const w = field([]), p = w.player; run(w, 3); const at = p.x = 900; p.repel(-1, true); run(w, 60); assert.ok(at - p.x > 170, `${at - p.x}`);
});

test('a homing dash only finds what is in front of Flash, a little higher or lower at most', () => {
  const at = (dx, dy, facing = 1) => { const w = field([{ type: 'gazer', x: 1000 + dx, y: 500 + dy, range: 0, fire: 'no' }]), p = w.player; run(w, 2); p.reset(1000, 500); p.facing = facing; return !!w.findTarget(p); };
  for (const [dx, dy] of [[200, 0], [400, 60], [200, -120], [200, 120], [300, 180]]) { assert.ok(at(dx, dy), `ahead ${dx}, ${dy}`); assert.ok(!at(-dx, dy), 'behind'); assert.ok(at(-dx, dy, -1), 'he turned around'); }
  for (const [dx, dy] of [[0, 150], [0, -150], [10, 200], [80, 200], [80, -200], [150, 220], [600, 0]]) assert.ok(!at(dx, dy), `not at ${dx}, ${dy}`);
});

test('of several targets a dash takes the one that gains the most time', () => {
  const pick = (list, terrain) => { const w = field(list.map(([x, y]) => ({ type: 'gazer', x: 1000 + x, y: 500 + y, range: 0, fire: 'no' })), terrain), p = w.player; run(w, 2); p.reset(1000, 500); const t = w.findTarget(p); return t && Math.round(t.d.x - 1000); };
  assert.equal(pick([[120, 0], [380, 0]]), 380, 'far beats near'); assert.equal(pick([[300, 190], [290, 0]]), 290, 'level beats steep'); assert.equal(pick([[250, 170], [260, 0], [640, 0]]), 260, 'and leads on to the next'); assert.equal(pick([[300, -190], [260, 120], [620, 200]]), 260, 'a chain beats a dead end');
  assert.equal(pick([[120, 0], [380, 0]], [{ id: 'a', points: [[0, 1000], [9000, 1000], [9000, 1300], [0, 1300]] }, { id: 'w', points: [[1250, 300], [1270, 300], [1270, 700], [1250, 700]] }]), 120, 'never through a wall');
});

test('a dash never locks onto something behind a laser or a lightning bolt that would catch Flash on the way', () => {
  for (const h of [{ type: 'laser', x: 1150, y: 1000, length: 560, on: 50, off: 70 }, { type: 'lightning', x: 1150, y: 1000, period: 170 }]) {
    const w = field([h, { type: 'gazer', x: 1320, y: 700, range: 0, fire: 'no' }]), p = w.player; let yes = 0, no = 0; run(w, 200);
    for (let i = 0; i < 340; i += 5) { // dash at every moment of the cycle: whenever there is a target, he gets there unharmed
      p.reset(1000, 700); p.volts = 5; p.facing = 1; const w0 = w.stats.hits; if (!w.findTarget(p)) { no++; run(w, 5); continue; } yes++; const e = w.entities.find((q) => q.type === 'gazer'); e.hp = 99;
      w.step(BTN.ACTION); run(w, 24, 0, () => !p.homing); assert.equal(w.stats.hits, w0, `${h.type}: caught at frame ${w.frame}`); run(w, 5);
    }
    assert.ok(yes > 5 && no > 2, `${h.type}: ${yes} times yes, ${no} times no`);
  }
});

test('the integrity bars are put away', () => { for (const th of Object.values(json('data/themes.json'))) assert.equal(showsIntegrity(th), false); });

test('walking into a shield is as harmless as hitting it, the thrust of the lance is not', () => {
  const w = field([{ type: 'lancer', x: 700, y: 980, dir: -1 }]), e = w.entities[0], p = w.player; run(w, 3); p.reset(640, 970); p.volts = 7; run(w, 4, RIGHT); run(w, 40, RIGHT, () => p.stun > 0); assert.ok(p.stun > 0); assert.equal(p.volts, 7);
  const v = field([{ type: 'lancer', x: 700, y: 980, dir: -1 }]), l = v.entities[0], q = v.player; run(v, 3); q.reset(600, 970); q.volts = 7; run(v, 2); l.go('thrust'); run(v, 30, 0, () => q.mode === 'hurt'); assert.equal(q.mode, 'hurt'); assert.ok(e);
});

test('a swing of the staff is safe from its first frame: lance and tusks bounce off it, however late it comes', () => {
  for (const [d, go] of [[{ type: 'lancer', x: 700, y: 980, dir: -1 }, 'thrust'], [{ type: 'boar', x: 700, y: 980, dir: -1 }, 'charge']]) for (let late = 0; late < 6; late++) {
    const at = () => { const w = field([d]), p = w.player; run(w, 3); p.reset(560, 970); p.volts = 7; p.facing = 1; run(w, 2); w.entities[0].go(go); return w; };
    const a = at(); let hit = run(a, 60, 0, () => a.player.mode === 'hurt'); assert.ok(hit > 8, d.type); const w = at(), p = w.player, e = w.entities[0]; run(w, hit - late); w.step(BTN.ACTION); run(w, 12);
    assert.equal(w.stats.hits, 0, `${d.type}: struck ${late} frames before`); assert.equal(p.volts, 7); assert.ok(e.dead || e.reel > 0, d.type);
  }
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
