# W5a-FRONT handbook: the play-first front end

The front end is what a player sees first: Title, then the main menu (Play / Make / Maker School / Toy Sets / Settings / Credits).
It lives in `src/front/**` and builds to chunk `front.js` (budget 150 KB; about 65 KB today). This guide covers how it is put together,
the rules it depends on, and how to test it.

## Files
- `src/front/Front.js`: `createFront()` (singleton, `window.__tbFront`), the `Front` class, `SCREENS` (title, menu, make, school, sets,
  credits) and the exports `logoEl`, `backdropLevel`, `schoolInfo`, `hintKey`, `DEFAULT_HINTS`.
- `src/front/games.js`: the Game Select shelf (`games`) and the copy chooser (`copy`: whole game / one world / one level).
- `src/front/settings.js`: the unified Settings screen (`settings`). Its tabs are Controls, Camera, Sound, Display, Game and Data.
- `src/front/firstrun.js`: first run (`firstrun`). Step 1 picks the control scheme and runs a 10 s live key test. Step 2 picks
  learn / play / lesson / editor.
- `src/front/css.js` (`ensureFrontCss`), `dom.js` (`h`, `ic` icon slots, `loadIcons`/`fillIcons`, `plural`, `ago`), `store.js`
  (`toybox.front.v1`, `ls*` helpers that never throw, `schoolProgress`).
- Hooks outside the folder: `src/main.js` (boot), `src/App.js` (front mode, settings store, quality, `editCurrentLevel`),
  `src/editor/TitleScreen.js` (now a shim), `src/ui/PauseOverlay.js` (Settings, Edit level, Helping Hand), `src/ui/library/Library.js`
  ("Built-in" chip), `src/ui/Hud.js` (2 one-line reads of settings data attributes), `src/ui/game/common.js` (CSS restyle only).

## Chunk rule (most important)
`src/front/**` may **statically** import only app-chunk modules: `ui/hud/menunav.js`, `input/*`, `core/constants`, `audio/*`,
`games/index.js`, `game/GameProject.js`, `App.js` exports. Anything from the editor, meadow or play (icons.js, ControlsPanel, Library,
stickers, Palette, boxgen) must come in through dynamic `import()`. If you break this, the title stops painting before the editor
chunk loads. `dev/qa/w3_chunks.mjs --dist <dir>` catches it.

## Boot and skip rules (`src/main.js frontWanted()`)
The title is skipped for `#lvl=` share links, `?notitle`, `toybox.skipTitle='1'`, and headless browsers. `?title` or
`toybox.forceTitle='1'` forces it even under headless. When it is wanted, main.js imports `front/Front.js` first and calls
`show('title',{boot:true})`, which paints over the `#boot` card before `new App` (about 200 ms; recorded in `__toyboxBoot.titleAt`). Once
the App exists it calls `app.attachFront(front)`.

## App integration
- **Naming:** the Front instance is `app.frontEnd`. `app.front` was already taken (it is the game backdrop object that GameRunner and
  tests use). Do not rename either one.
- `app.mode === 'front'` means nothing simulates and the editor does not update. A live backdrop runs as `mode 'play'` with
  `app.front` set. `app.showFront(screen)` tears down play and the editor, then shows the front. `app.hideFront(to='edit')` reverses it.
  `app.frontBackdrop(level)` waits for the play chunk.
- `app.enterPlay(level,{toFront:'games'})` and `app.playGame(game,{toFront})`: quitting goes back to that front screen instead of the
  editor (`app._returnFront`), and the exit label reads "Back to the menu".
- `Front.watch()` hides the front by itself when the editor becomes active, a runner starts, or a world plays without a backdrop.
- `app.editCurrentLevel()` (I11, pause "Edit level"): a built-in game is copied first with
  `makeEditCopy(game,{scope:'level',id})` + `saveGame`, then opened on the Game Board. Never special-case a built-in id.

## Screen protocol
`SCREENS[id](F, params) -> { el, backdrop?, hints?, onFocus?(el), onBack?() -> true to swallow, onTab?(dir), dispose?() }`.
Navigation calls are `F.go/push/replace/back/rerender`. `F.openOverlay('settings',{onClose})` shows a screen above play; this is what
the pause card uses, at z 95 above the pause card at 90. `F.capture = fn(e)` takes raw keys (first-run key test). `F.busy(text, promise)`
and `F.toast(text, kind)` are also available.
Navigation is `domNav(root,{id:'front'})`: geometric focus, MenuNav timing, uiStack modal `'front'`. Tests drive it through
`__tbMenuNav.manual/tick/focus`.

## Settings store
`toybox.settings.v1` (App.js `readSettings`/`writeSettings`/`setSettings`, `DEFAULT_SETTINGS`) holds:
- `display {quality, shadows, scale, hud, reduceMotion}`
- `game {moveTips, speedrun, assist}`

`applySettings` turns them into `<html>` attributes: `data-tb-reduce-motion`, `data-tb-move-tips`, `data-tb-speedrun`,
`data-tb-hud-scale` and `--tb-hud-scale`. Hud reads `dataset.tbSpeedrun` (count-up timer) and `dataset.tbMoveTips`. Some settings are
stored elsewhere:
- Camera options are in `toybox.camera.v1`.
- Controls use `input/Bindings`.
- Sound uses the `audio/core` mixer.
- The per-save Helping Hand is `runner.setAssist`, shown on the pause card only when the game offers `options.assist`.

Front memory is `toybox.front.v1 = {firstRun:{done,scheme,choice,at}, lastGame, lastPlayedAt}`.

## Contracts with other streams
- INFRA: `listBuiltinGames`, `loadBuiltinGame`, `gameProgress`, `isBuiltin`, `makeEditCopy`, `canStore`, `gameBytes`. Built-in games
  are read-only: always copy before `saveGame`.
- SCHOOL: `globalThis.__tbSchool = { open({wing?, track?, lesson?}), progress() -> {done,total} }`. Until it exists, the front reads
  `toybox.school.v1` and uses total 51.
- Game Board: "How it was made" uses `__tbGameBoard.viewGame(game,{readOnly:true,notes:true})` when it exists. Otherwise it falls back
  to the copy chooser.

## Pitfalls
- **Keyups must always reach `nav.onKey(e,false)`,** even while `F.capture` swallows keydowns. Otherwise MenuNav thinks Enter is still
  held and the next press does nothing.
- **Geometric nav is spatial.** Leave a clear vertical gap between groups (the menu footer has `margin-top:36px`). Otherwise Right from
  a tile can jump to a footer link.
- **Esc goes to the top uiStack modal's `back()`.** The front's own key handler only feeds nav when `uiTop().id==='front'`.
- **Refocus after a rerender.** A rerender can disconnect the focused element; `startEl()` handles this, so use `F.rerender()`.
- **`h()` binds with addEventListener.** Pass `onclick` once only.
- **Every localStorage call can throw.** Use `store.js` `lsGet/lsSet`.

## Testing
`node dev/qa/g10_front.browser.mjs [--dist /tmp/w5a_front/dist] [--only boot,first,walk,nav,game,skip,storage,shots] [--build]`.
The groups are:

| Group | What it checks |
| --- | --- |
| `boot` | The title paints before the editor chunk |
| `first` | Every first-run branch |
| `walk` | Every screen, keyboard only, in km, th/arrows and th/ijkl |
| `nav` | menu.nav at 30/60/144 fps |
| `game` | Play, quit, pause Settings / Helping Hand / Edit level copy |
| `skip` | The skip rules |
| `storage` | localStorage that throws |
| `shots` | Every screen at 1280x720 and 1024x640, written to /tmp/w5a_front/shots |

The last full run passed 126/126 checks.

## Not built
Attract mode (P2).
