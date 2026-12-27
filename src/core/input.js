// Input is reduced to one bitmask per simulation frame. That is what makes
// recordings, replays and the headless bot possible: they all just feed masks.

import { padKind, menuButtons } from './hints.js';

export const BTN = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, JUMP: 16, ACTION: 32, OK: 64 }; // OK: Enter, a yes in menus only

/** Per-frame view of a mask, with edge detection. */
export class Pad {
  constructor() { this.now = 0; this.prev = 0; }
  feed(mask) { this.prev = this.now; this.now = mask | 0; }
  held(b) { return (this.now & b) !== 0; }
  pressed(b) { return (this.now & b) !== 0 && (this.prev & b) === 0; }
  released(b) { return (this.now & b) === 0 && (this.prev & b) !== 0; }
  get x() { return (this.held(BTN.RIGHT) ? 1 : 0) - (this.held(BTN.LEFT) ? 1 : 0); }
}

/** Run-length encode a list of masks: [[mask, frames], ...]. */
export function encodeInputs(masks) {
  const out = [];
  for (const m of masks) {
    const last = out[out.length - 1];
    if (last && last[0] === m) last[1]++;
    else out.push([m, 1]);
  }
  return out;
}

export function decodeInputs(rle) {
  const out = [];
  for (const [m, n] of rle) for (let i = 0; i < n; i++) out.push(m);
  return out;
}

const KEYMAP = {
  ArrowLeft: BTN.LEFT, KeyA: BTN.LEFT,
  ArrowRight: BTN.RIGHT, KeyD: BTN.RIGHT,
  ArrowUp: BTN.UP, KeyW: BTN.UP,
  ArrowDown: BTN.DOWN, KeyS: BTN.DOWN,
  Space: BTN.JUMP, KeyZ: BTN.JUMP, KeyK: BTN.JUMP, Enter: BTN.OK,
  KeyX: BTN.ACTION, KeyJ: BTN.ACTION, ShiftLeft: BTN.ACTION,
};

const FACE = 15, START = 16; // pad bits: four face buttons, then pause

/** Browser-side keyboard, gamepad and touch reader. */
export class DeviceInput {
  constructor(target = window) {
    this.keys = 0;
    this.latched = 0; // taps shorter than one frame still register
    this.enabled = true;
    this.touch = 0; // what the thumbs hold on a touch screen, see press()
    this.device = !globalThis.ftr && globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keys'; // what the player touched last: 'keys', 'touch', or the kind of pad
    this.hush = 0; this.before = 0; this.upTap = 0; // Up jumps too: a press holds jump for a few frames
    target.addEventListener('keydown', (e) => {
      if (!isTyping(e)) this.device = 'keys';
      const b = KEYMAP[e.code];
      if (!b || !this.enabled || isTyping(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (e.repeat && b & (BTN.JUMP | BTN.ACTION)) return; // still held from the menu, so it must not make Flash jump
      this.keys |= b;
      this.latched |= b;
      if (b === BTN.UP && !e.repeat) this.upTap = 14;
    });
    target.addEventListener('keyup', (e) => {
      if (e.key === 'Meta') this.keys = 0; // a Mac sends no keyup for keys let go while Command is down
      const b = KEYMAP[e.code];
      if (b) this.keys &= ~b;
    });
    target.addEventListener('blur', () => { this.keys = 0; this.latched = 0; });
    for (const t of ['pointerdown', 'pointermove']) target.addEventListener(t, (e) => { if (e.pointerType === 'touch') this.device = 'touch'; else if (this.device === 'touch') this.device = 'keys'; }, { capture: true, passive: true });
  }
  /** The controls on the screen say what is held now. */
  press(mask) { this.latched |= mask & ~this.touch; this.touch = mask; }

  /** Every pad at once: stick and d-pad as a mask, face buttons and pause as bits. */
  readPads() {
    let dirs = 0, bits = 0;
    if (!document.hasFocus()) return { dirs, bits }; // a window in the background must not react
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, b = (i) => p.buttons[i]?.pressed;
      let d = 0, f = 0;
      if (ax < -0.35 || b(14)) d |= BTN.LEFT;
      if (ax > 0.35 || b(15)) d |= BTN.RIGHT;
      if (ay < -0.5 || b(12)) d |= BTN.UP;
      if (ay > 0.5 || b(13)) d |= BTN.DOWN;
      for (let i = 0; i < 4; i++) if (b(i)) f |= 1 << i;
      if (b(9)) f |= START;
      if (d || f) this.device = padKind(p.id);
      dirs |= d; bits |= f;
    }
    this.hush &= bits; // let go, so it counts again
    return { dirs, bits: bits & ~this.hush };
  }

  /** Buttons that act on the game instead of on Flash. True only on the frame they go down. */
  system() {
    const { bits } = this.readPads(), down = bits & ~this.before; this.before = bits;
    return { start: !!(down & START), back: !!(down & (1 << menuButtons(this.device).back)) };
  }

  /** Mask for the next simulation frame. In a menu only one face button means yes. */
  sample(menu = false) {
    if (!this.enabled) return 0;
    const { dirs, bits } = this.readPads(); let m = this.keys | this.latched | dirs | this.touch;
    if (menu) { if (bits & (1 << menuButtons(this.device).ok)) m |= BTN.JUMP; } else { if (bits & 3) m |= BTN.JUMP; if (bits & 12) m |= BTN.ACTION; }
    if (m & BTN.OK) { if (menu) m |= BTN.JUMP; m &= ~BTN.OK; } // Enter says yes in menus and does nothing in the game
    if (menu) this.upTap = 0; else if (this.upTap > 0) { m |= BTN.JUMP; this.upTap--; }
    this.latched = 0;
    return m;
  }

  /** Forget what is held now. Pad buttons count again after they are let go. */
  clear() { this.keys = 0; this.latched = 0; this.touch = 0; this.upTap = 0; this.hush = FACE | START; }
}

export function isTyping(e) {
  const t = e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
