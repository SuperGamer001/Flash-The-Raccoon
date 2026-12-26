import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { BTN, encodeInputs, decodeInputs } from '../src/core/input.js';
import { normalizeLevel, emptyLevel } from '../src/game/level.js';
import { REGISTRY, createEntities } from '../src/game/entities.js';
import { validateLevel } from '../src/game/validate.js';
import { validateAnimations } from '../src/game/animator.js';
import { validateThemes } from '../src/render/theme-schema.js';
import { DECOR } from '../src/render/sprites.js';
import { formatLevel, formatAnimations, formatThemes, History } from '../src/tools/format.js';
import { campaignProblems } from '../tools/ftr.mjs';
import { SHAPES, make, boundsOf, hits, moveFrom, mirror } from '../src/tools/level-model.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json'), themes = json('data/themes.json');
const levels = fs.readdirSync(new URL('../data/levels', import.meta.url)).filter((f) => f.endsWith('.json'));
const world = (level, o = {}) => new World(level, { physics, animations, ...o });

test('shipped data passes its own checks', () => {
  assert.deepEqual(validateAnimations(animations), []);
  assert.deepEqual(validateThemes(themes), []);
  for (const f of levels) assert.deepEqual(validateLevel(json('data/levels/' + f), themes, json('data/music.json')).map((p) => p.text), [], f);
});

test('checks catch broken data', () => {
  const l = json('data/levels/level1.json'); l.entities = l.entities.filter((e) => e.type !== 'goal'); l.zones[1].theme = 'nope'; l.entities.push({ type: 'checkpoint', x: 200, y: 400 });
  const text = validateLevel(l, themes).map((p) => p.text).join('\n');
  assert.match(text, /no goal/); assert.match(text, /"nope"/); assert.match(text, /not standing on anything/);
  const t = structuredClone(themes); t.haven.glow = 'red'; t.dusk.sky.pop(); assert.equal(validateThemes(t).length, 2);
  const a = structuredClone(animations); a.states.run.anim = 'gone'; a.animations.walk.frames = [9999]; assert.equal(validateAnimations(a).length, 2);
});

test('saving keeps every value', () => {
  for (const f of levels) assert.deepEqual(JSON.parse(formatLevel(json('data/levels/' + f))), json('data/levels/' + f));
  assert.deepEqual(JSON.parse(formatAnimations(animations)), animations);
  assert.deepEqual(JSON.parse(formatThemes(themes)), themes);
  assert.deepEqual(JSON.parse(formatLevel(emptyLevel('x'))), emptyLevel('x'));
});

test('undo history', () => {
  const s = new History('a'); assert.equal(s.commit('a'), false); s.commit('b'); s.commit('c');
  assert.equal(s.undo().json, 'b'); assert.equal(s.undo().json, 'a'); assert.equal(s.undo(), null); assert.equal(s.redo().json, 'b');
  s.commit('d'); assert.equal(s.redo(), null); assert.equal(s.undo().json, 'b');
});

test('every palette item can be placed, found, moved, mirrored and simulated', () => {
  const items = [...Object.keys(SHAPES).map((k) => 'shape:' + k), ...Object.keys(REGISTRY).map((k) => 'entities:' + k), ...Object.keys(DECOR).map((k) => 'decor:' + k)];
  for (const item of items) {
    const l = normalizeLevel(emptyLevel('t')), { kind, o } = make(l, item, 600, 1000, 'haven'); l[kind].push(o);
    const w = world(l), b = boundsOf(kind, o); assert.ok(b.x1 > b.x0 && b.y1 > b.y0, item + ' has no size');
    if (kind !== 'zones') { const at = kind === 'loops' ? [o.x + o.r, o.y - o.r] : o.type === 'volts' ? [o.x, o.y] : o.points ? (o.open || kind === 'rails' ? [600, o.points[Math.floor(o.points.length / 2)][1]] : [600, 1010]) : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; if (!o.open && item !== 'shape:hill' && item !== 'shape:valley' && item !== 'shape:slope') assert.ok(hits(kind, o, ...at, 4), item + ' cannot be clicked'); }
    for (let i = 0; i < 90; i++) w.step(i % 30 < 15 ? BTN.RIGHT : 0);
    assert.ok(Number.isFinite(w.player.x + w.player.y), item + ' broke the simulation');
    const from = structuredClone(o); moveFrom(kind, o, from, 40, 10); assert.equal((o.points?.[0][0] ?? o.x) - (from.points?.[0][0] ?? from.x), 40, item);
    moveFrom(kind, o, from, 0, 0); mirror(kind, o, 600); mirror(kind, o, 600); if (kind === 'entities') assert.equal(createEntities(w, o).length, createEntities(w, from).length); if (o.points) assert.deepEqual(o.points, from.points, item + ' does not mirror back');
  }
});

test('the same inputs always give the same run', () => {
  const l = json('data/levels/level1.json'), masks = []; for (let i = 0; i < 900; i++) masks.push(BTN.RIGHT | (i % 70 < 12 ? BTN.JUMP : 0) | (i % 160 === 40 ? BTN.ACTION : 0));
  const run = (m) => { const w = world(l, { seed: 7 }); for (const x of m) w.step(x); return w.hash(); };
  assert.equal(run(masks), run(decodeInputs(encodeInputs(masks))));
});

test('dying returns to the last checkpoint with a fresh world', () => {
  const l = json('data/levels/level1.json'), cp = l.entities.find((e) => e.type === 'checkpoint'), w = world(l, { start: { x: cp.x - 60, y: cp.y - 40 } });
  for (let i = 0; i < 90 && !w.checkpoint; i++) w.step(BTN.RIGHT); assert.ok(w.checkpoint, 'checkpoint was not reached');
  w.player.y = w.killY(w.player.x) + 200; for (let i = 0; i < 260 && !w.stats.deaths; i++) w.step(0); for (let i = 0; i < 200; i++) w.step(0);
  assert.equal(w.stats.deaths, 1); assert.ok(Math.abs(w.player.x - cp.x) < 80); assert.notEqual(w.player.mode, 'dead');
});

test('corruption climbs in small steps and each win takes some back', () => {
  assert.deepEqual(campaignProblems(), []);
  const lvl = (a, b, restore) => ({ zones: [{ x: 0, theme: 'haven', corruption: a }, { x: 9000, theme: 'haven', corruption: b }], restore }), check = (...l) => campaignProblems(l.map((_, i) => String(i)), (f) => structuredClone(l[f]));
  assert.deepEqual(check(lvl(0, 0.12, 0.06), lvl(0.06, 0.18, 0.05)), []);
  assert.match(check(lvl(0, 0.12, 0.06), lvl(0.12, 0.18, 0.05)).join(), /starts at/);
  assert.match(check(lvl(0, 0.12, 0.06), lvl(0.06, 0.5, 0.05)).join(), /a little/);
  assert.match(check(lvl(0, 0.12, 0)).join(), /does not lift/);
});

/** A flat floor from x = 0 to 6000 at y = 1000, with a few objects on it. */
const flat = (entities, start = 300) => { const l = emptyLevel('t'); l.terrain = [{ id: 't1', points: [[0, 1000], [6000, 1000], [6000, 1200], [0, 1200]] }]; l.start = { x: start, y: 960 }; l.entities = entities; return world(normalizeLevel(l), { seed: 3 }); };
const until = (w, mask, done, max = 600) => { for (let i = 0; i < max; i++) { w.step(typeof mask === 'function' ? mask(w, i) : mask); if (done(w)) return i; } return -1; };

test('a cannon loads, fires along its angle and lands where the arc says', () => {
  const w = flat([{ type: 'cannon', x: 500, y: 966, angle: 45, power: 19 }]), p = w.player;
  assert.ok(until(w, BTN.RIGHT, () => p.mode === 'held') >= 0); assert.equal(p.hurt(0), false);
  const n = until(w, 0, () => p.mode === 'free'); assert.ok(n > 40 && n < 50, `fired after ${n}`);
  assert.ok(Math.abs(p.vx - 19 * Math.SQRT1_2) < 0.5 && p.vy < -12);
  until(w, 0, () => p.grounded); assert.ok(p.x > 1450 && p.x < 1750, `landed at ${p.x}`);
});

test('a jet stream carries, steers and lets go at its end', () => {
  const run = (mask) => { const w = flat([{ type: 'gust', x: 1500, y: 700, width: 1600, height: 300, power: 13 }]); w.dev({ type: 'teleport', x: 800, y: 700 }); const p = w.player; let y = 0; until(w, mask, () => { if (p.x < 1500) y = p.y; return p.grounded; }); return { x: p.x, y }; };
  const mid = run(0), up = run(BTN.UP), down = run(BTN.DOWN);
  assert.ok(mid.x > 2300, `fell out at ${mid.x}`); assert.ok(up.y < mid.y - 50 && down.y > mid.y + 50, `${up.y} ${mid.y} ${down.y}`);
});

test('lightning warns before it strikes, and only hurts while it does', () => {
  const w = flat([{ type: 'lightning', x: 300, y: 1000 }]), p = w.player, e = w.entities.find((q) => q.type === 'lightning'); p.volts = 5;
  let warned = 0; until(w, 0, () => { if (e.warn > 0) warned++; return p.mode === 'hurt'; }); assert.equal(p.mode, 'hurt'); assert.ok(warned >= 50, `${warned} frames of warning`); assert.ok(e.live);
});

test('checkpoints and board returns cannot be jumped over', () => {
  const w = flat([{ type: 'board', x: 350, y: 1000 }, { type: 'board_end', x: 1500, y: 1000 }, { type: 'checkpoint', x: 2500, y: 1000 }]), p = w.player;
  until(w, BTN.RIGHT, () => p.board); assert.ok(p.board);
  until(w, (q) => BTN.RIGHT | (p.x > 1380 && p.x < 1600 ? BTN.JUMP : 0), () => p.x > 1700); assert.ok(!p.board);
  w.dev({ type: 'teleport', x: 2400, y: 700 }); p.vx = 9; until(w, BTN.RIGHT, () => p.x > 2600, 120); assert.equal(w.checkpoint?.x, 2500);
});
