// Playing with thumbs: which way a stick points, which button a finger means, and where all
// of it goes on a screen. Only arithmetic in here; render/touch-pad.js draws and listens.

import { BTN } from './input.js';

export const STICK = 54, DEAD = 12; // px: how far the stick goes, and how far it has to go to count
export const SIZE = { stick: 132, a: 86, b: 72, pause: 44 }; // px across

/** The buttons a stick stands for when the thumb is dx, dy away from its middle. Down takes a clear push, because down makes a running Flash roll. */
export function stickMask(dx, dy) {
  const d = Math.hypot(dx, dy); if (d < DEAD) return 0; const x = dx / d, y = dy / d;
  return (x < -0.42 ? BTN.LEFT : x > 0.42 ? BTN.RIGHT : 0) | (y < -0.62 ? BTN.UP : y > 0.62 ? BTN.DOWN : 0);
}
/** Where the middle of the stick goes when the thumb is at x, y: it comes along once the thumb is past the edge, so turning around is always a short way. */
export function follow([cx, cy], x, y) { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); return d <= STICK ? [cx, cy] : [x - (dx / d) * STICK, y - (dy / d) * STICK]; }
/** The button a finger means: the nearer one. There is nothing to miss on that side of the screen. */
export const nearest = (at, x, y) => (Math.hypot(x - at.a[0], y - at.a[1]) - SIZE.a / 2 <= Math.hypot(x - at.b[0], y - at.b[1]) - SIZE.b / 2 ? BTN.JUMP : BTN.ACTION);

/**
 * Where everything goes. w, h: the window. pic: left, right and bottom edge of the game's picture.
 * safe: what the phone keeps for itself at the left, right and bottom. Upright, the controls are
 * below the picture; sideways, they lie over its lower corners. k: how large they are.
 */
export function layout(w, h, pic, safe = { left: 0, right: 0, bottom: 0 }) {
  const tall = h > w, k = Math.max(0.74, Math.min(1.3, Math.min(w, h) / 390)), low = h - Math.max(8, safe.bottom);
  if (tall) {
    const top = pic.bottom + 8, y = Math.max(top + (SIZE.stick / 2 + 50) * k, low - 168 * k);
    return { tall, k, zone: top + SIZE.pause * k, stick: [Math.max(w * 0.26, (SIZE.stick / 2 + 8) * k), y], a: [w - 62 * k, y - 26 * k], b: [w - 150 * k, y + 22 * k], pause: [w - (SIZE.pause / 2 + 12) * k, top + (SIZE.pause / 2) * k] };
  }
  const bar = w - pic.right, wide = bar >= (SIZE.pause + 12) * k, right = Math.max(10, Math.min(safe.right, 30));
  return {
    tall, k, zone: h * 0.24, stick: [Math.max(safe.left * 0.6, 10) + (SIZE.stick / 2 + 8) * k, low - (SIZE.stick / 2 + 12) * k], a: [w - right - (SIZE.a / 2 + 12) * k, low - (SIZE.a / 2 + 44) * k], b: [w - right - (SIZE.a + SIZE.b / 2 + 26) * k, low - (SIZE.b / 2 + 12) * k],
    pause: wide ? [w - Math.max(bar / 2, (SIZE.pause / 2 + 12) * k), (SIZE.pause / 2 + 12) * k] : [w - (SIZE.pause / 2 + 8) * k, h * 0.17 + (SIZE.pause / 2) * k], // beside the picture, or below the score
  };
}
