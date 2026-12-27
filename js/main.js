// main.js — bootstrap and main loop.
//
// Loads everything, then runs the frame loop: a fixed-timestep accumulator at
// 10 Hz (matches MMAZE.PAS DefaultGameLoopDelay = 100 ms) inside
// requestAnimationFrame. What happens between the title screen, the levels and
// the ending is in game.js.

console.log('[main.js] loaded');

import * as assets from './assets.js';
import * as input from './input.js';
import * as engine from './engine.js';
import * as render from './render.js';
import * as audio from './audio.js';
import * as flow from './flow.js';
import * as game from './game.js';
import * as touch from './touch.js';
import { tickMsRef } from './modes.js';

const VIEW_W = 320;
const VIEW_H = 200;

async function boot() {
  await Promise.all([assets.load(), game.load()]);
  flow.enterTitle();

  const canvas = document.getElementById('game');
  render.init(canvas);
  engine.state.touch = touch.wanted();
  if (engine.state.touch) {
    touch.init(canvas);                 // phone: buttons and its own layout
  } else {
    fitCanvas(canvas);
    window.addEventListener('resize', () => fitCanvas(canvas));
  }

  input.attach(audio.unlockOnGesture);

  let acc = 0;
  let last = performance.now();
  function frame(now) {
    acc += now - last;
    last = now;
    const tick = tickMsRef.value;
    if (acc > tick * 5) acc = tick * 5;
    while (acc >= tick) {
      engine.update();
      acc -= tick;
    }

    flow.advanceFrame(now);
    game.afterTick();
    render.draw(engine.state);
    if (engine.state.touch) touch.frame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function fitCanvas(canvas) {
  const sx = Math.floor(window.innerWidth  / VIEW_W);
  const sy = Math.floor(window.innerHeight / VIEW_H);
  const scale = Math.max(1, Math.min(sx, sy));
  canvas.style.width  = (VIEW_W * scale) + 'px';
  canvas.style.height = (VIEW_H * scale) + 'px';
}

boot().catch((err) => {
  console.error('[main.js] boot failed:', err);
  document.body.style.color = '#f55';
  document.body.style.font = '14px monospace';
  document.body.textContent =
    `Could not load the game (${err.message}). Check your connection and reload the page.`;
});
