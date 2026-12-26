// What a theme is made of. The Level Editor builds its colour form from this and
// the CLI checks theme files against it.

export const THEME_SCHEMA = [
  ['Sky', [
    ['sky', 'Sky', ['Top', 'Upper', 'Lower', 'Horizon']], ['cloud', 'Clouds', ['Light', 'Middle', 'Shade']],
    ['sun', 'Sun', { options: ['sun', 'moon', 'flare', 'planet', 'eye', 'none'] }], ['sunColor', 'Sun colour', 'color'], ['sunX', 'Sun X', { min: 0, max: 640 }], ['sunY', 'Sun Y', { min: 0, max: 360 }],
    ['weather', 'Weather', { options: ['none', 'petals', 'fireflies', 'rain'], optional: true }],
  ]],
  ['City', [
    ['skyline', 'Skyline', { options: ['spires', 'blocks', 'domes', 'turbines', 'shards'] }], ['far', 'Far city', ['Lit side', 'Dark side', 'Windows']], ['mid', 'Near city', ['Lit side', 'Dark side', 'Windows']], ['rock', 'Island rock', ['Shade', 'Middle', 'Light']],
  ]],
  ['Ground', [
    ['capStyle', 'Surface', { options: ['grass', 'wood', 'plate', 'rust', 'crystal'] }], ['cap', 'Surface colours', ['Shade', 'Middle', 'Light']], ['bodyStyle', 'Walls', { options: ['panel', 'girder', 'hull', 'plate', 'glitch'] }], ['body', 'Wall colours', ['Darkest', 'Dark', 'Middle', 'Light']],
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
    const v = t[key], bad = Array.isArray(kind) ? !Array.isArray(v) || v.length !== kind.length || !v.every((c) => HEX.test(c)) : kind === 'color' ? !HEX.test(v) : kind.options ? !(kind.optional && v === undefined) && !kind.options.includes(v) : !(v >= kind.min && v <= kind.max);
    if (bad) out.push(`theme "${name}": ${key} is ${JSON.stringify(v)}, expected ${Array.isArray(kind) ? `${kind.length} colours like "#aabbcc"` : kind === 'color' ? 'a colour like "#aabbcc"' : kind.options ? kind.options.join(', ') : `${kind.min} to ${kind.max}`}`);
  }
  return out;
}
