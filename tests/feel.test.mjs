// What the player sees and presses: turning, button names, gamepads, the camera and the intro.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World } from '../src/game/world.js';
import { VIEW_W, VIEW_H } from '../src/game/camera.js';
import { BTN, DeviceInput } from '../src/core/input.js';
import { system, fill, words, combo, toolNumber, isMod, padKind } from '../src/core/hints.js';
import { Splash } from '../src/render/splash.js';
import { validateLevel } from '../src/game/validate.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const physics = json('data/physics.json'), animations = json('data/animations.json');
const field = (entities = []) => ({ start: { x: 0, y: 468 }, killY: 3000, zones: [{ x: -9000, theme: 'haven', corruption: 0 }], terrain: [{ points: [[-9000, 500], [9000, 500], [9000, 900], [-9000, 900]] }], entities });
const world = (e) => { const w = new World(field(e), { physics, animations }); for (let i = 0; i < 20; i++) w.step(0); return w; };
/** Which of the two sheets Flash is drawn from. */
const side = (p) => ((p.facing < 0) !== p.anim.flip ? 'left' : 'right');

test('Flash keeps his old side until the turn animation is over', () => {
  for (const [name, first, frames] of [['standing', 0, 0], ['walking', BTN.RIGHT, 12], ['running into a skid', BTN.RIGHT, 150]]) {
    const w = world(), p = w.player; for (let i = 0; i < frames; i++) w.step(first);
    assert.equal(side(p), 'right');
    const seen = []; let n = 0;
    while (side(p) === 'right' && n++ < 200) { w.step(BTN.LEFT); if (p.anim.state === 'turn') { seen.push(p.anim.cell); assert.equal(side(p), 'right', name + ': rotated during the turn'); } }
    assert.deepEqual([...new Set(seen)], animations.animations.turn.frames, name + ': shows every drawing in order');
    assert.equal(seen.length, 12, name + ': for its full length'); assert.equal(side(p), 'left');
  }
});

test('turning back halfway goes on from the matching drawing', () => {
  const w = world(), p = w.player, f = animations.animations.turn.frames; for (let i = 0; i < 8; i++) w.step(BTN.LEFT);
  const at = f.indexOf(p.anim.cell); assert.ok(at > 0 && at < 3); w.step(BTN.RIGHT);
  assert.equal(p.anim.state, 'turn'); assert.ok(Math.abs(f.indexOf(p.anim.cell) - (3 - at)) <= 1); assert.equal(side(p), 'left');
  let n = 0; while (p.anim.state === 'turn' && n++ < 40) w.step(BTN.RIGHT); assert.equal(side(p), 'right'); assert.ok(n < 12, 'and takes only as long as the way back');
});

test('button names follow the device and the computer', () => {
  assert.equal(fill('{JUMP} / {ATTACK} / {pause}', 'keys'), 'SPACE / X / ESC');
  assert.equal(fill('{JUMP} / {ATTACK} / {PAUSE}', 'xbox'), 'A / X / MENU'); assert.equal(fill('{JUMP} / {ATTACK}', 'nintendo'), 'A / Y'); assert.equal(words('playstation').JUMP, 'CROSS');
  assert.equal(padKind('Wireless Gamepad (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo'); assert.equal(padKind('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox'); assert.equal(padKind('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  const was = system.mac;
  try {
    system.mac = false; assert.equal(combo('Save (Ctrl+S)'), 'Save (Ctrl+S)'); assert.equal(toolNumber({ key: 'F3', code: 'F3' }), 3); assert.equal(toolNumber({ key: '3', code: 'Digit3', metaKey: true }), 0); assert.ok(isMod({ ctrlKey: true }));
    system.mac = true; assert.equal(combo('Save (Ctrl+S), close (F4)'), 'Save (⌘S), close (⌘4)'); assert.equal(toolNumber({ key: '3', code: 'Digit3', metaKey: true }), 3); assert.equal(toolNumber({ key: 'F3', code: 'F3' }), 3); assert.ok(isMod({ metaKey: true }) && !isMod({ ctrlKey: true }));
  } finally { system.mac = was; }
  const bad = validateLevel(field([{ type: 'goal', x: 400, y: 500 }, { type: 'sign', x: 100, y: 500, text: '{JMP} HERE' }])).map((p) => p.text).join(); assert.match(bad, /names the button \{JMP\}/);
});

test('gamepads: pause works once per press, and a button held from a menu does not reach Flash', () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false })), pad = { connected: true, id: 'Pro Controller (Vendor: 057e)', axes: [0, 0], buttons }, press = (...on) => buttons.forEach((b, i) => { b.pressed = on.includes(i); });
  const keep = ['document', 'navigator'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]); let focus = true;
  const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  put('document', { hasFocus: () => focus }); put('navigator', { getGamepads: () => [null, pad] });
  try {
    const d = new DeviceInput(new EventTarget());
    press(9); assert.equal(d.system().start, true); assert.equal(d.system().start, false, 'held'); assert.equal(d.device, 'nintendo');
    press(); d.system(); press(9); assert.equal(d.system().start, true, 'pressed again');
    press(1); assert.equal(d.sample(true), BTN.JUMP, 'A says yes in a menu'); d.clear(); assert.equal(d.sample(), 0, 'and is not a jump afterwards'); press(); d.sample(); press(1); assert.equal(d.sample(), BTN.JUMP, 'until it is pressed anew');
    press(0); assert.equal(d.sample(true), 0, 'B is no yes'); d.system(); press(); d.system(); press(0); assert.equal(d.system().back, true); assert.equal(d.sample(), BTN.JUMP, 'in the game both jump');
    press(2, 15); assert.equal(d.sample(), BTN.ACTION | BTN.RIGHT); focus = false; assert.equal(d.sample(), 0, 'another window is in front');
  } finally { for (const [k, v] of keep) if (v) Object.defineProperty(globalThis, k, v); else delete globalThis[k]; }
});

test('the camera keeps Flash in view, and a boss arena in the middle', () => {
  const w = world(), p = w.player, c = w.camera; for (let i = 0; i < 400; i++) { w.step(BTN.RIGHT | (i % 90 < 20 ? BTN.JUMP : 0)); const x = p.x - c.x, y = p.y - c.y; assert.ok(x > 150 && x < VIEW_W - 300, 'x ' + x); assert.ok(y > 80 && y < VIEW_H - 80, 'y ' + y); }
  c.lock = { x0: p.x - 450, x1: p.x + 450, y: c.y }; for (let i = 0; i < 200; i++) w.step(0); assert.equal(Math.round(c.x + VIEW_W / 2), Math.round((c.lock.x0 + c.lock.x1) / 2));
});

test('the intro shows two logos one after the other, and a press skips one of them', () => {
  const make = () => new Splash(['a', 'b']); let s = make(), n = 0; const full = [];
  while (!s.step(false) && n++ < 2000) { const now = s.leaving ? 'title' : s.logos[s.i]; if (s.amount === 1 && full.at(-1) !== now) full.push(now); if (s.t === 1 && !s.leaving) assert.ok(s.amount < 0.1, 'starts on black'); }
  assert.deepEqual(full, ['a', 'b']); assert.ok(s.leaving && n > 200 && n < 420, `lasts ${n} frames`);
  s = make(); s.step(true); assert.equal(s.i, 1); s.step(false); assert.equal(s.i, 1, 'one press skips one logo'); s.step(true); assert.ok(s.leaving);
});
