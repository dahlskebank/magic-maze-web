// game.js — moves the player between title screen, levels and ending.
//
// main.js owns the page (canvas, frame loop); this file owns what happens when
// a game starts, a level is finished, or the player restarts or loads. It
// doesn't touch the page, so the tests can run it in Node.
//
// Source mapping:
//   startGame      ↔ MMAZE.PAS:1040-1087 (StartGame, NewGame, RestoreGame)
//   goToLevel      ↔ MMAZE.PAS:297-304   (RestartLevel)
//   finishLevel    ↔ MMAZE.PAS:1060-1067

console.log('[game.js] loaded');

import * as levels from './levels.js';
import * as engine from './engine.js';
import * as flow from './flow.js';
import { readSave } from './save.js';

const { state } = engine;

// Downloads every level up front, so a lost connection can't end a run.
export async function load() {
  state.levelList = await levels.loadAll();
  engine.newGame();
  state.flowHooks = {
    newGame: () => startGame(1, 0, false),
    restore: () => restoreFromSave(),
    train:   (n) => startGame(n, 0, true),
  };
  state.goToLevelHook = goToLevel;
}

export function startGame(levelIndex, score, training) {
  // Fade out from whichever menu we came from, not from the old play screen.
  const fadeFrom = state.mode;
  engine.newGame();
  state.training = training;
  flow.startTransition(levels.get(levelIndex), score, fadeFrom);
}

export function restoreFromSave() {
  const save = readSave() || { level: 1, score: 0 };
  startGame(save.level, save.score, false);
}

// Restart (F9) and load (F4) from inside a running game.
function goToLevel(levelIndex, score) {
  flow.startTransition(levels.get(levelIndex), score, 'play');
}

// Called by main.js after the game ticks. The engine only raises flags when a
// level is finished or the player dies; this decides which screen comes next.
export function afterTick() {
  if (state.mode !== 'play') return;
  if (state.levelExited) finishLevel();
  else if (state.gameOver) flow.enterGameOverScreen();
}

function finishLevel() {
  state.levelExited = false;
  const next = state.level.index + 1;

  if (state.training) {
    // Training never advances: one level, then back to the title.
    flow.enterTitle();
  } else if (levels.hasLevel(next)) {
    flow.startTransition(levels.get(next), state.score, 'play');
  } else {
    state.gameWon = true;
    flow.enterEndSequence();
  }
}
