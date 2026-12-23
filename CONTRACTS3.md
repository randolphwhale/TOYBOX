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
| `$size` | 's' \| 'l' \| 'xl' | creatures only (`src/parts/sizes.js`): the chosen fixed size, stored next to the matching uniform `scale`. Gives the name (“Big Wobbler”) and any per-size `def.sizes` look / setup. Missing = Normal, or a custom scale from an older level (kept as is) |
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
