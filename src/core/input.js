// Input is reduced to one bitmask per simulation frame. That is what makes
// recordings, replays and the headless bot possible: they all just feed masks.

export const BTN = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, JUMP: 16, ACTION: 32 };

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
  Space: BTN.JUMP, KeyZ: BTN.JUMP, KeyK: BTN.JUMP, Enter: BTN.JUMP,
  KeyX: BTN.ACTION, KeyJ: BTN.ACTION, ShiftLeft: BTN.ACTION,
};

/** Browser-side keyboard + gamepad reader. */
export class DeviceInput {
  constructor(target = window) {
    this.keys = 0;
    this.latched = 0; // taps shorter than one frame still register
    this.enabled = true;
    target.addEventListener('keydown', (e) => {
      const b = KEYMAP[e.code];
      if (!b || !this.enabled || isTyping(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys |= b;
      this.latched |= b;
      e.preventDefault();
    });
    target.addEventListener('keyup', (e) => {
      const b = KEYMAP[e.code];
      if (b) this.keys &= ~b;
    });
    target.addEventListener('blur', () => { this.keys = 0; this.latched = 0; });
  }

  gamepad() {
    let m = 0;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, b = (i) => p.buttons[i]?.pressed;
      if (ax < -0.35 || b(14)) m |= BTN.LEFT;
      if (ax > 0.35 || b(15)) m |= BTN.RIGHT;
      if (ay < -0.5 || b(12)) m |= BTN.UP;
      if (ay > 0.5 || b(13)) m |= BTN.DOWN;
      if (b(0) || b(1)) m |= BTN.JUMP;
      if (b(2) || b(3)) m |= BTN.ACTION;
    }
    return m;
  }

  /** Mask for the next simulation frame. */
  sample() {
    if (!this.enabled) return 0;
    const m = this.keys | this.latched | this.gamepad();
    this.latched = 0;
    return m;
  }

  clear() { this.keys = 0; this.latched = 0; }
}

export function isTyping(e) {
  const t = e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
