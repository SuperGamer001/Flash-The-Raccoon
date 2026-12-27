// The controls on a touch screen: a stick for the left thumb, A and B for the right one, and
// a pause button. They only show up while a level is played with fingers. In menus you tap.

import { BTN } from '../core/input.js';
import { STICK, SIZE, stickMask, follow, nearest, layout } from '../core/touch.js';
import { text } from './text.js';

const PX = 2; // one pixel of these drawings on the screen, like the pixels of the game
const INK = '#141030', RIM = '#9af4ff', LIT = '#ffe81a';

/** A round button in square pixels, n of them across. */
function disc(ctx, n, fill, rim, shade) {
  const r = n / 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x + 0.5 - r, y + 0.5 - r); if (d > r) continue; ctx.fillStyle = d > r - 2 ? rim : y > n * 0.72 && d > r - 5 ? shade : fill; ctx.fillRect(x, y, 1, 1); }
}
const ART = {
  stick(ctx, n, mask) {
    disc(ctx, n, '#14103066', '#9af4ff88', '#14103066'); const m = n / 2, far = m - 5, L = 6; // arrows that point outward, L pixels long
    for (const [b, dx, dy] of [[BTN.LEFT, -1, 0], [BTN.RIGHT, 1, 0], [BTN.UP, 0, -1], [BTN.DOWN, 0, 1]]) { ctx.fillStyle = mask & b ? LIT : '#9af4ffaa'; for (let i = 0; i < L; i++) { const at = far - i, x = m + dx * at - (dx > 0 ? 1 : 0), y = m + dy * at - (dy > 0 ? 1 : 0); if (dx) ctx.fillRect(x, m - 1 - i, 1, 2 + i * 2); else ctx.fillRect(m - 1 - i, y, 2 + i * 2, 1); } }
  },
  knob(ctx, n, on) { disc(ctx, n, on ? '#22d3eedd' : '#22d3ee88', on ? '#ffffff' : RIM, '#0c8ca6cc'); },
  a(ctx, n, on) { disc(ctx, n, on ? LIT : '#141030a0', on ? '#ffffff' : LIT, on ? '#d8a800' : '#0b0818c0'); text(ctx, 'A', n / 2 + 1, n / 2 - 13, on ? INK : LIT, { align: 0.5, scale: 2 }); text(ctx, 'JUMP', n / 2 + 0.5, n / 2 + 5, on ? INK : '#ffffff', { align: 0.5 }); },
  b(ctx, n, on) { disc(ctx, n, on ? '#22d3ee' : '#141030a0', on ? '#ffffff' : '#22d3ee', on ? '#0c8ca6' : '#0b0818c0'); text(ctx, 'B', n / 2 + 1, n / 2 - 12, on ? INK : '#22d3ee', { align: 0.5, scale: 2 }); text(ctx, 'HIT', n / 2 + 0.5, n / 2 + 5, on ? INK : '#ffffff', { align: 0.5 }); },
  pause(ctx, n, on) { disc(ctx, n, on ? RIM : '#141030a0', RIM, on ? RIM : '#0b0818c0'); ctx.fillStyle = on ? INK : '#ffffff'; const m = n / 2; ctx.fillRect(m - 4, m - 4, 3, 8); ctx.fillRect(m + 1, m - 4, 3, 8); },
};

export class TouchPad {
  /** box: an empty element over the whole window. onPause: the pause button was pressed. */
  constructor(box, input, onPause) {
    this.box = box; this.input = input; this.on = false; this.thumb = null; this.fingers = new Map(); this.shown = {}; this.at = null;
    const make = (cls) => { const d = document.createElement('div'); d.className = cls; box.append(d); return d; }, part = (name, size) => { const c = document.createElement('canvas'); c.width = c.height = 2 * Math.round(size / PX / 2); c.className = 'part'; box.append(c); return c; };
    this.left = make('left'); this.right = make('right'); this.parts = { stick: part('stick', SIZE.stick), knob: part('knob', 60), a: part('a', SIZE.a), b: part('b', SIZE.b), pause: part('pause', SIZE.pause) }; this.parts.pause.classList.add('press');
    this.hint = document.createElement('canvas'); this.hint.width = 200; this.hint.height = 24; this.hint.className = 'hint'; box.append(this.hint); ['TURN YOUR PHONE SIDEWAYS', 'FOR A BIGGER PICTURE'].forEach((l, i) => text(this.hint.getContext('2d'), l, 100, 2 + i * 12, '#b3add9', { align: 0.5 }));
    const listen = (el, down, move, up) => { el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } down(e); }); if (move) el.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up); };
    const steer = (e) => { const t = this.thumb; if (t?.id !== e.pointerId) return; t.mid = follow(t.mid, e.clientX, e.clientY); t.x = e.clientX; t.y = e.clientY; this.tell(); };
    listen(this.left, (e) => { if (this.thumb) return; this.thumb = { id: e.pointerId, mid: this.reach(e.clientX, e.clientY), x: e.clientX, y: e.clientY }; steer(e); }, steer, (e) => { if (this.thumb?.id !== e.pointerId) return; this.thumb = null; this.tell(); });
    const press = (e) => { this.fingers.set(e.pointerId, nearest(this.at, e.clientX, e.clientY)); this.tell(); };
    listen(this.right, press, (e) => { if (this.fingers.has(e.pointerId)) press(e); }, (e) => { this.fingers.delete(e.pointerId); this.tell(); });
    listen(this.parts.pause, () => this.paint('pause', true), null, (e) => { this.paint('pause', false); if (e.type === 'pointerup') onPause(); });
    box.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); box.addEventListener('contextmenu', (e) => e.preventDefault()); // no magnifier, no menu
  }
  /** The stick starts under the thumb, but stays whole on the screen. */
  reach(x, y) { const r = (SIZE.stick / 2) * this.at.k * 0.8; return [Math.max(r, x), Math.min(innerHeight - r, y)]; }

  /** Everything that is held, for the game. A tap that is over before the next frame still counts. */
  tell() {
    const t = this.thumb; let m = t ? stickMask(t.x - t.mid[0], t.y - t.mid[1]) : 0; for (const b of this.fingers.values()) m |= b;
    this.input.press(m); this.draw(m);
  }
  draw(m) {
    const t = this.thumb, [x, y] = t?.mid ?? this.at.stick, dx = t ? t.x - x : 0, dy = t ? t.y - y : 0, d = Math.min(1, STICK / (Math.hypot(dx, dy) || 1));
    this.place('stick', x, y); this.place('knob', x + dx * d, y + dy * d); this.paint('stick', m & 15); this.paint('knob', !!t); this.paint('a', !!(m & BTN.JUMP)); this.paint('b', !!(m & BTN.ACTION));
  }
  place(name, x, y) { const c = this.parts[name], k = this.at.k; c.style.width = c.style.height = c.width * PX * k + 'px'; c.style.transform = `translate(${Math.round(x - (c.width * PX * k) / 2)}px, ${Math.round(y - (c.height * PX * k) / 2)}px)`; }
  paint(name, how) { if (this.shown[name] === how) return; this.shown[name] = how; const c = this.parts[name], ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height); ART[name](ctx, c.width, how); }

  /** After the window or the picture in it has changed. */
  fit(pic) {
    const css = getComputedStyle(document.documentElement), px = (v) => parseFloat(css.getPropertyValue(v)) || 0; this.at = layout(innerWidth, innerHeight, pic, { left: px('--safe-left'), right: px('--safe-right'), bottom: px('--safe-bottom') }); const { a, b, pause, zone, tall } = this.at;
    for (const el of [this.left, this.right]) el.style.top = zone + 'px'; this.release(); this.place('a', ...a); this.place('b', ...b); this.place('pause', ...pause); this.paint('pause', false); this.hint.style.top = pic.bottom + 28 + 'px'; this.box.classList.toggle('tall', tall);
  }
  release() { this.thumb = null; this.fingers.clear(); this.tell(); }
  /** Called for every picture. used: is this played with fingers? playing: is there something to steer? */
  show(used, playing) {
    const now = used ? (playing ? 'play' : 'menu') : ''; if (now === this.now) return; this.now = now; this.box.hidden = !used; this.box.classList.toggle('play', playing); this.release();
  }
}
