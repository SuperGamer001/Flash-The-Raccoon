// 5x7 bitmap font. Each glyph is 7 rows of 5 bits, written as base-32 digits.
const G = {
  A: 'eihvhhh', B: 'uhhuhhu', C: 'ehgggHe', D: 'uhhhhhu', E: 'vggugGv', F: 'vggugGg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic',
  K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444',
  U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
  '.': '0000066', ',': '0000c48', ':': '0660660', '!': '4444404', '?': 'eh12404', '-': '000e000', '+': '044v440', '/': '01248g0', '%': 'op248j3',
  "'": '4480000', '"': 'aa00000', '(': '2488842', ')': '8422248', '<': '248g842', '>': '8421248', '=': '00v0v00', '*': '0alela0', '#': 'aavavaa',
  '&': 'ci8kiid', '_': '000000v', '[': 'e88888e', ']': 'e22222e', '|': '4444444', '\\': '0g84210', ' ': '0000000',
};
const rows = {};
for (const [k, s] of Object.entries(G)) rows[k] = [...s.toLowerCase()].map((c) => parseInt(c, 32));

export const textWidth = (s, scale = 1) => (s.length ? s.length * 6 - 1 : 0) * scale;

/** Calls plot(x, y) for each lit pixel. */
export function eachPixel(str, plot) {
  let ox = 0;
  for (const ch of String(str).toUpperCase()) {
    const g = rows[ch] ?? rows['?'];
    for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (g[y] & (16 >> x)) plot(ox + x, y);
    ox += 6;
  }
}

/** Draw on a 2D context. Options: scale, align (0 left, .5 centre, 1 right), shadow colour. */
export function drawText(ctx, str, x, y, color = '#fff', { scale = 1, align = 0, shadow = null } = {}) {
  str = String(str);
  x = Math.round(x - textWidth(str, scale) * align); y = Math.round(y);
  if (shadow) {
    ctx.fillStyle = shadow;
    eachPixel(str, (px, py) => { ctx.fillRect(x + px * scale - scale, y + py * scale, scale * 3, scale); ctx.fillRect(x + px * scale, y + py * scale - scale, scale, scale * 3); });
  }
  ctx.fillStyle = color;
  eachPixel(str, (px, py) => ctx.fillRect(x + px * scale, y + py * scale, scale, scale));
}

export function plotText(buf, str, x, y, color, scale = 1) {
  eachPixel(str, (px, py) => buf.rect(x + px * scale, y + py * scale, scale, scale, color));
}
