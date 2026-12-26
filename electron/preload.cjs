const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ftr', {
  mode: process.argv.find((a) => a.startsWith('--ftr-mode='))?.split('=')[1] ?? 'game',
  driven: process.argv.includes('--ftr-driven'),
  dev: process.argv.includes('--ftr-dev'),
  version: process.argv.find((a) => a.startsWith('--ftr-version='))?.split('=')[1] ?? '',
  platform: process.platform,
  save: (rel, data) => ipcRenderer.invoke('ftr:save', rel, data),
  list: (dir) => ipcRenderer.invoke('ftr:list', dir),
  quit: () => ipcRenderer.send('ftr:quit'),
  /** Pass true or false to change it. Resolves to whether the window fills the screen now. */
  fullscreen: (on) => ipcRenderer.invoke('ftr:fullscreen', on),
  onFullscreen: (fn) => ipcRenderer.on('ftr:fullscreen', (_e, on) => fn(on)),
});
