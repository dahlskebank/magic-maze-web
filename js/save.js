// save.js — the single save slot, kept in localStorage instead of MM_SAV.GAM.
//
// Like the original (MMAZE.PAS:307-335) it stores only which level you were on
// and the score you entered it with. Loading starts that level from the top.

console.log('[save.js] loaded');

import { hasLevel } from './levels.js';

const SAVE_KEY = 'magic_maze_save_v1';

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
