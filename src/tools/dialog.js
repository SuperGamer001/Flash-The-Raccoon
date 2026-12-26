// Small modal questions. window.prompt does not exist in Electron.
import { h } from './dom.js';

function ask(content, okLabel, read) {
  return new Promise((done) => {
    const d = h('dialog', { style: 'background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;min-width:320px' }, h('form', { onsubmit: (e) => { e.preventDefault(); const v = read(); d.remove(); done(v); } }, content, h('div.row', { style: 'justify-content:flex-end;margin-top:14px' }, h('button', { type: 'button', onclick: () => d.close() }, 'Cancel'), h('button.primary', { type: 'submit' }, okLabel))));
    d.onclose = () => { d.remove(); done(null); };
    document.body.append(d); d.showModal(); d.querySelector('input')?.select();
  });
}
export function askText(title, value = '') { const i = h('input', { type: 'text', value, style: 'width:100%;margin-top:8px', required: true }); return ask([h('div', title), i], 'OK', () => i.value); }
export function askYes(question, okLabel = 'OK') { return ask([h('div', question)], okLabel, () => true); }
