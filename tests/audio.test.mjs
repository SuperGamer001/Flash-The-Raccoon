// Songs and sounds are data, so they can be checked without speakers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RATE, renderSong, renderSound, validateMusic, validateSounds } from '../src/audio/synth.js';
import { Audio } from '../src/audio/audio.js';
import { formatMusic, formatSounds } from '../src/tools/format.js';

const root = new URL('../', import.meta.url), json = (p) => JSON.parse(fs.readFileSync(new URL(p, root)));
const music = json('data/music.json'), sounds = json('data/sounds.json');
const peak = (a) => { let m = 0; for (const v of a) { if (!Number.isFinite(v)) return NaN; m = Math.max(m, Math.abs(v)); } return m; };

test('songs and sounds pass their checks and survive saving', () => {
  assert.deepEqual(validateMusic(music), []); assert.deepEqual(validateSounds(sounds), []);
  assert.deepEqual(JSON.parse(formatMusic(music)), music); assert.deepEqual(JSON.parse(formatSounds(sounds)), sounds);
  const bad = structuredClone(music); bad.haven.voices.lead = 'kazoo'; assert.ok(validateMusic(bad).length);
});

test('every sound is audible and does not clip', () => {
  for (const [name, def] of Object.entries(sounds)) { const p = peak(renderSound(def)); assert.ok(p > 0.02 && p <= 1, `${name} peaks at ${p}`); }
});

test('a song renders, loops inside its own length and does not clip', () => {
  const s = renderSong(music, 'dawn');
  assert.ok(peak(s.L) > 0.1 && peak(s.L) <= 1 && peak(s.R) <= 1); assert.equal(s.L.length, s.R.length);
  assert.ok(s.loopStart >= 0 && s.loopEnd > s.loopStart + 20 && s.loopEnd <= s.L.length / RATE + 0.01);
});

test('every sound the code asks for exists, and every sound is used', () => {
  const files = ['src/main.js', ...['game', 'render', 'audio'].flatMap((d) => fs.readdirSync(new URL(`src/${d}`, root)).map((f) => `src/${d}/${f}`))], text = files.map((f) => fs.readFileSync(new URL(f, root), 'utf8')).join('\n');
  const asked = new Set([...text.matchAll(/(?:\.sound|audio\.play)\('([a-z_]+)'/g), ...text.matchAll(/snd: '([a-z_]+)'/g), ...text.matchAll(/loop\('([a-z_]+)'/g)].map((m) => m[1]));
  for (const n of asked) assert.ok(sounds[n] ?? sounds['loop_' + n], `${n} is played but is not in data/sounds.json`);
  for (const n of Object.keys(sounds)) assert.ok(new RegExp(`['"\`]${n.replace('loop_', '(loop_)?')}['"\`]|\\b${n.replace('loop_', '')}\\b`).test(text), `${n} is never played`);
  for (const l of json('data/campaign.json').levels) for (const s of Audio.songsIn(json('data/levels/' + l))) assert.ok(music[s], `${l} wants song ${s}`);
});
