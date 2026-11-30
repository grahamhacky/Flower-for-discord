'use strict';
/* Bridge for the Flower layer only. Discord's own page gets no access to any of this. */
const { contextBridge, ipcRenderer } = require('electron');

const call = async (channel, ...args) => {
  const r = await ipcRenderer.invoke(channel, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
const on = (channel, cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('flower', {
  settings: { get: () => call('settings:get'), set: (p) => call('settings:set', p), export: () => call('settings:export'), import: () => call('settings:import'), onChanged: (cb) => on('settings:changed', cb) },
  plugins: { list: () => call('plugins:list') },
  themes: {
    list: () => call('themes:list'), openFolder: () => call('themes:openFolder'),
    import: () => call('themes:import'), fromUrl: (u) => call('themes:fromUrl', u), remove: (id) => call('themes:remove', id), onChanged: (cb) => on('themes:changed', cb),
  },
  wallpaper: { choose: () => call('wallpaper:choose'), clear: () => call('wallpaper:clear'), preview: () => call('wallpaper:preview') },
  hotkeys: { status: () => call('hotkeys:status') },
  discord: {
    reload: () => call('discord:reload'), state: () => call('discord:state'),
    clearCache: () => call('discord:clearCache'), signOut: () => call('discord:signOut'),
    focus: () => ipcRenderer.send('discord:focus'),
    onState: (cb) => on('discord:state', cb),
  },
  app: { info: () => call('app:info'), relaunch: () => call('app:relaunch'), copy: (t) => call('copy', t), onStats: (cb) => on('stats', cb), onQuiet: (cb) => on('quiet', cb) },
  ui: {
    mode: (m) => ipcRenderer.send('ui:mode', m),
    onToggle: (cb) => on('panel:toggle', cb), onOpen: (cb) => on('panel:open', cb), onClose: (cb) => on('panel:close', cb),
    badge: (dataUrl, count) => ipcRenderer.send('badge:image', dataUrl, count),
  },
  picker: { onOpen: (cb) => on('picker:open', cb), result: (choice) => ipcRenderer.send('picker:result', choice) },
  updater: {
    download: () => call('update:download'), install: () => call('update:install'),
    onAvailable: (cb) => on('update:available', cb), onProgress: (cb) => on('update:progress', cb), onReady: (cb) => on('update:ready', cb),
  },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    onMaximized: (cb) => on('window:maximized', cb),
    onPinned: (cb) => on('window:pinned', cb),
  },
});
