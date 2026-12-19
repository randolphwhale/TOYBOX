# V3_WAVE5.md: built-in games, Maker School and the front end (Fable planner, 2026-12-18)

Read first: docs/USER_REQUEST_3.md, docs/PLAN4.md, CONTRACTS3.md (sections 7, 16 to 23), docs/V3_POLISH.md, docs/V3_WAVE4.md (the two user directives on variety).
Status at writing: 16 franchises at parity (6,062 defs: 643 enemies, 237 vehicles, 1,914 land), 10 kits (kart, battle, cards, home, rpg, challenge, quest, view, mode, puzzle), game layer (GameProject / GameRunner / GameSave), Game Board, Library, share codes, 120+ showcases. Not built: any `src/games/**`, the Maker's Trail (editor_ux.md 16; today `showCoach` is a static 4-step card), a play-first front end (the title is `src/editor/TitleScreen.js`, mixed into EditorUI inside the 1.27 MB editor chunk), a bot that can finish a level (dev/qa/replay.mjs records a wandering bot; one golden exists).

Contents: 0 Rules for every Wave 5 stream · 1 Shared infrastructure (W5a-INFRA) · 2 G10 front end · 3 G9 Maker School · 4 G1/G2 flagship · 5 G3 Grand Prix · 6 G4 creature RPG · 7 G5 Metroidvania · 8 G6 challenge pack · 9 G7 cosy village · 10 G8 Arcade Shelf · 11 Streams, order, ownership · 12 Briefs to paste · 13 Wave 5 exit gate · 14 Decisions for the user · 15 Backlog for a successor model

---

## 0. Rules for every Wave 5 stream

1. **A built-in game is data a maker could have made.** A game is a `GameProject` (CONTRACTS3 7) assembled from level JSON. Nothing in `src/games/<id>/**` runs during play: the folder exports builders that return plain level / game JSON, and that JSON must survive `validateGame`, `minifyLevel` / `unminifyLevel`, `exportGameCode` / `importGameCode` and opening on the Game Board. Behaviour comes only from palette parts, `$motion`, `$ai`, rules (`ext.rules`), dialogues, cutscenes, kit `ext` blocks and `game.systems`. If a level needs something the editor cannot produce, that is an engine / editor gap: request it (docs/HOOKS3.md, section "Wave 5 requests") so makers get it too. Never special-case a built-in game id in engine code.
2. **Every level doubles as a lesson.** Each level carries 2 to 5 maker notes (section 1.6) that say how its main trick is built. "Edit a copy" must give the maker a working, readable level: named groups, named rules, named paths, no orphan parts, Level Doctor clean.
3. **Original.** No real IP, names, characters, level recreations or music. Well-known games are a quality bar only. Run `dev/qa/originality.lint.mjs` and `text.lint.mjs` on your game's strings.
4. **Depth over count** (user, twice). Every level has one idea stated in a sentence that no other level in the same game shares. Every enemy placement answers "why this enemy here". Counts in this plan are targets; cut a level before shipping a filler one, and say so in the report.
5. **Both control modes.** Every prompt uses `{action}` tokens (signText / glyphText). Every level must be finishable in Keys + Mouse and in Two Hands; no step may need mouse look.
6. **Bot-completable.** Each level ships a bot route and a golden replay (section 1.5); the game ships a full-run check from new file to credits.
7. **Budgets.** Per level: draws <= 350, tris <= 600k, sim <= 4 ms (perf.budget), parts <= the editor budget meter's green zone. Per chunk: <= 400 KB minified (section 1.2). Determinism: `rand()` / `ctx.time` only.
8. **Ownership.** Touch only the files your brief lists. Shared files (GameProject, GameRunner, App, main, Hud, kits you do not own) change through HOOKS3 requests answered by W5a-INFRA or the kit owner named in section 11.
9. **Machine.** Build only to `/tmp/<stream>/dist`. At most 2 heavy tests at once (`heavySlot()`); shard with `--only`. Look at real-build screenshots at 1280x720 before reporting.
10. **Handbook notes.** Append what you learnt (authoring rules, pitfalls, bot tricks) to `docs/handbook/w5_<stream>.md` (new file each): it feeds docs/HANDBOOK.md in Wave 7 (user request of 2026-12-18).

---

## 1. Shared infrastructure (stream W5a-INFRA; must land its scaffold before any game stream starts)

### 1.1 Built-in game registry
- `src/games/index.js` (app chunk, tiny): `BUILTIN_GAMES = [{ id, title, tagline, genre, kits[], hours, color, color2, glyphs[], chunks[], order, load: () => import('./<id>/index.js') }]`, `listBuiltinGames()`, `loadBuiltinGame(id) -> Promise<GameProject>` (awaits every chunk of the game, calls its `buildGame()`, validates once, caches), `isBuiltin(gameId)`.
- Each `src/games/<id>/index.js` exports `meta` and `buildGame(helpers) -> GameProject` (through `makeGame`). Game ids are fixed strings (`tb-school`, `tb-unboxing`, `tb-grandprix`, `tb-palbound`, `tb-underclock`, `tb-gauntlet`, `tb-buttonwood`, `tb-arcade`) so saves `toybox.save.<gameId>.<slot>` are stable across releases.
- `game.rev` (integer, new optional field): bumped when a release changes a level's `$pid`s; `migrateSave` keeps stars / flags and drops unknown pids. Rule: **`$pid`s are authored names** (`w3-c2-star-b`), never indexes, so edits do not shuffle saves.
- Read-only: a built-in game is never written to `toybox.games.v1`. **Edit a copy** (Game Select, pause menu "Open this level in the editor", Library) makes a maker copy: whole game, one world, or one level (default: the level you are in). The copy gets a fresh id, title "<title> (my copy)", and opens on the Game Board / in the editor.

### 1.2 Chunks (amend CONTRACTS3 20; W5a-INFRA edits vite.config.js, dev/build/kitchunks.mjs, dev/qa/w3_chunks.mjs, bundle.budget.mjs)
| chunk | roots | budget | loaded |
|---|---|---|---|
| `front.js` | `src/front/**` | 150 KB | first thing at boot (section 2) |
| `games.js` | `src/games/_shared/**` (builder library) | 80 KB | with the first game chunk |
| `game-<id>.js` | `src/games/<id>/**` except sub-roots | 400 KB | `loadBuiltinGame(id)` |
| `game-unboxing-w<N>.js` (N = 1..8) | `src/games/unboxing/w<N>/**` | 200 KB each | with `game-unboxing.js` (parallel fetch) |
| `school.js` | `src/school/**` (editor lesson engine + lesson data) | 250 KB | when a lesson opens |
Rules to add to section 20: explicit roots by path as above; a `game-*` chunk may statically import `games.js` and `meadow.js` only; `src/games/**` must not import `src/play/**`, `src/kits/**`, `src/franchises/**`, `src/editor/**` (levels are JSON; `registry.ensureFor(level)` loads what a level names); modules shared by two game chunks go to `games.js`, never to `meadow.js` (meadow is 2.57 MB already); app.js imports no game chunk. `src/games/index.js` stays in app.js and must stay under 6 KB.
Size plan: levels are builder calls, not JSON literals (about 5 to 9 KB minified per 200 to 300 part level). Estimates: school 120 KB, unboxing core 180 KB + 8 x 90 to 150 KB, grandprix 90 KB (tracks reuse showcase builders, see 5), palbound 320 KB, underclock 300 KB, gauntlet 260 KB, buttonwood 200 KB, arcade 280 KB.

### 1.3 Builder library `src/games/_shared/` (W5a-INFRA owns; game streams request additions)
- `build.js`: `LevelBuilder` (lifted from the private class in src/editor/game/templates.js and extended; templates.js then imports it): `add, block, ramp, coinArc, row, ring, grid, path(name, pts, o), motion(part, spec), group(name, parts), rule(when, then, o), zone, cam, sign(text), note(text, at)`, `npc(id, dialogue)`, `door(target, o)`, `entrance(name)`, `star(pid, label)`, `checkpoint`, `level(extra)`. Every helper emits exactly what the matching editor tool writes (same prop names, `$` keys, `ext` layout).
- `kitblocks.js`: thin emitters for kit `ext` blocks and kit parts (kart race settings, battle route, card club, home village, rpg quest, challenge course, quest rooms / gates, view preset, mode card, puzzle room). One function per editor panel, same fields.
- `story.js`: `dialogue(name, script)` (the DialogueEditor script syntax), `cutscene(name, shots)`.
- `cover.js`: generated cover (data URL drawn on a canvas from the game's colours, glyphs and logo style; no bitmaps shipped).
- `check.js` (dev only, not shipped): shared asserts used by 1.5.

### 1.4 Game layer gaps (owner W5a-INFRA unless noted; all are maker features, exposed on the Game Board)
| # | Gap | Change |
|---|---|---|
| I1 | `KITS` in GameProject.js lacks `quest` | add; TitleDesigner KIT_INFO too |
| I2 | All games live in one localStorage key; a 60-level copy can exceed quota | store each game under `toybox.game.<id>` with an index in `toybox.games.v1` (migrate on first read; keep the in-memory fallback and the "newest copy wins" rule from s4_game); Library storage meter warns before a copy that will not fit and offers world / level copies |
| I3 | Typed collectibles: only stars and a single `got` count are tracked | `game.collectibles[{id, label, icon, color, perLevel}]` becomes live: a part with prop `$kind: <collectible id>` (set by a Game Board picker; default by def `collectible`) counts toward that type; `save.gotBy(kind, levelId?)`; unlock need `{have: {kind, n}}`; shown on LevelClear, door card, pause card, file select |
| I4 | Door card cannot say which stars are found | `runner.doorInfo(id).starList = [{pid, label, got}]`; Level Door card and world map list star names (label prop of `bonus_star`), hidden ones as "???" |
| I5 | Level entry has no mission framing | optional `levels[id].blurb` and `levels[id].medals {gold, silver, bronze}` (seconds; challenge kit reads it), shown on the door card and LevelClear |
| I6 | No assist options | `game.options.assist = { extraHearts, slowClock, skipAfter: n }`: after n failures in one level the pause card offers "Helping Hand: skip this level" (marks it cleared without stars). Per save, togglable in Settings. Needed for a flagship anyone can finish |
| I7 | Credits are a plain roll | Credits.js: stats page (play time, stars, collectibles, deaths, favourite move from save.stats), then roll, then "100 %" stamp when complete |
| I8 | Cross-level kit state | kart: cup standings across levels (owner G3, section 5); quest: abilities / map across levels (owner G5, section 7); battle / rpg / cards / home already save in the game save (verify in each stream) |
| I9 | Lazy multi-chunk games | `loadBuiltinGame` awaits all chunks; no per-level laziness in GameRunner (keeps GameProject plain data) |
| I10 | Editor maker notes | `level.ext.editor.notes = [{id, at: [x, y, z], text, title?}]`: yellow pins in the editor (Outliner layer "Notes", hidden in play), add / edit through a Note tool entry in the Select tool's context menu; survives copy / share. Used by rule 2 of section 0 |
| I11 | "Open this level in the editor" from play | pause card button in any game (built-in: makes a level copy first; own game: opens it on the Game Board) |
| I12 | Determinism leftovers | replace wall-clock reads listed in HOOKS3 (rows 99 and 159: mech_util.js:41, _base/logic.js:90, Signals.js:11, `Math.random` in enemy code) with `ctx.time` / `rand()`; add `dev/qa/determinism.lint.mjs` (fails on `Math.random` / `performance.now` / `Date.now` in sim paths, allowlist for UI) |
| I13 | Palette tier locks | see section 14 decision 5; default: clearing a level of a built-in game grants that level's franchise tokens |
| I14 | Game results to the front end | `gameProgress(id)` moved from TitleScreen.js to src/game (pure): completion, stars, playtime, last played, used by Game Select |

### 1.5 Bots and golden replays (W5a-INFRA owns `dev/qa/gamebot/**`, `dev/qa/lib_game.mjs`, `dev/qa/g_*.mjs`)
There is no navigation AI in the engine and none is wanted in the shipped game. A level is proven finishable by an **authored route** executed by a closed-loop bot, then frozen as a golden replay.
- `dev/qa/lib_game.mjs`: headless GameRunner harness (the fake App of v1_game.test.mjs made reusable): `openGame(gameOrId, {slot, save}) -> { runner, world(), step(dt), travel(id), clear() }`.
- Route DSL, one file per game, not shipped: `dev/qa/games/<id>/routes.mjs` exports `{ [levelId]: { save?: fixture, steps: [...], expect: { cleared: true, stars: [pids], kinds?: {...} } } }`.
  Verbs: `go(x, y, z, {tol, run})`, `jumpTo`, `longJumpTo`, `tripleTo`, `wallKickTo`, `climbTo`, `swimTo`, `poundAt`, `spin`, `wait(s | () => cond)`, `press(action)`, `interact(partId)`, `talk([choices])`, `defeat(partId | group)`, `carry(partId, to)`, `ride(partId)`, `drive(pathName | points)`, `race()` (steers along the race path at a target pace), `battle(policy)`, `duel(policy)`, `solve()` (puzzle kit solver.js), `home(script)`, `until(flag | var)`, `checkpoint()`. Movement verbs are closed loop on the hero position (steer, jump when the next waypoint is above / across a gap, retry from the last checkpoint up to 3 times), so small tuning changes do not break routes.
  Menu-driven kits (battle, cards, decorate, shops) are driven through the kit's public API with a logged decision list, because the headless harness has no DOM.
- `node dev/qa/g_route.mjs --game <id> [--only <levelId,...>] [--record]`: runs routes; `--record` writes goldens `dev/qa/replays/games/<id>/<levelId>.json` (replay format v2: `{v: 2, key, dt, seed, save, segments: [{kind: 'frames', frames, trace} | {kind: 'api', calls}], expect}`).
- `node dev/qa/g_replay.mjs [--game <id>]`: replays every golden in a fresh World; fails on divergence > 0.25 m, on a throw, or when `expect` is not met. Joins run-all.
- `node dev/qa/g_complete.mjs --game <id> [--full]`: one save, new file to credits through GameRunner using the routes in progression order (proves unlock rules can be satisfied); `--full` also takes every star route and asserts 100 %.
- `node dev/qa/g_authoring.mjs [--game <id>]` (rule 1 of section 0): every part type exists and is palette-visible (not `hidden`); props inside their schema's hard range; scale inside `scaleLimitsOf`; rules pass the vocab validator; `gameDoctor` and the Level Doctor report no error; minify / share-code round trip is identical; every `$pid` is unique per level and named; every level has >= 2 notes; no file under `src/games/<id>` imports engine code; chunk sizes within 1.2.
- `node dev/qa/g_perf.mjs --game <id>`: perf.budget over every level of a game.
- `dev/qa/g_shots.browser.mjs --game <id>`: real build, each level's start, midpoint and goal at 1280x720 into `/tmp/<stream>/shots` for the stream to look at.
- Two-control-mode proof: goldens are input-family neutral (the stub Input carries no mouse look unless a route sets `look`); `g_route` fails a route that used `look` to pass.

### 1.6 Acceptance for W5a-INFRA
`g_authoring`, `g_route`, `g_replay`, `g_complete` pass on a 3-level fixture game in `src/games/_fixture` (dev only, excluded from the build); w3_chunks + bundle.budget know the new chunks; v1_game / v2_game / s4_game / fx_share / format / level.compat stay green; a save made before I2 loads after it; storage-throwing run (s4_game modes `full` and `deny`) still passes with built-in games.

---

## 2. G10: front end (stream W5a-FRONT)

### 2.1 Player-facing design
Boot paints a real title in under 2.5 s (the editor loads behind it). One visual language: the existing white rounded cards, chunky TOYBOX logo, franchise colour chips, `.tb-act` buttons, `MenuNav` keys; nothing new invented.

| Screen | Content |
|---|---|
| **Title** | Logo over a live diorama (`App.showBackdrop` of a rotating built-in level: the last game played, else the flagship hub). "Press Enter". After 45 s idle: attract mode (P2: plays up to 3 shipped demo replays, any key returns) |
| **Main menu** | **Play** (Game Select) · **Make** (Continue "<level>" / New level / New game / My Library) · **Maker School** (progress ring) · **Toy Sets & Showcases** · **Settings** · **Credits**. Footer: Field Guide n/total, Sticker Book, Daily Box. Left / right and up / down spatial focus, Enter, Esc back; hint strip uses glyph tokens |
| **Game Select** | A shelf of toy boxes, one per built-in game (8) in `order`, then "My Games" (the maker's own, from the Library store) and "Showcases". Each box: generated cover, title, tagline, genre chips, kits used, length, best save's completion bar and stars, buttons **Play / Continue**, **Edit a copy**, **How it was made** (opens the game on the Game Board read-only with notes). Selecting a box swaps the backdrop to that game's title level |
| **Library** | The existing `src/ui/library` (levels and games tabs), opened as a main-menu screen; gains a "Built-in" filter chip that lists copies made from built-in games |
| **Settings** | One screen, tabs: Controls (the existing ControlsPanel: mode, rebinding, sensitivities), Camera (existing camera prefs), Sound (mixerControls), Display (quality preset, shadow quality, render scale, FOV, HUD scale, reduce motion, screen shake), Game (move tips on / first time / off, assist options of I6, speedrun timer), Data (storage meter, export everything to a file, import, erase saves per game, reset tutorials). Reachable from the pause card too (same component) |
| **Credits** | Toybox credits roll (roles, tools, "made with the same editor you have"), then per-game credits links |
| **First run** | 1 "How do you want to play?" two big cards, Keys + Mouse / Two Hands, each with a 10 s live test (move, jump, look) on the backdrop hero; 2 "What first?": Learn to play (Maker School: Hero Camp, 3 min) · Play (flagship) · Build (Maker School: First Level, or straight to the editor). Every step has Skip; the choice is remembered (`toybox.front.v1`); Settings > Data can replay it |
| In a game | The game's own TitleScreen / FileSelect / WorldMap / LevelClear / Credits (src/ui/game) are unchanged in structure; restyle pass so they match the front end (same card, same focus ring, same back key) |

### 2.2 Gaps and owners
| Gap | Owner |
|---|---|
| New `src/front/**` (Front.js, screens/, front.css) in `front.js`; `src/main.js` boots it before the editor; `App` gets `app.front` and `showFront()` / `hideFront()` | FRONT (main.js and App.js edits are FRONT's, coordinated with INFRA) |
| `src/editor/TitleScreen.js` retired to a shim: `showTitle()` calls `app.showFront()`; `titleWillShow()` rules (share link, `?notitle`, headless) move to the front | FRONT |
| Settings: Display tab needs renderer hooks (`app.setQuality({shadows, scale, fov})`), HUD scale CSS var, reduce-motion flag read by camera shake and UI transitions | FRONT (App / Hud one-line hooks), camera owner for shake |
| Unified prefs `toybox.settings.v1` (in try / catch, memory fallback) with the existing keys left in place | FRONT |
| Backdrop without the play chunk: title must not wait for play.js; show a CSS diorama first, swap to the live backdrop when play.js and the level's chunks land | FRONT |
| Attract mode demo player (reads replay v2 `frames` segments in the browser) | FRONT, P2 |
| Game Select data (`listBuiltinGames`, `gameProgress`, Edit a copy) | INFRA (1.1, I14) |
| src/ui/game restyle | FRONT (owns src/ui/game/*.js CSS only; logic changes to INFRA) |

### 2.3 Acceptance
- `dev/qa/g10_front.browser.mjs`: fresh profile -> first run -> each branch lands where it says; second boot goes straight to the title; every screen walked with the keyboard only in both control modes; `menu.nav` passes on every front screen at 30 / 60 / 144 fps (tap = one move); Esc always goes back one level; no screen traps focus; share link and `?notitle` still skip the title.
- Boot: title painted <= 2.5 s, initial JS (app + front + three) <= 1.8 MB (bundle.budget), editor not required for Play.
- Storage: with `localStorage` throwing on every call the whole front end works (in-memory prefs).
- Screenshots of every screen at 1280x720 and 1024x640 looked at; text.lint clean.
- Risks: the title currently lives in EditorUI and many harnesses rely on "headless skips the title": keep that rule and `toybox.forceTitle`; pointer-lock and modal stack interplay (`uiStack`) when leaving a game to the front.
- Size: `front.js` <= 150 KB.

---

## 3. G9: Maker School (stream W5a-SCHOOL)

Goal: a person who has never seen Toybox can play in either control mode, use every editor tool, make a game, and use every kit, having done each thing with their own hands. Never a wall of text, never a video, never a lesson that only says "click Next".

### 3.1 Structure
Maker School is one place (main menu, Help, command palette) with three wings and a progress book (`toybox.school.v1`: per lesson done / best time; mirrored into the Sticker Book as a "School" page).

**Wing A: Hero Camp** (play lessons; the built-in game `tb-school`, chunk `game-school.js`; a hub yard with a door per lesson; made only with parts, rules, signs and mode-kit HUD widgets, so it is also the example of "how to build a tutorial")
| # | Lesson (2 to 4 min each) | Teaches | Completion rule |
|---|---|---|---|
| A1 | Two Ways to Play | pick Keys + Mouse or Two Hands at a signpost booth; move, camera (mouse / keys / auto), recenter | walk a figure of eight, look at 3 targets |
| A2 | Hop, Skip, Triple | jump, hold height, double / triple timing | `moveUsed tripleJump` x2, reach flag |
| A3 | Long and High | long jump, backflip, side flip | clear a 7 m gap, a 4 m wall |
| A4 | Spin and Twirl | spin attack, twirl float, spin limit rule | 3 crates, 1 float gap |
| A5 | Dive, Roll, Pound | dive, roll, ground pound, pound switches | 3 pound posts, a roll tunnel |
| A6 | Walls and Ledges | wall kick, ledge grab, ladders, poles, nets | climb the practice tower |
| A7 | In the Water | swim, dive, air ring, swim dash, currents | fetch 3 shells |
| A8 | Carry and Throw | pick up, throw, keys, crates, switches | deliver 2 keys |
| A9 | Tools of the Trade | weapon, aim, spell cast, swap, suits | target range, one suit gate |
| A10 | Wheels and Wings | get on / off, a ground car, a boat, a glider, a mount | 3 short rides |
| A11 | Graduation Run | everything, one course, no prompts unless you stall | bronze / silver / gold time |
Each lesson shows a 3 to 5 item checklist (mode-kit HUD list bound to rule vars), prompts in glyph tokens that follow the active control mode, a ghost hero demo on request ("Show me": a recorded replay of the route plays as a see-through hero; engine gap S3), and an "Other hands" bonus stamp for repeating it in the other control mode. Fail states never punish: instant retry at the step.

**Wing B: Maker's Trail** (in the real editor, on a scratch level; the maker's autosave is parked and restored)
| Track | Lessons (each 2 to 4 min, 4 to 7 steps, every step done by the maker) |
|---|---|
| B1 Basics | First Level (ground, Start, Goal, Play, Tab back) · Move, Turn, Size (gizmo, snap, height, duplicate, undo) · Find Anything (palette search, Toy Sets, favourites, "What is this?") · Select Like a Pro (box select, groups, layers, lock, hide, outliner) · Test Fast (Play from here, Preview clock, Level Doctor) |
| B2 Motion | Make It Move (M, drag a path, loop / ping-pong) · Coins That Dance (bob, orbit, stagger, shared track) · Rides (carry the hero, timing with the Preview clock) |
| B3 Rules | Collect to Reveal (6 coins -> a platform appears) · Switches and Doors (signals, wire tool) · Counters and Timers (HUD counter, timed challenge) · Tell a Story Beat (trigger zone -> say -> camera shot) |
| B4 Land and Water | Shapes and Styles · Draw and Pull Land · Sculpt a Hill, Lay a Ribbon · Water Anywhere (pool, floating blob, tube, current, tide) |
| B5 Enemies and Camera | Patterns (pace, parade, clockwork on the beat) · Fences and Camps (territory) · Camera Rooms (volume, fixed shot, rail) |
| B6 Make a Game | Level to Game (Game Board, add levels) · Hubs and Doors (progress door, entrances, star gate) · Unlocks and Collectibles · Title, Saves, Credits · Talk and Cutscenes (dialogue script, record a shot) · Share It (export code / file, import) |
| B7 Kits (one lesson per kit, each ends with a playable mini result) | Kart: a 3-piece loop, item box, 2 rivals · Battle: tall grass, a rival trainer · Cards: a duel table and a pack shop · Home: a plot, a villager, a fishing spot · RPG: a quest giver and a chest · Challenge: a timed course with medals · Quest: an ability, a gate, a save room · View: a side-scroller strip and a top-down room · Mode: a score target and a spawner · Puzzle: a 3-block push room with undo |
| B8 Take It Apart | guided tours of 6 built-in levels (one per genre): jumps between that level's maker notes and asks the maker to change one thing and play |
Total: 34 guided lessons + 6 tours. Finishing a track awards a sticker; all tracks award the Maker Diploma (title screen badge, credits line). Nothing in the editor is locked behind lessons.

**Wing C: Always-on help** (editor_ux 16.2, finish it): first-use one-line tip per tool with an animated gesture glyph; suggestion chips on first selections (coin -> "Make it bob", enemy -> "Fence it in", platform -> "Make it move"), fade after two uses; empty level offers Starters and "Start a lesson"; Help sheet generated from the tool / command registries with a "Teach me" link per row that opens the matching lesson.

### 3.2 Lesson engine (new, `src/school/**`, chunk `school.js`)
- Lesson = data: `{ id, track, title, minutes, start: levelJSON | () => level, steps: [{ say, sub?, target?: {tool | panel | cmd | palette: typeId | part: query | prop: key | screen: [x, y, z]}, done(ed, ev) -> bool, demo(ed) -> Promise, undoOnSkip? }], reward }`.
- Steps complete by **watching editor state** (store events `added / changed / removed / settings / ext`, selection, tool, panel, command runs, play enter / exit), never by a Next button. `target` draws a pulse ring / arrow on the real control or the 3D spot. A step stalled for 20 s offers "Show me": `demo()` performs it through the same editor commands with a visible ghost cursor, then undoes it so the maker does it themselves (or "Do it for me" to move on).
- Panel: small dock, bottom-left, never modal, drag to move, Esc hides (lesson pauses), Skip step / Skip lesson / Restart always visible. Progress saved after every step; resuming restores the scratch level.
- Needs (editor owner hooks, requested in HOOKS3): an editor event bus for tool / panel / command / selection changes (`ed.events` or `ed.onAction(fn)`; today only the store emits), `ed.parkLevel()` / `ed.restoreLevel()` for the scratch level, stable `data-tb` attributes on rail buttons, palette tiles, panel fields and the Game Board controls so targets survive restyling.

### 3.3 Gaps and owners
| # | Gap | Owner |
|---|---|---|
| S1 | Editor event bus + park / restore + `data-tb` anchors (Editor.js, EditorUI.js, Palette.js, PropsPanel.js, GameBoard.js: a few lines each) | SCHOOL edits, reviewed by INT (these files have no other Wave 5 writer) |
| S2 | Retire `showCoach` (static card) and `toybox.coach.v1`; first editor visit offers "First Level" lesson | SCHOOL |
| S3 | Ghost demo in play: a see-through hero that replays a `frames` segment (reuses the persistent-ghost material); part `ghost_guide` so makers can record their own demo runs (records in the editor's Play, stores in `level.ext.ghosts`) | SCHOOL (new part file `src/parts/school_parts.js`, registered through meadow index by INFRA) |
| S4 | Checklist HUD widget bound to rule vars with tick marks (`md_hud_checklist` if the mode kit lacks one) | SCHOOL requests, mode kit owner = G8 stream later; until then SCHOOL adds it in kit_mode files with INT approval |
| S5 | Rule trigger for "control mode is X" and action "ask to switch control mode" (for A1 and the Other-hands stamp) | SCHOOL (pack head or vocab one-liners via INFRA) |
| S6 | Help sheet "Teach me" links, suggestion chips, first-use tips | SCHOOL |

### 3.4 Acceptance
- `dev/qa/g9_lessons.mjs` (headless editor): for **every** lesson, run each step's `demo()` and assert `done()` flips from false to true, in order, on a fresh scratch level; then assert the scratch level plays (B7 lessons: the mini result is finishable by a route). A lesson whose editor flow changed fails here, so lessons cannot rot.
- `dev/qa/g9_lessons.browser.mjs`: 6 lessons clicked through with real pointer events at 1280x720 (one per track), screenshots of every step looked at; targets visible and not covered by the lesson dock.
- Hero Camp: `g_route` + `g_replay` + `g_complete` for `tb-school`, run once per control mode; every prompt string passes text.lint with tokens only.
- Skip / resume: kill and reload mid-lesson resumes at the same step; the maker's own level is intact after a lesson (hash compare).
- Human-style checklist `docs/qa/first_10_minutes.md` scored >= 17 / 20 by a fresh agent in each control mode.
- Risks: lessons depend on DOM anchors (mitigated by `data-tb` + g9_lessons); demo() driving the editor must be undo-safe; Hero Camp must not overteach (cap 4 min per lesson, measure with the bot time x 2).
- Size: `school.js` <= 250 KB, `game-school.js` <= 120 KB.

---

## 4. G1 / G2: the flagship hub platformer (streams W5b-1 .. W5b-5)

### 4.1 Pitch
**Pip and the Great Unboxing** (`tb-unboxing`). The Grand Sorter, a clockwork label machine, has decided toys must never mix: it has shut every Toy Set in its own box, stamped it CLOSED and carried the lids up to the rafters. Pip (the hero) wakes on the Attic Landing with Dot, a runaway label who talks, and sets out to pry the boxes open again, two sets at a time, because the fun was always in the mixing. Tone: warm, funny, never mean; the Sorter is fussy, not evil, and ends up running the Landing's lost-and-found.

### 4.2 Structure and counts
| Thing | Count | Notes |
|---|---|---|
| Worlds | 8 (each mixes 2 franchises) + Prologue + Finale | 16 franchises all used; the mix is the point |
| Levels | 8 x (1 world hub + 5 courses + 1 boss + 1 secret) + Attic Landing + prologue + 3 finale = **69** | each course 6 to 12 min first time |
| Stars | per course 3 (goal, plus 2 named bonus stars with their own idea), boss 1, secret 2, world hub 2: 20 per world; Landing 6; finale 4: **170** | credits need 80; world doors need 0 / 8 / 18 / 30 / 44 / 58 / 72 / 88 ; finale needs 8 Lid Keys |
| Lid Keys | 8 | one per world boss; opens the rafters |
| Buttons | 3 per course, hidden (typed collectible, I3): **120** | 15 per world opens that world's secret level |
| Toy Cards | 1 pack per course first clear (cards kit already does this) + 16 legend cards in secrets | optional layer; binder from the pause card |
| Bosses | 8 world bosses + 8 mini-bosses inside courses + final boss (3 phases) | built with the Boss Builder or the franchises' own boss parts |
| Abilities kept | 4 suits found in worlds 2, 4, 6, 7 open optional star routes in earlier worlds (light backtracking, never required for credits) | suits API |
| Townsfolk | 6 to 10 per world hub, 12 on the Landing; one quest chain per world (rpg kit off; plain dialogue + flags) | reuse franchise townsfolk parts |
Level types inside every world (so the flagship is also the tour of the maker's range): C1 open "garden" course (explore, 3 routes), C2 tight obstacle course (clockwork enemies on the beat), C3 the mixed-franchise mechanic course, C4 a kit-genre course (see table), C5 the vertical or vehicle set piece with a mini-boss; B boss; S secret (hard, short, one idea pushed far).

### 4.3 Worlds, level by level
Names are working titles; streams may rename but must keep the idea column. "Kit" = the genre kit the C4 level shows off.

**Prologue: The Shut Box** (meadow only; 4 min). Wake in a closed box, learn nothing by text (Hero Camp is optional): one jump, one coin arc, one Labeling to bop, push the lid. Dot joins. Cutscene: the Sorter carries off the lids.
**Attic Landing** (main hub; all 16 styles as trim only). A floorboard plaza under the rafters: 8 toy boxes around a rug, each a world door with a star need; the Lost-and-Found counter (buttons / cards totals); the Workbench (a sign that says "everything here was built in Make" + door to Maker School); a model railway that fills in with each Lid Key; 6 Landing stars (rafters climb, rug race, dust-bunny round-up, toy train ride, shadow puzzle, 100-coin loop).

**W1 Sunny Side Up** (meadow + champ; needs 0 stars; easy)
| Level | Idea | Mix / mechanics | Notes |
|---|---|---|---|
| Hub: Clover Common | village green with a running track round it | meadow townsfolk, champ podium | 2 stars: lap the track under par; whack-a-mole stall |
| C1 Wobble Hill | first open hill; three ways up | springs, beanstalks, burrows | bonus: 8 red seeds; top of the windmill |
| C2 Hurdle Hedge Dash | first clockwork course on the beat | champ hurdles, meadow pacers | bonus: no-hit run gate; hidden half-pipe |
| C3 Kickabout Canal | carry / kick a ball through a course to its goal | champ ball physics + meadow lily pads | bonus: second ball; under-bridge route |
| C4 Sunny Side Sprint (kit: challenge) | timed medals course | challenge kit clock, retry ring | gold time star |
| C5 Beanstalk Stadium | vertical climb up a beanstalk through floating pitches; mini-boss Queen Bumblemum | climbing, trampolines | bonus: summit dive |
| Boss: The Unbeaten Mascot | a sports mascot who only loses to its own equipment | champ boss | Lid Key 1 |
| Secret: Wobble Marathon | one long no-checkpoint run | everything in W1 | 2 stars |

**W2 Salt and Brass** (tide + gulch; needs 8; easy to medium; suit found: a diving suit)
| Hub: Brasswater Quay | harbour where a rail spur meets a dock | trains + boats | stars: handcar time trial; pearl dive |
| C1 Low Tide Flats | tide goes out and in on a rule clock, reshaping the route | tide level marks, crabs | bonus: wreck at lowest tide |
| C2 The 4:15 Local | course on top of a moving train | gulch rail + clockwork outlaws | bonus: caboose star; engine cab |
| C3 Boiler Bay | steam valves lift water; water lifts boats; boats carry you | steam network + buoyancy | bonus: drain the dry dock |
| C4 Lagoon Lanes (kit: kart, water surface) | 3-lap boat race against 5 rivals | kart kit with `surface: 'water'` | bonus: win; ring line |
| C5 Kraken's Reach | swim-through underwater level, air pockets, floating water blobs above the surface; mini-boss Brine Bess | full water level | bonus: no-air-refill route |
| Boss: Iron Baron and the Loco-Fort | chase a fort on rails, board it at stations | gulch boss | Lid Key 2 |
| Secret: Mine Cart Fugue | cart track with switch points on the beat | rails | 2 stars |

**W3 Pantry Peaks** (crumb + frost; needs 18; medium)
| Hub: Cocoa Lodge | a kitchen counter that becomes a ski lodge | heat and chill | stars: sled jump; pancake stack |
| C1 Counter Country | giant kitchen, open | jelly, whisks, hobs | bonus: fridge top; sink dive |
| C2 Icicle Organ | crushers and icicles fall in musical order | frost clockwork on the beat | bonus: play the tune switch order |
| C3 Melt and Set | hobs melt ice into water, freezers set it into platforms | heat / chill rules both ways | bonus: frozen waterfall climb |
| C4 Soup Stock Slide (kit: view side-scroller) | 2D side-scrolling ice slide through a soup lake | view kit side-on | bonus: 5 croutons |
| C5 Avalanche Kitchen | outrun a growing snowball down a table mountain; mini-boss Fridge Yeti | chase set piece, sled ride | bonus: ride the snowball |
| Boss: The Head Chef's Gloves | two giant oven gloves; bait them onto hot hobs | crumb boss | Lid Key 3 |
| Secret: Brittle Bridge | everything is thin ice that breaks once | crumble | 2 stars |

**W4 Paper Sands** (fold + dune; needs 30; medium; suit found: a paper glider suit)
| Hub: Scriptorium Oasis | a pop-up book town in the desert | fold bridges, sand flows | stars: fold the town map; sundial puzzle |
| C1 Pop-Up Dunes | landscape folds between two shapes on switches | fold / unfold terrain | bonus: both-states star |
| C2 Nine Slab Walk | crusher slabs and paper samurai in strict patterns | dune + fold clockwork | bonus: no-stop run |
| C3 Light Reading | route sunbeams with mirrors to unfold paper bridges | beams + fold receivers | bonus: 3-mirror secret |
| C4 Tomb of Turns (kit: puzzle) | 8 push-block rooms with undo, each adds one rule | puzzle kit rooms | bonus: par moves |
| C5 Sandfall Spire | climb inside a tower while sand rises; mini-boss Shredder Shogun | rising-tide sand | bonus: speed star |
| Boss: Pharaoh Solstice | fight moves with the sun dial; shade is safe | dune boss | Lid Key 4 |
| Secret: Origami Gauntlet | platforms exist only while folding | timing | 2 stars |

**W5 Midnight Fair** (gloom + carni; needs 44; medium to hard)
| Hub: The Midway at Dusk | fairground beside a crooked manor | rides on paths | stars: carousel ring grab; ghost photo round |
| C1 Lantern Lanes | light and dark rules: paths exist only in lantern light | carried lanterns, veil | bonus: dark route |
| C2 Three-Ring Rhythm | whole course moves on the beat; music is the timer | carni rhythm course | bonus: perfect-beat gate |
| C3 Haunted Coaster | ride a coaster through the manor, hop cars, duck beams | rides on paths + ghosts | bonus: hidden car |
| C4 Portrait Gallery (kit: view fixed rooms + stealth) | fixed-camera rooms, vision cones, moonbeam mirrors | stealth + view kit rooms | bonus: never seen |
| C5 Clocktower Big Top | climb a clock tower whose hands are platforms; mini-boss Headless Coachman | vertical clockwork | bonus: strike-twelve star |
| Boss: Ringmaster Overwind | three-ring arena, wind him down by breaking his keys | carni boss | Lid Key 5 |
| Secret: Mirror Maze Matinee | mirrored controls sections, readable and fair | mutator zones | 2 stars |

**W6 Wild Keep** (fern + realm; needs 58; hard; suit found: a climbing vine suit)
| Hub: Emberfern Camp | a castle swallowed by jungle | vines, drawbridges | stars: raptor race; archery range |
| C1 Thunderfern Basin | biggest open level: herds, temple, river | mounts, stampede | bonus: 5 idols; mount jump |
| C2 Rampart Run | wall-top course under siege fire | realm clockwork, catapults | bonus: flag steal |
| C3 Vine and Portcullis | keys, doors and vines: a compact dungeon outdoors | keys / doors + climbing | bonus: back-door route |
| C4 The Sunken Keep (kit: view top-down + quest) | top-down dungeon with ability gates and a map | view top-down + quest kit | bonus: all shards |
| C5 Stampede Causeway | ride with a stampede across a collapsing bridge; mini-boss Ser Cinder | mount set piece | bonus: no-dismount |
| Boss: Grumblejaw | the Thunder Monarch; fought across three ledges with ballistae | fern boss + realm siege gear | Lid Key 6 |
| Secret: Lava Larder | rising lava, wall kicks only | vertical | 2 stars |

**W7 Wind and Wire** (cloud + volt; needs 72; hard; suit found: a spark dash suit)
| Hub: Cadet Rooftops | sky academy moored to neon towers | wind lanes, grind cables | stars: glider rings; cable circuit |
| C1 Archipelago Above | islands joined by wind lanes; open | gliders, rigging | bonus: highest isle |
| C2 Line of the Night | grind-rail course, switch rails on the beat | volt rails + drones | bonus: no-touch-ground |
| C3 Jetstream Junction | fans powered by the city grid: route power to make wind | power network + wind | bonus: blackout route |
| C4 Rooftop Rhythm (kit: mode score attack) | flow-meter score run with a rival score | mode kit score target | bonus: S rank |
| C5 Galleon in the Wires | board and climb an airship tangled in a tower; mini-boss Quartermaster Squall | vehicle + vertical | bonus: crow's nest |
| Boss: Overlord MAINFRAME | arena rewires itself; ride wind to its nodes | volt boss | Lid Key 7 |
| Secret: Zero Margin | wall-run tower in a storm | hardest movement test | 2 stars |

**W8 Big and Far** (stomp + star; needs 88; hardest)
| Hub: Launch Boulevard | toy city with a rocket on main street | scale shift, low gravity | stars: giant hopscotch; shuttle docking |
| C1 Downtown, Tiny | you are tiny; the city is a jungle gym | scale play small | bonus: gutter run |
| C2 Hull Breach Dash | airlocks open and shut in sequence, low gravity | star clockwork | bonus: outside-the-hull star |
| C3 Grow Up, Blast Off | grow giant to move buildings, shrink to enter the rocket | scale + star lifts | bonus: both sizes star |
| C4 Pebble Belt Patrol (kit: mode arena + vehicle) | fly a small ship: wave defence around a station | dogfight / spawners / mode card | bonus: no station damage |
| C5 The Hollow Moon | planetoids and floating water blobs; mini-boss Vanguard Walker | gravity toys (see gap F3) | bonus: far-side star |
| Boss: Mega Mungo vs Titan-Bot Five | pilot the combining robot against the giant monster | stomp bosses | Lid Key 8 |
| Secret: Small Step | one-jump-wide planetoid chain | precision | 2 stars |

**Finale: The Rafters** (all 16; needs 8 Lid Keys)
| F1 Up the Rafters | 8 short sections, one per world's mix, each the hardest fair version of that world's idea, suits provided |
| F2 The Sorting Floor | conveyor factory that sorts toys by set; un-sort it with rules-style switches (the level teaches "mixing breaks the machine") |
| F3 The Grand Sorter | 3 phases: stamp arms (W1 to W3 verbs), label storm (W4 to W6), the lid press (W7 to W8); allies from every world appear in order |
| Epilogue: Landing, Opened | hub variant after credits: all boxes open, townsfolk mixed between worlds, post-game stars (4) and the Sorter's lost-and-found |
Post-game: 170 stars opens "The Bottom of the Box" (1 long remix course); 120 buttons gives a golden Dot costume.

### 4.4 Progression and difficulty curve
- Critical path to credits: about 9 to 12 hours; 100 %: about 25 hours. Any world's boss is reachable after 3 of its 5 courses (door needs world stars), so a hard course never walls progress.
- Difficulty per world (1 to 10): W1 1-3, W2 2-4, W3 3-5, W4 4-6, W5 5-7, W6 6-8, W7 7-8, W8 8-9, finale 9, secrets world + 2. Within a world: C1 lowest, C5 highest, bonus stars one step above their course.
- Teach / test / twist / top in every course: introduce the idea safely, test it over a hazard, twist it with the second franchise, top it with a set piece.
- Checkpoints: every 60 to 90 s of first-time play; a boss restart never replays more than 20 s. Assist (I6) on by request only.
- Measured by the bot: route time x 2.5 = expected first-time length; deaths in `--fuzz` runs (route with 80 ms input jitter, 20 seeds) rank levels, and the ranking must rise with the table above (g_curve check, 4.6).

### 4.5 Gaps the flagship needs
| # | Gap | Owner |
|---|---|---|
| F1 | I3, I4, I5, I6, I7, I10 of section 1.4 | INFRA |
| F2 | Hub travel between a main hub and world hubs through `progress_door` to a hub level, with return entrances (`from-<levelId>`): verify, fix in src/systems/hub.js if missing | INFRA |
| F3 | Per-body gravity (planetoids) is deferred (CONTRACTS3 19). W8-C5 must be designed on today's walk-around planetoids and low-gravity volumes; if the stream finds that too weak, request `gravityDir` as a Wave 5 hook, else leave to the backlog | W5b-5 decides, collision owner if built |
| F4 | Franchise parts that turn out broken or thin when used in a real level | file in docs/BUGS3.md with a minimal level; fix by the polish owner, not by the level stream; the level stream may not edit franchise files |
| F5 | Boss intro / outro cutscene templates, Lid Key award part (a `bonus_star` variant with `$kind: 'key'`) | lead stream (data only) + INFRA for `$kind` |
| F6 | World-map screen art per world (map style, node layout) | lead stream (data) |
| F7 | Music: one adaptive track per world from MUSIC_STYLES, boss stings | data only |
| F8 | Cross-franchise rule helpers (e.g. heat source thaws frost parts): if two franchises' mechanics do not talk to each other, request an element / signal hook from the systems owner rather than faking it | requests |

### 4.6 Files, tests, size
- Lead owns `src/games/unboxing/{index.js, story.js, landing.js, prologue.js, finale/**, shared/**, w1/**}` and `dev/qa/games/unboxing/{routes.core.mjs, g_curve.mjs}`; world streams own `src/games/unboxing/w<N>/**` and `dev/qa/games/unboxing/routes.w<N>.mjs`.
- Shared style guide written by the lead on day one: `src/games/unboxing/shared/guide.md` (star naming, `$pid` scheme `w<N>-<level>-<thing>`, sign voice for Dot, checkpoint spacing, colour of bonus-star trims, button hiding rules, note format).
- Tests: `g_authoring`, `g_route`, `g_replay`, `g_perf`, `g_shots` per world; `g_complete --game tb-unboxing` and `--full` (lead, at the end); `g_curve` (difficulty ordering); camera.metrics over every level's golden replay (hero occluded < 0.5 %, camera in solid 0 frames); level.compat entries added for all levels.
- Human-style checklist per world `docs/qa/unboxing_w<N>.md` (the 10-point rubric of PLAN3 section 6, >= 17 / 20), scored by an agent that did not build it.
- Size: core chunk <= 200 KB, each world chunk <= 200 KB (target 90 to 150 KB).
- Risks: (1) sameness across 40 courses: the lead reviews every level's one-sentence idea before it is built and rejects overlaps; (2) franchise part bugs surfacing at scale: budget a fix loop; (3) route brittleness: closed-loop verbs, checkpoints as route anchors; (4) camera in tight vertical levels: use camera volumes, test with camera.metrics; (5) save bloat: 170 stars + 120 buttons + pids is small, but verify a full save < 40 KB.

---

## 5. G3: Toybox Grand Prix (stream W5c-1; owns `src/kits/kart/**`, `src/ui/kart/**`, `src/parts/kit_kart_*.js`, `src/packs/heads/kart.js`)

- **Design**: a racing game with a paddock hub. **6 cups x 4 tracks = 24 tracks**: every existing race track (by name, to be confirmed by the enumeration: the 16 franchise tracks Ringside Run, Grimgate Gauntlet, Low Tide Lap, Canyon Run, Midnight Manor, Stampede Run, Rush Hour Ring, Champions' Circuit, Sunday Roast Raceway, Yodelhorn Descent, Origami Overpass, Solstice Sprint, Rush Hour Rampage, Calliope Loop, Jetstream Jubilee, Windmill Whirl; plus meadow's Clover Loop, Pebble Ring, Trophy Park and the four Acorn Cup tracks split into levels; plus Brinebeard Regatta as the water round). The stream enumerates race levels from the registry and must use all of them; where the count is not 24 it adds new tracks to fill thin cups, never drops one.
  Cups by difficulty: Acorn, Clover, Brass, Lantern, Comet, Crown. Classes: Wind-up (slow), Clockwork, Turbo, and Mirror after all golds. Modes: Grand Prix (8 racers, points 15-12-10-8-6-4-2-1, podium scene), Time Trial (ghost of your best + 3 staff ghosts per track, recorded by the bot at three paces), Versus (single race, any rules), Battle (Bumper Bowl + 3 new arenas: coin scramble, balloon pop, tag), Missions (24 one-per-track skill tests: gates, no-drift lap, item-only win).
  Roster: 16 drivers (one per franchise, townsfolk models) with 3 stat axes, every kart / vehicle already defined as a kart class; unlocks by cup trophies are cosmetic or roster (never tracks needed for progress).
  Paddock hub (on foot): garage (the existing Garage system), cup gates, trophy shelf, a test loop, a "Build your own track" sign that opens the kart lesson.
- **Curve**: cup n's rival pace = 86 % + 2.5 % x n of the staff-ghost pace per class; rubber band capped; items rarer in Turbo.
- **Gaps**: G3-a cup standings across levels of a GameProject (`ctx.save` vars `gp.<cup>.<class>`; kart race end -> GameRunner.levelCleared with placement; a "cup" world select mode `select: 'cup'` on a world: plays its levels in order with a standings card between, I8); G3-b podium level + results card; G3-c ghosts in game saves (today `toybox.kart.ghosts.v1`), staff ghosts as shipped data; G3-d HOOKS3 deferred kart rows (start window trait, coins, crane); G3-e track pieces rule: tracks must be built from registered track pieces or ribbons that the editor's kart tools make (lesson B7 must be able to rebuild a simple one); G3-f `kart.ai.mjs` from PLAN3 6 if still missing: every AI finishes every track <= 130 % par with <= 2 recoveries.
- **Files**: `src/games/grandprix/**`, `dev/qa/games/grandprix/**`, kart kit files above. Franchise tracks are reused by reference: the game imports nothing from franchises; INFRA exposes `showcaseLevel(key)` through `games.js` (reads the shows manifest) so `buildGame` can pull the track levels and wrap them (race settings, cup order). If a franchise track needs fixing, file it (F4 rule).
- **Tests**: `g_route` with `race()` on all 24 tracks x 3 classes (bot must podium at its target pace), `g_complete` (all cups), `w3_kart_race`, `kart.ai`, menu.nav on kart UI, perf with 8 karts.
- **Risks**: AI on loops / water; 8 karts perf on heavy franchise tracks; rubber band feel. **Size**: `game-grandprix.js` <= 120 KB (tracks come from shows.js), kit-kart must stay <= 400 KB (at 389 KB now: move UI-only data to a second file under `src/ui/kart/` only if the chunk rule keeps it in kit-kart; otherwise trim).

## 6. G4: creature RPG (stream W5c-2; owns `src/kits/{battle,cards,rpg}/**`, `src/ui/{battle,cards,rpg}/**`, their `kit_*` part files and heads)

- **Design**: **Palbound: the Sixteen Rings** (`tb-palbound`). A walking RPG across a toy-shelf country. Data that exists: 180 species, 320 moves, 16 types (one per franchise), 16 captains, 4 keepers, a champion; 20 card duelists; rpg quests, skills, loot.
  Content: 1 home town; **8 ring towns** (each pairs 2 franchise types, with two captains: fight both, in either order, for a ring badge), **9 routes** (tall grass, trainers, a field-skill gate each), **4 caves / dungeons** (one per act, top-down or 3D, a legend pal at the end), **the Keepers' Stair** (4 keepers + champion), a card club in every town (cards kit: 8 clubs, club champion ladder, packs as rewards), **24 side quests** (rpg kit), a pal lab (hatchery / storage), post-game rematch ladder and legend hunts. About 26 levels, 12 to 16 hours.
  Party of 6, four moves each, field skills (16, one per type) gate optional paths. Three starters. Difficulty: level curve 5 -> 60; captains use held items from town 3, weather / fields from town 5, switch-ins from town 6. Options: set / switch, "Brisk battles" animation speed, level-scaling off by default.
- **Gaps**: G4-a battle balance pass at game scale: `battle.sim` (PLAN3: 100k AI battles, flag moves > 58 % win contribution) run and tuned; G4-b encounter tables per route as editor-visible data (`ext.battle` per level) with a level curve helper; G4-c trainer line-of-sight challenge + rematch flags in save; G4-d town services as parts (heal spot, storage, shop, move tutor, name rater) if any is missing; G4-e world map with fast travel between visited towns (GameProject world map `select: 'map'` + flag needs; fast-travel part); G4-f quest giver marker over `defineNPC` townsfolk (CONTRACTS3 22 deferred); G4-g cards: trade and club ladder across levels in the save.
- **Tests**: `g_route` with `battle(policy)` for every trainer on the critical path (policy = type-aware greedy; party fixtures per act), `g_complete` to the champion with a scripted party, battle engine tests, w3_cards, w3_rpg, `battle.sim` balance report, menu.nav on battle / party / bag / binder at 30 / 60 / 144 fps.
- **Risks**: balance and grind (rule: critical path beatable with no grinding at the bot's level curve + 2); text volume (about 400 dialogue nodes: text.lint + originality.lint); UI depth. **Size**: `game-palbound.js` <= 340 KB.

## 7. G5: Metroidvania (stream W5c-3; owns `src/kits/{quest,view}/**`, `src/ui/{quest,view}/**`, their part files and heads)

- **Design**: **Underclock** (`tb-underclock`). Under the Attic floorboards is a stopped clockwork city; restart its six districts. One connected map of **6 areas** (each a level of 14 to 22 rooms: about 110 rooms), joined by doors and two lifts; free 3D with side-scroller galleries (view kit) in two areas and one top-down archive. **8 abilities** from the quest kit set (double jump, dash, wall kick, ground pound, swim, glide, grapple, phase; shrink and reveal as optional), **12 key items**, **6 bosses** (one per area, each tests the area's ability) + a final boss, 24 heart pieces, 18 energy cells, 36 shards (6 per area) for the true ending, 9 save rooms, 6 warp clocks, a map with room states, percent counter and a hint keeper NPC. 8 to 10 hours; any-order after area 2 (three abilities can be taken in any sequence; the Quest Doctor proves no soft lock for every order).
- **Curve**: area difficulty 2, 3, 5, 5, 7, 8; optional challenge rooms at 9.
- **Gaps**: G5-a abilities, key items, hearts, shards and map reveal **across levels** in the game save (I8); G5-b a game-wide map screen (areas as pages, connections, warp clocks); G5-c `quest/doctor.js` run over a whole game graph (all ability orders, no soft lock, every item reachable) and shown in the Game Doctor panel; G5-d map rows for `vw_room_zone` (CONTRACTS3 21 deferred); G5-e mid-air suit jump without a substep pause (CONTRACTS3 19 deferred) if double jump / glide feel is affected; G5-f boss doors and one-way shortcuts as quest parts if missing.
- **Tests**: `g_route` per area with an ability fixture; `g_complete` on 3 different ability orders; quest doctor game-graph check; camera.metrics in rooms; `g_authoring`. **Risks**: soft locks; camera in small rooms; backtracking boredom (warp clocks, shortcuts every area). **Size**: <= 320 KB.

## 8. G6: challenge pack (stream W5c-4; owns `src/kits/challenge/**`, `src/ui/challenge/**`, part file and head)

- **Design**: **The Gauntlet Shelf** (`tb-gauntlet`). **48 courses** of 40 to 100 s: 6 shelves x 8 courses, each shelf built from 2 to 3 franchises' clockwork enemies and a signature mechanic, in strict difficulty order; course 8 of each shelf is a "final exam". Medals bronze / silver / gold / maker (maker time = the bot's golden x 1.08). Modes per course: normal, one-hit, mirror, beat-locked (course runs on the Beat Clock). Ghost of best run; instant retry ring (already in src/input/retryRing.js); map-screen select; 12 unlockable "B-sides" (remixes with one rule changed) for gold medals. No story beyond a medal shelf that fills.
  Shelf themes: 1 Basics on the beat (meadow, champ) · 2 Movers and timing (carni, gulch) · 3 Walls and heights (volt, cloud, realm) · 4 Water and ice (tide, frost, crumb) · 5 Light, fold and scale (dune, fold, gloom, stomp) · 6 Everything (star, fern + all).
- **Rule**: every course teaches or tests exactly one clockwork enemy role or mechanism in combination with one hero move; the stream writes the 48-row table (enemy role x move x mechanism) first and no row may repeat a pair.
- **Gaps**: G6-a medals in GameProject (I5) and on the map; G6-b ghosts in the game save, staff ghost = golden replay (needs the browser replay player from FRONT's attract mode or the ghost guide S3: share one module in `games.js`); G6-c per-course leaderboard card (local: best 5 runs); G6-d "beat-locked" modifier as a challenge kit level setting.
- **Tests**: `g_route` goldens for all 60 (48 + 12) at gold pace; `g_curve` (death ranking under jitter rises within each shelf); w3_challenge; replay determinism across 3 runs. **Risks**: precision routes are the most replay-sensitive (fix determinism first, I12); fairness (every death readable: camera.metrics hero-visible >= 99 %). **Size**: <= 280 KB.

## 9. G7: cosy village (stream W5c-5; owns `src/kits/home/**`, `src/ui/home/**`, part file and head)

- **Design**: **Buttonwood** (`tb-buttonwood`). No fail state. One village level + 5 outskirts (Pebble Beach, Fernwood, Lantern Hill, Market Row, the Allotments) + interiors through doors (your house in 3 sizes, shop, curio hall, 12 villager homes as pocket rooms). **12 villagers** at start, 24 total move in over time (8 personalities, routines, requests, gifts, friendship hearts); fishing (64 fish), bug catching (64 bugs), digging finds (30), crops (24), furniture: the home kit catalogue plus a 20-piece set per franchise where the franchise registered one (`defineFurniture`; the stream reports which franchises lack sets); decorate mode in house and on plots; Sparks economy with a shop that restocks daily; the Curio Hall (donate fish / bugs / finds; 5 wings); a festival every 7 in-game days (4 kinds, each a small rules-built event); Town Rank 1 to 5 from villagers, donations, decor score; "credits" at Rank 3 with free play after; goals card ("Today": 5 small tasks) so there is always something to do.
  Clock: in-game days from the home kit (`day / hour / phase`), about 20 real minutes per day, sleep to skip; never reads the wall clock (sandbox, determinism).
- **Gaps**: G7-a home kit state across several levels of one game (village + outskirts + interiors share one save block; verify, I8); G7-b pocket-room interiors via doors with return entrances; G7-c festival / daily-task framework as home-kit data a maker can edit; G7-d franchise furniture / fish / bug data where APIs exist but data is missing (CONTRACTS3 19 "Deferred": legend / furniture DATA; `kitData('furniture')` is empty today, so franchise sets are not registered through the registry: the stream lists what exists and files requests per franchise rather than editing franchise files); G7-e `card_frame` furniture showing cards (HOOKS3 deferred, optional); G7-f Home & Cosy palette category (HOOKS3 deferred, optional).
- **Tests**: `g_route` scripts for a 3-day loop (fish, catch, dig, sell, buy, place furniture, gift, donate, sleep), festival trigger, Rank 3 reach from a fast-forward fixture; w3_home; save size after 30 days < 150 KB; menu.nav on shop / decorate / bag. **Risks**: emptiness (rule: within any 30 s walk there is something to pick, catch, talk to or change); save growth; day-clock pacing. **Size**: <= 220 KB.

## 10. G8: Arcade Shelf (stream W5d-1, last; owns `src/kits/{mode,puzzle}/**`, `src/ui/{mode,puzzle,arcade,minigames}/**`, `src/minigames/**`, part files and heads)

- **Design**: **The Arcade Shelf** (`tb-arcade`): a walk-in shelf hub where every cabinet, table and door is a small complete game, each a different genre the editor can make, each with a score table, 3 medal targets and a "Make one like this" button (opens the matching starter + lesson). **24 games**:
  | Group | Games |
  |---|---|
  | Side-scrollers (view kit) | Lanterntail Run II (3 stages), a run-and-jump auto-scroller, a 2D boss rush (4 bosses) |
  | Top-down (view kit) | a 12-room key dungeon, a twin-stick-style arena (aim keys / mouse), a delivery maze on a timer |
  | Puzzle (puzzle kit) | The Twelve Doors deluxe (36 rooms), Lightworks (18 beam puzzles), slide-ice 15, teleport pairs 12 |
  | Arena / score (mode kit) | siege defence, goal rush league (5 matches), bumper bash last-toy-standing, wave survival with shop |
  | Tycoon (mode kit stations) | Berry Market deluxe (producer / seller / upgrades, 3 maps) |
  | Sports and tables | ping-pong ladder, volley, ten-frame bowling, 9-hole mini golf, decathlon |
  | Flight | dogfight run (3 sorties) |
  | Party | Party Pack cup (8 micro-games, 2 rivals) |
  | Cabinets (2D engine in src/ui/arcade) | the 6 existing (Brick Bopper, Hop Lane, Star Shoo, Wiggle, Beat Tapper, Sky Stacker) + 2 new |
  Tickets from medals buy shelf decorations and cabinet skins (cosmetic).
- **Gaps**: G8-a one high-score / medal store per game in the game save (today `toybox.mode.best.v1`, `toybox.arcade.v1`, `toybox.scorecards.v1`: bridge them through `ctx.save` when a game runs); G8-b board-game kit K4 and talk-scene kit K5 from PLAN4 are **not built**: out of scope here unless the user asks (backlog); G8-c "Make one like this" link from a level to a starter / lesson (level meta `ext.editor.starter`); G8-d balance of each minigame "by common sense" (V3_POLISH round 1) with bot policies per game.
- **Tests**: `g_route` / policy bots for all 24 (bronze reachable by the simple policy, gold by the tuned one); s4_game arcade section; k1 / k2 / k3 kit tests; menu.nav. **Risks**: breadth over depth: each game needs >= 10 min of content or it is cut. **Size**: <= 300 KB.

---

## 11. Streams, order and ownership

Order: **W5a** (3 streams, INFRA scaffold lands first) -> **W5b** (5 streams, flagship) -> **W5c** (5 streams) -> **W5d** (Arcade + INT-5 + QA mini-wave). FRONT and SCHOOL may still be finishing while W5b starts (they share no files with it). Never more than 5 implementing agents at once; heavy tests through `heavySlot()`.

| Stream | Scope | Owns (only these) | Depends on |
|---|---|---|---|
| **W5a-INFRA** | section 1: registry, chunks, builder lib, game-layer gaps I1 to I14, bots, g_* checkers, fixture game | `src/games/{index.js,_shared/**,_fixture/**}`, `src/game/**`, `src/systems/hub.js`, `src/editor/game/**` (GameBoard pickers for I3 / I5 / I6, templates.js import of build.js), `src/ui/game/*.js` logic, `vite.config.js`, `dev/build/**`, `dev/qa/{gamebot/**,lib_game.mjs,g_*.mjs,determinism.lint.mjs,w3_chunks.mjs,bundle.budget.mjs,replay.mjs}`, CONTRACTS3 sections 7 and 20 amendments, the I12 one-line fixes | nothing |
| **W5a-FRONT** | section 2 | `src/front/**`, `src/main.js`, `src/App.js` (front hooks, quality hooks), `src/editor/TitleScreen.js` (shim), `src/ui/game/*` CSS, `src/ui/library/**` (Built-in filter), `src/ui/PauseOverlay.js` (Settings + "Open in editor" buttons), `dev/qa/g10_*.mjs` | INFRA 1.1 API (stub on day one) |
| **W5a-SCHOOL** | section 3 | `src/school/**`, `src/games/school/**`, `src/parts/school_parts.js`, `dev/qa/{g9_*.mjs,games/school/**}`, the S1 hooks in `src/editor/{Editor,EditorUI,Palette,PropsPanel}.js` (additive lines only), retirement of `showCoach` | INFRA builder + bots |
| **W5b-1 (lead)** | flagship core: story, Landing, prologue, W1, finale, guide, full-run | `src/games/unboxing/{index.js,story.js,landing.js,prologue.js,finale/**,shared/**,w1/**}`, `dev/qa/games/unboxing/{routes.core.mjs,routes.w1.mjs,g_curve.mjs}` | W5a-INFRA |
| **W5b-2** | W2 + W3 | `src/games/unboxing/{w2,w3}/**`, routes.w2 / w3 | lead's guide |
| **W5b-3** | W4 + W5 | `.../{w4,w5}/**`, routes | lead's guide |
| **W5b-4** | W6 + W7 | `.../{w6,w7}/**`, routes | lead's guide |
| **W5b-5** | W8 + post-game + world-map art + the 4 suit backtrack routes | `.../{w8,post}/**`, routes | lead's guide |
| **W5c-1** | G3 Grand Prix | section 5 list | INFRA |
| **W5c-2** | G4 Palbound | section 6 list | INFRA |
| **W5c-3** | G5 Underclock | section 7 list | INFRA |
| **W5c-4** | G6 Gauntlet Shelf | section 8 list | INFRA |
| **W5c-5** | G7 Buttonwood | section 9 list | INFRA |
| **W5d-1** | G8 Arcade Shelf | section 10 list | INFRA; SCHOOL (lesson links) |
| **INT-5** (integrator) | merge, HOOKS3 "Wave 5 requests", CONTRACTS3 section 24 "Wave 5", run-all, Game Select order, level.compat refresh, bundle report | shared files on request | all |
| **QA-5** (3 test-only agents) | play every game from a fresh profile in both control modes by checklist; write docs/BUGS3.md with file:line; no fixes | `docs/qa/**`, `docs/BUGS3.md` | all |

Kit ownership in Wave 5 (so kit changes have one writer): kart -> W5c-1; battle, cards, rpg -> W5c-2; quest, view -> W5c-3; challenge -> W5c-4; home -> W5c-5; mode, puzzle, arcade, minigames -> W5d-1. During W5a / W5b these kits have no owner: the flagship and Hero Camp consume them as they are and file requests; INT-5 applies small fixes.
Franchise files (`src/franchises/**`) and core engine files have no Wave 5 writer except through docs/BUGS3.md -> polish owner (V3_POLISH method: fix the root cause).

---

## 12. Briefs to paste (each is self-contained; prepend nothing)

### W5a-INFRA
You are W5a-INFRA for Toybox Builder (/home/user/toybox; Three.js + Vite, plain JS; a sandboxed browser artifact: no network, no alert / confirm / prompt, localStorage may throw). Read docs/V3_WAVE5.md sections 0, 1, 11 and CONTRACTS3.md sections 7, 17, 20, then src/game/*.js, src/editor/game/templates.js, dev/qa/{replay,lib,v1_game.test}.mjs, dev/build/kitchunks.mjs, vite.config.js. Build section 1 in this order and commit to the tree after each step so other streams can start: (1) scaffold within the first hour: `src/games/index.js` with all 8 game entries, a stub `src/games/<id>/index.js` for each (`buildGame` returns a one-level game), `src/games/_shared/build.js`, the chunk rules of 1.2 in vite.config.js / kitchunks.mjs / w3_chunks.mjs / bundle.budget.mjs, `dev/qa/lib_game.mjs`; (2) the builder library 1.3 with a test that every helper's output equals what the editor tool writes; (3) bots and checkers 1.5 with the fixture game; (4) game-layer gaps I1 to I14 with Game Board UI where a maker needs it; (5) amend CONTRACTS3 sections 7 and 20 and add "Wave 5 requests" to docs/HOOKS3.md, then answer requests from other streams as they arrive. You own only the files listed for W5a-INFRA in section 11. Never special-case a built-in game in engine code. Must stay green: v1_game, v2_game, s4_game, fx_share, format.test, level.compat, w3_chunks, bundle.budget, dev/A smoke tests. Build only to /tmp/w5a_infra/dist; at most 2 heavy tests (heavySlot). Write docs/handbook/w5_infra.md (how to author a built-in game, the route DSL, the checkers and how to run them). Report under 300 words: what shipped per step, API names, test results, open requests.

### W5a-FRONT
You are W5a-FRONT for Toybox Builder (/home/user/toybox; sandboxed browser artifact: no network, no alert / confirm / prompt, localStorage may throw; laptops only, two control modes: Keys + Mouse and Two Hands). Read docs/V3_WAVE5.md sections 0, 2, 11, docs/USER_REQUEST_3.md, docs/design/editor_ux.md sections 3 and 12.5 to 12.7, then src/main.js, src/App.js, src/editor/TitleScreen.js, src/ui/library/Library.js, src/ui/PauseOverlay.js, src/ui/ControlsPanel.js, src/input/{MenuNav,uiStack}.js, src/ui/game/*. Build the front end of section 2 in `src/front/**` (chunk front.js <= 150 KB): title, main menu, Game Select shelf, Library entry, unified Settings, Credits, first-run flow, restyle of the in-game screens, attract mode last (P2). Use the existing look (cards, `.tb-act`, logo, franchise chips), MenuNav for keys and uiStack for modals; every screen fully usable with the keyboard in both control modes and with the mouse; all key hints through glyph tokens. The title must paint before the editor chunk loads and must not need play.js. Keep the skip rules (`#lvl=` share link, `?notitle`, headless unless `toybox.forceTitle`). Use `src/games/index.js` (`listBuiltinGames`, `loadBuiltinGame`, `gameProgress`) from W5a-INFRA; code against its stub from day one. You own only the files listed for W5a-FRONT in section 11. Write dev/qa/g10_front.browser.mjs (section 2.3) and run menu.nav on your screens at 30 / 60 / 144 fps. Look at screenshots of every screen at 1280x720 and 1024x640. Build only to /tmp/w5a_front/dist. Write docs/handbook/w5_front.md. Report under 300 words.

### W5a-SCHOOL
You are W5a-SCHOOL for Toybox Builder (/home/user/toybox; sandboxed browser artifact; two control modes). Read docs/V3_WAVE5.md sections 0, 3, 11, docs/design/editor_ux.md sections 16 and 20, docs/design/controls.md section 7, docs/design/feel.md (move list), CONTRACTS3.md sections 4, 8, 13, 16, 17, 21, then src/editor/{Editor,EditorUI}.js, src/editor/tools/registry.js, src/editor/panels/registry.js, src/ui/Hud.js (MOVE_HOWTO, coaching). Build Maker School: (A) Hero Camp, the built-in game `tb-school` in `src/games/school/**`, 11 play lessons made only from parts, rules, signs and mode-kit HUD widgets, teaching every hero move in both control modes; (B) the lesson engine in `src/school/**` (chunk school.js) and the 34 editor lessons + 6 tours of section 3.1, each step completed by the maker's own action and detected from editor state, with "Show me" demos that drive the real editor commands and undo themselves; (C) always-on help (first-use tips, suggestion chips, Help "Teach me" links). Lessons are skippable at every step, resumable, saved in `toybox.school.v1` (try / catch, memory fallback), and never touch the maker's own level (park / restore). Nothing in the editor is locked behind lessons. Add the S1 hooks to the editor files as additive lines only. Write dev/qa/g9_lessons.mjs (every lesson's demo() makes every done() true, in order) and g9_lessons.browser.mjs; Hero Camp passes g_route / g_replay / g_complete in each control mode. Depth rule: a lesson that only says "click here" is a failure; each ends with something the maker made and played. You own only the files listed for W5a-SCHOOL in section 11. Build only to /tmp/w5a_school/dist. Write docs/handbook/w5_school.md (how to write a lesson). Report under 300 words: lesson counts per track, hooks added, test results.

### W5b-1 (flagship lead)
You are the lead of the flagship built-in game "Pip and the Great Unboxing" (`tb-unboxing`) for Toybox Builder (/home/user/toybox). Read docs/V3_WAVE5.md sections 0, 1, 4, 11, docs/USER_REQUEST_3.md (all of it, and the two variety directives in docs/V3_WAVE4.md), docs/handbook/w5_infra.md, docs/design/feel.md and camera.md, then the meadow and champ franchise folders and their showcases. First, within two hours, write `src/games/unboxing/shared/guide.md` (pid scheme, star and button rules, Dot's voice, checkpoint spacing, note format, the one-sentence-idea list for all 69 levels: collect each world stream's list and reject overlaps) and `index.js` / `story.js` (worlds, unlock needs of section 4.2, intro, outro, credits, world maps) so world streams can plug their levels in. Then build the Attic Landing, the prologue, World 1 (hub, 5 courses, boss, secret) and the finale (F1 to F3, epilogue) to the outlines in 4.3, with routes and golden replays for every level, and at the end run `g_complete --game tb-unboxing` and `--full` and `g_curve`. Every level is plain level JSON from the builder library: parts, motion, rules, dialogues, cutscenes only; if you need something the editor cannot make, request it in docs/HOOKS3.md "Wave 5 requests". Do not edit franchise, kit or engine files; file part bugs in docs/BUGS3.md with a minimal level. Quality bar: a first-party console platformer; each course has teach / test / twist / top, two bonus stars with their own ideas, three hidden buttons, 2 to 5 maker notes. Look at screenshots of every level (start, middle, goal, each star) at 1280x720 and play-check camera with camera.metrics on the goldens. You own only the files listed for W5b-1 in section 11. Build only to /tmp/w5b_1/dist. Write docs/handbook/w5_flagship.md. Report under 300 words: levels built, stars, route / replay / curve results, requests, cuts.

### W5b-2 .. W5b-5 (flagship worlds; replace <N, M> and the franchise pairs: W5b-2 = W2 tide + gulch, W3 crumb + frost; W5b-3 = W4 fold + dune, W5 gloom + carni; W5b-4 = W6 fern + realm, W7 cloud + volt; W5b-5 = W8 stomp + star, plus post-game, world-map art, the 4 suit backtrack stars)
You build Worlds <N> and <M> of the flagship built-in game "Pip and the Great Unboxing" for Toybox Builder (/home/user/toybox). Read docs/V3_WAVE5.md sections 0, 1.3, 1.5, 4 and 11, `src/games/unboxing/shared/guide.md` (the lead's rules: follow them exactly), docs/handbook/w5_infra.md, docs/USER_REQUEST_3.md, the design sections of your four franchises in docs/design/franchises_A.md / franchises_B.md, and those franchises' folders and showcases (to learn what their parts really do: play them headless before designing). Before building, send the lead your one-sentence idea for each of your 16 levels and wait for the overlap check. Build each world to its table in 4.3: a world hub with townsfolk and a small quest chain, 5 courses (open garden, tight clockwork course, mixed-mechanic course, the kit-genre course, the vertical / vehicle set piece with a mini-boss), a boss level, a secret level; 20 stars and 15 buttons per world; routes and golden replays for every level and every star. Every level is plain JSON from the builder library (parts, motion, rules, dialogues, cutscenes, kit ext blocks). The two franchises must truly mix in C3 and the boss level: their mechanics act on each other. Do not edit franchise, kit or engine files; file bugs in docs/BUGS3.md with a minimal level and design around them. Run g_authoring, g_route, g_replay, g_perf, g_shots for your worlds, camera.metrics on the goldens, and look at the screenshots. You own only `src/games/unboxing/w<N>/**`, `w<M>/**` and your routes files. Chunks <= 200 KB each. Build only to /tmp/w5b_<k>/dist; at most 2 heavy tests. Append to docs/handbook/w5_flagship.md. Report under 300 words: levels, stars, test results, bugs filed, requests, cuts.

### W5c-1 .. W5c-5 and W5d-1 (one brief each; replace the bracketed parts from sections 5 to 10)
You build the built-in game [title, id] for Toybox Builder (/home/user/toybox; sandboxed browser artifact; two control modes). Read docs/V3_WAVE5.md sections 0, 1, 11 and section [5 | 6 | 7 | 8 | 9 | 10], docs/handbook/w5_infra.md, docs/USER_REQUEST_3.md, the design doc for your genre (docs/design/[kart.md | battle.md + cards_home_rpg.md | mech_world.md + franchises docs for quest gates | mech_modes.md | cards_home_rpg.md | mech_modes.md]), CONTRACTS3.md sections 17 to 23, and your kit's `index.js` headers. First write the content table the section asks for (tracks / towns and routes / rooms and gates / the 48-course table / villagers and days / the 24 games) in `src/games/<id>/DESIGN.md` and check it against the depth rule: no two entries with the same idea. Then close the gaps listed for your game (you own your kit's files as listed in section 11; anything else is a request to INFRA or INT-5), then build the game as plain GameProject data with the builder library, with routes / policies and golden replays for every level, and `g_complete` from new file to credits. The game must be a real example a maker can open: Game Doctor clean, named rules and groups, 2 to 5 maker notes per level. Tests named in your section must pass, your kit's existing tests stay green, menu.nav passes on your UI at 30 / 60 / 144 fps, and you look at real-build screenshots at 1280x720. Chunk budget as in your section. Build only to /tmp/<stream>/dist; at most 2 heavy tests. Write docs/handbook/w5_<id>.md. Report under 300 words: content counts against the table, gaps closed, test results, requests, cuts.

---

## 13. Wave 5 exit gate (INT-5)

1. `node dev/qa/run-all.mjs` green, including `g_authoring`, `g_replay`, `g_perf` for all 8 games and `g_complete` (+ `--full` for the flagship, challenge pack and Metroidvania).
2. Bundle: app + front + three <= 1.8 MB; every game / kit / franchise chunk within budget; w3_chunks clean; boot to title <= 2.5 s.
3. Fresh profile, real build: first run -> Hero Camp A1 -> flagship W1-C1 -> pause -> "Open this level in the editor" -> change a platform -> Play -> back to the front: no error, in both control modes (g10 + g9 browser harnesses).
4. Storage throwing on every call: every game starts, plays and "saves" in memory.
5. Share: export the flagship's World 1 copy as a code and import it on a fresh profile.
6. QA-5 checklists scored >= 17 / 20 per game; no open P0 / P1 in docs/BUGS3.md for Wave 5 content.
7. CONTRACTS3 section 24 written; docs/handbook/w5_*.md present for every stream.

---

## 14. Decisions for the user

1. **Flagship premise and name**: "Pip and the Great Unboxing", villain the Grand Sorter, companion Dot, 8 worlds each mixing two Toy Sets (pairs in 4.3). Approve or change.
2. **Flagship size**: 69 levels / 170 stars (5 courses + boss + secret per world). The alternative is 4 courses per world (61 levels, 146 stars) for about 12 % less work. Recommended: as planned, cutting filler per rule 4.
3. **Play-first front end**: the first screen becomes Title -> Play / Make / Maker School (today it opens on the editor's own title). Recommended.
4. **Built-in games are read-only; editing makes a copy** (game, world or level). Recommended (protects saves and updates).
5. **Palette tier locks**: some parts unlock with franchise tokens today. Options: (a) keep, and built-in games grant tokens; (b) unlock everything for makers by default, tokens become cosmetic. Recommended: (b), since this is a game maker first.
6. **Assist option** (skip a level after repeated failures, extra hearts): include, off by default. Recommended.
7. **If usage runs short**: cut line after W5b is G3 -> G4 -> G5 -> G6 -> G7 -> G8 (the order given); G8's board-game and talk-scene kits stay in the backlog.
8. **Attract mode** on the title (demo replays after 45 s idle): P2, build only if FRONT has time.

---

## 15. Backlog for a successor model (planned in the docs, not built at the time of writing)

Verify each against the code before starting: some may have landed in Wave 4 or polish rounds.

**Plans (PLAN3 / PLAN4)**
- Wave 5 itself (this file); Wave 6 polish loops (>= 3) with exit criteria (menu.nav at 30 / 60 / 144 fps, scale.sweep / gallery.scale / combo clean, camera.metrics, perf.budget, bundle / boot, replay determinism, text / originality lint, bots finish every built-in game, checklists >= 17 / 20, no P0 / P1); Wave 7 RC (serial regression, sandbox packaging, export / import on a fresh profile, save migration, originality review, 30-min soak, known issues) and docs/HANDBOOK.md.
- PLAN4 K4 board-game kit and K5 talk-scene kit; engine-wide overlap / coplanar root fix (if still open); docs/qa/baseline4.md re-baseline; layers.lint.
- PLAN3 section 6 harnesses not found in dev/qa: `gallery.thumbs` (pixel-hash baseline), `rules.fuzz` as a run-all member, `save.roundtrip`, `battle.sim` (100k battles), `kart.ai` (every AI finishes every track), human checklists in docs/qa (first 10 minutes, each editor tool, 3-level game from scratch, each kit, each control scheme), the "Is this exactly best?" rubric log docs/BUGS3.md.
- Golden replays: only one exists (meadow Sunny Summit); PLAN3 asked for one per showcase.

**CONTRACTS3 "Deferred"**
- Per-body gravity direction (planetoids, ceiling walking); mid-air suit jump without a substep pause; `env.sunDir`; NPC quest-giver marker over `defineNPC` townsfolk; franchise legend / furniture / suit-look DATA where only the API shipped; lazy `meadow-v4` pack; `onPackRegister`; quest map rows for `vw_room_zone`; star / frost townsfolk giver content.

**HOOKS3 DEFERRED rows**
- Text sweep: every "press E" string through `glyphText` tokens (text.lint rule).
- Per-enemy seeded RNG streams (`ctx.rng.fork`); `ctx.time` instead of wall clock in src/systems/*, mech_util.js, _base/logic.js, Signals.js.
- Texture tiling at scale for `fun_crumble_*` and `rain_cloud`; elliptical `cyl` collider.
- Instanced collectibles (`spinProxy`) for franchise coins / tokens / gems.
- `camThin` flags on thin decor; camera look-ahead for suit fast states.
- Boss bar subtitles / phase notches on franchise bosses.
- Formation preview along a track in the editor; stub rule card on "trigger zone drawn".
- Select-tool push / pull face handles; Land palette shelf groups; editor underwater tint; absorb injected palette / props CSS into the shell.
- Kart: Grand Prix from track pieces inside one level (per-grid routes); start-window trait, coins and crane cost in the race layer; `snapTo` on drop for track pieces.
- Rules: music action list from `MUSIC_STYLES` + intensity; Level Settings music track / tempo / time signature / swing / boss music; UI sound names; combat triggers (`onParry`, `onDefeatWith`, `onStyleRank`, `onFlourish`, `onFusion`, `onSpellCast`, `onDeckShuffle`, `onManaEmpty`, `onBossPhase`) and actions (`giveGear`, `setTier`, `makeSurface`).
- `damageHook` / `healHook` on GameState; attacker passed through `hurt()`.
- Vehicles: legacy 5 vehicles on the class registry; `strafe` axis; `special` action (hero move / weapon special) with a glyph.
- Suits: Level Settings "Suits" group; pressure plates pressed by suit props.
- Home: "Home & Cosy" palette category; editor re-mesh on `toybox:kit`; `card_frame` / `card_wall` furniture showing cards.
- Cards: Sticker Book "Collector" page; "+1 Booster" row on LevelClear.
- Combat: gear tier / traits / mods props on every weapon pickup; defence vocabulary props on every enemy; merge `tinker_bench` and `cb_rank_bench`; HUD family resource meter, tier pip, style pips, deck hand; surface brush tool for `cb_surface`.
- Dev harness `registry.ensureAll()` where a dev page lists every part.

**Design docs (docs/design/*)**
- editor_ux.md: Maker's Trail and suggestion chips (section 16; planned here as G9); P2: surface types, auto-stitch patches, smart stamps, motion stamps, Jump ruler, breadcrumbs, align / snap guides, custom layers UI, cutscene actor tracks, dialogue tree view, "Try it" in "What is this?"; P3: hole cut, tilt, pause-and-tweak, selection memory.
- controls.md P2: tiptoe, long-hold menu acceleration, left-handed / custom profiles, aim-assist tuning, trackpad editor additions, "insert key" dropdown in text editors.
- feel.md / camera.md / mech_*.md / kart.md / battle.md / cards_home_rpg.md / rules_vocab.md / franchises_A.md / franchises_B.md: every row marked P2 or P3 (list them with `grep -n "P2\|P3" docs/design/*.md` and check each against the registry before building).
- PLAN3 section 5 parity checklist per franchise (60 universal shapes in style, >= 40 signature land, >= 24 enemies with >= 10 clockwork, 2 minibosses + 2 bosses, >= 20 mechanisms, >= 12 items, >= 6 vehicles, 8 track pieces + 1 track, 12 species, 6 legend cards, 20-piece furniture set, 4 fish + 4 bugs, 6 townsfolk + quest chain, 2 suits, music theme, 3 showcases): re-audit; the registries show no franchise furniture / fish / bug registered through `kitData` today, and a label scan found fewer than 2 + 2 bosses named as such for fern, frost, champ and crumb (a rough scan: confirm).

**IDEAS.md (section 1 big systems not known to exist)**
- Wand of Making at full scope (build in play with bricks); Rooms and Pocket Worlds (interior sub-levels); Allegiance and Rivalries (team matrix editor); Snack Bench (cooking buffs); Tabletop Corner (board games); Pinball Planet; Echo Clock (rewind / echo loops); Heist Mode template; Tower-Toy Defence template; Costume Workshop (mix-and-match outfits); Sidekick Bot and split-screen; Jam Band (instruments, step sequencer); movie mode / best-moments replay; Trophy Shelf room; haggling; Remix Tree (levels remember their parent) and Featured Shelf; Ghost Replays everywhere; Announcer barks; adaptive music stems; Toy Trains schedules.
- Section 2 franchise expansion packs: per-franchise item lists (check each against the registry).
- Section 3 seeds not built: Bugburrow, Dreamdrift, Mossgear Deep (and others in that list).

**IDEAS2.md**
- Not known to exist: Toy Chest ranks; Wonder Capsules; Museum of Me; Seasons Wheel; Weekly Gauntlet; Crossover Rifts; Pocket Rooms; Shake the Box 2 (full generator); Auto-Decorate brush; Terrain sheets; Playtest Heatmap; Sparkwire Scope (rule debugger timeline); Toy Maker (custom part maker); Rule Cards; speech and sign voice; rarity and star levels; arsenal wheel and dual slots; Deck Binder ultimates; Training Yard; Trap Kit; Shipwright; Stunt Park; Crash Bowl; Homestead plots; Factory belts; Rope and Chain kit; Marble Works; split-screen; Tabletop Mode; Boss Forge (beyond the Boss Builder).
- New franchises not built: Bugburrow, Dreamdrift, Mudbucket Acres. Deluxe packs for the first fourteen (section 4): check each.

**Raised by this plan and left out of Wave 5**
- Per-level lazy loading inside GameRunner (games load whole today); cloud or file-based save export per game beyond share codes; online sharing (the sandbox has no network); gamepad as a third first-class control mode in tutorials; localisation; a level-select "cup" mode for non-kart games; attract mode if FRONT skips it; staff ghosts for showcases.
