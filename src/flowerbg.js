'use strict';
/*
 * The living flower behind Discord. The same ASCII bloom the Flower panel uses is run inside
 * Discord's page on its own canvas, under Discord's (now see-through) panels.
 */
const fs = require('fs');
const path = require('path');

let bloomSrc = null;
const source = () => bloomSrc || (bloomSrc = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'bloom.js'), 'utf8'));

const POSITIONS = { right: [0.68, 0.5], center: [0.5, 0.5], left: [0.32, 0.5] };
const SIZES = { small: 0.17, medium: 0.24, large: 0.33 };

/** Plain options the page script understands, from Flower settings. */
function optionsFor(s, paused = false) {
  const f = s.flowerBg || {};
  const [x, y] = POSITIONS[f.position] || POSITIONS.right;
  return {
    x, y, size: SIZES[f.size] || SIZES.medium,
    theme: f.flower && f.flower !== 'match' ? f.flower : (s.bloomTheme || 'auto'),
    fps: f.fps === 60 ? 60 : 30,
    speed: Math.min(3, Math.max(0, Number(f.speed ?? 1))),
    opacity: Math.min(1, Math.max(0.15, Number(f.brightness ?? 0.85))),
    paused: !!paused,
  };
}

/** Script that creates (once) and updates the flower in Discord's page. */
function startScript(opts) {
  return `(() => {
  const o = ${JSON.stringify(opts)};
  if (!window.__flowerBg) {
    const had = Object.prototype.hasOwnProperty.call(window, 'FlowerBloom'), prev = window.FlowerBloom;
    ${source()}
    const FB = window.FlowerBloom;
    if (had) window.FlowerBloom = prev; else delete window.FlowerBloom;
    const c = document.createElement('canvas');
    c.id = 'flower-bg';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none;opacity:0;transition:opacity 1.2s ease';
    document.body.insertBefore(c, document.body.firstChild);
    const b = new FB(c);
    b.anchor = b.anchorFrom = b.anchorTo = { x: o.x, y: o.y, size: o.size };
    b.bloomDur = 4200;
    window.__flowerBg = { b, c, theme: null };
    setTimeout(() => b.bloom(), 300);
  }
  const g = window.__flowerBg;
  if (!g.c.isConnected) document.body.insertBefore(g.c, document.body.firstChild);
  if (g.theme !== o.theme) {
    g.theme = o.theme;
    g.b.setTheme(o.theme);
    if (g.b.state === 'open') { g.b.bloomDur = 2600; g.b.bloom(); }
  }
  const a = g.b.anchorTo;
  if (a.x !== o.x || a.y !== o.y || a.size !== o.size) g.b.moveTo(o.x, o.y, o.size, 1400);
  g.b.maxFps = o.fps;
  g.b.spinMul = o.speed;
  g.b.paused = o.paused;
  requestAnimationFrame(() => { g.c.style.opacity = String(o.opacity); });
  return true;
})()`;
}

const STOP = `(() => {
  const g = window.__flowerBg;
  if (!g) return false;
  g.b.paused = true;
  g.c.remove();
  delete window.__flowerBg;
  return true;
})()`;

module.exports = { optionsFor, startScript, STOP, POSITIONS, SIZES };
