// How a round in an arena ended, in words. No DOM in here.

import { TEAMS } from './games.js';
import { standings, timeAsIt, hiders, HIDE } from './rules.js';
import { clock } from '../game/save.js';

const time = (ms) => clock((ms * 60) / 1000), some = (n, word) => `${n} ${word}${n === 1 ? '' : 'S'}`;

/** The headline: { text, color, won }. won is about me. */
export function verdict(game, s, me, nameOf) {
  const t = s.over ?? 0, first = standings(game, s, t).filter((q) => q.place === 1), won = first.some((q) => q.id === me);
  if (s.teams) { if (s.score[0] === s.score[1]) return { text: `A DRAW, ${s.score[0]} : ${s.score[1]}`, color: '#ffffff', won: false }; const k = s.score[0] > s.score[1] ? 0 : 1; return { text: `${TEAMS[k].name} WINS ${s.score[k]} : ${s.score[1 - k]}`, color: TEAMS[k].hex, won: s.teams[me] === k }; }
  if (game === 'hide') { const n = hiders(s).length; return n ? { text: s.seek.includes(me) ? `${n} GOT AWAY` : 'THEY NEVER FOUND YOU', color: '#8dffb0', won: !s.seek.includes(me) } : { text: s.first.includes(me) ? 'YOU FOUND THEM ALL' : 'EVERYBODY WAS FOUND', color: '#ffc52e', won: s.first.includes(me) }; }
  return { text: won ? 'YOU WIN' : first.length ? `${nameOf(first[0].id)} WINS` : 'NOBODY WINS', color: won ? '#8dffb0' : '#ffc52e', won };
}
/** What somebody did, for the right side of their row. */
export function deeds(game, s, id) {
  switch (game) {
    case 'tag': return `${time(timeAsIt(s, id, s.over ?? 0))} AS IT`;
    case 'hide': { const n = s.finds[id] ?? 0, found = n ? `, FOUND ${n}` : ''; return s.first.includes(id) ? `SEEKER${found}` : id in s.found ? `HID FOR ${time(s.found[id] - HIDE.count)}${found}` : s.seek.includes(id) ? `CAME LATE${found}` : 'NEVER FOUND'; }
    case 'flag': return `${some(s.caps[id] ?? 0, 'FLAG')}, ${some(s.hits[id] ?? 0, 'HIT')}`;
    case 'volley': return some(s.points[id] ?? 0, 'POINT');
  }
}
