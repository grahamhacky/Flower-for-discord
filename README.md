# Flower Discord

Discord in the Flower style: the same ASCII bloom intro and dark rose look as Flower Client and
Flower Roblox. It runs Discord's own web app inside a Flower window and adds themes,
a few quiet plugins, less tracking and a proper screen-share picker on top.

Your account stays with Discord. You sign in on Discord's normal login page, and Flower never sees
or stores your password or token.

## What it does

**Window**
- Bloom intro while Discord loads. The flower scatters as Discord appears.
- A slim Flower title bar shows the channel you're in and a mention badge.
- **Flower** button (or `Ctrl Shift F`) opens the panel, and `Esc` goes back to Discord.
- Mention count on the taskbar icon, close to tray, open when Windows starts (optionally in the tray).
- Links open in your normal browser.

**Themes**
- Built in: Stock, Flower, Sakura, Frost, Sunflower, Midnight (true black).
- Any `.css` file in the themes folder works, including BetterDiscord `.theme.css` files. Their name
  and author are read from the `@name` / `@author` header. Edits reload as you save.
- Quick CSS box for small tweaks, applied as you type.
- `Petal Glass` ships as an example theme file to copy from.

**Plugins** (all apply live)
| Plugin | What it does | Default |
|---|---|---|
| No upsells | Hides the gift button, Nitro/Shop tabs, Quests and boost nags | on |
| No tracking | Blocks Discord's analytics (`/science`, `/metrics`) and crash-report uploads | on |
| Silent typing | Others don't see "is typing…" | off |
| Streamer blur | Blurs messages and media until hovered | off |
| Hide Active Now | Removes the activity column on the Friends page | off |
| Clean chat bar | Hides the Apps and sticker buttons | off |
| Custom font | Uses the font set in Settings everywhere | off |
| Thin scrollbars | Slimmer scrollbars | on |
| No profile effects | Hides avatar decorations, profile effects and nameplates | off |
| Hide server tags | Removes guild tags next to usernames | off |
| Bigger emoji | Larger emoji in messages | off |

| Hide typing | Hides "someone is typing…" | off |
| Hide badges | Removes badge rows from profiles | off |
| Hide link previews | Keeps links, drops the preview cards | off |
| Dim muted channels | Muted channels fade out more | off |
| Hide join messages | No "X just joined" lines | off |

**Backdrop**
- Living flower: the spinning ASCII bloom runs behind Discord, with its panels see-through.
  Pick the flower, left / centre / right, size, spin speed, brightness and 30 or 60 fps. It pauses
  while the Flower panel is open or Discord is minimised.
- Wallpaper sits under the flower, and both can be on at once.

**Look**
- Make your own theme from a background colour and an accent.
- Accent colour: eight presets or any colour, on top of any theme.
- Wallpaper: any PNG/JPG/WebP behind Discord, with darken and blur sliders.
- Add a theme from a link (GitHub links are turned into the raw file automatically).

**Hotkeys and window**
- Global Mute (`Ctrl Shift Alt M`) and Deafen (`Ctrl Shift Alt D`), working while you're in a game.
  Off by default, and both keys can be changed.
- Keep on top: the pin in the title bar.
- Focus mode (`Ctrl Shift B`): hides servers, channels and members, so only the chat is left.
- Window see-through slider.
- Pause notifications, or set quiet hours (e.g. 22:00–08:00). This mutes pop-ups and ping sounds; voice is untouched.
- Tray menu: mute, deafen, pause notifications, focus mode, living flower, keep on top.
- Save and load all Flower settings to a file.

**Screen share**
- Flower's own picker for screens and windows, with **Share sound** (Windows only).

**Settings**
- Stable / PTB / Canary, zoom, spellcheck with suggestions, hardware acceleration, clear cache, sign out.

## Shortcuts
| Keys | Action |
|---|---|
| `Ctrl Shift F` | Open or close Flower |
| `Esc` | Back to Discord |
| `Ctrl R` / `F5` | Reload Discord |
| `Ctrl +` `Ctrl -` `Ctrl 0` | Zoom |
| `Ctrl Shift I` | Developer tools (for theme work) |

## Building
```
npm install
npm start        # run it
npm test         # unit tests
npm run e2e      # full run against a stand-in Discord page (needs a display)
npm run dist     # Windows installer into dist/ (on Windows / in CI)
# on Linux without 32-bit Wine: build dist/win-unpacked, then compile installer/flower-discord.nsi with makensis
```
Pushing to GitHub runs `.github/workflows/build.yml`, which builds the installer. Pushing a tag like
`v1.0.0` also publishes a release, and the app updates itself from those releases
(`grahamhacky/Flower-for-discord`; change `build.publish` in `package.json` if the repo lives elsewhere).

## Notes
- Discord renames its CSS classes now and then. The plugins match on stable parts (labels, links,
  class-name prefixes), but if one stops hiding something, the selector needs updating in
  `src/plugins.js`.
- Like every Discord client mod (Vencord, BetterDiscord, Vesktop), this isn't official. Discord's terms
  don't allow modified clients. In practice cosmetic mods like these aren't acted on, but it's your call.
- Game activity ("Playing …") isn't shown, because Discord's web app can't see running games.
