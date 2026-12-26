// The save, time attack and the light of the sky: everything behind the menus that needs no window.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { readSave, eraseProgress, clock, gapText, Run } from '../src/game/save.js';
import { lightOf, mixLight } from '../src/render/light.js';
import { emptyLevel } from '../src/game/level.js';
import { BTN } from '../src/core/input.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json'), themes = json('data/themes.json');
function track(entities, o = {}) {
  const l = emptyLevel('t'); l.start = { x: 200, y: 960 }; l.killY = 1700; l.terrain = [{ id: 't1', points: [[0, 1000], [6000, 1000], [6000, 1200], [0, 1200]] }]; l.entities = entities;
  return new World(l, { physics, animations, ...o });
}

test('a save of any age or shape can be read', () => {
  for (const bad of [null, undefined, '', '{', '[]', 'null', '7', '{"music":"loud","best":[],"times":3}']) {
    const s = readSave(bad); assert.equal(s.music, 7); assert.equal(s.light, true); assert.equal(s.fullscreen, false); assert.deepEqual(s.best, {}); assert.deepEqual(s.times, {});
  }
  const old = readSave('{"glitch":false,"music":0,"sound":8,"muted":true,"best":{"level1.json":{"rank":"A","score":5,"time":9000}}}'); // from version 0.0.2
  assert.equal(old.glitch, false); assert.equal(old.music, 0); assert.equal(old.muted, true); assert.equal(old.best['level1.json'].rank, 'A'); assert.deepEqual(old.times, {});
});

test('a reset erases progress and nothing else', () => {
  const s = readSave('{"glitch":false,"light":false,"music":2,"best":{"level1.json":{}},"times":{"level1.json":{"time":9}}}'), before = { ...s }; eraseProgress(s);
  assert.deepEqual(s.best, {}); assert.deepEqual(s.times, {}); for (const k of ['glitch', 'light', 'music', 'sound', 'muted', 'fullscreen']) assert.equal(s[k], before[k], k);
});

test('times are written the way a stopwatch shows them', () => {
  assert.equal(clock(0), '0:00'); assert.equal(clock(3661), '1:01'); assert.equal(clock(3661, true), '1:01.01'); assert.equal(clock(59, true), '0:00.98'); assert.equal(gapText(-90), '-0:01.50'); assert.equal(gapText(0), '+0:00.00');
});

test('time attack: the clock also runs while Flash is knocked out', () => {
  const die = (realTime) => { const w = track([], { realTime }); for (let i = 0; i < 60; i++) w.step(0); w.player.hurt(0, { kill: true }); for (let i = 0; i < 30; i++) w.step(0); assert.equal(w.player.mode, 'dead'); return [w.time, w.frame]; };
  const [t, f] = die(true); assert.equal(t, f); const [t2, f2] = die(false); assert.ok(t2 < f2, 'in the campaign it waits');
});

test('time attack: splits, records and what is not fair', () => {
  const go = (record, idle) => { const w = track([{ type: 'checkpoint', x: 900, y: 1000 }, { type: 'checkpoint', x: 1800, y: 1000 }, { type: 'goal', x: 2600, y: 1000 }], { realTime: true }), run = new Run(record), diffs = []; for (let i = 0; i < 2000 && !w.finished; i++) { w.step(i < idle ? 0 : BTN.RIGHT); const l = run.last; run.step(w); if (run.last !== l) diffs.push(run.last.diff); } assert.ok(w.finished); return { w, run, diffs }; };
  const a = go(null, 60), first = a.run.finish(a.w); assert.deepEqual(a.diffs, [null, null]); assert.equal(first.better, true); assert.equal(first.old, null); assert.deepEqual(Object.keys(first.record.splits), ['900', '1800']);
  const kept = JSON.parse(JSON.stringify(first.record)); // the way it comes back from the save
  const slow = go(kept, 90), r = slow.run.finish(slow.w); assert.deepEqual(slow.diffs, [30, 30]); assert.equal(r.better, false); assert.equal(r.diff, 30); assert.equal(r.record, kept);
  const fast = go(kept, 20); assert.deepEqual(fast.diffs, [-40, -40]); const f = fast.run.finish(fast.w); assert.equal(f.better, true); assert.equal(f.old, kept.time); assert.equal(f.record.time, kept.time - 40);
  const cheat = fast.run.finish(fast.w, false); assert.equal(cheat.better, false); assert.equal(cheat.record, kept);
});

test('every sky gives light that colors the ground without hiding it', () => {
  const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, spread = (c) => Math.max(...c) - Math.min(...c);
  for (const [k, th] of Object.entries(themes)) {
    const L = lightOf(th); for (const c of [L.top, L.mid, L.low, L.sun]) assert.ok(c.every((v) => v >= 0 && v <= 255), k);
    assert.ok(lum(L.mid) > 0.4, `${k} is too dark to see Flash: ${lum(L.mid).toFixed(2)}`); assert.equal(lightOf(th), L, 'worked out once');
  }
  assert.ok(spread(lightOf(themes.dusk).mid) > spread(lightOf(themes.haven).low) || spread(lightOf(themes.dusk).mid) > 20);
  const a = lightOf(themes.haven), b = lightOf(themes.dusk), m = mixLight(a, b, 0.5); assert.equal(mixLight(a, b, 0), a); assert.equal(m.mid[0], Math.round((a.mid[0] + b.mid[0]) / 2)); assert.equal(m.x, (a.x + b.x) / 2);
});
