// The game font is 8 pixels wide per letter on a 320 pixel screen, so a text of
// more than 40 letters does not fit. Run with:  node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { state, flow, game, levels, engine, draw, tap, tick, startLevel } from './helpers.mjs';

function assertInside({ letters }, box = { x: 0, y: 0, w: 320, h: 200 }) {
  assert.ok(letters.length > 0, 'no text was drawn');
  for (const { x, y } of letters) {
    assert.ok(x >= box.x && x + 8 <= box.x + box.w, `letter at x=${x} is outside ${box.x}..${box.x + box.w}`);
    assert.ok(y >= box.y && y + 16 <= box.y + box.h, `letter at y=${y} is outside ${box.y}..${box.y + box.h}`);
  }
}
const largest = (frames) => frames.reduce((a, b) => (a.w * a.h >= b.w * b.h ? a : b));

test('title menu text stays inside its box', () => {
  flow.enterTitle();
  const d = draw();
  assertInside(d, largest(d.frames));
});

test('training list: every level name stays inside the box', () => {
  flow.enterTitle();
  state.mode = 'trainingSelect';
  for (state.trainCursor = 0; state.trainCursor < 10; state.trainCursor++) {
    const d = draw();
    assertInside(d, largest(d.frames));
  }
});

test('level intro: every level name fits on the screen', () => {
  for (let n = 1; n <= 10; n++) {
    flow.enterTitle();
    game.startGame(n, 0, false);
    state.transition.phase = 'show';
    assertInside(draw());
  }
});

for (const touch of [false, true]) test(`help, goodbye and end screens fit (${touch ? 'phone' : 'keyboard'})`, () => {
  startLevel();
  state.touch = touch;
  tap('F1'); tick();
  assertInside(draw());
  state.score = 65535;                 // the highest score the original could show
  state.mode = 'goodbye';
  assertInside(draw());
  flow.enterEndSequence();
  state.endSeq.phaseStartMs = -5000;   // "press any key" has appeared
  assertInside(draw());
});

test('credits fit in width', () => {
  flow.enterEndSequence();
  state.endSeq.phase = 'credits';
  for (let y = 0; y < 34 * 16; y += 8) {
    state.endSeq.scrollY = y;
    for (const { x } of draw().letters) assert.ok(x >= 0 && x + 8 <= 320, `letter at x=${x}`);
  }
});

for (const key of ['F4', 'F5', 'F9', 'F10']) for (const touch of [false, true]) {
  test(`${key} dialog text stays inside the dialog (${touch ? 'phone' : 'keyboard'})`, () => {
    startLevel();
    state.touch = touch;
    localStorage.setItem('magic_maze_save_v1', '{"level":2,"score":0}');
    tap(key); tick();
    assert.equal(state.mode, 'confirm');
    const d = draw();
    const box = { x: 16, y: 48, w: 160, h: 96 };
    assertInside({ letters: d.letters.filter((l) => l.x < 180) }, box);
  });
}

for (const touch of [false, true]) test(`GAME OVER stays inside the maze (${touch ? 'phone' : 'keyboard'})`, () => {
  startLevel();
  state.touch = touch;
  state.score = 0;
  flow.enterGameOverScreen();
  state.gameOver = true;
  state.gameOverStartMs = -5000;
  const d = draw();
  assertInside({ letters: d.letters.filter((l) => l.x < 180) }, { x: 16, y: 16, w: 160, h: 160 });
});

test('level names and credits only use characters the font has', () => {
  const texts = [...state.levelList.map((l) => l.name), ...flow.getCredits().map((c) => c[1])];
  for (const t of texts) assert.match(t, /^[ -~]*$/);
});
