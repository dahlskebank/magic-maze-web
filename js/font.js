// font.js — draws text in the IBM VGA 8x16 font, pixel by pixel.
//
// The original used the font built into the PC's graphics card (SystemFontInit,
// FontWrite), 8 pixels per letter. The letters come from assets/vga8x16.png,
// made by tools/make_font.py: characters 32 to 126 in rows of 16, white.

console.log('[font.js] loaded');

import { fontImage } from './assets.js';

const W = 8, H = 16;
const FIRST = 32, LAST = 126, COLS = 16;

// One copy of the sheet per text colour, made the first time it is needed.
// The game only uses a handful of colours.
const tinted = new Map();

function sheetIn(color) {
  let sheet = tinted.get(color);
  if (!sheet) {
    const img = fontImage();
    sheet = document.createElement('canvas');
    sheet.width = img.width;
    sheet.height = img.height;
    const c = sheet.getContext('2d');
    c.drawImage(img, 0, 0);
    c.globalCompositeOperation = 'source-in';   // recolour only the letters
    c.fillStyle = color;
    c.fillRect(0, 0, sheet.width, sheet.height);
    tinted.set(color, sheet);
  }
  return sheet;
}

// Draws text with its top left corner at (x, y), like Pascal's FontWrite.
export function drawText(ctx, text, x, y, color) {
  const sheet = sheetIn(color);
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code < FIRST || code > LAST) code = 63;   // '?' for a letter we don't have
    const n = code - FIRST;
    ctx.drawImage(sheet, (n % COLS) * W, Math.floor(n / COLS) * H, W, H, x + i * W, y, W, H);
  }
}

// Centred around x: "160-Length(s)*4" in the Pascal source.
export function drawCentred(ctx, text, x, y, color) {
  drawText(ctx, text, x - text.length * W / 2, y, color);
}

// Ending at x.
export function drawRight(ctx, text, x, y, color) {
  drawText(ctx, text, x - text.length * W, y, color);
}
