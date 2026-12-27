// The magic map and its zoom. Run with:  node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { state, modes, render, draw, drawn, tap, tick, startLevel } from './helpers.mjs';
import * as picture from '../js/tap.js';

function openMap() { startLevel(); tap('KeyM'); tick(); assert.equal(state.mode, 'map'); }

test('the map opens at the original size, one pixel per tile', () => {
  openMap();
  assert.equal(state.mapZoom, 1);
});

test('+ zooms in and - zooms out, without changing the game speed', () => {
  openMap();
  tap('Minus', { key: '+' }); tick();
  assert.equal(state.mapZoom, 3);
  tap('Slash', { key: '-' }); tick();
  assert.equal(state.mapZoom, 1);
  assert.equal(modes.tickMsRef.value, 100);
  assert.equal(state.mode, 'map');
});

test('a tap on the map zooms in, the next one out again', () => {
  openMap();
  picture.lift(96, 96);
  assert.equal(state.mapZoom, 3);
  picture.lift(40, 40);
  assert.equal(state.mapZoom, 1);
});

test('a tap beside the map does not zoom', () => {
  openMap();
  picture.lift(250, 100);
  assert.equal(state.mapZoom, 1);
});

test('closing and opening the map starts at the original size again', () => {
  openMap();
  picture.lift(96, 96);
  tap('Escape'); tick();
  tap('KeyM'); tick();
  assert.equal(state.mapZoom, 1);
});

test('zoomed in, the wizard is always visible and the view stays on the map', () => {
  for (const [px, py] of [[0, 0], [127, 0], [0, 127], [127, 127], [64, 64], [30, 5], [100, 20]]) {
    const { x, y, n } = render.mapWindow(px, py, 3);
    assert.ok(n * 3 <= 160, `${n} tiles do not fit`);
    assert.ok(px >= x && px < x + n && py >= y && py < y + n, `wizard at ${px},${py} is not in view`);
    // The map runs from -3 to 130: 128 tiles with the border around them.
    assert.ok(x >= -3 && y >= -3 && x + n - 1 <= 130 && y + n - 1 <= 130, `view ${x},${y} leaves the map`);
  }
});

test('zoomed in on a large level, the wizard is in the middle', () => {
  const { x, y, n } = render.mapWindow(64, 64, 3);
  assert.ok(Math.abs(64 - (x + (n - 1) / 2)) <= 1 && Math.abs(64 - (y + (n - 1) / 2)) <= 1);
});

test('the map has the white border of the original (MMAZE.PAS:818)', () => {
  openMap();
  draw();
  const { width, height, data } = drawn.pixels;
  const white = (x, y) => data[(y * width + x) * 4] > 200;     // red part of the colour
  assert.deepEqual([width, height], [134, 134]);
  for (const [x, y] of [[0, 0], [2, 70], [70, 2], [131, 60], [133, 133]]) assert.ok(white(x, y), `border at ${x},${y}`);
  // Level 1: the wizard starts on 1,5 (floor), with a wall on his right.
  assert.equal(white(1 + 3, 5 + 3), false);
  assert.equal(white(2 + 3, 5 + 3), true);
});
