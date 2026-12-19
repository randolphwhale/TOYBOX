# W5a-SCHOOL handbook: Maker School (how to write a lesson)

Maker School has three wings:
- **A Hero Camp**: the built-in game `tb-school` (`src/games/school/**`). A camp yard hub with a Level Door per lesson, then 11 play lessons
  (A1 to A11). It is plain level JSON from the builder library: parts, rules, signs and mode-kit HUD widgets only.
- **B Maker's Trail**: guided lessons inside the real editor (`src/school/**`, chunk `school.js`). 35 lessons in tracks B1 to B7, plus 6
  tours (B8) of built-in levels.
- **C Always-on help** (`src/school/help.js`): a first-use tip per tool, suggestion chips on first selections, "Start a lesson" on the empty
  level card, and "Teach me" links in the Help sheet.

## Writing a Maker's Trail lesson

A lesson is data in `src/school/lessons/b<N>_*.js` (default export: an array). Add the file to `lessons/index.js` (`LESSONS`, `TRACKS`).

```js
{
  id: 'b2-make-it-move', track: 'B2', title: 'Make It Move', minutes: 3, blurb: 'Paths, loops, ping-pong', keywords: 'motion path move',
  start: () => scratch('Moving Day', [['block', [0, 1, 4]], ['goal_star', [0, 1, 12]]]),   // the scratch level (util.js scratch())
  cleanup: (ed, L) => {},          // optional: undo anything outside the level (a Game Board game, an open dialog)
  finish: { say: 'What the maker just learnt, in one sentence.' },
  steps: [
    { say: 'Select the block and press [M].', sub: 'Optional second line.', target: { part: 'block' },
      enter: (ed, s) => { s.L.before = 1; },          // optional: remember something when the step starts
      done: (ed, s) => !!first(ed, 'block')?.props.$motion,    // READ STATE, never count clicks
      demo: async (ed, s, g) => { ... } },             // do it with the real editor commands
    playStep('Play: ride it to the star.'), backStep(),            // every lesson ends with a play of the maker's own result
  ],
}
```

Rules:
1. **done() reads editor state** (parts, props, ext, tool, open panels, play mode). It is polled every 200 ms and after every editor event,
   and it must be false when the step starts (g9_lessons checks it). State, not events, is what makes a reload resume at the same step.
   When you need "something new happened", record a baseline in `enter(ed, s)` (`s.L` lives for the whole run) or use `s.fresh(pred)`
   (parts added since the step started) and `s.seen(type, pred)` (editor events since the step started: `tool`, `selection`, `play`,
   `edit`, `ui`, `command`, `prop`, `store`, `undo` ...).
2. **demo() drives the real editor**: `ed.addParts`, History commands (`patch`, `setExtKey`, `batch` in util.js), `ed.setTool`,
   `ed.ui.openPanel`, the motion controller, `LIB.rules` (`wire` / `addRule`), `LIB.volume.fenceIn`, the Game Board API. "Show me" runs the
   demo with a ghost cursor, waits, then undoes everything back to the history mark, so it must be undoable. Anything that is not an editor
   history step (Game Board edits, favourites, filters) must set `s.afterShow = () => { ...put it back... }` when `g.show` is true.
   "Do it for me" and "Skip step" run the demo and keep it.
3. **target** draws the pulse ring: `{ tool }`, `{ panel }`, `{ mode }`, `{ cmd }`, `{ palette: typeId }`, `{ prop: key }`, `{ part: type |
   (p) => bool }`, `{ el: cssSelector }`, `{ search: true }`, `{ screen: [x, y, z] }`. Prefer `data-tb` anchors (`tool:<id>`, `panel:<id>`,
   `palette:<type>`, `prop:<key>`, `cmd:play.play`, `mode:<id>`) over CSS classes.
4. **Text**: `[Key]` becomes a key cap, `**bold**`, `*italic*`, and play tokens `{jump}` `{action}` `{attack}` `{crouch}` `{swap}`
   `{pause}` ... go through glyphText (only names from src/input/Bindings.js ACTIONS; an unknown token shows as raw text).
5. **Depth**: a lesson that only says "click here" is a failure. Each lesson ends with the maker playing something they made.
6. **Never touch the maker's level.** The runner parks it (`ed.parkLevel`) and works in a scratch level; `end()` restores it
   (`ed.restoreLevel`). Lessons that make Game Board games must delete them in `cleanup` (see b6_game.js `dropGames`).
7. **Kits**: put `settings.kits: [kit]` and one part of the kit in the scratch level so the kit's parts are loaded before step 1
   (b7_kits.js `kitLevel`); `need(ed, types)` awaits `ed.registry.ensureFor` before placing anything else.
8. **Tours** (B8) set `load(ed)` instead of a fixed level: it loads a built-in game, copies one level into `lesson._level` and builds
   `lesson.steps` from that level's maker notes. `startLesson` awaits it; a game without notes throws a friendly message.

### The school never imports the editor statically
school.js is a child of editor.js in the chunk plan. A static `import` of an editor-only module from `src/school/**` makes that module
"shared by two lazy chunks", moves it into meadow.js and creates an editor <-> meadow cycle. Every editor module is reached through
`src/school/lib.js` (`await loadLib()`, then `LIB.History`, `LIB.rules`, `LIB.board`, `LIB.gameProject` ...). `startLesson`,
`installSchool` and the tests await `loadLib()` first. Importing `src/games/index.js` (app chunk) statically is fine.

### Editor hooks the school uses (S1, additive lines in Editor.js / EditorUI.js / Palette.js / PropsPanel.js)
- `ed.events.on(type, fn)` / `ed.onAction(fn)`: tool, selection, pick, play, edit, leave, undo, redo, preview, hide, ui (panel / mode /
  palette / info), store, command (every registered command's run), prop (PropsPanel commit).
- `ed.parkLevel({ key })`, `ed.loadScratch(level)`, `ed.restoreLevel()`, `ed.parked`: park flushes the autosave, stashes level + undo
  stacks + selection and pauses autosave; restore puts it all back.
- `data-tb` attributes (see rule 3). Retired: the static coach card (`showCoach` now offers the First Level lesson; `showCoachCard` kept).

### Storage
`toybox.school.v1` = `{ v, done: {id: {at, best, runs, hands}}, stickers: {trackId: time}, diploma, current: {id, step, scratch, startedAt, t},
tips, chips, help }`. Every read / write is try / catch with an in-memory fallback (store.js). `current` holds the scratch level after
every step so a reload resumes the lesson exactly where it was.

### Front end entry
`globalThis.__tbSchool` (`open({ wing: 'camp' | 'trail', track, lesson, toFront })`, `progress()`, `startLesson(id)`, `openSchoolBook()`,
`playHeroCamp()`, `LESSONS`, `TRACKS`). It exists once school.js is loaded; `import('../school/index.js')` from the front.

## Writing a Hero Camp level (src/games/school/levels.js)
- One idea per lesson; the finish is earned by doing it: a fence group that a rule vanishes, or hidden steps that a rule makes appear.
- Checklists: one `md_hud_counter` (mode kit) per lesson with a var and a target; rules add to the var (`collectedAny`, `moveUsed`,
  `channelOn`, `defeatedN` + `setVar`). Move names for `moveUsed`: `doubleJump`, `tripleJump`, `longJump`, `backflip`, `sideflip`,
  `spin`, `twirl`, `dive`, `roll`, `groundPound`, `wallKick`, `climb`, `ledgeVault`, `swimDash`.
- Size gaps and walls from the hero's arcs (`derive()` in src/play/player/tuning.js): jump 2.6 m up / 5.6 m far, second hop 3.6 m, triple
  5.0 m / 7.8 m, long jump 10.5 m far, backflip 4.3 m, ledge grab 4.4 m.
- **Pitfall**: `LevelBuilder.block(type, x, z, top, w, d, h)` takes w and d as scale (a block is 2 x 1 x 2 m) and h in metres. levels.js
  wraps it as `blk(L, ...)` with every size in metres.
- `collectedAll` on a group of ONE key did not fire in play; `collectedAny` does. Two signs and the maker notes say how each trick is built.

### Bots (dev/qa/games/tb-school/routes.mjs)
- `longJumpTo(target, { from: 10.5 })`: the default `from` (8.5 m) takes off too late for a 7 m gap that starts 1 m ahead.
- `tripleTo(target, { from: 21 })`: a triple jump covers about 20 m; with a closer target the bot overshoots, turns back and the chain
  breaks after the double jump.
- `swimTo` only rises (jump strokes); put underwater pickups at swim height or the bot circles above them.
- `wallKickTo` did not get a wall slide in a 2.5 m shaft; the shaft prize is a big coin, not a star, so `--full` stays at 100 %.
- `climbTo` and `go` finish only when the hero stands; aim at a point on the deck above a ladder, not at the ladder top.
- Commands: `node dev/qa/g_route.mjs --game tb-school [--record]`, `node dev/qa/g_replay.mjs --game tb-school`,
  `node dev/qa/g_complete.mjs --game tb-school --full`, `node dev/qa/g_authoring.mjs --game tb-school`.

## Tests
- `node dev/qa/g9_lessons.mjs --dist /tmp/w5a_school/dist [--only B3|b3-collect-reveal] [--shots]`: every lesson in the real build: each
  done() false on entry, demo() makes it true in order, the finished level plays, the maker's level and the Library are untouched, plus
  resume after a reload.
- `node dev/qa/g9_lessons.browser.mjs --dist /tmp/w5a_school/dist`: six lessons (B1 to B6) clicked with real pointer events at 1280x720;
  the pulse ring must not be under the dock; screenshots in /tmp/w5a_school/shots.
- The real tree may not build while another stream is mid-change: /tmp/w5a_school/build.sh builds a snapshot (with src/front/Front.js
  stubbed when it is incomplete).
