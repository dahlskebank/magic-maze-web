// Checks the phone layout on many screen sizes. Run with:  node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, zoomFor, thumbDirection } from '../js/layout.js';

// CSS width, CSS height, device pixels per CSS pixel. Heights with and without
// the browser's address bar.
const UPRIGHT = [
  [412, 915, 2.625], [412, 785, 2.625], [412, 740, 2.625], [393, 700, 2.75], [430, 850, 3],
  [360, 640, 3], [360, 560, 2], [320, 480, 2], [800, 1200, 2],
];
const SIDE = [
  [915, 412, 2.625], [870, 412, 2.625], [915, 332, 2.625], [932, 430, 3], [780, 360, 3],
  [740, 300, 3], [640, 280, 2], [1280, 752, 2],
];

const inside = (r, w, h) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w + 0.01 && r.y + r.h <= h + 0.01;
const overlap = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01
                       && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

for (const [kind, sizes] of [['upright', UPRIGHT], ['side', SIDE]]) {
  for (const [w, h, dpr] of sizes) {
    test(`${kind} ${w}x${h}: everything fits, nothing overlaps, buttons are big enough`, () => {
      const l = layout(w, h, dpr);
      assert.equal(l.kind, kind);
      const parts = { ...l.buttons, ...(kind === 'upright' ? { maze: l.maze, strip: l.strip } : { screen: l.screen }) };
      const names = Object.keys(parts);
      for (const n of names) assert.ok(inside(parts[n], w, h), `${n} is outside: ${JSON.stringify(parts[n])}`);
      for (const a of names) for (const b of names) {
        if (a < b) assert.ok(!overlap(parts[a], parts[b]), `${a} overlaps ${b}`);
      }
      for (const [n, r] of Object.entries(l.buttons)) {
        assert.ok(r.w >= 44 && r.h >= 40, `${n} is too small: ${r.w}x${r.h}`);
      }
      assert.ok(l.buttons.arrows.w >= 120, `arrows too small: ${l.buttons.arrows.w}`);
      assert.ok(inside(l.screen, w, h), 'the whole screen does not fit');
    });

    test(`${kind} ${w}x${h}: the pictures keep their shape`, () => {
      const l = layout(w, h, dpr);
      assert.ok(Math.abs(l.screen.w / l.screen.h - 320 / 200) < 0.001);
      if (l.maze) {
        assert.equal(l.maze.w, l.maze.h);
        assert.ok(Math.abs(l.strip.w / l.strip.h - 320 / 58) < 0.001);
      }
    });
  }
}

test('upright on a Pixel: the maze fills the width, also with the address bar', () => {
  for (const h of [915, 785, 740]) assert.ok(layout(412, h, 2.625).maze.w >= 412 * 0.97);
});

test('pictures are drawn in whole multiples, never smaller than they are shown', () => {
  // 1060 device pixels wide: 162 -> 6.5 times, 226 -> 4.7 times, 290 -> 3.7 times.
  assert.equal(zoomFor(162, 1060 / 2.625, 2.625), 7);
  assert.equal(zoomFor(226, 1060 / 2.625, 2.625), 5);
  assert.equal(zoomFor(290, 1060 / 2.625, 2.625), 4);
  assert.equal(zoomFor(320, 960 / 2.625, 2.625), 3);     // fits exactly: no smoothing at all
});

test('the arrows keep away from the edge, where a swipe means "back" on Android', () => {
  for (const [w, h, dpr] of UPRIGHT) assert.ok(layout(w, h, dpr).buttons.arrows.x >= 20, `${w}x${h}`);
  for (const [w, h, dpr] of [[915, 412, 2.625], [915, 332, 2.625], [932, 430, 3]]) {
    const { arrows } = layout(w, h, dpr).buttons;
    assert.ok(arrows.x >= 12, `${w}x${h}`);
    assert.ok(arrows.w >= 3 * 44, `${w}x${h}: arrows only ${arrows.w} wide`);
  }
});

test('on a tablet FIRE is level with the arrows', () => {
  const { arrows, fire } = layout(1280, 752, 2).buttons;
  assert.ok(Math.abs((arrows.y + arrows.h / 2) - (fire.y + fire.h / 2)) < 30);
});

test('the thumb gives one direction, the one it is furthest towards', () => {
  assert.equal(thumbDirection(0, -40, 20, null), 'up');
  assert.equal(thumbDirection(40, 10, 20, null), 'right');
  assert.equal(thumbDirection(-10, 40, 20, null), 'down');
  assert.equal(thumbDirection(-40, 39, 20, null), 'left');
});

test('in the middle of the arrows the thumb keeps its direction', () => {
  assert.equal(thumbDirection(5, 5, 20, null), null);
  assert.equal(thumbDirection(5, 5, 20, 'left'), 'left');
});

test('close to the diagonal the direction does not flicker', () => {
  assert.equal(thumbDirection(40, 42, 20, 'right'), 'right');
  assert.equal(thumbDirection(40, 60, 20, 'right'), 'down');
});
