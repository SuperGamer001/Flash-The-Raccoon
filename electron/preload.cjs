const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ftr', {
  mode: process.argv.find((a) => a.startsWith('--ftr-mode='))?.split('=')[1] ?? 'game',
  driven: process.argv.includes('--ftr-driven'),
  save: (rel, data) => ipcRenderer.invoke('ftr:save', rel, data),
  list: (dir) => ipcRenderer.invoke('ftr:list', dir),
  quit: () => ipcRenderer.send('ftr:quit'),
  fullscreen: () => ipcRenderer.send('ftr:fullscreen'),
});
