# W5a-INFRA handbook: built-in games, builder library, bots and checkers

## Stable API (scaffold landed 2026-12-18; names below do not change)

`src/games/index.js` (app chunk, < 6 KB; imports no game chunk statically)
- `BUILTIN_GAMES: [{ id, title, tagline, genre, kits[], hours, color, color2, glyphs[], chunks[], order, load }]`
  ids: `tb-school`, `tb-unboxing`, `tb-grandprix`, `tb-palbound`, `tb-underclock`, `tb-gauntlet`, `tb-buttonwood`, `tb-arcade`
- `listBuiltinGames()` -> entries sorted by `order` (no loading)
- `loadBuiltinGame(id) -> Promise<GameProject>` (awaits the game chunk + every chunk its module lists in `export const chunks`, calls
  `buildGame({ makeGame, validateGame, chunks, meta })` once, validates, sets `game.builtin = true`, caches one promise per id)
- `peekBuiltinGame(id) -> GameProject|null` (already loaded), `builtinEntry(id)`, `isBuiltin(gameOrId) -> bool`
- `gameProgress(id, game?) -> { pct 0..1|null, slots, levels, stars, starsGot, cleared, playtime, lastPlayed, finished, game }`
  (pure, from `src/game/progress.js`; uses the loaded built-in game when `game` is omitted; `pct` is null when no game is known)
- `makeEditCopy(game, { scope: 'game'|'world'|'level', id, title }) -> GameProject` (from `src/game/copy.js`; fresh id, title
  "<title> (my copy)", no `builtin` / `rev`, `copyOf: {id, scope, at}`; NOT saved: the caller calls `saveGame`)

`src/games/<id>/index.js` (one per game; folder = id without `tb-`): `export const meta`, `export function buildGame(helpers) -> GameProject`
(through `helpers.makeGame`), optional `export const chunks = [() => import('./wN/index.js'), ...]` (unboxing worlds).

`src/games/_shared/build.js` (chunk games.js): `LevelBuilder` (`add, block, ramp, coinArc, row, ring, grid, path, motion, group, rule,
zone, cam, sign, note, dialogue, npc, door, entrance, star, checkpoint, start, goal, ext, setExt, vars, level`), `rng(seed)`, `hashStr(s)`,
`VOLUME_SIZE`. The full signature list is the header of the file.

`dev/qa/lib_game.mjs` (Node): `openGame(gameOrId, { slot, save, fresh, unlockAll, seed, start, from }) -> { runner, game, app, input,
save, world(), hero(), levelId(), phase(), step(dt), frames(n, dt), travel(levelId, entrance?), clear(result?), close() }`, `resolveGame(gameOrId)`.
`'tb-fixture'` is the dev-only 3-level fixture game in `src/games/_fixture/`.

## Chunks (V3_WAVE5 1.2)
`front.js` = src/front/** (<= 150 KB), `school.js` = src/school/** (<= 250 KB), `games.js` = src/games/_shared/** + modules shared only by
game chunks (<= 80 KB), `game-<folder>.js` = src/games/<folder>/** (<= 400 KB), `game-unboxing-w<N>.js` = src/games/unboxing/w<N>/**
(<= 200 KB). Rules (dev/qa/w3_chunks.mjs): src/games/** never imports src/play, src/kits, src/franchises, src/editor; a game chunk
statically imports no lazy chunk except games / meadow; app.js imports no game chunk; src/games/index.js < 6 KB.
The front end must be reached by a dynamic `import()` from main.js (a static import from app into a lazy chunk fails w3_chunks).
Not yet in this list: `src/game/GameProject.js` / `GameSave.js` / `GameRunner.js` additions (I2 to I7, `rev`, kinds, assist), which are
listed in CONTRACTS3.md section 7 ("Wave 5 amendments"). Maker notes (I10) are in `src/editor/game/notes.js`.

## How to author a built-in game

**Rule 0: a built-in game is data a maker could have made** (V3_WAVE5 section 0). Nothing in `src/games/<folder>/**` runs during play. The
folder exports builders that return plain level / GameProject JSON. Behaviour comes only from palette parts, `$motion`, `$ai`, rules, dialogues,
cutscenes, kit `ext` blocks and `game.systems`. If you need something the editor cannot make, request it in docs/HOOKS3.md "Wave 5
requests". Never test a built-in id in engine code.

### Folder contract
```
src/games/<folder>/index.js      export const meta = { id: 'tb-<folder>', title }
                                 export function buildGame({ makeGame, validateGame, chunks, meta }) -> GameProject (via makeGame)
                                 optional: export const chunks = [() => import('./w1/index.js'), ...]   (only unboxing uses it)
src/games/<folder>/**            levels, story, art: anything, but it imports only from src/games/_shared/**, src/core/**, src/logic/vocab.js
                                 (never src/play, src/kits, src/franchises, src/editor: w3_chunks fails)
dev/qa/games/<id>/routes*.mjs    bot routes (dev only)
dev/qa/replays/games/<id>/*.json goldens written by g_route --record
```
Register the game in `BUILTIN_GAMES` (src/games/index.js) only if it is not one of the 8 already listed. Remove `stub: true` from `meta`
when real content lands: g_authoring skips stubs.

### Building levels
```js
import { LevelBuilder } from '../_shared/build.js';
import { dialogue, cutscene, scriptFromText } from '../_shared/story.js';
import { kartRace, questRooms, gameSystems } from '../_shared/kitblocks.js';
const b = new LevelBuilder('Gap Bridge', { sky: 'day' });         // (name, level settings)
b.start([0, 1, -6]);
b.block('grass_block', 0, -4, 1, 6, 8);                          // (type, x, z, top, w, d = w, height = 1, opts)
b.block('block', 0, 3, 1, 4, 6, 1, { hidden: true, group: 'bridge' });
b.zone('near-gap', [0, 1, -2], [6, 3, 2]);                       // trigger_zone; size in metres (scaled from the editor default)
b.rule({ on: 'enter', zone: 'near-gap' }, { do: 'appear', group: 'bridge' }, { name: 'Show the bridge' });
b.star('l2-star-ledge', 'Ledge star', [3, 2, 14]);              // authored $pid (PID_RE), label shown on door cards
b.note('The bridge appears when you step near the gap', [0, 2, -2], { title: 'Why' });   // (text, at, {title})
b.goal([0, 1, 12]);
const level = b.level();
```
- Each helper writes exactly what the matching editor tool writes. `g_builder` checks this, so do not post-process the output.
- **$pid**s are authored names that match `PID_RE` (`l2-star-ledge`), unique per level. Never let them be auto-numbered. Renaming one in a
  later release means bumping `game.rev`, so `reconcileSave` drops the old one from players' saves.
- Every level needs at least 2 maker notes (`b.note`). They teach the reader of an edit copy. checkLevel enforces it.
- Doors: `b.door(target, pos, { entrance, label })` plus `b.entrance(name, pos)` in the target level. The real fixture is
  src/games/_fixture/index.js.
- Typed collectibles: `b.add('coin', pos, { pid: 'x', props: { $kind: 'gem' } })`; declare `game.collectibles = [{ id: 'gem', label, icon, color }]`.
- Mission framing: `levels[id].blurb`, `levels[id].medals = { gold, silver, bronze }` (seconds).
- Assist: `game.options.assist = { extraHearts, slowClock, skipAfter }` (players switch it on per save; it is off by default).
- Dialogue text format (`scriptFromText`): `# branch`, `Who: line`, `- Label -> branch`, `! {json effect}`, `? {json cond}`, `~ emote`,
  `-> next`.

### Copy-to-edit
Built-in games are read-only: `saveGame` returns false for `game.builtin`. The front end calls `makeEditCopy(game, { scope, id })` and then
`saveGame(copy)`. Check `canStore(copy)` first.

## Route DSL (dev/qa/gamebot/dsl.mjs)
Routes are data. `dev/qa/games/<id>/routes.mjs`:
```js
import { go, jumpTo, checkpoint, interact, until } from '../../gamebot/dsl.mjs';
export default {
  l1: { steps: [go([0, 1, 6]), checkpoint(), jumpTo({ pid: 'l1-star-step' }), go({ type: 'goal_star' })],
        expect: { cleared: true, stars: ['l1-star-step'] } },
  'l1:coins': { save: { cleared: { l1: true } }, steps: [...], expect: { pids: ['l1-coin-0', 'l1-coin-1', 'l1-coin-2'] } },
};
```
- Verbs: `go, jumpTo, longJumpTo, tripleTo, wallKickTo, climbTo, swimTo, poundAt, spin, wait, press, interact, talk, defeat, carry, ride, drive,
  race, battle, duel, solve, home, api, until, checkpoint, look`. The header of dsl.mjs documents each verb.
- Targets are points `[x, y, z]` or `{ pid } | { name } | { group } | { type, i? }`, resolved live each frame. An entity target that disappears
  after the bot has seen it counts as reached (for example a collected star).
- Steering is closed loop on the hero, using the camera's input yaw. The bot jumps at gaps (a `col.groundAt` probe), at ledges and when stuck.
  A death restarts from the last `checkpoint()` (3 tries).
- `look` is for debugging only: g_route fails any route that uses it.
- Menu kits (battle / cards / puzzle / home) go through the kit's public `bot` / `solve` API, and those steps are logged as API segments in
  the golden.
- `expect`: `cleared, stars [pids], pids [pids], kinds {kind: n}, flags [names], vars {name: n}`.

## Checkers (run from /home/user/toybox; build only to /tmp/w5a_infra/dist; at most 2 heavy tests at once)
| check | what | command |
|---|---|---|
| g_builder | every builder helper equals the editor's write | `node dev/qa/g_builder.mjs` |
| g_layer | I2 migration (pre-I2 games and saves load), I3, I5, I6, rev, copy, I13 | `node dev/qa/g_layer.test.mjs` |
| g_authoring | checkLevel (types, ranges, scales, $pids, groups, dialogues, rules, notes), gameDoctor, runDoctor, minify / share round trip, source imports, chunk sizes | `node dev/qa/g_authoring.mjs [--game id] [--dist DIR]` |
| g_route | every route clears with its expectations; `--record` writes goldens | `node dev/qa/g_route.mjs --game id [--only l1,l2] [--record]` |
| g_replay | goldens replay within 0.25 m (all games, or one) | `node dev/qa/g_replay.mjs [--game id]` |
| g_complete | new file -> credits by unforced travel; `--full` also runs ':' routes and needs 100 % | `node dev/qa/g_complete.mjs --game id [--full]` |
| g_perf (heavy) | browser: sim / update ms per level | `node dev/qa/g_perf.mjs --game id [--dist DIR]` |
| g_shots (heavy) | browser: start / mid / goal screenshots at 1280x720 into /tmp/w5a_infra/shots/<id> | `node dev/qa/g_shots.browser.mjs --game id` |
| determinism.lint | no new Math.random / performance.now / Date.now in sim paths | `node dev/qa/determinism.lint.mjs [--list] [--update]` |
| w3_chunks / bundle.budget | chunk rules and sizes | `node dev/qa/w3_chunks.mjs --build --dist /tmp/w5a_infra/dist`, `node dev/qa/bundle.budget.mjs --dist /tmp/w5a_infra/dist` |

To test a game in Node: `const G = await openGame('tb-fixture', { fresh: true }); G.travel('l2'); G.frames(120); ...; const errs = G.close();`

## Pitfalls
- lib_game silences `console.log` while a game is open. Print with `process.stdout.write`.
- The header comment of vite.config.js must not contain the word "import " followed by a space: w3_chunks cuts the header at the first one.
- App code must reach front / school / game chunks only through a dynamic `import()`.
- Sim code: use `ctx.rng` (or `this.rng` / `this.rand()`) and `ctx.time`. For a visual-only random, add `// determinism-ok: <why>`.
- Rules use the trigger `{ on: 'enter', zone }` (not 'zoneEnter'). To reveal something, use a hidden part plus `appear` on its group.
- `store.patchParts` takes `[{ id, patch: { props } }]`, and an undefined value deletes the key.
- In Node, credits finish synchronously. Check phases through `runner._show`, not through timers.
