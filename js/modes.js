// modes.js — non-play game modes that suspend the regular update loop.
//
// Healing / mana / magic-map / look-ahead / help / yes-no-confirm. Each is a
// thin port of the corresponding sub-loop in the Pascal source, but rather
// than blocking inside an inner WHILE loop we drive them as alternative
// branches of engine.update().
//
// Source mapping:
//   heal mode      ↔ MMAZE.PAS:786-796
//   mana mode      ↔ MMAZE.PAS:798-807
//   map mode       ↔ MMAZE.PAS:809-836
//   look-ahead     ↔ MMAZE.PAS:838-862
//   help / cheat   ↔ MMAZE.PAS:142-189
//   yes-no confirm ↔ MMAZE.PAS:337-352 (SureYN)
//   F9 restart     ↔ MMAZE.PAS:864
//   F4 load        ↔ MMAZE.PAS:871
//   F5 save        ↔ MMAZE.PAS:873
//
// The save slot itself lives in save.js.

console.log('[modes.js] loaded');

import * as input from './input.js';
import * as audio from './audio.js';
import { state } from './engine.js';
import * as flow from './flow.js';
import { readSave, writeSave } from './save.js';

const NOTICE_MS = 2000;

// Help screen tunables (MMAZE.PAS:65, :157).
export const TICK_MS_DEFAULT = 100;
export const TICK_MS_MIN     = 50;
export const TICK_MS_MAX     = 140;
const TICK_MS_STEP = 5;

export const tickMsRef = { value: TICK_MS_DEFAULT };

// --- mode entry from play mode -----------------------------------------

// Check lastPress + held keys for mode triggers. Called at the tail of the
// normal play tick.
export function tryEnter() {
  const last = input.getLastPress();

  // Heal & mana are held-key spells. The conditions match Pascal exactly:
  // heal needs PMana>2 AND PEnergy<97; mana needs PMana<97 AND PEnergy>20.
  // The first step happens right away, so a quick tap also counts.
  if (last === 'heal' && state.pMana > 2 && state.pEnergy < 97) {
    state.mode = 'healing';
    updateHealing();
    return;
  }
  if (last === 'mana' && state.pMana < 97 && state.pEnergy > 20) {
    state.mode = 'mana';
    updateMana();
    return;
  }
  if (last === 'map' && state.pMana > 0) {
    state.pMana--;
    state.mode = 'map';
    return;
  }
  if (last === 'look_ahead' && state.pMana > 0) {
    state.lookAheadX = state.px;
    state.lookAheadY = state.py;
    state.mode = 'lookAhead';
    return;
  }
  if (last === 'help') {
    state.mode = 'help';
    return;
  }
  if (last === 'restart') {
    openConfirm('restart the level', () => restartLevel());
    return;
  }
  if (last === 'load') {
    if (readSave()) openConfirm('load a saved game', () => loadGame());
    return;
  }
  if (last === 'save') {
    // Not in training: it would overwrite the real save (MMAZE.PAS:873).
    if (!state.training) openConfirm('save current game', () => saveGame());
    return;
  }
  // Quit: F10 alone, OR Alt+Q held together (MMAZE.PAS:875). Q alone does
  // nothing during play.
  const f10Quit = last === 'quit';
  const altQQuit = input.isPressed('cycle_spell') && input.isPressed('quit_q');
  if (f10Quit || altQQuit) {
    openConfirm('quit this game', () => flow.enterTitle());
    return;
  }
}

// --- per-tick update inside a non-play mode -----------------------------

export function update() {
  switch (state.mode) {
    case 'healing':   updateHealing();   break;
    case 'mana':      updateMana();      break;
    case 'map':       updateMap();       break;
    case 'lookAhead': updateLookAhead(); break;
    case 'help':      updateHelp();      break;
    case 'confirm':   updateConfirm();   break;
  }
}

// Heal: -2 mana, +2 energy per tick while H held. (Pascal does Dec(PMana)
// twice and Inc(PEnergy) twice — the brief's "+1 energy" is a typo.)
function updateHealing() {
  if (!input.isPressed('heal') || state.pMana <= 2 || state.pEnergy >= 97) {
    state.mode = 'play';
    return;
  }
  state.pMana -= 2;
  state.pEnergy += 2;
}

// Summon Mana: +2 mana, -3 energy per tick while N held.
function updateMana() {
  if (!input.isPressed('mana') || state.pMana >= 97 || state.pEnergy <= 20) {
    state.mode = 'play';
    return;
  }
  state.pMana += 2;
  state.pEnergy -= 3;
}

// Magic map: passive overview. M or Esc dismisses.
function updateMap() {
  const last = input.getLastPress();
  if (last === 'map' || last === 'cancel') {
    state.mode = 'play';
  }
}

// Look-ahead: free-roaming "magic eye". Costs 1 mana per tile moved. Exits
// on L, Esc, or zero mana.
function updateLookAhead() {
  if (state.pMana < 1) { state.mode = 'play'; return; }
  const last = input.getLastPress();
  if (last === 'look_ahead' || last === 'cancel') {
    state.mode = 'play';
    return;
  }
  // Each held arrow tries to move the eye; each successful step costs 1 mana.
  // Pascal repeats the same up/right/down/left order.
  if (input.isPressed('up')    && state.lookAheadY > 0)   { state.lookAheadY--; state.pMana--; }
  if (input.isPressed('right') && state.lookAheadX < 127) { state.lookAheadX++; state.pMana--; }
  if (input.isPressed('down')  && state.lookAheadY < 127) { state.lookAheadY++; state.pMana--; }
  if (input.isPressed('left')  && state.lookAheadX > 0)   { state.lookAheadX--; state.pMana--; }
}

// Help screen: speed slider + cheat code (K+D held). Esc returns.
function updateHelp() {
  if (input.isPressed('speed_up')   && tickMsRef.value > TICK_MS_MIN) tickMsRef.value -= TICK_MS_STEP;
  if (input.isPressed('speed_down') && tickMsRef.value < TICK_MS_MAX) tickMsRef.value += TICK_MS_STEP;
  if (input.isPressed('cheat_k') && input.isPressed('cheat_d')) {
    state.keys = [3, 3, 3];
    state.score = 0;
    state.pMana = 100;
    state.pEnergy = 100;
  }
  if (input.getLastPress() === 'cancel') state.mode = 'play';
}

// Yes/no confirmation dialog. Only N and Esc mean No, like SureYN in the
// original: the keys that open the dialog (F10, Alt+Q) are often still held.
function updateConfirm() {
  if (!state.modal) { state.mode = 'play'; return; }
  if (input.isPressed('yes')) {
    const fn = state.modal.onYes;
    state.modal = null;
    state.mode = 'play';
    if (fn) fn();
  } else if (input.isPressed('no') || input.isPressed('cancel')) {
    state.modal = null;
    state.mode = 'play';
  }
}

// --- helpers ------------------------------------------------------------

function openConfirm(text, onYes) {
  state.modal = { text, onYes };
  state.mode = 'confirm';
}

function restartLevel() {
  state.goToLevelHook(state.checkpoint.level, state.checkpoint.score);
}

function saveGame() {
  const ok = writeSave(state.checkpoint.level, state.checkpoint.score);
  if (ok) audio.playSnd('bonus');
  state.notice = {
    text: ok ? 'Game saved' : 'Could not save',
    untilMs: performance.now() + NOTICE_MS,
  };
}

// Loading always continues the real game, also from inside a training level.
function loadGame() {
  const save = readSave();
  if (!save) return;
  state.training = false;
  state.goToLevelHook(save.level, save.score);
}
