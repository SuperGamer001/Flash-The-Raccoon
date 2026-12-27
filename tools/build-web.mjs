#!/usr/bin/env node
// Puts the web version of the game into dist/web: the page, the code, the levels and the
// pictures, as they are. There is nothing to compile. The backend in server/ is not part of
// it, and neither is anything else from this folder.
//
//   npm run web
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The page for a website: it knows the version, which the desktop app gets from Electron. */
export const webPage = (html, version) => html.replace('<meta name="version" content="">', `<meta name="version" content="${version}">`);

// frame-ancestors only works as a header. The rest of the rules are in index.html
const HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: frame-ancestors 'none'
  Cache-Control: no-cache
`;

export function buildWeb(out = path.join(ROOT, 'dist', 'web')) {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  for (const d of ['src', 'data', 'assets']) fs.cpSync(path.join(ROOT, d), path.join(out, d), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), webPage(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), version).replace(' http://localhost:8787 ws://localhost:8787', '')); fs.writeFileSync(path.join(out, '_headers'), HEADERS);
  const list = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name)); return { out, version, files: list, size: list.reduce((n, f) => n + fs.statSync(f).size, 0) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const r = buildWeb(); console.log(`dist/web: ${r.files.length} files, ${(r.size / 1e6).toFixed(1)} MB, version ${r.version}`); }
