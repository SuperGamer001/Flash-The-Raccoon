// Renders songs and sounds off the main thread, so the game never waits for them.
import { renderSong, renderSound } from './synth.js';

onmessage = ({ data: m }) => {
  if (m.song) { const s = renderSong(m.music, m.song); postMessage({ id: m.id, ...s }, [s.L.buffer, s.R.buffer]); return; }
  const out = {}; for (const [k, d] of Object.entries(m.sounds)) out[k] = renderSound(d);
  postMessage({ id: m.id, sounds: out }, Object.values(out).map((x) => x.buffer));
};
