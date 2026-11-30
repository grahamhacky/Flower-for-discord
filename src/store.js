'use strict';
/* Settings live in one JSON file in the app's user-data folder. */
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  branch: 'stable', // stable | ptb | canary
  theme: 'flower', // built-in id, 'stock', or 'file:<name>.css'
  bloomTheme: 'auto',
  quickCss: '',
  plugins: {
    noUpsells: true,
    noTrack: true,
    silentTyping: false,
    streamerBlur: false,
    hideActivity: false,
    cleanChatBar: false,
    customFont: false,
    thinScroll: true,
    noProfileFx: false,
    hideClanTags: false,
    bigEmoji: false,
    hideTyping: false,
    hideBadges: false,
    hideEmbeds: false,
    dimMuted: false,
    hideJoins: false,
  },
  flowerBg: { on: true, position: 'right', size: 'medium', flower: 'match', fps: 30, speed: 1, brightness: 0.85 },
  customTheme: { bg: '#0e0b10', accent: '#e85d8a' },
  quiet: { pause: false, on: false, from: '22:00', to: '08:00' },
  focus: false,
  opacity: 1,
  accent: '', // '' = the theme's own colour
  wallpaper: { on: false, dim: 0.5, blur: 8, file: '' },
  hotkeys: { on: false, mute: 'CommandOrControl+Shift+Alt+M', deafen: 'CommandOrControl+Shift+Alt+D' },
  alwaysOnTop: false,
  font: 'Inter',
  zoom: 1,
  minimizeToTray: true,
  startMinimized: false,
  openAtLogin: false,
  spellcheck: true,
  hardwareAcceleration: true,
  shareAudio: true,
  intro: true,
  bounds: null,
  maximized: false,
};

let file = null;
let cache = null;

function init(dir) {
  file = path.join(dir, 'flower-discord.json');
}

function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (!(k in base)) continue; // drop unknown keys from old versions
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' ? merge(base[k], v) : v;
  }
  return out;
}

function load() {
  if (cache) return cache;
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run or corrupt file */ }
  cache = merge(DEFAULTS, raw);
  return cache;
}

function save(patch) {
  const next = merge(load(), patch);
  cache = next;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
    fs.renameSync(file + '.tmp', file);
  } catch (e) { console.error('[flower] could not save settings', e); }
  return next;
}

module.exports = { init, load, save, DEFAULTS, merge };
