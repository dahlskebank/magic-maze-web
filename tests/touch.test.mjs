// The rules behind the phone controls. Run with:  node --test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  state, store, input, modes, flow, game, render, tap as finger, tick, draw, drawn, fakeCanvas,
  startLevel, monsterNextToPlayer,
} from './helpers.mjs';
import * as picture from '../js/tap.js';
import { readView } from '../js/save.js';

beforeEach(() => { store.clear(); state.touch = true; });

test('sliding the thumb from right to down does not also walk right', () => {
  startLevel();
  state.pm = 1;
  state.level.tiles[state.py][state.px + 1] = [0, 0, false];
  const x = state.px;
  input.press('arrows', ['right']);
  input.press('arrows', ['down']);
  tick();
  assert.equal(state.px, x);
  assert.equal(state.pm, 2);
});

test('Heal works while the button is held, and stops when it is released', () => {
  startLevel();
  state.pEnergy = 50; state.pMana = 50;
  input.press('heal', ['heal']);
  tick(5);
  const healed = state.pEnergy;
  assert.ok(healed >= 58, `healed to ${healed}`);
  input.release('heal');
  tick(3);
  assert.equal(state.pEnergy, healed);
  assert.equal(state.mode, 'play');
});

test('leaving the page releases every button', () => {
  startLevel();
  input.press('fire', ['cast']);
  input.releaseAll();
  tick();
  assert.equal(state.spell, null);
});

// --- tapping the picture ------------------------------------------------

test('title menu: press highlights, sliding corrects, lifting chooses', () => {
  flow.enterTitle();
  picture.move(160, 78);  assert.equal(state.titleCursor, 0);
  picture.move(160, 110); assert.equal(state.titleCursor, 2);
  assert.equal(state.mode, 'title');
  picture.lift(160, 110);
  assert.equal(state.mode, 'trainingSelect');
});

test('title menu: lifting outside the menu chooses nothing', () => {
  flow.enterTitle();
  picture.move(160, 110);
  picture.lift(160, 190);
  assert.equal(state.mode, 'title');
});

test('training list: lifting on the seventh name starts level 7', () => {
  flow.enterTitle();
  state.mode = 'trainingSelect';
  picture.lift(160, 30 + 6 * 16 + 8);
  assert.equal(state.mode, 'transition');
  assert.equal(state.transition.level.index, 7);
});

test('dialog: tapping Yes answers yes, tapping No answers no', () => {
  startLevel();
  modes.enter('quit');
  picture.lift(130, 127); tick();
  assert.equal(state.mode, 'play');
  modes.enter('quit');
  picture.lift(60, 127); tick();
  assert.equal(state.mode, 'title');
});

test('dialog: tapping the question itself answers nothing', () => {
  startLevel();
  modes.enter('quit');
  picture.lift(96, 70); tick();
  assert.equal(state.mode, 'confirm');
});

test('a tap continues from the level intro', () => {
  flow.enterTitle();
  picture.lift(160, 78);
  state.transition.phase = 'show';
  picture.lift(10, 10); tick();
  assert.equal(state.transition.phase, 'fadeOut2');
});

test('a tap on the maze during play does nothing', () => {
  startLevel();
  picture.lift(96, 96); tick();
  assert.equal(state.mode, 'play');
  assert.equal(state.spell, null);
});

test('a tap on "F1 for help" opens the help, another tap closes it', () => {
  startLevel();
  picture.lift(40, 190);
  assert.equal(state.mode, 'help');
  picture.lift(100, 100); tick();
  assert.equal(state.mode, 'play');
});

// --- MENU / BACK --------------------------------------------------------

test('MENU pauses the game', () => {
  startLevel();
  monsterNextToPlayer();
  const energy = state.pEnergy;
  modes.menuButton();
  assert.equal(state.mode, 'menu');
  tick(10);
  assert.equal(state.pEnergy, energy);
  modes.menuAction('resume');
  assert.equal(state.mode, 'play');
});

test('MENU works on the title screen and returns there', () => {
  flow.enterTitle();
  modes.menuButton();
  draw();
  modes.menuAction('resume');
  assert.equal(state.mode, 'title');
});

test('Save game in the menu asks, then saves', () => {
  startLevel(3);
  modes.menuButton();
  modes.menuAction('save');
  assert.equal(state.mode, 'confirm');
  finger('KeyY'); tick();
  assert.equal(JSON.parse(store.get('magic_maze_save_v1')).level, 3);
});

for (const mode of ['trainingSelect', 'help', 'map', 'lookAhead', 'confirm']) {
  test(`the button says BACK in ${mode}, and leaves it`, () => {
    startLevel();
    if (mode === 'confirm') modes.enter('quit'); else state.mode = mode;
    assert.equal(modes.menuLabel(), 'BACK');
    modes.menuButton(); tick();
    assert.equal(state.mode, mode === 'trainingSelect' ? 'title' : 'play');
    assert.equal(modes.menuLabel(), 'MENU');
  });
}

test('the phone\'s own back button opens the menu, and closes it again', () => {
  startLevel();
  assert.equal(modes.phoneBack(), true);
  assert.equal(state.mode, 'menu');
  assert.equal(modes.phoneBack(), true);
  assert.equal(state.mode, 'play');
  state.mode = 'map';
  assert.equal(modes.phoneBack(), true); tick();
  assert.equal(state.mode, 'play');
});

test('on the title screen the phone\'s back button leaves the page as usual', () => {
  flow.enterTitle();
  assert.equal(modes.phoneBack(), false);
  assert.equal(state.mode, 'title');
});

test('the menu only offers what is possible', () => {
  const on = () => modes.menuItems().filter((i) => i.enabled).map((i) => i.id);
  startLevel(2, { training: true });
  modes.menuButton();
  assert.ok(!on().includes('save') && !on().includes('load'));
  startLevel(2);
  store.set('magic_maze_save_v1', '{"level":2,"score":0}');
  modes.menuButton();
  assert.ok(on().includes('save') && on().includes('load'));
  flow.enterTitle();
  modes.menuButton();
  assert.ok(!on().includes('save') && !on().includes('restart') && !on().includes('quit'));
});

test('speed stays between the limits of the original (50 to 140 ms)', () => {
  startLevel();
  modes.menuButton();
  for (let i = 0; i < 40; i++) modes.menuAction('faster');
  assert.equal(modes.tickMsRef.value, 50);
  for (let i = 0; i < 40; i++) modes.menuAction('slower');
  assert.equal(modes.tickMsRef.value, 140);
  modes.tickMsRef.value = 100;
});

// --- upright: maze view or the whole picture ----------------------------

test('upright shows the big maze while playing, and the whole picture for menus', () => {
  startLevel();
  for (const mode of ['play', 'healing', 'mana', 'map', 'lookAhead', 'confirm', 'gameOverScreen']) {
    state.mode = mode;
    assert.equal(render.showsMaze(state), true, mode);
  }
  for (const mode of ['title', 'trainingSelect', 'help', 'goodbye', 'endSequence']) {
    state.mode = mode;
    assert.equal(render.showsMaze(state), false, mode);
  }
});

test('upright: "Entering level" gets the whole picture, the fades keep the maze', () => {
  startLevel();
  game.startGame(2, 0, false);
  assert.equal(render.showsMaze(state), true);      // fading out from play
  state.transition.phase = 'show';
  assert.equal(render.showsMaze(state), false);
  state.transition.phase = 'fadeIn';
  assert.equal(render.showsMaze(state), true);
});

test('the status strip shows "Could not save" inside its width', () => {
  startLevel();
  state.notice = { text: 'Could not save', untilMs: Infinity };
  drawn.letters.length = 0;
  render.drawStrip(fakeCanvas().getContext('2d'), {}, state);
  assert.equal(drawn.letters.length, 'Could not save'.length);
  for (const { x, y } of drawn.letters) assert.ok(x >= 170 && x + 8 <= 320 && y + 16 <= 58);
});

// --- View: 5x5, 7x7 or 9x9 tiles ----------------------------------------

test('View goes 5, 7, 9 and back to 5, and is remembered', () => {
  startLevel();
  state.upright = true;
  modes.menuButton();
  const seen = [];
  for (let i = 0; i < 3; i++) { modes.menuAction('view'); seen.push(state.view, readView()); }
  assert.deepEqual(seen, [7, 7, 9, 9, 5, 5]);
  assert.equal(state.mode, 'menu');           // the menu stays open
});

test('a damaged setting gives the original view', () => {
  for (const bad of ['banana', '6', '-7', '']) {
    store.set('magic_maze_view', bad);
    assert.equal(readView(), 5);
  }
});

test('View is only offered upright: on its side the original screen is fixed', () => {
  const view = () => modes.menuItems().find((i) => i.id === 'view');
  startLevel();
  modes.menuButton();
  state.upright = true;  assert.equal(view().enabled, true);
  state.upright = false; assert.equal(view().enabled, false);
});

for (const [n, tiles] of [[7, 49], [9, 81]]) {
  test(`${n}x${n}: every tile is drawn, inside the picture`, () => {
    startLevel(2);
    state.level.monsters = [{ x: state.px + (n - 1) / 2, y: state.py, type: 0, hp: 9, dir: 0 }];
    drawn.sprites.length = 0;
    render.drawWide(fakeCanvas().getContext('2d'), state, n);
    const cells = new Set(drawn.sprites.map((s) => `${s.x},${s.y}`));
    assert.equal(cells.size, tiles);
    for (const { x, y } of drawn.sprites) {
      assert.ok(x >= 1 && x + 32 <= n * 32 + 1 && y >= 1 && y + 32 <= n * 32 + 1, `tile at ${x},${y}`);
    }
    // The monster at the edge of the wider view is drawn on top of its tile.
    const edge = drawn.sprites.filter((s) => s.x === 1 + (n - 1) * 32 && s.y === 1 + (n - 1) / 2 * 32);
    assert.ok(edge.length >= 2, 'the monster at the edge is missing');
  });

  test(`${n}x${n}: tapping Yes still hits Yes`, () => {
    startLevel();
    modes.enter('quit');
    drawn.frames.length = 0;
    render.drawWide(fakeCanvas().getContext('2d'), state, n);
    // The Yes button as drawn, back to the coordinates tap.js works with.
    const yes = drawn.frames.find((f) => f.w === 59);
    const { offset } = render.mazePart(state, n);
    picture.lift(offset + yes.x + 30, offset + yes.y + 12); tick();
    assert.equal(state.mode, 'title');
  });
}

test('the magic map always uses the original size, so it stays readable', () => {
  startLevel();
  state.mode = 'map';
  assert.equal(render.mazePart(state, 9).size, 162);
  state.mode = 'play';
  assert.equal(render.mazePart(state, 9).size, 290);
});
