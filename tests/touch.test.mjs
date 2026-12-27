// Playing with thumbs: the stick, the two buttons, and room for them on every phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stickMask, follow, nearest, layout, SIZE, STICK, DEAD } from '../src/core/touch.js';
import { BTN, DeviceInput } from '../src/core/input.js';
import { fill, tapped, words, TOKENS } from '../src/core/hints.js';

const { LEFT, RIGHT, UP, DOWN, JUMP, ACTION } = BTN;
/** The picture of the game in a window, the way main.js fits it. */
const picture = (w, h, top = 0) => { const s = Math.min(w / 640, h / 360), pw = 640 * s, ph = 360 * s; return { left: (w - pw) / 2, right: (w + pw) / 2, bottom: h > w ? top + ph : (h + ph) / 2 }; };
const PHONES = [[320, 568], [360, 640], [375, 667], [360, 740], [390, 844], [412, 915], [430, 932], [768, 1024], [820, 1180]];

test('the stick knows eight directions, and a running thumb does not make Flash roll', () => {
  const at = (deg, d = 40) => stickMask(Math.cos((deg * Math.PI) / 180) * d, Math.sin((deg * Math.PI) / 180) * d);
  for (const [deg, want] of [[0, RIGHT], [45, RIGHT | DOWN], [90, DOWN], [135, LEFT | DOWN], [180, LEFT], [225, LEFT | UP], [270, UP], [315, RIGHT | UP]]) assert.equal(at(deg), want, `${deg} degrees`);
  for (const deg of [-30, 20, 30, 36]) assert.equal(at(deg), RIGHT, `${deg} degrees is still only running`); for (const deg of [75, 90, 105]) assert.equal(at(deg), DOWN, `${deg} degrees is only crouching, for a spin dash`); assert.equal(at(0, DEAD - 1), 0);
});

test('the stick comes along with the thumb, so turning around is quick', () => {
  assert.deepEqual(follow([100, 100], 130, 100), [100, 100]); const mid = follow([100, 100], 300, 100); assert.deepEqual(mid, [300 - STICK, 100]); assert.equal(stickMask(300 - 80 - mid[0], 0), LEFT, 'back by 80 px is the other way, not less of the same');
});

test('the controls fit on every phone, and none lies on another', () => {
  for (const [a, b] of PHONES) for (const [w, h] of [[a, b], [b, a], [b, a - 60]]) for (const safe of [{ left: 0, right: 0, bottom: 0 }, w > h ? { left: 47, right: 47, bottom: 21 } : { left: 0, right: 0, bottom: 34 }]) {
    const pic = picture(w, h), at = layout(w, h, pic, safe), name = `${w} x ${h}`, all = ['stick', 'a', 'b', 'pause'].map((n) => ({ n, x: at[n][0], y: at[n][1], r: (SIZE[n] / 2) * at.k }));
    for (const p of all) { assert.ok(p.x - p.r >= 0 && p.x + p.r <= w && p.y - p.r >= 0 && p.y + p.r <= h, `${name}: ${p.n} is cut off`); assert.ok(p.r * 2 >= 32, `${name}: ${p.n} is too small`); if (h > w && h / w > 1.6) assert.ok(p.y - p.r >= pic.bottom, `${name}: ${p.n} covers the picture`); }
    for (const p of all) for (const q of all) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= p.r + q.r, `${name}: ${p.n} lies on ${q.n}`);
    assert.equal(nearest(at, ...at.a), JUMP); assert.equal(nearest(at, ...at.b), ACTION); assert.ok(at.stick[0] < w / 2 && at.b[0] - SIZE.b * at.k / 2 > w / 2, `${name}: each thumb has its half`); assert.ok(at.pause[1] - SIZE.pause / 2 * at.k < at.a[1]);
  }
});

test('thumbs feed the same buttons as the keys do', () => {
  globalThis.document ??= { hasFocus: () => true }; const on = {}, i = new DeviceInput({ addEventListener: (t, f) => { (on[t] ??= []).push(f); } }), say = (t, e) => on[t].forEach((f) => f({ target: null, preventDefault() {}, ...e }));
  assert.equal(i.device, 'keys'); say('pointerdown', { pointerType: 'touch' }); assert.equal(i.device, 'touch');
  i.press(RIGHT | JUMP); i.press(RIGHT); assert.equal(i.sample(), RIGHT | JUMP, 'a tap between two frames counts'); assert.equal(i.sample(), RIGHT, 'and is over after that'); i.press(RIGHT | DOWN); assert.equal(i.sample(), RIGHT | DOWN); i.press(UP); assert.equal(i.sample(), UP, 'up on the stick looks up and does not jump'); assert.equal(i.sample(), UP);
  i.clear(); assert.equal(i.sample(), 0); i.press(0); say('keydown', { code: 'ArrowRight', key: 'ArrowRight' }); assert.equal(i.device, 'keys'); say('pointermove', { pointerType: 'touch' }); say('pointermove', { pointerType: 'mouse' }); assert.equal(i.device, 'keys');
});

test('hints talk about thumbs', () => {
  assert.deepEqual(Object.keys(words('touch')).sort(), [...TOKENS].sort()); assert.equal(fill('{MOVE}: RUN    {JUMP}: JUMP', 'touch'), 'STICK: RUN    A: JUMP');
  assert.equal(tapped('{OK}: SELECT   {BACK}: BACK'), '{OK}: SELECT'); assert.equal(fill(tapped('LEFT AND RIGHT: CHANGE   {BACK}: BACK'), 'touch'), 'TAP: CHANGE');
});
