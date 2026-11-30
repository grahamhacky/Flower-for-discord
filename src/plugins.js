'use strict';
/*
 * Plugins. Each one is CSS injected into Discord, a network rule, or both.
 * Discord's class names carry random suffixes (e.g. "giftButton_a1b2c3"), so selectors match on
 * stable parts: aria-labels, hrefs and class-name prefixes.
 */

const LIST = [
  {
    id: 'noUpsells', name: 'No upsells', tag: 'css',
    desc: 'Hides the gift button, Nitro and Shop tabs, Quests and boost nags',
    css: () => `
button[aria-label="Send a gift"], [class*="channelTextArea"] [aria-label="Send a gift"],
a[href="/store"], a[href="/shop"], a[href="/quest-home"], a[href="/discovery/quests"],
li:has(> a[href="/store"]), li:has(> a[href="/shop"]), li:has(> a[href="/quest-home"]),
[data-list-item-id$="___nitro"], [data-list-item-id$="___shop"], [data-list-item-id$="___quests"],
[class*="premiumTab"], [class*="nitroWheel"], [class*="questPromo"], [class*="questsEntrypoint"],
[class*="premiumProgressBar"], [class*="upsellContainer"], [class*="premiumFeatureUpsell"],
[class*="giftButton"], [class*="shopEntrypoint"] { display: none !important; }`,
  },
  {
    id: 'noTrack', name: 'No tracking', tag: 'net',
    desc: 'Blocks Discord\'s analytics and crash-report uploads',
    block: [/\/api\/v\d+\/science\b/, /\/api\/v\d+\/metrics\b/, /\/api\/v\d+\/track\b/, /\/error-reporting-proxy\//, /sentry\.io\//],
  },
  {
    id: 'silentTyping', name: 'Silent typing', tag: 'net',
    desc: 'Others won\'t see "is typing…" while you write',
    block: [/\/api\/v\d+\/channels\/\d+\/typing\b/],
  },
  {
    id: 'streamerBlur', name: 'Streamer blur', tag: 'css',
    desc: 'Blurs messages and media until you hover them',
    css: () => `
[id^="message-content-"], [id^="message-accessories-"], [class*="repliedTextPreview"] {
  filter: blur(6px); transition: filter 0.2s ease;
}
li[id^="chat-messages-"]:hover [id^="message-content-"], li[id^="chat-messages-"]:hover [id^="message-accessories-"],
li[id^="chat-messages-"]:hover [class*="repliedTextPreview"] { filter: none; }`,
  },
  {
    id: 'hideActivity', name: 'Hide Active Now', tag: 'css',
    desc: 'Removes the activity column on the Friends page',
    css: () => `[class*="nowPlayingColumn"] { display: none !important; }`,
  },
  {
    id: 'cleanChatBar', name: 'Clean chat bar', tag: 'css',
    desc: 'Hides the Apps and sticker buttons next to the message box',
    css: () => `
[class*="channelAppLauncher"], [class*="appLauncherButton"], [class*="channelTextArea"] [aria-label="Apps"],
[class*="channelTextArea"] [aria-label="Open sticker picker"] { display: none !important; }`,
  },
  {
    id: 'customFont', name: 'Custom font', tag: 'css',
    desc: 'Uses your font everywhere (set it in Settings)',
    css: (s) => {
      const f = String(s.font || 'Inter').replace(/["\\;{}<>]/g, '').trim() || 'Inter';
      return `:root, .visual-refresh { --font-primary: "${f}", sans-serif !important; --font-display: "${f}", sans-serif !important; --font-headline: "${f}", sans-serif !important; }
body, input, textarea, button { font-family: "${f}", sans-serif !important; }
code, pre, [class*="codeBlock"], [class*="inlineCode"] { font-family: var(--font-code, ui-monospace, monospace) !important; }`;
    },
  },
  {
    id: 'thinScroll', name: 'Thin scrollbars', tag: 'css',
    desc: 'Slimmer scrollbars in chats and lists',
    css: () => `
::-webkit-scrollbar { width: 6px !important; height: 6px !important; }
::-webkit-scrollbar-thumb { border: 0 !important; border-radius: 6px !important; background-clip: padding-box !important; }
::-webkit-scrollbar-track { background: transparent !important; border: 0 !important; }
[class*="scrollerBase"]::-webkit-scrollbar-track { background: transparent !important; }`,
  },
  {
    id: 'noProfileFx', name: 'No profile effects', tag: 'css',
    desc: 'Hides avatar decorations, profile effects and nameplates',
    css: () => `
[class*="avatarDecoration"], [class*="profileEffects"], [class*="nameplate"]:not([class*="nameplated"] *),
img[src*="/avatar-decoration-presets/"] { display: none !important; }`,
  },
  {
    id: 'hideClanTags', name: 'Hide server tags', tag: 'css',
    desc: 'Removes the little guild tags next to usernames',
    css: () => `[class*="clanTag"], [class*="chipletContainerInner"] { display: none !important; }`,
  },
  {
    id: 'bigEmoji', name: 'Bigger emoji', tag: 'css',
    desc: 'Emoji in messages are easier to see',
    css: () => `
[id^="message-content-"] img.emoji:not(.jumboable) { width: 1.75em !important; height: 1.75em !important; vertical-align: -0.45em !important; }
[id^="message-content-"] img.emoji.jumboable { width: 4rem !important; height: 4rem !important; }`,
  },
  {
    id: 'hideTyping', name: 'Hide typing', tag: 'css',
    desc: 'Hides "someone is typing…" under the message box',
    css: () => `form [class*="typing_"], [class*="typingDots"] { visibility: hidden !important; }`,
  },
  {
    id: 'hideBadges', name: 'Hide badges', tag: 'css',
    desc: 'Removes badge rows from profiles and popouts',
    css: () => `[class*="badgeList"], [class*="profileBadges"] { display: none !important; }`,
  },
  {
    id: 'hideEmbeds', name: 'Hide link previews', tag: 'css',
    desc: 'Links stay, the big preview cards go',
    css: () => `[id^="message-accessories-"] article[class*="embed"] { display: none !important; }`,
  },
  {
    id: 'dimMuted', name: 'Dim muted channels', tag: 'css',
    desc: 'Muted channels fade further into the background',
    css: () => `[class*="modeMuted"] { opacity: 0.32 !important; } [class*="modeMuted"]:hover { opacity: 0.8 !important; }`,
  },
  {
    id: 'hideJoins', name: 'Hide join messages', tag: 'css',
    desc: 'No more "X just joined the server" lines',
    css: () => `li[id^="chat-messages-"]:has([class*="isSystemMessage"]), li[id^="chat-messages-"]:has([class*="systemMessage"]) { display: none !important; }`,
  },
];

const BY_ID = Object.fromEntries(LIST.map((p) => [p.id, p]));

/** CSS for all enabled CSS plugins, in one string. */
function cssFor(settings) {
  const on = settings.plugins || {};
  return LIST.filter((p) => on[p.id] && p.css).map((p) => `/* flower:${p.id} */\n${p.css(settings).trim()}`).join('\n\n');
}

/** True when a request URL should be cancelled under the current settings. */
function shouldBlock(url, settings) {
  const on = settings.plugins || {};
  for (const p of LIST) {
    if (!on[p.id] || !p.block) continue;
    if (p.block.some((re) => re.test(url))) return p.id;
  }
  return null;
}

function publicList() {
  return LIST.map(({ id, name, desc, tag }) => ({ id, name, desc, tag }));
}

module.exports = { LIST, BY_ID, cssFor, shouldBlock, publicList };
