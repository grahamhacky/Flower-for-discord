'use strict';

const api = window.flower;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRANCH = { stable: 'Stable', ptb: 'PTB', canary: 'Canary' };

const state = {
  settings: null, plugins: [], themes: { builtIn: [], files: [] }, info: null,
  discord: { loaded: false, failed: null, title: '', mentions: 0, unread: false, loading: true },
  blocked: {}, page: 'home', view: 'intro', // intro | bar | panel
  picker: null,
};
const bloom = new window.FlowerBloom($('#bloom'));
const startMode = new URLSearchParams(location.search).get('mode') || 'full';

/* ---------------- flower placement ---------------- */
const INNER = () => (window.innerWidth >= 1240 ? [0.885, 0.5, 0.12] : [0.9, 0.6, 0.1]);
const ANCHORS = { home: () => [0.7, 0.44, 0.22], plugins: INNER, themes: INNER, backdrop: INNER, settings: INNER };
function placeFlower(page, dur) {
  const [x, y, s] = (ANCHORS[page] || ANCHORS.home)();
  bloom.moveTo(x, y, s, dur);
}

/* ---------------- toasts ---------------- */
function toast(msg, kind = 'info', ms = 4200) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}
const attempt = async (fn, fail = 'Something went wrong') => {
  try { return await fn(); } catch (e) { toast(`${fail}: ${e.message}`, 'error'); return undefined; }
};

/* ---------------- views ---------------- */
function setBody(view) {
  state.view = view;
  document.body.classList.toggle('intro', view === 'intro');
  document.body.classList.toggle('bar', view === 'bar');
  document.body.classList.toggle('panel', view === 'panel');
  bloom.paused = view === 'bar';
  renderOverlays();
}

function openPanel(page) {
  if (page) go(page, false);
  if (state.view === 'panel') return;
  document.body.classList.remove('leaving');
  api.ui.mode('full');
  // let the view grow before showing the panel so nothing renders squeezed
  requestAnimationFrame(() => {
    setBody('panel');
    bloom.resize();
    placeFlower(state.page, 1);
    if (bloom.state !== 'open' && bloom.state !== 'blooming') { bloom.bloomDur = 3200; bloom.bloom(); }
  });
}

function closePanel() {
  if (state.view !== 'panel' || state.picker) return;
  if (state.discord.failed) return; // nothing to go back to
  document.body.classList.add('leaving');
  setTimeout(() => {
    document.body.classList.remove('leaving');
    setBody('bar');
    api.ui.mode('bar');
  }, 230);
}

function togglePanel() { state.view === 'panel' ? closePanel() : openPanel(); }

/* ---------------- intro ---------------- */
function runIntro() {
  if (startMode === 'bar') { setBody('bar'); return; }
  setBody('intro');
  bloom.anchor = bloom.anchorFrom = bloom.anchorTo = { x: 0.5, y: 0.42, size: 0.25 };
  let bloomed = false;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    $('#intro-status').textContent = 'ready';
    $('#intro-status').classList.add('done');
    bloom.scatter();
    setTimeout(() => {
      if (state.discord.failed) { setBody('panel'); placeFlower('home', 1200); return; }
      setBody('bar');
      api.ui.mode('bar');
    }, 900);
  };
  const ready = () => bloomed && (state.discord.loaded || state.discord.failed);
  bloom.onBloomed = () => { bloomed = true; if (ready()) setTimeout(finish, 250); };
  state.onDiscordReady = () => { if (ready()) setTimeout(finish, 250); };
  setTimeout(() => bloom.bloom(), 900);
  setTimeout(finish, 11000); // never hold Discord back for long
  const skip = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { bloomed = true; finish(); } };
  document.addEventListener('keydown', skip, { once: false });
  document.addEventListener('click', () => { if (state.view === 'intro') { bloomed = true; finish(); } }, { once: true });
}

/* ---------------- navigation ---------------- */
function go(page, move = true) {
  state.page = page;
  $$('.nav').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + page));
  if (move) placeFlower(page, 900);
}
$$('.nav').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));

/* ---------------- title bar ---------------- */
$$('[data-win]').forEach((b) => b.addEventListener('click', () => api.window[b.dataset.win]()));
$('#t-flower').addEventListener('click', togglePanel);
$('#t-reload').addEventListener('click', () => api.discord.reload());
$('.titlebar .drag').addEventListener('dblclick', () => api.window.maximize());
$('#open-discord').addEventListener('click', closePanel);
api.ui.onToggle(togglePanel);
api.ui.onOpen((page) => openPanel(page));
api.ui.onClose(closePanel);

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (state.picker && e.key === 'Escape') { e.preventDefault(); pickerDone(null); return; }
  if (document.activeElement && document.activeElement.classList.contains('hk')) return;
  if (state.view === 'panel' && e.key === 'Escape' && document.activeElement !== $('#quick-css')) { e.preventDefault(); closePanel(); }
  if (state.view === 'panel' && e.key === 'Escape' && document.activeElement === $('#quick-css')) $('#quick-css').blur();
  if (mod && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); togglePanel(); }
});

/* ---------------- Discord state, title, badge ---------------- */
function renderDiscord() {
  const d = state.discord;
  const where = $('#where');
  where.textContent = d.title || '';
  const m = $('#mention');
  if (d.mentions > 0) { m.hidden = false; m.className = 'mention'; m.textContent = d.mentions > 99 ? '99+' : String(d.mentions); }
  else if (d.unread) { m.hidden = false; m.className = 'mention soft'; m.textContent = ''; }
  else m.hidden = true;

  const dot = $('#conn-dot');
  dot.className = d.failed ? 'bad' : d.loaded && !d.loading ? '' : 'off';
  const st = $('#status-text');
  const bar = $('#bar');
  if (d.failed) { st.textContent = `Couldn't reach Discord — ${d.failed.desc || 'connection failed'}`; bar.style.width = '0%'; }
  else if (d.loading) { st.textContent = 'Loading Discord'; bar.style.width = '55%'; }
  else { st.textContent = d.title ? `Connected · ${d.title}` : 'Connected'; bar.style.width = '100%'; }
  $('#t-reload').classList.toggle('spin', !!d.loading);
  $('#intro-status').textContent = d.failed ? "couldn't reach discord" : d.loaded ? 'ready' : 'connecting to discord';
  renderOverlays();
}

let lastBadge = -1;
function drawBadge(count) {
  if (count === lastBadge) return;
  lastBadge = count;
  if (!count) return api.ui.badge(null, 0);
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#e85d8a';
  g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a0a10';
  g.font = `700 ${count > 9 ? 15 : 19}px Inter, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(count > 9 ? '9+' : String(count), 16, 17);
  api.ui.badge(c.toDataURL(), count);
}

api.discord.onState((d) => {
  const was = state.discord;
  state.discord = { ...state.discord, ...d };
  renderDiscord();
  drawBadge(state.discord.mentions);
  if (state.onDiscordReady && (d.loaded || d.failed)) state.onDiscordReady();
  if (was.failed && !d.failed && d.loaded && state.view === 'panel' && !d.loading) closePanel();
  if (d.failed && state.view === 'bar') openPanel('home');
});

function renderOverlays() {
  const showOffline = !!state.discord.failed && state.view !== 'bar' && state.view !== 'intro';
  $('#offline').hidden = !showOffline;
  if (showOffline) $('#offline-why').textContent = `${state.discord.failed.desc || 'The connection failed'}. Check your internet, then try again.`;
  document.body.classList.toggle('dim-bloom', !!state.picker || showOffline);
}
$('#retry').addEventListener('click', () => { state.discord.failed = null; renderDiscord(); api.discord.reload(); });

/* ---------------- home ---------------- */
function renderHome() {
  const s = state.settings;
  if (!s) return;
  const all = [...state.themes.builtIn, ...state.themes.files];
  const theme = all.find((t) => t.id === s.theme);
  const on = state.plugins.filter((p) => s.plugins[p.id]).length;
  $('#chip-branch').textContent = BRANCH[s.branch] || 'Stable';
  $('#chip-theme').textContent = theme ? theme.name : 'Stock';
  $('#chip-plugins').textContent = `${on} plugin${on === 1 ? '' : 's'}`;
  $('#fact-theme').textContent = theme ? theme.name : 'Stock';
  $('#fact-plugins').textContent = `${on} of ${state.plugins.length}`;
  const n = (state.blocked.noTrack || 0);
  $('#fact-blocked').textContent = s.plugins.noTrack ? `${n} request${n === 1 ? '' : 's'}` : 'Off';
}
api.app.onStats((b) => { state.blocked = b; renderHome(); });

/* ---------------- settings helpers ---------------- */
async function save(patch) {
  const s = await attempt(() => api.settings.set(patch), "Couldn't save");
  if (s) { state.settings = s; renderAll(); }
  return s;
}

/* ---------------- plugins ---------------- */
function renderPlugins() {
  const s = state.settings;
  $('#plugin-rows').innerHTML = state.plugins.map((p) => `
    <label class="row-item">
      <div class="ri-text">
        <div class="ri-name">${esc(p.name)}<span class="ri-tag ${p.tag === 'net' ? 'net' : ''}">${p.tag === 'net' ? 'network' : 'css'}</span></div>
        <div class="ri-desc" title="${esc(p.desc)}">${esc(p.desc)}</div>
      </div>
      <span class="switch"><input type="checkbox" data-plugin="${esc(p.id)}" ${s.plugins[p.id] ? 'checked' : ''} /><span></span></span>
    </label>`).join('');
}
$('#plugin-rows').addEventListener('change', (e) => {
  const id = e.target.dataset.plugin;
  if (!id) return;
  save({ plugins: { [id]: e.target.checked } });
  if (id === 'customFont' && e.target.checked && !(state.settings.font || '').trim()) toast('Set the font name in Settings → Font');
});

/* ---------------- themes ---------------- */
function swatch(colors) {
  return `<div class="swatch">${(colors || []).map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</div>`;
}
function renderThemes() {
  const s = state.settings;
  $('#theme-builtin').innerHTML = state.themes.builtIn.map((t) => `
    <button class="preset ${s.theme === t.id ? 'on' : ''}" data-theme="${esc(t.id)}">
      ${swatch(t.swatch)}<b>${esc(t.name)}</b><span>${esc(t.desc)}</span><i class="tick">✓</i>
    </button>`).join('');
  const files = state.themes.files;
  $('#theme-count').textContent = files.length ? String(files.length) : '';
  $('#theme-files').innerHTML = files.length ? files.map((t) => `
    <div class="row-item ${s.theme === t.id ? 'on' : ''}" data-theme="${esc(t.id)}">
      <div class="ri-text"><div class="ri-name">${esc(t.name)}${s.theme === t.id ? '<span class="ri-tag pill-on">on</span>' : ''}</div><div class="ri-desc">${esc(t.desc)} · ${esc(t.id.slice(5))}</div></div>
      <div class="ri-act">
        ${s.theme === t.id ? '' : `<button class="ghost" data-use="${esc(t.id)}">Use</button>`}
        <button class="ghost danger" data-remove="${esc(t.id)}">Remove</button>
      </div>
    </div>`).join('') : '<div class="row-item empty">No theme files yet. Add a .css file, or drop one into the themes folder.</div>';
  const q = $('#quick-css');
  if (document.activeElement !== q) q.value = s.quickCss || '';
}
$('#theme-builtin').addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme]');
  if (b) save({ theme: b.dataset.theme });
});
$('#theme-files').addEventListener('click', async (e) => {
  const use = e.target.closest('[data-use]');
  const rm = e.target.closest('[data-remove]');
  if (use) return save({ theme: use.dataset.use });
  if (rm) {
    if (rm.classList.contains('armed')) {
      await attempt(() => api.themes.remove(rm.dataset.remove), "Couldn't remove it");
      await refreshThemes();
      state.settings = await api.settings.get();
      renderAll();
    } else {
      rm.classList.add('armed'); rm.textContent = 'Sure?';
      setTimeout(() => { if (rm.isConnected) { rm.classList.remove('armed'); rm.textContent = 'Remove'; } }, 2600);
    }
  }
});
$('#theme-folder').addEventListener('click', () => attempt(() => api.themes.openFolder(), "Couldn't open the folder"));
$('#theme-import').addEventListener('click', async () => {
  const id = await attempt(() => api.themes.import(), "Couldn't add that file");
  if (!id) return;
  await refreshThemes();
  await save({ theme: id });
  toast('Theme added and turned on');
});
let cssTimer = null;
$('#quick-css').addEventListener('input', (e) => {
  clearTimeout(cssTimer);
  const v = e.target.value;
  cssTimer = setTimeout(() => attempt(() => api.settings.set({ quickCss: v }).then((s) => { state.settings = s; }), "Couldn't save"), 350);
});
$('#quick-css').addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const t = e.target, a = t.selectionStart, b = t.selectionEnd;
  t.value = t.value.slice(0, a) + '  ' + t.value.slice(b);
  t.selectionStart = t.selectionEnd = a + 2;
  t.dispatchEvent(new Event('input'));
});
async function refreshThemes() {
  const t = await attempt(() => api.themes.list(), "Couldn't read themes");
  if (t) state.themes = t;
}
api.themes.onChanged(async () => { await refreshThemes(); renderThemes(); renderHome(); });

/* ---------------- settings ---------------- */
const BLOOMS = { auto: 'Seasonal', ...window.FlowerBloom.THEMES };
$('#bloom-seg').innerHTML = Object.entries(BLOOMS).map(([k, v]) => `<button role="radio" data-v="${k}">${esc(v)}</button>`).join('');

function renderSettings() {
  const s = state.settings;
  $$('[data-key]').forEach((el) => { el.checked = !!s[el.dataset.key]; });
  $$('#branch-seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === s.branch)));
  $$('#bloom-seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === (s.bloomTheme || 'auto'))));
  const z = Math.round((s.zoom || 1) * 100);
  const zr = $('#zoom');
  if (document.activeElement !== zr) zr.value = z;
  $('#zoom-out').textContent = z + '%';
  zr.style.setProperty('--fill', ((zr.value - zr.min) / (zr.max - zr.min)) * 100 + '%');
  const f = $('#font');
  if (document.activeElement !== f) f.value = s.font || '';
  $('#relaunch').hidden = state.initialHw === s.hardwareAcceleration;
}
$$('[data-key]').forEach((el) => el.addEventListener('change', () => save({ [el.dataset.key]: el.checked })));
$('#branch-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (b && b.dataset.v !== state.settings.branch) { save({ branch: b.dataset.v }); toast(`Switching to Discord ${BRANCH[b.dataset.v]}`); }
});
$('#bloom-seg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  bloom.setTheme(b.dataset.v);
  bloom.bloomDur = 3200;
  bloom.bloom();
  save({ bloomTheme: b.dataset.v });
});
$('#zoom').addEventListener('input', (e) => {
  $('#zoom-out').textContent = e.target.value + '%';
  e.target.style.setProperty('--fill', ((e.target.value - e.target.min) / (e.target.max - e.target.min)) * 100 + '%');
});
$('#zoom').addEventListener('change', (e) => save({ zoom: Number(e.target.value) / 100 }));
let fontTimer = null;
$('#font').addEventListener('input', (e) => { clearTimeout(fontTimer); fontTimer = setTimeout(() => save({ font: e.target.value.trim() }), 500); });
$('#relaunch').addEventListener('click', () => api.app.relaunch());
$('#clear-cache').addEventListener('click', async () => {
  const ok = await attempt(() => api.discord.clearCache(), "Couldn't clear the cache");
  if (ok) toast('Cache cleared');
});
$('#sign-out').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  if (!b.classList.contains('armed')) {
    b.classList.add('armed'); $('#sign-out-confirm').hidden = false;
    setTimeout(() => { b.classList.remove('armed'); $('#sign-out-confirm').hidden = true; }, 3500);
    return;
  }
  b.classList.remove('armed'); $('#sign-out-confirm').hidden = true;
  const ok = await attempt(() => api.discord.signOut(), "Couldn't sign out");
  if (ok) { toast('Signed out. Discord is back to its login page.'); closePanel(); }
});
api.settings.onChanged((s) => { state.settings = s; renderAll(); });

/* ---------------- screen share picker ---------------- */
function renderPicker() {
  const p = state.picker;
  if (!p) return;
  const list = p.sources.filter((s) => s.kind === p.tab);
  $('#n-screen').textContent = p.sources.filter((s) => s.kind === 'screen').length;
  $('#n-window').textContent = p.sources.filter((s) => s.kind === 'window').length;
  $$('#picker-tabs button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === p.tab)));
  $('#tiles').innerHTML = list.length ? list.map((s, i) => `
    <button class="tile ${p.sel === s.id ? 'on' : ''}" data-id="${esc(s.id)}" style="animation-delay:${Math.min(i, 12) * 25}ms">
      <div class="shot" ${s.thumb ? `style="background-image:url('${s.thumb}')"` : ''}>${s.thumb ? '' : 'no preview'}</div>
      <div class="cap">${s.icon ? `<img src="${s.icon}" alt="" />` : ''}<span title="${esc(s.name)}">${esc(s.name)}</span></div>
    </button>`).join('') : `<div class="tiles-empty">No ${p.tab === 'screen' ? 'screens' : 'windows'} to share.</div>`;
  $('#picker-share').disabled = !p.sel;
  $('#picker-audio-wrap').hidden = !p.audioSupported;
  $('#picker-audio').checked = !!p.audio;
}
function pickerDone(choice) {
  if (!state.picker) return;
  api.picker.result(choice);
  state.picker = null;
  $('#picker').hidden = true;
  renderOverlays();
  if (state.pickerFrom === 'bar') { setBody('bar'); api.ui.mode('bar'); }
}
api.picker.onOpen((data) => {
  state.pickerFrom = state.view === 'panel' ? 'panel' : 'bar';
  const firstScreen = data.sources.find((s) => s.kind === 'screen');
  state.picker = { ...data, tab: firstScreen ? 'screen' : 'window', sel: firstScreen ? firstScreen.id : null };
  if (state.view !== 'panel') {
    api.ui.mode('full');
    requestAnimationFrame(() => { setBody('panel'); bloom.resize(); placeFlower(state.page, 1); });
  }
  $('#picker').hidden = false;
  renderPicker();
  renderOverlays();
});
$('#picker-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b || !state.picker) return;
  state.picker.tab = b.dataset.v;
  const first = state.picker.sources.find((s) => s.kind === b.dataset.v);
  if (!state.picker.sources.some((s) => s.id === state.picker.sel && s.kind === b.dataset.v)) state.picker.sel = first ? first.id : null;
  renderPicker();
});
$('#tiles').addEventListener('click', (e) => {
  const t = e.target.closest('[data-id]');
  if (!t || !state.picker) return;
  state.picker.sel = t.dataset.id;
  renderPicker();
});
$('#tiles').addEventListener('dblclick', (e) => {
  const t = e.target.closest('[data-id]');
  if (t && state.picker) pickerDone({ id: t.dataset.id, audio: state.picker.audio });
});
$('#picker-audio').addEventListener('change', (e) => { if (state.picker) state.picker.audio = e.target.checked; });
$('#picker-cancel').addEventListener('click', () => pickerDone(null));
$('#picker-share').addEventListener('click', () => { if (state.picker && state.picker.sel) pickerDone({ id: state.picker.sel, audio: state.picker.audio }); });

/* ---------------- accent ---------------- */
const ACCENTS = ['#e85d8a', '#f2b5c6', '#b388ff', '#7aa8d4', '#5ec4c9', '#9fd8b4', '#f0b52a', '#ff8a5c'];
$('#accent-dots').innerHTML = ACCENTS.map((c) => `<button class="dot" data-c="${c}" style="background:${c};color:${c}" aria-label="Accent ${c}"></button>`).join('');
function renderAccent() {
  const a = (state.settings.accent || '').toLowerCase();
  $$('#accent-dots .dot').forEach((d) => d.classList.toggle('on', d.dataset.c === a));
  const custom = !!a && !ACCENTS.includes(a);
  $('.color-pick').classList.toggle('on', custom);
  if (a && document.activeElement !== $('#accent-input')) $('#accent-input').value = a;
  $('#accent-reset').disabled = !a;
}
$('#accent-dots').addEventListener('click', (e) => { const d = e.target.closest('[data-c]'); if (d) save({ accent: d.dataset.c }); });
let accentTimer = null;
$('#accent-input').addEventListener('input', (e) => { clearTimeout(accentTimer); const v = e.target.value; accentTimer = setTimeout(() => save({ accent: v }), 120); });
$('#accent-reset').addEventListener('click', () => save({ accent: '' }));

/* ---------------- wallpaper ---------------- */
async function renderWallpaper(refreshThumb) {
  const w = state.settings.wallpaper || {};
  const has = !!w.file;
  $('#wall-clear').hidden = !has;
  $('#wall-on-wrap').hidden = !has;
  $('#wall-on').checked = !!w.on;
  $('#wall-choose').textContent = has ? 'Change' : 'Choose image';
  $('#wall-thumb').closest('.settings').classList.toggle('no-wall', !has || !w.on);
  const dim = Math.round((w.dim ?? 0.5) * 100), blur = Math.round(w.blur ?? 8);
  for (const [id, v, out] of [['#wall-dim', dim, dim + '%'], ['#wall-blur', blur, blur + 'px']]) {
    const el = $(id);
    if (document.activeElement !== el) el.value = v;
    $(id + '-out').textContent = out;
    el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
  }
  if (refreshThumb) {
    const t = has ? await api.wallpaper.preview().catch(() => null) : null;
    $('#wall-thumb').style.backgroundImage = t ? `url("${t}")` : '';
    $('#wall-thumb').classList.toggle('has', !!t);
  }
}
$('#wall-choose').addEventListener('click', async () => {
  const s = await attempt(() => api.wallpaper.choose(), "Couldn't use that image");
  if (s) { state.settings = s; renderAll(); renderWallpaper(true); toast('Wallpaper set'); }
});
$('#wall-clear').addEventListener('click', async () => {
  const s = await attempt(() => api.wallpaper.clear(), "Couldn't remove it");
  if (s) { state.settings = s; renderAll(); renderWallpaper(true); }
});
$('#wall-on').addEventListener('change', (e) => save({ wallpaper: { on: e.target.checked } }));
for (const [id, key, f, unit] of [['#wall-dim', 'dim', (v) => v / 100, '%'], ['#wall-blur', 'blur', (v) => v, 'px']]) {
  const el = $(id);
  el.addEventListener('input', () => {
    $(id + '-out').textContent = el.value + unit;
    el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
  });
  el.addEventListener('change', () => save({ wallpaper: { [key]: f(Number(el.value)) } }));
}

/* ---------------- theme from a link ---------------- */
async function addThemeUrl() {
  const input = $('#theme-url');
  const url = input.value.trim();
  if (!url) return input.focus();
  const btn = $('#theme-url-add');
  btn.disabled = true; btn.textContent = 'Adding…';
  const id = await attempt(() => api.themes.fromUrl(url), "Couldn't add that theme");
  btn.disabled = false; btn.textContent = 'Add from link';
  if (!id) return;
  input.value = '';
  await refreshThemes();
  await save({ theme: id });
  toast('Theme added and turned on');
}
$('#theme-url-add').addEventListener('click', addThemeUrl);
$('#theme-url').addEventListener('keydown', (e) => { if (e.key === 'Enter') addThemeUrl(); });

/* ---------------- always on top ---------------- */
function renderPin() { $('#t-pin').setAttribute('aria-pressed', String(!!state.settings.alwaysOnTop)); }
$('#t-pin').addEventListener('click', () => save({ alwaysOnTop: !state.settings.alwaysOnTop }));

/* ---------------- global hotkeys ---------------- */
const pretty = (acc) => String(acc || '').replace(/CommandOrControl/g, 'Ctrl').split('+').filter(Boolean).join(' + ') || 'Not set';
function accelFrom(e) {
  const k = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return null;
  let key = null;
  if (/^[a-z0-9]$/i.test(k)) key = k.toUpperCase();
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(k)) key = k;
  else key = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Pause: 'Pause', ScrollLock: 'Scrolllock', '`': '`', '-': '-', '=': '=', '[': '[', ']': ']', ';': ';', "'": "'", ',': ',', '.': '.', '/': '/', '\\': '\\' }[k] || null;
  if (!key) return null;
  const mods = [];
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (!mods.length && !/^F\d+$/.test(key)) return 'needs-mod';
  return [...mods, key].join('+');
}
async function renderHotkeys() {
  const h = state.settings.hotkeys || {};
  $('#hk-on').checked = !!h.on;
  $('#hk-on').closest('.settings').classList.toggle('hk-off', !h.on);
  for (const w of ['mute', 'deafen']) { const el = $('#hk-' + w); if (!el.classList.contains('rec')) el.value = pretty(h[w]); }
  const st = await api.hotkeys.status().catch(() => ({}));
  for (const w of ['mute', 'deafen']) {
    const el = $(`#hk-${w}-state`);
    const v = h.on ? st[w] : null;
    el.className = 'hk-state mono ' + (v === 'ok' ? 'ok' : v ? 'bad' : '');
    el.textContent = !h.on ? '' : v === 'ok' ? 'ready' : v === 'taken' ? 'another app uses this' : v === 'invalid' ? "can't use this combo" : '';
  }
}
$('#hk-on').addEventListener('change', (e) => save({ hotkeys: { on: e.target.checked } }));
$$('.hk').forEach((el) => {
  el.addEventListener('focus', () => { el.classList.add('rec'); el.value = 'Press keys…'; });
  el.addEventListener('blur', () => { el.classList.remove('rec'); renderHotkeys(); });
  el.addEventListener('keydown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return el.blur();
    if (e.key === 'Backspace' || e.key === 'Delete') { save({ hotkeys: { [el.dataset.hk]: '' } }); return el.blur(); }
    const acc = accelFrom(e);
    if (acc === 'needs-mod') { el.value = 'Add Ctrl, Alt or Shift'; return; }
    if (!acc) return;
    el.classList.remove('rec');
    el.blur();
    save({ hotkeys: { [el.dataset.hk]: acc } });
  });
});

/* ---------------- theme builder ---------------- */
function renderBuilder() {
  const s = state.settings;
  const ct = s.customTheme || {};
  $('#builder').hidden = s.theme !== 'custom';
  for (const [id, v] of [['#ct-bg', ct.bg], ['#ct-accent', ct.accent]]) if (document.activeElement !== $(id)) $(id).value = v || '#000000';
  const card = state.themes.builtIn.find((t) => t.id === 'custom');
  if (card) $('#ct-preview').innerHTML = card.swatch.map((c) => `<i style="background:${esc(c)}"></i>`).join('');
}
let ctTimer = null;
for (const [id, key] of [['#ct-bg', 'bg'], ['#ct-accent', 'accent']]) {
  $(id).addEventListener('input', (e) => {
    clearTimeout(ctTimer);
    const v = e.target.value;
    ctTimer = setTimeout(async () => { await save({ customTheme: { [key]: v } }); await refreshThemes(); renderThemes(); renderBuilder(); }, 140);
  });
}

/* ---------------- living flower ---------------- */
$('#fb-flower').innerHTML = [['match', 'Match'], ...Object.entries(window.FlowerBloom.THEMES)].map(([k, v]) => `<button role="radio" data-v="${k}">${esc(v)}</button>`).join('');
function renderBackdrop() {
  const f = state.settings.flowerBg || {};
  $('#fb-on').checked = !!f.on;
  $('#fb-settings').classList.toggle('fb-off', !f.on);
  for (const [id, v] of [['#fb-flower', f.flower || 'match'], ['#fb-position', f.position || 'right'], ['#fb-size', f.size || 'medium'], ['#fb-fps', String(f.fps || 30)]]) {
    $$(id + ' button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === v)));
  }
  const sp = Math.round((f.speed ?? 1) * 100), br = Math.round((f.brightness ?? 0.85) * 100);
  for (const [id, v, out] of [['#fb-speed', sp, (sp / 100).toFixed(1).replace(/\.0$/, '') + '×'], ['#fb-bright', br, br + '%']]) {
    const el = $(id);
    if (document.activeElement !== el) el.value = v;
    $(id + '-out').textContent = out;
    el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
  }
}
$('#fb-on').addEventListener('change', (e) => save({ flowerBg: { on: e.target.checked } }));
for (const [id, key, conv] of [['#fb-flower', 'flower', String], ['#fb-position', 'position', String], ['#fb-size', 'size', String], ['#fb-fps', 'fps', Number]]) {
  $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) save({ flowerBg: { [key]: conv(b.dataset.v) } }); });
}
for (const [id, key, fmt] of [['#fb-speed', 'speed', (v) => (v / 100).toFixed(1).replace(/\.0$/, '') + '×'], ['#fb-bright', 'brightness', (v) => v + '%']]) {
  const el = $(id);
  el.addEventListener('input', () => { $(id + '-out').textContent = fmt(el.value); el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); });
  el.addEventListener('change', () => save({ flowerBg: { [key]: Number(el.value) / 100 } }));
}

/* ---------------- notifications ---------------- */
state.quiet = false;
function renderQuiet() {
  const q = state.settings.quiet || {};
  $('#q-pause').checked = !!q.pause;
  $('#q-on').checked = !!q.on;
  if (document.activeElement !== $('#q-from')) $('#q-from').value = q.from || '22:00';
  if (document.activeElement !== $('#q-to')) $('#q-to').value = q.to || '08:00';
  $('#q-state').textContent = q.on && !q.pause ? (state.quiet ? 'quiet now' : 'not right now') : '';
  $('#q-state').className = 'hk-state mono ' + (state.quiet && q.on && !q.pause ? 'ok' : '');
  $('#flag-quiet').hidden = !state.quiet;
  $('#flag-focus').hidden = !state.settings.focus;
}
$('#q-pause').addEventListener('change', (e) => save({ quiet: { pause: e.target.checked } }));
$('#q-on').addEventListener('change', (e) => save({ quiet: { on: e.target.checked } }));
$('#q-from').addEventListener('change', (e) => e.target.value && save({ quiet: { from: e.target.value } }));
$('#q-to').addEventListener('change', (e) => e.target.value && save({ quiet: { to: e.target.value } }));
api.app.onQuiet((q) => { state.quiet = q; if (state.settings) renderQuiet(); });

/* ---------------- window see-through ---------------- */
function renderOpacity() {
  const v = Math.round((state.settings.opacity || 1) * 100), el = $('#opacity');
  if (document.activeElement !== el) el.value = v;
  $('#opacity-out').textContent = v + '%';
  el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
}
$('#opacity').addEventListener('input', (e) => { $('#opacity-out').textContent = e.target.value + '%'; e.target.style.setProperty('--fill', ((e.target.value - 40) / 60) * 100 + '%'); save({ opacity: Number(e.target.value) / 100 }); });

/* ---------------- backup ---------------- */
$('#export').addEventListener('click', async () => {
  const f = await attempt(() => api.settings.export(), "Couldn't save the file");
  if (f) toast('Settings saved');
});
$('#import').addEventListener('click', async () => {
  const s = await attempt(() => api.settings.import(), "Couldn't load that file");
  if (s) { state.settings = s; await refreshThemes(); renderAll(); toast('Settings loaded'); }
});

/* ---------------- updates ---------------- */
let updateVersion = null;
api.updater.onAvailable(({ version }) => {
  updateVersion = version;
  $('#update-text').textContent = `Flower Discord ${version} is out`;
  $('#update-btn').textContent = 'Download';
  $('#update-btn').disabled = false;
  $('#update-banner').hidden = false;
});
api.updater.onProgress((p) => { $('#update-text').textContent = `Downloading ${updateVersion || 'update'} · ${p}%`; });
api.updater.onReady(({ version }) => {
  $('#update-text').textContent = `${version} is ready`;
  $('#update-btn').textContent = 'Restart';
  $('#update-btn').disabled = false;
  $('#update-btn').dataset.ready = '1';
  $('#update-banner').hidden = false;
});
$('#update-btn').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  if (b.dataset.ready) return api.updater.install();
  await attempt(() => api.updater.download(), "Couldn't download the update");
});
$('#update-x').addEventListener('click', () => { $('#update-banner').hidden = true; });

/* ---------------- boot ---------------- */
function renderAll() {
  renderHome();
  renderPlugins();
  renderThemes();
  renderSettings();
  renderAccent();
  renderWallpaper(false);
  renderPin();
  renderHotkeys();
  renderBuilder();
  renderBackdrop();
  renderQuiet();
  renderOpacity();
}

async function boot() {
  runIntro();
  try {
    const [settings, plugins, info, discord] = await Promise.all([api.settings.get(), api.plugins.list(), api.app.info(), api.discord.state()]);
    state.settings = settings;
    state.plugins = plugins;
    state.info = info;
    state.blocked = info.blocked || {};
    state.quiet = !!info.quiet;
    state.initialHw = settings.hardwareAcceleration;
    state.discord = { ...state.discord, ...discord, loading: !discord.loaded && !discord.failed };
    await refreshThemes();
    bloom.setTheme(settings.bloomTheme || 'auto');
    $('#build-tag').textContent = 'v' + info.version;
    $('#versions').textContent = `Flower Discord ${info.version} · Electron ${info.electron} · Chromium ${info.chrome.split('.')[0]}`;
    $('#audio-field').hidden = !info.audioShare;
    renderAll();
    renderWallpaper(true);
    renderDiscord();
    if (state.onDiscordReady && (discord.loaded || discord.failed)) state.onDiscordReady();
  } catch (e) {
    toast("Couldn't load settings: " + e.message, 'error');
  }
  api.window.onMaximized((m) => document.body.classList.toggle('maxed', m));
  window.addEventListener('resize', () => { if (state.view === 'panel') placeFlower(state.page, 400); });
}

boot();
