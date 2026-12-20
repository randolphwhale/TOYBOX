# Codex continuation brief — Build 42

## The goal

Deliver a complete, polished, original desktop-browser 3D game-maker and platformer, with rich interconnected systems, approachable editing and deep control. The user's emphasis is vertical improvement: make existing systems richer and integrate them. The user expects every piece to be as thoughtfully designed as the best pieces. The current milestone is system completion, followed by a fresh complete catalogue, gameplay, balance, optimization, UI and release pass. The project already contains many systems; do not start over.

The full `Toybox-Roadmap.md` in this folder is the requirements and historical backlog. `Toybox-Update.md` contains build-by-build user-facing descriptions. Older counts and historical plans are valuable context, but the current source and recent evidence supersede earlier statuses. Some earlier requests have partial implementations. Check the actual behavior before classifying them.

## Latest tested baseline

Build 42 • [Borrowed Wings and Melt and Set](qa/release/build42/README.md). The [roadmap](Toybox-Roadmap.md) records pending work and the [player guide](Toybox-Update.md) covers the latest changes.

### Build 41

Build 41 • [Mothlight Lane and Polygon Studio](qa/release/build41/README.md). The [roadmap](Toybox-Roadmap.md) records pending work and the [player guide](Toybox-Update.md) covers the latest changes.

### Build 40

Build 40 adds Orchard Post and the exported Signal Hill and Tumbling Ferry courses. Start with [the checkpoint and its evidence](qa/release/build40/README.md), [moving geometry](qa/release/build40/gravity/README.md) and [conditional contacts](qa/release/build40/special/README.md). The earlier Build 38 and 39 figures below describe their own runs. Preserve the old records.

[Climbing, ledges and trail alignment](qa/release/build40/climbing/README.md) include a Build 39 speed replay, failure cases, before-and-after browser captures and instructions. The climb context must change with the grip on the same frame. Keep the HUD, opening card and pause guide in sync. Carry the grip in its support frame. Check a landing again as the support moves. Keep the trail history in world space. Sample final posed sockets after gravity and view transforms. The motion cap remains 1/20 s.

[Sunny Side Up](qa/release/build40/world1/README.md) records the campaign restart, the canal keyboard route, the grass rim, NPC walking and the Mascot camera. Test entry and exit as well as the interaction. A result screen can keep its old Input when rebuilding a World. A sign borrows the view but keeps its movement bearing. A keyed release in the shared tracker takes priority over the play input’s cached state. See [the Clover Common door](qa/release/build40/topiary/README.md) for the low-obstacle hang and clearance tests.

The repeated terrain test reported 17 excessive geometry costs both here and on unmodified Build 39. Keep those cases open until the section meshes have been corrected and tested with detailed selection, collisions, imports and rendered checks.

Key changes live in `src/kits/view/laneReturn.js`, `src/play/player/sockets.js`, `src/play/actorFrame.js`, the moving support code in `src/play/gravity.js` and `src/play/terrainGravity.js`, and the conditional contact helpers in `src/parts/clockworkContacts.js`. The return preview and actual transfer must agree on the support, destination orientation and clearance. Keep the original per-level choices. An open gap can still be an intentional jump. A cancelled door must release only its own hold.

For new checks, `python dev/qa/record.py ../evidence40 view40 special40 moves40 power40` writes commands, input hashes, output and exit status to a new directory. Inspect assertions and logs before updating coverage. Use a separate fresh directory for `encounters roster`, then run `python dev/qa/report40.py ../encounters40 --out ../encounters40.csv` if you used that name. Keep the historical report scripts away from the archive during new work. The source, standalone file and examples can be checked and zipped with `dev/build/checkpoint.py` after a clean build.

### Earlier baselines

Build 39 corrected a real user-reported Ribbon Moon figure-eight rendering error. Pip's collision root stayed on the surface but local-Y stair smoothing compared coordinates across rotating gravity frames, producing visible sinking and hovering during running. PlayerModel now uses world displacement projected along the previous/current up bisector, suppresses artificial step correction on continuous orbital supports, and avoids seat smoothing when mounted. See `src/play/PlayerModel.js`, `src/play/gravity.js`, and `qa/release/build39/`. At 20, 30, 60, 120 FPS the tested root offset was zero to recorded precision; physical error was at most 0.0051 units. Actual rendered triangle samples differed by up to 0.033 units. Four enemy types and four ride types passed targeted alignment tests. These are root measurements, not proof that every animated boot or attack is perfect. Chromium offline running test passed; ordinary step smoothing still eases.

Build 38 had 134 tracked boss/mini-boss surface combinations (67 identities × sphere/cylinder). All completed under specific simulated controls and arena settings. 106 stars and 26 other pickups were collected; two Twin Tugs encounters verified both partners defeated. See `qa/release/build38/encounters.csv`, test logs, and README. This is completion evidence, not exhaustive attack-phase coverage or a human balance pass. Orbit Trials has 26 editable arenas. All openings were tested offline with Chromium. Stage 1 gravity is suitable for parallel progression into Stage 2, but remains open for concrete bugs and complex combinations.

Ordinary enemies: Build 37 screened 532 entries (498 registered as enemy actors at runtime), 397 enlarged, 279 with installed pace behavior; 416 ordinary types passed 14,976 synthetic boundary checks. Total including 20 runtime-discovered bosses: 15,696 checks. Build 38 approached the 116 skipped entries on foot and mounted, short runs only; 27 had no damage request, spawn or contact-active parent. Eight of those received separate successful rider landings. `qa/release/build38/follow-up.txt` is the remaining special-piece starting queue; read the rider logs too. Presses, Sweepbot and several bosses received attack-specific fixes. 144 pulse samples, 192 moving-press boundary checks and 360 attack-window checks passed. Short generic approaches cannot validate all behavior. The game remains a development build.

## Next priorities

1. **Gravity targeted follow-through, alongside Stage 2:** complete the special-piece review in follow-up.txt, including non-damaging/rideable pieces and actual conditional attacks. Check linked, concave, irregular, tilted and moving terrain, gravity transfer between fields/planetoids, sizes and custom behavior, all boss phases including summoned actors and unique mechanics, all projectile/FX/shadow orientations, and combined interactions with enemies, possession, mounts, karts, spells, top-down/2D/first person cameras, switches and doors. Verify rendered position and contact separately. Use coherent adversarial editable courses. Document physically unreasonable boss/terrain combinations. Do not require beating a boss with an ill-suited arena, but test it on an arena where its native mechanics make sense. 
2. **2D flip and camera:** test changing lanes, moving supports, riders, carried objects, overlapping camera/move rules, blocked returns, death and transitions during excursion. Graceful transitions should retain sensible input intent so holding a direction cannot oscillate between zones. Check flip return preview with actual moving obstacles. Check C camera snap, loop/track cameras, first person, top-down with changed gravity, and diagonal wall push/animation regression as needed.
3. **Polygon Studio:** finish reusable assets and shared-vs-independent instances, pivot, material palette, collision preview, sensible primitive hitboxes/permeable decor, import/export portability, invalid inputs, scaling and editor usability.
4. **Possession:** review almost every eligible enemy, designing bespoke native moves, appropriate animations, on-screen controls, meaningful limits, restoring original behavior and rewards, death and exit. Avoid mechanically identical clones. FPS equipment and mechanics should be well integrated with ordinary play. Include first-person thematic enemies and hazards (original sniper nests and cover pieces, etc.), ammo/reload/accuracy and configurable health/recovery. Ensure first-person play works on unusual gravity.
5. **Story and editable rules:** RPG branching quests, companion pairs and friendship/morality, context-sensitive conversations, conditions, endings and New Game Plus, persistence and per-game configurable pets/moves/learning levels, stats, combat, supplies and progression. Respect per-game, level, area and piece controls, including movement restrictions, occlusion preferences, hidden/invisible/false terrain and maker-note availability. Maintain older saves. Present pros/cons of merging Exploration and RPG quest tools (see Build 35 roadmap note) before any consolidation. 
6. **Transparent pipes:** branching direction choice while inside, hazards, enemies, varied/moving networks, camera and gravity-aware entry/exit. Test all relevant combinations. Complete lifecycle and failure handling before calling this feature finished.
7. **Reassess system completion:** verify remaining systems and integrations, including Music Room (accessible but deep composition, area/event fades), seasonal calendar/time-of-day encounters and cozy furniture/homes, pet selection/follow/battle/UI, level/sub-area persistence with editable gateways and orbit transitions, rules/events, kart arbitrary gravity-defying tracks. Use the detailed roadmap for all scope and prior feedback.
8. **Full catalogue and play overhaul:** design, visuals, mechanics, editing freedom, resize/rotation/behavior combinations, collision and hitboxes, distinctiveness, balance, gamefeel. Review every piece, including older additions. The user specifically dislikes redundant hazards; keep meaningful configurable hazard types and an ambitious varied collection of 100 or more as applicable. No flicker, bad cracks, or stretched-piece glitches. Older suits should change gameplay substantially where appropriate, spells/fusions/weapons/mounts have distinct reasons to choose, pets receive thoughtful original visual identities. Kart handling, slopes, loop cameras, acceleration and turning deserve focused gameplay work. Recompute editing and resize queues; do not present numbers from old updates as live.
9. **Optimization and release:** browser game without feature removal or visual compromise. Aim for Odyssey-scale semi-open worlds with negligible freezes. Profile Arcade and very large levels, visibility/streaming without popping or permanently disappearing, render and simulation cost, GPU draw calls and triangle budget, multiple hardware profiles. Fix text overlap, clipping, menus and consistency across all screens/resolutions. Test the full collection, Unboxing, tutorial levels, save/load/export/migration, Windows 11 Firefox and Chromium. Distinguish real-time measured performance, offline headless checks and human play. Independently inspect visual and mechanical quality. Only call the game complete once these gates are actually satisfied.

The user has supplied numerous examples as indicators of system-wide issues rather than isolated tickets. The detailed roadmap and original notes preserve their intent. New major systems are limited to the stated system-complete scope; incremental additions and integration are welcomed after that.

## Useful regression commands

Run from toybox/ after installing dependencies. Some historical scripts intentionally probe failures or rely on old assumptions; inspect their README/arguments and preserve the baseline before updating them.

```sh
# Latest gravity visual bug
node dev/qa/ribbon39.mjs
node dev/qa/mesh39.mjs
node dev/qa/actors39.mjs
node dev/qa/gravity23.mjs
node dev/qa/surface25.mjs
node dev/qa/riders25.mjs
node dev/qa/spin31.mjs
node dev/qa/flip37.mjs

# Boss and attack coverage
node dev/qa/pulse38.mjs
node dev/qa/press38.mjs
node dev/qa/windows38.mjs
node dev/qa/contact37.mjs
node dev/qa/arena33.mjs
node dev/qa/clock35.mjs
node dev/qa/giants36.mjs
node dev/qa/replay36.mjs
node dev/qa/duel37.mjs
# Run roster38.mjs twice with SHAPE=moon and SHAPE=column
# For fresh encounter logs, use report40.py as described above.

# Browser (requires Puppeteer and a Chromium executable)
node dev/qa/browser39.mjs
node dev/qa/browser38.mjs

# Audit (inspect arguments/outputs before running)
node dev/qa/edit_audit.mjs
node dev/qa/resize24.mjs
node dev/qa/arcade20.mjs
node dev/qa/w3_chunks.mjs --dist dist40
```

For fresh reports, preserve the existing logs and redirect newly generated evidence to a new build folder. report38.py verifies saved evidence; it does not by itself replay the encounters. Browser scripts may use paths like ../pass39 for screenshots. Follow script-specific environment variables and build layout. The machine that generated the evidence used headless Chromium with software graphics; do not extrapolate its results to a real Windows laptop. No external server is needed for the exported HTML.

## Architecture pointers

The original HANDOFF.md, CONTRACTS3.md, docs/design/, docs/handbook/ and docs/USER_REQUEST_3.md document the architecture, original requirements, existing registries and design principles. 
- src/play/World.js and PlayerController.js coordinate actors, collisions, physics and game updates; PlayerModel.js controls Pip visuals.
- src/play/gravity.js, orbits.js, surfaceMoon.js, terrainGravity.js, pulseMesh.js and contactShape.js handle unusual gravity and contact.
- src/franchises/ and src/parts/ contain the catalogue and native behavior.
- src/kits/ and src/systems/ contain gameplay and maker systems.
- src/editor/ and the game templates implement authoring/UI; src/game/ contains projects.
- dev/build/kitchunks.mjs and vite.config.js preserve lazy loading. dev/build/offline.mjs creates the single-file distribution. Generated manifests are large; avoid dumping them into agent context.
- docs/editing-review.csv is a design-question queue, not a list of proven missing functionality. Recompute and review it as the project changes. docs/qa/ and dev/qa/ contain the historical evidence and scripts.

## Transfer and caveats

This bundle adds onboarding documents and a Build 39 changelog entry to a copy of the source. The game source and offline HTML are unchanged from the tested Build 39. The original historical handoff remains unchanged. The last user attachment of Toybox-Update.md was unavailable during the Build 39 fix; the included changelog comes from the project's existing source and the verified Build 39 work. If the user has separately edited requirements or saved games, obtain those from the user. The bundle contains project sources, built-in games and evidence, not the user's browser-local saves or new personal levels.
