// Paints terrain and loops ahead of the camera, off the main thread. It runs the same
// code as the main thread, so a piece painted here or there is identical.
import { preparePieces, paintChunk, paintLoop } from './terrain.js';

let gen = -1, level, themes, pieces;
const bitmap = (b) => createImageBitmap(new ImageData(b.data, b.w, b.h));

onmessage = async ({ data: m }) => {
  if (m.level) { ({ gen, level, themes } = m); pieces = preparePieces(level); return; }
  if (m.gen !== gen) return; // asked for before the level changed
  if (m.loop != null) { const p = paintLoop(level, level.loops[m.loop], themes), back = await bitmap(p.back), front = await bitmap(p.front); postMessage({ gen: m.gen, loop: m.loop, back, front, R: p.R }, [back, front]); return; }
  const buf = paintChunk(m.heal ? { ...level, relief: m.heal } : level, pieces, themes, m.cx, m.cy), img = buf && (await bitmap(buf));
  postMessage({ gen: m.gen, cx: m.cx, cy: m.cy, heal: m.heal, img }, img ? [img] : []);
};
