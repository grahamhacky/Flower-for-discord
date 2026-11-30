'use strict';
/*
 * Flower Discord — main process.
 * One frameless window holding two views: Discord's web app, and the Flower layer on top of it.
 * The Flower layer is a thin title bar most of the time, and grows to cover the window for the
 * bloom intro, the Flower panel, and the screen-share picker.
 */
const path = require('path');
const fs = require('fs');
const {
  app, BaseWindow, WebContentsView, ipcMain, session, shell, Tray, Menu, nativeImage,
  desktopCapturer, dialog, clipboard, globalShortcut, net,
} = require('electron');
const store = require('./src/store');
const themes = require('./src/themes');
const plugins = require('./src/plugins');
const flowerBg = require('./src/flowerbg');
const { isQuiet, BRANCH_URLS, isDiscordUrl, isAppUrl, parseTitle, relaxCsp, chromeUserAgent, clamp } = require('./src/util');

let autoUpdater = null;
try { autoUpdater = require('electron-updater').autoUpdater; } catch { /* dev without the dep */ }

const TITLE_H = 38;
const IS_WIN = process.platform === 'win32';
const ICON = path.join(__dirname, 'build', 'icon.png');
const TEST_URL = process.env.FLOWER_DISCORD_URL || null; // lets tests point Discord's view at a local page

store.init(app.getPath('userData'));
const boot = store.load();
if (!boot.hardwareAcceleration) app.disableHardwareAcceleration();
if (IS_WIN) app.setAppUserModelId('dev.flowerclient.discord');

const THEMES_DIR = path.join(app.getPath('userData'), 'themes');
const WALLPAPER = path.join(app.getPath('userData'), 'wallpaper.jpg');
let wallpaperData = null; // cached data URL
const startHidden = process.argv.includes('--hidden') && boot.startMinimized;

let win = null;
let ui = null; // Flower layer
let dc = null; // Discord
let tray = null;
let quitting = false;
let uiMode = boot.intro && !startHidden ? 'full' : 'bar';
let cssKeys = [];
let pendingPick = null;
let discordState = { loaded: false, failed: null, title: '', mentions: 0, unread: false };
const blocked = { noTrack: 0, silentTyping: 0 };

/* ---------------- single instance ---------------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
}

function send(channel, payload) {
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send(channel, payload);
}

function discordUrl() {
  return TEST_URL || BRANCH_URLS[store.load().branch] || BRANCH_URLS.stable;
}

/* ---------------- themes folder ---------------- */
function ensureThemesDir() {
  if (fs.existsSync(THEMES_DIR)) return;
  fs.mkdirSync(THEMES_DIR, { recursive: true });
  const bundled = path.join(__dirname, 'themes');
  try {
    for (const f of fs.readdirSync(bundled)) fs.copyFileSync(path.join(bundled, f), path.join(THEMES_DIR, f));
  } catch { /* nothing bundled */ }
}

let themeWatch = null;
function watchThemes() {
  try {
    themeWatch = fs.watch(THEMES_DIR, { persistent: false }, (_ev, file) => {
      const s = store.load();
      if (file && s.theme === 'file:' + file) applyCss();
      clearTimeout(watchThemes.t);
      watchThemes.t = setTimeout(() => send('themes:changed'), 300);
    });
  } catch { /* folder watch unsupported */ }
}

/* ---------------- Discord session ---------------- */
function setupSession() {
  const ses = session.fromPartition('persist:discord');
  ses.setUserAgent(chromeUserAgent(process.platform, process.versions.chrome));

  const ALLOWED = new Set(['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'pointerLock', 'display-capture', 'speaker-selection', 'idle-detection', 'window-management']);
  const trusted = (u) => isDiscordUrl(u || '') || (!!TEST_URL && String(u || '').startsWith('file://'));
  ses.setPermissionRequestHandler((_wc, perm, cb, details) => cb(ALLOWED.has(perm) && trusted(details.requestingUrl || details.securityOrigin)));
  ses.setPermissionCheckHandler((_wc, perm, origin) => ALLOWED.has(perm) && trusted(origin));

  ses.webRequest.onBeforeRequest({ urls: ['*://*.discord.com/*', '*://discord.com/*', '*://*.sentry.io/*'] }, (details, cb) => {
    const hit = plugins.shouldBlock(details.url, store.load());
    if (hit) {
      blocked[hit] = (blocked[hit] || 0) + 1;
      clearTimeout(setupSession.t);
      setupSession.t = setTimeout(() => send('stats', { ...blocked }), 400);
      return cb({ cancel: true });
    }
    cb({});
  });

  ses.webRequest.onHeadersReceived({ urls: ['*://*.discord.com/*', '*://discord.com/*'] }, (details, cb) => {
    if (details.resourceType !== 'mainFrame' || !details.responseHeaders) return cb({});
    const headers = { ...details.responseHeaders };
    for (const k of Object.keys(headers)) {
      if (k.toLowerCase() === 'content-security-policy') headers[k] = headers[k].map(relaxCsp);
    }
    cb({ responseHeaders: headers });
  });

  ses.setDisplayMediaRequestHandler(async (_req, callback) => {
    let sources = [];
    try {
      sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 400, height: 225 }, fetchWindowIcons: true });
    } catch (e) {
      console.error('[flower] capture sources', e);
    }
    if (!sources.length) { try { callback({}); } catch {} return; }
    if (pendingPick) { try { pendingPick.resolve(null); } catch {} }
    const choice = await new Promise((resolve) => {
      pendingPick = { resolve };
      showWindow();
      send('picker:open', {
        audio: IS_WIN && store.load().shareAudio,
        audioSupported: IS_WIN,
        sources: sources.map((s) => ({
          id: s.id, name: s.name, kind: s.id.startsWith('screen') ? 'screen' : 'window',
          thumb: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : null,
          icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
        })),
      });
    });
    pendingPick = null;
    const src = choice && sources.find((s) => s.id === choice.id);
    try {
      if (!src) return callback({});
      if (IS_WIN && choice.audio !== undefined && choice.audio !== store.load().shareAudio) store.save({ shareAudio: !!choice.audio });
      callback(IS_WIN && choice.audio ? { video: src, audio: 'loopback' } : { video: src });
    } catch (e) { console.error('[flower] share', e); }
  }, { useSystemPicker: false });

  ses.setSpellCheckerEnabled(!!store.load().spellcheck);
  return ses;
}

/* ---------------- CSS injection ---------------- */
async function applyCss() {
  if (!dc || dc.webContents.isDestroyed()) return;
  const s = store.load();
  const wc = dc.webContents;
  const old = cssKeys;
  cssKeys = [];
  const w = s.wallpaper || {};
  const wallCss = w.on && w.file ? themes.wallpaperCss(readWallpaper(), w.dim, w.blur) : '';
  const fb = s.flowerBg && s.flowerBg.on ? themes.flowerBgCss(s.theme, s.customTheme) : '';
  const parts = [themes.cssFor(s.theme, THEMES_DIR, s.customTheme), themes.accentCss(s.accent), fb, wallCss, s.focus ? FOCUS_CSS : '', plugins.cssFor(s), s.quickCss || ''].filter((c) => c && c.trim());
  // one sheet, so later parts (accent, plugins, Quick CSS) always win over the theme
  if (parts.length) {
    try { cssKeys.push(await wc.insertCSS(parts.join('\n\n'), { cssOrigin: 'author' })); } catch (e) { console.error('[flower] css', e.message); }
  }
  for (const k of old) { try { await wc.removeInsertedCSS(k); } catch { /* page reloaded */ } }
}

// Focus mode: just the conversation. Ctrl Shift B, the tray, or Settings.
const FOCUS_CSS = `/* Flower Discord — focus mode */
nav[aria-label="Servers sidebar"], [class*="guilds_"], [class*="sidebar_"]:has(nav[aria-label*="hannels"]), [class*="sidebar_"]:has([class*="privateChannels"]),
[class*="membersWrap"], aside[class*="members"], [class*="nowPlayingColumn"] { display: none !important; }`;

/* ---------------- living flower ---------------- */
function applyFlowerBg() {
  if (!dc || dc.webContents.isDestroyed()) return;
  const s = store.load();
  const code = s.flowerBg && s.flowerBg.on ? flowerBg.startScript(flowerBg.optionsFor(s, uiMode === 'full')) : flowerBg.STOP;
  dc.webContents.executeJavaScript(code).catch((e) => console.error('[flower] flower bg', e.message));
}

/* ---------------- quiet hours ---------------- */
let quietNow = false;
function applyQuiet() {
  quietNow = isQuiet(store.load().quiet);
  if (dc && !dc.webContents.isDestroyed()) dc.webContents.executeJavaScript(`window.__flowerQuiet = ${quietNow}; 1`).catch(() => {});
  updateTray();
  send('quiet', quietNow);
}
setInterval(() => { if (isQuiet(store.load().quiet) !== quietNow) applyQuiet(); }, 30000).unref?.();

function readWallpaper() {
  if (wallpaperData) return wallpaperData;
  try { wallpaperData = 'data:image/jpeg;base64,' + fs.readFileSync(WALLPAPER).toString('base64'); } catch { wallpaperData = null; }
  return wallpaperData;
}

/* ---------------- global mute / deafen ---------------- */
// Clicks Discord's own Mute / Deafen buttons, so it works while Flower is in the background.
const toggleScript = (which) => `(() => {
  const labels = '${which}' === 'mute' ? ['Mute', 'Unmute'] : ['Deafen', 'Undeafen'];
  const btn = labels.map((l) => document.querySelector('[class*="panels"] button[aria-label="' + l + '"], section[aria-label="User area"] button[aria-label="' + l + '"]')).find(Boolean)
    || labels.map((l) => document.querySelector('button[aria-label="' + l + '"]')).find(Boolean);
  if (!btn) return 'missing';
  const was = btn.getAttribute('aria-label');
  btn.click();
  return was;
})()`;
function toggleVoice(which) {
  if (dc && !dc.webContents.isDestroyed()) dc.webContents.executeJavaScript(toggleScript(which)).catch(() => {});
}
let hotkeyStatus = { mute: null, deafen: null };
function registerHotkeys(s) {
  globalShortcut.unregisterAll();
  hotkeyStatus = { mute: null, deafen: null };
  const h = s.hotkeys || {};
  if (!h.on) return hotkeyStatus;
  for (const which of ['mute', 'deafen']) {
    const acc = String(h[which] || '').trim();
    if (!acc) continue;
    try {
      hotkeyStatus[which] = globalShortcut.register(acc, () => {
        toggleVoice(which);
      }) ? 'ok' : 'taken';
    } catch { hotkeyStatus[which] = 'invalid'; }
  }
  return hotkeyStatus;
}

// Makes a click on a Discord notification bring the window back.
const NOTIFY_HOOK = `(() => {
  if (window.__flowerHooked || !window.Notification) return; window.__flowerHooked = true;
  const N = window.Notification;
  // quiet hours: drop desktop notifications…
  function FlowerNotification(title, opts) {
    if (window.__flowerQuiet) { const t = new EventTarget(); t.close = () => {}; t.title = title; return t; }
    const n = new N(title, opts);
    n.addEventListener('click', () => console.debug('__flower:focus__'));
    return n;
  }
  FlowerNotification.prototype = N.prototype;
  Object.defineProperty(FlowerNotification, 'permission', { get: () => N.permission });
  Object.defineProperty(FlowerNotification, 'maxActions', { get: () => N.maxActions || 0 });
  FlowerNotification.requestPermission = (...a) => N.requestPermission(...a);
  window.Notification = FlowerNotification;
  // …and Discord's ping sounds (calls and streams use srcObject, so they're untouched)
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    if (window.__flowerQuiet && this.tagName === 'AUDIO' && !this.srcObject) return Promise.resolve();
    return play.apply(this, a);
  };
})();`;

/* ---------------- window ---------------- */
function layout() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  dc.setBounds({ x: 0, y: TITLE_H, width: w, height: Math.max(0, h - TITLE_H) });
  ui.setBounds(uiMode === 'bar' ? { x: 0, y: 0, width: w, height: TITLE_H } : { x: 0, y: 0, width: w, height: h });
}

function setMode(mode) {
  const before = uiMode;
  uiMode = mode === 'full' ? 'full' : 'bar';
  if (before !== uiMode && store.load().flowerBg.on) applyFlowerBg(); // no point drawing it under the panel
  if (uiMode === 'full') {
    win.contentView.addChildView(ui); // re-adding raises it above Discord
    layout();
    ui.webContents.focus();
  } else {
    layout();
    dc.webContents.focus();
  }
}

function showWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function saveBounds() {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  if (win.isMaximized()) return store.save({ maximized: true });
  store.save({ bounds: win.getBounds(), maximized: false });
}

function createWindow() {
  const s = store.load();
  const b = s.bounds || {};
  win = new BaseWindow({
    width: b.width || 1280, height: b.height || 780, x: b.x, y: b.y,
    minWidth: 940, minHeight: 560, frame: false, show: false,
    backgroundColor: '#0b090c', title: 'Flower Discord', icon: ICON,
  });

  dc = new WebContentsView({
    webPreferences: { partition: 'persist:discord', contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, backgroundThrottling: false },
  });
  dc.setBackgroundColor('#0b090c');
  ui = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  ui.setBackgroundColor('#0b090c');
  if (s.alwaysOnTop) win.setAlwaysOnTop(true, 'floating');
  if (s.opacity < 1) try { win.setOpacity(clamp(s.opacity, 0.4, 1)); } catch {}
  win.contentView.addChildView(dc);
  win.contentView.addChildView(ui);
  layout();

  ui.webContents.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { mode: uiMode } });
  ui.webContents.once('did-finish-load', () => {
    if (s.maximized) win.maximize();
    if (!startHidden) win.show();
    setTimeout(initUpdater, 4000);
  });
  ui.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  ui.webContents.on('will-navigate', (e) => e.preventDefault());

  wireDiscord();
  dc.webContents.loadURL(discordUrl());

  win.on('resize', () => { layout(); clearTimeout(createWindow.t); createWindow.t = setTimeout(saveBounds, 500); });
  win.on('move', () => { clearTimeout(createWindow.t); createWindow.t = setTimeout(saveBounds, 500); });
  win.on('maximize', () => { send('window:maximized', true); saveBounds(); });
  win.on('unmaximize', () => { send('window:maximized', false); saveBounds(); });
  win.on('focus', () => { if (uiMode === 'bar') dc.webContents.focus(); });
  win.on('close', (e) => {
    saveBounds();
    if (!quitting && store.load().minimizeToTray && tray) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { win = null; });
}

function wireDiscord() {
  const wc = dc.webContents;

  wc.on('dom-ready', () => {
    applyCss();
    wc.setZoomFactor(clamp(Number(store.load().zoom) || 1, 0.5, 2));
    wc.executeJavaScript(NOTIFY_HOOK).catch(() => {});
    applyQuiet();
  });
  wc.on('did-finish-load', () => applyFlowerBg());
  wc.on('did-start-loading', () => { discordState.failed = null; send('discord:state', { ...discordState, loading: true }); });
  wc.on('did-finish-load', () => { discordState.loaded = true; send('discord:state', { ...discordState, loading: false }); });
  wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3 = aborted by a newer navigation
    discordState.failed = { code, desc, url };
    send('discord:state', { ...discordState, loading: false });
  });
  wc.on('render-process-gone', (_e, d) => {
    discordState.failed = { code: 0, desc: `Discord stopped (${d.reason})`, url: discordUrl() };
    send('discord:state', { ...discordState, loading: false });
  });

  wc.on('page-title-updated', (_e, title) => {
    const t = parseTitle(title);
    const was = discordState.mentions;
    discordState = { ...discordState, title: t.label, mentions: t.mentions, unread: t.unread };
    send('discord:state', { ...discordState, loading: false });
    updateTray();
    if (t.mentions > was && win && !win.isFocused()) win.flashFrame(true);
  });

  wc.on('console-message', (e) => {
    if (e && e.message === '__flower:focus__') showWindow();
  });

  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (TEST_URL && url.startsWith(TEST_URL)) return;
    if (!isAppUrl(url)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); }
  });

  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const mod = input.control || input.meta;
    const key = input.key.toLowerCase();
    if (mod && input.shift && key === 'f') { e.preventDefault(); send('panel:toggle'); }
    else if (mod && input.shift && key === 'b') { e.preventDefault(); setSetting({ focus: !store.load().focus }); }
    else if ((mod && key === 'r') || key === 'f5') { e.preventDefault(); wc.reload(); }
    else if (mod && input.shift && key === 'i') { e.preventDefault(); wc.toggleDevTools(); }
    else if (mod && (key === '=' || key === '+')) { e.preventDefault(); setZoom(wc.getZoomFactor() + 0.1); }
    else if (mod && key === '-') { e.preventDefault(); setZoom(wc.getZoomFactor() - 0.1); }
    else if (mod && key === '0') { e.preventDefault(); setZoom(1); }
  });

  wc.on('context-menu', (_e, p) => {
    if (!p.isEditable) return; // Discord draws its own menus everywhere else
    const items = [];
    if (p.misspelledWord) {
      for (const sug of (p.dictionarySuggestions || []).slice(0, 5)) items.push({ label: sug, click: () => wc.replaceMisspelling(sug) });
      if (!items.length) items.push({ label: 'No suggestions', enabled: false });
      items.push({ label: 'Add to dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    }
    items.push(
      { label: 'Cut', role: 'cut', enabled: p.editFlags.canCut },
      { label: 'Copy', role: 'copy', enabled: p.editFlags.canCopy },
      { label: 'Paste', role: 'paste', enabled: p.editFlags.canPaste },
      { type: 'separator' },
      { label: 'Select all', role: 'selectAll' },
    );
    Menu.buildFromTemplate(items).popup({ window: win });
  });
}

function setZoom(z) {
  const v = Math.round(clamp(z, 0.5, 2) * 100) / 100;
  dc.webContents.setZoomFactor(v);
  store.save({ zoom: v });
  send('settings:changed', store.load());
}

/* ---------------- tray & taskbar badge ---------------- */
function trayImage() {
  const img = nativeImage.createFromPath(ICON);
  return img.isEmpty() ? img : img.resize({ width: IS_WIN ? 16 : 20, height: IS_WIN ? 16 : 20 });
}

function createTray() {
  try {
    tray = new Tray(trayImage());
  } catch (e) { console.error('[flower] tray', e); tray = null; return; }
  tray.setToolTip('Flower Discord');
  tray.on('click', () => (win && win.isVisible() && win.isFocused() ? win.hide() : showWindow()));
  updateTray();
}

function updateTray() {
  if (!tray) return;
  const { mentions, unread } = discordState;
  const q = quietNow ? ' (notifications paused)' : '';
  tray.setToolTip((mentions ? `Flower Discord — ${mentions} mention${mentions === 1 ? '' : 's'}` : unread ? 'Flower Discord — unread messages' : 'Flower Discord') + q);
  const s = store.load();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Discord', click: () => { showWindow(); send('panel:close'); } },
    { label: 'Flower settings', click: () => { showWindow(); send('panel:open', 'home'); } },
    { type: 'separator' },
    { label: 'Mute / unmute', click: () => toggleVoice('mute') },
    { label: 'Deafen / undeafen', click: () => toggleVoice('deafen') },
    { type: 'separator' },
    { label: 'Pause notifications', type: 'checkbox', checked: !!s.quiet.pause, click: (m) => setSetting({ quiet: { pause: m.checked } }) },
    { label: 'Focus mode', type: 'checkbox', checked: !!s.focus, click: (m) => setSetting({ focus: m.checked }) },
    { label: 'Living flower', type: 'checkbox', checked: !!s.flowerBg.on, click: (m) => setSetting({ flowerBg: { on: m.checked } }) },
    { label: 'Keep on top', type: 'checkbox', checked: !!s.alwaysOnTop, click: (m) => setSetting({ alwaysOnTop: m.checked }) },
    { type: 'separator' },
    { label: 'Reload', click: () => dc && dc.webContents.reload() },
    { label: 'Quit Flower Discord', click: () => { quitting = true; app.quit(); } },
  ]));
}

ipcMain.on('badge:image', (_e, dataUrl, count) => {
  if (!win || win.isDestroyed() || !IS_WIN) return;
  try {
    if (!dataUrl) return win.setOverlayIcon(null, '');
    win.setOverlayIcon(nativeImage.createFromDataURL(dataUrl), `${count} mentions`);
  } catch { /* not supported here */ }
});

/* ---------------- IPC ---------------- */
const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
  if (!ui || e.sender !== ui.webContents) return { ok: false, error: 'Not allowed' };
  try { return { ok: true, data: await fn(...args) }; } catch (err) { console.error('[flower]', channel, err); return { ok: false, error: err.message || String(err) }; }
});

handle('settings:get', () => store.load());
function applyChanges(before, s) {
  const changed = (k) => JSON.stringify(before[k]) !== JSON.stringify(s[k]);
  if (['theme', 'plugins', 'quickCss', 'font', 'accent', 'wallpaper', 'flowerBg', 'customTheme', 'focus'].some(changed)) applyCss();
  if (['flowerBg', 'bloomTheme'].some(changed)) applyFlowerBg();
  if (changed('quiet')) applyQuiet();
  if (changed('hotkeys')) registerHotkeys(s);
  if (changed('alwaysOnTop') && win) win.setAlwaysOnTop(!!s.alwaysOnTop, 'floating');
  if (changed('opacity') && win) { try { win.setOpacity(clamp(Number(s.opacity) || 1, 0.4, 1)); } catch { /* unsupported */ } }
  if (changed('zoom') && dc) dc.webContents.setZoomFactor(clamp(Number(s.zoom) || 1, 0.5, 2));
  if (changed('spellcheck')) session.fromPartition('persist:discord').setSpellCheckerEnabled(!!s.spellcheck);
  if (changed('openAtLogin') || changed('startMinimized')) applyLoginItem(s);
  if (changed('branch') && dc && !TEST_URL) dc.webContents.loadURL(discordUrl());
  if (changed('minimizeToTray') && s.minimizeToTray && !tray) createTray();
  if (['quiet', 'focus', 'flowerBg', 'alwaysOnTop'].some(changed)) updateTray();
}

/** Change settings from anywhere (tray, shortcuts) and tell the Flower layer. */
function setSetting(patch) {
  const before = store.load();
  const s = store.save(patch);
  applyChanges(before, s);
  send('settings:changed', s);
  return s;
}

handle('settings:set', (patch) => {
  const before = store.load();
  const s = store.save(patch || {});
  applyChanges(before, s);
  return s;
});
handle('settings:export', async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Save Flower settings', defaultPath: 'flower-discord-settings.json', filters: [{ name: 'Flower settings', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null;
  const { bounds, maximized, wallpaper, ...rest } = store.load();
  fs.writeFileSync(r.filePath, JSON.stringify({ flowerDiscord: app.getVersion(), settings: { ...rest, wallpaper: { ...wallpaper, on: false, file: '' } } }, null, 2));
  return r.filePath;
});
handle('settings:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Load Flower settings', properties: ['openFile'], filters: [{ name: 'Flower settings', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  let data;
  try { data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { throw new Error('That file isn\'t Flower settings'); }
  const incoming = data && data.settings;
  if (!incoming || typeof incoming !== 'object') throw new Error('That file isn\'t Flower settings');
  const { bounds, maximized, wallpaper, ...rest } = incoming;
  return setSetting(rest);
});
handle('plugins:list', () => plugins.publicList());
handle('themes:list', () => ({ builtIn: themes.listBuiltIn(store.load().customTheme), files: themes.listFiles(THEMES_DIR), dir: THEMES_DIR }));
handle('themes:openFolder', () => { ensureThemesDir(); return shell.openPath(THEMES_DIR); });
handle('themes:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add a theme', properties: ['openFile', 'multiSelections'], filters: [{ name: 'CSS themes', extensions: ['css'] }] });
  if (r.canceled) return null;
  ensureThemesDir();
  let last = null;
  for (const f of r.filePaths) {
    const name = path.basename(f).replace(/[^\w.\- ]+/g, '_');
    fs.copyFileSync(f, path.join(THEMES_DIR, name));
    last = 'file:' + name;
  }
  return last;
});
handle('themes:remove', (id) => {
  if (!String(id).startsWith('file:')) throw new Error('Built-in themes can\'t be removed');
  const name = path.basename(String(id).slice(5));
  fs.rmSync(path.join(THEMES_DIR, name), { force: true });
  if (store.load().theme === id) setSetting({ theme: 'flower' });
  return true;
});
handle('themes:fromUrl', async (url) => {
  let u;
  try { u = new URL(String(url).trim()); } catch { throw new Error('That isn\'t a link'); }
  if (u.protocol !== 'https:') throw new Error('Use an https:// link');
  // GitHub page links → the raw file
  if (u.hostname === 'github.com' && u.pathname.includes('/blob/')) { u = new URL('https://raw.githubusercontent.com' + u.pathname.replace('/blob/', '/')); }
  const res = await net.fetch(u.toString(), { redirect: 'follow' });
  if (!res.ok) throw new Error(`The link answered ${res.status}`);
  const text = await res.text();
  if (text.length > 2 * 1024 * 1024) throw new Error('That file is over 2 MB');
  if (/^\s*<(!doctype|html)/i.test(text) || !/[{}]/.test(text)) throw new Error('That link isn\'t a CSS file (use the "Raw" link)');
  ensureThemesDir();
  let name = path.basename(u.pathname).replace(/[^\w.\- ]+/g, '_') || 'theme';
  if (!/\.css$/i.test(name)) name += '.css';
  fs.writeFileSync(path.join(THEMES_DIR, name), `/* from ${u} */\n` + text);
  return 'file:' + name;
});
handle('wallpaper:choose', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Pick a wallpaper', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (r.canceled) return null;
  let img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) throw new Error('Couldn\'t read that image (PNG, JPG or WebP)');
  const { width } = img.getSize();
  if (width > 2560) img = img.resize({ width: 2560, quality: 'best' });
  fs.writeFileSync(WALLPAPER, img.toJPEG(86));
  wallpaperData = null;
  const cur = store.load().wallpaper;
  store.save({ wallpaper: { ...cur, on: true, file: 'wallpaper.jpg' } });
  applyCss();
  return store.load();
});
handle('wallpaper:clear', () => {
  try { fs.rmSync(WALLPAPER, { force: true }); } catch {}
  wallpaperData = null;
  store.save({ wallpaper: { ...store.load().wallpaper, on: false, file: '' } });
  applyCss();
  return store.load();
});
handle('wallpaper:preview', () => {
  if (!store.load().wallpaper.file || !fs.existsSync(WALLPAPER)) return null;
  const img = nativeImage.createFromPath(WALLPAPER);
  return img.isEmpty() ? null : img.resize({ width: 360 }).toDataURL();
});
handle('hotkeys:status', () => hotkeyStatus);
handle('discord:reload', () => { discordState.failed = null; dc.webContents.loadURL(discordUrl()); return true; });
handle('discord:state', () => ({ ...discordState }));
handle('discord:clearCache', async () => { await session.fromPartition('persist:discord').clearCache(); return true; });
handle('discord:signOut', async () => {
  const ses = session.fromPartition('persist:discord');
  await ses.clearStorageData();
  await ses.clearCache();
  dc.webContents.loadURL(discordUrl());
  return true;
});
handle('app:info', () => ({
  version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome,
  platform: process.platform, audioShare: IS_WIN, themesDir: THEMES_DIR, blocked: { ...blocked }, quiet: quietNow,
}));
handle('app:relaunch', () => { quitting = true; app.relaunch(); app.exit(0); });
handle('copy', (text) => { clipboard.writeText(String(text)); return true; });

ipcMain.on('ui:mode', (e, mode) => { if (ui && e.sender === ui.webContents) setMode(mode); });
ipcMain.on('picker:result', (e, choice) => { if (ui && e.sender === ui.webContents && pendingPick) pendingPick.resolve(choice || null); });
ipcMain.on('window:minimize', () => win && win.minimize());
ipcMain.on('window:maximize', () => win && (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.on('window:close', () => win && win.close());
ipcMain.on('discord:focus', () => dc && dc.webContents.focus());

function applyLoginItem(s) {
  if (!IS_WIN && process.platform !== 'darwin') return;
  try { app.setLoginItemSettings({ openAtLogin: !!s.openAtLogin, args: s.startMinimized ? ['--hidden'] : [] }); } catch { /* unsupported */ }
}

/* ---------------- updates ---------------- */
function initUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = false;
  autoUpdater.on('update-available', (i) => send('update:available', { version: i.version }));
  autoUpdater.on('download-progress', (p) => send('update:progress', Math.round(p.percent || 0)));
  autoUpdater.on('update-downloaded', (i) => send('update:ready', { version: i.version }));
  autoUpdater.on('error', (e) => console.error('[flower] updater', e && e.message));
  autoUpdater.checkForUpdates().catch(() => {});
}
handle('update:download', () => autoUpdater && autoUpdater.downloadUpdate());
handle('update:install', () => { quitting = true; autoUpdater && autoUpdater.quitAndInstall(); });

/* ---------------- lifecycle ---------------- */
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  ensureThemesDir();
  watchThemes();
  setupSession();
  createWindow();
  if (store.load().minimizeToTray) createTray();
  applyLoginItem(store.load());
  registerHotkeys(store.load());
  if (process.env.FLOWER_TEST_SCRIPT && !app.isPackaged) {
    require(process.env.FLOWER_TEST_SCRIPT)({ app, store, send, views: () => ({ win, ui, dc }), blocked, toggleScript, WALLPAPER });
  }
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => { quitting = true; if (themeWatch) themeWatch.close(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => showWindow());

// Belt and braces: nothing inside Discord may spawn a native window.
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
});
