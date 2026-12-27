// helpers.mjs: runs the real game modules in Node with a minimal fake browser.
//
// Only the outside world is faked: the keyboard events, localStorage, fetch
// (reads from disk), Web Audio (records which sample was played) and the canvas
// (records where letters and frames are drawn). All game
// code under js/ is the code the site serves.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// --- fake browser -------------------------------------------------------

const listeners = {};
globalThis.window = {
  addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
};

export const store = new Map();
export const storage = { broken: false };
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      if (storage.broken) throw new Error('storage blocked');
      store.set(k, String(v));
    },
  },
});

export const network = { online: true };
globalThis.fetch = async (url) => {
  if (!network.online) throw new TypeError('Failed to fetch');
  const buf = await readFile(root + url.replace(/^\.\//, ''));
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(buf.toString('utf8')),
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => new TextEncoder().encode(url).buffer,
  };
};

// Each decoded "sample" is just its file name, so a test can see what played.
export const played = [];
window.AudioContext = class {
  state = 'running';
  destination = {};
  createGain() { return { gain: { value: 1 }, connect() {} }; }
  async decodeAudioData(bytes) { return new TextDecoder().decode(bytes); }
  createBufferSource() {
    return { buffer: null, connect() {}, start() { played.push(this.buffer.match(/snd_(\w+)/)[1]); } };
  }
};

// Images and canvases without pixels. A letter is the only thing the game copies
// in 8x16 pieces, so that is how the recorder recognises one.
globalThis.Image = class { width = 320; height = 200; async decode() {} };

export const drawn = { letters: [], frames: [], sprites: [] };
export function fakeCanvas() {
  let ox = 0, oy = 0;
  const saved = [];
  const ctx = {
    save() { saved.push([ox, oy]); },
    restore() { [ox, oy] = saved.pop(); },
    translate(x, y) { ox += x; oy += y; },
    fillRect() {}, putImageData(img) { drawn.pixels = img; }, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText() { throw new Error('text drawn with a system font'); },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    strokeRect: (x, y, w, h) => { drawn.frames.push({ x: x + ox, y: y + oy, w, h }); },
    drawImage: (img, ...a) => {
      if (a[2] === 8 && a[3] === 16) drawn.letters.push({ x: a[4] + ox, y: a[5] + oy });
      if (a[2] === 32 && a[3] === 32) drawn.sprites.push({ x: a[4] + ox, y: a[5] + oy });
    },
  };
  return { width: 0, height: 0, getContext: () => ctx };
}
globalThis.document = { createElement: fakeCanvas };

// --- the game -----------------------------------------------------------

const log = console.log;
console.log = () => {};          // the modules announce themselves when loaded
export const engine = await import('../js/engine.js');
export const input  = await import('../js/input.js');
export const levels = await import('../js/levels.js');
export const flow   = await import('../js/flow.js');
export const game   = await import('../js/game.js');
export const audio  = await import('../js/audio.js');
export const modes  = await import('../js/modes.js');
export const render = await import('../js/render.js');
const assets = await import('../js/assets.js');
export const state  = engine.state;
console.log = log;

input.attach();
await Promise.all([game.load(), assets.load()]);
render.init(fakeCanvas());
audio.unlockOnGesture();
await new Promise((resolve) => setTimeout(resolve, 50));   // let the samples "decode"

// --- driving it ---------------------------------------------------------

function send(type, code, opts = {}) {
  const ev = { code, key: code, repeat: false, timeStamp: 0, preventDefault() {}, ...opts };
  for (const fn of listeners[type] ?? []) fn(ev);
}
export const down = (code, opts) => send('keydown', code, opts);
export const up   = (code, opts) => send('keyup', code, opts);
export const tap  = (code, opts) => { down(code, opts); up(code, opts); };
export function tick(n = 1) { for (let i = 0; i < n; i++) engine.update(); }

// Play through the "Entering level" screen the way a player would: wait for
// the fade, press a key, wait for the fades back in.
let clock = 0;
export function passLevelIntro() {
  if (state.mode !== 'transition') throw new Error(`expected a level intro, mode is ${state.mode}`);
  clock = Math.max(clock, performance.now());
  const wait = () => { clock += 5000; flow.advanceFrame(clock); };
  wait();
  tap('ArrowUp'); tick();
  clock += 5000;
  wait(); wait();
  if (state.mode !== 'play') throw new Error(`intro did not finish, mode is ${state.mode}`);
}

// Draws the current screen and returns what was drawn.
export function draw() {
  drawn.letters.length = 0;
  drawn.frames.length = 0;
  render.draw(state);
  return drawn;
}

// A clean start on the given level, with no monsters unless asked for.
export function startLevel(n = 1, { training = false, monsters = false } = {}) {
  for (const fn of listeners.blur ?? []) fn();
  storage.broken = false;
  network.online = true;
  flow.enterTitle();
  tick();
  game.startGame(n, 0, training);
  passLevelIntro();
  if (!monsters) state.level.monsters = [];
  state.tickCount = 1;            // tick 0 also regenerates, which blurs the numbers
  played.length = 0;
}

// Put one monster right next to the player, walled in on its other sides.
// Monsters move partly at random, so a free one would sometimes walk off.
export function monsterNextToPlayer() {
  const x = state.px + 1, y = state.py;
  for (const [wx, wy] of [[x + 1, y], [x, y - 1], [x, y + 1]]) {
    if (state.level.tiles[wy]?.[wx]) state.level.tiles[wy][wx][2] = true;
  }
  state.level.monsters = [{ x: state.px + 1, y: state.py, type: 0, hp: 99, dir: 0 }];
}
