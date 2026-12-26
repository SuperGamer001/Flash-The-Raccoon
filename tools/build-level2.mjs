// Generates data/levels/level2.json. The JSON is the source of truth once you
// start editing it in the Level Editor, so this refuses to overwrite it unless
// you pass --force.   node tools/build-level2.mjs --force
import fs from 'node:fs';
import { Course } from './course.mjs';
import { formatLevel } from '../src/tools/format.js';

const OUT = new URL('../data/levels/level2.json', import.meta.url);
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error('data/levels/level2.json exists and may hold hand edits. Pass --force to regenerate it.');
  process.exit(1);
}

const c = new Course({ name: 'STORMBREAK', subtitle: 'THE MORNING AFTER', killY: 5200, start: { x: 200, y: 1460 }, seed: 41, music: 'dawn', restore: 0.05, par: 270 });
let t, x, y;
/** End a lower deck in a wall flush with the next island, so the way back up cannot be missed. */
const backstop = (bx, top, deck) => c.block(bx, top, 64, deck - top + 130, { style: 'station' });
const G = JSON.parse(fs.readFileSync(new URL('../data/physics.json', import.meta.url))).gravity;
/** Where a cannon shot is after n frames, relative to the cannon. */
const flight = (deg, v, n) => { const a = (deg * Math.PI) / 180, s = Math.sin(a), k = -Math.cos(a); return [s * 26 + s * v * n, k * 26 + k * v * n + (G * n * (n + 1)) / 2]; };
/** Where it comes down on ground `drop` below the cannon. */
const landing = (deg, v, drop) => { let n = 10; while (flight(deg, v, n)[1] < drop - 29 || flight(deg, v, n + 1)[1] < flight(deg, v, n)[1]) n++; return flight(deg, v, n)[0]; };
/** Volts along the first part of a shot. */
const arcVolts = (cx, cy, deg, v, from, to, step = 5) => { for (let n = from; n <= to; n += step) { const [dx, dy] = flight(deg, v, n); c.add('volts', cx + dx, cy + dy, { count: 1 }); } };

// ======================================================= ZONE 1: DAWN HARBOR
c.zone(0, 'dawn', 0.06, 'DAWN HARBOR', { props: ['bollard', 'lantern', 'house', 'crate', 'airship', 'bollard', 'lamp', 'planter'] });

t = c.island(0, 1500, { main: true });
t.flat(320).put('sign', 0, 0, { text: 'THE SKY IS CLEARER TODAY. NICE WORK, FLASH' })
  .flat(420).volt(7, { dx: -320 }).ease(380, -90).flat(420).put('skitter', -160, -20).put('spring', -30, 0, { power: 17 })
  .flat(130).ease(620, 240).flat(260).put('skitter', -120, -20).volt(5, { dx: -230 }).ease(260, -70).flat(320).put('capsule', -170, 0, { item: 'volts' }).end({ depth: 190 }).trail(1400, 1950);
// boardwalk above the first dip
c.bridge([[1610, 1060], [1820, 1040, 1], [2260, 1040, 1], [2480, 1070]]); c.add('volts', 1720, 1012, { count: 14, gap: 44 }); c.add('gazer', 2060, 920, { range: 90 }); c.add('capsule', 2380, 1052, { item: 'shield' });
c.bridge([[2640, 1130], [3020, 1150]]); c.add('volts', 2680, 1100, { count: 8, gap: 40 });

// piers: hop along the top, or drop to the wet dock and spring back up
({ x, y } = c);
for (const [dx, dy, w] of [[190, -30, 200], [560, -80, 190], [920, -40, 200], [1290, -100, 190]]) c.bridge([[x + dx, y + dy], [x + dx + w, y + dy]]);
c.add('volts', x + 220, y - 66, { count: 4, gap: 42 }); c.add('volts', x + 590, y - 116, { count: 4, gap: 42 }); c.add('volts', x + 950, y - 76, { count: 4, gap: 42 }); c.add('ray', x + 830, y - 190, { range: 150 }); c.add('gazer', x + 1390, y - 230, { range: 40 });
t = c.island(x + 60, y + 330); t.flat(520).put('skitter', -220, -20).flat(420).put('spikes', -300, 0, { width: 80 }).put('capsule', -120, 0, { item: 'volts' }).flat(560).put('urchin', -300, -20).put('spring', -40, 0, { power: 21 }).volt(8, { dx: -1300 }).end({ depth: 120 });
backstop(x + 1558, y - 40, y + 330);
t = c.next(1622, -60);
t.flat(360).put('checkpoint', -220, 0).put('urchin', -40, -20).ease(520, 260).flat(180).loop(180, { boost: 15 }).flat(160).put('skitter', -80, -20).ease(420, -200).flat(300).put('gazer', -150, -130)
  .flat(200).put('sign', -170, 0, { text: 'CLIMB INTO THE CANNON. {JUMP} FIRES IT EARLY' }).flat(160).put('cannon', -110, -34, { angle: 52, power: 20 }).end({ depth: 220 }).trail(420, 900);

// shot across the bay
({ x, y } = c);
let land = landing(52, 20, 34 + 60);
arcVolts(x - 110, y - 34, 52, 20, 8, 70);
c.add('ray', x + 500, y + 190, { range: 260, period: 300 });
t = c.next(land - 110 - 170, 60);
t.flat(620).put('checkpoint', -280, 0).put('skitter', -100, -20).ease(500, -170).flat(260).put('turret', -60, -20).ease(420, 200).flat(240).loop(215, { boost: 18 }).flat(120).put('booster', -50, 0, { power: 16 }).kicker(320, 26, 60).end({ depth: 250 });

// bumper alley: homing dash from one to the next, or run the quay below
({ x, y } = c);
c.add('volts', x + 50, y - 90, { count: 7, gap: 44, arc: 90 });
for (let i = 0; i < 5; i++) c.add('bumper', x + 420 + i * 205, y - 40 - (i % 2) * 46, {});
c.add('volts', x + 420, y - 150, { count: 20, gap: 42 });
t = c.island(x + 260, y + 360); t.flat(480).put('skitter', -160, -20).flat(480).put('lancer', -160, -20).flat(420).put('capsule', -240, 0, { item: 'shield' }).put('spring', -40, 0, { power: 21.5 }).volt(8, { dx: -1200 }).end({ depth: 130 });
backstop(x + 1638, y - 20, y + 360);
t = c.next(1700, -40);
t.flat(420).put('checkpoint', -300, 0).put('gazer', -60, -140).ease(360, -110).flat(180).put('skitter', -60, -20).ease(360, 110).flat(220).put('sign', -120, 0, { text: 'LANCERS GUARD THEIR FRONT. COME FROM ABOVE' }).flat(360).put('lancer', -100, -20).flat(160).end({ depth: 200 }).trail(440, 1300);

// harbour lines: three rails between moored ships
({ x, y } = c);
c.rail([[x + 30, y - 30], [x + 130, y - 26, 1], [x + 560, y + 120, 1], [x + 960, y + 20, 1], [x + 1400, y + 140, 1], [x + 1860, y - 60, 1], [x + 1980, y - 80]]);
c.rail([[x + 700, y - 150], [x + 800, y - 150, 1], [x + 1180, y - 80, 1], [x + 1580, y - 220, 1], [x + 1690, y - 224]]);
c.add('volts', x + 220, y - 30, { count: 7, gap: 42, angle: 23 }); c.add('volts', x + 1040, y + 4, { count: 6, gap: 44, angle: 15 }); c.add('volts', x + 880, y - 172, { count: 9, gap: 42, arc: -44 }); c.add('ray', x + 760, y - 30, { range: 60 }); c.add('gazer', x + 1360, y + 20, { range: 60 });
c.add('platform', x + 420, y + 330, { width: 120, mode: 'x', range: 70, period: 260 }); c.add('platform', x + 1650, y + 230, { width: 110, mode: 'y', range: 110, period: 260 });
t = c.island(x + 120, y + 520); t.flat(560).put('skitter', -200, -20).flat(520).put('spikes', -300, 0, { width: 96 }).put('turret', -60, -20).flat(760).put('capsule', -400, 0, { item: 'overdrive' }).put('spring', -45, 0, { power: 24 }).volt(8, { dx: -1500 }).end({ depth: 140 });
backstop(x + 1958, y - 20, y + 520);
t = c.next(2022, -40);
t.flat(520).put('checkpoint', -380, 0).put('skitter', -120, -20).put('booster', -30, 0, { power: 15 }).ease(700, 330).flat(220).loop(200, { boost: 18 }).loop(150, { boost: 17 }).flat(200).put('urchin', -80, -20).ease(480, -240).flat(260).put('gazer', -120, -130).flat(180).put('cannon', -110, -34, { angle: 38, power: 23 }).end({ depth: 260 }).trail(560, 1240);

// three cannons up the lighthouse
({ x, y } = c);
{
  let cx = x - 110, cy = y - 34; const shots = [[38, 23, 58], [46, 21, 56], [50, 22, 0]];
  shots.forEach(([deg, v, n], i) => { arcVolts(cx, cy, deg, v, 8, (n || 60) - 8, 6); if (!n) return; const [dx, dy] = flight(deg, v, n), [d2, v2] = shots[i + 1]; cx += dx; cy += dy; c.add('cannon', cx, cy, { angle: d2, power: v2, delay: 34 }); c.block(cx - 40, cy + 44, 80, 260 + i * 200, { style: 'station' }); });
  land = landing(50, 22, 140); t = c.island(cx + land - 220, cy + 140, { main: true });
}

// ======================================================= ZONE 2: WINDWARD FIELDS
c.zone(t.x0 - 80, 'windward', 0.09, 'WINDWARD FIELDS', { props: ['turbine', 'tree', 'planter', 'turbine', 'tree', 'house', 'planter', 'tree'] });
t.flat(620).put('checkpoint', -240, 0).put('skitter', -60, -20).ease(980, 470).flat(200).put('booster', -80, 0, { power: 17 }).loop(230, { boost: 20 }).ease(460, -160).ease(460, 160).ease(460, -160).ease(460, 160).flat(160).put('booster', -60, 0, { power: 18 }).flat(260).end({ depth: 280 }).trail(700, 1560);

// first jet stream: run straight off the edge into it
({ x, y } = c);
c.add('gust', x + 1230, y - 50, { width: 2340, height: 300, power: 14 });
c.add('volts', x + 460, y - 40, { count: 9, gap: 48, arc: 90 }); c.add('volts', x + 960, y - 40, { count: 9, gap: 48, arc: -90 }); c.add('volts', x + 1460, y - 40, { count: 9, gap: 48, arc: 90 }); c.add('gazer', x + 1180, y - 130, { range: 0, fire: 'no' }); c.add('gazer', x + 1700, y + 60, { range: 0, fire: 'no' });
t = c.next(2480, 120);
t.flat(560).put('checkpoint', -240, 0).put('sign', -130, 0, { text: 'IN A JET STREAM, UP AND DOWN STEER' }).flat(240).put('lancer', -40, -20).ease(420, -190).flat(320).put('gazer', -140, -140).put('urchin', -60, -20).ease(520, 300).flat(260).put('skitter', -160, -20).put('skitter', -90, -20).flat(140).end({ depth: 230 }).trail(860, 1700);

// rays over the drop; the meadow below leads back up
({ x, y } = c);
for (let i = 0; i < 6; i++) c.add('ray', x + 170 + i * 200, y - 60 - (i % 3) * 26, { range: 24, period: 200, phase: i * 0.17 });
c.add('volts', x + 150, y - 190, { count: 25, gap: 44, arc: 40 });
t = c.island(x + 70, y + 380); t.flat(420).put('skitter', -160, -20).ease(300, 60).flat(360).put('urchin', -200, -20).put('capsule', -90, 0, { item: 'volts' }).ease(260, -60).flat(-0 + 60).put('spring', -30, 0, { power: 22 }).end({ depth: 130 }).trail(420, 1100);
backstop(x + 1468, y - 60, y + 380);
t = c.next(1530, -80);
t.flat(400).put('checkpoint', -280, 0).put('booster', -90, 0, { power: 18 }).ease(820, 400).flat(200).loop(190, { boost: 20 }).loop(260, { boost: 22 }).loop(190, { boost: 20 }).flat(200).put('lancer', -60, -20).ease(400, -170).flat(260).put('booster', -140, 0, { power: 16 }).kicker(320, 24, 60).end({ depth: 270 }).trail(440, 1140);

// turbine towers: updrafts between them
({ x, y } = c);
c.add('volts', x + 50, y - 80, { count: 6, gap: 44, arc: 70 });
c.block(x + 330, y + 240, 460, 90); c.add('fan', x + 560, y + 236, { width: 260, height: 760, power: 9 }); c.add('volts', x + 560, y + 100, { count: 12, gap: 48, angle: -90 }); c.add('bat', x + 440, y - 420);
c.block(x + 800, y - 380, 80, 720); c.y = y - 380; c.x = x + 800;
t = c.next(0, 0);
t.flat(520).put('checkpoint', -300, 0).put('gazer', -120, -130).put('turret', -40, -20).flat(260).ease(340, 120).flat(200).put('skitter', -90, -20).flat(120).put('booster', -60, 0, { power: 15 }).end({ depth: 240 });
({ x, y } = c);
// second stream runs high; a chain of rays and crumbling ledges runs below it
c.add('gust', x + 900, y - 210, { width: 1300, height: 190, power: 15 }); c.add('spring', x - 230, y, { power: 13.5 }); c.add('volts', x + 420, y - 250, { count: 10, gap: 48, arc: 80 }); c.add('volts', x + 960, y - 250, { count: 10, gap: 48, arc: -60 }); c.add('capsule', x + 1660, y - 262, { item: 'overdrive' });
c.bridge([[x + 1560, y - 260], [x + 1960, y - 260]]);
for (let i = 0; i < 4; i++) { c.add('crumble', x + 170 + i * 380, y - 10 + (i % 2) * 24, { width: 120, delay: 30 }); c.add('ray', x + 350 + i * 380, y - 70, { range: 20, period: 220, phase: i * 0.2 }); }
c.add('volts', x + 130, y - 56, { count: 3, gap: 40 }); c.add('volts', x + 510, y - 40, { count: 3, gap: 40 }); c.add('volts', x + 890, y - 56, { count: 3, gap: 40 });
t = c.next(1620, 20);
t.flat(560).put('checkpoint', -380, 0).put('skitter', -160, -20).put('board', -60, 0).put('sign', -240, 0, { text: 'DOWNHILL FROM HERE. TAKE THE BOARD' }).ease(900, 460).flat(260).put('booster', -140, 0, { power: 18 }).put('breakable', 40, 0, { width: 48, height: 90 }).flat(200).ease(320, -110).ease(320, 110).flat(180).loop(240, { boost: 21 }).flat(160).put('booster', -90, 0, { power: 19 }).kicker(340, 24, 60).end({ depth: 270 }).trail(640, 1420, { lift: 34 });
({ x, y } = c);
c.add('volts', x + 50, y - 80, { count: 9, gap: 46, arc: 120 });
t = c.next(440, 80);
t.flat(300).ease(760, 340).flat(220).put('breakable', -70, 0, { width: 48, height: 90 }).flat(260).put('board_end', 0, 0).flat(300).put('gazer', -60, -140).ease(420, -260).flat(320).put('lancer', -130, -20).flat(180).end({ depth: 230 }).trail(330, 1040, { lift: 34 });

// ======================================================= ZONE 3: THUNDERHEAD
t = c.next(200, 30);
c.zone(c.x + 40, 'storm', 0.13, 'THUNDERHEAD', { music: 'storm', props: ['antenna', 'pipe', 'crate', 'lamp', 'antenna', 'billboard', 'crate'] });
t.flat(560).put('checkpoint', -400, 0).put('sign', -270, 0, { text: 'WHEN THE GROUND GLOWS, LIGHTNING IS COMING' }).put('lightning', -60, 0, { offset: 0 }).flat(260).put('lightning', -20, 0, { offset: 85 }).flat(260).put('skitter', -80, -20).ease(300, 90).flat(220).end({ depth: 200 });
t = c.next(200, -70); t.flat(320).put('lightning', -160, 0, { offset: 40 }).volt(5, { dx: -240 }).end({ depth: 140 });
t = c.next(210, 60); t.flat(420).put('lancer', -160, -20).end({ depth: 150 });
t = c.next(200, -60); t.flat(360).put('lightning', -200, 0, { offset: 120 }).put('turret', -60, -20).end({ depth: 150 });
// deck of a beached cloud freighter: low ceiling, turrets, lancers
t = c.next(190, 40);
const shX = c.x + 190, shY = c.y + 40;
t.flat(420).put('checkpoint', -260, 0).put('laser', 60, 0, { length: 190, on: 50, off: 120 }).flat(460).put('lancer', -160, -20).put('laser', 60, 0, { length: 190, on: 50, off: 120, offset: 60 }).flat(420).put('capsule', -240, 0, { item: 'shield' }).put('skitter', -80, -20).flat(80).put('breakable', 0, 0, { width: 48, height: 190 }).flat(420).put('lancer', -160, -20).flat(300).volt(6, { dx: -560 }).end({ depth: 210, flatBottom: true, decor: false });
c.block(shX + 330, shY - 550, 1480, 360, { style: 'station' }); c.add('turret', shX + 980, shY - 190, { mount: 'ceiling' }); c.add('volts', shX + 420, shY - 582, { count: 8, gap: 42 }); c.add('skitter', shX + 900, shY - 570); c.add('volts', shX + 1200, shY - 582, { count: 8, gap: 42 }); c.add('lightning', shX + 1060, shY - 550, { offset: 60, height: 500 });
for (let i = 0; i < 4; i++) c.decor('lamp', shX + 440 + i * 330, shY, {}); for (const [d, dx] of [['antenna', 480], ['pipe', 760], ['billboard', 1140], ['crate', 1500]]) c.decor(d, shX + dx, shY - 550);
({ x, y } = c);
// broken gangways: crumbling planks under strikes
for (let i = 0; i < 6; i++) c.add('crumble', x + 90 + i * 130, y + 4 + Math.round(Math.sin(i * 1.1) * 20), { width: 104, delay: 24 });
c.add('volts', x + 100, y - 56, { count: 16, gap: 46 }); c.add('bat', x + 420, y - 240);
t = c.island(x + 60, y + 340); t.flat(560).put('skitter', -260, -20).flat(330).put('capsule', -260, 0, { item: 'volts' }).put('spring', -45, 0, { power: 20.5 }).volt(8, { dx: -760 }).end({ depth: 120 }); backstop(x + 948, y - 10, y + 340);
t = c.next(1010, -30);
t.flat(420).put('checkpoint', -300, 0).flat(200).put('booster', -80, 0, { power: 19.5 }).flat(120).wallRun(200, 320, 480).volt(7, { dx: -330 }).ease(520, 280).flat(200).loop(200, { boost: 20 }).loop(200, { boost: 20 }).flat(200).put('skitter', -90, -20).flat(160).put('lightning', -60, 0, { offset: 100 }).flat(200).put('lancer', -20, -20).ease(380, -140).flat(260).end({ depth: 270 });
({ x, y } = c);
// storm rail: ride the cable while the sky throws lightning
c.rail([[x + 30, y - 30], [x + 140, y - 24, 1], [x + 620, y + 150, 1], [x + 1080, y + 60, 1], [x + 1560, y + 190, 1], [x + 2060, y - 40, 1], [x + 2180, y - 60]]);
c.add('volts', x + 260, y - 6, { count: 7, gap: 44, angle: 21 }); c.add('volts', x + 1160, y + 50, { count: 7, gap: 44, angle: 16 }); c.add('ray', x + 860, y - 10, { range: 60 }); c.add('gazer', x + 1500, y + 40, { range: 60 });
t = c.island(x + 160, y + 540); t.flat(620).put('lightning', -200, 0, { offset: 20 }).flat(560).put('skitter', -300, -20).put('lightning', -80, 0, { offset: 110 }).flat(840).put('lancer', -420, -20).put('capsule', -220, 0, { item: 'shield' }).put('spring', -45, 0, { power: 24 }).volt(8, { dx: -1700 }).end({ depth: 150 }); backstop(x + 2178, y - 10, y + 540);
t = c.next(2242, -30);
t.flat(540).put('checkpoint', -400, 0).put('capsule', -260, 0, { item: 'shield' }).flat(240).put('sign', -160, 0, { text: 'THE STORM IS RIGHT BEHIND YOU. RUN!' }).flat(120);

// the chase: a wall of cloud at your heels
c.add('tide', t.x - 60, t.y, { length: 8600, speed: 7.5, lead: 660, look: 'storm' });
t.flat(200).put('booster', -60, 0, { power: 17 }).ease(760, 340).flat(240).put('skitter', -140, -20).loop(200, { boost: 21 }).flat(120).ease(420, -160).flat(180).put('booster', -100, 0, { power: 18 }).flat(240).end({ depth: 270 }).trail(1240, 1880);
({ x, y } = c);
c.add('gust', x + 1060, y - 60, { width: 1960, height: 300, power: 15 }); c.add('volts', x + 560, y - 60, { count: 8, gap: 50, arc: 90 }); c.add('volts', x + 1080, y - 60, { count: 8, gap: 50, arc: -90 }); c.add('gazer', x + 1560, y - 130, { range: 0, fire: 'no' });
t = c.next(2100, 130);
t.flat(460).put('checkpoint', -300, 0).put('booster', -200, 0, { power: 17 }).ease(340, -120).ease(340, 120).flat(200).put('breakable', -40, 0, { width: 48, height: 90 }).flat(140).put('booster', -60, 0, { power: 18 }).loop(230, { boost: 22 }).flat(180).put('booster', -100, 0, { power: 18 }).kicker(320, 22, 50).end({ depth: 260 }).trail(480, 1120);
({ x, y } = c);
c.add('volts', x + 40, y - 70, { count: 8, gap: 46, arc: 100 });
t = c.next(420, 90);
t.flat(420).put('booster', -200, 0, { power: 17 }).put('urchin', -20, -20).ease(560, 260).flat(380).put('booster', -240, 0, { power: 18 }).flat(120).put('cannon', -100, -34, { angle: 50, power: 24, delay: 22 }).end({ depth: 240 });
({ x, y } = c);
land = landing(50, 24, 34 - 40); arcVolts(x - 100, y - 34, 50, 24, 8, 90);

// ======================================================= ZONE 4: EYE OF THE STORM
t = c.next(land - 100 - 240, -40);
c.zone(c.x + land - 500, 'calm', 0.16, 'EYE OF THE STORM', { music: 'storm', props: ['column', 'arch', 'lamp', 'planter', 'antenna', 'column', 'planter'] });
t.flat(760).put('checkpoint', -330, 0).put('gazer', -60, -130).ease(360, -140).flat(260).put('lancer', -80, -20).end({ depth: 230 });
({ x, y } = c);
// bumper garden: bounce across, or take the slow lifts below
for (let i = 0; i < 6; i++) c.add('bumper', x + 180 + i * 200, y - 70 - [0, 60, 20, 80, 30, 70][i], { power: 10.5 });
c.add('volts', x + 170, y - 240, { count: 26, gap: 42, arc: 30 });
t = c.island(x + 60, y + 320); t.flat(480).put('skitter', -180, -20).flat(480).put('urchin', -260, -20).put('capsule', -100, 0, { item: 'volts' }).flat(420).put('spring', -45, 0, { power: 20.5 }).volt(8, { dx: -1100 }).end({ depth: 130 }); backstop(x + 1438, y - 30, y + 320);
t = c.next(1502, -50);
t.flat(420).put('checkpoint', -300, 0).ease(520, 260).flat(180).loop(280, { boost: 23 }).flat(200).put('lancer', -60, -20).ease(420, -200).flat(300).put('gazer', -200, -140).put('checkpoint', -20, 0).flat(170).put('cannon', -110, -34, { angle: 45, power: 23 }).end({ depth: 290 }).trail(460, 900);
({ x, y } = c);
{ // sky battery: four cannons in a row
  let cx = x - 110, cy = y - 34; const shots = [[45, 23, 66], [55, 20, 60], [40, 23, 72], [52, 22, 0]];
  shots.forEach(([deg, v, n], i) => { arcVolts(cx, cy, deg, v, 8, (n || 66) - 8, 6); if (!n) return; const [dx, dy] = flight(deg, v, n), [d2, v2] = shots[i + 1]; cx += dx; cy += dy; c.add('cannon', cx, cy, { angle: d2, power: v2, delay: 30 }); c.decor('thruster', cx, cy + 34, { layer: 'back' }); });
  land = landing(52, 22, 500); t = c.island(cx + land - 260, cy + 500, { main: true });
}
// arena and gate
c.zone(t.x0 - 150, 'calm', 0.18, 'THE TEMPEST', { music: 'storm', props: ['column', 'lamp', 'planter', 'arch'] });
t.flat(740).put('checkpoint', -330, 0).put('capsule', -200, 0, { item: 'shield' }).put('capsule', -130, 0, { item: 'volts' }).flat(620).put('tempest', 0, 0, { width: 860 }).flat(720).flat(420).put('goal', -160, 0).flat(260).end({ depth: 320 });

// keep scenery clear of anything the player has to read or touch
const busy = c.level.entities.filter((e) => ['spikes', 'goo', 'spring', 'booster', 'laser', 'lightning', 'cannon', 'sign', 'checkpoint', 'breakable', 'capsule', 'goal'].includes(e.type));
c.level.decor = c.level.decor.filter((d) => d.type === 'thruster' || !busy.some((e) => Math.abs(e.y - d.y) < 60 && Math.abs(e.x - d.x) < 62 + (e.width ?? 0) / 2 + (d.type === 'airship' ? 30 : 0)));

fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, formatLevel(c.level));
console.log(`level2: ${c.level.terrain.length} terrain, ${c.level.loops.length} loops, ${c.level.rails.length} rails, ${c.level.entities.length} entities, ${c.level.decor.length} decor, ends at x=${Math.round(c.x)}`);
for (const z of c.level.zones) console.log(`  ${z.x}  ${z.name}`);
