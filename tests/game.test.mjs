// Run with:  node --test
// Numbers in brackets refer to docs/reviews/2026-12-26-full-code-review.md.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  state, store, storage, network, played, modes, flow, game,
  down, up, tap, tick, startLevel, passLevelIntro, monsterNextToPlayer,
} from './helpers.mjs';

const SAVE = 'magic_maze_save_v1';
beforeEach(() => { store.clear(); });

// --- death --------------------------------------------------------------

// The game-over screen only opens from play mode, so gameOver in any other mode
// is the lock-up: no key does anything any more.
for (const key of ['KeyH', 'KeyM', 'KeyL', 'F1', 'F9', 'F10']) {
  test(`dying while pressing ${key} never locks the game [1]`, () => {
    startLevel();
    monsterNextToPlayer();
    state.pEnergy = 1;
    tap(key); tick();
    for (let i = 0; i < 5; i++) {
      assert.ok(!(state.gameOver && state.mode !== 'play'), `locked in ${state.mode}`);
      tap('Escape'); tick();
    }
    assert.equal(state.gameOver, true);
  });
}

test('a heal at zero energy saves you, as in the original [1]', () => {
  startLevel();
  monsterNextToPlayer();
  state.pEnergy = 1;
  down('KeyH');
  tick();
  state.level.monsters = [];
  tick(5);
  up('KeyH');
  tick(3);
  assert.equal(state.gameOver, false);
  assert.equal(state.mode, 'play');
  assert.ok(state.pEnergy > 0);
});

test('reaching the exit with no energy left is a death, not a win [1]', () => {
  startLevel();
  state.level.tiles[state.py][state.px][1] = 39;    // the exit
  state.pEnergy = 0;
  tick();
  assert.equal(state.gameOver, true);
  assert.equal(state.levelExited, false);
});

test('dying plays the scream [13]', () => {
  startLevel();
  state.pEnergy = 0;
  tick();
  assert.deepEqual(played, ['argh']);
});

// --- dialogs ------------------------------------------------------------

test('holding F10 keeps the quit dialog open [2]', () => {
  startLevel();
  down('F10');
  for (let i = 0; i < 5; i++) { tick(); assert.equal(state.mode, 'confirm'); }
});

test('holding Alt+Q keeps the quit dialog open [2]', () => {
  startLevel();
  down('AltLeft', { key: 'Alt' });
  down('KeyQ');
  for (let i = 0; i < 5; i++) { tick(); assert.equal(state.mode, 'confirm'); }
});

test('Alt+N does not open the quit dialog [2]', () => {
  startLevel();
  state.pMana = 100;              // summon mana is not possible either
  down('AltLeft', { key: 'Alt' });
  down('KeyN');
  tick();
  assert.equal(state.mode, 'play');
});

for (const key of ['KeyN', 'Escape']) {
  test(`${key} answers No in a dialog [2]`, () => {
    startLevel();
    tap('F10'); tick();
    tap(key); tick();
    assert.equal(state.mode, 'play');
  });
}

test('Q still jumps to Quit in the title menu [2]', () => {
  flow.enterTitle();
  tap('KeyQ'); tick();
  assert.equal(state.titleCursor, 3);
});

// --- saving -------------------------------------------------------------

test('F5 cannot overwrite the save from a training level [3]', () => {
  startLevel(10, { training: true });
  store.set(SAVE, '{"level":4,"score":900}');
  tap('F5'); tick();
  tap('KeyY'); tick();
  assert.equal(store.get(SAVE), '{"level":4,"score":900}');
});

test('F5 saves level and score in a normal game', () => {
  startLevel(3);
  tap('F5'); tick();
  tap('KeyY'); tick();
  assert.deepEqual(JSON.parse(store.get(SAVE)), { level: 3, score: 0 });
});

test('a failed save tells the player [12]', (t) => {
  t.mock.method(console, 'warn', () => {});   // the warning is expected here
  startLevel();
  storage.broken = true;
  tap('F5'); tick();
  tap('KeyY'); tick();
  assert.equal(state.notice.text, 'Could not save');
});

test('a successful save tells the player [12]', () => {
  startLevel();
  tap('F5'); tick();
  tap('KeyY'); tick();
  assert.equal(state.notice.text, 'Game saved');
});

test('loading a save during training continues the real game [11]', () => {
  startLevel(1, { training: true });
  store.set(SAVE, '{"level":5,"score":700}');
  tap('F4'); tick();
  tap('KeyY'); tick();
  passLevelIntro();
  assert.equal(state.training, false);
  assert.equal(state.level.index, 5);
  assert.equal(state.score, 700);
});

for (const bad of ['not json', '{"level":99,"score":0}', '{"score":5}', 'null']) {
  test(`a damaged save (${bad}) starts a new game instead of crashing`, () => {
    store.set(SAVE, bad);
    flow.enterTitle();
    game.restoreFromSave();
    passLevelIntro();
    assert.equal(state.level.index, 1);
    assert.equal(state.score, 0);
  });
}

// --- levels -------------------------------------------------------------

test('the next level works without a connection [4]', () => {
  startLevel(1);
  network.online = false;
  state.level.tiles[state.py][state.px][1] = 39;
  tick();
  game.afterTick();
  passLevelIntro();
  assert.equal(state.level.index, 2);
  assert.equal(state.gameOver, false);
});

test('monsters stop as soon as a restart is confirmed [5]', () => {
  startLevel();
  monsterNextToPlayer();
  tap('F9'); tick();
  tap('KeyY'); tick();
  const energy = state.pEnergy;
  tick(10);
  assert.equal(state.pEnergy, energy);
});

test('a restarted level is fresh: opened chests are back [5]', () => {
  startLevel();
  const before = JSON.stringify(state.level.tiles);
  state.level.tiles[10][10][1] = 20;
  state.score = 500;
  tap('F9'); tick();
  tap('KeyY'); tick();
  passLevelIntro();
  assert.equal(JSON.stringify(state.level.tiles), before);
  assert.equal(state.score, 0);
});

test('a new game shows the name of level 1 first [14]', () => {
  flow.enterTitle();
  game.startGame(1, 0, false);
  assert.equal(state.mode, 'transition');
  assert.equal(state.transition.level.name, 'Easy, peasy...');
});

test('finishing a training level returns to the title', () => {
  startLevel(2, { training: true });
  state.level.tiles[state.py][state.px][1] = 39;
  tick();
  game.afterTick();
  assert.equal(state.mode, 'title');
});

test('finishing level 10 starts the end sequence', () => {
  startLevel(10);
  state.level.tiles[state.py][state.px][1] = 39;
  tick();
  game.afterTick();
  assert.equal(state.mode, 'endSequence');
});

// --- keyboard -----------------------------------------------------------

for (const key of ['Space', 'Enter', 'ControlLeft']) {
  test(`${key} starts a new game from the title [6]`, () => {
    flow.enterTitle();
    tap(key, { key: key === 'ControlLeft' ? 'Control' : key }); tick();
    assert.equal(state.mode, 'transition');
  });
}

test('a tap shorter than one tick answers a dialog [7]', () => {
  startLevel();
  tap('F10'); tick();
  tap('KeyY'); tick();
  assert.equal(state.mode, 'title');
});

test('a short tap turns the wizard, once [7]', () => {
  startLevel();                   // starts facing down
  const x = state.px;
  tap('ArrowRight');
  tick(3);
  assert.equal(state.pm, 1);
  assert.equal(state.px, x);
});

test('a short tap on H heals one step [7]', () => {
  startLevel();
  state.pEnergy = 50;
  state.pMana = 50;
  tap('KeyH');
  tick(3);
  assert.equal(state.pEnergy, 52);
  assert.equal(state.mode, 'play');
});

const speedKeys = [
  ['Norwegian +', 'Minus',          '+', 95],
  ['Norwegian -', 'Slash',          '-', 105],
  ['Norwegian \\', 'Equal',         '\\', 100],
  ['US +',        'Equal',          '+', 95],
  ['US -',        'Minus',          '-', 105],
  ['numpad +',    'NumpadAdd',      '+', 95],
  ['numpad -',    'NumpadSubtract', '-', 105],
];
for (const [name, code, key, ms] of speedKeys) {
  test(`${name} on the help screen sets the tick to ${ms} ms [8]`, () => {
    startLevel();
    modes.tickMsRef.value = 100;
    tap('F1'); tick();
    tap(code, { key }); tick();
    assert.equal(modes.tickMsRef.value, ms);
    modes.tickMsRef.value = 100;
  });
}

test('AltGr changes spell without firing [9]', () => {
  startLevel();
  const spell = state.currentSpell;
  // Windows sends AltGr as a Ctrl press and an AltGraph press together.
  down('ControlLeft', { key: 'Control', timeStamp: 1000 });
  down('AltRight', { key: 'AltGraph', timeStamp: 1000 });
  tick();
  assert.equal(state.spell, null);
  assert.equal(state.currentSpell, (spell + 1) % 3);
});

test('AltGr while really holding Ctrl keeps firing [9]', () => {
  startLevel();
  down('ControlLeft', { key: 'Control', timeStamp: 1000 });
  tick();
  state.spell = null;
  down('ControlLeft', { key: 'Control', timeStamp: 3000, repeat: true });
  down('AltRight', { key: 'AltGraph', timeStamp: 3000 });
  tick();
  assert.notEqual(state.spell, null);
});

test('Space fires during play [10]', () => {
  startLevel();
  tap('Space'); tick();
  assert.notEqual(state.spell, null);
});

test('releasing one fire key keeps the other one firing [10]', () => {
  startLevel();
  down('ControlLeft', { key: 'Control' });
  down('Space');
  tick();
  up('Space');
  state.spell = null;
  tick();
  assert.notEqual(state.spell, null);
});

// --- title menu ---------------------------------------------------------

test('Quit shows the goodbye screen, and any key returns to the title [16]', () => {
  flow.enterTitle();
  tap('KeyQ'); tick();
  tap('Enter'); tick();
  assert.equal(state.mode, 'goodbye');
  tap('Space'); tick();
  assert.equal(state.mode, 'title');
});
