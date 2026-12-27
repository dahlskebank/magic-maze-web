// touch.js — the phone version: builds the buttons, follows the fingers and
// shows the right picture for the screen.
//
// On a computer main.js never calls init(), so nothing here changes the page.
//   where things go    → layout.js
//   what a tap means   → tap.js
//   what MENU does     → modes.js ("phone menu")
// The buttons press the same named actions as the keyboard (input.js), so the
// game doesn't know the difference.

console.log('[touch.js] loaded');

import * as input from './input.js';
import * as audio from './audio.js';
import * as modes from './modes.js';
import * as render from './render.js';
import * as picture from './tap.js';
import { layout, zoomFor, thumbDirection, SCREEN_W, SCREEN_H, STRIP_W, STRIP_H } from './layout.js';
import { readView } from './save.js';
import { drawSprite, fgSheetIndex, bgSheetIndex } from './assets.js';
import { drawCentred } from './font.js';
import { state } from './engine.js';

// Sprite numbers of the original spell icons (MMAZE.PAS:71-72, :80).
const ICON = { spell: 10, map: 13, heal: 14, mana: 15, look: 16 };

const BRICKS = 3;              // the most common floor in the game, fits on all sides

// Actions held down for as long as the button is.
const BUTTONS = [
  { id: 'map',   label: 'Map',   icon: ICON.map,  actions: ['map'] },
  { id: 'look',  label: 'Look',  icon: ICON.look, actions: ['look_ahead'] },
  { id: 'heal',  label: 'Heal',  icon: ICON.heal, actions: ['heal'] },
  { id: 'mana',  label: 'Mana',  icon: ICON.mana, actions: ['mana'] },
  { id: 'spell', label: 'Spell', icon: ICON.spell, actions: ['cycle_spell'] },
  { id: 'fire',  label: 'FIRE',  icon: null, actions: ['cast'] },
];
const DIRECTIONS = ['up', 'right', 'down', 'left'];

// True on phones and tablets: the main pointer is a finger. ?touch in the
// address forces it, to look at the phone version on a computer.
export function wanted() {
  return /[?&]touch\b/.test(location.search) || matchMedia('(pointer: coarse)').matches;
}

const el = {};                 // the elements, by name
const fingers = new Map();     // pointerId → id of the button it holds
let direction = null;          // the arrow being held
let now = null;                // current layout
let menuShown = false;

export function init(gameCanvas) {
  el.game = gameCanvas;
  const stage = gameCanvas.parentElement;
  document.body.classList.add('touch');
  document.querySelector('meta[name="theme-color"]').content = '#1f1f1f';   // status bar like the floor

  // The floor covers the whole screen, also beside the camera hole and below
  // the system bar. Everything else goes in here, which stays clear of those.
  el.safe = document.createElement('div');
  el.safe.className = 'safe';
  stage.append(el.safe);

  // The game keeps drawing its 320x200 picture on the original canvas. That one
  // is hidden; these two show it, or the part that matters, at the right size.
  el.game.hidden = true;
  el.view = canvas(1, 1);
  el.strip = canvas(1, 1);
  el.safe.append(el.view, el.strip);
  state.view = readView();

  for (const b of BUTTONS) {
    el[b.id] = button(b.label);
    el[b.id].addEventListener('pointerdown', (ev) => { if (grab(ev, b.id)) input.press(b.id, b.actions); });
    el.safe.append(el[b.id]);
  }
  el.fire.classList.add('fire');

  el.arrows = document.createElement('div');
  el.arrows.className = 'arrows';
  el.arm = {};
  for (const d of DIRECTIONS) {
    el.arm[d] = document.createElement('div');
    el.arm[d].className = `stone arm-${d}`;
    el.arrows.append(el.arm[d]);
  }
  el.arrows.addEventListener('pointerdown', (ev) => { if (grab(ev, 'arrows')) steer(ev); });
  el.arrows.addEventListener('pointermove', (ev) => { if (fingers.get(ev.pointerId) === 'arrows') steer(ev); });
  el.safe.append(el.arrows);

  el.menu = button('MENU');
  el.menu.addEventListener('click', modes.menuButton);
  el.safe.append(el.menu);

  buildMenu(stage);
  listenToPicture(el.view);

  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (ev) => letGo(ev.pointerId));
  }
  // Browsers only allow sound after a touch has ENDED. Every time, because
  // the phone may have paused it in the meantime.
  window.addEventListener('pointerup', audio.unlockOnGesture);
  // A long press on Heal must not open the "save image" menu.
  window.addEventListener('contextmenu', (ev) => ev.preventDefault());
  document.addEventListener('visibilitychange', releaseAll);
  catchBack();
  document.addEventListener('fullscreenchange', paintMenu);
  // Not the window's resize event: the space beside the camera hole can change
  // without one.
  new ResizeObserver(arrange).observe(el.safe);
  arrange();
}

// --- fingers ------------------------------------------------------------

// Claims a button for one finger. The capture keeps the finger's events coming
// here when it slides off.
function grab(ev, id) {
  ev.preventDefault();
  if ([...fingers.values()].includes(id)) return false;   // a second finger on the same button
  fingers.set(ev.pointerId, id);
  ev.currentTarget.setPointerCapture(ev.pointerId);
  el[id].classList.add('down');
  return true;
}

function letGo(pointerId) {
  const id = fingers.get(pointerId);
  if (!id) return;
  fingers.delete(pointerId);
  el[id].classList.remove('down');
  input.release(id);
  if (id === 'arrows') showDirection(null);
}

function releaseAll() {
  for (const pointerId of [...fingers.keys()]) letGo(pointerId);
  input.releaseAll();
}

function steer(ev) {
  const r = el.arrows.getBoundingClientRect();
  const d = thumbDirection(ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2,
                           r.width / 9, direction);
  if (!d || d === direction) return;
  showDirection(d);
  input.press('arrows', [d]);
}

// "Back" on a phone would leave the page and lose the game, and it is only a
// swipe from the edge, right beside the arrows. So keep one extra entry in the
// history while playing: going back uses that one up and lands here.
function catchBack() {
  let extra = false;
  const add = () => { if (!extra) { history.pushState(null, ''); extra = true; } };
  window.addEventListener('pointerup', () => { if (state.mode !== 'title') add(); });
  window.addEventListener('popstate', () => {
    extra = false;
    if (modes.phoneBack()) add();
  });
}

function showDirection(d) {
  direction = d;
  for (const k of DIRECTIONS) el.arm[k].classList.toggle('down', k === d);
}

// Taps on the picture, translated to the original 320x200 coordinates.
function listenToPicture(target) {
  let finger = null;
  const at = (ev) => {
    const { size, offset } = mazeShown() ? render.mazePart(state, state.view) : { size: SCREEN_W, offset: 0 };
    const r = target.getBoundingClientRect(), k = size / r.width;
    return [offset + (ev.clientX - r.left) * k, offset + (ev.clientY - r.top) * k];
  };
  target.addEventListener('pointerdown', (ev) => {
    if (finger !== null) return;
    ev.preventDefault();
    finger = ev.pointerId;
    target.setPointerCapture(finger);
    picture.move(...at(ev));
  });
  target.addEventListener('pointermove', (ev) => { if (ev.pointerId === finger) picture.move(...at(ev)); });
  target.addEventListener('pointerup', (ev) => {
    if (ev.pointerId !== finger) return;
    finger = null;
    picture.lift(...at(ev));
  });
  target.addEventListener('pointercancel', (ev) => { if (ev.pointerId === finger) finger = null; });
}

// --- layout -------------------------------------------------------------

function arrange() {
  releaseAll();                 // after turning the phone the buttons are elsewhere
  now = layout(el.safe.clientWidth, el.safe.clientHeight, window.devicePixelRatio || 1);
  layFloor();
  state.upright = now.kind === 'upright';
  for (const [id, r] of Object.entries(now.buttons)) place(el[id], r);
  for (const d of DIRECTIONS) paintArrow(el.arm[d], d);
  for (const b of BUTTONS) paint(el[b.id], b.label, b.icon);
  paint(el.menu, modes.menuLabel(), null);
  paintMenu();
}

// Bricks at about the size they have in the maze, in whole device pixels. The
// style sheet darkens them, so the buttons and the picture stand out.
function layFloor() {
  const stage = el.safe.parentElement;
  if (!el.floor) {
    const c = canvas(32, 32);
    drawSprite(c.getContext('2d'), bgSheetIndex(BRICKS), 0, 0);
    el.floor = c.toDataURL();
    stage.style.setProperty('--floor', `url(${el.floor})`);
  }
  stage.style.setProperty('--floor-size', `${32 * Math.max(1, Math.round(now.dpr * 1.5)) / now.dpr}px`);
}

function place(node, r) {
  Object.assign(node.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
}

function mazeShown() { return state.upright && render.showsMaze(state); }

// Puts a canvas in its place, w x h game pixels large, and returns a context
// that takes game pixels. See layout.js for why it is drawn too large.
function show(node, r, w, h) {
  const k = zoomFor(w, r.w, now.dpr);
  if (node.width !== w * k || node.height !== h * k) { node.width = w * k; node.height = h * k; }
  if (node.shownAt !== r) { place(node, r); node.shownAt = r; }
  const c = node.getContext('2d');
  c.setTransform(k, 0, 0, k, 0, 0);
  c.imageSmoothingEnabled = false;
  return c;
}

// Called by main.js after every drawn frame.
export function frame() {
  const maze = mazeShown();
  el.strip.hidden = !maze;
  if (maze) {
    const { size } = render.mazePart(state, state.view);
    render.drawMaze(show(el.view, now.maze, size, size), el.game, state, state.view);
    render.drawStrip(show(el.strip, now.strip, STRIP_W, STRIP_H), el.game, state);
  } else {
    show(el.view, now.screen, SCREEN_W, SCREEN_H).drawImage(el.game, 0, 0);
  }

  paint(el.spell, 'Spell', ICON.spell + state.currentSpell);
  paint(el.menu, modes.menuLabel(), null);
  el.map.classList.toggle('on', state.mode === 'map');
  el.look.classList.toggle('on', state.mode === 'lookAhead');

  if (menuShown !== (state.mode === 'menu')) {
    menuShown = !menuShown;
    el.panel.hidden = !menuShown;
    paintMenu();
  }
}

// --- the menu -----------------------------------------------------------

function buildMenu(stage) {
  el.panel = document.createElement('div');
  el.panel.className = 'panel';
  el.panel.hidden = true;
  el.status = canvas(SCREEN_W, 16);
  el.items = document.createElement('div');
  el.items.className = 'items';
  el.panel.append(el.status, el.items);
  stage.append(el.panel);

  el.item = {};
  for (const id of [...modes.menuItems().map((i) => i.id), 'fullscreen']) {
    const b = el.item[id] = button(id);
    b.addEventListener('click', () => {
      if (id === 'fullscreen') toggleFullScreen(); else modes.menuAction(id);
      paintMenu();
    });
    el.items.append(b);
  }
}

function paintMenu() {
  if (!menuShown) return;
  const items = [...modes.menuItems(), {
    id: 'fullscreen', enabled: !!document.fullscreenEnabled,
    label: document.fullscreenElement ? 'Window' : 'Full screen',
  }];
  for (const { id, label, enabled } of items) {
    el.item[id].disabled = !enabled;
    paint(el.item[id], label, null);
  }
  const c = el.status.getContext('2d');
  c.clearRect(0, 0, SCREEN_W, 16);
  drawCentred(c, modes.menuStatus(), SCREEN_W / 2, 0, '#fff');
  const k = Math.max(1, Math.floor(Math.min(window.innerWidth, 640) * now.dpr / SCREEN_W)) / now.dpr;
  Object.assign(el.status.style, { width: `${SCREEN_W * k}px`, height: `${16 * k}px` });
}

async function toggleFullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (err) {
    console.warn('[touch.js] full screen refused:', err);
  }
}

// --- drawing the buttons ------------------------------------------------

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function button(name) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'stone';
  b.setAttribute('aria-label', name);
  b.append(canvas(1, 1));
  return b;
}

// Icon and label in the original pixels, as large as fits in whole device
// pixels. Repaints only when something changed: this runs every frame.
function paint(b, label, icon) {
  const w = Math.max(icon === null ? 0 : 32, label.length * 8);
  const h = icon === null ? 16 : 44;
  const box = b.getBoundingClientRect();
  const fit = Math.floor(Math.min((box.width - 14) * now.dpr / w, (box.height - 10) * now.dpr / h));
  const k = Math.max(1, Math.min(fit, Math.round(now.dpr * (b === el.fire ? 1.6 : 1.2))));
  const key = `${label}|${icon}|${k}|${now.dpr}`;
  if (b.painted === key) return;
  b.painted = key;
  b.setAttribute('aria-label', label);

  const c = b.firstChild;
  c.width = w; c.height = h;
  Object.assign(c.style, { width: `${w * k / now.dpr}px`, height: `${h * k / now.dpr}px` });
  const x = c.getContext('2d');
  if (icon !== null) drawSprite(x, fgSheetIndex(icon), Math.round((w - 32) / 2), 0);
  drawCentred(x, label, w / 2, icon === null ? 0 : 30, '#fff');
}

// A pixel arrow: rows of 1, 3, 5, 7 and 9 pixels, turned the right way.
function paintArrow(arm, d) {
  let c = arm.firstChild;
  if (!c) arm.append(c = canvas(9, 9));
  const x = c.getContext('2d');
  x.clearRect(0, 0, 9, 9);
  x.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) {
    const a = 4 - i, n = 2 * i + 1, r = 2 + i;
    if (d === 'up')    x.fillRect(a, r, n, 1);
    if (d === 'down')  x.fillRect(a, 8 - r, n, 1);
    if (d === 'left')  x.fillRect(r, a, 1, n);
    if (d === 'right') x.fillRect(8 - r, a, 1, n);
  }
  const k = Math.max(1, Math.floor(now.buttons.arrows.w / 3 * 0.45 * now.dpr / 9)) / now.dpr;
  Object.assign(c.style, { width: `${9 * k}px`, height: `${9 * k}px` });
}
