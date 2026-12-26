const { app, BrowserWindow, ipcMain, protocol, Menu, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const drive = arg('drive');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };

// Serve the project over a real origin so ES modules and fetch work without a web server.
protocol.registerSchemesAsPrivileged([{ scheme: 'ftr', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/** Resolve a project-relative path, refusing anything outside the given folders. */
function inside(rel, folders) {
  const full = path.resolve(ROOT, rel);
  return folders.some((f) => full.startsWith(path.resolve(ROOT, f) + path.sep)) ? full : null;
}

app.whenReady().then(async () => {
  protocol.handle('ftr', async (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html';
    const full = rel === 'index.html' ? path.join(ROOT, 'index.html') : inside(rel, ['src', 'data', 'assets', 'captures']);
    if (!full) return new Response('forbidden', { status: 403 });
    try { return new Response(await fs.promises.readFile(full), { headers: { 'content-type': TYPES[path.extname(full)] ?? 'application/octet-stream', 'cache-control': 'no-store' } }); }
    catch { return new Response('not found', { status: 404 }); }
  });

  // The tools save straight into data/ and captures/, and nowhere else.
  ipcMain.handle('ftr:save', async (_e, rel, data) => {
    const full = inside(rel, ['data', 'captures']);
    if (!full || !/\.(json|png)$/.test(full)) return { ok: false, error: 'can only write .json or .png files in data/ and captures/' };
    try {
      await fs.promises.mkdir(path.dirname(full), { recursive: true });
      if (/^data[\\/]/.test(rel) && fs.existsSync(full)) { // keep the previous version next to captures
        const bak = path.join(ROOT, 'captures', 'backup'); await fs.promises.mkdir(bak, { recursive: true });
        await fs.promises.copyFile(full, path.join(bak, path.basename(full)));
      }
      const png = typeof data === 'string' && data.startsWith('data:image/png;base64,');
      await fs.promises.writeFile(full, png ? Buffer.from(data.slice(22), 'base64') : data);
      return { ok: true, path: full };
    } catch (e) { return { ok: false, error: String(e.message ?? e) }; }
  });
  ipcMain.handle('ftr:list', async (_e, dir) => { const full = inside(dir + '/x', ['data', 'captures']); if (!full) return []; try { return (await fs.promises.readdir(path.dirname(full))).filter((f) => f.endsWith('.json')); } catch { return []; } });
  ipcMain.on('ftr:quit', () => app.quit());
  ipcMain.on('ftr:fullscreen', () => win.setFullScreen(!win.isFullScreen()));

  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, minWidth: 640, minHeight: 360, backgroundColor: '#0b0818', title: 'Flash the Racoon', show: !drive,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', additionalArguments: [`--ftr-mode=${arg('mode') ?? 'game'}`, ...(drive ? ['--ftr-driven'] : [])] },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
    if (i.key === 'F5') { win.webContents.reload(); e.preventDefault(); }
  });
  if (drive) win.webContents.setAudioMuted(true); // automated checks never make noise
  if (drive) win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.log(`[ftr] ${e.level}: ${e.message}`); });
  await win.loadURL('ftr://app/index.html');
  if (drive) runDrive(win).then((bad) => app.exit(bad ? 1 : 0));
});

app.on('window-all-closed', () => app.quit());

/** Scripted session for automated checks. See `node tools/ftr.mjs help`. */
async function runDrive(win) {
  const steps = JSON.parse(fs.readFileSync(drive, 'utf8')).steps, js = (c) => win.webContents.executeJavaScript(c, true);
  let bad = 0;
  try {
    for (let i = 0; i < 200 && !(await js('!!window.game?.ready')); i++) await new Promise((r) => setTimeout(r, 50));
    for (const s of steps) {
      if (s.visible) win.showInactive(); // hidden windows get almost no animation frames
      if (s.wait) await new Promise((r) => setTimeout(r, s.wait));
      if (s.eval) console.log('[ftr] ' + JSON.stringify(await js(s.eval)));
      if (s.key) { for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: s.key, modifiers: s.mods ?? [] }); await new Promise((r) => setTimeout(r, 120)); }
      // real mouse input: { "click": [x, y] } or { "drag": [[x, y], [x, y], ...] }, with optional "mods" and "button"
      if (s.click || s.drag) {
        const pts = s.drag ?? [s.click], o = { button: s.button ?? 'left', clickCount: 1, modifiers: s.mods ?? [] }, held = { ...o, modifiers: [...o.modifiers, `${o.button}buttondown`] };
        const at = (type, [x, y], q) => { win.webContents.sendInputEvent({ type, x, y, ...q }); return new Promise((r) => setTimeout(r, 25)); };
        await at('mouseMove', pts[0], { modifiers: o.modifiers }); await at('mouseDown', pts[0], o);
        for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 4; k++) await at('mouseMove', [0, 1].map((q) => Math.round(pts[i - 1][q] + ((pts[i][q] - pts[i - 1][q]) * k) / 4)), held);
        await at('mouseUp', pts[pts.length - 1], o);
      }
      if (s.level || s.at || s.run || s.replay || s.until || s.overlay !== undefined) { const r = await js(`window.game.drive(${JSON.stringify(s)})`); if (r) console.log('[ftr] ' + JSON.stringify(r)); }
      if (s.shot) { const out = path.resolve(ROOT, s.shot); fs.writeFileSync(out, Buffer.from((await js('window.game.snapshot()')).slice(22), 'base64')); console.log('[ftr] ' + out); }
      if (s.page) { await win.webContents.capturePage(undefined, { stayHidden: true }); await new Promise((r) => setTimeout(r, 250)); const out = path.resolve(ROOT, s.page), img = await win.webContents.capturePage(undefined, { stayHidden: true }); fs.writeFileSync(out, img.toPNG()); console.log(`[ftr] ${out} ${img.getSize().width}x${img.getSize().height}`); }
    }
  } catch (e) { console.log('[ftr] FAILED ' + (e.stack ?? e)); bad = 1; }
  return bad;
}
