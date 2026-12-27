// save.js — what is remembered between visits, in localStorage: the single save
// slot (instead of MM_SAV.GAM) and the size of the view on a phone.
//
// Like the original (MMAZE.PAS:307-335) it stores only which level you were on
// and the score you entered it with. Loading starts that level from the top.

console.log('[save.js] loaded');

import { hasLevel } from './levels.js';

const SAVE_KEY = 'magic_maze_save_v1';
const VIEW_KEY = 'magic_maze_view';

// Tiles you can see across. 5 is the original.
export const VIEWS = [5, 7, 9];

// Returns true if the save was stored. Browsers can refuse: site data blocked,
// or storage full.
export function writeSave(level, score) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ level, score }));
    return true;
  } catch (err) {
    console.warn('[save.js] save failed:', err);
    return false;
  }
}

// Returns { level, score }, or null if there is no usable save.
export function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (data && hasLevel(data.level) && Number.isFinite(data.score)) return data;
  } catch { /* blocked or damaged: treat as no save */ }
  return null;
}

export function readView() {
  try {
    const n = Number(localStorage.getItem(VIEW_KEY));
    if (VIEWS.includes(n)) return n;
  } catch { /* blocked: use the original */ }
  return VIEWS[0];
}

export function writeView(n) {
  try { localStorage.setItem(VIEW_KEY, n); } catch { /* then it lasts for this visit */ }
}
