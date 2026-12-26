import { approach, clamp, lerp } from '../core/math.js';

/** How much of the world is on screen, in world pixels. Menus and the HUD have their own grid, see render/text.js. */
export const VIEW_W = 960, VIEW_H = 540;
const FEET = 0.1; // Flash stands this far below the middle of the screen, or above it when gravity is turned over

/** Momentum-aware camera. x, y is the top-left corner of the view. */
export class Camera {
  constructor(bounds) { this.bounds = bounds; this.x = 0; this.y = 0; this.px = 0; this.py = 0; this.ahead = 0; this.look = 0; this.lag = 0; this.shakeT = 0; this.lock = null; this.fy = 0; this.side = 1; }

  snap(p) {
    this.ahead = 0; this.look = 0; this.lag = 0; this.fy = p.y; this.side = p.grav;
    this.x = p.x - VIEW_W / 2; this.y = p.y - VIEW_H * (0.5 + FEET * this.side);
    this.clamp(); this.px = this.x; this.py = this.y;
  }

  update(p) {
    this.px = this.x; this.py = this.y;
    if (this.shakeT > 0) this.shakeT--;
    if (p.mode === 'dead') return;
    const vx = p.x - p.px, vy = p.y - p.py;
    this.ahead = lerp(this.ahead, clamp(vx * 15, -195, 195), 0.045);
    const still = p.grounded && Math.abs(p.gsp) < 0.2;
    const wantLook = still && p.lookUp > 40 ? -125 : still && p.lookUp < -40 ? 135 : 0;
    this.look = approach(this.look, wantLook, 4);

    this.side = approach(this.side, p.grav, 0.045);
    const feetY = p.y + (p.hr - p.P.bodyHeight) * p.grav; // curling into a ball must not bob the view
    const attached = p.grounded || p.mode === 'grind' || p.mode === 'held';
    if (attached) this.fy = approach(this.fy, feetY, Math.max(5, Math.abs(vy) + 3));
    else this.fy = p.grav > 0 ? clamp(this.fy, feetY - 64, feetY + 82) : clamp(this.fy, feetY - 82, feetY + 64);

    let tx = p.x + this.ahead - VIEW_W / 2, ty = this.fy + this.look - VIEW_H * (0.5 + FEET * this.side);
    if (this.lock?.on) tx = p.x - VIEW_W / 2 + clamp((this.lock.on.x - p.x) * 0.45, -260, 260); // keep a boss in view
    if (this.lock) { const { x0, x1 } = this.lock; tx = x1 - x0 < VIEW_W ? (x0 + x1 - VIEW_W) / 2 : clamp(tx, x0, x1 - VIEW_W); if (this.lock.y != null) ty = this.lock.y; }
    let sx = 28, sy = 28;
    if (this.lag > 0) { this.lag--; sx = 8; }
    if (this.lock) { sx = 7; sy = 5; }
    this.x = approach(this.x, tx, Math.max(sx, 0)); this.y = approach(this.y, ty, sy);
    this.clamp();
  }

  /** Flash went through a portal: move along with him, so he stays where he was on the screen. */
  jump(dx, dy) { this.x += dx; this.y += dy; this.fy += dy; this.clamp(); this.px = this.x; this.py = this.y; }

  clamp() {
    const b = this.bounds;
    if (!b) return;
    this.x = clamp(this.x, b.x0, Math.max(b.x0, b.x1 - VIEW_W));
    this.y = clamp(this.y, b.y0, Math.max(b.y0, b.y1 - VIEW_H));
  }

  get cx() { return this.x + VIEW_W / 2; }
  get cy() { return this.y + VIEW_H / 2; }
}
