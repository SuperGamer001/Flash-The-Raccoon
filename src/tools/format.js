// File formats, shared by the in-game tools and the CLI. One item per line, so
// hand edits stay easy and a diff shows exactly what a tool changed.

const line = (v) => JSON.stringify(v);

export function formatLevel(l) {
  return '{\n' + Object.entries(l).map(([k, v]) => `  ${line(k)}: ` + (Array.isArray(v) ? (v.length ? `[\n${v.map((i) => '    ' + line(i)).join(',\n')}\n  ]` : '[]') : line(v))).join(',\n') + '\n}\n';
}

export function formatAnimations(a) {
  const block = (o) => '{\n' + Object.entries(o).map(([k, v]) => `    ${line(k)}: ${line(v)}`).join(',\n') + '\n  }';
  return `{\n  "format": 1,\n  "sheet": ${line(a.sheet)},\n  "speeds": ${line(a.speeds)},\n  "animations": ${block(a.animations)},\n  "states": ${block(a.states)}\n}\n`;
}

export function formatThemes(t) {
  return '{\n' + Object.entries(t).map(([k, th]) => `  ${line(k)}: {\n${Object.entries(th).map(([p, v]) => `    ${line(p)}: ${line(v)}`).join(',\n')}\n  }`).join(',\n') + '\n}\n';
}

export function formatSounds(s) { return '{\n' + Object.entries(s).map(([k, v]) => `  ${line(k)}: ${line(v)}`).join(',\n') + '\n}\n'; }

export function formatMusic(m) {
  const block = (o, pad) => `{\n${Object.entries(o).map(([k, v]) => `${pad}  ${line(k)}: ${line(v)}`).join(',\n')}\n${pad}}`;
  const song = (s) => `{\n${Object.entries(s).map(([k, v]) => `    ${line(k)}: ` + (k === 'parts' ? `{\n${Object.entries(v).map(([n, p]) => `      ${line(n)}: ${block(p, '      ')}`).join(',\n')}\n    }` : line(v))).join(',\n')}\n  }`;
  return '{\n' + Object.entries(m).map(([k, s]) => `  ${line(k)}: ${song(s)}`).join(',\n') + '\n}\n';
}

/** Change an object in place, so everything already holding it sees the new content. */
export function replaceContents(target, source) {
  for (const k of Object.keys(target)) delete target[k];
  return Object.assign(target, source);
}

/** Undo and redo over JSON snapshots. */
export class History {
  constructor(json, extra = null) { this.now = { json, extra }; this.past = []; this.future = []; }
  /** Returns false when nothing changed. */
  commit(json, extra = null) {
    if (json === this.now.json) { this.now.extra = extra; return false; }
    this.past.push(this.now); if (this.past.length > 150) this.past.shift();
    this.now = { json, extra }; this.future = [];
    return true;
  }
  undo() { if (!this.past.length) return null; this.future.push(this.now); return (this.now = this.past.pop()); }
  redo() { if (!this.future.length) return null; this.past.push(this.now); return (this.now = this.future.pop()); }
}
