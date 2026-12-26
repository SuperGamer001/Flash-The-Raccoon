// The game's sound chip. Turns data/music.json and data/sounds.json into samples.
// Plain arithmetic, no Web Audio: the game runs it in a worker, and the command line
// runs the same code to write WAV files.

export const RATE = 44100;
const TAU = Math.PI * 2;
const NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const noise = (() => { let s = 22222; return () => { s = (Math.imul(s, 196314165) + 907633515) | 0; return s / 2147483648; }; })();

/** "f#5" -> 78 */
export function midi(name) { const m = /^([a-g])([#b]*)(\d)$/.exec(name); if (!m) return null; return 12 + m[3] * 12 + NOTES[m[1]] + [...m[2]].reduce((a, c) => a + (c === '#' ? 1 : -1), 0); }
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

const QUALITY = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 6: [0, 4, 7, 9], dim: [0, 3, 6], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14] };
/** "Gm7", "D/F#" -> { root, bass, tones } as semitones above C, or null. */
export function chord(s) {
  const m = /^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G])([#b]?))?$/.exec(s); if (!m || !QUALITY[m[3]]) return null;
  const pc = (n, a) => (NOTES[n.toLowerCase()] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + 12) % 12, root = pc(m[1], m[2]);
  return { root, bass: m[4] ? pc(m[4], m[5]) : root, tones: QUALITY[m[3]] };
}

// ---------------------------------------------------------------- voices

/** Instruments. a d s r: envelope. cut, cutEnv, cutD: low-pass and how it opens. echo, room: sends. */
export const INSTRUMENTS = {
  lead: { wave: 'pulse', duty: 0.27, unison: 2, detune: 9, a: 0.006, d: 0.18, s: 0.72, r: 0.09, cut: 3400, cutEnv: 0.9, cutD: 0.12, vib: 14, gain: 0.17, echo: 0.3, room: 0.16 },
  saw: { wave: 'saw', unison: 3, detune: 12, a: 0.008, d: 0.22, s: 0.75, r: 0.1, cut: 3000, cutEnv: 1.1, cutD: 0.16, vib: 12, gain: 0.13, echo: 0.24, room: 0.18 },
  flute: { wave: 'tri', unison: 1, detune: 0, a: 0.03, d: 0.3, s: 0.8, r: 0.12, cut: 5200, vib: 18, breath: 0.05, gain: 0.26, echo: 0.3, room: 0.26 },
  bell: { wave: 'fm', ratio: 3.01, index: 1.9, a: 0.002, d: 0.5, s: 0, r: 0.35, gain: 0.17, echo: 0.34, room: 0.3 },
  pluck: { wave: 'saw', unison: 2, detune: 7, a: 0.002, d: 0.13, s: 0.05, r: 0.07, cut: 900, cutEnv: 4, cutD: 0.07, gain: 0.13, echo: 0.26, room: 0.12 },
  chip: { wave: 'pulse', duty: 0.5, unison: 1, detune: 0, a: 0.002, d: 0.09, s: 0.12, r: 0.04, cut: 6500, gain: 0.075, echo: 0.3, room: 0.08 },
  keys: { wave: 'fm', ratio: 1, index: 1.1, a: 0.003, d: 0.34, s: 0.3, r: 0.12, gain: 0.13, echo: 0.08, room: 0.16 },
  pad: { wave: 'saw', unison: 3, detune: 14, a: 0.22, d: 1, s: 0.85, r: 0.5, cut: 1150, gain: 0.055, room: 0.3, spread: 0.8 },
  brass: { wave: 'saw', unison: 2, detune: 10, a: 0.03, d: 0.2, s: 0.7, r: 0.09, cut: 1200, cutEnv: 2.2, cutD: 0.14, gain: 0.12, room: 0.2 },
  bass: { wave: 'pulse', duty: 0.42, unison: 1, detune: 0, a: 0.003, d: 0.16, s: 0.55, r: 0.04, cut: 520, cutEnv: 2.6, cutD: 0.07, sub: 0.7, gain: 0.25 },
  growl: { wave: 'saw', unison: 2, detune: 16, a: 0.003, d: 0.14, s: 0.6, r: 0.04, cut: 620, cutEnv: 3.4, cutD: 0.06, sub: 0.6, gain: 0.21 },
};

function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }

/** Add one note to a stereo bus. Times in seconds. */
function play(bus, at, len, freq, I, vel = 1, pan = 0) {
  const n0 = Math.round(at * RATE), n = Math.min(bus.n - n0, Math.round((len + I.r) * RATE)); if (n <= 0 || n0 < 0) return;
  const uni = I.unison ?? 1, gate = len * RATE, rel = I.r * RATE, att = Math.max(1, I.a * RATE), dk = Math.exp(-1 / (I.d * RATE)), g0 = (I.gain * vel) / Math.sqrt(uni);
  for (let u = 0; u < uni; u++) {
    const off = uni > 1 ? (u / (uni - 1)) * 2 - 1 : 0, f = freq * 2 ** ((off * (I.detune ?? 0)) / 1200), p = Math.max(-1, Math.min(1, pan + off * (I.spread ?? 0.35)));
    const gl = g0 * Math.cos(((p + 1) * Math.PI) / 4) * 1.414, gr = g0 * Math.sin(((p + 1) * Math.PI) / 4) * 1.414, duty = I.duty ?? 0.5;
    let ph = (u * 0.37 + 0.11) % 1, ph2 = 0, sp = 0, env = 1, i1 = 0, i2 = 0, G = 0, vib = 1; const filt = !!I.cut;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) {
        const t = i / RATE;
        if (I.vib && t > 0.16) vib = 2 ** ((Math.sin(TAU * 5.4 * t) * I.vib * Math.min(1, (t - 0.16) * 4)) / 1200);
        if (filt) { const fc = Math.min(16000, (I.cut * (1 + (I.cutEnv ?? 0) * Math.exp(-t / (I.cutD ?? 0.1))) * (0.6 + 0.4 * vel))); G = Math.tan((Math.PI * fc) / RATE); }
      }
      env *= dk;
      let e = i < att ? i / att : I.s + (1 - I.s) * env; if (i > gate) { const q = 1 - (i - gate) / rel; e *= q > 0 ? q * q : 0; }
      const dt = (f * vib) / RATE; ph += dt; if (ph >= 1) ph -= 1;
      let s;
      switch (I.wave) {
        case 'saw': s = 2 * ph - 1 - blep(ph, dt); break;
        case 'pulse': { let q = ph + 1 - duty; if (q >= 1) q -= 1; s = (ph < duty ? 1 : -1) + blep(ph, dt) - blep(q, dt) + 1 - 2 * duty; break; }
        case 'fm': ph2 += dt * I.ratio; if (ph2 >= 1) ph2 -= Math.floor(ph2); s = Math.sin(TAU * ph + I.index * (0.25 + 0.75 * env) * Math.sin(TAU * ph2)) * 1.2; break;
        default: s = 4 * Math.abs(ph - 0.5) - 1;
      }
      if (I.breath) s += noise() * I.breath;
      if (filt) { const v = (s - i2 - (G + 1.1) * i1) / (1 + G * (G + 1.1)), a = G * v + i1; i1 = G * v + a; const b = G * a + i2; i2 = G * a + b; s = b; }
      if (I.sub) { sp += dt; if (sp >= 1) sp -= 1; s = s * 0.8 + Math.sin(TAU * sp) * I.sub; }
      s *= e; const k = n0 + i;
      bus.L[k] += s * gl; bus.R[k] += s * gr;
    }
  }
}

const bus = (n) => ({ n, L: new Float32Array(n), R: new Float32Array(n) });

const DRUMS = {
  kick: (b, k, v) => { let ph = 0; for (let i = 0; i < 0.26 * RATE && k + i < b.n; i++) { const t = i / RATE; ph += (46 + 130 * Math.exp(-t / 0.022) + 260 * Math.exp(-t / 0.004)) / RATE; const s = Math.tanh(Math.sin(TAU * ph) * 1.7) * Math.exp(-t / 0.095) * v * 0.62; b.L[k + i] += s; b.R[k + i] += s; } },
  snare: (b, k, v) => { let ph = 0, lp = 0; for (let i = 0; i < 0.24 * RATE && k + i < b.n; i++) { const t = i / RATE; ph += (185 + 90 * Math.exp(-t / 0.01)) / RATE; const w = noise(); lp += (w - lp) * 0.3; const s = (Math.sin(TAU * ph) * Math.exp(-t / 0.05) * 0.55 + (w - lp * 0.7) * Math.exp(-t / 0.075) * 0.5) * v * 0.55; b.L[k + i] += s; b.R[k + i] += s * 0.96; } },
  clap: (b, k, v) => { let bp = 0, lo = 0; for (let i = 0; i < 0.26 * RATE && k + i < b.n; i++) { const t = i / RATE, w = noise(); bp += (w - bp) * 0.42; lo += (bp - lo) * 0.1; const e = t < 0.03 ? Math.exp(-(t % 0.01) / 0.004) : Math.exp(-(t - 0.03) / 0.075), s = (bp - lo) * e * v * 0.6; b.L[k + i] += s * 0.9; b.R[k + i] += s; } },
  hat: (b, k, v) => hiss(b, k, v * 0.2, 0.026, 0.25), open: (b, k, v) => hiss(b, k, v * 0.17, 0.13, 0.25), crash: (b, k, v) => hiss(b, k, v * 0.26, 0.6, -0.2, 0.3), ride: (b, k, v) => hiss(b, k, v * 0.1, 0.09, -0.3),
  tom: (b, k, v) => { let ph = 0; for (let i = 0; i < 0.3 * RATE && k + i < b.n; i++) { const t = i / RATE; ph += (95 + 80 * Math.exp(-t / 0.05)) / RATE; const s = Math.sin(TAU * ph) * Math.exp(-t / 0.11) * v * 0.5; b.L[k + i] += s * 0.7; b.R[k + i] += s; } },
};
function hiss(b, k, v, d, pan, soft = 0) { let a = 0, c = 0; for (let i = 0; i < d * 5 * RATE && k + i < b.n; i++) { const w = noise(); a += (w - a) * 0.62; c += (a - c) * 0.62; const t = i / RATE, s = (w - a + (a - c) * soft) * Math.exp(-t / d) * v; b.L[k + i] += s * (1 - pan); b.R[k + i] += s * (1 + pan); } }

// ---------------------------------------------------------------- songs

/** "e5.4 r.2 g5.2" -> [[midi|null, length in 16ths], ...] */
export function melody(text) { return (text ?? '').split(/[\s|]+/).filter(Boolean).map((t) => { const [n, l] = t.split('.'); return [n === 'r' ? null : midi(n), +l]; }); }
const barsOf = (text) => (text ?? '').split('|').map((b) => b.trim().split(/\s+/).filter(Boolean));

/** Human-readable problems with a music file. */
export function validateMusic(music) {
  const out = [];
  for (const [name, s] of Object.entries(music)) {
    const src = { ...(music[s.base] ?? {}), ...s }, bad = (t) => out.push(`song "${name}": ${t}`);
    if (s.base && !music[s.base]) { bad(`builds on "${s.base}", which does not exist`); continue; }
    if (!(src.bpm > 40 && src.bpm < 260)) bad('needs a bpm between 40 and 260');
    for (const p of [...(src.intro ?? []), ...(src.order ?? [])]) if (!src.parts?.[p]) bad(`plays part "${p}", which does not exist`);
    if (!src.order?.length) bad('has no order');
    for (const [pn, p] of Object.entries(src.parts ?? {})) {
      const bars = barsOf(p.chords); if (bars.length !== p.bars) bad(`part ${pn} has ${bars.length} bars of chords, expected ${p.bars}`);
      for (const b of bars) for (const c of b) if (!chord(c)) bad(`part ${pn}: unknown chord "${c}"`);
      for (const voice of ['lead', 'second']) if (p[voice]) { let sum = 0; for (const [n, l] of melody(p[voice])) { if (n === null ? false : !Number.isFinite(n)) bad(`part ${pn}: unreadable note in ${voice}`); if (!(l > 0)) bad(`part ${pn}: a note without a length in ${voice}`); sum += l; } if (sum !== p.bars * 16) bad(`part ${pn}: ${voice} lasts ${sum / 16} bars, expected ${p.bars}`); }
      for (const [k, v] of Object.entries({ ...(p.drums ?? {}), ...(p.bass ? { bass: p.bass } : {}), ...(p.arp ? { arp: p.arp } : {}), ...(p.comp ? { comp: p.comp } : {}) })) if (v.length % 16) bad(`part ${pn}: the ${k} pattern has ${v.length} steps, expected a multiple of 16`);
      for (const [k, v] of Object.entries(p.voices ?? {})) if (!INSTRUMENTS[v]) bad(`part ${pn}: ${k} uses the unknown instrument "${v}"`);
    }
    for (const [k, v] of Object.entries(src.voices ?? {})) if (!INSTRUMENTS[v]) bad(`${k} uses the unknown instrument "${v}"`);
  }
  return out;
}

/** Render a whole song. Returns { L, R, rate, loopStart, loopEnd } with the loop points in seconds. */
export function renderSong(music, name) {
  const s = music[name].base ? { ...music[music[name].base], ...music[name] } : music[name], step = 60 / s.bpm / 4, bar = step * 16, up = s.transpose ?? 0;
  const seq = [...(s.intro ?? []), ...s.order], total = seq.reduce((a, p) => a + s.parts[p].bars, 0), introBars = (s.intro ?? []).reduce((a, p) => a + s.parts[p].bars, 0);
  const body = Math.round(total * bar * RATE), tail = Math.round(2.4 * RATE), n = body + tail;
  const front = bus(n), under = bus(n), echo = bus(n), room = bus(n), kicks = [], sw = (s.swing ?? 0) * step;
  const note = (b, at, len, m, inst, vel, pan) => { const I = INSTRUMENTS[inst], f = hz(m + up); play(b, at, len, f, I, vel, pan); if (I.echo) play(echo, at, len, f, { ...I, unison: 1 }, vel * I.echo, 0); if (I.room) play(room, at, len, f, { ...I, unison: 1 }, vel * I.room, 0); };
  let t0 = 0;
  seq.forEach((pn, si) => {
    const p = s.parts[pn], V = { lead: 'lead', second: 'chip', bass: 'bass', arp: 'pluck', comp: 'keys', pad: 'pad', ...s.voices, ...p.voices }, chords = barsOf(p.chords), lv = { lead: 1, second: 0.8, bass: 1, arp: 1, comp: 1, pad: 1, drums: 1, ...s.levels, ...p.levels };
    const when = (b, i) => t0 + b * bar + i * step + (i % 2 ? sw : 0);
    for (const [voice, pan] of [['lead', 0], ['second', -0.3]]) { let q = 0; for (const [m, l] of melody(p[voice])) { if (m != null) note(front, when(Math.floor(q / 16), q % 16), l * step * 0.93, m, V[voice], lv[voice] * (q % 16 === 0 ? 1 : 0.92), pan); q += l; } }
    for (let b = 0; b < p.bars; b++) {
      const cs = chords[b], at = (i) => chord(cs[Math.floor((i / 16) * cs.length)]), pat = (x, i) => x?.[(b * 16 + i) % x.length] ?? '.';
      if (p.pad) cs.forEach((c, k) => { const q = chord(c), len = 16 / cs.length; q.tones.forEach((o, j) => { let m = 48 + q.root + o; while (m > 67) m -= 12; while (m < 53) m += 12; note(under, when(b, k * len), len * step * 0.98, m, V.pad, lv.pad, (j % 2 ? 0.4 : -0.4)); }); });
      for (let i = 0; i < 16; i++) {
        const c = at(i), bs = pat(p.bass, i);
        if (bs !== '.' && bs !== '-') { let l = 1; while (i + l < 16 && pat(p.bass, i + l) === '-') l++; const low = 36 + c.bass > 43 ? 24 + c.bass : 36 + c.bass, m = low + { R: 0, r: 0, 8: 12, 5: 7, 3: c.tones[1], 7: 10, 4: 5, l: -1 }[bs]; note(under, when(b, i), l * step * 0.88, m, V.bass, lv.bass * (bs === 'r' ? 0.7 : 1), 0); }
        const a = pat(p.arp, i); if (a !== '.') { const k = parseInt(a, 36), T = c.tones, m = 60 + c.root + T[k % T.length] + 12 * Math.floor(k / T.length); note(under, when(b, i), step * 1.1, m > 88 ? m - 12 : m, V.arp, lv.arp * (i % 4 ? 0.8 : 1), i % 2 ? 0.45 : -0.45); }
        const x = pat(p.comp, i); if (x === 'x' || x === 'X') { let l = 1; while (i + l < 16 && pat(p.comp, i + l) === '-') l++; c.tones.forEach((o, j) => { let m = 60 + c.root + o; while (m > 74) m -= 12; note(under, when(b, i), l * step * 0.85, m, V.comp, lv.comp * (x === 'X' ? 1 : 0.8), (j - 1) * 0.3); }); }
        const D = b === p.bars - 1 && p.fill ? { ...p.drums, ...p.fill } : p.drums;
        for (const [d, line] of Object.entries(D ?? {})) { const v = line[(b * 16 + i) % line.length]; if (v === '.') continue; const k = Math.round(when(b, i) * RATE); DRUMS[d](front, k, lv.drums * (v === 'X' ? 1 : v === 'o' ? 0.45 : 0.8)); if (d === 'kick') kicks.push(k); if (d === 'snare' || d === 'clap') DRUMS[d](room, k, 0.12); }
        if (b === 0 && i === 0 && (p.crash ?? si > 0)) DRUMS.crash(front, Math.round(when(0, 0) * RATE), 0.9);
      }
    }
    t0 += p.bars * bar;
  });

  // the kick makes room for itself
  const duck = s.duck ?? 0.4; for (const k of kicks) for (let i = 0; i < 0.3 * RATE && k + i < n; i++) { const g = 1 - duck * Math.exp(-i / (0.075 * RATE)) * Math.min(1, i / 60); under.L[k + i] *= g; under.R[k + i] *= g; }
  // ping-pong echo, a dotted eighth apart
  const ds = Math.round(step * 3 * RATE); let fl = 0, fr = 0; for (let i = ds; i < n; i++) { fl += (echo.R[i - ds] - fl) * 0.45; fr += (echo.L[i - ds] - fr) * 0.45; echo.L[i] = echo.L[i] * 0.35 + fl * 0.5; echo.R[i] += fr * 0.5; }
  reverb(room);
  const L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = front.L[i] + under.L[i] + echo.L[i] * 0.8 + room.L[i]; R[i] = front.R[i] + under.R[i] + echo.R[i] * 0.8 + room.R[i]; }
  for (const x of [L, R]) { let lp = 0; const k = (TAU * 24) / RATE; for (let i = 0; i < n; i++) { lp += (x[i] - lp) * k; x[i] -= lp; } } // nothing below what speakers can play
  // even loudness between songs, then a soft ceiling
  let sum = 0; for (let i = 0; i < body; i++) sum += L[i] * L[i] + R[i] * R[i]; const g = (s.level ?? 1) * 0.185 / Math.sqrt(sum / (body * 2) || 1); for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * g * 1.05) * 0.93; R[i] = Math.tanh(R[i] * g * 1.05) * 0.93; }
  if (s.once) return { L, R, rate: RATE, loopStart: 0, loopEnd: 0 };
  const i0 = Math.round(introBars * bar * RATE); for (let i = 0; i < tail; i++) { L[i0 + i] = Math.tanh(L[i0 + i] + L[body + i]); R[i0 + i] = Math.tanh(R[i0 + i] + R[body + i]); } // echoes carry over the seam
  return { L: L.slice(0, body), R: R.slice(0, body), rate: RATE, loopStart: i0 / RATE, loopEnd: body / RATE };
}

function reverb(b) {
  for (const [x, combs, aps] of [[b.L, [1557, 1617, 1491, 1422], [225, 556]], [b.R, [1580, 1640, 1514, 1445], [248, 579]]]) {
    const n = x.length, y = new Float32Array(n);
    for (const d of combs) { const q = new Float32Array(d); let k = 0, lp = 0; for (let i = 0; i < n; i++) { const o = q[k]; lp += (o - lp) * 0.62; q[k] = x[i] + lp * 0.83; if (++k === d) k = 0; y[i] += o * 0.3; } }
    for (const d of aps) { const q = new Float32Array(d); let k = 0; for (let i = 0; i < n; i++) { const o = q[k], v = y[i] + o * 0.5; q[k] = v; if (++k === d) k = 0; y[i] = o - v * 0.5; } }
    x.set(y);
  }
}

// ---------------------------------------------------------------- sound effects

const WAVES = new Set(['sine', 'square', 'saw', 'tri', 'noise']);
export function validateSounds(sounds) {
  const out = [];
  for (const [k, s] of Object.entries(sounds)) { if (!s.layers?.length) out.push(`sound "${k}" has no layers`); for (const l of s.layers ?? []) { if (!WAVES.has(l.wave)) out.push(`sound "${k}" uses the unknown wave "${l.wave}"`); if (!(l.dur > 0 && l.dur < 8)) out.push(`sound "${k}" has a layer without a sensible length`); if (l.wave !== 'noise' && !(l.f?.length && l.f.every((f) => f > 0))) out.push(`sound "${k}" has a layer without a pitch`); } if (!(s.gain >= 0 && s.gain <= 2)) out.push(`sound "${k}" needs a gain between 0 and 2`); }
  return out;
}

/**
 * A sound is a stack of layers:
 *   wave, f: [from, ..., to] Hz, dur, at (start), a (attack), hold, gain, duty: [from, to],
 *   lp / hp: [from, to] Hz filters, steps: pitch multipliers played in turn, vib: [cents, Hz], pow: decay shape
 */
export function renderSound(def) {
  const len = Math.max(...def.layers.map((l) => (l.at ?? 0) + l.dur)), n = Math.ceil((len + (def.loop ? 0 : 0.01)) * RATE), out = new Float32Array(n);
  const at = (v, u) => { if (!Array.isArray(v)) return v; if (v.length === 1) return v[0]; const x = Math.min(0.99999, u) * (v.length - 1), i = Math.floor(x), a = Math.max(1e-6, v[i]), b = Math.max(1e-6, v[i + 1]); return a * (b / a) ** (x - i); };
  for (const l of def.layers) {
    const k0 = Math.round((l.at ?? 0) * RATE), m = Math.round(l.dur * RATE), att = Math.max(1, (l.a ?? 0.002) * RATE), hold = l.hold ?? 0; let ph = 0, a = 0, a2 = 0, c = 0, held = 0, cnt = 0;
    for (let i = 0; i < m && k0 + i < n; i++) {
      const u = i / m, t = i / RATE; let s;
      if (l.wave === 'noise') { const every = l.rate ? RATE / at(l.rate, u) : 1; if (++cnt >= every) { cnt -= every; held = noise(); } s = every > 1 ? held : noise(); } else {
        let f = at(l.f, u); if (l.steps) f *= l.steps[Math.min(l.steps.length - 1, Math.floor(u * l.steps.length))]; if (l.vib) f *= 2 ** ((Math.sin(TAU * l.vib[1] * t) * l.vib[0]) / 1200);
        const dt = f / RATE; ph += dt; if (ph >= 1) ph -= Math.floor(ph);
        if (l.wave === 'sine') s = Math.sin(TAU * ph); else if (l.wave === 'tri') s = 4 * Math.abs(ph - 0.5) - 1; else if (l.wave === 'saw') s = 2 * ph - 1 - blep(ph, dt); else { const d = at(l.duty ?? 0.5, u); let q = ph + 1 - d; if (q >= 1) q -= 1; s = (ph < d ? 1 : -1) + blep(ph, dt) - blep(q, dt); }
      }
      if (l.lp) { const k = 1 - Math.exp((-TAU * at(l.lp, u)) / RATE); a += (s - a) * k; a2 += (a - a2) * k; s = a2; }
      if (l.hp) { c += (s - c) * (1 - Math.exp((-TAU * at(l.hp, u)) / RATE)); s -= c; }
      const e = def.loop ? 1 : (i < att ? i / att : u < hold ? 1 : (1 - (u - hold) / (1 - hold)) ** (l.pow ?? 2));
      out[k0 + i] += s * e * (l.gain ?? 1);
    }
  }
  if (def.loop) { // fold the end over the start so it repeats without a click
    const x = Math.min(n >> 2, Math.round(0.12 * RATE)), o = out.slice(0, n - x); for (let i = 0; i < x; i++) { const k = i / x; o[i] = out[i] * Math.sqrt(k) + out[n - x + i] * Math.sqrt(1 - k); }
    return soft(o);
  }
  return soft(out);
}
function soft(x) { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]); return x; }
