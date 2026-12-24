# Current working build

Start with [the build status and known issues](docs/PROGRESS.md) and [the builder’s handbook](docs/HANDBOOK.md). All eight shelf entries now have content. The original notes below describe the starting point.

---

# Toybox Builder: handoff for the next AI (written 2026-12-18)

You are taking over Toybox Builder: a browser 3D platformer plus an "ultimate game maker" (Three.js 0.170, Vite 5, plain JS, no framework). The live build is a sandboxed multi-file Claude artifact (54 files). Work stopped because the previous agent reached its weekly usage limit. This file is the single entry point: read it, then the files it points to, before you change anything.

## 0. Read first, in this order
1. `docs/USER_REQUEST_3.md`: the owner's request and all follow-ups, verbatim. It defines the bar: first-party console quality, deep content that is never token, a revolutionary editor, two equal control modes (two hands on keyboard; keyboard + mouse), an Odyssey-style camera, laptops only, ORIGINAL content only. The owner's standing principle is to fix root causes, never apply bandages.
2. `CONTRACTS3.md` (all sections, esp. §17–§24): engine contracts, registries, chunk names (§20), the level format, hooks. `CONTRACTS2.md` covers older parts.
3. `docs/V3_POLISH.md`: the polish method and every bug the owner reported, verbatim. Apply its method to all future work.
4. `docs/V3_WAVE5.md`: the plan for the remaining big features, with paste-ready briefs per stream (§12), an exit gate (§13), the owner's decisions (§14), and a backlog (§15).
5. `docs/handbook/w5_infra.md` (built-in game API, route DSL, bots, checkers), `w5_front.md`, `w5_school.md`.
6. `docs/HOOKS3.md`: cross-team requests. Items marked OPEN are still to do; the "Wave 5 requests" section is at the bottom.
7. `docs/design/*.md`: game design for feel, camera, controls, editor UX, the franchises, kits and mechanics.
8. `docs/PLAN4.md`: the overall order of the work.

## 1. Environment and hard constraints
- The artifact is sandboxed: no network, never use `alert`/`confirm`/`prompt`, and wrap every `localStorage` access in try/catch with an in-memory fallback.
- Build with `npx vite build --outDir <dir>`. Chunk names are fixed (CONTRACTS3 §20; the list is also in the vite.config.js header). The chunk plan is in `dev/build/kitchunks.mjs`. `@eager-begin/@eager-end` blocks keep Node test imports eager. Each franchise chunk must stay ≤ 400 KB, and initial JS ≤ 1.8 MB (now 0.86 MB).
- Determinism: game logic uses only `ctx.time` and seeded `rand()`. `dev/qa/determinism.lint.mjs` enforces this. Level.compat snapshots and golden replays depend on it.
- Use registries instead of patching core: registerTrackPiece, defineLegendCard, defineBagItem, registerLevelSettingsGroup, registerGameTemplate, viewProfile, setWinGate, registerSuitLook, and the others in CONTRACTS3 §19–§23. Never import `parts/kit_*` from a franchise index. Mark structural clockwork with `def.clockwork`.
- Never special-case one part or one built-in game in engine code. Fix the shared system.
- Originality: no real IP and no look-alikes. Well-known games are a quality bar only (`dev/qa/originality.lint.mjs`).
- The CPU is weak and there is no GPU. Run heavy tests through `dev/qa/lib.mjs heavySlot()`, no more than 2 at a time. Many suites take `--only <id>` shards and `--dist <dir>`.

## 2. Engine invariants (the rules the owner's bug reports taught; never regress them)
- **Collision matches looks.** Every drawn solid surface is standable or blocking. Only intentionally passable meshes (foliage, water, beams, curtains, pickups; `src/collision/passable.js`) let things through. Checker: `p1_collide.mjs` (504-def baseline in `dev/qa/snapshots/p1_collide.json`; the list should only shrink).
- **Moving solids** (hinge, swing, spin, orbit, piston, any motion; tilted too) push and carry the hero, enemies, NPCs and vehicles. A body pinned with no escape is crushed through `crushPlayer` in `src/systems/hazards.js` (damage, then respawn with blink and i-frames). Nothing ever clips into geometry. Checker: `p2_moving.mjs` (0 defects).
- **Hurt volumes follow the visible danger** in every frame and at every scale. The Pendulum Saw report came from a mirrored hit point.
- **Promised effects work for every actor.** A kart hazard also affects walkers, and crushers crush on foot. Checker: `p1_function.mjs` (80 conditional promises are listed but not yet simulated).
- **Textures**: no streaks or stretching at any scale. Use world-space or box-projected UVs, `TB_SOILWRAP`, and `isoUV`. Checker: `p1_texture.mjs` (54 known offenders, mostly kart decks at extreme widths and some builder models).
- **Shadows**: faces turned away from the sun are fully shadowed, and every material casts with `shadowSide = DoubleSide` (`installShadowShading`). Checker: `p1_shadow.mjs`.
- **Overlap**: no z-fighting or flicker (`src/gfx/depthOrder.js`). Checker: `fx_overlap*.mjs`.
- **Camera**: no sawing or pops. The see-through peephole appears only for geometry truly between the hero and the camera, and never on the hero. Checkers: `p1_camera`, `camera.metrics` (127/127), `f1/f5/v1_camera`, `fx_camstep`, `f6_hero_self`.
- **Input**: one key state (`src/input/keyState.js`) that releases all keys on focus, modal or mode changes. A Tab tap or hold switches between play and editor exactly once (`p2_tab.mjs`). Every key hint uses glyph tokens valid in both control modes (`p2_coherence.mjs`).
- **Editor picking**: every def can be clicked, hovered, moved and box-selected, zones and volumes included (`p2_pick.mjs`).
- **Movement defaults**: the air spin and rollout lift work once per jump (option `ext.player.wallRefresh` restores unlimited). The triple-jump window is 0.14 s at ≥ 4.5 m/s, and turning back more than 120° breaks the chain (option `ext.player.tripleTurn`). See `docs/design/feel.md`.
- **Look matches name**: every def must read as its name, e.g. a mug looks like a mug (`docs/qa/p2_visual_review.md`).
- **Enemy variety**: no two enemies may be mechanical repeats. Each franchise has a roster table with a "why pick this one" line (see the w4_* tests).

## 3. Test suites (run what you touch; run them all before a release)
- `dev/A`: movement.test, collision.test, world.smoke, specials.smoke, world.carry, bosscam.
- `dev/qa`: format.test, level.compat (refresh only intended entries), replay, s2_play / s3_parts (sharded), f4_walls, fx_*, p1_*, p2_*, w3_*, w4_*, k1–k4, camera suites, menu.nav (30/60/144 fps), s1_editor, s4_*, g_* game checkers, g9_*, g10_front.browser, bundle.budget, perf.budget, scale.sweep, gallery.scale, originality.lint, text.lint, determinism.lint. Use `dev/qa/run-all.mjs` for everything.
- Known reds at handoff:
  - `v1_game` (2 checks expect old `TG1.` share codes; they are now TB2, so update the test);
  - `v2_shell.browser` (expects the old `.tb-title-btn` title; update it for the new front end);
  - `perf.budget` sim ms (CPU noise);
  - `w3_battle_engine.sim` balance WARN;
  - scale.sweep WARN with no FAIL.

## 4. State at handoff
Done:
- all 16 franchises at parity;
- the kits: kart, battle, cards, home, rpg, challenge, quest/Metroidvania, view (side, top-down, rooms), mode, puzzle;
- sharing (TB2 codes, .toybox files, Library);
- polish rounds 1–3;
- Wave 5a:
  - built-in game infrastructure (`src/games/**`, builder library, route bots, g_* checkers);
  - the play-first front end (`src/front/**`);
  - Maker School: 35 editor lessons, 6 tours, and Hero Camp with 11 play lessons.

Built-in games other than Hero Camp are **stubs** (one-level placeholders): the flagship `tb-unboxing` (w1–w8), Grand Prix, Palbound (creature RPG), Underclock (Metroidvania), Gauntlet Shelf (challenge pack), Buttonwood (cosy village) and Arcade Shelf.

## 5. What is left, in order
1. **Wave 5b, flagship "Lad and the Great Unboxing"** (69 levels / 170 stars, 8 worlds each mixing two franchises): briefs W5b-1 (lead, do first) and W5b-2..5 in `docs/V3_WAVE5.md` §12, design in §4.
2. **Wave 5c**: G3 Grand Prix, G4 Palbound, G5 Underclock, G6 Gauntlet Shelf, G7 Buttonwood (§5–§9, briefs in §12).
3. **Wave 5d**: G8 Arcade Shelf (§10), then the INT-5 integration and QA-5 test-only playthroughs (§11, exit gate §13).
4. **Open Wave 5 requests in HOOKS3**:
   - Game Board read-only view (`viewGame`);
   - register `ghost_guide` and add `ext.ghosts` to `LEVEL_EXT_KEYS`, plus ghost recording;
   - the S4 checklist widget and the S5 control-mode trigger;
   - a per-control-mode switch in the test harness;
   - the `locked_door` reach bug;
   - a Sticker Book School page;
   - `storageUsage` should count `toybox.game.*`;
   - the 12 other OPEN items.
5. **Polish leftovers**:
   - p1_collide baseline (504);
   - p1_texture known list (54);
   - p1_function conditional promises (80);
   - the attract mode (P2);
   - the two stale tests in §3.
6. **Wave 6**: at least 3 polish loops with the exit criteria in `docs/PLAN4.md` item 6. These include minigame balance by common game-design sense (the owner rejected a too-easy table tennis), bots finishing every built-in game, human-style checklists scoring ≥ 17/20, and no open P0/P1 in `docs/BUGS3.md`.
7. **Wave 7 RC**: serial regression, export/import round trip on a fresh profile, save migration, originality review, 30-min soak, known-issues list.
8. **Builder's handbook** (the owner asked for this as a final deliverable): one self-contained `docs/HANDBOOK.md` that other LLMs can follow for large additions. It should cover physics, collision, camera, systems and registries, art style, the bug-avoidance rules in §2, how to run the checkers, and how to author parts, franchises, kits and built-in games. Build it from §2 here, CONTRACTS3, docs/design, docs/handbook and V3_POLISH.
9. **Backlog of planned additions not yet built** (franchise and feature ideas): `docs/V3_WAVE5.md` §15, plus `IDEAS.md`, `IDEAS2.md`, the DEFERRED entries in `docs/HOOKS3.md`, and the franchise sections of `docs/design/franchises_A.md` / `franchises_B.md` (compare each listed idea with what exists in `src/franchises/<id>`).

## 6. Owner decisions already taken (V3_WAVE5 §14, applied as recommended)
- The front end is play-first: Title, then Play / Make / Maker School.
- Built-in games are read-only; editing one makes a copy.
- Palette tier locks are off for makers; tokens are cosmetic.
- The Helping Hand assist is available and off by default.
- If time runs short, cut in this order: G3, then G8.

Still open for the owner: the flagship premise and name, and its size (69 vs 61 levels).

## 7. Working method that worked
Run parallel implementing agents with disjoint file ownership (no more than 5). Each stream writes a checker in `dev/qa` that fails before its fix and passes after, looks at real-build screenshots (`dev/qa/*_shots.mjs`), and reports under 300 words. An integrator then makes the whole tree green, builds and publishes. Publishing is done from a copy under the home directory (`/home/user/toybox/dist`), not `/tmp`.
