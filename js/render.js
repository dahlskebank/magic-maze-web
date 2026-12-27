// render.js — draws the current game state to a 320x200 backing buffer.
//
// Modes from engine state:
//   'title'           — title.png + 4-item menu
//   'trainingSelect'  — level list with cursor
//   'transition'      — fade-out / "Entering level N" / fade-in stack
//   'endSequence'     — LuciPer image then scrolling credits
//   'gameOverScreen'  — frozen play view + banner, awaits keypress
//   'goodbye'         — what "Quit" shows, awaits keypress
//   'play'            — gameplay viewport + HUD (M1/M2/M3 baseline)
//   'healing' / 'mana' — same as play, HUD spell icon shows the heal/mana sigil
//   'map'             — magic map replaces the gameplay viewport
//   'lookAhead'       — viewport follows the magic eye, eye sprite at centre
//   'help'            — full-screen help with speed slider
//   'confirm'         — game frozen, modal dialog overlay

console.log('[render.js] loaded');

import { tile } from './levels.js';
import {
  drawSprite, bgSheetIndex, fgSheetIndex,
  backImage, titleImage, endImage, paletteColor, meta, MAX_SPR,
} from './assets.js';
import { drawText, drawCentred, drawRight } from './font.js';
import { tickMsRef, TICK_MS_DEFAULT, TICK_MS_MIN, TICK_MS_MAX } from './modes.js';
import { TITLE_ITEMS, getCredits, getGoodbyeLines } from './flow.js';
import { state as appState } from './engine.js';

const VIEW_PX = 16;
const VIEW_PY = 16;
const VIEW_SIZE = 160;
const TILE = 32;
const C_SPELL_BASE = 10;
const C_MONSTERS  = 40;
const C_EYE = 16;

// HUD layout (MMAZE.PAS:570-593, 574-584).
const SPELL_ICON_X = 180, SPELL_ICON_Y = 16;
const KEYS_X = 215, KEYS_Y = 16, KEY_STEP = 7;
const LIFE_X = 215, LIFE_Y = 57, BAR_H = 8;
const MANA_X = 215, MANA_Y = 65;
const SCORE_X = 215, SCORE_Y = 77, SCORE_W = 100, SCORE_H = 13;
const TRAINING_X = 238, TRAINING_Y = 180;    // MMAZE.PAS:1046-1048
const NOTICE_X = 248, NOTICE_Y = 120;        // empty part of the panel

// Magic-map layout (MMAZE.PAS:818-830).
const MAP_OX = 32, MAP_OY = 32;
const MAP_FIRST = -3, MAP_LAST = 130;         // 128 tiles and a border of 3
const MAP_W = MAP_LAST - MAP_FIRST + 1;
export const MAP_BOX = { x: VIEW_PX, y: VIEW_PY, w: VIEW_SIZE, h: VIEW_SIZE };

// Title menu layout (MMAZE.PAS:1147-1148).
export const MENU_LX = 80, MENU_RX = 240, MENU_TY = 68;
const MENU_BY = 135;

// Training list. tap.js needs these too.
export const TRAIN_BOX = { x: 6, y: 4, w: 308, h: 192 };
export const TRAIN_ROW_Y = 30;

// On a phone the dialog has two buttons instead of "([Y]es or [N]o?)".
export const YES_BOX = { x: 28,  y: 114, w: 60, h: 24 };
export const NO_BOX  = { x: 104, y: 114, w: 60, h: 24 };

// End-sequence credit colour keys → palette indices.
const CREDIT_COLORS = { 'K': 255, 'R': 20, 'G': 30, 'B': 40, '.': 0 };

let ctx = null;
let reach = 2;         // tiles you see in each direction: 2 = the original 5x5

export function init(canvas) {
  ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
}

export function draw(state) {
  if (!ctx) return;

  // The phone menu lies on top of the screen it was opened from.
  switch (state.mode === 'menu' ? state.menuFrom : state.mode) {
    case 'title':           drawTitleScreen(state);     return;
    case 'trainingSelect':  drawTrainingSelect(state);  return;
    case 'endSequence':     drawEndSequence(state);     return;
    case 'transition':      drawTransition(state);      return;
    case 'goodbye':         drawGoodbye();              return;
  }

  // Everything else needs a level to draw against.
  if (!state.level) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 200);
    return;
  }

  drawPlayFrame(state);

  if (state.mode === 'confirm' && state.modal) drawConfirm(state.modal);
  if (state.mode === 'help')                   drawHelpScreen(state);

  if (state.gameWon)       drawBanner('VICTORY!',  paletteColor(30));
  else if (state.gameOver) drawGameOverBanner(state);
}

function anyKey() { return appState.touch ? 'tap to continue' : 'press any key'; }

// --- upright phone: the maze and the status as separate pictures --------

// True when only the maze and the status matter, false for the screens that
// need all of the 320x200 picture.
export function showsMaze(state) {
  const mode = state.mode === 'menu' ? state.menuFrom : state.mode;
  if (mode === 'transition') {
    const { phase, fadeFrom } = state.transition;
    return phase === 'fadeIn' || (phase === 'fadeOut1' && fadeFrom === 'play');
  }
  return !['title', 'trainingSelect', 'endSequence', 'goodbye', 'help'].includes(mode);
}

// The part of the picture the maze view shows: its size with a thin frame, and
// where its corner is in the original coordinates (below 0 for wider views).
// The magic map always gets the original size, or it would be tiny.
export function mazePart(state, view) {
  const n = state.mode === 'map' ? 5 : view;
  return { n, size: n * TILE + 2, offset: VIEW_PX - 1 - (n - 5) * TILE / 2 };
}

export function drawMaze(c, picture, state, view) {
  const { n, size, offset } = mazePart(state, view);
  if (n === 5) c.drawImage(picture, offset, offset, size, size, 0, 0, size, size);
  else drawWide(c, state, n);
}

// 7x7 or 9x9 tiles, which the original picture has no room for. Same drawing
// code, moved so that the wizard stays in the middle.
export function drawWide(c, state, n) {
  const { size, offset } = mazePart(state, n);
  const picture = ctx;
  ctx = c;
  reach = (n - 1) / 2;
  c.save();
  try {
    c.fillStyle = '#777';                        // the frame, as in back.png
    c.fillRect(0, 0, size, size);
    c.translate(-offset, -offset);
    drawScene(state);
    if (state.mode === 'confirm' && state.modal) drawConfirm(state.modal);
    if (state.gameOver && state.mode !== 'transition') drawGameOverBanner(state);
    if (state.mode === 'transition') {
      const { phase, progress } = state.transition;
      drawFadeOverlay(phase === 'fadeIn' ? 1 - progress : progress);
    }
  } finally {
    c.restore();
    ctx = picture;
    reach = 2;
  }
}

// Copied from the finished picture, so fades and icons come along by itself.
export function drawStrip(c, picture, state) {
  c.drawImage(picture, 250, 150, 1, 1, 0, 0, 320, 58);         // panel colour
  c.drawImage(picture, 178, 52, 142, 22, 8, 7, 142, 22);       // life, mana
  c.drawImage(picture, 178, 76, 142, 16, 8, 35, 142, 16);      // score
  c.drawImage(picture, 178, 15, 142, 34, 170, 5, 142, 34);     // spell, keys
  if (state.mode === 'transition') return;
  if (noticeText(state)) drawCentred(c, noticeText(state), 241, 40, paletteColor(10));
  else if (state.training) drawCentred(c, 'TRAINING!', 241, 40, paletteColor(9));
}

// --- the play frame (gameplay + HUD) -----------------------------------

function drawPlayFrame(state) {
  // 1. UI chrome.
  const back = backImage();
  if (back) ctx.drawImage(back, 0, 0);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 200); }

  // 2. Gameplay region: viewport, magic map, or look-ahead view.
  if (state.mode === 'map') {
    drawMagicMap(state);
  } else {
    drawScene(state);
  }

  // 3. HUD.
  drawSpellIcon(state);
  drawKeys(state);
  drawBars(state);
  drawScore(state);
  if (state.training) drawTrainingLabel();
  drawNotice(state);
}

// --- gameplay viewport --------------------------------------------------

function drawScene(state) {
  const vx = state.mode === 'lookAhead' ? state.lookAheadX : state.px;
  const vy = state.mode === 'lookAhead' ? state.lookAheadY : state.py;
  drawViewport(state, vx, vy);
  drawPlayer(state, vx, vy);
  drawMonsters(state, vx, vy);
  drawSpell(state, vx, vy);
  if (state.mode === 'lookAhead') drawEye();
}

function drawViewport(state, vx, vy) {
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const wx = vx + dx;
      const wy = vy + dy;
      const sx = VIEW_PX + (dx + 2) * TILE;
      const sy = VIEW_PY + (dy + 2) * TILE;
      const t = tile(state.level, wx, wy);
      let a = t[0];
      const b = t[1];
      if (a === 0 && (wx & 2) === 2 && (wy & 2) === 2) a = 1;
      drawSprite(ctx, bgSheetIndex(a), sx, sy);
      if (b > 0 && b <= MAX_SPR) drawSprite(ctx, fgSheetIndex(b), sx, sy);
    }
  }
}

function drawPlayer(state, vx, vy) {
  const dx = state.px - vx;
  const dy = state.py - vy;
  if (Math.abs(dx) > reach || Math.abs(dy) > reach) return;
  const sx = VIEW_PX + (dx + 2) * TILE;
  const sy = VIEW_PY + (dy + 2) * TILE;
  drawSprite(ctx, fgSheetIndex(state.pm), sx, sy);
}

function drawMonsters(state, vx, vy) {
  for (const m of state.level.monsters) {
    if (m.hp <= 0) continue;
    const dx = m.x - vx;
    const dy = m.y - vy;
    if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
    const sx = VIEW_PX + (dx + 2) * TILE;
    const sy = VIEW_PY + (dy + 2) * TILE;
    drawSprite(ctx, fgSheetIndex(C_MONSTERS + m.type), sx, sy);
  }
}

function drawSpell(state, vx, vy) {
  const sp = state.spell;
  if (!sp) return;
  const dx = sp.x - vx;
  const dy = sp.y - vy;
  if (Math.abs(dx) > reach || Math.abs(dy) > reach) return;
  const sx = VIEW_PX + (dx + 2) * TILE;
  const sy = VIEW_PY + (dy + 2) * TILE;
  drawSprite(ctx, fgSheetIndex(C_SPELL_BASE + sp.type), sx, sy);
}

function drawEye() {
  drawSprite(ctx, fgSheetIndex(C_EYE), VIEW_PX + 2 * TILE, VIEW_PY + 2 * TILE);
}

// --- magic map ----------------------------------------------------------

// Which tiles a zoomed map shows: n by n, starting at x, y. The wizard is in the
// middle, except near the edges, where the view stops at the border.
export function mapWindow(px, py, zoom) {
  const n = Math.floor(VIEW_SIZE / zoom);
  const start = (p) => Math.max(MAP_FIRST, Math.min(MAP_LAST + 1 - n, p - Math.floor(n / 2)));
  return { x: start(px), y: start(py), n };
}

let mapCanvas = null;      // the map at one pixel per tile

function drawMagicMap(state) {
  ctx.fillStyle = '#000';
  ctx.fillRect(VIEW_PX, VIEW_PY, VIEW_SIZE, VIEW_SIZE);

  if (!mapCanvas) {
    mapCanvas = document.createElement('canvas');
    mapCanvas.width = mapCanvas.height = MAP_W;
  }
  const c = mapCanvas.getContext('2d');
  c.putImageData(mapPixels(c, state), 0, 0);

  const zoom = state.mapZoom;
  if (zoom === 1) {
    ctx.drawImage(mapCanvas, MAP_OX + MAP_FIRST, MAP_OY + MAP_FIRST);
    drawMapWizard(MAP_OX + state.px, MAP_OY + state.py, 1);
  } else {
    const { x, y, n } = mapWindow(state.px, state.py, zoom);
    ctx.drawImage(mapCanvas, x - MAP_FIRST, y - MAP_FIRST, n, n, VIEW_PX, VIEW_PY, n * zoom, n * zoom);
    drawMapWizard(VIEW_PX + (state.px - x) * zoom, VIEW_PY + (state.py - y) * zoom, zoom);
  }
}

// One pixel larger than his tile on every side, so he stands out.
function drawMapWizard(x, y, zoom) {
  ctx.fillStyle = paletteColor(40);
  ctx.fillRect(x - 1, y - 1, zoom + 2, zoom + 2);
}

function mapPixels(c, state) {
  const palette = meta().palette;
  const wall = palette[255], door = palette[30], mon = palette[20];
  const img = c.createImageData(MAP_W, MAP_W);
  const put = (x, y, [r, g, b]) => {
    const i = ((y - MAP_FIRST) * MAP_W + x - MAP_FIRST) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  };
  for (let y = MAP_FIRST; y <= MAP_LAST; y++) {
    for (let x = MAP_FIRST; x <= MAP_LAST; x++) {
      const t = tile(state.level, x, y);           // off the map: a wall, hence the border
      if (t[1] >= 33 && t[1] <= 35) put(x, y, door);
      else if (t[2]) put(x, y, wall);
      else put(x, y, [0, 0, 0]);
    }
  }
  for (const m of state.level.monsters) if (m.hp > 0) put(m.x, m.y, mon);
  return img;
}

// --- HUD widgets --------------------------------------------------------

function drawSpellIcon(state) {
  drawSprite(ctx, fgSheetIndex(hudSpellSheetIndex(state)),
             SPELL_ICON_X, SPELL_ICON_Y);
}

function hudSpellSheetIndex(state) {
  switch (state.mode) {
    case 'map':       return C_SPELL_BASE + 3;
    case 'healing':   return C_SPELL_BASE + 4;
    case 'mana':      return C_SPELL_BASE + 5;
    case 'lookAhead': return C_SPELL_BASE + 6;
    default:          return C_SPELL_BASE + state.currentSpell;
  }
}

function drawKeys(state) {
  let x = KEYS_X;
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < state.keys[c]; i++) {
      drawSprite(ctx, fgSheetIndex(30 + c), x, KEYS_Y);
      x += KEY_STEP;
    }
  }
}

function drawBars(state) {
  if (state.pEnergy > 0) {
    ctx.fillStyle = paletteColor(19);
    ctx.fillRect(LIFE_X, LIFE_Y, state.pEnergy, BAR_H);
  }
  if (state.pMana > 0) {
    ctx.fillStyle = paletteColor(38);
    ctx.fillRect(MANA_X, MANA_Y, state.pMana, BAR_H);
  }
}

function drawScore(state) {
  ctx.fillStyle = '#000';
  ctx.fillRect(SCORE_X, SCORE_Y, SCORE_W, SCORE_H);
  drawRight(ctx, String(state.score), SCORE_X + SCORE_W - 2, SCORE_Y, '#fff');
}

function drawTrainingLabel() {
  drawText(ctx, 'TRAINING!', TRAINING_X + 2, TRAINING_Y + 2, '#000');
  drawText(ctx, 'TRAINING!', TRAINING_X, TRAINING_Y, paletteColor(9));
}

function noticeText(state) {
  return state.notice && performance.now() <= state.notice.untilMs ? state.notice.text : '';
}

// Short message beside the maze, e.g. "Game saved".
function drawNotice(state) {
  if (noticeText(state)) drawCentred(ctx, noticeText(state), NOTICE_X, NOTICE_Y, paletteColor(10));
}

// --- title screen + menu ------------------------------------------------

function drawTitleScreen(state) {
  const img = titleImage();
  if (img) ctx.drawImage(img, 0, 0);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 200); }

  drawTitleMenu(state.titleCursor);
}

function drawTitleMenu(cursor) {
  // Pascal boxes include their last pixel, hence the + 1.
  const w = MENU_RX - MENU_LX + 1, h = MENU_BY - MENU_TY + 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(MENU_LX, MENU_TY, w, h);
  ctx.strokeStyle = paletteColor(7);
  ctx.lineWidth = 1;
  ctx.strokeRect(MENU_LX + 0.5, MENU_TY + 0.5, w - 1, h - 1);

  for (let i = 0; i < TITLE_ITEMS.length; i++) {
    drawCentred(ctx, TITLE_ITEMS[i], (MENU_LX + MENU_RX) / 2, MENU_TY + i * 16 + 2, paletteColor(9));
  }

  // Highlight current cursor — accent rectangle.
  ctx.strokeStyle = paletteColor(10);
  ctx.lineWidth = 1;
  ctx.strokeRect(MENU_LX + 2.5, MENU_TY + cursor * 16 + 2.5,
                 MENU_RX - MENU_LX - 4, 15);
}

// --- training selector --------------------------------------------------

function drawTrainingSelect(state) {
  // Title image as backdrop.
  const img = titleImage();
  if (img) ctx.drawImage(img, 0, 0);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 200); }

  // The longest name is 37 letters, 296 pixels, so there is no room for the
  // number beside it. The heading shows the number of the selected level.
  const list = state.levelList || [];
  const { x, y, w, h } = TRAIN_BOX, headH = 20;
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = paletteColor(7);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.beginPath();
  ctx.moveTo(x, y + headH + 0.5); ctx.lineTo(x + w, y + headH + 0.5);
  ctx.stroke();

  drawCentred(ctx, `Train level ${state.trainCursor + 1}`, 160, y + 2, paletteColor(9));
  for (let i = 0; i < list.length; i++) {
    const color = paletteColor(i === state.trainCursor ? 10 : 7);
    drawCentred(ctx, list[i].name, 160, TRAIN_ROW_Y + i * 16, color);
  }
}

// --- level transition ---------------------------------------------------

function drawTransition(state) {
  const t = state.transition;
  if (!t) return;

  switch (t.phase) {
    case 'fadeOut1':
      if (t.fadeFrom === 'title') drawTitleScreen(state);
      else if (t.fadeFrom === 'trainingSelect') drawTrainingSelect(state);
      else drawPlayFrame(state);
      drawFadeOverlay(t.progress);
      break;
    case 'show':
      drawTransitionInfo(t);
      break;
    case 'fadeOut2':
      drawTransitionInfo(t);
      drawFadeOverlay(t.progress);
      break;
    case 'fadeIn':
      drawPlayFrame(state);
      drawFadeOverlay(1 - t.progress);
      break;
  }
}

function drawTransitionInfo(t) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 320, 200);

  const lvlText = `Entering level ${String(t.level.index).padStart(2, '0')}`;
  drawCentred(ctx, lvlText, 160, 80, paletteColor(8));
  drawCentred(ctx, t.level.name, 160, 100, paletteColor(9));
  drawCentred(ctx, anyKey(), 160, 140, paletteColor(7));
}

function drawFadeOverlay(alpha) {
  if (alpha <= 0) return;
  ctx.fillStyle = `rgba(0,0,0,${Math.min(1, alpha)})`;
  ctx.fillRect(-100, -100, 520, 400);      // also covers the wider phone views
}

// --- end sequence -------------------------------------------------------

function drawEndSequence(state) {
  if (!state.endSeq) return;

  if (state.endSeq.phase === 'image') {
    const img = endImage();
    if (img) ctx.drawImage(img, 0, 0);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 200); }
    // Colours 230 and 235 of the end picture's own palette (MMAZE.PAS:961-962).
    // The original cycles these colours; here they stand still.
    drawCentred(ctx, 'Good Bye!', 161, 2, 'rgb(51,0,0)');
    drawCentred(ctx, 'Good Bye!', 160, 1, 'rgb(91,0,0)');
    const elapsed = performance.now() - state.endSeq.phaseStartMs;
    if (elapsed >= 1500) {
      drawCentred(ctx, anyKey(), 160, 184, paletteColor(10));
    }
  } else {
    drawCredits(state);
  }
}

function drawCredits(state) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 320, 200);

  const credits = getCredits();
  const lineH = 16;
  const baseY = 200;     // first line starts off the bottom edge
  const scrollY = state.endSeq.scrollY;

  for (let i = 0; i < credits.length; i++) {
    // Whole pixels only, or the letters get smoothed.
    const y = baseY + i * lineH - Math.round(scrollY);
    if (y < -lineH || y > 200) continue;
    const [colorKey, text] = credits[i];
    if (text === '') continue;
    drawCentred(ctx, text, 160, y, paletteColor(CREDIT_COLORS[colorKey] ?? 7));
  }
}

// --- goodbye ------------------------------------------------------------

function drawGoodbye() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 320, 200);

  getGoodbyeLines().forEach((line, i) => drawCentred(ctx, line, 160, 50 + i * 16, paletteColor(7)));
  drawCentred(ctx, anyKey(), 160, 160, paletteColor(7));
}

// --- modal + help -------------------------------------------------------

function drawConfirm(modal) {
  const x = 16, y = 48, w = 160, h = 96;
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = paletteColor(7);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Positions from SureYN (MMAZE.PAS:343-346).
  const color = paletteColor(8);
  drawText(ctx, 'Do you want to', x + 23, y + 8, color);
  drawCentred(ctx, modal.text, x + 82, y + 28, color);
  drawText(ctx, '???', x + 67, y + 48, color);
  if (!appState.touch) {
    drawText(ctx, '([Y]es or [N]o?)', x + 15, y + 70, color);
    return;
  }
  for (const [box, label] of [[YES_BOX, 'Yes'], [NO_BOX, 'No']]) {
    ctx.fillStyle = paletteColor(4);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = paletteColor(9);
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    drawCentred(ctx, label, box.x + box.w / 2, box.y + 5, paletteColor(10));
  }
}

function drawHelpScreen() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 320, 200);

  const leave = appState.touch ? 'BACK' : 'Esc';
  drawText(ctx, ` Magic Maze HELP! (${leave} returns to game)`, 0, 0, paletteColor(9));
  ctx.strokeStyle = paletteColor(9);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 14.5); ctx.lineTo(319, 14.5);
  ctx.stroke();

  const color = paletteColor(7);
  const lines = appState.touch ? [
    'The arrows move the old dude.',
    'A short tap only turns him.',
    '',
    'FIRE :-  Fire attack spell',
    'Spell :- Choose attack spell',
    'Heal :-  Hold: mana becomes life',
    'Mana :-  Hold: life becomes mana',
    'Map :-   Magic Map',
    'Look :-  Look ahead with the arrows',
    'MENU :-  Save, load, sound, speed...',
  ] : [
    'Arrow keys move the old dude.',
    '',
    'CTRL / Space :- Fire attack spell',
    'ALT :-          Choose attack spell',
    '[F10] / Alt+Q :- Quit playing',
    '[H]: Heal          [M]: Magic Map',
    '[L]: Look ahead    [N]: Summon Mana',
    '[F9]: Restart level',
    '[F4]: Load game    [F5]: Save game',
    '[S]: Sound on/off',
    '[PgUp]/[PgDn]: Tune Volume',
  ];
  for (let i = 0; i < lines.length; i++) {
    drawText(ctx, lines[i], 0, (i + 1) * 14 + 1, color);
  }

  drawText(ctx, 'Speed:', 0, 180, color);
  drawText(ctx, appState.touch ? 'Adjust in MENU' : 'Adjust with +/-', 180, 180, color);

  drawSpeedSlider();
}

function drawSpeedSlider() {
  const range = TICK_MS_MAX - TICK_MS_MIN;
  const x = 60, y = 180, w = 100, h = 19;

  ctx.strokeStyle = paletteColor(49);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);

  const defaultPos = Math.round((TICK_MS_DEFAULT - TICK_MS_MIN) / range * w);
  ctx.fillStyle = paletteColor(49);
  ctx.fillRect(x + defaultPos, y + 5, 1, 10);

  const currentPos = Math.round((tickMsRef.value - TICK_MS_MIN) / range * w);
  ctx.fillStyle = paletteColor(35);
  ctx.fillRect(x + currentPos, y, 1, h);
}

function drawBanner(text, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(20, 74, 152, 44);
  drawCentred(ctx, text, 96, 80, color);
}

function drawGameOverBanner(state) {
  drawBanner('GAME OVER', paletteColor(20));
  if (state.mode === 'gameOverScreen'
      && performance.now() - state.gameOverStartMs >= 1000) {
    drawCentred(ctx, anyKey(), 96, 98, paletteColor(9));
  }
}
