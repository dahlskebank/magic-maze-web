// layout.js — where everything goes on a phone.
//
// Pure arithmetic: screen size in, positions out, all in CSS pixels. No page
// access, so tests/layout.test.mjs can try many screen sizes.
//
// A phone has more than one device pixel per CSS pixel (dpr, 2.625 on a Pixel).
// The pictures are always scaled in whole DEVICE pixels, or some rows of the
// pixel art would come out thicker than others.
//
//   upright: the maze as large as possible, the status strip below it, then
//            the buttons. Menus and other full screens use `screen` instead.
//   side:    the complete original screen, with buttons on both sides.

export const SCREEN_W = 320, SCREEN_H = 200;
export const MAZE = 162;                      // the maze with its thin frame
export const STRIP_W = 320, STRIP_H = 58;     // life, mana, score, spell, keys

const GAP = 8;
const EDGE = 20;      // Android reads a swipe from the very edge as "back"
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const rect = (x, y, w, h) => ({ x, y, w, h });

export function layout(w, h, dpr) {
  return w > h ? side(w, h, dpr) : upright(w, h, dpr);
}

function upright(w, h, dpr) {
  const MIN_CONTROLS = 48 + GAP + 3 * 44 + GAP;   // a row of buttons + the arrows
  const s = Math.max(1, Math.floor(w * dpr / SCREEN_W));
  const stripW = STRIP_W * s / dpr, stripH = STRIP_H * s / dpr;

  // The largest maze that still leaves room for the buttons.
  let m = Math.max(1, Math.floor(w * dpr / MAZE));
  const below = (n) => h - (GAP + MAZE * n / dpr + GAP + stripH + GAP);
  while (m > 1 && below(m) < MIN_CONTROLS) m--;

  const mazeW = MAZE * m / dpr;
  const maze = rect((w - mazeW) / 2, GAP, mazeW, mazeW);
  const strip = rect((w - stripW) / 2, maze.y + mazeW + GAP, stripW, stripH);
  const top = strip.y + stripH + GAP;
  const free = h - top;

  // Full screens (title, help, …) sit in the middle of the space the maze and
  // the strip use, so the buttons never move.
  const sw = SCREEN_W * s / dpr, sh = SCREEN_H * s / dpr;
  const screen = rect((w - sw) / 2, Math.max(0, (top - sh) / 2), sw, sh);

  // Row of five: Map, Look, Heal, Mana, MENU.
  const rowH = clamp(free * 0.22, 48, 68);
  const rowW = Math.min(w - 2 * GAP, 520), rowX = (w - rowW) / 2;
  const bw = (rowW - 4 * 6) / 5;
  const row = (i) => rect(rowX + i * (bw + 6), top, bw, rowH);

  // Arrows for the left thumb, Spell and FIRE for the right.
  const left = free - rowH;
  const arm = clamp(Math.min((left - 2 * GAP) / 3, w * 0.17), 44, 84);
  const edge = Math.max(EDGE, w * 0.05);
  const y = top + rowH + (left - 3 * arm) / 2;
  const fw = clamp(w - 3 * arm - 2 * edge - 3 * GAP, 80, 150);
  const fx = w - edge - fw;

  return {
    kind: 'upright', dpr, screen, maze, strip,
    buttons: {
      map: row(0), look: row(1), heal: row(2), mana: row(3), menu: row(4),
      arrows: rect(edge, y, 3 * arm, 3 * arm),
      spell: rect(fx, y, fw, arm),
      fire: rect(fx, y + arm + GAP, fw, 2 * arm - GAP),
    },
  };
}

function side(w, h, dpr) {
  const MIN_SIDE = 128;                       // the arrows need 120 of these
  const s = Math.max(1, Math.floor(Math.min((w - 2 * MIN_SIDE) * dpr / SCREEN_W, h * dpr / SCREEN_H)));
  const sw = SCREEN_W * s / dpr, sh = SCREEN_H * s / dpr;
  const screen = rect((w - sw) / 2, (h - sh) / 2, sw, sh);

  // A column on each side, near the outer edge where the thumbs are, but not
  // touching it if there is room.
  const space = (w - sw) / 2;
  const lx = clamp(space - MIN_SIDE, 4, EDGE);
  const cw = Math.min(space - lx - 4, 190), rx = w - lx - cw;
  const half = (cw - GAP) / 2;
  const pairH = clamp(h * 0.19, 48, 74);

  const menuH = clamp(h * 0.12, 40, 52);
  const pairY = GAP + menuH + GAP;
  const freeL = h - (pairY + pairH);
  const arm = clamp(Math.min(cw / 3, (freeL - 2 * GAP) / 3), 40, 84);
  const ay = pairY + pairH + (freeL - 3 * arm) / 2;

  const spellY = GAP + pairH + GAP, spellH = clamp(h * 0.2, 50, 84);
  const fireTop = spellY + spellH + GAP;
  const fireH = Math.min(h - GAP - fireTop, 190);
  // Level with the arrows, so both thumbs rest at the same height.
  const fireY = clamp(ay + 1.5 * arm - fireH / 2, fireTop, h - GAP - fireH);

  return {
    kind: 'side', dpr, screen, maze: null, strip: null,
    buttons: {
      menu: rect(lx, GAP, cw, menuH),
      map: rect(lx, pairY, half, pairH), look: rect(lx + half + GAP, pairY, half, pairH),
      arrows: rect(lx + (cw - 3 * arm) / 2, ay, 3 * arm, 3 * arm),
      heal: rect(rx, GAP, half, pairH), mana: rect(rx + half + GAP, GAP, half, pairH),
      spell: rect(rx, spellY, cw, spellH),
      fire: rect(rx, fireY, cw, fireH),
    },
  };
}

// Which way the thumb points, seen from the middle of the arrows. Always one
// direction: with two at once the wizard only turns and never walks (the same
// in the original). `dead` is the size of the middle, where nothing changes.
export function thumbDirection(dx, dy, dead, current) {
  if (Math.abs(dx) < dead && Math.abs(dy) < dead) return current;
  const sideways = current === 'left' || current === 'right';
  // Near a diagonal, stay on the current axis until the other clearly wins.
  const wx = Math.abs(dx) * (sideways ? 1.25 : 1);
  const wy = Math.abs(dy) * (current && !sideways ? 1.25 : 1);
  if (wx > wy) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
