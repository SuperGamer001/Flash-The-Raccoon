// The studio logos shown when the game starts: pixel art on black, one at a time. They
// arrive and leave as a pixel dissolve, and the last one gives way to the title.

import { interlinked, pkGames } from './logos.js';
import { bayer } from '../core/pixels.js';
import { UI_W, UI_H } from './text.js';

const FADE = 26, HOLD = 100, LAST = 2 * FADE + HOLD, STEPS = 16; // frames, at 60 per second
const PX = 2; // one logo pixel covers this many HUD pixels

export class Splash {
  constructor(logos = [interlinked(), pkGames()]) { this.logos = logos; this.i = 0; this.t = 0; this.stages = new Map(); }

  /** The logos are over and the title is showing through. */
  get leaving() { return this.i >= this.logos.length; }

  /** Advance one frame. Returns true when nothing is left to show. */
  step(skip) {
    if (!this.leaving && (skip || this.t >= LAST)) { this.i++; this.t = 0; }
    this.t++;
    return this.leaving && this.t >= FADE;
  }

  /** How much of the current picture is there, 0 to 1: the logo, or the black over the title. */
  get amount() { const t = this.t, k = this.leaving ? 1 - t / FADE : Math.min(t / FADE, (LAST - t) / FADE); return Math.max(0, Math.min(1, k)); }

  draw(ctx) {
    const s = Math.round(this.amount * STEPS), on = (x, y) => bayer(x, y) * STEPS < s;
    if (this.leaving) { // black, thinning out
      const k = 'black' + s; let c = this.stages.get(k);
      if (!c) { c = document.createElement('canvas'); c.width = c.height = 4 * PX; const q = c.getContext('2d'); q.fillStyle = '#000'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (on(x, y)) q.fillRect(x * PX, y * PX, PX, PX); this.stages.set(k, c); }
      ctx.fillStyle = ctx.createPattern(c, 'repeat'); ctx.fillRect(0, 0, UI_W, UI_H); return;
    }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, UI_W, UI_H);
    const b = this.logos[this.i], k = this.i + '|' + s; let c = this.stages.get(k);
    if (!c) {
      const img = new ImageData(b.w, b.h), out = new Uint32Array(img.data.buffer); b.u32.forEach((v, n) => { if (on(n % b.w, (n / b.w) | 0)) out[n] = v; });
      c = document.createElement('canvas'); c.width = b.w; c.height = b.h; c.getContext('2d').putImageData(img, 0, 0); this.stages.set(k, c);
    }
    ctx.drawImage(c, Math.round((UI_W - b.w * PX) / 2), Math.round((UI_H - b.h * PX) / 2), b.w * PX, b.h * PX);
  }
}
