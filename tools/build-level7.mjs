// Generates data/levels/level7.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level7.mjs --force
import fs from 'node:fs';
import { PeakCourse, throwFor } from './peak-course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level7.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level7.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new PeakCourse({ name: 'THE HOLLOW', subtitle: 'WHERE THE CORRUPTION COMES FROM', killY: 22000, start: { x: 200, y: 1960 }, seed: 707, music: 'summit', restore: 0.16, par: 380 });
let t, x, y;
c.land();
/** Two chimes and a wall of crystal that only opens for the other color. */
const gate = (q, color, h = 210) => { const sets = color === 'cyan' ? 'amber' : 'cyan'; return q.put('chime', -350, -100, { sets }).put('chime', -110, -52, { sets }).put('shardrock', 0, -h, { width: 48, height: h - (h % 8), color }); };

// ======================================================= ZONE 1: THE FAR SIDE. All the way down on a sled, with the smoke ahead.
c.zone(0, 'summit', 0.24, 'THE FAR SIDE', { props: ['cairn', 'stone', 'icespire', 'crag', 'cairn', 'snowman'] });
t = c.island(0, 2000, { main: true });
c.hill(t.flat(340).put('trailsign', 0, 0, { text: 'THE CITY SENT HELP ONCE. NOBODY CAME BACK UP' }).flat(460).volt(6, { dx: -300 }).flat(240).put('sled', -100, 0).ease(1500, 740).flat(200).ease(560, -180).flat(220).ease(1500, 720).flat(260).end()).trail(1080, 5100);
c.ride(480, 40, (q) => q.flat(460).ease(1300, 640).flat(200).put('rockwall', 20, 0).flat(260).ease(560, -190).flat(240).kicker(420, 22, 50), 480, 2000);
({ x, y } = c); c.bolts(x + 70, y - 210, 12, { arc: 120, gap: 62 });
t = c.ride(760, 200, (q) => q.flat(560).put('campfire', -400, 0).put('sled', -240, 0).ease(1700, 860).flat(240).ease(620, -220).flat(260).put('quillback', -120, -20).put('quillback', 20, -20).flat(320), 560, 3000); c.ice(t, t.x0 + 580, t.x0 + 2360);
c.border('snowpass', 0.24, 'BELOW THE CLOUDS', { props: ['pine', 'pine', 'stone', 'deadtree', 'pine', 'stump'] }, { gap: 460, dy: 60, depth: 150 });
c.fast((q) => q.flat(480).ease(1500, 720).flat(220).put('boar', 0, -20).flat(220).put('boar', 0, -20).flat(300).ease(560, -190).flat(200).kicker(420, 22, 50), 500, 2100);
c.ride(560, 80, (q) => q.flat(420).put('sled', -140, 0).ease(1400, 680).flat(200).put('rockwall', 0, 0).flat(240).put('rockwall', 0, 0).flat(300).ease(1200, 560).flat(260), 440, 1900);
({ x, y } = c); c.bolts(x + 60, y - 200, 11, { arc: 110, gap: 62 });
c.ride(700, 160, (q) => q.flat(620).ease(1100, 520).flat(240).ease(640, -240).flat(560).put('snowdrift', -200, 0).flat(260), 640, 1800);

// ======================================================= ZONE 2: ASHEN WOODS. Nothing grows here, and some of the stumps have eyes.
c.border('ashwood', 0.27, 'ASHEN WOODS', { music: 'hollow', props: ['deadtree', 'stump', 'deadtree', 'stone', 'darkshards', 'deadtree', 'fallenlog'] }, { gap: 360, depth: 140 }); c.fronts = []; c.bare = true;
c.stop([['husk', 520], ['husk', 420]], { sign: 'NOT EVERY STUMP IS A STUMP. LET THEM JUMP, THEN HIT THEM', item: 'shield' });
c.fast((q) => q.flat(320).ease(1200, 560).flat(160).ease(640, -230).flat(240).ease(1200, 540).flat(200).kicker(420, 22, 60), 340, 3700);
({ x, y } = c); c.bolts(x + 80, y - 220, 12, { arc: 130, gap: 66 }); c.ravine(860, 40, 320, (d) => d.put('snapper', 40, -20).put('pod', 180, 0, { item: 'volts' }));
// vines over the tar
t = c.next(0, 0); t.flat(420).put('campfire', -240, 0).end(); { const gap = c.vines(3, { every: 540, length: 250, last: 400, tree: false }); ({ x, y } = c); c.block(x + 60, y - 470, gap - 140, 140, { style: 'cliff' }); for (const dx of [200, 740, 1280]) c.decor('creepers', x + dx, y - 332, { up: true, layer: 'back' }); c.ravine(gap, 0, 340, (d) => d.put('mud', -300, 0, { width: 220 }).put('toad', 120, -20)); }
c.stop([['mole', 340, { range: 60 }], ['husk', 480], ['wasp', 300]], { item: 'volts' });
c.fast((q) => q.flat(300).put('windrush', -40, 0, { power: 16 }).flat(260).ease(1000, 460).flat(140).ease(560, -200).flat(200).ease(900, 400).flat(320), 340, 3300);
t = c.next(0, 0); t.flat(480).put('campfire', -300, 0); c.lift(t, 430); t.flat(780).put('husk', -40, -20).flat(520).put('rockwall', -140, 0).flat(180); c.lift(t, 380, { offset: 90 }); t.flat(520).put('pod', -260, 0, { item: 'overdrive' }).end();
c.fast((q) => q.flat(420).ease(1500, 720).flat(180).ease(620, -230).flat(220).ease(1100, 500).flat(300), 440, 4100);

// ======================================================= ZONE 3: CRYSTAL BARRENS. Dance with the crystals, then outrun what sent them.
c.border('barrens', 0.3, 'CRYSTAL BARRENS', { props: ['darkshards', 'stone', 'crag', 'darkshards', 'bones', 'menhir', 'stump'] }, { gap: 340 });
c.stop([['crystal', 420, { width: 70 }], ['crystal', 420, { width: 70, offset: 80 }], ['crystal', 320, { width: 110, offset: 40 }]], { sign: 'THE GROUND GLOWS BEFORE THEY GROW. WAIT, THEN GO', after: 320, item: 'shield' });
// ringing crystals over a rift
t = c.next(0, 0); t.flat(440).put('campfire', -270, 0).put('chime', -50, -96, { sets: 'cyan' }).end(); ({ x, y } = c);
for (const [dx, dy, col] of [[190, -10, 'cyan'], [470, -40, 'cyan'], [870, -40, 'amber'], [1160, -20, 'amber']]) { c.add('shardrock', x + dx, y + dy, { width: 200, color: col }); c.bolts(x + dx - 50, y + dy - 34, 3, { gap: 48 }); } c.add('chime', x + 670, y - 150, { sets: 'amber' }); c.ravine(1340, 0, 340, (d) => d.put('pod', -240, 0, { item: 'volts' }).put('mole', 120, -20));
c.stop([['husk', 460], ['crystal', 380, { width: 90 }], ['quillback', 300]], {});
// a strider, and the thing behind everything
c.fast((q) => { q.flat(520).put('campfire', -230, 0); c.wall(q); q.flat(620).put('trailsign', -430, 0, { text: 'EVEN THE STRIDERS RUN FROM IT. RUN WITH THEM' }).put('strider', -160, 0).ease(1000, 440).flat(200).ease(560, -190).flat(260); }, 1260, 3200); c.add('tide', c.x - 1500, c.y, { length: 19500, speed: 7.5, lead: 700, near: 150, look: 'null' });
c.ride(440, 0, (q) => q.flat(460).put('husk', -40, -20).flat(180).put('husk', -20, -20).ease(1100, 500).flat(180).ease(560, -190).flat(200).kicker(420, 20, 50), 640, 2400);
c.ride(600, 100, (q) => q.flat(520).put('campfire', -320, 0).put('strider', -160, 0).ease(1500, 700).flat(260).put('crystal', -60, 0, { width: 90, on: 90, off: 60 }).flat(200).put('crystal', -20, 0, { width: 90, on: 90, off: 60, offset: 60 }).flat(320).ease(620, -230).flat(260), 540, 2100);
c.ride(460, 0, (q) => q.flat(420).put('rockwall', 0, 0).flat(300).ease(1300, 600).flat(200).ease(520, -180).flat(240).kicker(420, 22, 50), 700, 2700);
({ x, y } = c); c.bolts(x + 70, y - 210, 12, { arc: 120, gap: 62 });
c.ride(740, 160, (q) => q.flat(560).put('campfire', -340, 0).put('strider', -180, 0).ease(1500, 700).flat(240).put('husk', 0, -20).flat(160).put('husk', 0, -20).flat(160).put('husk', 0, -20).flat(320).ease(600, -210).flat(260), 580, 2200);
c.ride(460, 20, (q) => q.flat(480).ease(1300, 600).flat(200).put('crystal', 0, 0, { width: 120, on: 90, off: 60 }).flat(340).ease(560, -190).flat(200).ease(900, 400).flat(200).kicker(440, 24, 60), 500, 1900);
({ x, y } = c); c.bolts(x + 70, y - 220, 12, { arc: 130, gap: 62 });
c.ride(780, 180, (q) => q.flat(560).put('campfire', -340, 0).put('strider', -180, 0).ease(1300, 600).flat(220).put('rockwall', 0, 0).flat(260).ease(600, -210).flat(300), 580, 1900);
c.ride(480, 0, (q) => q.flat(420).put('boar', 0, -20).flat(260).ease(1100, 480).flat(260).ease(640, -240).flat(620).put('nest', -220, 0).flat(240), 680, 1800);

// ======================================================= ZONE 4: THE HOLLOW. Down, and down again.
c.border('hollow', 0.33, 'THE HOLLOW', { props: ['stalagmite', 'darkshards', 'stalagmite', 'stone', 'darkshards'] }, { gap: 360, depth: 150 });
t = c.next(0, 0); t.flat(520).put('campfire', -300, 0).put('trailsign', -190, 0, { text: 'IT CAME DOWN HERE LONG AGO, AND IT NEVER STOPPED GROWING' }).flat(160).end(); c.hill(t); c.roof(t, 470, { x0: t.x0 + 120 });
// the shaft: hang on to a dandelion, all the way to the bottom
({ x, y } = c); c.glide(1900, { volts: 5 }); c.roof({ x0: x, x: x + 700, surfaceY: () => y }, 520);
t = c.next(0, 720); t.flat(620).ease(320, 170).flat(760).ease(320, -170).flat(260).end(); c.lake(t, t.x0 + 600, t.x - 240, t.y0 + 46); c.bolts(t.x0 + 800, t.y0 + 40, 9, { gap: 56 });
c.level.terrain.push({ id: c.id('t'), points: [[x + 360, y - 1500], [x + 2900, y - 1500], [x + 2900, y + 300], [x + 2300, y + 210], [x + 1700, y + 20], [x + 1100, y - 200], [x + 700, y - 420], [x + 360, y - 500]].map((p) => p.map(Math.round)) });
t = c.stop([['crystal', 400, { width: 80 }], ['husk', 480], ['crystal', 400, { width: 80, offset: 60 }]], { item: 'shield' }); c.roof(t, 380);
t = c.fast((q) => q.flat(320).ease(1400, 660).flat(180).ease(600, -220).flat(220).ease(1400, 620).flat(200).ease(520, -180).flat(360), 340, 4500); c.ice(t, t.x0 + 320, t.x0 + 4600); c.roof(t, 440);
// gates of crystal
t = c.next(0, 0); t.flat(620).put('campfire', -440, 0).put('trailsign', -340, 0, { text: 'RING THE CRYSTALS TO OPEN THE WAY' }).flat(420); gate(t, 'amber'); t.flat(560).put('husk', -120, -20).flat(480); gate(t, 'cyan'); t.flat(420).end(); c.roof(t, 214 + 170); 
{ const [a, b] = c.level.entities.filter((e) => e.type === 'shardrock').slice(-2); for (const e of [a, b]) c.block(e.x - 40, e.y - 260, 80, 262, { style: 'cliff' }); }
({ x, y } = c); c.bolts(x + 60, y - 170, 9, { arc: 90, gap: 62 }); c.ravine(700, 0, 300, (d) => d.put('mole', 0, -20));
t = c.stop([['mole', 340], ['quillback', 320], ['crystal', 360, { width: 110 }], ['husk', 420]], {}); c.roof(t, 390);
// one more slide, down to the light
t = c.fast((q) => q.flat(300).ease(1500, 720).flat(200).ease(560, -190).flat(200).ease(1300, 600).flat(200).kicker(460, 24, 70), 320, 4100); c.ice(t, t.x0 + 300, t.x0 + 4200); c.roof(t, 450, { x1: t.x0 + 3400 });
({ x, y } = c); c.bolts(x + 80, y - 240, 12, { arc: 130, gap: 66 }); c.ravine(900, 80, 320, (d) => d.put('pod', -100, 0, { item: 'volts' }));
t = c.next(0, 0); t.flat(520).put('campfire', -320, 0); c.lift(t, 440, { on: 160 }); t.flat(520).put('pod', -260, 0, { item: 'overdrive' }).end();

// the heart, and the way out
({ x, y } = c);
c.zone(x + 100, 'hollow', 0.36, 'THE HOLLOW HEART', { props: ['darkshards', 'stalagmite', 'darkshards'] });
t = c.next(0, 0);
t.flat(840).put('campfire', -360, 0).put('pod', -230, 0, { item: 'shield' }).put('pod', -160, 0, { item: 'volts' }).flat(660).put('hollowheart', 0, 0, { width: 1040 }).flat(760).flat(320).put('trailsign', -80, 0, { text: 'THE LIGHT WENT UP. STRAIGHT TOWARD THE CITY' }).flat(260).put('stonearch', -110, 0).flat(320).end();

const L = c.finish();
fs.writeFileSync(OUT, formatLevel(L));
console.log(`level7: ${L.terrain.length} terrain, ${L.loops.length} loops, ${L.rails.length} rails, ${L.entities.length} entities, ${L.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of L.zones) console.log(`  ${z.x}  ${z.name}`);
