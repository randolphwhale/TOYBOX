# PLAN3.md — Toybox Builder v3: "The Ultimate Game Maker"
(Planned by Fable; saved by the integrator. User's request: docs/USER_REQUEST_3.md.)

Ground rules (from PLAN/PLAN2/CONTRACTS2/WAVE7): strict file ownership per stream; everything original (no real IP or look-alikes); sandboxed artifact (no network, no alert/confirm/prompt, localStorage may throw, no downloads); streams build to /tmp/<stream>/dist, never dist/.
"Movement feel is frozen" is lifted for exactly ONE stream per wave (the Feel stream), which keeps dev/A/movement.test.mjs green and justifies every tuning change with replay metrics.

USER DIRECTIVE ON CONTENT (applies to every content stream): the user's examples (karts, pet battles, cards, home decorating) are only *some* manifestations of an ideal that must show up everywhere. Every mechanic must be *filled with content* — real functional variety, depth, tuning, juice — never a token, rote or undercooked inclusion. Per-mechanic brainstorm docs in docs/design/mech_*.md list what "full" means for each existing mechanic; implementation streams must deliver against them.

## 1. Audit (what is weak today)
1.1 Camera (src/play/ThirdPersonCamera.js): auto-yaw purely time-gated (fights a chosen view); symmetric vertical dead zone (bobs on jump chains); 5 parallel rays, no side whiskers, thin occluders pop the camera in; no authorable camera hints; keyboard orbit = arrow keys as fake mouse pixels (LOOK_KEY_RATE 900) with no ramp/sensitivity/recentre; no invert/sensitivity/align options.
1.2 Controls (src/play/Input.js): hard-coded KEYMAP, no rebinding/schemes/glyphs; keyboard-only play second-class; LMB sets both action and attack.
1.3 Touch/phone remnants to delete: Input.js (_buildTouch, _touchRelease, TOUCH_HOLD, usingTouch, coarse auto-detect); Editor.js touchDown/Move/Up, pinch, touchpan; EditorUI.js phone layout, setPhonePanel, phoneAfterPick, touch tutorial copy; editor2.css "W5 phone layout" block (~line 329); PauseOverlay.js coarse(); Hud.js + hud2.css pause button and (pointer: coarse) rules; photo.js .tb-touch; Palette.js pointerType check.
1.4 Editor limits: scale caps disagree (gizmo 0.25–50 in Editor.js ~232, props panel 0.25–8 in PropsPanel.js ~133); scaling single-selection only; textures stop tiling (land_themes.js ~200/230 fixed UV multipliers, franchise fkit.panel stretched faces, water grid capped at 40 segs, fixed-count decor detail); parametric caps in land_curves.js (spiral ≤3–4 turns, radius ≤8–14, length ≤20, rise ≤6); motion is A-to-B only (pathProps in contraptions.js); events = 8 lettered channels, no "all 6 coins" condition, no appear/vanish for arbitrary parts, no visual wires/rule list; ~55 fixed land shapes, no poly prism/sculpt/ribbon; LevelStore validate/minify drop unknown fields, clonePart keeps only id/type/pos/rot/yaw/scale/props, unminify renumbers ids.
1.5 Enemies: mostly notice-and-chase with random wander; non-deterministic; Patroller only a half-length; no waypoints, leash/territory, or ignore-player mode.
1.6 Water: one 4×1×4 box part; one level-wide tide plane; no shapes, moving bodies, currents; swimming assumes flat surface → floating water impossible.
1.7 Verticality: only ledge grab/climb; no ladder/pole/net/bars/rope.
1.8 Game layer: hub.js/App.travel hop levels but no project, world map, unlocks, persistent collectibles, save slots; title screen is the editor's; dialogue is '|' lines; cutscenes code-only; persistence scattered over ~15 keys.
1.9 Menus: garage panel (garage.js ~515–535) edge-detects inp.move inside per-substep panelStep then zeroes move → held key re-fires (user-reported too-fast scrolling). Same pattern npc.js ~174, satchel.js ~252, party.js. No shared nav.
1.10 Thin franchises: carni 47, cloud 51, dune 52, fern 56, frost 56, star 59, crumb 60, fold 64, tide 64, stomp 68 vs volt 116, gulch 127, gloom 129, champ 135, realm 164 (approx id: counts).
1.11 Seed systems: few vehicle handling models; racing has rings/rivals only; pals one verb, no battles; no cards/home/fishing/RPG; music.js 51 lines.
1.12 Build: inlineDynamicImports → one ~5.8 MB app.js; all franchises imported eagerly.

## 2. Vision
A player builds, in the browser, a complete original game and hands it over as a game: title screen, save files, hub world, worlds of levels with unlocks, story and cutscenes, minigames, credits — in any genre: 3D platformer, challenge platformer, kart racer, creature-battle RPG, cosy village, or a mix.
Pillars: (1) Platforming feel first (camera, controls, moveset at mainline bar, replay-regression-tested). (2) Editor revolution: anything moves along any path; anything reacts to anything via rule cards; terrain and water shaped not block-limited; limits are budgets not caps. (3) Player revolution: richer moveset and verticality, deterministic obstacle-course enemies, full water levels, a front end for playing games. (4) Game-maker systems: a Game layer plus opt-in kits per game: Kart, Battle, Cards, Home, RPG, Challenge.
Quality bar: 60 fps on mid-range laptop iGPU; zero camera-in-wall frames; uniform menu nav; every part scale-correct; every label/description written; every system bot- and checklist-playable start to finish.

## 3. Architecture and contracts
3.0 Level format v3 (version stays 1, backward compatible)
- Per-part extensions in props keys starting with `$` (survive clonePart/undo/copy/minify): `$motion` (3.1), `$group` (string|string[]), `$hidden`, `$pid` (persistent id for saves), `$ai` (3.3), `$tags`.
- `level.ext = { v:3, rules:[], vars:{}, dialogues:{}, cutscenes:{}, camera:{}, kart:{}, battle:{}, home:{} }` passed through validate/toJSON/minify (key `x`)/unminify.
- References by NAME (groups, paths, channels, entrances), never part id.
- Channels free-form names; editor autocompletes, A–H remain defaults.

3.1 Motion — src/motion/
- Path.js (pure): `makePath({pts, closed, curve:'line'|'smooth'|'round', nodes:[{wait,speedMul,signal}]})` → `{length, at(s,out), tangentAt(s,out), nearest(p), nodeS[]}` arc-length parameterised.
- Mover.js: `attachMover(entity, spec, ctx)` drives via entity.setPose (moves colliders, carries riders). Phase from ctx.time → deterministic, resync on restart.
- `$motion` = `{ kind:'path'|'line'|'orbit'|'spin'|'bob'|'swing'|'wave', pts?, track?:'<path_track name>', mode:'loop'|'pingpong'|'once'|'onSignal', speed|period, ease, phase, delay, orient:'keep'|'follow'|'bank', channel?, startOn?:'touch'|'rule', carry:true }`.
- `path_track` part (named shared path; `distribute:N` evenly phased followers).
- `ctx.motion = { attach, get(entity), start(group), stop(group), reverse(group), setSpeed(group,k) }`; World attaches after spawn for parts with $motion. moving_platform offset props work via adapter. Gravity actors: `rail:'ground'` sets desired horizontal velocity.

3.2 Rules — src/logic/
- Groups.js: index by $group/auto-group: count, alive, collected, forEach.
- Rules.js compiles ext.rules: `{ id, name, when:{on, group?, n?, channel?, zone?, var?, op?, value?, every?, flag?}, if?:[...], then:[{do, group?, channel?, value?, delay?, text?, target?}], else?:[...], once:true }`.
- Triggers: levelStart, timer, every, collectedAll, collectedN, collectedAny, defeatedAll, defeatedN, enter, leave, stoodOn, hit, broken, channelOn, channelOff, varCompare, itemHeld, talkedTo, moverArrived, objectiveDone, checkpoint, gameFlag.
- Actions: appear, vanish, toggle, motionStart, motionStop, motionReverse, open, close, setChannel, pulse, setVar, addVar, spawn, give, take, say, playCutscene, cameraHint, music, sky, weather, waterLevel, teleport, checkpoint, hurt, win, lose, setGameFlag, startBattle, startRace.
- Entity contract: def.emits/def.accepts; entity.onRuleAction(verb,args,ctx); generic World `entity.setActive(on,{fx})` (hide mesh, disable colliders, pause update) used by appear/vanish/$hidden.
- `ctx.rules = { fire(trigger,payload), vars, groups, debugLog }`; ≤64 actions/frame, cascade depth 8.
- Editor UX (Wave 2): Rules panel of plain-sentence cards with dropdowns; Wire tool (drag part→part makes a card with sensible default); coloured wires on selection; "Group as…" with count badge; test-fire; live rule log in play (F9).

3.3 Enemy behaviours — src/systems/behaviors.js + hook in src/parts/enemies_base.js
- `$ai = { mode:'native'|'path'|'pace'|'loop'|'circle'|'sentry'|'timed'|'hop'|'guard', aggro:'native'|'never'|'inZone', zone?, leash?, speed, pause, period, phase, facing:'travel'|'fixed'|'player' }`. Non-native → behavior.step(dt) replaces think(dt); model/anim/stomp/contact unchanged. Clockwork: ctx.time, no RNG; seeded ctx.rng replaces Math.random in enemy code over time.
- `territory` volume part (named box/cyl); native AI with zone steers back and drops aggro outside; guard returns home. `formation` part: N enemies along a path, evenly phased.

3.4 Water — src/water/, src/parts/water.js, src/systems/tide.js
- Non-solid volume shapes: sphere, capsule, poly (extruded polygon), overlap-only. Flags water:true, waterMode:'pool'|'blob', current, vel (from mover). body.water gains {mode, inside, exitNormal, vel, current}.
- Parts: water (box, unlimited scale), water_round, water_blob (floating sphere/ellipsoid), water_tube (path-swept), water_poly (brush lake), water_sea (level-wide), current, whirl, bubble_stream, waterfall. All accept $motion.
- Rendering: shared material, world-space ripple UVs, distance-capped tessellation, wobble shader for blobs, underwater tint/fog (src/water/underwater.js).
- Player swim (src/play/player/swim.js): pool = surface swim, dive, underwater dash, breach jump; blob = free 3D swim, no gravity, exit leap along exitNormal, carried by body velocity. Optional air meter. Rule actions waterLevel, drain.

3.5 Terrain — src/terrain/, src/gfx/meshkit.js, src/collision/
- World-scale UVs: `kit.boxUV(geo, scale, metresPerTile)`; all scalable defs build through terrainGeo/boxUV; `kit.repeatAlong(builder, length, pitch)` for repeating detail; enforced by dev/qa/gallery.scale.mjs.
- One `def.scaleLimits` (default [0.25, 64]) for gizmo and panel; number props gain `soft:[min,max]` (slider) and `hard` (typed). Triangle budgets: warn >20k/part, stop at 60k. Spiral turns 0.25–40; radius/length/rise to 64.
- Shapes pack src/terrain/shapes.js (~60 universal shapes, every style): slopes 15/30/45/60, inner/outer corner ramps, cone, dome, bowl, arch, tunnel, walk-in pipe, torus, hex, prism, curved wall, cliff, overhang, spiral stair, loop.
- terrain_patch: N×N heightfield (≤64×64, base64 Int8) on the surface collider; brushes raise/lower/smooth/flatten/paint.
- terrain_poly: polygon footprint extrusion with bevel/top style; new SOLID poly-prism collider.
- terrain_ribbon: road/wall/tube swept along a path with width, bank, roll per node (curvekit.js); basis for kart tracks.

3.6 Climbing — src/play/player/climb.js: collider flag climb:'ladder'|'net'|'pole'|'bars'|'rope'; states ladder (up/down/slide/jump-off), pole (climb/spin/leap), hang (bars/ceilings), plus ledge.

3.7 Game layer — src/game/
- GameProject.js: `{ format:'toybox-game', v:1, id, title, author, cover, titleScreen:{bg level, logo text, style, music}, worlds:[{id,name,hub,levels}], levels:{[id]:{name,min}}, start, unlocks:[{target, needs:{stars?,flag?,cleared?}}], systems:{rpg,battle,cards,home,kart}, story:{dialogues,cutscenes}, saveSlots:3 }`; stored deflated under toybox.games.v1 (CompressionStream path in LevelStore), memory fallback; export/import text code.
- GameSave.js: toybox.save.<gameId>.<slot> = {flags, vars, stars, got:{[levelId]:[$pid]}, inventory, party, cards, home, stats, playtime, at:{level,entrance}}; ctx.save API; World ghosts collected items.
- GameRunner.js: boot → title → file select → start/hub → travel via App.travel → level-clear card → credits. Link targets `game:<levelId>#<entrance>`; `entry_point` part.
- Dialogue trees ext.dialogues[name] = {nodes:[{id, say, who, choices:[{label,goto,if,set}], goto, do}]} (legacy '|' still parses). Cutscenes ext.cutscenes[name] = {tracks:[shots, actor paths, captions, signals]} played by director.js.
- UI src/ui/game/{TitleScreen,FileSelect,WorldMap,LevelClear,Credits}.js; editor src/editor/game/* (Wave 2).

3.8 Camera — src/play/camera/ (ThirdPersonCamera.js stays as thin facade, same API)
Rules: (1) manual input always wins; auto-align suspended 2.5 s after manual look, never opposes it. (2) align-behind only while moving, rate ∝ speed × lateral angle, never swings when running toward camera; strength Off/Low/Normal/High. (3) vertical tracking holds platform line on jumps, follows on landing (0.35 s ease) or when hero leaves a screen safe band; leads down on long falls. (4) ledge peek / slope pitch assist only without manual pitch. (5) sphere cast + whiskers ±15°/±30° that pre-rotate yaw before occlusion; fast pull-in, slow ease-out; never inside solids. (6) thin occluders (depth along ray <1.2 m or def.camThin) dither-fade (src/gfx/occluderFade.js). (7) three zoom presets + recentre-behind key. (8) keyboard orbit with acceleration ramp and own sensitivity; invert X/Y.
Modules: CameraRig.js, follow.js, autoAlign.js, collision.js, volumes.js, modes.js. Modes: aim, flight, mount, kart, swim, climb, battle, fixed, rail, side2d, topdown. `cam_volume` part (box/cyl, priority, blend): mode hintYaw|fixed|rail|side2d|topdown|lookAt|zoom, allowManual.

3.9 Controls — src/input/
- Bindings.js: action map, contexts (foot, vehicle, menu), profiles, conflict detection, toybox.controls.v1.
- Keyboard+Mouse: WASD, mouse look, Space jump, Shift crouch, LMB attack, RMB aim, E interact, Q swap, F cast, wheel zoom, C recentre.
- Two Hands on Keys: left WASD/Space/LShift/E/Q/F; right arrows orbit, / attack, . aim, , cast, RShift recentre, Enter interact, ; and ' zoom; alternate preset IJKL orbit.
- Interact and attack separated (LMB no longer = action). glyphs.js glyph(action) for every HUD prompt.
- MenuNav.js: shared menu navigation, 320 ms initial delay, 110 ms repeat, per render frame from raw key state, never per substep, never reads input.move.
- src/ui/ControlsPanel.js: scheme picker, rebinding, sensitivities. Gamepad as-is. Touch deleted.

3.10 Bundle: drop inlineDynamicImports; manualChunks with fixed names (assets/app.js core+meadow, assets/three.js, assets/fr-<id>.js ×15, assets/kit-{kart,battle,cards,home,rpg}.js, assets/games.js); build-time manifest src/franchises/manifest.gen.js; `await registry.ensureFor(level)` before World build. GATE: Wave 0C ships a two-chunk probe; integrator confirms the artifact serves sibling JS; else single file with lazy construction.

## 4. Content expansion (~2,700 → ~6,500 parts, plus non-part content)
- Vehicles: ~90 drivable across 15 handling classes via defineVehicle({class, stats}) in src/systems/vehicles/: drift kart, bike (lean, wheelie), buggy/monster truck (suspension), hover (strafe), boat/jetski, submarine, plane (stall, loops), helicopter, glider, tank (turret), walker mech, rail cart, sled/board, airship, rocket.
- Kart toolkit: ~120 track pieces (straights, curves, banks, hills, loops, corkscrews, anti-grav ribbons, splits, jumps, glide ramps, underwater, shortcuts, gates); track physics in ribbon-surface coords; drift with 3 mini-turbo tiers, slipstream, start boost, ramp tricks; 24 original items with position-weighted tables; 12 AI personalities, 3 speed classes + mirror; cups/GP, time trial with ghosts, balloon battle; 16 built-in tracks in 4 cups; kart parts via garage.
- Pet battles: 16 original types with chart; 320 moves (20/type) from ~45 effect primitives (priority −3..+3, 10 statuses, 8 field effects, multi-hit, drain, recoil, charge, guard, switch); 180 species; 60 abilities; 40 held items; party 6 + storage; levels to 50; learnsets; capture; NPC trainers (party, AI tier, sightline challenge, reward), encounter zones, 3 AI tiers, almanac.
- Cards: 600 cards generated from the registry with thumbnail art, 5 rarities + foil; 16 franchise boosters + themed packs earned in play; binder with set completion; dust crafting; NPC trades; original card game "Shelf Scuffle" (4 slots a side, energy ramp, ~40 keywords, 20-card decks, NPC duelists).
- Home and cosy (maker-enabled via home_plot): in-play decorate mode (making.js placement engine); 400 furniture (16 sets × 20 + 80 base), 60 wall/floor finishes; rotating shop; fishing (60), bug catching (60), digging (30); museum; villagers with schedules and requests; gardening (24 crops).
- RPG layer: 6 stats, levels, equipment stat blocks on existing gear, inventory; 60 consumables; loot tables; enemy levels; quest editor (14 step types); dialogue trees; skill trees (17 heroes × 12 nodes); companions; map screen.
- Challenge and vertical kit (~100 parts): path saws, timed crushers, laser sequences, sequence blocks, beat blocks to BPM, flip panels, rotating bars, timer bells, gem-ring challenges; ladders, nets, poles, bars, ropes, wall-kick shafts; instant retry, medals, ghost replay, clear conditions; 40 deterministic obstacle-course enemies.
- Player: side flip, backflip, spin, roll, pound-jump, swim suite, climbing; 24 original power suits; always-on blob shadow.
- Audio: adaptive procedural music for 16 franchises, 60 new SFX. Party micro-games 8 → 24.
- PLUS everything in docs/design/mech_*.md (per-mechanic brainstorms: weapons, spells, mounts, sports, crafting, garage, stable, style, fusion, stickers, Daily Box, hatchery, decathlon, dogfights, heroes/costumes, NPC/shops/quests, weather/time, logic, stealth, elements, etc.).

## 5. Per-franchise expansion — parity checklist (each of 16)
All 60 universal terrain shapes in its style + ≥40 signature land/decor; ≥24 enemies (≥10 clockwork obstacle-course types), 2 minibosses, 2 bosses; ≥20 mechanisms (6 signature); ≥12 items; ≥6 vehicles/mounts incl. one kart and one class-unique ride; 8 themed track pieces + 1 full kart track; 12 battle species + its type's 20 moves; 6 legend cards; a 20-piece furniture set; 4 fish + 4 bugs; 6 townsfolk with dialogue trees + one quest chain; 2 power suits; a music theme; 3 showcase levels (tight course, open explore, signature mechanic).
Scale: ~+150 parts each for carni, cloud, dune, fern, frost, star, crumb, fold, tide, stomp; ~+100 for volt, gulch, gloom, champ, realm; ~+120 meadow (challenge kit).
Flavour: meadow challenge canon, beanstalks, burrows; star gravity fields/planetoids, zero-g water blobs; realm sieges, dungeon keys/doors; tide underwater levels, ship decks on paths; gulch rail networks, trains; gloom light-and-dark rules, mansion puzzles; fern vine climbing, stampedes; volt grind rails, wall-run towers; champ tournaments, kart home track; crumb giant-kitchen physics, soup lakes; frost ice slides, avalanche runs; fold fold/unfold terrain; dune sand flows, mirror light puzzles; stomp scale-shift; carni rides on paths, rhythm courses; cloud wind lanes, airship convoys.

## 6. Polish, playtest and optimisation (new harnesses under dev/qa/)
- replay.mjs (fixed-step input record/replay; needs ctx.rng/ctx.time determinism; golden replays per showcase must finish).
- camera.metrics.mjs: camera-in-solid 0 frames; hero occluded <0.5%; yaw jerk p95 bounded; auto-rotation during manual input 0; hero in safe rect ≥98%.
- menu.nav.mjs: every panel at 30/60/144 fps: tap = exactly one move; 1 s hold ≤8 moves.
- gallery.scale.mjs: every scalable def at scale 1 and 6; UV density ratio within 15%. gallery.thumbs.mjs pixel-hash baseline.
- level.compat.mjs (existing showcases same entities/positions after 5 s), rules.fuzz.mjs, save.roundtrip.mjs, battle.sim.mjs (100k AI battles; flag moves >58% win contribution), kart.ai.mjs (every AI finishes every track ≤130% par, ≤2 stuck recoveries).
- perf.budget.mjs per showcase: draw calls ≤350, triangles ≤600k, sim ≤4 ms, heap growth ≤5 MB over 10 play/exit cycles. bundle.budget.mjs: initial JS ≤1.8 MB, franchise chunk ≤400 KB, boot-to-title ≤2.5 s (≤6 s at 4× throttle).
- originality.lint.mjs (blocklist of real names), text.lint.mjs (every def label+description, every prop label+tip). dev/A/* stay green.
- Human checklists docs/qa/*.md: first 10 minutes; each editor tool; building a 3-level game from scratch; each kit start to finish; each control scheme through the same 5 levels.
- "Is this exactly best?" rubric (0–2 each, ship ≥17/20): discoverable; fewest steps; sensible default; immediate feedback; reversible; consistent with siblings; works on both control schemes; no arbitrary limit; reads well at a glance; fun/satisfying. Low scores → docs/BUGS3.md with file:line.

## 7. Execution schedule
Every stream: owned files only, CONTRACTS3.md + relevant design doc; one-line hook requests appended to docs/HOOKS3.md; report <300 words. After each wave: integration gate (merge, hooks, full harness, update CONTRACTS3.md) + QA mini-wave (3 test-only streams → dev/qa tests + docs/BUGS3.md; fixes go to owners next wave).

Wave B — Design (docs only, parallel with Wave 0) → docs/design/: camera.md, controls.md, feel.md, editor_ux.md, rules_vocab.md, kart.md, battle.md, cards_home_rpg.md, franchises_A.md, franchises_B.md, originality.md, PLUS per-mechanic brainstorms mech_*.md.

Wave 0 — Contracts and purge
- 0A Touch purge + editor registries: src/play/Input.js, src/editor/{Editor,EditorUI,Palette}.js, src/editor/editor2.css, src/ui/{PauseOverlay,Hud,photo}.js, src/ui/hud/hud2.css; new src/editor/tools/registry.js, src/editor/panels/registry.js.
- 0B Contracts + engine hooks: src/core/{constants,LevelStore}.js, src/play/{World,Entity}.js, src/App.js; new stubs with final signatures in src/motion, src/logic, src/water, src/terrain, src/game, src/input, src/play/camera; CONTRACTS3.md.
- 0C Bundle: vite.config.js, src/registry.js, src/franchises/index.js, src/main.js, index.html; dev/build/manifest.mjs.
- 0D QA skeleton: dev/qa/*.

Wave 1 — Engine and feel cores: 1 Camera (ThirdPersonCamera.js, src/play/camera/*, src/gfx/occluderFade.js); 2 Controls (Input.js, src/input/*, src/ui/ControlsPanel.js, PauseOverlay.js); 3 Feel+moves (PlayerController.js, PlayerModel.js, src/play/player/*, dev/A/movement.*); 4 Collision (src/collision/*); 5 Motion (src/motion/*); 6 Rules (src/logic/*, src/play/Signals.js); 7 Water (src/water/*, src/parts/water.js, src/systems/tide.js); 8 Terrain (src/terrain/*, src/gfx/{meshkit,materials,curvekit}.js, src/parts/land*.js); 9 Game core (src/game/*, src/ui/game/*, src/systems/hub.js); 10 Behaviours (src/systems/behaviors.js, src/parts/enemies_{base,ai}.js, src/parts/volumes.js); 11 Engine services (Actor.js, GameState.js, staticBatch.js, src/gfx/{instancing,actorBatch,particles}.js).

Wave 2 — Editor revolution, menus, HUD: editor core; editor shell; palette+props; motion tool; rules+wires; terrain+water tools; volumes+behaviour UI; game editor; story (dialogue/cutscene editors); HUD shell + glyph prompts; menu migration to MenuNav (garage, satchel, shop, stable, style, fusion, stickers, party + their panels).

Wave 3 — Game-maker systems: vehicle classes; kart track+physics; kart rules (items, AI, GP, ghosts); battle engine; battle world; cards; home; RPG; challenge+vertical kit; suits+heroes; audio. Plus mechanic-depth streams from docs/design/mech_*.md.

Waves 4A/4B — Franchise expansion (each stream owns src/franchises/<id>/** only); 4A thinnest eight, 4B the rest + meadow; accept parity checklist, gallery.scale, smoke 0.

Wave 5 — Built-in games and onboarding (src/games/<name>/**): flagship hub platformer worlds 1–3 and 4–6; Grand Prix 4 cups; pet-battle RPG; challenge pack 30 levels; cosy village; tutorials; front end/library/attract mode.

Wave 6 — Polish loops (no features, ≥3 loops of ~10 streams: camera/controls, movement, editor UX, menus/text, perf, bundle/boot, visual gallery, kits playthrough, franchises A, franchises B). Exit when budgets green and rubric ≥17.

Wave 7 — Release candidate: full regression, artifact packaging check, originality review, known-issues list.

## 8. User quality standard (added 2026-12-17, from the user)
"*Every* piece should *not seem like it is from an incomplete or glitched game* no matter *how* big or small you make it within the limits the game allows, and every piece should similarly feel right in interacting with others." Example: the spiral castle pillar + staircase is best used hugely oversized (a giant staircase you fight up), but scaled large with the free-size tool ('3') its faces/shadows flicker and it looks wrong. Required harnesses: dev/qa/scale.sweep.mjs renders and plays EVERY part at min, 1x, 4x, 16x and max scale (and non-uniform scales), checking z-fighting/shadow acne/peter-panning, texture density, detail repetition, collider-vs-visual match, walkability at size, LOD/triangle budget, thumbnail; dev/qa/combo.mjs places random pairs/stacks of parts touching and overlapping and checks seams, flicker and collision. Shadow bias/normal bias and shadow camera must adapt to scale. This is a gate for Waves 4 and 6.
