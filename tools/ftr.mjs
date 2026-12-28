#!/usr/bin/env node
// Command-line companion to the in-game tools. Everything here runs headless.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { World } from '../src/game/world.js';
import { normalizeLevel, emptyLevel, pieceOutline, loopSegments, levelBounds, buildCollision, corruptionAt } from '../src/game/level.js';
import { REGISTRY, voltPositions, prop, roleOf } from '../src/game/entities.js';
import { validateLevel } from '../src/game/validate.js';
import { validateArena } from '../src/modes/course.js';
import { GAMES } from '../src/modes/games.js';
import { validateAnimations, STATE_INFO } from '../src/game/animator.js';
import { formatAnimations, formatLevel, formatThemes, formatMusic, formatSounds } from '../src/tools/format.js';
import { validateThemes } from '../src/render/theme-schema.js';
import { encodeInputs, decodeInputs } from '../src/core/input.js';
import { flatten } from '../src/physics/geometry.js';
import { PixelBuffer, C, mix } from '../src/core/pixels.js';
import { plotText } from '../src/core/font.js';
import { readPNG, writePNG, writeWAV } from './png.mjs';
import { RATE, renderSong, renderSound, validateMusic, validateSounds, INSTRUMENTS } from '../src/audio/synth.js';
import { corruptionArc } from '../src/game/level.js';
import { Bot } from './bot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const json = (p) => JSON.parse(fs.readFileSync(file(p), 'utf8'));
const args = process.argv.slice(2), opt = {}, pos = [];
for (const a of args) { const m = /^--([\w-]+)(?:=(.*))?$/.exec(a); if (m) opt[m[1]] = m[2] ?? true; else pos.push(a); }
const levelFile = (n = 'level1') => (/[\\/]/.test(n) ? n : `data/levels/${n.replace(/\.json$/, '')}.json`); // a name, or a path
const data = () => ({ physics: json('data/physics.json'), animations: json('data/animations.json') });

const commands = {
  help() {
    console.log(`Flash the Raccoon dev tools

  validate                       check every level, the arenas, the themes and the animation data
  map [level] [--from= --to= --scale=8 --out=]   draw a level (or part of it) to a PNG
  bot [level] [--seeds=4 | --seed=3] [--from=x --save]   let the bot play; reports deaths and stalls
  replay <capture.json> [--trace=n]              re-run an F9 capture and print what happened
  level list [level] [--from= --to= --kind=]      objects in a stretch of a level, with their numbers
  level add <level> <kind> '<json>'              kind: terrain loops rails entities decor zones
  level set <level> <kind#n> key=value ...       level rm <level> <kind#n>     level new <name>
  theme list | show <name> | copy <from> <new>   theme set <name> glow=#37e6ff sky=#..,#..,#..,#..
  anim list                      every animation, its frames and the states that use it
  anim sheet <name|all> [--out= --left]          contact sheet PNG
  anim set <name> key=value ...  ticks=5  loop=false  frames=1,2,3  offset=0,-2
  anim state <state> <name>      point a game state at another animation
  sound list | check             songs and sounds; check measures length and loudness
  sound render <name|all>        write a song or sound to captures/<name>.wav
  sound set <name> gain=0.6      also layers.0.dur=0.2, and for songs: bpm=150 transpose=2 voices.lead=flute
  shot <x> <y> [--level= --frames=30 --out= --overlay]   screenshot from the real renderer
  drive <script.json>            scripted run in the real app: { "steps": [ ... ] } ("dev": false plays it as a player) with
                                 level, at, run+hold, key+mods, click, drag, eval, wait, shot, page`);
  },

  validate() {
    let bad = 0;
    const report = (name, list) => { console.log(`${list.length ? 'x' : 'ok'}  ${name}`); for (const p of list) { console.log('     - ' + p); bad++; } };
    const themes = json('data/themes.json');
    report('data/animations.json', validateAnimations(json('data/animations.json'))); report('data/themes.json', validateThemes(themes));
    const music = json('data/music.json'); report('data/music.json', validateMusic(music)); report('data/sounds.json', validateSounds(json('data/sounds.json')));
    report('data/campaign.json', campaignProblems());
    for (const f of fs.readdirSync(file('data/levels')).filter((n) => n.endsWith('.json'))) report('data/levels/' + f, validateLevel(json('data/levels/' + f), themes, music).map((p) => p.text));
    for (const [game, g] of Object.entries(GAMES)) if (g.arena) report('data/arenas/' + g.arena, validateArena(game, json('data/arenas/' + g.arena), themes, music).map((p) => p.text));
    process.exitCode = bad ? 1 : 0;
  },

  map(name) {
    const level = normalizeLevel(json(levelFile(name))), b = levelBounds(level), s = +(opt.scale ?? 8);
    const x0 = +(opt.from ?? b.x0 - 100), x1 = +(opt.to ?? b.x1 + 100), y0 = b.y0 - 150, y1 = b.y1 + 250;
    const buf = new PixelBuffer(Math.ceil((x1 - x0) / s), Math.ceil((y1 - y0) / s)).fill('#10131f');
    const X = (x) => (x - x0) / s, Y = (y) => (y - y0) / s;
    for (let x = Math.ceil(x0 / 1000) * 1000; x < x1; x += 1000) { buf.line(X(x), 0, X(x), buf.h, '#1d2338'); plotText(buf, String(x), X(x) + 2, 2, '#5a6690'); }
    for (const t of level.terrain) {
      const pts = pieceOutline(t).map((p) => [X(p.x), Y(p.y)]);
      const cx = t.points[0][0], fill = mix('#3f6f9a', '#7a2f8a', corruptionAt(level, cx));
      if (t.open) for (let i = 1; i < pts.length; i++) buf.line(...pts[i - 1], ...pts[i], '#9be0ff');
      else { buf.poly(pts, fill); for (let i = 0; i < pts.length; i++) buf.line(...pts[i], ...pts[(i + 1) % pts.length], '#bfe6ff'); }
    }
    for (const l of level.loops) buf.ring(X(l.x), Y(l.y - l.r), l.r / s, l.r / s + 1.6, '#ffe066');
    for (const r of level.rails) { const p = flatten(r.points); for (let i = 1; i < p.length; i++) buf.line(X(p[i - 1].x), Y(p[i - 1].y), X(p[i].x), Y(p[i].y), '#ff8bd1'); }
    const col = { Enemies: '#ff5a5a', Pickups: '#ffe94a', Movement: '#5affa0', Platforms: '#e8f0ff', Hazards: '#ff9a3a', Flow: '#6ad0ff' };
    for (const e of level.entities) {
      if (e.type === 'volts') { for (const [vx, vy] of voltPositions(e)) buf.px(X(vx), Y(vy), '#ffe94a'); continue; }
      const def = REGISTRY[e.type].def, w = Math.max(2, (prop(e, 'width') ?? def.w) / s);
      if (e.type === 'fan' || e.type === 'geyser') buf.frame(X(e.x) - w / 2, Y(e.y - prop(e, 'height')), w, prop(e, 'height') / s, '#5affa0');
      else if (e.type === 'water') buf.frame(X(e.x) - w / 2, Y(e.y), w, prop(e, 'height') / s, '#4aa0ff'); else if (e.type === 'vine') buf.line(X(e.x), Y(e.y), X(e.x), Y(e.y + prop(e, 'length')), '#5affa0');
      else buf.rect(X(e.x) - w / 2, Y(e.y) - 1, w, 3, col[def.group]);
      if (['checkpoint', 'goal', 'warden', 'tempest', 'lodestar', 'board', 'tide', 'cannon', 'flip', 'portal', 'tusker', 'gravelmaw'].includes(roleOf(e.type))) plotText(buf, e.type.slice(0, 5), X(e.x) - 12, Y(e.y) - 12, col[def.group]);
    }
    buf.rect(X(level.start.x) - 2, Y(level.start.y) - 4, 4, 6, '#ffffff');
    const out = file(opt.out ?? `captures/map-${path.basename(name ?? 'level1', '.json')}.png`);
    writePNG(out, buf); console.log(`${out}  ${buf.w}x${buf.h}  world ${Math.round(x0)}..${Math.round(x1)}, y ${Math.round(b.y0)}..${Math.round(b.y1)}`);
  },

  bot(name) {
    const level = json(levelFile(name)), d = data(), seeds = +(opt.seeds ?? 4), limit = +(opt.minutes ?? 12) * 3600;
    let failed = 0;
    for (let s = +(opt.seed ?? 1); s <= +(opt.seed ?? seeds); s++) {
      const start = opt.from ? spawnAt(level, +opt.from) : null;
      const w = new World(level, { ...d, start, seed: s }), bot = new Bot(s), inputs = [], where = {};
      let lastCp = 0, worst = 0, cpX = 0, top = 0;
      while (w.frame < limit && w.finished < 60) {
        const m = bot.think(w); inputs.push(m); w.step(m);
        top = Math.max(top, w.player.speed);
        if (!Number.isFinite(w.player.x + w.player.y)) throw new Error('position is not a number');
      }
      for (const e of w.events) if (e.type === 'death') { const k = Math.round(e.x / 250) * 250; where[k] = (where[k] ?? 0) + 1; }
      for (const e of w.events) if (e.type === 'checkpoint') { if (e.frame - lastCp > worst) { worst = e.frame - lastCp; cpX = e.x; } lastCp = e.frame; }
      const stuck = w.events.filter((e) => e.type === 'unstuck');
      const ok = w.finished > 0; if (!ok) failed++;
      console.log(`seed ${s}: ${ok ? 'FINISHED' : 'DID NOT FINISH'} at x=${Math.round(w.player.x)} in ${(w.time / 60).toFixed(1)}s, deaths ${w.stats.deaths}, hits ${w.stats.hits}, kills ${w.stats.kills}, volts ${w.player.volts}, top speed ${top.toFixed(1)}, rank ${w.stats.rank ?? '-'}, slowest section ${(worst / 60).toFixed(0)}s before x=${cpX}, unstuck ${stuck.length}`);
      if (Object.keys(where).length) console.log('   deaths near x: ' + Object.entries(where).map(([k, n]) => `${k}${n > 1 ? ' x' + n : ''}`).join(', '));
      if (stuck.length) console.log('   unstuck at: ' + stuck.slice(0, 8).map((e) => `${e.x},${e.y} (frame ${e.frame})`).join('; '));
      if (opt.save) { const f = `captures/bot-seed${s}.json`; fs.writeFileSync(file(f), JSON.stringify({ kind: 'capture', level: path.basename(levelFile(name)), seed: s, start, inputs: encodeInputs(inputs), hash: w.hash() })); console.log('   saved ' + f); }
    }
    process.exitCode = failed ? 1 : 0;
  },

  replay(f) {
    const cap = json(f), level = cap.levelData ?? json(levelFile(cap.level)), masks = decodeInputs(cap.inputs), d = data();
    const w = new World(level, { ...d, physics: cap.physics ?? d.physics, start: cap.start ?? null, resume: cap.resume ?? null, seed: cap.seed ?? 1 });
    const cheats = [...(cap.dev ?? [])];
    const trace = +(opt.trace ?? 0);
    masks.forEach((m, i) => {
      while (cheats.length && cheats[0].f <= w.frame) w.dev(cheats.shift());
      w.step(m);
      if (trace && masks.length - i <= trace) { const p = w.player; console.log(`${w.frame}\t${p.anim.state}\tx=${p.x.toFixed(1)} y=${p.y.toFixed(1)} gsp=${p.gsp.toFixed(2)} v=${p.vx.toFixed(2)},${p.vy.toFixed(2)} a=${(p.angle * 57.3).toFixed(0)} ${p.grounded ? 'ground' : 'air'} in=${m}`); }
    });
    console.log(`replayed ${masks.length} frames; ${w.hash()}`);
    if (cap.hash) console.log(cap.hash === w.hash() ? 'matches the recording exactly' : `DIFFERS from the recording (${cap.hash}): the level, physics or code changed since`);
    if (cap.note) console.log('note: ' + cap.note);
    console.log('events: ' + w.events.slice(-12).map((e) => `${e.type}@${e.x},${e.y}`).join('  '));
  },

  level(sub = 'list', name = 'level1', ...rest) {
    const f = levelFile(name), kinds = ['zones', 'terrain', 'loops', 'rails', 'entities', 'decor'], fail = (m) => { console.error(m); process.exitCode = 1; };
    if (sub === 'new') { if (fs.existsSync(file(f))) return fail(f + ' already exists'); const n = path.basename(f, '.json'); fs.writeFileSync(file(f), formatLevel({ ...emptyLevel(n.toUpperCase()), entities: [{ type: 'goal', x: 1080, y: 1000 }] })); return console.log('created ' + f); }
    const l = json(f), save = () => { fs.writeFileSync(file(f), formatLevel(l)); console.log('saved ' + f); for (const p of validateLevel(l, json('data/themes.json'), json('data/music.json'))) console.log('  check: ' + p.text); };
    const target = (ref) => { const [k, n] = (ref ?? '').split('#'); return kinds.includes(k) && l[k][+n] ? [k, +n] : null; }, value = (v) => { try { return JSON.parse(v); } catch { return v; } };
    if (sub === 'list') {
      const x0 = +(opt.from ?? -Infinity), x1 = +(opt.to ?? Infinity);
      for (const k of kinds) if (!opt.kind || opt.kind === k) l[k].forEach((o, i) => { const xs = o.points ? o.points.map((p) => p[0]) : [o.x - (o.r ?? 0), o.x + (o.r ?? 0)]; if (Math.max(...xs) >= x0 && Math.min(...xs) <= x1) console.log(`${k}#${i}\t${JSON.stringify(o)}`); });
    } else if (sub === 'add') { const [k, body] = rest; if (!kinds.includes(k)) return fail('kind must be one of ' + kinds.join(' ')); l[k].push(JSON.parse(body)); if (k === 'zones') l.zones.sort((a, b) => a.x - b.x); console.log(`${k}#${l[k].length - 1}`); save(); }
    else if (sub === 'set') { const t = target(rest[0]); if (!t) return fail('no such object: ' + rest[0]); const o = l[t[0]][t[1]]; for (const kv of rest.slice(1)) { const i = kv.indexOf('='), v = value(kv.slice(i + 1)); if (v === null) delete o[kv.slice(0, i)]; else o[kv.slice(0, i)] = v; } console.log(JSON.stringify(o)); save(); }
    else if (sub === 'rm') { const t = target(rest[0]); if (!t) return fail('no such object: ' + rest[0]); console.log('removed ' + JSON.stringify(l[t[0]].splice(t[1], 1)[0])); save(); }
    else commands.help();
  },

  theme(sub = 'list', name, ...rest) {
    const f = 'data/themes.json', t = json(f), fail = (m) => { console.error(m); process.exitCode = 1; }, save = () => { const p = validateThemes(t); if (p.length) return fail('not saved:\n  ' + p.join('\n  ')); fs.writeFileSync(file(f), formatThemes(t)); console.log('saved ' + f); };
    if (sub === 'list') { for (const [k, v] of Object.entries(t)) console.log(`${k.padEnd(14)} ${v.label ?? ''}`); return; }
    if (!t[name]) return fail(`no theme "${name}"; choose from ${Object.keys(t).join(' ')}`);
    if (sub === 'show') console.log(formatThemes({ [name]: t[name] }));
    else if (sub === 'copy') { if (!rest[0] || t[rest[0]]) return fail('give a new name'); t[rest[0]] = { ...structuredClone(t[name]), label: rest[0] }; save(); }
    else if (sub === 'set') { for (const kv of rest) { const [k, v] = kv.split('='); t[name][k] = Array.isArray(t[name][k]) ? v.split(',') : typeof t[name][k] === 'number' ? +v : v; } save(); }
    else commands.help();
  },

  sound(sub = 'list', name, ...rest) {
    const music = json('data/music.json'), sounds = json('data/sounds.json'), fail = (m) => { console.error(m); process.exitCode = 1; }, db = (v) => (20 * Math.log10(v || 1e-6)).toFixed(1).padStart(6) + ' dB';
    const measure = (x) => { let p = 0, s = 0; for (const v of x) { p = Math.max(p, Math.abs(v)); s += v * v; } return [p, Math.sqrt(s / x.length)]; };
    const render = (n) => (music[n] ? renderSong(music, n) : { L: renderSound(sounds[n]).map((v) => v * sounds[n].gain) });
    if (sub === 'list') { for (const [k, s] of Object.entries(music)) console.log(`${k.padEnd(12)} song   ${(s.label ?? '').padEnd(20)} ${s.bpm ?? music[s.base].bpm} bpm`); console.log('sounds: ' + Object.keys(sounds).join(' ')); console.log('instruments: ' + Object.keys(INSTRUMENTS).join(' ')); return; }
    if (sub === 'check') { for (const n of name ? [name] : [...Object.keys(music), ...Object.keys(sounds)]) { const r = render(n), [p, q] = measure(r.L); console.log(`${n.padEnd(14)} ${(r.L.length / RATE).toFixed(2).padStart(6)}s  peak ${db(p)}  average ${db(q)}${p > 0.99 ? '  CLIPS' : ''}`); if (p > 0.99) process.exitCode = 1; } return; }
    if (name !== 'all' && !music[name] && !sounds[name]) return fail(`no song or sound called "${name}"`);
    if (sub === 'render') { for (const n of name === 'all' ? [...Object.keys(music), ...Object.keys(sounds)] : [name]) { const r = render(n), out = file(`captures/${n}.wav`); writeWAV(out, r.R ? [r.L, r.R] : [r.L], RATE); console.log(out); } return; }
    if (sub === 'set') {
      const all = music[name] ? music : sounds, f = music[name] ? 'data/music.json' : 'data/sounds.json';
      for (const kv of rest) { const i = kv.indexOf('='), path = kv.slice(0, i).split('.'); let o = all[name]; for (const k of path.slice(0, -1)) o = o[k] ??= {}; let v = kv.slice(i + 1); try { v = JSON.parse(v); } catch { /* plain text */ } o[path.at(-1)] = v; }
      const p = all === music ? validateMusic(music) : validateSounds(sounds); if (p.length) return fail('not saved:\n  ' + p.join('\n  ')); fs.writeFileSync(file(f), all === music ? formatMusic(music) : formatSounds(sounds)); return console.log('saved ' + f);
    }
    commands.help();
  },

  anim(sub = 'list', name, ...rest) {
    const f = 'data/animations.json', a = json(f);
    const save = () => { const p = validateAnimations(a); if (p.length) { console.error('not saved:\n  ' + p.join('\n  ')); process.exitCode = 1; return; } fs.writeFileSync(file(f), formatAnimations(a)); console.log('saved ' + f); };
    if (sub === 'list') {
      const used = {}; for (const [s, v] of Object.entries(a.states)) (used[v.anim] ??= []).push(s);
      for (const [k, v] of Object.entries(a.animations)) console.log(`${k.padEnd(18)} ${String(v.frames.length).padStart(2)} frames @${JSON.stringify(v.ticks)} ${v.loop ? 'loop' : 'once'}  ${used[k] ? '<- ' + used[k].join(', ') : ''}`);
    } else if (sub === 'sheet') {
      const png = readPNG(file(opt.left ? a.sheet.left : a.sheet.right)), names = name && name !== 'all' ? name.split(',') : Object.keys(a.animations), cs = a.sheet.cell;
      const cols = Math.max(...names.map((n) => a.animations[n].frames.length)), buf = new PixelBuffer(cols * cs, names.length * (cs + 10)).fill('#5e9a84');
      names.forEach((n, r) => {
        plotText(buf, n, 2, r * (cs + 10) + 1, '#0c2018');
        a.animations[n].frames.forEach((c, i) => {
          const sx = (c % a.sheet.cols) * cs, sy = Math.floor(c / a.sheet.cols) * cs, y0 = r * (cs + 10) + 10;
          buf.rect(i * cs, y0 + a.sheet.footY, cs, 1, '#7fc0a6');
          for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) { const v = png.u32[(sy + y) * png.w + sx + x]; if (v >>> 24) buf.px(i * cs + x, y0 + y, v); }
        });
      });
      const out = file(opt.out ?? `captures/anim-${(name ?? 'all').split(',')[0]}.png`); writePNG(out, buf); console.log(out);
    } else if (sub === 'set') {
      const d = (a.animations[name] ??= { frames: [0], ticks: 5, loop: true });
      for (const kv of rest) { const [k, v] = kv.split('='); d[k] = v === 'null' ? undefined : /^(true|false)$/.test(v) ? v === 'true' : v.includes(',') ? v.split(',').map(Number) : k === 'frames' ? [+v] : +v; }
      console.log(name, JSON.stringify(d)); save();
    } else if (sub === 'state') { if (!STATE_INFO[name]) { console.error('unknown state; choose from: ' + Object.keys(STATE_INFO).join(' ')); process.exitCode = 1; return; } a.states[name] = { ...a.states[name], anim: rest[0] }; save(); }
    else commands.help();
  },

  shot(x, y) { electron({ steps: [{ level: levelFile(opt.level), at: [+x, y === undefined ? null : +y], overlay: !!opt.overlay }, { run: +(opt.frames ?? 30), hold: opt.hold ?? '' }, { shot: opt.out ?? 'captures/shot.png' }] }); },
  drive(f) { electron(json(f)); },
};

function electron(script) {
  const tmp = path.join(ROOT, 'captures', `.drive-${process.pid}.json`);
  fs.writeFileSync(tmp, JSON.stringify(script));
  try {
    const bin = path.join(ROOT, 'node_modules/electron/dist', process.platform === 'win32' ? 'electron.exe' : process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron');
    const r = spawnSync(bin, [ROOT, `--drive=${tmp}`, ...(script.dev === false ? [] : ['--dev'])], { encoding: 'utf8', timeout: 170000 });
    process.stdout.write((r.stdout || '').split('\n').filter((l) => l.startsWith('[ftr]')).join('\n') + '\n');
    if (r.status) { console.error((r.stderr || '').slice(-3000)); process.exitCode = 1; }
  } finally { fs.rmSync(tmp, { force: true }); }
}

/** The story rule: every level starts where the last one left the city, and gets only a little worse. */
export function campaignProblems(list = json('data/campaign.json').levels, load = (f) => json('data/levels/' + f)) {
  const out = []; let last = null;
  for (const f of list) {
    let l; try { l = normalizeLevel(load(f)); } catch { out.push(`${f} cannot be read`); continue; }
    const a = corruptionArc(l), p = (v) => Math.round(v * 100) + '%';
    if (last && Math.abs(a.start - last.end) > 0.005) out.push(`${f} starts at ${p(a.start)} corruption, but the level before it ends at ${p(last.end)}`);
    if (last && (a.peak <= last.peak || a.peak - last.peak > 0.1)) out.push(`${f} peaks at ${p(a.peak)} corruption after ${p(last.peak)}; each level should add a little, 10 points at most`);
    if (!(l.restore > 0)) out.push(`${f}: finishing it does not lift any corruption`);
    last = a;
  }
  return out;
}

export function spawnAt(level, x) {
  const { col } = buildCollision(normalizeLevel(level)), b = levelBounds(level);
  const h = col.groundBelow(x, b.y0 - 200, 9000);
  return { x, y: h ? h.y - 40 : level.start.y };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) (commands[pos[0]] ?? commands.help)(...pos.slice(1));
