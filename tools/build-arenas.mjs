#!/usr/bin/env node
// Builds the four arenas of the games against others. Like the levels, the JSON is what
// counts afterwards: this only writes a file that does not exist yet, or with --force.
//
//   node tools/build-arenas.mjs [--force]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { emptyLevel } from '../src/game/level.js';

const G = 1400, DEEP = 1880;
class Arena {
  constructor(name, theme, music, width, top) {
    this.l = { ...emptyLevel(name), subtitle: '', killY: DEEP + 40, music, par: 60, start: { x: width / 2, y: top[0][1] - 40 }, zones: [{ x: 0, theme, corruption: 0, name }], terrain: [], spots: { spawns: [] } }; this.w = width; this.n = 0;
    this.l.terrain.push({ id: 'ground', points: [...top, [width, DEEP], [0, DEEP]] });
  }
  /** A walkway that can be jumped through from below. */
  plank(x, y, w) { this.l.terrain.push({ id: 'p' + ++this.n, open: true, points: [[x, y], [x + w, y]] }); return this; }
  block(x, y, w, h) { this.l.terrain.push({ id: 'b' + ++this.n, points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] }); return this; }
  add(type, x, y, p = {}) { this.l.entities.push({ type, x, y, ...p }); return this; }
  decor(type, x, y, p = {}) { this.l.decor.push({ type, x, y, layer: 'back', ...p }); return this; }
  /** The same on both sides. */
  both(fn) { fn((x, w = 0) => x, 1); fn((x, w = 0) => this.w - x - w, -1); return this; }
  spawn(...list) { this.l.spots.spawns.push(...list); return this; }
}

function rooftops() {
  const a = new Arena('ROOFTOPS', 'lantern', 'night', 3000, [[0, G], [820, G], [900, G, 1], [1250, 1330, 1], [1400, 1330], [1600, 1330], [1750, 1330, 1], [2100, G, 1], [2180, G], [3000, G]]);
  a.both((x, d) => {
    a.plank(x(230, 330), 1270, 330).plank(x(660, 300), 1160, 300).plank(x(400, 380), 1020, 380).plank(x(1010, 230), 1060, 230);
    a.add('spring', x(860), G, { power: 16 }).add('portal', x(56), G - 48, { link: 1, angle: 90 * d });
    a.decor('lamp', x(180), G).decor('house', x(330), G, { flip: d < 0 }).decor('planter', x(480), 1270).decor('lantern', x(830), 1160).decor('antenna', x(520), 1020).decor('planter', x(1120), 1060).decor('billboard', x(980), G, { flip: d < 0 });
    a.spawn([x(300), G], [x(520), 1270], [x(860), G], [x(1100), 1060]);
  });
  a.l.start.y = 1290; return a.plank(1180, 1200, 640).plank(1330, 940, 340).decor('lantern', 1300, 1200).decor('lantern', 1700, 1200).decor('column', 1500, 1330).decor('antenna', 1420, 940).l;
}

function thicket() {
  const a = new Arena('THE THICKET', 'wildwood', 'wildwood', 3400, [[0, G], [420, G], [500, G, 1], [820, 1310, 1], [950, 1310], [1080, 1310, 1], [1400, G, 1], [1700, G], [1980, G, 1], [2360, 1290, 1], [2520, 1290], [2680, 1290, 1], [3000, G, 1], [3100, G], [3400, G]]);
  for (const [x, y, w] of [[190, 1270, 330], [560, 1160, 320], [330, 1030, 300], [980, 1140, 300], [760, 960, 300], [1370, 1260, 340], [1340, 1010, 300], [1780, 1210, 280], [1700, 1080, 260], [2130, 1130, 300], [2040, 950, 280], [2480, 1090, 300], [2860, 1250, 330], [2780, 960, 290], [3060, 1120, 260]]) a.plank(x, y, w);
  a.add('spring', 1200, 1346, { power: 16 }).add('spring', 2050, 1385, { power: 16 });
  a.l.spots.hideouts = [[110, G, 'bush'], [560, 1387, 'fern'], [900, 1310, 'stump'], [1330, 1386, 'bush'], [1560, G, 'stone'], [1880, G, 'fern'], [2420, 1290, 'bush'], [2800, 1326, 'stump'], [3290, G, 'bush'], [280, 1270, 'fern'], [780, 1160, 'bush'], [420, 1030, 'stump'], [1100, 1140, 'bush'], [960, 960, 'fern'], [1450, 1010, 'bush'], [1900, 1080, 'stump'], [2310, 1130, 'fern'], [2140, 950, 'bush'], [2660, 1090, 'stump'], [2960, 960, 'fern'], [3180, 1120, 'bush'], [3080, 1250, 'stone']].map(([x, y, look]) => ({ x, y, look }));
  for (const [t, x, y] of [['oak', 260, G], ['trunk', 700, 1345], ['pine', 1010, 1310], ['oak', 1620, G], ['pine', 1790, G], ['trunk', 2200, 1340], ['oak', 2560, 1290], ['pine', 3030, G], ['tallgrass', 380, G], ['toadstools', 1460, G], ['blooms', 640, 1160], ['blooms', 2230, 1130], ['toadstools', 2900, 1250], ['tallgrass', 3180, G]]) a.decor(t, x, y);
  return a.spawn([1700, G], [1500, G], [1950, G], [950, 1310], [2500, 1290], [1230, 1355], [2150, 1360], [1640, G]).l;
}

function skybridge() {
  const a = new Arena('THE SKYBRIDGE', 'windward', 'dawn', 3800, [[0, 1320], [330, 1320], [420, 1320, 1], [760, G, 1], [900, G], [1450, G, 1], [1760, 1340, 1], [1900, 1340], [2040, 1340, 1], [2350, G, 1], [2900, G], [3040, G, 1], [3380, 1320, 1], [3470, 1320], [3800, 1320]]);
  a.both((x, d) => {
    a.plank(x(470, 330), 1210, 330).plank(x(860, 300), 1130, 300).plank(x(1230, 280), 1220, 280).plank(x(1180, 260), 1000, 260).plank(x(230, 240), 1110, 240).block(x(1080, 64), 1334, 64, 66);
    a.add('spring', x(980), G, { power: 15.5 });
    a.decor('column', x(90), 1320).decor('column', x(330), 1320).decor('house', x(1000), G, { flip: d < 0 }).decor('lamp', x(840), G).decor('planter', x(620), 1210).decor('antenna', x(1300), 1000).decor('planter', x(1380), 1220).decor('lamp', x(1700), 1350);
    a.spawn([x(290), 1320], [x(130), 1320], [x(360), 1320], [x(60), 1320]);
  });
  a.l.spots.flags = [[200, 1320], [3600, 1320]]; return a.plank(1540, 1090, 720).plank(1740, 930, 320).decor('arch', 1900, 1340).l;
}

function beach() {
  const a = new Arena('THE BEACH', 'calm', 'haven', 960, [[0, G], [320, G], [640, G], [960, G]]); a.l.spots.net = { x: 480, y: G };
  a.both((x) => a.spawn([x(230), G], [x(130), G], [x(330), G], [x(400), G])); return a.decor('planter', 40, G).decor('planter', 920, G).l;
}

const OUT = new URL('../data/arenas/', import.meta.url), force = process.argv.includes('--force'); fs.mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries({ rooftops, thicket, skybridge, beach })) {
  const f = new URL(name + '.json', OUT); if (fs.existsSync(f) && !force) { console.log(`${name}.json is there already. --force builds it again`); continue; }
  const l = make(); fs.writeFileSync(f, JSON.stringify(l, null, 1).replace(/\[\s+([^[\]{}]+?)\s+\]/g, (_, s) => `[${s.replace(/\s+/g, ' ')}]`).replace(/\{\s+("(?:type|x)":[^{}[\]]+?)\s+\}/g, (_, s) => `{ ${s.replace(/\s+/g, ' ')} }`) + '\n'); console.log(`${fileURLToPath(f)}: ${l.terrain.length} pieces of ground`);
}
