// What a theme is made of. The Level Editor builds its colour form from this and
// the CLI checks theme files against it.

/** Backdrops of the planet's ground: from above, between trees, open country with the mountains behind it, and inside a cave. */
export const WILD_SKYLINES = ['valley', 'forest', 'peaks', 'cavern'];
/** Is this a place on the ground, away from the city? */
export const isWild = (th) => WILD_SKYLINES.includes(th?.skyline);
/** The integrity bar, on the HUD and on the results screen: one for the city and one for the land below it. Both are put away for now. true brings one back. */
export const SHOW_INTEGRITY = { city: false, land: false };
export const showsIntegrity = (th) => (isWild(th) ? SHOW_INTEGRITY.land : SHOW_INTEGRITY.city);

export const THEME_SCHEMA = [
  ['Sky', [
    ['sky', 'Sky', ['Top', 'Upper', 'Lower', 'Horizon']], ['cloud', 'Clouds', ['Light', 'Middle', 'Shade']],
    ['sun', 'Sun', { options: ['sun', 'moon', 'flare', 'planet', 'eye', 'none'] }], ['sunColor', 'Sun colour', 'color'], ['sunX', 'Sun X', { min: 0, max: 640 }], ['sunY', 'Sun Y', { min: 0, max: 360 }],
    ['weather', 'Weather', { options: ['none', 'petals', 'fireflies', 'rain', 'leaves', 'pollen', 'snow', 'ash'], optional: true }],
  ]],
  ['Backdrop', [
    ['skyline', 'Skyline', { options: ['spires', 'blocks', 'domes', 'turbines', 'shards', ...WILD_SKYLINES] }], ['far', 'Far away', ['Lit side', 'Dark side', 'Windows or snow']], ['mid', 'Nearer', ['Lit side', 'Dark side', 'Windows or treetops']], ['rock', 'Rock', ['Shade', 'Middle', 'Light']],
    ['range', 'Mountain size', { min: 0, max: 100, optional: true }], ['city', 'City in the sky', { min: 0, max: 100, optional: true }],
  ]],
  ['Ground', [
    ['capStyle', 'Surface', { options: ['grass', 'wood', 'plate', 'rust', 'crystal', 'turf', 'moss', 'stone', 'snow'] }], ['cap', 'Surface colours', ['Shade', 'Middle', 'Light']], ['bodyStyle', 'Walls', { options: ['panel', 'girder', 'hull', 'plate', 'glitch', 'soil', 'cliff', 'bark'] }], ['body', 'Wall colours', ['Darkest', 'Dark', 'Middle', 'Light']],
  ]],
  ['Details', [
    ['trim', 'Trim', ['Shade', 'Light']], ['glow', 'Glow', 'color'], ['accent', 'Accent', 'color'], ['foliage', 'Plants', ['Shade', 'Middle', 'Light']],
  ]],
];
const HEX = /^#[0-9a-f]{6}$/i;

export function validateThemes(themes) {
  const out = [];
  if (!Object.keys(themes).length) out.push('there are no themes');
  for (const [name, t] of Object.entries(themes)) for (const [, rows] of THEME_SCHEMA) for (const [key, , kind] of rows) {
    const v = t[key], bad = Array.isArray(kind) ? !Array.isArray(v) || v.length !== kind.length || !v.every((c) => HEX.test(c)) : kind === 'color' ? !HEX.test(v) : kind.options ? !(kind.optional && v === undefined) && !kind.options.includes(v) : !(kind.optional && v === undefined) && !(v >= kind.min && v <= kind.max);
    if (bad) out.push(`theme "${name}": ${key} is ${JSON.stringify(v)}, expected ${Array.isArray(kind) ? `${kind.length} colours like "#aabbcc"` : kind === 'color' ? 'a colour like "#aabbcc"' : kind.options ? kind.options.join(', ') : `${kind.min} to ${kind.max}`}`);
  }
  return out;
}
