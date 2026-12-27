# Magic Maze on a phone: design

**Why:** so Kent, who made the original, can play it on his phone. It should feel like his game,
with buttons. The game rules don't change, and neither does the desktop version.

## Approaches considered

| | Trade-off |
|---|---|
| Upright 1: the original 320 x 200 screen on top, buttons below | Nothing moves, but the maze is half the width of the phone |
| **Upright 2: the maze as large as the screen allows, status in a strip below (chosen)** | Twice the maze, but life, mana, score and keys move |
| Swipes instead of buttons | Dropped: Daniel wants buttons |

On its side the original screen stays complete, with buttons on both sides.

## Decisions

- **When:** only if the main pointer is a finger (`pointer: coarse`). `?touch` in the address
  forces it on, for testing on a computer.
- **Sizes:** `layout.js` works out every position from the screen size. Changed after the first
  test on a Pixel: the pictures now fill the width. They are drawn in a whole multiple and shrunk
  a little by the browser, instead of leaving a gap at the sides.
- **View:** upright, MENU switches between 5x5 (the original), 7x7 and 9x9 tiles, and the choice
  is remembered. Daniel's idea; he likes 7x7 best on his phone, but 5x5 stays the default. Seeing further makes the game easier: monsters show up
  earlier and Look is needed less. On its side the original picture only has room for 5x5.
- **Arrows:** one direction at a time; the thumb can slide between them. Two directions at once
  make the wizard spin on the spot, as in the original.
- **Fire, Heal, Mana:** work while held. **Spell** shows the current spell, tap to change.
- **MENU** pauses the game: save, load, restart, sound, volume, speed, view, full screen, help,
  quit.
  In a screen you can leave, the same button says BACK.
- **Menus and dialogs:** press to highlight, slide to correct, lift to choose. The rows are only
  about 18 px high on a phone, so choosing on the first touch would go wrong too often.
- **Back button or swipe of the phone:** opens and closes MENU during play, instead of leaving
  the page and losing the game. On the title screen it leaves as usual. The arrows also keep
  20 px from the edge where there is room, because that swipe starts there.
- **Texts:** "press any key" becomes "tap to continue", and the help screen explains the buttons.
- **Look:** buttons are stone blocks like the maze walls, with the original icons and font. They
  stand on the brick floor of the game, darkened, which covers the whole screen including the
  strips by the camera hole and the system bar. Buttons and pictures stay clear of those.

## Parts

| File | Does |
|---|---|
| `js/layout.js` | Screen size in, positions out. No page access, tested in Node |
| `js/tap.js` | What a tap on the picture means in each screen. Tested in Node |
| `js/touch.js` | Builds the buttons, follows the fingers, shows the right view |
| `js/input.js` | Buttons press the same named actions as the keyboard |

- **Magic map:** opens as in the original, one pixel per tile. A tap (or `+` and `-` on a
  keyboard) shows it 3 times larger around the wizard. Daniel's wish; also on the desktop.

Not included: vibration, a movable layout, offline use. Not tested: iPhone.
