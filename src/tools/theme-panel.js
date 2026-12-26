// Themes tab of the Level Editor: every colour of a theme, with a live preview scene.
import { h } from './dom.js';
import { THEME_SCHEMA, isWild } from '../render/theme-schema.js';
import { Renderer } from '../render/renderer.js';
import { World } from '../game/world.js';
import { normalizeLevel } from '../game/level.js';
import { askText, askYes } from './dialog.js';

const sample = (theme, wild) => normalizeLevel({
  name: 'preview', start: { x: 250, y: 468 }, killY: 2000, zones: [{ x: -4000, theme, corruption: 0 }],
  terrain: [{ id: 'a', points: [[-200, 500], [420, 500, 1], [640, 430, 1], [1000, 430], [1000, 640], [-200, 640]] }, { id: 'b', open: true, points: [[60, 380], [200, 380]] }],
  loops: [], rails: [{ id: 'r', points: [[470, 330], [560, 350, 1], [680, 350, 1], [760, 330]] }],
  entities: [{ type: 'volts', x: 90, y: 352, count: 3 }, { type: wild ? 'mushroom' : 'spring', x: 390, y: 500 }, { type: wild ? 'pod' : 'capsule', x: 610, y: 432 }],
  decor: wild ? [{ type: 'pine', x: 90, y: 500 }, { type: 'oak', x: 200, y: 500 }, { type: 'bush', x: 320, y: 500 }, { type: 'crag', x: 690, y: 430 }] : [{ type: 'house', x: 90, y: 500 }, { type: 'tree', x: 180, y: 500 }, { type: 'lamp', x: 330, y: 500 }, { type: 'antenna', x: 690, y: 430 }],
});

export class ThemePanel {
  constructor(ed) { this.ed = ed; this.app = ed.app; this.name = ed.level.zones[0].theme; }
  get theme() { return this.app.themes[this.name]; }

  build() {
    const T = this.app.themes, ed = this.ed; if (!T[this.name]) this.name = Object.keys(T)[0];
    const btn = (t, f, title, cls = '') => h('button' + cls, { onclick: f, title }, t);
    this.canvas ??= h('canvas', { style: 'width:100%;display:block;border-radius:6px;image-rendering:pixelated;margin:8px 0' });
    clearTimeout(this.timer); this.timer = setTimeout(() => this.preview(), 0); if (this.app.manual) this.preview();
    const used = ed.level.zones.filter((z) => z.theme === this.name).length;
    return [
      h('select', { style: 'width:100%', onchange: (e) => { this.name = e.target.value; ed.panel(); } }, Object.entries(T).map(([k, t]) => h('option', { value: k, selected: k === this.name }, `${t.label ?? k} (${k})`))),
      this.canvas,
      h('div.row', btn('Duplicate', () => this.duplicate(), 'Start a new theme from this one'), btn('Use for zone in view', () => this.apply()), btn('Revert all', () => this.revert(), 'Back to the saved data/themes.json'), btn('Delete', () => this.remove(), null, '.danger')),
      h('p.dim', used ? `Used by ${used} zone${used > 1 ? 's' : ''} in this level. Save writes data/themes.json too.` : 'Not used in this level yet. Save writes data/themes.json too.'),
      this.input('Name', h('input', { type: 'text', value: this.theme.label ?? this.name, onchange: (e) => { this.theme.label = e.target.value; ed.refreshBar(); } })),
      ...THEME_SCHEMA.flatMap(([title, rows]) => [h('h4', title), ...rows.filter((r) => !['range', 'city'].includes(r[0]) || isWild(this.theme)).map((r) => this.row(r))]),
    ];
  }
  input(label, ...els) { return h('label.field', h('span', label), els.length > 1 ? h('span', { style: 'display:flex;gap:4px' }, els) : els[0]); }
  row([key, label, kind]) {
    const t = this.theme, set = (v, i) => { if (i == null) t[key] = v; else t[key] = t[key].map((c, q) => (q === i ? v : c)); this.changed(); if (key === 'skyline') this.ed.panel(); }, color = (v, title, i) => h('input', { type: 'color', value: v, title, oninput: (e) => set(e.target.value, i) });
    if (Array.isArray(kind)) return h('div.field', h('span', label), h('span', { style: 'display:flex;gap:4px' }, kind.map((n, i) => color(t[key][i], `${label}: ${n.toLowerCase()}`, i))));
    if (kind === 'color') return this.input(label, color(t[key], label));
    if (kind.options) return this.input(label, h('select', { onchange: (e) => set(e.target.value) }, kind.options.map((o) => h('option', { selected: o === t[key] }, o))));
    return this.input(label, h('input', { type: 'range', min: kind.min, max: kind.max, value: t[key] ?? 50, oninput: (e) => set(+e.target.value) }));
  }
  /** Repainting a backdrop takes a moment, so wait for a pause in the dragging. */
  changed() { clearTimeout(this.timer); const go = () => { if (this.ed.closed) return; this.ed.themesEdited(); this.preview(true); }; if (this.app.manual) go(); else this.timer = setTimeout(go, 140); }

  preview(repaint = false) {
    if (this.ed.closed) return;
    const S = this.ed.S; S.preview ??= new Renderer(this.canvas, { themes: this.app.themes, animations: this.app.animations, sheets: this.app.sheets });
    const r = S.preview; r.canvas = this.canvas; this.canvas.width = r.view.width; this.canvas.height = r.view.height;
    if (repaint) r.themesChanged();
    const L = sample(this.name, isWild(this.theme)); r.setLevel(L); r.render(new World(L, { physics: this.app.physics, animations: this.app.animations }), 1, { hud: false, cam: { x: -60, y: 90 } }); r.present();
  }

  async duplicate() {
    const label = (await askText('Name for the new theme', (this.theme.label ?? this.name) + ' copy'))?.trim(); if (!label) return;
    let key = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'theme', n = 2; const base = key; while (this.app.themes[key]) key = `${base}-${n++}`;
    this.app.themes[key] = { ...structuredClone(this.theme), label }; this.name = key; this.ed.refreshBar(); this.ed.panel();
  }
  apply() { const ed = this.ed, v = ed.S.v, x = v.x + v.w / v.zoom / 2, L = ed.level; let z = L.zones[0]; for (const q of L.zones) if (q.x <= x) z = q; z.theme = this.name; ed.commit(); this.app.toast(`${z.name || 'This zone'} now uses ${this.theme.label ?? this.name}`); }
  async revert() { if (!(await askYes('Throw away all theme changes since the last save?', 'Revert'))) return; this.ed.setThemes(JSON.parse(this.ed.S.themesDisk)); }
  async remove() {
    const T = this.app.themes, L = this.ed.level;
    if (Object.keys(T).length < 2) { this.app.toast('Keep at least one theme'); return; }
    if ([...L.zones, ...L.terrain, ...L.loops, ...L.rails, ...L.decor].some((o) => o.theme === this.name)) { this.app.toast('This level still uses that theme. Switch those zones or pieces first.'); return; }
    if (!(await askYes(`Delete the theme ${this.theme.label ?? this.name}? Other levels that use it will fall back to the first theme.`, 'Delete'))) return;
    delete T[this.name]; this.ed.themesEdited(); this.ed.panel();
  }
}
