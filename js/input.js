// input.js — keyboard (and phone buttons, see touch.js) exposing two distinct concepts from the Pascal
// source:
//
//   isPressed(action) — "is this key down?" (Pascal Key[scXxx])
//                       Used for movement, charging up heal/mana, etc. Also
//                       true for a key that was tapped and released since the
//                       last tick, so quick taps are never lost.
//   lastPress         — "what was the most recent keydown?" (Pascal LastPress)
//                       Single-shot triggers — menu selection, cycle spell.
//
// engine.update() calls endTick() once per game tick, which clears the taps
// and lastPress.
//
// Action names come from BRIEF.md decision #4 so future milestones (mobile,
// gamepad) only need to remap inputs to actions, not retouch the engine.

console.log('[input.js] loaded');

// Physical keys (event.code), so letters work on every keyboard layout.
// One key may map to multiple actions (e.g. 'Enter' is both confirm AND yes).
// The FIRST action is the one lastPress reports. One action may have multiple
// keys.
const KEY_MAP = {
  ArrowUp:      ['up'],
  ArrowRight:   ['right'],
  ArrowDown:    ['down'],
  ArrowLeft:    ['left'],
  ControlLeft:  ['cast'],
  ControlRight: ['cast'],
  // Second fire key. Ctrl is the original one, but Chrome reserves Ctrl+N
  // (new window) and Ctrl+PgUp/PgDn (switch tab), and a page can't block those.
  Space:        ['confirm', 'cast'],
  AltLeft:      ['cycle_spell'],
  AltRight:     ['cycle_spell'],
  KeyH:         ['heal'],
  KeyN:         ['mana', 'no'],     // 'no' answers a confirm dialog
  KeyM:         ['map'],
  KeyL:         ['look_ahead'],
  KeyS:         ['sound_toggle'],
  KeyY:         ['yes'],
  KeyQ:         ['quit_q'],         // leaves menus; Alt+Q quits during play
  KeyK:         ['cheat_k'],
  KeyD:         ['cheat_d'],
  F1:           ['help'],
  F4:           ['load'],
  F5:           ['save'],
  F9:           ['restart'],
  F10:          ['quit'],           // single-key quit shortcut (Pascal scF10)
  PageUp:       ['vol_up'],
  PageDown:     ['vol_down'],
  Enter:        ['confirm', 'yes'], // also accepts a confirm dialog
  NumpadEnter:  ['confirm', 'yes'],
  Escape:       ['cancel'],
};

// Keys where the printed character matters, not the position: '+' and '-' sit
// in different places on a Norwegian and a US keyboard. '=' is the US '+' key
// without Shift. The numpad keys report '+' and '-' too.
const CHAR_MAP = {
  '+': ['speed_up'],
  '=': ['speed_up'],
  '-': ['speed_down'],
};

function actionsFor(ev) {
  return CHAR_MAP[ev.key] || KEY_MAP[ev.code] || [];
}

const held = new Map();        // key code → its actions, while the key is down
const tapped = new Set();      // actions pressed since the last tick
let lastPress = null;
let ctrlDownAt = -Infinity;    // when left Ctrl went down, for the AltGr check
let attached = false;
let onFirstGesture = null;     // called on the very first keydown (audio unlock)

export function attach(firstGestureCb) {
  if (attached) return;
  attached = true;
  onFirstGesture = firstGestureCb || null;
  window.addEventListener('keydown', (ev) => {
    if (onFirstGesture) { onFirstGesture(); onFirstGesture = null; }
    const actions = actionsFor(ev);
    if (!actions.length) return;
    ev.preventDefault();
    if (ev.repeat) return;
    if (ev.code === 'ControlLeft') ctrlDownAt = ev.timeStamp;
    if (ev.key === 'AltGraph') dropFakeCtrl(ev);
    press(ev.code, actions);
  });
  // Release by key, not by character: with Shift involved, a key can report
  // one character going down and another coming up.
  window.addEventListener('keyup', (ev) => { release(ev.code); });
  window.addEventListener('blur', releaseAll);
}

// A key or phone button goes down. `id` says which one, so that two of them
// with the same action (Ctrl and Space) don't release each other. Pressing an
// id that is already down replaces its actions: a thumb sliding over the arrows.
export function press(id, actions) {
  for (const a of held.get(id) || []) tapped.delete(a);
  held.set(id, actions);
  tap(actions);
}
export function release(id) { held.delete(id); }
export function releaseAll() { held.clear(); tapped.clear(); }

// Pressed and released at once.
export function tap(actions) {
  for (const a of actions) tapped.add(a);
  lastPress = actions[0];
}

// Windows sends AltGr (right Alt on most European keyboards) as a left Ctrl
// press plus an AltGraph press at the same moment. Without this, changing
// spell would also fire one. A Ctrl that was already held is left alone.
function dropFakeCtrl(ev) {
  if (ev.timeStamp - ctrlDownAt > 20) return;
  held.delete('ControlLeft');
  tapped.delete('cast');
}

export function isPressed(action) {
  if (tapped.has(action)) return true;
  for (const actions of held.values()) if (actions.includes(action)) return true;
  return false;
}
export function getLastPress() { return lastPress; }
export function endTick() { lastPress = null; tapped.clear(); }
