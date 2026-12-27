// tap.js — what a finger on the picture means, for each screen.
//
// Coordinates are the original 320x200 ones, whatever the size on the phone.
// Like menus on a phone: move() while the finger is down highlights, lift()
// chooses. So you can slide to the right row before letting go.

console.log('[tap.js] loaded');

import * as input from './input.js';
import * as flow from './flow.js';
import * as modes from './modes.js';
import { state } from './engine.js';
import { MENU_LX, MENU_RX, MENU_TY, TRAIN_BOX, TRAIN_ROW_Y, YES_BOX, NO_BOX, MAP_BOX } from './render.js';

const ROW = 16;

const inBox = (b, x, y, extra = 0) => x >= b.x - extra && x < b.x + b.w + extra
                                   && y >= b.y - extra && y < b.y + b.h + extra;

// The row under the finger, or -1.
function titleRow(x, y) {
  const i = Math.floor((y - MENU_TY - 2) / ROW);
  return x >= MENU_LX && x <= MENU_RX && i >= 0 && i < flow.TITLE_ITEMS.length ? i : -1;
}
function trainRow(x, y) {
  const i = Math.floor((y - TRAIN_ROW_Y) / ROW);
  return inBox(TRAIN_BOX, x, y) && i >= 0 && i < (state.levelList || []).length ? i : -1;
}

export function move(x, y) {
  if (state.mode === 'title') {
    const i = titleRow(x, y);
    if (i >= 0) state.titleCursor = i;
  } else if (state.mode === 'trainingSelect') {
    const i = trainRow(x, y);
    if (i >= 0) state.trainCursor = i;
  }
}

export function lift(x, y) {
  move(x, y);
  switch (state.mode) {
    case 'title':
      if (titleRow(x, y) >= 0) flow.chooseTitle(state.titleCursor);
      break;
    case 'trainingSelect':
      if (trainRow(x, y) >= 0) flow.chooseTraining(state.trainCursor);
      break;
    case 'confirm':
      if (inBox(YES_BOX, x, y, 5)) input.tap(['yes']);
      else if (inBox(NO_BOX, x, y, 5)) input.tap(['no']);
      break;
    case 'play':
      if (x < 95 && y > 178) modes.enter('help');    // "F1 for help" in the picture
      break;
    case 'map':
      if (inBox(MAP_BOX, x, y)) modes.toggleMapZoom();
      break;
    case 'help':
      input.tap(['cancel']);
      break;
    case 'transition': case 'gameOverScreen': case 'endSequence': case 'goodbye':
      input.tap(['confirm']);                        // "tap to continue"
      break;
  }
}
