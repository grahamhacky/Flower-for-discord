'use strict';
const assert = require('assert');
const { parseTitle, relaxCsp, isAppUrl, isDiscordUrl, chromeUserAgent } = require('../src/util');
const plugins = require('../src/plugins');
const themes = require('../src/themes');
const store = require('../src/store');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

t('title with mentions', () => assert.deepStrictEqual(parseTitle('(3) Discord | #general | Club'), { mentions: 3, unread: true, label: '#general | Club' }));
t('title with unread only', () => assert.deepStrictEqual(parseTitle('• Discord | Friends'), { mentions: 0, unread: true, label: 'Friends' }));
t('plain title', () => assert.deepStrictEqual(parseTitle('Discord'), { mentions: 0, unread: false, label: '' }));

t('csp keeps scripts, opens styles/fonts/images', () => {
  const out = relaxCsp("default-src 'self'; script-src 'self' 'nonce-x'; style-src 'self'; img-src 'self'");
  assert.match(out, /script-src 'self' 'nonce-x'(;|$)/);
  assert.match(out, /style-src 'self' 'unsafe-inline' https: data: blob:/);
  assert.match(out, /img-src 'self' https: data: blob:/);
  assert.match(out, /font-src 'self' https: data: blob:/);
});
t('csp without default-src left alone', () => assert.strictEqual(relaxCsp("frame-ancestors 'none'"), "frame-ancestors 'none'"));

t('app urls stay inside', () => {
  assert.ok(isAppUrl('https://discord.com/channels/@me'));
  assert.ok(isAppUrl('https://canary.discord.com/app'));
  assert.ok(isAppUrl('https://discord.com/login'));
  assert.ok(!isAppUrl('https://support.discord.com/hc'));
  assert.ok(!isAppUrl('https://example.com/channels'));
  assert.ok(!isAppUrl('http://discord.com/app'));
});
t('discord hosts', () => {
  assert.ok(isDiscordUrl('https://cdn.discordapp.com/x.png'));
  assert.ok(!isDiscordUrl('https://discord.com.evil.net/'));
  assert.ok(!isDiscordUrl('https://evildiscord.com/'));
});
t('user agent hides Electron', () => {
  const ua = chromeUserAgent('win32', '140.0.7339.0');
  assert.match(ua, /Windows NT 10\.0.*Chrome\/140\.0\.0\.0 Safari/);
  assert.ok(!/Electron/.test(ua));
});

const on = (ids) => ({ plugins: Object.fromEntries(ids.map((i) => [i, true])), font: 'Inter' });
t('tracking blocked only when on', () => {
  assert.strictEqual(plugins.shouldBlock('https://discord.com/api/v9/science', on(['noTrack'])), 'noTrack');
  assert.strictEqual(plugins.shouldBlock('https://discord.com/api/v9/science', on([])), null);
  assert.strictEqual(plugins.shouldBlock('https://discord.com/api/v9/channels/1/messages', on(['noTrack', 'silentTyping'])), null);
});
t('silent typing', () => assert.strictEqual(plugins.shouldBlock('https://ptb.discord.com/api/v10/channels/9384/typing', on(['silentTyping'])), 'silentTyping'));
t('plugin css only for enabled', () => {
  assert.strictEqual(plugins.cssFor(on([])), '');
  assert.match(plugins.cssFor(on(['hideActivity'])), /nowPlayingColumn/);
});
t('font name is sanitised', () => {
  const css = plugins.cssFor({ plugins: { customFont: true }, font: 'Evil"; } body { display:none' });
  const names = [...css.matchAll(/"([^"]*)", sans-serif/g)].map((m) => m[1]);
  assert.strictEqual(names.length, 4);
  for (const nm of names) assert.ok(!/[;{}"\\]/.test(nm), nm);
});
t('every built-in theme renders', () => {
  for (const id of Object.keys(themes.PALETTES)) assert.match(themes.cssFor(id, '/nope'), /--background-base-low:/);
  assert.strictEqual(themes.cssFor('stock', '/nope'), '');
});
t('theme files cannot escape the folder', () => assert.strictEqual(themes.cssFor('file:../../secret.css', '/nope'), ''));
t('BetterDiscord META parsed', () => assert.deepStrictEqual(themes.metaOf('/**\n * @name Midnight\n * @author someone\n */', 'x.theme.css'), { name: 'Midnight', desc: 'by someone' }));
t('settings merge drops unknown keys', () => {
  const m = store.merge(store.DEFAULTS, { plugins: { noTrack: false, gone: true }, junk: 1 });
  assert.strictEqual(m.plugins.noTrack, false);
  assert.ok(!('gone' in m.plugins) && !('junk' in m));
  assert.strictEqual(m.plugins.noUpsells, true);
});

const { isQuiet } = require('../src/util');
t('quiet hours across midnight', () => {
  const q = { on: true, from: '22:00', to: '08:00' };
  assert.ok(isQuiet(q, new Date(2026, 0, 1, 23, 30)));
  assert.ok(isQuiet(q, new Date(2026, 0, 1, 7, 59)));
  assert.ok(!isQuiet(q, new Date(2026, 0, 1, 8, 0)));
  assert.ok(!isQuiet(q, new Date(2026, 0, 1, 15, 0)));
  assert.ok(isQuiet({ pause: true }, new Date()));
  assert.ok(!isQuiet({ on: true, from: '09:00', to: '17:00' }, new Date(2026, 0, 1, 18, 0)));
});
t('theme builder makes a full palette', () => {
  const p = themes.customPalette('#f4f0e8', '#3366ff');
  assert.strictEqual(p.ink, '#17141a'); // light background → dark text
  assert.match(themes.cssFor('custom', '/x', { bg: '#101a24', accent: '#33ccaa' }), /--brand-500: #33ccaa/);
  assert.ok(themes.customPalette('nope', 'bad').bg2 === '#0e0b10');
});
t('flower background script builds', () => {
  const fb = require('../src/flowerbg');
  const o = fb.optionsFor({ flowerBg: { position: 'left', size: 'large', fps: 60, speed: 9, brightness: 0 }, bloomTheme: 'frost' });
  assert.deepStrictEqual([o.x, o.size, o.fps, o.speed, o.opacity, o.theme], [0.32, 0.33, 60, 3, 0.15, 'frost']);
  new Function(fb.startScript(o));
});

console.log(`\n${n} passed`);
