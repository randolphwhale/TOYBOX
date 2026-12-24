# Toybox Builder • Builder’s handbook

December 2026 working edition · Three.js 0.170 · Vite 5 · JavaScript modules

Toybox is a laptop platformer and an editor. Players can open a built-in game, inspect its construction, then change a personal copy. Anything a campaign requires should be available to a maker. Implement a new mechanic once, with editable properties, rules and a way to test it on a blank level.

## Where to start

- [Run and package](#run-and-package) covers local development and offline delivery.
- [Build a level](#build-a-level) walks through coordinates, authoring, saves and locks.
- [Add a part or kit](#add-a-part-or-kit) covers physics, art, behavior and packaging.
- [Protect the controls and camera](#protect-the-controls-and-camera) explains the timing bugs that are easy to reintroduce.
- [Verify the result](#verify-the-result) gives a test sequence and release checks.
- The reference at the end collects the engine contracts, game APIs, route language, front end and school notes. Section numbers restart inside each reference. Earlier planning notes describe the implementation at the time they were written. Use the current guidance here for changes since those notes.

## Run and package

From the folder with package.json, use a recent Node.js version (tested with Node 24).

~~~sh
npm ci
npm run dev
npm run build
node dev/build/offline.mjs dist Toybox-Builder.html
~~~

The development server can load modules that a production build splits. Always test the production output too. The last command embeds the production assets in a single file. Open it in a current desktop Chromium browser with WebGL enabled. Keep a consistent browser profile and location for saves. Export irreplaceable work before moving files or changing browser settings. Local file storage behavior can vary across browsers. The source package excludes installed dependencies. For browser tests install Puppeteer separately, e.g. `npm install --no-save --package-lock=false puppeteer`, and set PUPPETEER_EXECUTABLE_PATH if using an existing compatible Chromium. Use a writable TMPDIR.

Keep the running game offline. Avoid native browser prompts. Use the shell’s own overlays, handle denied storage and quota errors, and keep the current session usable in memory. Never place an edited project under a built-in ID. Testing a migration requires retaining a fixture of the earlier save.

## Build a level

Start with something short enough to test from spawn in both control schemes. In a module under src/games/<game>/ the following creates two platforms, a marked jump and a goal.

~~~js
import { LevelBuilder } from '../_shared/build.js'

export function firstHop() {
  const b = new LevelBuilder('First hop', { killY: -8 })
  b.block('block', 0, 0, 1, 3, 3)
  b.block('block', 0, 8, 1, 3, 3)
  b.start([0, 1, -1])
  b.sign('Press {jump} at the edge.', [-2, 1, 1])
  b.coinArc(0, 2, 1, 0, 6, 1)
  b.goal([0, 1, 9])
  return b.level()
}
~~~

Here +Y is up. A block is two metres across at unit horizontal scale. The helper accepts its top elevation, while add() places the bottom pivot. The two six-metre decks leave a two-metre gap. Walk the edge, fall deliberately, retry and approach the goal from the side. A route that works only at one exact steering angle needs more space or clearer guidance.

1. Give each level, door, entry and persistent collectible a stable ID. Preserve these IDs across revisions. Group rewards by what players can actually reach. Make failed attempts recoverable.
2. Put level data in buildGame and list levels in their worlds. Use the shared builder for parts, groups, dialogues and rules. Keep the content import graph independent of the renderer, editor and kit implementations. Load an existing showcase via the shared showcase helper.
3. Match exits and named entrances in both directions. Define a start and credit condition. Check a fresh save, a partially completed save and an old revision. Verify that repeated clears do not duplicate rewards. The reachability calculation can accumulate possible rewards from accessible levels. It cannot prove that a jump or fight is winnable.
4. Add a route under dev/qa/games/<id>. Start with a short recorded or scripted run. Test in normal unlock order before relying on a replay snapshot. Log shortcuts, forced wins and direct changes to state separately from player-input tests.
5. Check the read-only board, then edit a copy. Ensure a full game, world or level copy has usable internal links. Verify exporting, importing in a clean profile, editing and undoing. Count toybox.game.* when reporting storage.

For a racing series check slot, speed class, grid order, points on retry and trial isolation. RaceOptions.js and the kart race modules separate these choices. A trial must leave cup standings unchanged. Run real opponents through the slowest hairpin and the longest jump before tuning speed classes.

## Add a part or kit

**Part.** Start from an existing definition with the same physical role. Choose a unique stable ID and a short palette label. Declare size, scaling, typed properties with safe defaults, search tags and the actual events and actions it supports. Supply buildMesh, colliders and, for active behavior, create. A guide is a useful example of a deliberately passable active object in src/parts/school_parts.js. A physical platform needs explicit matching contact surfaces. Include the definition in the relevant registry and test palette placement, selection through empty space, duplication, transform, play, serialization and undo.

**Art.** Work from the silhouette at play distance. Give the focus of interaction a distinctive shape and use color consistently for danger, rewards and safe landings. Use original shapes, names and sound. Round edges where the toy material calls for it. Test a side view, overhead view and a crowded scene. Check minimum, maximum and unequal scale. Use world or box UVs, isoUV where appropriate, and the shared shadow treatment. Duplicate coplanar faces flicker. Construct one continuous surface and share boundary samples between adjacent material bands. On a bend, check the inside and outside edges separately.

**Collision.** Drive rendering, collision and hazards from the same local dimensions and transform. Test slope normals, undersides, thin edges, joints and high speed sweeps. An actor blocked by a single stationary slope can have multiple contact normals. That alone cannot establish a crush. Check that a moving surface is actually closing an escape route against another solid before damaging the actor. Verify the opposite case with a real piston against a wall. Repeat with tilted movers, at a respawn and with a passenger. Keep cosmetic foliage, pickups and intentional triggers passable. Check hurt and push behavior for each applicable actor, including walkers on vehicle courses.

**Franchise.** Pick a palette, recognizable construction material and a movement idea. Prefix new part IDs, keep definitions in src/franchises/<id>, and register the pack alongside its peers. Add an editable showcase with safe spawn and a finish. Give enemies distinct behaviors and counterplay. Use the shared registries for themed track pieces, items, cards, templates and suit looks. Avoid importing kit part modules from the franchise entry point. Regenerate manifests through the build. Check both lazy browser loading and eager Node loading. Keep each franchise under 400 KB and initial JS below 1.8 MB.

**Kit.** Put reusable runtime logic in src/kits and part declarations in src/parts. Register level settings, rules vocabulary, HUD, camera profile and victory gate only where needed. Make cleanup symmetric with setup, including listeners, overlays, camera changes and state on retry. Advance gameplay from simulation time and seeded randomness. Respect the build’s eager block markers and chunk mapping. Validate the format before adding extension fields, give older files defaults, and preserve unknown compatible data.

## Protect the controls and camera

Use one shared keyboard state. Losing focus, switching mode, opening a modal or restarting can interrupt a held key before keyup. Clear held state and reject stale repeats until a new press. Reproduce the failure by holding a direction, losing focus, releasing elsewhere, returning and dying. Verify zero movement after respawn, then press that direction again.

Keep one-shot camera actions alive until the render update consumes them. There may be zero, one or several physics steps first. Turn away from Lad’s heading and tap C. Check the signed angle after wrapping at ±π. Test the alternate binding and zoom as well. Through a kart loop follow the road frame, including the inverted crest. Check for a sudden roll reversal, an obstructed view, a cut through the deck and a jump on exit.

Use action tokens in dialogue, signs and prompts. Two directional look actions can share one mouse glyph. Resolve a run of equivalent glyphs once while retaining distinct arrow keys in keyboard mode. Test the actual surface after changing bindings. The controlMode event and askControlMode action let makers respond to a scheme change. Pass --mode keys or --mode hands to supported game harnesses.

A recorded editor guide uses ext.ghosts[name] with dt and world-space pts. Sampling is at 15 Hz for up to two minutes. Death ends capture. Returning to the editor stores the route and guide together so one undo removes both. A manually typed route is relative to its part. Guides have no effect on collisions or race standings.

## Verify the result

Run from the source root. Use --dist dist with browser suites that accept it. Run expensive suites serially on small machines. A single passing level does not establish overall compatibility.

~~~sh
node dev/qa/p3_look.mjs
node dev/qa/fx_input.mjs
node dev/qa/fx_signs.mjs --dist dist
node dev/qa/p3_crush.mjs
node dev/qa/p2_moving.mjs
for fps in 30 60 144; do node dev/qa/p3_kart.mjs --fps "$fps"; done
node dev/qa/p3_kart_max.mjs
node dev/qa/p3_cups.mjs
node dev/qa/p3_series.mjs
node dev/qa/kart.ai.mjs --laps 1
node dev/qa/p3_maker.mjs
node dev/qa/g_authoring.mjs
node dev/qa/g_complete.mjs --game tb-unboxing
node dev/qa/level.compat.mjs
node dev/qa/determinism.lint.mjs
node dev/qa/originality.lint.mjs
node dev/qa/w3_chunks.mjs --dist dist
node dev/qa/bundle.budget.mjs --dist dist
node dev/qa/p3_offline.mjs Toybox-Builder.html shots inspect
~~~

Use the p1 collision, texture, function and shadow checkers to find existing exceptions as well as regressions. A baseline comparison can pass with unresolved defects. Reduce the list only after a repeatable fix. Inspect rendered frames of motion and transitions. Review sign readability, focus order and clipping at 1024, 1280, 1440 and 1920 pixels wide. Test both controls and fresh profiles. Confirm an intentional compatibility difference by reviewing the level first and updating only the named fixture.

Before calling a release ready, run the full serial regression, full campaigns and side goals, multiple independent play and polish passes, a save migration, a clean export/import and a 30-minute session with repeated world changes. Record steps, expected result, observed result, build and remaining failures. Check fun and difficulty separately from technical completion.

---

# Detailed API reference

The following project reference chapters preserve the original contract numbering and historical authoring examples. For the present build the eight shelf entries have implementations. Ghost registration and capture, School stickers, checklist, control-mode rules and board inspection are integrated. Statements in the earlier chapters describing these as pending are historical.


---

# CONTRACTS3.md — Toybox v3 contracts (Wave 0B, synced with Wave 1 and Wave 2 by the integrator)

Source of truth for every Wave 1+ stream. Read with PLAN3.md section 3. CONTRACTS2.md still applies to everything not changed here.
Stubs listed below already exist with their **final signatures** and doc comments; the owning Wave 1 stream replaces the bodies and keeps
the signatures (additions are fine; renames/removals need the integrator). Each stub file's header is the detailed reference; this file
is the overview. Constants live in `src/core/constants.js` (v3 block at the end). Round-trip and hook tests: `node dev/qa/format.test.mjs`.

Ownership after Wave 0 (one owner per file; others request one-line hooks in docs/HOOKS3.md):

| Files | Owner (Wave 1) |
|---|---|
| src/core/{constants,LevelStore,rng}.js, src/play/{World,Entity}.js, src/App.js | integrator (0B wrote them) |
| src/motion/* | 5 Motion |
| src/logic/*, src/play/Signals.js | 6 Rules |
| src/water/*, src/parts/water.js, src/systems/tide.js | 7 Water |
| src/terrain/*, src/gfx/{meshkit,materials,curvekit}.js, src/parts/land*.js | 8 Terrain |
| src/game/*, src/ui/game/*, src/systems/hub.js | 9 Game core |
| src/input/*, src/play/Input.js, src/ui/ControlsPanel.js, src/ui/PauseOverlay.js | 2 Controls |
| src/play/camera/*, src/play/ThirdPersonCamera.js, src/gfx/occluderFade.js | 1 Camera |
| src/play/PlayerController.js, src/play/PlayerModel.js, src/play/player/*, dev/A/movement.* | 3 Feel + moves |
| src/collision/* | 4 Collision |
| src/systems/behaviors.js, src/parts/enemies_{base,ai,more}.js, src/parts/volumes.js | 10 Behaviours |
| src/play/{Actor,GameState,staticBatch}.js, src/gfx/{instancing,actorBatch,particles}.js | 11 Engine services |
| src/ui/hud/menunav.js + the in-play panels migrated to MenuNav | 12 Menus |

Wave 1 and Wave 2 integration: every hook of docs/HOOKS3.md judged sound is native now (see the DONE / DEFERRED marks there). The detailed
reference for each module is its file header; the sections below list what shipped (section 16: the Wave 2 editor, HUD and story APIs).

---

## 1. Level format v3 (`src/core/LevelStore.js`)

`version` stays `1`; old levels load unchanged and gain nothing (no `ext` is added unless one is used).

**Part extensions** are `part.props` keys starting with `$` (`isExtProp(k)`, `PART_EXT_KEYS`):

| Key | Type | Meaning / owner |
|---|---|---|
| `$motion` | object (section 3) | move this part along a path / orbit / bob… — Motion |
| `$group` | string or string[] | names this part belongs to (rules, motion groups) — Rules |
| `$hidden` | bool | starts inactive in play (appears by rule) — World |
| `$pid` | string | persistent id for saves (collected coins stay collected) — Game |
| `$ai` | object (PLAN3 3.3) | enemy behaviour override — Behaviours |
| `$tags` | string[] | free tags (editor filters, rules; group `tag:<t>`) |
| `$path` | object `{pts, nodes, sharp, closed, curve}` | drawn geometry of a `path_track` part (path widget writes it; motion/tracks.js reads it) — Motion |
| `$order` | number | position of a part in an `inOrder` rule sequence — Rules |
| `$lock` | bool | editor only: clicks pass through (not pickable / box-selected; the Layers panel still selects it); Ctrl+L / Ctrl+Shift+L — Editor core |
| `$layer` | string | editor only: custom layer name (Layers panel); otherwise the smart layer from `ed.layerOf(part)` — Editor core |

Any other `$` key is preserved verbatim too (add new ones without a format change; list them here).

**Level extension** `level.ext = { v:3, rules:[], vars:{}, dialogues:{}, cutscenes:{}, camera:{}, kart:{}, battle:{}, home:{} }`
(unknown keys kept). Minified key: `x`.
`level.ext.player = { feel: 'standard'|'floaty'|'weighty'|'tiny'|'custom', custom: {run 5..12, jump 1.5..4, gravity 0.4..1.6, air 0.3..1.5},
moves: { <move>: false, ... }, air: seconds }` (feel.md 7; read by PlayerController; move names `MOVE_NAMES` in src/play/player/states.js:
tripleJump longJump flips spin roll dive groundPound wallKick ledgeGrab climb swimDash twirl). `air` turns on swim.js's air meter (the tide
system then only draws it: one meter). `level.ext.camera.style = 'side2d'` publishes a lane (section 9).
`level.ext.player` also carries the P2 movement options `wallRefresh: true` (a wall kick refills the air spin and the dive rollout: the old
unlimited single-wall climb; absent = once per air time) and `tripleTurn: true` (the jump chain survives a turn-around past 120°; absent = it restarts),
and `coaching: 'on'|'first'|'off'` (Level Settings ▸ Hero moves ▸ Move tips: the HUD's "New move" badges; `first` =
once per save, kept in localStorage `toybox.coachseen.v1`).
`level.ext.editor = { groups: { <name>: { stick, color } }, layers: { <id>: { locked } } }` (editor core: stuck groups select as one; locked layers).
`level.settings.hud = { timer: 'auto'|'up'|'off', hearts: false, counters: false, goals: false }` (absent = default / shown; read by src/ui/Hud.js;
`timer` falls back to `settings.timer`); `level.settings.kits = { <kit>: true }` (kit shelves for a level outside a game; inside a game the kits
live in `game.systems`). localStorage: `toybox.gameeditor.v1` (Game Board state), `toybox.testsave.<gameId>`, `toybox.clipboard.v1` (editor
clipboard across levels), `toybox.motion.v1` (Motion layer prefs).

**Guarantees** (tested): `$` props and `ext` survive `LevelStore.validate` (object or JSON string), `load`, `toJSON` (deep copy),
`addParts`/`clonePart` (deep copy), `minifyLevel`/`unminifyLevel`, share codes, Editor copy/paste/duplicate/stamps (structuredClone +
shallow prop merges), History `AddParts`/`RemoveParts`/`PatchParts`/`ReplaceLevel` undo and redo. Malformed `ext` is dropped with an error.

**Part ids are not stable** (unminify renumbers them, paste re-ids them). Parts refer to each other by **name** only: `$group`,
`path_track` name, channel name, `entry_point` name. Channels are free-form strings (`A`–`H` stay the editor defaults).

API additions:
- `clonePart(p)`, `normalizeExt(ext) -> ext|null`, `ensureExt(level) -> ext` (same object every call, fills missing keys).
- `extProps(part)` / `plainProps(part)`: split `$` props from def props (props panels edit `plainProps`; never strip `$` keys).
- `partGroups(part) -> string[]`; `ensurePids(level, pred(part, def)) -> count` (assigns missing `$pid`s; call via an undoable edit).
- `store.getExt()` (live ext, created on demand), `store.setExt(patch)` (top-level merge, `undefined` deletes, emits `'ext'`). Editor
  code makes ext edits undoable by wrapping them in `ReplaceLevel(before, after)` with `store.toJSON()` snapshots.
- `store.patchParts`: a prop patched to `undefined` is deleted (matches History's behaviour).

## 2. Engine hooks (`src/play/World.js`, `src/play/Entity.js`, `src/core/rng.js`)

**Appear / vanish.** `entity.setActive(on, { fx = true }) -> changed` exists on every registered entity (Entity method; World installs
it on non-Entity objects; impl `world.setEntityActive(e, on, o)`, also `ctx.setActive(e, on, o)`).
- Off: `e.inactive = true`, mesh hidden (un-batched first if statically batched), colliders disabled (previous enabled state remembered),
  `update()` skipped, actor contacts / separation skipped, excluded from `entitiesInRadius`, mover paused. `fx`: `poof` burst + `whoosh`.
- On: restores visibility and colliders (no carry-velocity spike), `fx`: `poof` + `pickup` sound.
- Calls optional `e.onActiveChange(on, ctx)`; emits `ctx.events 'entityActive' {entity, on}`. The player cannot be deactivated.
- Parts with `$hidden` start inactive (no fx), before static batching. `e.isActive` getter = alive and not inactive.
- Do not use `e.inactive` / `e.setActive` / `e.mover` / `e.isActive` for anything else.

**Determinism.**
- `ctx.rng` — `createRng(seed)` from `core/rng.js`: `rng()`, `.int(n)`, `.range(a,b)`, `.chance(p)`, `.pick(arr)`, `.fork(key)`,
  `.reset()`, `.seed`. Seed = `settings.seed ?? hash(level.name)`; rebuilt on restart (same sequence every run). Per-entity streams:
  `ctx.rng.fork(part.props.$pid || part.type + pos)` so adding a part does not reshuffle others. New code must not use `Math.random`
  for gameplay; existing enemy code migrates over time (Behaviours stream).
- `ctx.time` = sum of substep lengths since (re)start; `ctx.tick` = substep counter. Both reset on restart.
  `deps.fixedStep = true` runs exact 1/100 s substeps from an accumulator (replay harness); default keeps the variable split.
- World's activation phases (`_actPh`) are now deterministic (no `Math.random`).

**Service slots** (built in `_buildSystems`, rebuilt on restart, registered as builtin systems so `dispose()` runs):

| Slot | Factory | Phase | Section |
|---|---|---|---|
| `ctx.motion` | `createMotion(ctx)` (motion/Mover.js) | `pre` (before entities) | 3 |
| `ctx.water` | `createWater(ctx)` (water/index.js) | `world` | 5 |
| `ctx.rules` | `createRules(ctx)` (logic/Rules.js) | `post`, pausable | 4 |
| `ctx.save` | `deps.save \|\| createSaveApi()` (game/GameSave.js), kept across restart | — | 7 |
| `ctx.camera.hint/clearHint/hints` | `attachCameraHints(camera, ctx)` (play/camera/CameraRig.js) | — | 9 |

**Build order** (constructor and restart): systems → entities → `_afterBuild`: for each entity with `$motion` → `ctx.motion.attach(e, spec)`
(a static entity is made dynamic first, so it is never batched); `$hidden` → `setActive(false, {fx:false})`; `ctx.rules.compile(level.ext?.rules || [])`;
tide floaters, halos, mutators, static batching, actor batching; finally `ctx.rules.fire('levelStart')`. Entities spawned later
(`ctx.spawn` with `props.$motion` / `props.$hidden`) get the same treatment when registered.

**Entity rule hooks** (optional): `def.emits` (trigger names the part raises), `def.accepts` (action verbs it handles),
`entity.onRuleAction(verb, args, ctx) -> true if handled`. Unhandled `appear`/`vanish`/`toggle` fall back to `setActive`.

`App.playGame(game, opts) -> GameRunner` starts a GameProject; `app.runner.save` is passed to every World as `deps.save`.

**Wave 1 engine additions (native in World now).**
- `ctx.world` query shortcuts (Collision, section 11): `sweepSphere(from, dir, max, r, mask = SOLID, opts)`, `sweepBody(b, dx, dz, d, opts)`,
  `canStand(pos, r, h, opts)`, `overlapSphere(pos, r, mask = ALL, opts)`, `volumesAt(pos, flag, opts)`, `volumesNamed(flag, name, opts)`;
  `ctx.world.collision` is the CollisionWorld.
- `world.sim = installSimServices(world)` (play/GameState.js), called by the World constructor right after `_perf`: scoped deterministic
  `Math.random` inside build / substeps (per entity, keyed by `$pid` / part id / type+pos), replay `sim.record() / stopRecording() / play(rec, {onEnd})
  / playing / replayFrame / mismatch`, `sim.scoped(key, fn)`, `sim.rekey(key)` (`simRekey(ctx, key)`), `sim.perf()` (world._perf gains frame, subs,
  ents / awake / slow / frozen / statics, sys {pre, world, post} ms, entsMs, hot [{type, ms}], batch, inst, draw). Opt out: `settings.realRandom`.
  `stateHash(world)`, `REPLAY_BUTTONS` exported.
- `ctx.blobShadows` (`createBlobShadows(ctx)`, gfx/particles.js; `post` system, only with a scene): soft blob shadows + actor shadow-casting policy.
  `softShadowTexture()` is shared with the hero's disc.
- `restart()` resets `_subN / _actT / _spawnN` (a restarted World steps exactly like a fresh one); `restart()` / `dispose()` set
  `world._rulesTearing` while entities are torn down (Groups ignores those removals).
- `world.input.player / .camera` are set by World (input context follows the hero).
- Collision hooks: `CollisionWorld.onWater(body)` runs after each `moveBody` that reported `body.water` (ctx.water enriches it: zone currents, air,
  liquid, drag, tube normals); a ground collider with `flags.noCarry` does not carry riders (`$motion.carry:false`).
- `staticBatch` never batches defs with `camThin: true` (they must stay separate for occluderFade).
- Hud: `hud.attach(ctx, {..., noWinCard})`; the win card is also skipped whenever `ctx.gameInfo` is set (GameRunner owns the level-clear card).

## 3. Motion (`src/motion/Path.js`, `Mover.js`, `tracks.js`; parts in `src/parts/motion_parts.js`) — Motion stream

- `makePath({pts, closed, curve:'line'|'smooth'|'round', radius, nodes:[{wait, speedMul, signal, name}], sharp:[i]})` → `{length, closed, curve, pts,
  nodes, nodeS[], at(s,out), tangentAt(s,out), curvatureAt(s), nearest(p) -> {s, dist, point}, segmentAt(s), sample(step=0.5), bounds(), wrap(s)}`;
  arc-length parameterised, world metres, pure.
- `$motion = { kind:'path'|'line'|'orbit'|'spin'|'bob'|'swing'|'wave'|'pivot', pts? (local, unrotated), track?:'<path_track name>', offset?, closed?,
  curve?, radius?, nodes?, mode:'loop'|'pingpong'|'once'|'onSignal', speed (m/s; pivot deg/s) | period (s), pause?, axis?, amp?, arc?, center?, pivot?,
  angle?, time?, length?, wavelength?, dir?, ease, phase (0..1), delay, sync?, orient:'keep'|'follow'|'bank', yawOffset?, channel?, invert?,
  startOn?:'touch'|'rule', carry:true, rigid?: true|'<group>', rail?:'ground'|'fly', leash?, think? }`. `normalizeMotion(spec)` fills defaults;
  `KINDS` (= `MOTION_KINDS`, which now includes `'pivot'`).
- `attachMover(entity, spec, ctx) -> Mover {entity, spec, group[], playing, s, clock, dir, speedK, cycle, vel, done, rail, followers, update(dt), start,
  stop, reverse, setSpeed(k), reset, dispose, sample(t)}`. Moves only via `entity.setPose(pos, yaw)` relative to the attach-time pose; phase from
  `ctx.time` (deterministic, resyncs on restart).
- `ctx.motion = { attach(entity, spec?), get(entity), start/stop/reverse/reset(g), setSpeed(g, k) -> count (g = $group, '#type', entity, Mover; ''/null = all),
  movers, byGroup(g), track(name) -> Path|null, trackNames(), sample(spec, t, base), update(dt), dispose() }`. Sets `entity.mover`.
- `path_track` part (named shared path, `$path` geometry, `distribute:N` evenly phased riders); `legacyMotion(part)` adapts moving_platform /
  elevator / signal_platform props; `samplePose(spec, t, base, opts)` for editor previews; `EASES`.
- Events: node arrival -> `ctx.signals.pulse(node.signal)`, `ctx.rules.fire('moverArrived', {group, groups, entity, node, name, end, mover})` and
  `ctx.events 'moverArrived'` (path ends, waits, named / signalling nodes). Rule verbs motionStart / motionStop / motionReverse / setSpeed reach movers.

## 4. Rules (`src/logic/Groups.js`, `Rules.js`, `actions.js`, `vocab.js`, `overlay.js`) — Rules stream

- `createGroups(ctx)` → `{rebuild, get(name), names(), count, alive, present, collected, got, defeated, broken, markCollected / markDefeated / markBroken /
  markGone(e, kind), isGone(e), forEach, has(e, name), namesOf(e), add, remove, drop, onChange(fn) -> off, ignoreRemovals, dispose}`. Group names:
  `$group` entries, auto `'#<type>'`, `'tag:<t>'` ($tags), `'cat:<category>'`, and `props.name` of defs with `nameIsGroup`.
- Rule JSON: `{ id, name, when:{on, group?, n?, channel?, zone?, who?, var?, op?, value?, every?, start?, flag?, item?, by?, for? (s, stoodOn), at?, id?,
  how?, branch?, power?, lost?, name?, dist?}, if?:[…conditions, each may add not:true], any?, then:[{do, group?|target?, channel?, value?, delay?, for?,
  show? (micro-cutscene to the target, action runs after 0.9 s), fx?, text?, n?}], else?:[…], once?, eachOnce? (once per entity), enabled:true }`.
  `once` defaults by trigger (`defaultOnce(on)` / `REPEATS` in vocab.js: switch / timer / zone / channel / var style triggers repeat, reward style fire once).
  Special targets `'@self'`, `'@hero'`, `'@owner'` (part-contributed rules: `entity.partRules(ctx) -> Rule[]` or `ctx.rules.add(rule, owner)`).
- Vocabulary: `RULE_TRIGGERS` / `RULE_ACTIONS` in constants now include the P2 additions (`EXTRA_TRIGGERS`: heroHurt, heroDown, delivered, enemyEnters,
  inOrder, allAtOnce, powerChanged, timeOfDay, seen, timerEnd, varChanged, moveUsed; `EXTRA_ACTIONS`: setBehaviour, setSpeed, setProp, shake, sound,
  timerShow, timerStop, objective, lock, unlock, gravity, stopRule, runRule, drain, heal, toast, knack). `ALL_TRIGGERS` / `ALL_ACTIONS` (vocab.js) are the
  same lists. `moveUsed` (`when.value` = move name) listens to `ctx.events 'playerMove'`; `knack {value: move, on}` -> `ctx.player.setMove`.
- Editor-facing: `TRIGGERS[on] = {fam, label, slots}`, `describeRule / describeTrigger / describeAction / describeCondition / autoTitle`, `OP_WORDS`, `compare`.
- `ctx.rules = { compile(rules) -> {ok, errors, warnings}, fire(trigger, payload), run(action, src?), test(ruleId), vars {get, set, add, all, spec, names},
  flags {get, set, all}, inventory {get, add, all}, groups, debugLog[], onLog(fn), rules[], add(rule, owner?), remove(id), get(id), setEnabled, runRule,
  reset, startTimer / stopTimer / timer, timers, explain(id), describe(rule), stats, time, limits, update(dt), frameUpdate(dt), dispose() }`.
  `vars` seeded from `level.ext.vars` (number or `{value, min, max, keep, saved, hud}`). Limits `RULE_LIMITS = {actionsPerFrame: 64, cascadeDepth: 8}`.
- Entity side: `def.emits`, `def.accepts`, `entity.onRuleAction(verb, args, ctx) -> true if handled`; unhandled appear / vanish / toggle fall back to
  `setActive`. Automatic detection (collected / defeated / broken / hit / stoodOn / enter / leave / talkedTo / checkpoint / objective / powerup / hurt /
  died / channels / vars) needs no part code. The camera Glance (`cameraHint`) goes through `ctx.camera.glance` (section 9).

## 5. Water (`src/water/*`, `src/parts/water.js`, `src/systems/tide.js`) — Water stream

- Collider flags: `{solid:false, water:true, waterMode:'pool'|'blob', current?:[vx,vy,vz] (local), shape3, liquid?, drag?}`.
  `waterCollider({shape:'box'|'cylinder'|'sphere'|'capsule'|'poly'|'tube', size, radius, radii, length, axis, poly, pts, closed, flowAlong, mode, current,
  offset, liquid}) -> desc | desc[]` (tubes = sphere chains; `liquid:'lava'` = hazard volume).
- `body.water` (Collision fills, `ctx.water` enriches through `col.onWater`) = `{surfaceY, depth, bottomY, collider, mode, inside, frac, exitNormal, vel,
  current, air, liquid, drag, body, dist?}`.
- `sampleWater(ctx, pos, out?, {above, below}) -> {inWater, mode, surfaceY, depth, bottomY, inside, dist, exitNormal, vel, current, air, liquid, drag,
  collider, body} | null`; `underwaterTint(ctx, cameraPos) -> 0..1`.
- `ctx.water = { sample, bodies, zones, add, remove, addZone(z) -> off, find(name), setLevel(name|null, y, seconds?), drain, fill, mark(name, markName, s),
  action(args) (rule waterLevel / drain: value = relative m | mark | 'drain' | 'fill' | '+2' | 'next', or y absolute), tint, update, frameUpdate, dispose }`.
- Parts: water (box), water_round, water_blob, water_tube, water_poly, water_sea, current, whirl, bubble_stream, waterfall; all accept `$motion`.
  WaterBody keeps its own last pose in `_wlp` (World's `_lp` stays the collider-velocity source). Presets / brushes: src/water/presets.js, body.js.
- Player: swim.js applies `water.current / vel` itself (`player.handlesWaterFlow = true`).

## 6. Terrain (`src/terrain/*`, `src/gfx/{meshkit,materials,curvekit}.js`) — Terrain stream

- `boxUV(geo, scale, metresPerTile, {mode:'box'|'cyl'|'top', offset, threshold})` world-space UVs (in place), `repeatAlong(builder(i, s, n), length, pitch)`,
  `kit.boxUV`, `kit.tiledBox(w, h, d, mat, {scale})`, `kit.repeatAlong`, `kit.decal(material)` (images that scale with the part; gallery.scale skips them).
- One scale-limit source: `scaleLimitsOf(def)` (`def.scaleLimits ?? [0.25, 64]`), `clampScale(def, scale)` — the editor gizmo and the props panel both use
  them now. `propRange(spec) -> {soft, hard}`, `clampProp(spec, v)`: number props may carry `soft:[min,max]` (slider) and `hard:[min,max]` (typed);
  the props panel slider uses soft, typed values clamp to hard.
- Budgets: `triangleCount(obj)`, `checkBudget(n)`, `segmentsFor(length, step, trisPerSeg, budget)` (`TRI_BUDGET` 20k warn / 60k stop per part).
- `terrain_patch` (`encodeHeights` / `decodeHeights`, heightfield.js: brushes, `createSculpt(props).apply({...}).toProps()`), `terrain_poly`
  (`props.poly`, poly.js: `polyArea`, `polyContains`, clean / round / inset / triangulate), `terrain_ribbon` (`props.pts`, `props.nodes [{w, bank, roll}]`,
  ribbon.js), shapes pack src/terrain/shapes.js. Data props live on `part.props` (LevelStore keeps them).

## 7. Game layer (`src/game/*`, `src/ui/game/*`, `src/systems/hub.js`) — Game-core stream

- **GameProject** `{format:'toybox-game', v:1, id, title, author, cover, titleScreen:{bg, logo, sub, style, color, color2, music, particles, pressStart, prompt},
  worlds:[{id, name, hub, levels[], select:'hub'|'map'|'list'|'order', color, chain, map}], levels:{[id]:{name, min}}, start, unlocks:[{target,
  needs:{stars, flag, cleared, world, got, worldStars}}], systems:{rpg, battle, cards, home, kart, challenge}, story:{dialogues, cutscenes, intro, outro},
  credits, options:{lives, onFinish, savesWhen}, collectibles, saveSlots}`. API: `emptyGame, validateGame -> {ok, errors, game}, getLevel, putLevel, listGames,
  loadGame, saveGame, deleteGame, exportGameCode / importGameCode` + `makeGame, levelIds, allLevelIds, worldOf, findWorld, isHub, levelStats, gameTotals,
  needsMet, describeNeeds, isUnlocked, lockReason, startTarget, nextLevel, finaleLevel, completion, gameDoctor`, `STAR_TYPES`.
- **GameSave** `toybox.save.<gameId>.<slot>` = `{v, flags, vars, stars, got, cleared, inventory, party, cards, home, stats, playtime, at, finished, created,
  savedAt}`. `saveKey, emptySave, migrateSave, readSave, writeSave, deleteSave, listSaves, copySave, deleteAllSaves`; `createSaveApi({gameId, slot, data})`
  = `ctx.save` (`active, getFlag/setFlag, getVar/setVar/addVar, isGot/markGot, stars/addStar/setStars, clear/isCleared, commit, reset, gotCount, record, best,
  give/take/count, addPlaytime, setAt, stat/bumpStat, onChange`). Outside a game `active === false`, nothing written.
- **GameRunner** `new GameRunner(app, game, {slot, onExit, skipTitle, from, unlockAll})`: `boot, fileSelect, start(slot, {fresh}), travelTo(target, o),
  levelCleared({levelId, stars, time, coins}), isUnlocked(id), credits, exit, dispose, save, showMap, quitToTitle, leaveLevel, exitLabel, levelExists,
  levelFor, doorInfo, attachWorld(world), tick(dt), phase, menuOpen`. `parseLinkTarget('game:<levelId>#<entrance>')`. Every part with `$pid` is persistent
  (collected ones come back as ghosts). `ctx.gameInfo = {runner, game, levelId, worldId, isHub, systems}`.
- App: `App.showBackdrop(level)`, `App.travel(level, {game:true})` (level not put into the editor), `enterPlay` / `travel` await `registry.ensureFor`.
- Parts: `entry_point`, `progress_door`, `bonus_star` (`def.persistId`: the editor gives each placed copy its own `$pid` inside the undoable add),
  `star_gate`. Editor: `editor.setEditingGame(game)` -> `hub.setEditingGame` (Level Door / Link pickers list the game's levels).
- Dialogue trees `ext.dialogues[name] = {nodes:[{id, say, who, choices:[{label, goto, if, set}], goto, do}]}` (legacy `'|'` text still parses; key tokens
  like `{cast}` / `{action}` in NPC lines and signpost text are expanded to the bound key, see section 8); cutscenes `ext.cutscenes[name] = {tracks:[…]}`.
- **Wave 5 amendments (W5a-INFRA, V3_WAVE5 1.1 / 1.4)**:
  - Built-in games: `src/games/index.js` (app chunk, < 6 KB) `BUILTIN_GAMES, listBuiltinGames, builtinEntry, isBuiltin, loadBuiltinGame(id) -> Promise<GameProject>,
    peekBuiltinGame, gameProgress(id, game?), makeEditCopy`. A built-in game is plain GameProject data (`game.builtin = true`, never saved: `saveGame` returns false);
    editing goes through `makeEditCopy(game, {scope:'game'|'world'|'level', id, title})` (src/game/copy.js; fresh id, `copyOf`, caller saves). Engine code never
    tests a built-in id. `gameProgress` lives in src/game/progress.js.
  - Storage (I2): one key per game `toybox.game.<id>` (`GAME_KEY_PREFIX`) + index `toybox.games.v1` = `{[id]: {title, author, savedAt, levels, bytes}}`; the pre-I2
    index (`{[id]: {game, ...}}`) migrates on first read. `gameBytes(game)`, `storageLeft()`, `canStore(game)`, `STORAGE_QUOTA_BYTES`.
  - GameProject additions: KITS + `quest`; `needs.have: {kind, n}` (I3); `levels[id].blurb` (<= 240 chars) and `levels[id].medals: {gold, silver, bronze}` seconds (I5);
    `options.assist: {extraHearts 0..5, slowClock, skipAfter 0..20}` (I6, what the game offers; absent = none); `rev` (int, bump when a release renames $pids).
    API + `setDefLookup(getDef), kindOf(part), gotByKind(save, levelId?), collectibleOf(game, kind), reconcileSave(game, data)`; `levelStats` adds `starList
    [{pid, label, hidden}], kinds {[kind]: pids}, blurb, medals`. A part counts toward kind K by prop `$kind: 'K'` (Game Board "Counts as") or `def.collectible: 'K'`.
  - GameSave additions: `kinds {[kind]: {[level]: pids}}, fails {[level]: n}, skipped {[level]: true}, assist {on}` (migrateSave defaults them; older saves load);
    `markGot(lvl, pid, kind?)`, `gotBy(kind, lvl?)`, `fail(lvl)`, `fails(lvl)`, `skip(lvl)`, `isSkipped(lvl)`, `assistOn()`, `setAssist(on)`.
  - GameRunner additions: `kindTotals()`, `assistOffer()`, `assistOn()`, `setAssist(on)`, `canSkip(id?)`, `skipLevel(id?)`; `start` reconciles a save whose `rev`
    differs; doorInfo / map nodes carry `starList, kinds, blurb, medals, best, skipped` (a hidden star not yet got shows as '???'); `levelCleared` awards a medal
    (`save.data.medals[level]`) from `medals`; `slowClock` scales a level time limit x1.5; extra hearts on attach; deaths -> `save.fail`. Credits open with a
    stats page (I7: playtime, deaths, kinds, favourite move, clears) before the roll.
  - Editor (I10): maker notes `level.ext.editor.notes = [{id, at:[x,y,z], text, title?}]` (src/editor/game/notes.js: `installNotes, notesOf, addNote, updateNote,
    removeNote, setNotesVisible`; command `note.add`, selection action `note`, panel `notes`); never shown in play. Game Board: "Mission card..." (blurb / medals),
    selection action `collectKind` ("Counts as"). I13: `toybox.collection.v1` `unlockAll` defaults to true (only an explicit false brings tier locks back).
  - Determinism (I12): sim code draws randomness from `ctx.rng` (forks per entity: enemies `this.rng`, logic parts `this.rand()`) and time from `ctx.time`;
    `hurtPlayer` throttles on `ctx.time`. `dev/qa/determinism.lint.mjs` fails on new `Math.random` / `performance.now` / `Date.now` in sim paths (legacy hits frozen in
    dev/qa/determinism.baseline.json; opt out per line with `// determinism-ok: <reason>`).

## 8. Controls (`src/input/*`, `src/play/Input.js`, `src/ui/ControlsPanel.js`) — Controls stream

- **Bindings**: contexts `global, foot, vehicle, swim, climb, menu, editor`; schemes Keys+Mouse and Two Hands live together (`'auto'`), slots a / b / m.
  `createBindings({scheme, thPreset, profile, binds, opts, overrides, sens})` → `{profile, scheme, thPreset, mouseLook, codesFor(action, ctx), actionsFor(code, ctx),
  slots, isDefault, check, assign(action, code, {context, slot, mode}), bind, unbind, clear, resetAction, resetContext, reset, conflicts(ctx?), setScheme,
  setPreset, setProfile, opts, setOpt, sens {mouse, keyLook, invertX, invertY}, describe(action, ctx), actionsIn(ctx), toJSON, save, onChange}`;
  `loadBindings()`, `getBindings()` (shared, autosaves `toybox.controls.v1`). Interact (`action`) and `attack` are separate (LMB = attack only).
  Default map: cast F (two hands `,`), interact E / Enter, swap Q, recentre C, `drop` unbound; vehicle `trick` (F), `lookBack`.
- **Input** facade fields: v2 fields plus `lookMouse {dx,dy}`, `lookKeys {x, y, heldX, heldY, yawRate, pitchRate}`, `lookPad`, `recentre tiptoe trick lookBack
  zoomIn zoomOut`, `zoomStep`, `family`, `context`, `bindings`, `foldKeys`, `instantRetry`, `player`, `camera`; `snapshot() / feed(frame)`, `simulateKey/Mouse/Wheel`.
- **MenuNav**: `createKeyState(target, {capture})`; `createMenuNav({keys, delay: 0.32, repeat: 0.11, accel, bindings, items, columns, wrap, index, onMove, onConfirm,
  onBack, onTab, onAlt, onPage, onPick, auto})` → `update(dt) -> {dx, dy, rx, ry, confirm, back, tabPrev, tabNext, alt1, alt2, pagePrev, pageNext, pick, shift,
  moved, repeat, index}` once per RENDER frame; `index, setItems, focus, open, close({swallow}), reset, isOpen, dispose, attach(rootEl, {selector, grid}), hints()`.
  In-play panels use `src/ui/hud/menunav.js` (`panelNav`, `domNav(root, {selector, onBack, onTab, onEnterText, start, id})`, `hintHTML`, `frameHook`, `step`).
  Race / match results cards use `domNav` too.
- **uiStack** (`src/input/uiStack.js`): the one modal stack. A panel that opens pushes a modal (panelNav / domNav / navLoop do it for you): pointer modals free the mouse and show the cursor, block = neutral play input, pause = world not simulated; Esc goes to the top modal only and pauses only when nothing is open; the pointer comes back when the last modal closes (or a 'Click to resume' chip when the browser refuses an Esc press). Never call `document.exitPointerLock` / `requestPointerLock` from a panel.
- **glyphs**: `keyLabel(code)`, `glyph(action, {context, bindings, family})`, `glyphInfo`, `glyphHTML(action, {form, size, context})`, `codeHTML(code)`,
  `glyphText(template, {html})` (`'{action} Talk'`, `'{vehicle:action} Get out'`), `hintBar`, `setGlyphBindings`, `getFamily / setFamily`, `onGlyphChange`.
  Every HUD prompt uses these (HUD cheat sheet, ride / gear hints, signposts, NPC lines).
- `openControls({root, tab, onClose, bindings})` (pause card and title screen), `controlsOpen()`.

## 9. Camera (`src/play/camera/*`, `src/play/ThirdPersonCamera.js`, `src/gfx/occluderFade.js`) — Camera stream

- `ThirdPersonCamera` facade (same API: `yaw, pitch, update(dt, input), shake, snapBehind, setMode, mode, activeMode, aimRay, dispose, camera`) plus
  `inputYaw, recentre(), setPreset(name|0..2), glance(target, {seconds, blend, freeze}) -> bool, hint(spec) -> id / clearHint(id) / hints() / topHint(),
  options / settings / setOption(k, v) (toybox.camera.v1), lane, rig`.
- `new CameraRig(camera, ctx, opts)`: `update, snapBehind, recentre, setPreset, setMode(CAMERA_MODES, opts), pushHint(h) -> id, popHint(id, blend), hints(),
  glance, settings {align, zoom, invertX, invertY, sens, keySens, keyStyle, fov, shake, fallLook}, saveSettings(patch), shake, dispose, yaw, pitch, inputYaw,
  activeMode, manualT, stats {rays, ms}, fade (occluderFade: `isFaded(e)`, `count`, `clear`)`. `attachCameraHints` is a no-op with the facade.
- Hints: `{mode:'hintYaw'|'fixed'|'rail'|'side2d'|'topdown'|'lookAt'|'zoom'|'tower', priority, blend, yaw, pitch, dist, fov, pos, target, track, lane,
  allowManual, source}`; `cam_volume` part. side2d publishes `camera.lane = {mode:'line'|'path', axisYaw, origin}`: PlayerController projects the wish onto
  the lane axis and eases the hero back onto the line.
- Frames by `player.stateClass` / `player.climb`; reads `input.lookMouse / lookKeys / lookPad / zoomStep / recentre` and sets `input.foldKeys = false`.
  Cutscene hand-off: `director.stop()` leaves the blend to the rig when `ctx.camera.rig` exists. `def.camThin` decor is dither-faded in the shader (occluderFade), batched like other statics.

## 10. Other v3 constants (`src/core/constants.js`)

`AI_MODES`, `AI_AGGRO`, `AI_FACING` (3.3); `WATER_MODES`, `WATER_SHAPES`; `DEFAULT_SCALE_LIMITS`, `TRI_BUDGET`; `CLIMB_KINDS`
(collider `desc.climb`, 3.6); `CAMERA_MODES`, `CAMERA_HINT_MODES`; `INPUT_CONTEXTS`, `CONTROL_PROFILES`; `MOTION_*`, `PATH_CURVES`;
`RULE_*`; `STORAGE_KEYS {games, savePrefix, controls, camera}`. All localStorage access is wrapped in try/catch with memory fallbacks.

## 11. Collision (`src/collision/*`) — Collision stream (V1-04)

Headless (three.js `Vector3` only); tests `node dev/A/collision.test.mjs`. All descs are local, bottom-centre origin, unscaled; owner
`pos/yaw/scale` place them (x/z scale stretch the footprint, y the height). `ctx.world.collision` is the `CollisionWorld`.

**Shapes** (`ColliderDesc.shape`; builders in `shapes.js`). Every shape is a Y-rotated prism (footprint + base + top/bottom height), so the
character mover has one path; round shapes also have exact 3D distances.

| shape | desc fields | builders | notes |
|---|---|---|---|
| `box` | `half:[hx,hz], h` | `box`, `boxVolume`, `sensor`, `waterVolume` | |
| `cyl` (`cylinder`) | `radius, h` | `cyl`, `cylVolume`, `sensorCyl` | radius × max(sx, sz) |
| `surface` | `half, h, top(u,v), bottom?(u,v)` | `surface`, `ramp`, `hill`, `quarterPipe`, `arcBridge` | height-field top (heightfield patches use this) |
| `poly` | `poly:[[x,z],…], h` | `poly` (solid), `polyVolume` | extruded polygon, flat top; any winding, concave OK (even-odd); repeated / collinear points dropped; degenerate → box over its bounds |
| `sphere` | `radius` or `radii:[rx,ry,rz]` | `sphere`, `sphereVolume` | ellipsoid resting on the base (centre y0 + ry); non-uniform scale = ellipsoid |
| `capsule` | `radius, length` (tip to tip), `axis:'y'\|'x'\|'z'` | `capsule`, `capsuleVolume` | vertical pill or horizontal tube along local x / z |

`volume({shape:'box'|'cylinder'|'sphere'|'capsule'|'poly', size:[w,h,d], radius?, radii?, length?, axis?, poly?, offset?}, flags)` builds any
non-solid volume (`solid:false`); Water's `waterCollider` should return these descs. `climbVolume(kind, w, h, d, offset, flags)`: pole / rope →
cylinder (`camIgnore`), ladder / net / bars → thin box with `climbDir:[0,1]` (+Z face). Solid sphere / capsule work (height-field path, approximate
side resolution); intended use is non-solid volumes. Solid poly prisms resolve sides exactly (nearest edge, outward normal, 4 relaxation passes;
fuzz-tested on rotated / scaled concave stars: ≤ 2 cm penetration).

**Flags** (`desc.flags`, copied to `collider.flags`, mutable at runtime). Existing: `solid, oneWay, sensor, water, hazard, ice, conveyor, bouncy, tag`. New:

| flag | meaning |
|---|---|
| `waterMode: 'pool'\|'blob'` | pool: flat surface swim (exit up); blob: closed body, free 3D swim (exit along the nearest surface normal) |
| `current: [vx,vy,vz]` | flow, m/s in the part's local frame (rotates with yaw) → `water.current` (world) |
| `vel: [vx,vy,vz]` | extra local velocity of the volume's material, added to its mover velocity (`velocityAt`) |
| `trigger: '<name>'` | rule zone (enter / leave via `body.entered/left`, `volumesAt(pos,'trigger')`) |
| `territory: '<name>'` | enemy roaming zone (`volumesNamed('territory', name)`, then `c.containsPoint(x,y,z)`) |
| `cam: {…}` | cam_volume spec carried on a non-solid volume (`volumesAt(pos,'cam')`) |
| `climb: 'ladder'\|'net'\|'pole'\|'bars'\|'rope'`, `climbDir?: [x,z]` | climbable (solid wall or non-solid grab volume); climbDir = local facing of the climb side |
| `slick`, `grip` | wall-kick surface (no slide / no kick; long stick) — read `body.wallCollider.flags` |
| `camIgnore` | camera probes pass through (`{camera:true}` queries also skip `oneWay` and water) |

Mask: `trigger/territory/cam` and non-solid `climb` volumes count as `MASK.SENSOR`; `water` → `MASK.WATER`.

**Collider** (`Collider.js`): `shape, k, round, curvedTop, curvedBot, minX..maxY, vel, angVel, pivot, flags`, `contains(x,z)`, `containsPoint(x,y,z)`,
`sdf(x,y,z)` (signed distance, negative inside; exact for box / cyl / poly / circular sphere / capsule, conservative for ellipsoids and height-field
tops), `outwardNormal(x,y,z,out)`, `velocityAt(x,z,out)` (mover linear + spin about pivot + `flags.vel`), `currentWorld(out)`, `worldTop/worldBottom/normalAt`,
`footprintSD(lx,lz,out)`, `raycast(...)` (analytic for box / cyl / poly / sphere, marched for surfaces and capsules). `cleanPoly(pts)` exported.

**moveBody(body, dt)** additions (all existing outputs unchanged):
- `body.height` may change between calls (crouch / crawl capsule); check `canStand` before growing it.
- `body.water = {surfaceY, depth, collider, bottomY, mode, inside (whole body submerged), frac (wet fraction 0..1), exitNormal {x,y,z}, vel {x,y,z}
  (volume velocity: mover + spin + flags.vel), current {x,y,z} (world)}` or `null`. Reported when the body axis is within r/2 of the footprint and the water
  column reaches the lower half of the body (a head poking into a floating pool / blob from below is not swimming). Highest surface wins.
- Round volumes (sphere / capsule) overlap by exact distance from the body axis; prisms by footprint + top/bottom.
- `body.entered[]` / `body.left[]`: non-solid colliders that started / stopped overlapping this move (trigger enter / leave).
- `body.climb = {collider, kind, normal (Vector3, horizontal, out of the climbable toward the body), vel (surface velocity)}` or `null`: a climb-flagged
  wall touched this move, else an overlapped climb volume. Pooled per body (copy to keep).

**Queries** (`CollisionWorld`; `opts.ignore` = owner | Set of owners | collider, `opts.camera` = skip camIgnore / oneWay / water, `opts.filter(c)`):
- `sweepSphere(from, dir, max, r = 0.3, mask = MASK.SOLID, opts) -> {dist, point (centre at contact), contact, normal, collider, startOverlap} | null`.
  Sphere-traced on exact distances (≈2 µs per cast). A collider the start sphere already overlaps stops it only when going deeper; a start centre
  inside a collider ignores it; one-way skipped unless `opts.oneWay`. Camera back-cast (exit point of an occluder) = the same call from the camera toward the focus.
- `sweepBody(body, dirX, dirZ, dist, opts) -> {dist, point, normal, collider} | null`: horizontal sweep of a standing cylinder (roll / dash bonk).
  Walkable steps and one-way platforms do not count; a wall already touched counts (dist 0) only when moving into it.
- `canStand(pos, r, h, opts) -> bool`, `standBlocker(pos, r, h, opts) -> collider | null` (ignores the ground under the feet).
- `overlapSphere(pos, r, mask, opts) -> collider[]`; `overlapCylinder` now exact on round volumes.
- `volumesAt(pos, flag?, opts) -> collider[]` (non-solid volumes containing the point, or those with a truthy `flags[flag]`);
  `volumesNamed(flag, name, {enabledOnly}) -> collider[]` (scans all colliders: cache it).
- `waterAt(pos, above = 1)` returns the same record as `body.water` (point: `inside` = point submerged).
- `raycast(o, dir, max, mask, opts)` accepts `opts.camera` / `opts.filter` / a collider in `opts.ignore`.
- `stats() -> {colliders, fine, coarse, huge, fineCells, coarseCells}`.

**Spatial hash.** Fine 4 m cells (≤ 256 cells per collider), coarse 64 m cells (≤ 256, i.e. up to ~1 km: scale-64 terrain), else a huge list
(level-wide seas, unlimited water). `refresh` moves colliders between levels as they scale. Unbounded / NaN queries return every enabled collider
(never silently empty). Verified against brute force on 400 random rects with 2,000 small + 64 scale-64 + huge colliders.

**World facades** (native since the Wave 1 integration): `ctx.world.sweepSphere / sweepBody / canStand / overlapSphere / volumesAt / volumesNamed`.
**Hooks**: `col.onWater(body)` (after moveBody when `body.water`, before `onMoveBody`); `flags.noCarry` on a ground collider disables rider carry.

## 12. Behaviours (`src/systems/behaviors.js`, `src/parts/enemies_base.js`, `src/parts/volumes.js`) — Behaviours stream

- `$ai = {mode: AI_MODES, aggro: AI_AGGRO, facing: AI_FACING, zone, leash, speed, pause, period, phase, delay, range, pts, track, closed, repeat, radius, dir,
  arc, sight, act, dist, height, hops, ledge, fly, sync:'time'|'beat', beats, warn, onExit, channel, origin, center}` for every EnemyBase enemy. Clockwork
  patterns are a pure function of `ctx.time` (no RNG).
- `normalizeAI, isClockwork, attachBehavior(enemy, spec, ctx) -> Behavior {spec, mode, kinematic, update, afterPhysics, allowTarget, onRuleAction, clock, zone,
  dispose}`, `Clock`, territories (`registerTerritory, unregisterTerritory, findTerritory, territoryAt, territories`), preview helpers (`buildTimeline,
  evalTimeline, previewPoints(part, def), aiGizmo(part)` — EditorScene adds the aiGizmo to any part with `$ai`).
- Parts: `territory`, `formation`; the 16 clockwork course enemies (`CLOCKWORK_DEFS`, enemies_more.js) are listed in src/parts/enemies.js.
- Enemy code randomness: `rand()` / `rnd(a, b)` from enemies_base.js (per-enemy seeded stream).

## 13. Player (`src/play/PlayerController.js`, `src/play/player/*`) — Feel stream

- Public: `stateClass ('ground'|'air'|'wall'|'ledge'|'climb'|'swim'|'vehicle'|'held'|'dead')`, `isClimbing`, `isSpinning`, `isDiving` (also roll / swim
  dash), `climb {kind, normal}`, `water {mode, depth, surfaceY}|null`, `swimSub ('surface'|'under'|'blob')`, `lowered`, `airLeft / airMax`, `moveEnabled(name)`,
  `setMove(name, on)`, `refillAir(s)`, `handlesWaterFlow`; events `playerMove {name}`, `playerKnack {name, on}` (HUD shows a "New move" toast),
  `playerClimb {kind, on}`, `playerAir {seconds, max}`; hit kinds `'spin'`, `'roll'`, `'dash'`. `T0`, `derive(tuning)` exported (Jump Ruler).
- Climbing (states ladder / pole / hang / rope, `climb` collider flag or climb volumes), swimming (pool / blob), side2d lane constraint (section 9).

## 14. Engine services (`src/gfx/instancing.js`, `actorBatch.js`, `particles.js`, `src/play/staticBatch.js`, `GameState.js`) — Engine services stream

- Instancing: `InstanceSet(template, {capacity, castShadow, name, merge})` with `add / setTransform / setMatrix / setVisible / setColor / remove / bind(id, node) /
  unbind / dispose`, `acquireInstanceSet / releaseInstanceSet`, `bindInstance(host, key, build, node, opts)`, `spinProxy(ctx, key, build, opts)` (instanced
  collectibles: coins, keys, hearts).
- Actor batcher rig mode (animated multi-mesh entities), static batch shadow policy (unlit glows never cast), sim services and blob shadows (section 2).

## 15. Editor hooks shipped by the integration

- Scale: gizmo and props panel both clamp to `scaleLimitsOf(def)` (default 64); the panel slider covers [min, 8] and typed values go up to the limit.
- Lazy chunks (0C): Editor listens to `registry.onLoaded` (re-meshes stub parts, redraws the palette), `Palette.setFrFilter` / `requestThumb` call
  `registry.ensure`, `makeThumbnail` never caches a stub def (`forgetThumbnails(ids)` exported); src/main.js only prefetches on store `reset`.
- Title screen has a Controls link (`openControls`).
- Wave 2: Editor.js imports every Wave 2 editor module (wireTool, rulesPanel, volumeTool, behaviorPanel, cameraPanel, DialogueEditor,
  CutsceneEditor; motionTool + motionPanel; Brushes -> terrainPanel + tools; LevelSettings -> GameBoard). Nothing in play code (logic/overlay.js,
  systems/director.js) side-loads editor modules any more; node tests that want a tool registered import its module.

## 16. Editor, HUD and story APIs shipped in Wave 2

Editor (`src/editor/Editor.js`, V2-01 core; see its header for the full list):
- Groups (Ctrl+G / Ctrl+Shift+G, stuck groups, enter / leave), smart + custom layers (`layerOf`, Outliner panel `outliner`, Ctrl+O), lock / hide /
  isolate / show all, Preview clock `ed.preview {on, playing, t, speed, triggered, beats, len}` with `setPreview / togglePreview (Space tap) /
  scrubPreview / stepPreview / resetPreview / setPreviewSpeed`, multi-part Size box (`canScaleSelection`, `scaleSelectionBy(k)`,
  `mirrorSelection('x'|'z')`), group-aware clipboard (+ `copySettings / pasteSettings`), `ensurePids`, `playFromHere`, `setEditingGame(game)`.
- Per-frame layers driven natively: `ed.motion` (MotionController: `frame(dt)`, `layer.ownsRoutes()`, `layer.entries`), `ed.rulesView` (WireView:
  `frame(dt)`, `selectionChanged()`, `hideDom()`). The built-in route overlay is skipped while `ed.motion.layer.ownsRoutes()`.
- Picking: hidden and locked parts are not pickable; volume-layer parts (`trigger_zone`, `territory`, `cam_volume`, `current`, `wind_zone`…) are
  drawn but pass clicks / hover / box-select through unless the tool is `volume`, `wire` or `water` (EditorScene part state `pass`).
- `restHeight(x, z, fx, fz, limit, exclude, objs, { skipWater })`. Selection frames follow previewed poses. Minimap omits editor-hidden parts.
- Keys owned by `Editor.onKey`: `/` palette, Shift+/ help, Ctrl+K and Ctrl+Shift+P palette, F1 help.

Registries (`src/editor/tools/registry.js`, `src/editor/panels/registry.js`; headers are the reference):
- `registerTool({... , wantsAlt?: bool | (e, ed) => bool})`: Alt+pointerdown goes to the tool first when it says so (Terrain ▸ Push / pull).
- `registerCommand({id, label, run, group, icon, keys, keywords, enabled, checked, topbar: {priority, label}})`; built-in ids now include
  `edit.group / ungroup / lock / unlockAll / copySettings / pasteSettings`, `build.mirrorX / mirrorZ / grow / shrink`,
  `view.hide / isolate / showAll / layers / preview`, `game.make / game.board`.
- **Selection actions** (new): `registerSelectionAction({id, icon, tip, sub?, key?, color?, order?, when?(ed, parts), run(ed, parts, buttonEl)})`,
  `listSelectionActions(ed?, parts?)`, `onSelectionActionsChange(fn)`; EditorUI draws them in the floating bar between the built-ins and Delete
  (`.tb-ctxbtn.tb-ctx-reg[data-act=<id>]`). Registered today: `wire` (Wire it, C), `talk` (townsfolk), `behaviour`, `fence`, `parade`, `camera`,
  `look`, `style`, `swapShape`.
- Panels: docks `right | bottom | float | mode`, `when`, `badge`, `keys`, `keywords`; a right panel with the id of a props section gets an
  "Open" button there. Prop sections: `registerPropSection({id, title, icon, order, appliesTo, render})` (PropsPanel.js); prop specs may carry
  `soft` / `hard` ranges and `hideIf(part)` / `showIf(part)` (moving_platform travel props hide once the part has `$motion`).

Wave 2 tools and panels (ids): tools `motion` (M), `wire` (C), `terrain` (T; modes land / sculpt / ribbon / push), `water` (U), `volume` (O),
`game`; panels `motion`, `rules`, `behaviour`, `camera`, `terrain`, `talk`, `dialogue` (float), `cutscene` (bottom), `game` (float), `outliner`
(bottom). Module APIs: motionTool.js (`specOf`, `evaluatorFor`, `poseAt`, `clock`, `motionEditor(ed)`), pathWidget.js (`PathWidget`, shared by
motion paths, tracks, ribbons, water tubes, patrols, camera rails and cutscene actor paths), rulesView.js (`commitRules`, `proposeWire`,
`rulesBus`, `attachEditor`), terrainPanel.js (`restyleSelection`, `swapShape`, `setTerrainMode`), volumeTool.js (`fenceIn`, `makeParade`,
`volumeLabels`, `hooks`), GameBoard.js (`openGameBoard`, `makeLevelAGame`, `currentGame`, `editingLevel`, `playFrom`), DialogueEditor.js
(`openDialogueEditor`), CutsceneEditor.js (`openCutsceneEditor`). EditorUI: Level / Game breadcrumb (`refreshCrumb`: "<game> ›" opens the
board, otherwise "Make this a game").

Play side:
- HUD (`src/ui/Hud.js`, `src/ui/hud/layout.js`): `ownsRuleWidgets` / `ownsAir` (logic/overlay.js and systems/tide.js step aside), `setExitLabel(label)`
  (App sets the game / Attic exit label), `settings.hud` (above), coaching, `HudLayout.register(region, slot, selector, {test, before})`.
- Rules `say` with `dialogue: <name>` plays the branching tree through `npcHub(ctx).playDialogue(name, speaker, {name})`.
- `ctx.gameInfo.entrance`: the entry_point name the GameRunner arrived through (cutscenes with `opts.start: 'entrance'`).
- Static batches carry a per-entity `tbZid` vertex attribute (kit materials get a `TB_ZID` batch variant: `batchMaterial(m) -> {material,
  needsAoBase, zid}`); App calls `env.fitLevel(Box3 of the play root)` after a world starts and `env.fitLevel(null)` on exit.


## 17. Wave 3 kits (`src/kits/*`, `src/parts/kit_*.js`) — scaffold by the Wave 3 lead
- A kit is an opt-in game system: engine + data under `src/kits/<name>/` (built into `assets/kit-<name>.js`, loaded on demand), palette part defs in `src/parts/kit_<file>.js` (always loaded, pre-wired in src/franchises/meadow/index.js). Kits: kart, battle, cards, home, rpg, challenge (+ quest, section 19; view, mode, puzzle, section 21).
- `src/kits/load.js`: `KIT_NAMES`, `KIT_PREFIX` (part-type prefixes: kart `kart_`/`kt_`, battle `bt_`, cards `card_`, home `home_`, rpg `rpg_`, challenge `ch_`), `kitsFor(level)`, `ensureKits(level|names)`, `getKit(name)`, `isKitLoaded`, `useKit(name)` (force a kit on, e.g. GameProject.systems), `kitUsed(name, level)`, `installKits(ctx, world, level)`.
- A level uses a kit when any part type starts with its prefix or `level.ext[<name>]` is a non-empty object. `registry.ensureFor(level)` / `isReady(level)` include kits, so App.enterPlay / travel / front backdrop wait for them.
- `src/kits/<name>/index.js` exports `install(ctx, world)` → the kit's runtime service, stored at `ctx.kits.<name>` (World calls it once per build, after the systems and `ctx.aim`, before entities are constructed). Parts reach their engine via `ctx.kits.<name>` only (never a static import of `src/kits/**` from `src/parts/**`, which would pull the chunk into app.js). A kit's install must be cheap when the level uses few of its features.
- Node: `load.js` imports every kit eagerly inside its `@eager-begin … @eager-end` block (vite replaces it in browser builds), so headless tests see every kit loaded.
- Kit UI goes under `src/ui/<kit>/` (imported only from the kit's own modules). Modals through `src/input/uiStack.js` (`domNav` / `openModal`). Editor panels/tools through the editor registries (a kit may register them at module load of a file under `src/parts/kit_*.js` only if tiny; otherwise register a lazy panel that calls `ensureKits([name])` first).
- Save data: through `ctx.save` (GameSave: `party`, `cards`, `home`, `inventory`, `stats`, `vars`, `flags`); without a game, per-level fallbacks in memory.
## 18. Wave 3 APIs (integrated by W3-INT; kits, vehicles, audio, suits, combat)
Chunks and loading
- Build: `src/kits/<name>/**` AND `src/ui/<kit>/**` (kart, battle, cards, home, rpg, challenge) go to `assets/kit-<name>.js` (vite.config.js `KIT_RE`). Files in the app chunk (`src/parts/kit_*.js`, `src/ui/**` outside the kit folders, `src/play/**`, ...) never statically import either; they reach a kit through `ctx.kits.<name>`, `ensureKits()` / `getKit()` (src/kits/load.js) or a dynamic `import()`. Data a palette part needs at boot lives in the part file (app). `dev/qa/w3_chunks.mjs` fails on any static import that crosses into a kit chunk (that cycle is what threw "Cannot access 'X' before initialization" at boot).
- A kit chunk loads only when a level uses the kit (section 17), or when the palette shows a kit part whose def reports `stub` (Palette.requestThumb -> `ensureKits([def.kit])`). Nothing loads a kit at boot.
- Showcases: `SPECIAL_SHOWCASE_KEYS` lists `vehicleShowcase` (Motor Meadow), `kartTrackShowcase` (Pebble Ring), `kartRaceShowcases` (Acorn Cup GP, Clover Loop, Bumper Bowl, Trophy Park, Pebble Ring race), `battleShowcase` (Clover Route), `cardsShowcase` (Shelf Scuffle Club), `homeShowcase` (Thimble Green), `rpgShowcase` (Thistlewick), `challengeShowcase` (6-level pack), `suitsShowcase` (Suit Up Park), `combatShowcase` (Proving Grounds); each from its `src/parts/kit_*.js` namespace. The Attic gets a portal per mode.
`ctx.kits.*` (installed per World build, before entities; each file header documents the full surface)
- `kart`: `{race (also ctx.race; .busy while intro / countdown / racing), track (W3-02 track service), physics {kartType, createBody, createKart, spawnKart, karts()}, make, boxes, data, giveItem(id), ruleAction(verb, args)}`. kart_racer entity: `isKart, speed, topSpeed, boost, hitReact, freeze, respawnAt, aiControl, camUp, camFwd, kb (KartBody: quat, up, fwd, camYaw)`. CameraRig rolls the kart chase view toward `camUp` on loops / walls.
- `battle` (also `ctx.battle`): `start(spec), givePet, healParty, pickStarter, openParty, openStorage, active, engine` (engine: `src/kits/battle/engine/index.js`).
- `cards`: `store, openBinder, openPack, givePack, giveCard, giveLint, startDuel, openShop, openTrade, on(kind, fn)`; events also on `ctx.events 'cards'`.
- `home`: `attach(kind, entity) -> controller, bag, day / hour / phase, sparks / addSparks / spend, commit()`; decorate mode opens from the Interact prompt or the `decorate` action.
- `rpg`: `outgoing(hit, target), incoming(amount, lvl), derived(), stat(name), enemyLevel(e), level, hp, maxHp, ownsHearts (Hud hides hearts), openBook(tab), giveXp, startQuest, addItem`; events `ctx.events 'rpg'`.
- `challenge`: `course(name), courses.all(), beats(), setBpm, retry(), addScore, addTime, failRunning`.
Rule vocabulary
- `registerTrigger(id, spec, {repeat})` / `registerTriggers(map, repeatIds)` (src/logic/vocab.js) and `registerAction(id, fn(X, action, info))` (src/logic/actions.js): idempotent, first wins. `spec = {fam, label, slots, match?(when, payload)}`: UPPERCASE words of `label` (GROUP, ZONE, WHO, N, ITEM, SUIT) become slot chips in the Rules panel (`syncKitVocab()`); Rules.js runs `match()` before the GROUP match. Registered by the part files at module load: kart (`kart*`), battle (`battleWon/Lost/Start, petBefriended`; `givePet, healParty`), cards (`duelWon/Lost, setComplete, packOpened, cardGot`; `giveCardPack, giveCard, giveLint, openBinder, startDuel`), rpg (`levelReached, questDone, questStep, chestOpened`; `giveXp, startQuest, giveRpgItem`), challenge (`courseStart ... beat`), suits (`suitGained, suitLost, suitAction`, slot `value` = suit id; `giveSuit, takeSuit`).
Vehicles (`src/systems/vehicles/`, W3-01)
- `defineVehicle(spec)`, `getVehicle(id)`, `allVehicles()`, `createVehicle(id, part, ctx)`, `getClass(name).step(v, input, env, dt, live)`; 15 classes, 90 machines (`vh_*` in src/parts/kit_vehicles.js). Legacy ids in a vehicle's `was` drive on its class. A ride may expose `rideHint() -> [[action, label]]` (the Hints strip shows it).
Audio (`src/audio/index.js`, W3-11)
- World builds `sfx.attachWorld(ctx)` before the kits and registers it as the `music` system (phase pre): `ctx.beat` (Beat Clock; events `beat {n, beat, bar}`) and `ctx.music {bpm, track, set(name), auto(), play, stop, sting(kind), intensity(v), setBpm}`; kits reuse `ctx.beat`. `MUSIC_STYLES` (29 tracks) feed the Rules `music` action ('auto' = the level theme). `mixerControls({compact})` is the Pause > Volume panel.
Suits (W3-10, `src/play/player/suits.js`)
- Player: `giveSuit(id, {hits, duration}), takeSuit(reason), suit, suitReserve, hasSuit(id), unseen (stealth reads it), heroMove`; events `suitGained, suitLost, suitAction, heroMove`; settings `level.ext.suits`, `settings.heroMoves`.
Combat (W3-12, `src/systems/combat.js` + weapons / spells / loadout / mods / fusion / style / elements / director)
- `ctx.combat.addDamageMod(fn) -> remove`, `defenceOf(e)`, `setDefence(e, spec)`, `ROLES`, `roleOf(e)`; events `telegraph, flourish, spellCast, manaEmpty, deckShuffle, bossPhase, bossDefeated, status, armorPop, guarded, weakHit, poiseBreak, combatKill`. Hero damage is scaled in one place (the RPG kit's hit hook).
Input and HUD
- New foot actions: `journal` (G; the RPG journal, also a Pause button) and `decorate` (B; `input.decorate`). Hold-to-exit a ride is required while `ctx.kits.kart.race.busy` or `ctx.kits.battle.active`. Camera hints may set `guard: false` (fixed view frames its zone, not the hero).
Save data (kit-owned keys in the game save, `ctx.save.data`): `party`, `battle` (bag, tools, boxes, almanac, badges, defeated trainers, heal spot), `cards`, `home`, `rpg`; without a game each kit keeps per-level memory (cards: localStorage `toybox.cards.v1` in try/catch).
## 19. Wave 4 kits and registries (quest kit, franchise data registries; integrated by W4-INT)
Quest kit (`src/kits/quest/**` + `src/ui/quest/**` -> `assets/kit-quest.js`; palette `src/parts/kit_quest.js`, prefix `mv_`, `level.ext.quest`)
- Franchise API (in the app-chunk part file, never the kit): `defineAbility({id, label, color, icon, verb, blurb, moves, tune, cost, kind, gateWord})`, `defineKeyItem`, `registerGateStyle(franchise, spec)`, `parseNeed / needLabel` (need syntax `ability:<id> + item:<id> | boss:<name>`, also `flag: suit: move: shards:<area>:<n>`), factories `mvGate({id, kind, need, style, look, size})` (kinds door / barrier / portcullis / seal / crack_floor / rush_panel / phase_veil / mini_tunnel / undertow / hidden_ledge / secret_wall / oneway), `mvPickup({grant: 'ability:x' | 'item:x' | 'heart' | 'energy' | 'shard:<area>'})`, `mvBreakable`, `questBaseOf(def)`. Showcase export `questShowcase` (The Lanternroot Depths, special-showcase mode 'Metroidvania').
- A prop the level leaves out is read from the part's OWN def default (runtime `createPart` and the factory meshes / colliders / gizmos), so a bare `mv_<fr>_*` part behaves as its franchise made it.
- `need` on a gate that is not an Ability Gate ('Also needs' on crack floor, rush panel, phase veil, mini tunnel, undertow): required on top of the gate's own move.
- `ctx.kits.quest`: `has(id), grant(id), revoke(id), owned(), meets(need) -> {ok, text, missing}, giveItem(id), addHeart, addEnergy, openMap(), revealArea(area), rooms, create(part, ctx)` (full list: header of src/kits/quest/index.js). Abilities are mirrored as rule flag / item `ability:<id>`.
- Rules: triggers `abilityGained, gateOpened, roomEntered, areaComplete` (GROUP), `onBeat` (every N beats; `when.beat` 1..4 or 'bar'; fired from ctx.events 'beat'); condition `{ability: id, has?: false}`; actions `giveAbility, takeAbility, revealMap`.
- Input: foot action `map` (default T; M is the IJKL preset's zoom-out). Pause shows Map when `ctx.kits.quest` exists. Without a `map` binding the kit falls back to the Journal key (and yields it to the RPG kit).
- Import rule: `kit_quest.js` imports `kits/load.js` only lazily (like kit_cards.js). Any file a franchise imports must not reach `kits/load.js` statically: in Node its @eager block imports every kit engine -> registry -> franchises -> meadow -> back (TDZ "Cannot access X before initialization", which broke `manifest.mjs --api`). `dev/qa/w4_int.mjs` imports franchises before the registry to guard it.
Chunks
- `dev/build/kitchunks.mjs`: `kitNames(ROOT)` reads `KIT_NAMES` from src/kits/load.js; `kitRe(names)`; vite.config.js and dev/qa/w3_chunks.mjs share it, so `src/kits/<k>/**` and `src/ui/<k>/**` go to `kit-<k>` for every kit (quest included) with no list to keep in step.
Franchise data registries (`src/systems/kitdata.js`, a leaf module: franchise chunks import it; kit engines read it)
- `defineLegendCard(franchise, {id, name, cost, power, hp?, keyword?, text?, art? (part id), kw?, fx?, flavour?})`: a Legendary toy appended to the franchise's card set (frozen 36 + legends); the cards kit rebuilds its pool when a later chunk adds more.
- `defineLootTable(franchise, name, table)`: rpg `lootTable(name, ext)` = level table, then franchise table, then built-in; `listTables()` lists all.
- `defineFurniture(franchise, {id, label, size, layer, verb, price, top, desc, build(kit, f, part)})` -> a `home_f_<id>` part def to put in the franchise defs; it joins kit_home's FURNITURE / FURN (shop, decorate, village). `defineFish / defineBug(franchise, rec)` join FISH / BUGS / itemInfo.
- `kitData(kind)`, `kitDataVersion()`, `onKitData(fn)`.
Other Wave 4 hooks
- Suits: `registerSuitLook(id, look | (def) => look)` (src/play/player/suitlook.js; a suit without one gets a tint layer from def.color / accent); `suitPickupDef(id, over)` (src/parts/kit_suits.js) for suits defined after it loads. Suit Up Park and the palette list the built-in suits only.
- Clockwork: `CWD`, `cwProps`, `ROUTE_PROPS` exported by src/parts/enemies_more.js.
- Boss Builder: `BossCore`, `bossCoreDef({id, label, franchise, pattern, modules, phases, hp, size, color, name, subtitle, arena, weak, lockElement, dropStar, buildMesh})` from src/parts/kit_combat.js; props left out read the def defaults.
- Boss bar: auto names use `entity.bossName`, then `def.bossName`, then the def label without "(boss)" / "(mini-boss)".
- RPG: ctx.events 'defeated' {entity} from non-actor bosses / set pieces counts for Defeat quest steps (+ boss XP once).
- Vehicles: `defineVehicle({..., entity: VehicleEntity subclass, hooks: {update(v, dt, inp, live), hitReact(v, kind) -> true if handled}})`.
- F-INT2: `def.passable` (reason string) = a part whose solid collider is switched off by design at times (mv_hidden_ledge); f4_walls honours it. Camera: a hint's Vector3 `pos` is live (kept by reference), `rig.updateHint(id, patch)`. Player: `hold(source, {hide, pos})` / `release(source)` / `isHeldBy(source)` (minigames, cutscene seats) instead of writing `pos` every substep. VolleyHud: `court.hint` / `D.hint` / `hud.setHint()`.
- Deferred (Wave 4B): per-body gravity direction (planetoids), mid-air suit jump without a substep pause, `env.sunDir`, NPC quest-giver marker, legend / furniture / suit-look DATA of the franchises (APIs are ready).
## 20. G0.5 bundle split (initial download; stream g05_bundle)
Chunks (fixed names, listed at the top of vite.config.js; siblings in assets/ loaded by relative URL): `app.js` (boot shell: renderer, sky, level store, registries, sound, pack heads / stubs; the only initial script, <= 1.8 MB), `three.js`, `meadow.js` (P3: meadow franchise + the src/parts / _base files it imports + every module two or more lazy chunks share), `play.js` (P3: play engine: World, HUD, pause card, game runner, hub travel), `editor.js` (src/editor/Editor.js + every module only it reaches), `meta.js` (stub metadata), `shows.js` (showcase levels), `extras.js` (wave-6/7 _base systems), `kit-<name>.js` (kit engine + kit UI + kit part bodies), `fr-<id>.js`, `index.css`.
- Chunk plan: `dev/build/kitchunks.mjs` `planChunks()` (shared by vite.config.js and dev/qa/w3_chunks.mjs): explicit roots by path (src/franchises/meadow/** -> meadow, src/play/bundle.js -> play, fr / kit / pack files / Editor.js), then a module goes to the one lazy chunk that alone reaches it; anything the entry reaches statically stays in app.js; a module two or more lazy chunks share goes to meadow.js (fr-<id> chunks never absorb shared helpers). App code must never statically import a lazy chunk (w3_chunks checks the source graph AND the built chunks: app.js imports only three.js, no chunk cycle, no unnamed chunk). meadow.js depends on no other lazy chunk; every lazy chunk may import it.
- P3 boot (src/main.js): app.js starts the editor, play, meta and shows fetches, awaits `registry.ensureFor(startLevel)` (meadow first: the registry treats meadow as a lazy franchise in the browser, ensureFor / ensure / ensureAll always load it before anything else and its defs go to the front of the registry, palette order unchanged), builds the App shell, then builds the editor once editor.js AND play.js have run (module-level registrations of play code are in place, as before); `window.app` is published then. The first frame after the build skips the 3D render (the editor DOM paints first; the level's first frame compiles every shader). Node: `src/franchises/index.js` imports meadow inside an @eager block (`EAGER.meadow`); the special-showcase namespaces of the always-on part files come from the meadow module's `SPECIAL_NS`.
- P3 play chunk (src/App.js): `loadPlayChunk()` / `app.loadPlay()` -> Promise; `app.hud` / `app.pause` are null until it lands. `enterPlay` / `travel` wait for it (and for the level's chunks) behind a small "Getting play mode ready..." pill (`.tb-loadpill`, shown after 150 ms); `playGame` returns null and starts the game once it lands. New play-only code that App needs is re-exported from src/play/bundle.js, never imported by app modules.
- Editor: `App` builds without it; `app.loadEditor()` imports assets/editor.js (main.js starts the fetch first thing, with meta.js and shows.js) and activates it in edit mode. While it loads, `#boot` is a small "Loading the editor" pill over the painted shell; `window.app` (null until then, never the #app element) and the removal of `#boot` happen once the editor is built, as before. `app.editor` is null before that: App code uses `this.editor?.`.
- Part packs (`src/packs/config.js`): the kit part files (src/parts/kit_{kart_track,kart_race,battle,cards,home,rpg,challenge,quest}.js -> kit-<kit>) and the wave-6/7 _base files except w6_mods (global mod registry) and w6_stickers (tracking runs in every level) -> extras. In the browser the meadow module lists bare stubs for them (`packStubs(fileKey)`: id + stub, pack, kit, hidden until the meta arrives); `registry.ensureFor(level)` / `isReady(level)` include `registry.packsFor(level)` (part ids named anywhere in the level + the packs of the kits it uses); a stub's buildMesh / the palette tile call `ensurePacks([def.pack])`; on arrival the registry swaps the real defs in at the same palette position and upgrades the stub objects in place (`onLoaded` listeners get `{franchise: 'meadow', pack, ids}`). A pack loads its kit engine with it and the packs its chunk imports statically (`CHUNK_PACKS`, e.g. quest -> challenge; franchise chunks -> kart / quest). `registry.ensureAll()` loads every franchise and pack.
- Pack heads (`src/packs/heads/<kit>.js`, app chunk): the rule vocabulary, rule actions, editor panels / commands / selection actions / prop sections of the kit part files live here (the bodies import them, so Node order is unchanged). A new registration a kit part file makes at module load belongs in its head.
- Manifests (dev/build/manifest.mjs, regenerated at build / dev start): `src/franchises/manifest.gen.js` (lazy ids per franchise, EXT, DEPS), `manifest.meta.gen.js` (tags, descriptions, labels, categories, sizes, prop schemas of every franchise / pack stub; the Editor calls `registry.attachMeta()` with it), `manifest.shows.gen.js` (lazy franchise showcases + pack special showcases; `ensureShows()` in src/franchises/index.js, awaited at boot), `src/packs/manifest.gen.js` (pack ids, CHUNK_PACKS). Node imports everything eagerly: every `@eager-begin ... @eager-end` block (several per file allowed: the one defining `const EAGER` becomes `const EAGER = null;`) is stripped in the build.
- **Wave 5 chunks (W5a-INFRA, V3_WAVE5 1.2)**: `front.js` (src/front/**, <= 150 KB), `school.js` (src/school/**, <= 250 KB), `games.js` (src/games/_shared/** + any
  module shared only by game chunks, <= 80 KB), `game-<folder>.js` (src/games/<folder>/**, <= 400 KB), `game-unboxing-w<N>.js` (src/games/unboxing/w<N>/**, <= 200 KB).
  `dev/build/kitchunks.mjs` `explicitChunk` -> `waveFiveChunk`; `isGameChunk(name)`; a module that only game chunks share goes to games.js (not meadow.js). Rules
  (w3_chunks): src/games/** imports nothing from src/play, src/kits, src/franchises, src/editor; a game chunk statically imports only app / games / meadow;
  app.js imports no game chunk; src/games/index.js < 6 KB; front / school / games / game-* may be absent from a build whose entry does not reach them. The front
  end is reached by dynamic `import()`. Budgets in dev/qa/bundle.budget.mjs `W5_BUDGET`. The header of vite.config.js lists the chunk names (no "import " in it).

## 21. Wave 4K genre kits: view, mode, puzzle (scaffold by the Wave 4K lead; one stream per kit)
Every kit is fully pre-wired (KIT_NAMES / KIT_PREFIX / IMPORTERS / @eager in src/kits/load.js; PACKS in src/packs/config.js; head import, LOADERS and @eager in src/packs/index.js; P('kit_<n>') in src/franchises/meadow/index.js; EAGER_PACK_NS + SPECIAL_SOURCES in src/franchises/index.js; GameProject KITS + TitleDesigner KIT_INFO (Game Board and Level Settings kit toggles); manifests regenerate at build). Build: `assets/kit-view.js`, `kit-mode.js`, `kit-puzzle.js` (engine + UI + part body); nothing loads at boot. A stream touches ONLY its own files below; anything else is a request to the integrator.
| kit | prefix | owns (stream files) | scope |
|---|---|---|---|
| `view` | `vw_` | src/kits/view/**, src/ui/view/**, src/parts/kit_view.js, src/packs/heads/view.js | level-wide view presets (Free 3D / Side-scroller / Top-down / Fixed rooms, `level.ext.view`), room volumes, 2D / top-down player profiles |
| `mode` | `md_` (all its parts, HUD widgets included: `md_hud_*`) | src/kits/mode/**, src/ui/mode/**, src/parts/kit_mode.js, src/packs/heads/mode.js | game-mode card (how to win / lose, `level.ext.mode`), HUD widgets bound to rule vars, goal / score zones, spawners, producer / seller / upgrade stations |
| `puzzle` | `pz_` | src/kits/puzzle/**, src/ui/puzzle/**, src/parts/kit_puzzle.js, src/packs/heads/puzzle.js | push / pull / slide blocks, colour switches, mirrors / beams, teleport pairs, puzzle rooms with move counter, reset and undo (`level.ext.puzzle`) |
- Each `src/kits/<n>/index.js` exports `id` and `install(ctx, world)` -> `ctx.kits.<n>` (API header placeholder at the top: keep it current). `src/parts/kit_<n>.js` (`export default [...]`) imports its head first; its defs' `create()` hands over to `ctx.kits.<n>.create(part, ctx)`. Rule vocabulary, editor panels, Level Settings groups and game templates are registered in the head (app chunk, keep it small). Showcases: export `viewShowcase` / `modeShowcase` / `puzzleShowcase` (level | [level] | () => ...) from the part file; the keys are already in SPECIAL_SHOWCASE_KEYS (labels View Modes / Game Modes / Puzzle Rooms).
- Hook points (shipped, no behaviour change until used):
  - Player view profile: `src/play/player/viewProfile.js` `setViewProfile(ctx, {id, wish(player, w, move, cam)})` / `getViewProfile(ctx)`; PlayerController calls `applyViewProfile()` at ONE site, the end of `_wish()` (after the side2d lane), only while there is stick input; the profile edits `w {x, z, mag}` in place. Stored on `ctx.viewProfile` (per World build). View kit only.
  - Level Settings groups: `src/editor/levelSettingsRegistry.js` `registerLevelSettingsGroup({id, title, order, when(level, ed), build(c)})`, `c = {ui, ed, level, settings, set(patch, label), setExt(key, value, label), h, row, sec}` (undoable); drawn after "Kits". Leaf module, safe from heads.
  - Game / level templates: `src/editor/game/templateRegistry.js` `registerGameTemplate({id, label, blurb, icon, color, kits, build(o) -> GameProject})`, `registerLevelTemplate({id, label, blurb, icon, build(o) -> level})` (also re-exported by src/editor/game/templates.js); the Game Board lists `gameStarters()` / `levelStarters()` (built-ins first, a registered id never shadows one).
  - Camera: through the CameraRig hint API (`rig.addHint` / `updateHint`, sections 9 / 19) and `ctx.camera.lane` (side2d); never edit CameraRig for a kit.
- QA (dev/qa/lib.mjs): heavy-test semaphore `heavySlot(name)`: at most `QA_SLOTS` (default 2) heavy harnesses at once machine-wide, slot files in `/tmp/toybox-qa-lock` (pid-checked, stale slots taken over, freed at exit, inherited by child processes via `TOYBOX_QA_SLOT`; `QA_NO_LOCK=1` bypasses, `QA_LOCK_WAIT=<s>` gives up with exit 3). Taken by s2_play, s3_parts, scale.sweep (as a script), f4_walls, camera.metrics, and every browser harness (lib `puppeteer()` / `openApp()`). Sharding: `s2_play --only=<sections and/or franchise ids / id prefixes>` (shard-only runs do just the def sections), `s3_parts --only=<franchise|prefix>[,...]` (`onlyTokens()` / `defMatches()` in lib.mjs). Each kit stream tests its kit with `--only=<prefix>`.
## 22. Wave 4K integration hooks (INT-4K; checked by dev/qa/k4_hooks.mjs)
Camera / aim / editor camera (view kit; usable by any stream)
- Camera hints: a `mode: 'fixed'` / `'rail'` hint applies its `fov` (deg, 30..90) while it is the top shot, blended by the hint weight and the rig's FOV smoothing; `rig.updateHint(id, {fov})` changes it live. Do not write `camera.fov` in a frameUpdate.
- Aim service (src/systems/aim.js, also on ctx.aim): `setRayProvider(id, fn(o, d) -> true when it set the crosshair ray, priority = 0)` and `setReticleProvider(id, fn(out, S), priority = 0)` (patches the reticle result after the built-in pass); both return unset(); a second call with the same id replaces. Never wrap `camRay` / `reticle`.
- Loadout: `loadout.setFacingProvider(fn() -> yaw (rad) | null)` -> unset(); `_aimFacing()` returns its number first.
- Editor: `EditorCamera.setLens({ fov?, lockOrbit?, panPlane?: { ax, az }, panScale? } | null)` (null restores the saved fov and free orbit; `cam.lens` = active lens; pan and WASD follow the plane axis and up / down) and `Editor.setPlacementPlane(plane: THREE.Plane | null, snapFn?(r, hit, free, ed) -> placement)`: planeHit(y) intersects the plane, computePlacement hands the surface result `r` (or null) and the cursor hit on the plane to snapFn. No own-property overrides of editor methods.
Game flow / mode kit
- `ctx.game.setWinGate(fn(opts) -> undefined | bool)` -> unset(): consulted first by `win()` (undefined = go on, a bool = the result); one per World, `reset()` (restart) clears it.
- Mode kit: re-checks the score target on every 'ruleVar' change of `scoreVar` / `rivalVar`. Station adoption: a def with `modeRole: 'producer' | 'seller' | 'upgrade'` joins `ctx.kits.mode` (`adopt(e, role?)` / `unadopt(e)`, `adopted` Map) and `stations()`; optional entity API `modeProduct() -> {name, value}` (producer: the rule var it fills and its worth per unit; md_seller / md_upgrade_station read it), `upgrade(stat)`, `modeStat() -> [label, text]` (results card row, at most 4).
- Rule actions: `registerAction(id, fn, ui?)`, ui = `{ label: 'add VALUE points for TEAM' (UPPERCASE words = slot keys), fam, slots: [{ key, type: 'number' | 'int' | 'seconds' | 'select' | 'text' | 'counter' | 'group', options: [[value, label]] | [value], default, ph, none }] }`, stored in `ACTION_UI_SPECS` (src/logic/vocab.js); the Rules panel builds the sentence and typed chips (else one generic `value` text slot).
- Game templates: `build(o, helpers)`, helpers = `{ makeGame, validateGame, WORLD_COLORS, levelStats, putLevel }` (src/editor/game/templates.js `TEMPLATE_HELPERS`, passed by buildStarter). A pack head never imports GameProject itself.
- HUD: `HudLayout.reserved(W = 1280, H = 720)` -> `[{ region, l, t, w, h, label }]`: the core HUD's areas, measured per region from the live play layout, else `RESERVED_DEFAULT` (1280 x 720 reference). Kit HUDs keep out of them (the mode kit moves tl / tr / bl / br widgets past the matching box; the editor's HUD layout preview draws them).
Racing / kart / combat / shapes
- Grand Circuit: the countdown holds and fall recovery accept any ride with a position (Mount, VehicleEntity boats, karts, crafts). `new RacePath(points, { surface: 'ground' | 'water' })`; the Race Start Gate prop `surface` (Track surface, default 'ground') sets it: 'water' = RivalRacer rides at the `ctx.water.sample` surface and recovery puts racers / rides back on the surface. `waterY(ctx, pos)` exported.
- Kart track: `isGridPiece(part)` (src/parts/kit_kart_track.js): kt_grid, or a registered piece flagged `grid: true` (spec / def) or with a geom extra of kind 'grid'. The start, start line and grid slots use it (kt_grid first). A gated piece's owner answers `gateBlocked(bit, ent)` per kart (the race does not call `onLap`).
- Boss Builder: BossCore removes the element surfaces its own phases / surface_flood made (`ownSurface(s)`) on death and dispose (rising_tide puddles no longer outlive it).
- Shapes: soils registered with `kit.registerSoil` are listed by the leaf src/gfx/soilRegistry.js (`registeredSoils()`); the universal shape Style select appends them (options is a getter).
Deferred: lazy meadow-v4 pack (does not fit section 20 cleanly: Node import cycle through src/packs/index.js, app-wide loot / legend data at load, static meadow showcases, kart listener order), `onPackRegister`, quest kit map rows for vw_room_zone, star / frost townsfolk giver content, a built-in rpg giver marker over defineNPC townsfolk (see HOOKS3 "INT-4K").
## 23. INT-P1 hooks (integration of w4_realm / gloom / volt / champ + polish round 1; checked by dev/qa/p1_hooks.mjs)
- Boss Builder: prop / `bossCoreDef` spec key `support` (part id, default `cb_foe` in its support role) = the generators a Machine Tender raises (`e.bossSupport` = the boss). `BossCore.clearMinions()`: adds and generators go with the boss (poof on defeat, quiet despawn on dispose).
- Boss bar (src/play/bossBar.js): auto mode follows the ENGAGED boss (lost hp in the last 4 s = 5x nearer); while tracking it re-scans every 0.25 s and switches when another boss scores twice as close; a far boss's legacy `bossHp` event does not steal the bar from an engaged nearer one.
- RPG bag: `defineBagItem(franchise, {id, label, icon?, desc?, value?, group?, use?})` (src/systems/kitdata.js, `kitData('bagItem')`); rpg `itemInfo(id)` reads it after the built-ins (addItem, quest `collect`, loot, rewards); a `use` record makes it usable (group 'tool'), else a key item. `franchiseBagItems()` (src/kits/rpg/data/items.js) for UI lists.
- Clockwork: an unkillable Clockwork whose def has `structural` (true or a reason string) takes an `explosion` as a `star` (breaks to a blast).
- Kart race: `_recover` tows a racer (player too) that stays > 2.5 m below its own stretch of road inside the road's footprint for 2 s (`r.underT`).
- Collision: `CollisionWorld._overlapping` (the anti-tunnelling `_unstick` guard) also checks round colliders (sphere / capsule) by the body axis, so a body pinched in the cusp of two overlapping spheres is returned to its last free spot instead of embedding.
- Cards: a legend whose name equals a frozen card of its set is shown as "<name> (Legend)" (leading "The " dropped past 26 characters).

## 24. Campaign authoring, tutorials and replays

### Control and collision behavior

- Spin on the ground, then press jump during the active spin to enter twirl. Its falling gravity and terminal speed depend on holding jump. Jump followed by attack is an air spin. It supplies its own lift. Test both action orders at ground level with the same character tuning before writing a sign.
- Climbing poles treat movement X as angular speed and movement Z as vertical speed. Never project the camera's forward axis onto the pole tangent. A full orbit should work without tapping or changing the camera. Apply the pole's own motion independently.
- A jump in a narrow shaft can meet the opposite face while still ascending. Preserve that contact for a buffered jump while rejecting repeated launches from a single face. Avoid turning all incidental side contacts into wall slides.
- A switch has two independent controls. The trigger is step or pound. The mode is once, toggle or timed. For a one-use ground-pound puzzle, set both trigger pound and mode once. Use distinct channels. Gate the reward itself, since capable players can jump an enclosure.
- Give a tutorial start a two-metre margin on a solid platform. Check that a stationary player is safe for several seconds. Connect the landing at the top of a net to the next climb surface. Test using just the indicated inputs.

### Static scenery and moving hazards

Build solid scenery in the part's local coordinates. For a rigid model made of separate meshes, set `group.userData.fitSolids = 'replace'` before returning the group. The engine follows the visible pieces when the player stretches or rotates them. Leave open spaces between legs, across arches and inside tubes. Use `'append'` to keep existing controls at their original collider indices. Avoid overlapping duplicate surfaces.

Keep animated blades, gates and platforms separate. A moving hazard must check contact at its current pose. A moving platform must carry the player with it. A one-way platform must allow an upward jump through the deck. For signs, particles and foliage without physical contact, mark only the relevant visual subtree with `markPassable(object, reason)`.

After adding a part, run `node dev/qa/p1_collide.mjs --ids PART_ID` and walk through the level at normal and stretched sizes. Check slopes, eaves and the space under platforms from both directions. Use `node dev/qa/p6_contacts.mjs` for the shared traversal and damage tests.

### Game and editor integration

Use the LevelBuilder in src/games/_shared and the entry points in src/games/index.js. A game is validated maker data. The level's settings, extension data and rules must survive minification and share-code round trips. A level copy is independently unlocked. A world copy keeps local objectives but omits doors leading to omitted levels. Keep the original immutable. Test the original and edited copy together in the shelf. The editor's read-only board never replaces the current project.

A level with ext.editor.starter offers an editable exercise on its clear screen. Put a concrete experiment and relevant coordinates in the notes. Test the action, then verify a new copy exists with no changes to campaign slots. A Ghost Guide recording is separate from challenge and racing records. Keep user records scoped to game and save slot. Never write a demo over a personal best.

### Demos and verification

Title playback waits 45 seconds and respects reduced motion. It runs in a backdrop without attaching the live player's save. The three Hero Camp recordings contain fixed-rate input only. After changing these courses run g_route with --record for the affected levels, rerun g_replay, then regenerate the clips with node dev/build/demos.mjs. Test that a single key restores the title without activating Start. The course ghost lamp can display authored staff routes. Use recorded positions within the replay tolerance. Keep those samples out of player save files.

Run p4_camp.mjs, p3_wall_kicks.mjs, p4_release.mjs and p4_attract.mjs from dev/qa. Pass --dist dist to the attract test after building. The p4_soak.mjs harness cycles through all eleven lessons with alternating control families using simulated gameplay time. It complements real-time browser tests and does not measure GPU stability.


---

# CONTRACTS2 (Phase S0)

Edit only `src/franchises/<id>/**` (imports below are relative to it).

## Imports
```js
import * as THREE from 'three';
import { defineWeapon, defineProjectile, defineSpell, defineProp, defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { fkit } from '../_shared/fkit.js';
import { EnemyBase, fwd, yawOf, num } from '../../parts/enemies_base.js';
import { Patroller } from '../../parts/enemies_ai.js';
import { Collectible, toWorld, burst, sound, P, colorOf } from '../../gfx/partkit.js';
import { Mech, num as pnum, bool, str, chan, hurtPlayer, capsuleHitsPlayer, spawnPart, lamp, glow } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl, ramp, oneWay, hazardVolume } from '../../collision/shapes.js';
```
`define*(spec)` returns a part def. Put results in `index.js` `defs`: `export default { id, defs, weapons:[], spells:[], costumes:[] }`; registry stamps `franchise`. Spec `buildMesh(kit, part)` (kit first!); part defs keep `buildMesh(part, kit)`.

| factory | part id | category |
|---|---|---|
| defineWeapon | `gear_<id>` pickup -> `ctx.equipment.give(id)` | gear |
| defineProjectile | `<id>` (hidden) -> `ctx.combat.fire(id, …)` | — |
| defineSpell | `spell_<id>` card -> `ctx.spells.add(id)` | spells |
| defineProp | `<id>` PhysProp | `category` or sports (balls/champ) or items |
| defineMount | `<id>` Mount | mounts |
| defineCraft | `<id>` Craft (tag flying) | vehicles |
| defineCostume | record only | — |

ctx: `ctx.combat.{meleeArc(origin,yaw,{range,arcDeg,height,hit,owner}), fire(projId,{from,dir,owner,speedMul}), explode(pos,r,hit), aimRay()->{origin,dir,point,entity}}`, `ctx.equipment.{give,remove,has,active,list,back,cycle,ammo,addAmmo}`, `ctx.spells.{deck,selected,mana,maxMana,add,remove,select,cast,canCast}`, `ctx.objectives.report(type,{tag,n})`, `ctx.gravityScale`, `ctx.timeScale`. Input: `attack/aim/cast/swap/drop {pressed,held,released}`, `spellSel`, `spellCycle` (X/LMB V/RMB G/MMB T H 1-6).
New names: skies `space nebula neon storm undersea`; SFX `swing slash clang bow laser blast reload empty cast zap freeze heal gallop neigh roar thrust whistle cheer bounce pickup equip unlock`; particles `slashArc muzzle magic ice shock bubble leaf ember trail` (safe now; aliased until implemented).

## Hit kinds
`hit = {kind, damage?, element?, knock?, from, dir, pos?}`. Kinds: stomp pound fire star shell dive explosion crush head + slash blunt pierce shot ball ice shock magic water. Actor's default onHit applies `damage ?? 1` (star/crush/explosion/shell lethal). Enemies may declare `resist`/`weak` maps.

## Recipe: a franchise part
1. File by kind (`land.js`, `enemies.js`, `gear.js`…) -> `index.js` `defs`. id `<fr>_<name>`, `tier` 0..3, `tags`.
2. Model with `const F = fkit(kit, '<fr>')`: `F.pal` (base dark light accent glow trim metal + extras), `F.m(name|hex, opts?)` cached material, `F.panel(w,h,d,name,r)`, `F.trim(w,h,d,name)`, `F.glowStrip(len,name,t)`, `F.eyes('round'|'angry'|'visor'|'slit'|'button'|'glow')`, `F.rigBase(h)` -> `{root,base,spin,inner}`. Module-level cached geometries get `geometry.userData.shared = true`; buildMesh pure, cheap.
3. Scenery = no `create`. Build, play-test.

## EnemyBase (`parts/enemies_base.js`)
`super(part, ctx, {radius, height, hp, gravity, stompable, contactDamage, stepHeight})` (size x part.scale[0]; `this.rig` from `F.rigBase` root, else auto-wrapped). Override `think(dt,ctx)`, optional `afterPhysics`, `animate`, `onStomp(player)`, `onTouch(player)`, `onDeath(style,hit)`. **Default `onHit` kills at once**: for HP override it. Helpers: `setState(s)`/`state`/`stateT`, `t`, `home`, `props`, `plr()`, `toPlayer(out)->dist`, `playerDY()`, `playerFacingMe()`, `turnToPlayer(rate,dt)`, `walk(speed)`, `stopH(dt)`, `ledgeAhead()`, `wallHit(dt)`, `center()`, `hurtPlayer(n,kb)`, `bouncePlayer(vy)`, `poke(v)` squash, `showAlert()`, `hurtFlash()`, `explode(r)`, `nearbyActors(r)`, `eyeAnim(eyes)`, `sfx`, `fx`. `Patroller`: `patrolStep(dt)` (props patrol, speed).

## Collectible (`gfx/partkit.js`)
`super(part, ctx, {spinRate, bobAmp, radius, centerY})`; bobs child `'spin'`; override `onCollect(ctx)`; collider `sensorCyl(r,h)`.

## Mech (`parts/mech_util.js`)
Entity with `t`, `refs` (`object3D.userData.refs`), `home`. Override `step(dt,ctx)` (errors caught) and `onContact(player,c,ctx)`; `standing()`, `playerLocal()`, `handle(i)`/`setColEnabled(i,on)`, `world(lx,ly,lz)`, `sfx`, `burst`. Prop readers `num(part,k,d)`, `bool`, `str`, `chan`.

## Examples
```js
// enemy
class Bloop extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9 }); this.hp = 2; this.cd = 2; }
  think(dt, ctx) { this.turnToPlayer(4, dt); if ((this.cd -= dt) <= 0 && this.toPlayer() < 14) { this.cd = 2; ctx.combat.fire('star_pip_bolt', { from: this.center(), dir: this.dirToPlayer(), owner: this }); } }
  onHit(hit) { if (this.dead) return; this.hp -= hit?.damage ?? 1; this.hurtFlash(); if (this.hp <= 0 || hit?.kind === 'star') this.die('poof', hit); }
}
export const bloop = { id: 'star_bloop', category: 'enemies', label: 'Bloop', size: [1, 1, 1], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => { const F = fkit(kit, 'star'); const r = F.rigBase(0.9); r.inner.add(F.panel(0.9, 0.8, 0.9, 'navy', 0.3)); const e = F.eyes('visor'); e.position.set(0, 0.6, 0.46); r.inner.add(e); return r.root; },
  create: (part, ctx) => new Bloop(part, ctx) };
// scenery
export const crate = { id: 'star_cargo_pod', category: 'land', label: 'Cargo Pod', size: [2, 2, 2], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => fkit(kit, 'star').panel(2, 2, 2, 'hull', 0.2), colliders: () => [box(2, 2, 2)] };
// weapon (+ its projectile)
export const bolt = defineProjectile({ id: 'star_pip_bolt', speed: 30, radius: 0.15, life: 1.5, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0x39e6ff });
export const blaster = defineWeapon({ id: 'star_pip_blaster', franchise: 'star', label: 'Pip Blaster', kind: 'ranged', projectile: 'star_pip_bolt', fireRate: 5,
  buildMesh: (kit) => fkit(kit, 'star').panel(0.2, 0.25, 0.6, 'hull') });
// spell
export const zap = defineSpell({ id: 'star_zap', franchise: 'star', label: 'Zap', color: 0x39e6ff, glyph: 'Z', mana: 25, cooldown: 0.8,
  cast: (player, ctx, aim, level) => !!ctx.combat.fire('star_pip_bolt', { dir: aim?.dir, owner: player }) }); // truthy = cast
// prop
export const ball = defineProp({ id: 'champ_soccer_ball', franchise: 'champ', label: 'Soccer Ball', radius: 0.35, mass: 0.6, bounce: 0.6, shape: 'ball', kickable: true, carry: 'overhead' });
// mount
export const horse = defineMount({ id: 'realm_destrier', franchise: 'realm', label: 'Destrier', gait: { walk: 5, run: 13, accel: 30, turn: 6 }, jump: { vel: 14, airJumps: 0 }, swim: 'none' });
// craft
export const dart = defineCraft({ id: 'star_dart_fighter', franchise: 'star', label: 'Dart Fighter', model: 'fighter', speed: { min: 6, cruise: 16, boost: 26 }, turn: { yaw: 1.8, pitch: 1.2 },
  hull: 6, weapons: [{ projectile: 'star_pip_bolt', rate: 6, mounts: [[-0.8, 0.4, 1], [0.8, 0.4, 1]] }] });
```
No `buildMesh` = placeholder. Props spin a child `'spin'`; crafts bank child `'vis'`.


---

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

## Checkers (run from <project>; build only to /tmp/w5a_infra/dist; at most 2 heavy tests at once)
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


---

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


---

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


---

# Building a shared village

Put a Home Plot in the starting level. Put a Noticeboard with Town goals enabled in every area, including pocket rooms. On levels without a plot, the board restores the clock and equips the four tools. The first board in a level determines the task reward, calendar and whether a rank 3 ceremony can clear it. Make the ceremony level the credits target. Use labelled doors back to named entrances outside each destination.

Give each garden and room a distinct name. A room name ties together its furniture, and a bed name plus its coordinates selects the crop array. Watered beds grow even while away. A villager's name carries friendship and requests across rooms. Move in on day controls their first appearance.

The Home catalogue already supplies twenty pieces for each of sixteen themes, plus eighty shared pieces. The default pools contain 64 fish, 64 bugs, 30 finds and 24 crops. Include all eleven water types and all nine insect habitats for variety.

Run node dev/qa/g7_town.mjs and node dev/qa/w3_home.test.mjs. The former checks travel, wallet, donations, growth, festivals, save size and the ceremony. The latter exercises tool mechanics. The Buttonwood route models catches through kit APIs. Visit replays check access to each destination. Open-ended destinations have no mandatory goal star, so the Game Doctor warns about them.


---

# Arcade authoring

The Arcade Shelf stores 24 destinations and the Neon Concourse hub in `src/games/arcade/index.js`. Each row in the games table has a stable level key, a source board or custom builder, a door label, a mission and a gold time in seconds. The builder clones showcase boards before adapting their controllers and objectives. Give each row a workshop entry with a part type and a specific experiment. A level with `ext.editor.starter` offers **Make one like this** on its clear screen. Built-in starters open as independent single-level copies with campaign gates removed and the Notes panel open.

Table Tennis uses three close-up matches. Each umpire chair must stay closest to its own table. The win channels A, B and C light the three markers. Each channel has a rule that reveals the goal only when all three signals are on. Keep individual win-level flags off. Players leave each match with Esc and collect the star near the middle bleachers. Changing a points target or rival also calls for a new timing check in both control modes.

Cabinets supply `init`, `update` and `draw`. Their idle demos use virtual controls. Use `api.rnd` for game randomness and keep drawing free of state changes. During a campaign, cabinet records live in `arcadeBest`, mode records in `modeBest` and sports records in `scorecardBest` on the active save. Outside a campaign the local high scores remain available.

The Multicade's Prize Desk option opens the shop. The three scores in `src/ui/arcade/prizes.js` define each cabinet's bronze, silver and gold goals. The default target signal fires at silver. Best medals from doors and cabinets are worth one, two or three tickets each. An upgrade pays only the difference. The wallet subtracts the price of owned goods from earned tickets. Ownership and equipped cosmetics live in `arcadePrizes` on the same save. Keep item keys and prices stable when extending the shop.

Run these checks from the project root.

- `node dev/qa/g8_ladder.mjs` plays both paddle control models against three rivals and verifies that the star unlocks. It teleports between tables and to the star.
- `node dev/qa/g8_prizes.mjs` tests all eight cabinet gold scores with controller inputs, shop purchases and cosmetic toggles.
- `node dev/qa/g8_shelf.mjs` loads all destinations and checks medals, the starter action and the final gate with simulated clears.
- `node dev/qa/s4_game.mjs` checks cabinet lifecycles and storage failure handling.

Time targets for the adapted boards remain provisional. Loading a destination and submitting a simulated clear does not prove that its mission can be beaten in the target time.


---

# Racing and challenge courses

Keep a straight approach to a start grid. Reserve space for every grid slot, measure both track boundaries, and leave the slowest driver enough runway to clear a gap after a tow. Verify jumps on the last lap. Make each bend’s entry visible before the driver commits. On wall rides and loops check both the forward vector and the changing up direction. A camera tracking world up through the top of an inverted loop can obscure the road.

Grand Prix uses a copy of the selected track. Classic cup runs carry points across four rounds and save them separately by speed class. Starting a mission, trial, battle or practice run must leave those results alone. Pit Lane is a walkable practice scene. Use its doors to start a cup. Verify that a temporary practice selection does not follow the player into the cup. Clockwork staff recordings are retimed for the other speed classes. Preserve original timings when changing the track or regenerate the traces.

For a challenge course, align gate and map medal thresholds. Include a ghost lantern close to the start. Verify the mint staff run, personal best, medal pace and off settings. Staff traces are sampled from the successful path recorded by QA. The challenge player can display a reference before the first personal run. A retry clears only current-run state. Test a new save and verify that the personal record stays empty until a real clear.


---

# Testing an adventure

For a platform campaign, work outward from a plain central hub. Give each exit a readable landmark. Walk back through each named entrance and face the camera toward an open approach. Boss rooms need a readable cue, a safe observation position, and a repeatable opening for counterattack. Test a loss after the checkpoint and confirm that the boss, pickups and encounter state reset together. On doors requiring several types of collectible, test once just below the threshold and once exactly at it. Keep a route that finishes with the fewest available powers as well as one that revisits earlier areas.

In an RPG, give every trainer a unique identity across maps. Check the species, move set, level range and type coverage against each starter. Test both orders of a paired encounter and re-enter the map after saving. Keep card duel names exact because rule events can match the name of the duelist. Separate successful team construction from an actual battle victory when interpreting automated checks.

For a connected exploration game, inventory, map reveal and travel points belong to the save. Give each district a return route that still works without the next power. Check alternative district orders, then test the traversal and combat required to make those graph edges usable. Warp to an earlier checkpoint and verify the player's arrival height, facing, available powers and map state. The Underclock checker exercises all six permutations of the middle districts. Physical traversal needs additional playtesting.
