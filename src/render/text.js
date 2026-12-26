import { drawText, textWidth } from '../core/font.js';
export { textWidth };

/** Menus and the HUD are laid out on this grid, whatever part of the world is behind them. */
export const UI_W = 640, UI_H = 360;

const glyphs = new Map();
/** Cached bitmap text. Same options as core/font drawText. */
export function text(ctx, str, x, y, color = '#fff', { scale = 1, align = 0, shadow = null } = {}) {
  str = String(str).toUpperCase();
  x = Math.round(x - textWidth(str, scale) * align); y = Math.round(y);
  const pass = (sh, col) => {
    for (let i = 0; i < str.length; i++) {
      if (str[i] === ' ') continue;
      const k = `${str[i]}|${col}|${scale}|${sh}`;
      let g = glyphs.get(k);
      if (!g) {
        g = document.createElement('canvas'); g.width = 5 * scale + 2 * scale; g.height = 7 * scale + 2 * scale;
        drawText(g.getContext('2d'), str[i], scale, scale, sh ? col : col, { scale, shadow: sh ? col : null });
        if (glyphs.size > 3000) glyphs.clear();
        glyphs.set(k, g);
      }
      ctx.drawImage(g, x + i * 6 * scale - scale, y - scale);
    }
  };
  if (shadow) pass(1, shadow);
  pass(0, color);
}
