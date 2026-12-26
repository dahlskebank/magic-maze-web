# Full code review, 2026-12-26

Scope: everything in the repo at commit `0ab0e76`, checked against `reference/MMAZE.PAS`.
The live site serves the same JavaScript, CSS and HTML as this commit.

> **Status:** 1 to 18 and 20 to 22 are fixed on the branch `review-fixes`, with tests for the
> game rules in `tests/`. Number 19 (the text font) is open: it only affects Android, where the
> game can't be played yet, and fixing it changes how all text looks. Decide it together with
> the phone version. The original used the PC's built-in 8x16 VGA font.
> Line numbers below refer to the reviewed commit, not to the fixed code.

**How findings were checked**

- *Simulated*: reproduced by running the real modules in Node with a stubbed browser.
- *Read*: confirmed by reading the code, and the Pascal source where it matters.
- *Not tested*: follows from documented browser behaviour, but not tried in a browser.

**Overall:** the core game is an accurate port. Movement, pickups, spells, monster AI,
regeneration and all tunables match the Pascal source. The bugs are in the parts the
browser version had to add or change: keyboard input, dialogs and level loading.

## Fix first

### 1. The game can lock up when you die (simulated)
`js/engine.js:169-174`. Mode keys (H, N, M, L, F-keys) are handled before the death check.
Die on the same tick as you press one, and the mode is no longer `play`, so the game-over
screen never opens and no key works. Pressing H when nearly dead is exactly when this happens.

**Fix:** put the check where Pascal has it (`MMAZE.PAS:691`): after movement, before casting.
Return straight after setting `gameOver`. Dying must also win over reaching the exit, so check
energy before the `levelExited` return. This brings back an original detail: a heal or potion
at 0 energy can still save you.

### 2. The quit dialog closes itself (simulated)
`js/modes.js:86` and `:174-176`. F10 opens the dialog, but held F10 also means "No", so it
closes on the next tick. Alt+Q flickers open and closed for as long as it is held. Alt+N also
opens it, because N and Q share the action `no`.

**Fix:** accept only N and Esc as No (Pascal `SureYN`, `MMAZE.PAS:337`), and give Q its own action.

### 3. Saving in training overwrites the real save (simulated)
`js/modes.js:79`. F5 on training level 10 replaces a level 4 campaign save with level 10, score 0.
Pascal blocks this with `AND Not(Training)` (`MMAZE.PAS:873`).

**Fix:** ignore F5 while training.

### 4. A lost connection ends the run (read)
`js/main.js:108` and `:149`. If the next level fails to download, you get GAME OVER after
winning a level. More likely on a phone.

**Fix:** load all ten levels at boot. They are 1 to 3 KB each compressed, about 20 KB in
total. This also fixes number 5.

### 5. The old level keeps running while a restart or load downloads (read)
`js/main.js:98`. Monsters keep attacking after F9 + Y until the file arrives.

**Fix:** same as number 4.

## Keyboard

### 6. Space does nothing in the menus (simulated)
`js/input.js:25` and `:72`. The title picture itself says "Space to begin". `lastPress` only
stores a key's first action, and for Space that is the unused `trigger_2nd`.

**Fix:** put `confirm` first.

### 7. Quick taps are lost (simulated)
`js/input.js:75`. The game reads held keys every 100 ms, so a shorter tap can vanish. Worst for
Y and N in dialogs. Pascal loses short movement taps too, but its dialogs do not.

**Fix:** remember presses until the next tick has seen them. Touch buttons need this.

### 8. Norwegian keyboard: speed keys are wrong (read)
`js/input.js:46-47`. The keys are matched by US position. On a Norwegian layout `+` slows the
game down, `-` does nothing and `\` speeds it up. The numpad works.

**Fix:** match `+` and `-` on `event.key`.

### 9. Norwegian keyboard: AltGr fires instead of switching spell (simulated)
`js/input.js:22-23`. Windows sends AltGr as Ctrl plus AltGr. Ctrl is fire, AltGr is unmapped.

**Fix:** map `AltRight` to `cycle_spell` and drop the fake Ctrl press.

### 10. Ctrl + N opens a new browser window mid-fight (not tested)
Fire is Ctrl and Summon Mana is N. Chrome reserves Ctrl+N and Ctrl+PgUp/PgDn, and a page cannot
block them.

**Fix:** keep Ctrl, and add a second fire key. Space is free during play.

## Smaller

| # | Finding | Where | Checked |
|---|---|---|---|
| 11 | Loading a save inside training keeps training mode on, so the next exit returns to the title. Pascal has its own bug here: it reloads the training level with the saved score. Suggest clearing the flag. | `js/main.js:98` | Read |
| 12 | A failed save gives no message, only a missing chime. | `js/modes.js` `saveGame` | Read |
| 13 | No death scream. Pascal plays it (`MMAZE.PAS:897`), so the "Death sound" entry in `IDEAS.md` is wrong and this is a missing port detail. The level-exit sound entry is correct. | `js/engine.js:171` | Read |
| 14 | "Entering level 01" is never shown. Pascal shows number and name on every load, including new game and restart. "Easy, peasy..." is only visible in the training list. | `js/main.js:80` | Read |
| 15 | The "TRAINING!" label on the play screen is missing (`MMAZE.PAS:1044-1049`). | `js/render.js` | Read |
| 16 | "Quit" on the title menu does nothing. | `js/main.js:36` | Read |
| 17 | The server sends no `Cache-Control`. After a deploy, returning visitors can get a mix of old and new modules. Fix before the next release. | server config | Read (live headers) |
| 18 | `tools/extract_assets.py` reads `game/` and writes `web/`. Neither exists, so the README steps fail. | `tools/extract_assets.py:26-28` | Read |
| 19 | Game text uses Lucida Console or Consolas. Android has neither, so text looks different there. Fraktur Modern is declared but never drawn. | `js/render.js`, `style.css` | Read |
| 20 | No favicon, web manifest or Open Graph tags. | `index.html` | Read |
| 21 | Unused code: `mapPixelKind` and the `MAP_*` constants, `isSoundOn`, `setSoundOn`, `getVolume`, `isVictory`, `cycle_2nd`. | `js/` | Read |
| 22 | No tests. The Node simulation used here could become a small `node --test` file without dependencies. | | |
| 23 | Found while testing the fixes, still open: "press any key" under GAME OVER is grey on grey and hard to read on light walls. | `js/render.js` `drawGameOverBanner` | Seen in Chrome |

## What matters for a phone version

- **Nothing responds to touch.** `input.js` only listens to the keyboard, so a phone cannot get
  past the title menu.
- **The picture stays small.** `fitCanvas` (`js/main.js:156`) scales in whole CSS pixels. On a
  412 px wide phone that is 1x: 320 x 200. Scaling in whole *device* pixels gives about 366 px
  wide on the same screen, still pixel-perfect.
- **Two directions at once means standing still (simulated).** Holding up and right makes the
  wizard turn every tick and never move. Pascal does the same. A touch pad must only ever send
  one direction.
- **The first press turns, the second moves.** A short tap must therefore count as "turn", which
  needs number 7.
- **Sound needs a new trigger.** It is unlocked by the first key press. On touch it must be the
  finger *lifting* (`pointerup`), because Chrome does not accept `pointerdown` there.
- **The controls count.** Play uses a direction, fire, switch spell, two hold-buttons (heal and
  mana), map and look-ahead. Restart, save, load, sound, volume, help and quit can go in a menu.
- **Keyboard hints are part of the pictures.** "F1 for help" and "Space to begin" are drawn into
  `back.png` and `title.png`.
- **The engine is ready for it.** All input goes through named actions, so touch can be added in
  `input.js` without changing the game rules.
