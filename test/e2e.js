'use strict';
/*
 * End-to-end run under Xvfb with Discord's view pointed at test/mock-discord.html
 * (Discord's servers aren't reachable from the build sandbox). Drives the real app: intro,
 * theme + plugin injection, request blocking, the Flower panel and the screen-share picker.
 */
const { execFileSync } = require('child_process');
const path = require('path');

const OUT = process.env.FLOWER_SHOTS || path.join(__dirname, '..', 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); };
const shot = (name) => { try { execFileSync('import', ['-window', 'root', '-crop', '1280x780+0+0', path.join(OUT, name + '.png')]); } catch (e) { console.log('shot failed', e.message); } };

module.exports = async ({ app, send, views, blocked, toggleScript, WALLPAPER }) => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const { ui, dc, win } = views();
  win.setPosition(0, 0);
  const uiJs = (code) => ui.webContents.executeJavaScript(code, true);
  const probe = () => dc.webContents.executeJavaScript('window.__flowerProbe()');
  const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(200); } return false; };

  try {
    await sleep(3600);
    shot('1-intro');
    check('intro shows full layer', (await uiJs('document.body.className')).includes('intro'));

    const barred = await until(async () => (await uiJs('document.body.className')).includes('bar'));
    check('intro hands over to Discord', barred);
    await sleep(900);
    shot('2-discord-flower-theme');

    let p = await probe();
    check('Flower theme recolours Discord', p.brand === '#e85d8a', p.brand);
    check('No upsells hides gift button', p.gift === false);
    check('No upsells hides Nitro link', p.nitro === false);
    check('Active Now visible while plugin off', p.activity === true);
    check('notification hook installed', p.hooked === true);
    check('No tracking blocked analytics', blocked.noTrack >= 1, `count=${blocked.noTrack}`);
    check('typing not blocked while Silent typing off', !blocked.silentTyping);
    check('title bar shows channel', (await uiJs("document.querySelector('#where').textContent")) === '#general | Flower Club');
    check('mention badge shows 2', (await uiJs("document.querySelector('#mention').textContent")) === '2');

    await uiJs("window.flower.settings.set({ plugins: { hideActivity: true, streamerBlur: true, cleanChatBar: true, silentTyping: true } })");
    await sleep(500);
    p = await probe();
    check('Hide Active Now applies live', p.activity === false);
    check('Clean chat bar applies live', p.apps === false);
    check('Streamer blur applies live', /blur/.test(p.blur), p.blur);
    await dc.webContents.executeJavaScript("fetch('https://discord.com/api/v9/channels/1/typing', { method: 'POST' }).catch(() => {}); 1");
    await sleep(400);
    check('Silent typing blocks typing request', blocked.silentTyping >= 1);
    await uiJs("window.flower.settings.set({ plugins: { streamerBlur: false, silentTyping: false } })");

    // v1.1 features
    await uiJs("window.flower.settings.set({ accent: '#5ec4c9', plugins: { noProfileFx: true, hideClanTags: true } })");
    await uiJs("document.querySelector('#t-pin').click()");
    await sleep(500);
    p = await probe();
    check('accent colour applies', p.brand === '#5ec4c9', p.brand);
    check('No profile effects hides decorations', p.deco === false);
    check('Hide server tags hides tags', p.tag === false);
    check('keep on top pins the window', win.isAlwaysOnTop());
    check('pin button shows pressed', (await uiJs("document.querySelector('#t-pin').getAttribute('aria-pressed')")) === 'true');
    const r1 = await dc.webContents.executeJavaScript(toggleScript('mute'));
    p = await probe();
    check('mute hotkey clicks Discord\'s mute button', r1 === 'Mute' && p.mute === 'Unmute', `${r1} → ${p.mute}`);
    await dc.webContents.executeJavaScript(toggleScript('mute'));
    const { nativeImage } = require('electron');
    require('fs').writeFileSync(WALLPAPER, nativeImage.createFromPath(require('path').join(__dirname, '..', 'build', 'icon.png')).toJPEG(80));
    await uiJs("window.flower.settings.set({ wallpaper: { on: true, file: 'wallpaper.jpg', dim: 0.4, blur: 4 } })");
    await sleep(600);
    p = await probe();
    check('wallpaper shows behind Discord', p.wall.includes('data:image/jpeg'), p.wall);
    shot('7-discord-accent-wallpaper');
    await uiJs("window.flower.settings.set({ hotkeys: { on: true } })");
    await sleep(300);
    const hk = await uiJs('window.flower.hotkeys.status()');
    check('global hotkeys register', hk.mute === 'ok' && hk.deafen === 'ok', JSON.stringify(hk));
    const bad = await uiJs("window.flower.themes.fromUrl('http://example.com/a.css').then(() => 'ok', (e) => e.message)");
    check('theme links must be https', /https/.test(bad), bad);

    // v1.2: living flower, focus, quiet, builder
    p = await probe();
    check('living flower runs behind Discord', p.flower.on && p.flower.w > 0 && !p.flower.paused, JSON.stringify(p.flower));
    check('flower code stays out of Discord\'s globals', p.leaked === false);
    await uiJs("window.flower.settings.set({ wallpaper: { on: false } })");
    await sleep(2500);
    shot('8-living-flower-behind-discord');
    await uiJs("window.flower.settings.set({ flowerBg: { position: 'center', size: 'large', flower: 'sakura' } })");
    await sleep(2600);
    shot('9-living-flower-sakura-center');
    await uiJs("window.flower.settings.set({ flowerBg: { position: 'right', size: 'medium', flower: 'match' } })");
    await uiJs("document.querySelector('input[data-key=focus]').click()");
    await sleep(500);
    p = await probe();
    check('focus mode hides the server list', p.guilds === false);
    check('focus flag in title bar', (await uiJs("document.querySelector('#flag-focus').hidden")) === false);
    await uiJs("document.querySelector('input[data-key=focus]').click()");
    await uiJs("document.querySelector('#q-pause').click()");
    await sleep(400);
    p = await probe();
    check('paused notifications are swallowed', p.quietNote === true);
    check('quiet flag in title bar', (await uiJs("document.querySelector('#flag-quiet').hidden")) === false);
    await uiJs("document.querySelector('#q-pause').click()");
    await uiJs("window.flower.settings.set({ accent: '', theme: 'custom', customTheme: { bg: '#101a24', accent: '#33ccaa' } })");
    await sleep(500);
    p = await probe();
    check('theme builder applies', p.brand === '#33ccaa', p.brand);
    await uiJs("window.flower.settings.set({ theme: 'flower' })");

    send('panel:open', 'home');
    await sleep(800);
    p = await probe();
    check('flower pauses under the panel', p.flower.paused === true);
    await sleep(3000);
    check('panel opens', (await uiJs('document.body.className')).includes('panel'));
    shot('3-panel-home');
    for (const page of ['plugins', 'themes', 'backdrop', 'settings']) {
      await uiJs(`document.querySelector('.nav[data-page="${page}"]').click()`);
      await sleep(1300);
      shot('4-panel-' + page);
    }

    // screen share: ask Discord's page for a stream, as Discord does
    await uiJs(`document.querySelector('.nav[data-page="home"]').click()`);
    send('panel:close');
    await sleep(800);
    dc.webContents.executeJavaScript("window.__share = navigator.mediaDevices.getDisplayMedia({ video: true }).then(() => 'ok', (e) => 'denied:' + e.name); 1", true);
    const opened = await until(async () => !(await uiJs("document.querySelector('#picker').hidden")), 8000);
    check('screen share picker opens', opened);
    await sleep(900);
    shot('5-screen-share-picker');
    const tiles = await uiJs("document.querySelectorAll('#tiles .tile').length");
    check('picker lists sources', tiles > 0, `tiles=${tiles}`);
    await uiJs("document.querySelector('#picker-share').click()");
    const share = await dc.webContents.executeJavaScript('window.__share');
    check('sharing a source returns a stream', share === 'ok', share);
    await sleep(600);
    check('picker returns to Discord', (await uiJs('document.body.className')).includes('bar'));

    await uiJs("window.flower.settings.set({ theme: 'file:petal-glass.theme.css', accent: '', wallpaper: { on: false }, alwaysOnTop: false })");
    await sleep(800);
    p = await probe();
    check('theme file applies', p.chatBg === 'rgba(0, 0, 0, 0)', p.chatBg);
    shot('6-discord-theme-file');
    await uiJs("window.flower.settings.set({ theme: 'flower', plugins: { hideActivity: false, cleanChatBar: false } })");

    send('panel:open', 'home');
    await sleep(600);
    send('panel:close');
    await sleep(900);
    check('panel closes back to bar', (await uiJs('document.body.className')).includes('bar'));
  } catch (e) {
    check('run without errors', false, e.stack);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
