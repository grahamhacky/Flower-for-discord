'use strict';
/*
 * Themes. Built-ins are generated from a small palette and override Discord's colour variables —
 * both the older names and the ones from Discord's 2025 visual refresh, so they hold up either way.
 * Any .css file in the themes folder (BetterDiscord .theme.css files included) shows up too.
 */
const fs = require('fs');
const path = require('path');

// Every theme layer uses this exact selector so later layers (accent, wallpaper) win by order.
const ROOT = ':root, html.theme-dark, html.theme-darker, html.theme-midnight, html.theme-light, .theme-dark, .theme-darker, .theme-midnight, .theme-light, .visual-refresh';

const PALETTES = {
  flower: {
    name: 'Flower', desc: 'Dark rose, the Flower look',
    swatch: ['#0b090c', '#1c171c', '#e85d8a', '#9fd8b4'],
    bg0: '#08060a', bg1: '#0e0b0f', bg2: '#141014', bg3: '#1c171c', bg4: '#251e25',
    ink: '#f3ebee', ink2: '#b9adb3', mute: '#7d7178', accent: '#e85d8a', accent2: '#f4a6c0', link: '#f4a6c0', ok: '#9fd8b4',
    line: 'rgba(255, 236, 244, 0.07)', hover: 'rgba(244, 166, 192, 0.07)', select: 'rgba(232, 93, 138, 0.16)',
  },
  sakura: {
    name: 'Sakura', desc: 'Soft blossom pink on plum',
    swatch: ['#140d12', '#251820', '#f2b5c6', '#a9d68f'],
    bg0: '#0f0a0e', bg1: '#150e13', bg2: '#1b1219', bg3: '#251820', bg4: '#30202a',
    ink: '#fdf2f6', ink2: '#d6bcc7', mute: '#977d89', accent: '#f2b5c6', accent2: '#fbd3de', link: '#fbd3de', ok: '#a9d68f',
    line: 'rgba(255, 220, 232, 0.08)', hover: 'rgba(251, 211, 222, 0.07)', select: 'rgba(242, 181, 198, 0.16)',
  },
  frost: {
    name: 'Frost', desc: 'Cold blue, calm and clean',
    swatch: ['#0a0e13', '#16202b', '#7aa8d4', '#d3e9fb'],
    bg0: '#06090d', bg1: '#0a0e13', bg2: '#0f151c', bg3: '#16202b', bg4: '#1e2b39',
    ink: '#eef5fb', ink2: '#a9bccc', mute: '#6c8194', accent: '#7aa8d4', accent2: '#a9cdef', link: '#a9cdef', ok: '#8fc2b8',
    line: 'rgba(211, 233, 251, 0.07)', hover: 'rgba(169, 205, 239, 0.07)', select: 'rgba(122, 168, 212, 0.18)',
  },
  sunflower: {
    name: 'Sunflower', desc: 'Warm gold on dark earth',
    swatch: ['#0e0b06', '#1f1910', '#f0b52a', '#c08a45'],
    bg0: '#090704', bg1: '#0e0b06', bg2: '#15110a', bg3: '#1f1910', bg4: '#2a2216',
    ink: '#fbf4e4', ink2: '#cdbf9f', mute: '#8c7f62', accent: '#f0b52a', accent2: '#ffd04d', link: '#ffd04d', ok: '#9fd8b4',
    line: 'rgba(255, 240, 200, 0.07)', hover: 'rgba(255, 208, 77, 0.06)', select: 'rgba(240, 181, 42, 0.15)',
  },
  midnight: {
    name: 'Midnight', desc: 'True black for OLED screens',
    swatch: ['#000000', '#0c0c0e', '#e85d8a', '#f3ebee'],
    bg0: '#000000', bg1: '#000000', bg2: '#050506', bg3: '#0c0c0e', bg4: '#151518',
    ink: '#f2f2f4', ink2: '#a8a8b0', mute: '#6c6c74', accent: '#e85d8a', accent2: '#f4a6c0', link: '#f4a6c0', ok: '#9fd8b4',
    line: 'rgba(255, 255, 255, 0.06)', hover: 'rgba(255, 255, 255, 0.05)', select: 'rgba(232, 93, 138, 0.16)',
  },
};

function paletteCss(p) {
  const vars = {
    // legacy names
    '--background-primary': p.bg2,
    '--background-secondary': p.bg1,
    '--background-secondary-alt': p.bg0,
    '--background-tertiary': p.bg0,
    '--background-accent': p.bg4,
    '--background-floating': p.bg1,
    '--background-nested-floating': p.bg2,
    '--background-mobile-primary': p.bg2,
    '--background-mobile-secondary': p.bg1,
    '--background-modifier-hover': p.hover,
    '--background-modifier-active': p.select,
    '--background-modifier-selected': p.select,
    '--background-modifier-accent': p.line,
    '--channeltextarea-background': p.bg3,
    '--modal-background': p.bg2,
    '--modal-footer-background': p.bg1,
    '--deprecated-card-bg': p.bg3,
    '--deprecated-store-bg': p.bg2,
    '--home-background': p.bg2,
    '--activity-card-background': p.bg3,
    '--text-normal': p.ink,
    '--header-primary': p.ink,
    '--header-secondary': p.ink2,
    '--channels-default': p.mute,
    '--interactive-normal': p.ink2,
    '--interactive-hover': p.ink,
    '--interactive-active': p.ink,
    '--interactive-muted': p.mute,
    '--brand-experiment': p.accent,
    '--brand-experiment-560': p.accent,
    '--brand-500': p.accent,
    '--brand-560': p.accent,
    '--brand-360': p.accent2,
    '--scrollbar-thin-thumb': p.bg4,
    '--scrollbar-auto-thumb': p.bg4,
    '--scrollbar-auto-track': 'transparent',
    // 2025 visual refresh names
    '--background-base-lowest': p.bg0,
    '--background-base-lower': p.bg1,
    '--background-base-low': p.bg2,
    '--background-surface-high': p.bg3,
    '--background-surface-higher': p.bg3,
    '--background-surface-highest': p.bg4,
    '--background-mod-subtle': p.hover,
    '--background-mod-normal': p.select,
    '--background-mod-strong': p.select,
    '--bg-base-primary': p.bg2,
    '--bg-base-secondary': p.bg1,
    '--bg-base-tertiary': p.bg0,
    '--bg-surface-raised': p.bg3,
    '--bg-surface-overlay': p.bg1,
    '--bg-brand': p.accent,
    '--chat-background-default': p.bg2,
    '--input-background-default': p.bg3,
    '--panel-bg': p.bg1,
    '--text-default': p.ink,
    '--text-strong': p.ink,
    '--text-subtle': p.ink2,
    '--text-muted': p.mute,
    '--text-link': p.link,
    '--text-brand': p.accent2,
    '--icon-default': p.ink2,
    '--icon-muted': p.mute,
    '--control-brand-foreground': p.accent2,
    '--control-brand-foreground-new': p.accent2,
    '--border-subtle': p.line,
    '--border-faint': p.line,
    '--border-normal': p.line,
    '--app-border-frame': p.line,
  };
  const body = Object.entries(vars).map(([k, v]) => `  ${k}: ${v} !important;`).join('\n');
  return `/* Flower Discord — ${p.name} */
${ROOT} {
${body}
}
::selection { background: ${p.select}; }
[class*="button"][class*="colorBrand"], [class*="lookFilled"][class*="colorBrand"] { background-color: ${p.accent} !important; color: ${p.bg0} !important; }
[class*="mentioned"]::before { background: ${p.accent} !important; }
[class*="mentioned"] { background: ${p.select} !important; }
[class*="unread"][class*="pill"] span, [class*="item"][class*="pill"] span { background: ${p.accent2} !important; }
[class*="numberBadge"], [class*="lowerBadge"] [class*="numberBadge"] { background: ${p.accent} !important; }
`;
}

/** A full palette from two colours (the "Make your own" theme). */
function customPalette(bg = '#0e0b10', accent = '#e85d8a') {
  const ok = (h, d) => (/^#[0-9a-f]{6}$/i.test(String(h || '')) ? h : d);
  bg = ok(bg, '#0e0b10'); accent = ok(accent, '#e85d8a');
  const n = parseInt(bg.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  const light = lum > 0.55;
  const toward = light ? '#000000' : '#ffffff';
  return {
    name: 'Your theme', desc: 'Built from your two colours', swatch: [mix(bg, '#000000', 0.3), bg, accent, mix(accent, '#ffffff', 0.4)],
    bg0: mix(bg, '#000000', 0.3), bg1: mix(bg, '#000000', 0.14), bg2: bg, bg3: mix(bg, toward, 0.06), bg4: mix(bg, toward, 0.12),
    ink: light ? '#17141a' : '#f3eff2', ink2: light ? '#4a4450' : '#b9b1b6', mute: light ? '#7a737f' : '#7d767b',
    accent, accent2: mix(accent, light ? '#000000' : '#ffffff', 0.35), link: mix(accent, light ? '#000000' : '#ffffff', 0.3), ok: '#9fd8b4',
    line: light ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.07)', hover: rgba(accent, 0.08), select: rgba(accent, 0.17),
  };
}

function listBuiltIn(custom) {
  return [
    { id: 'stock', name: 'Stock', desc: 'Discord as it ships', swatch: ['#1e1f22', '#2b2d31', '#5865f2', '#dbdee1'], builtIn: true },
    ...Object.entries(PALETTES).map(([id, p]) => ({ id, name: p.name, desc: p.desc, swatch: p.swatch, builtIn: true })),
    { id: 'custom', name: 'Make your own', desc: 'Pick a background and an accent', swatch: customPalette(custom && custom.bg, custom && custom.accent).swatch, builtIn: true },
  ];
}

/** Reads the name/author out of a BetterDiscord-style META block, falling back to the file name. */
function metaOf(css, fileName) {
  const meta = {};
  const block = css.match(/\/\*\*([\s\S]*?)\*\//);
  if (block) for (const m of block[1].matchAll(/@(\w+)\s+([^\n*]+)/g)) meta[m[1].toLowerCase()] = m[2].trim();
  return {
    name: meta.name || fileName.replace(/(\.theme)?\.css$/i, ''),
    desc: meta.description || (meta.author ? `by ${meta.author}` : 'Your theme file'),
  };
}

function listFiles(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => /\.css$/i.test(f)).sort().map((f) => {
      let css = '';
      try { css = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { /* unreadable */ }
      const m = metaOf(css, f);
      return { id: 'file:' + f, name: m.name, desc: m.desc, swatch: null, builtIn: false };
    });
  } catch { return []; }
}

function cssFor(id, dir, custom) {
  if (!id || id === 'stock') return '';
  if (id === 'custom') return paletteCss(customPalette(custom && custom.bg, custom && custom.accent));
  if (PALETTES[id]) return paletteCss(PALETTES[id]);
  if (id.startsWith('file:')) {
    const name = path.basename(id.slice(5)); // never leave the themes folder
    try { return fs.readFileSync(path.join(dir, name), 'utf8'); } catch { return ''; }
  }
  return '';
}

const HEX = /^#[0-9a-f]{6}$/i;
function mix(hex, to, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (n, s) => (n >> s) & 255;
  const m = (s) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return '#' + [16, 8, 0].map((s) => m(s).toString(16).padStart(2, '0')).join('');
}
const rgba = (hex, al) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${al})`; };

/** Recolours buttons, links, mentions and unread pills with one colour, on top of any theme. */
function accentCss(hex) {
  if (!HEX.test(String(hex || ''))) return '';
  const soft = mix(hex, '#ffffff', 0.35);
  return `/* Flower Discord — accent ${hex} */
${ROOT} {
  --brand-experiment: ${hex} !important; --brand-experiment-560: ${hex} !important; --brand-500: ${hex} !important;
  --brand-560: ${mix(hex, '#000000', 0.12)} !important; --brand-360: ${soft} !important; --bg-brand: ${hex} !important;
  --text-link: ${soft} !important; --text-brand: ${soft} !important;
  --control-brand-foreground: ${soft} !important; --control-brand-foreground-new: ${soft} !important;
  --background-modifier-selected: ${rgba(hex, 0.16)} !important; --background-mod-normal: ${rgba(hex, 0.16)} !important;
}
::selection { background: ${rgba(hex, 0.3)}; }
[class*="button"][class*="colorBrand"], [class*="lookFilled"][class*="colorBrand"] { background-color: ${hex} !important; }
[class*="mentioned"]::before { background: ${hex} !important; }
[class*="mentioned"] { background: ${rgba(hex, 0.12)} !important; }
[class*="numberBadge"] { background: ${hex} !important; }
`;
}

/** Makes Discord's panels see-through so whatever is behind #app-mount shows. */
function glassCss() {
  return `${ROOT} {
  --background-primary: transparent !important; --background-base-low: transparent !important;
  --chat-background-default: transparent !important; --bg-base-primary: transparent !important;
  --background-secondary: rgba(8, 6, 9, 0.42) !important; --background-base-lower: rgba(8, 6, 9, 0.42) !important;
  --bg-base-secondary: rgba(8, 6, 9, 0.42) !important;
  --background-tertiary: rgba(4, 3, 5, 0.55) !important; --background-secondary-alt: rgba(4, 3, 5, 0.55) !important;
  --background-base-lowest: rgba(4, 3, 5, 0.55) !important; --bg-base-tertiary: rgba(4, 3, 5, 0.55) !important;
  --channeltextarea-background: rgba(255, 255, 255, 0.07) !important; --input-background-default: rgba(255, 255, 255, 0.07) !important;
  --background-surface-high: rgba(20, 16, 21, 0.86) !important;
}
body { background: transparent !important; }
#app-mount { position: relative; z-index: 1; background: transparent !important; }
[class*="sidebar"], [class*="guilds"], [class*="members"], [class*="chatContent"], [class*="container"][class*="themed"] { background: transparent !important; }
`;
}

/** Puts an image behind Discord. */
function wallpaperCss(dataUrl, dim = 0.5, blur = 8) {
  if (!dataUrl || !/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) return '';
  const d = Math.min(0.9, Math.max(0, Number(dim) || 0));
  const b = Math.min(40, Math.max(0, Number(blur) || 0));
  return `/* Flower Discord — wallpaper */
html { background: #000 !important; }
body::before {
  content: ''; position: fixed; inset: ${-b * 2}px; z-index: -1; pointer-events: none;
  background: url("${dataUrl}") center / cover no-repeat; filter: blur(${b}px) brightness(${(1 - d).toFixed(2)});
}
${glassCss()}`;
}

/** Backdrop for the living flower: the theme's darkest colour, with see-through panels on top. */
function flowerBgCss(themeId, custom) {
  const p = themeId === 'custom' ? customPalette(custom && custom.bg, custom && custom.accent) : PALETTES[themeId] || PALETTES.flower;
  return `/* Flower Discord — living flower */
html { background: ${p.bg0 === '#000000' ? '#000' : p.bg0} !important; }
#flower-bg { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 0; pointer-events: none; }
${glassCss()}`;
}

module.exports = { customPalette, accentCss, wallpaperCss, flowerBgCss, glassCss, mix, PALETTES, listBuiltIn, listFiles, cssFor, metaOf, paletteCss };
