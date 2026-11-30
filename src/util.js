'use strict';
/* Small pure helpers, kept apart so they can be unit tested without Electron. */

const BRANCH_URLS = {
  stable: 'https://discord.com/app',
  ptb: 'https://ptb.discord.com/app',
  canary: 'https://canary.discord.com/app',
};

const DISCORD_HOST = /^(?:[a-z0-9-]+\.)*(?:discord\.com|discordapp\.com|discord\.gg|discordapp\.net|discord\.media|discordcdn\.com)$/i;

function isDiscordUrl(u) {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' && DISCORD_HOST.test(hostname);
  } catch { return false; }
}

/** Pages Discord's web app itself lives on (anything else opens in the real browser). */
function isAppUrl(u) {
  try {
    const { protocol, hostname, pathname } = new URL(u);
    if (protocol !== 'https:') return false;
    if (!/^(?:(?:ptb|canary)\.)?discord\.com$/i.test(hostname)) return false;
    return /^\/(?:app|channels|login|register|invite|activity|store|shop|library|quest-home|discovery|guild-discovery|oauth2|developers\/applications|settings|users|ra|reset|verify|authorize|billing|gifts?|connections|events)?(?:\/|$)/i.test(pathname) || pathname === '/';
  } catch { return false; }
}

/**
 * Discord tab titles look like "(3) Discord | #general | Server" when there are mentions and
 * "• Discord | …" when there are only unread messages.
 */
function parseTitle(title) {
  const t = String(title || '');
  const m = t.match(/^\((\d+)\)\s*/);
  const mentions = m ? Number(m[1]) : 0;
  const unread = mentions > 0 || /^[•●]\s*/.test(t);
  const clean = t.replace(/^\(\d+\)\s*/, '').replace(/^[•●]\s*/, '').replace(/^Discord\s*\|\s*/, '').trim();
  return { mentions, unread, label: clean === 'Discord' ? '' : clean };
}

/**
 * Loosens Discord's Content-Security-Policy just enough for themes: stylesheets, fonts and images
 * from any https host (so @import and theme backgrounds work). Scripts are left exactly as they are.
 */
function relaxCsp(header) {
  if (!header) return header;
  const parts = String(header).split(';').map((p) => p.trim()).filter(Boolean);
  const want = { 'style-src': ["'unsafe-inline'", 'https:', 'data:', 'blob:'], 'font-src': ['https:', 'data:', 'blob:'], 'img-src': ['https:', 'data:', 'blob:'] };
  const seen = new Set();
  const out = parts.map((p) => {
    const [name, ...vals] = p.split(/\s+/);
    const key = name.toLowerCase();
    if (!want[key]) return p;
    seen.add(key);
    const set = [...vals];
    for (const v of want[key]) if (!set.includes(v)) set.push(v);
    return [name, ...set].join(' ');
  });
  // a missing directive falls back to default-src; only add one if default-src exists and would restrict it
  if (parts.some((p) => /^default-src\s/i.test(p))) {
    for (const [k, v] of Object.entries(want)) if (!seen.has(k)) out.push([k, "'self'", ...v].join(' '));
  }
  return out.join('; ');
}

function chromeUserAgent(platform, chromeVersion) {
  const major = String(chromeVersion || '138').split('.')[0];
  const os = platform === 'win32' ? 'Windows NT 10.0; Win64; x64'
    : platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7'
    : 'X11; Linux x86_64';
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

/** True when notifications should be held: paused, or inside the quiet-hours window (which may cross midnight). */
function isQuiet(q, date = new Date()) {
  if (!q) return false;
  if (q.pause) return true;
  if (!q.on) return false;
  const mins = (t) => { const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/); return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : null; };
  const a = mins(q.from), b = mins(q.to);
  if (a === null || b === null || a === b) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return a < b ? now >= a && now < b : now >= a || now < b;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

module.exports = { isQuiet, BRANCH_URLS, isDiscordUrl, isAppUrl, parseTitle, relaxCsp, chromeUserAgent, clamp };
