# PLAN4.md: from Wave 4A to release candidate (Fable planner, 2026-12-17)

Status at writing: G0 items 1–3 and 5 were largely done by W4-INT (registries in CONTRACTS3 §19, quest cycle fixed, kit chunks generalised, s2_play all sections pass). fx_signs, fx_share, fx_kart done. Open: engine-wide overlap/coplanar fix (user: "the root problem needs to be fixed, not bandaid solutions for individual parts").

Order:
1. G0 rest: re-baseline (docs/qa/baseline4.md), layers.lint, s2_play sharding + heavy-test semaphore in dev/qa/lib.mjs, git init.
2. G0.5 bundle split (editor lazy chunk; kit part bodies into kit chunks; extras chunk). Target ~2 MB initial.
3. Wave 4K genre kits: K1 view (side-scroller / top-down / rooms), K2 mode (win/lose card, HUD widgets, goal/score zones, spawners, producer/seller), K3 puzzle (push/slide blocks, mirrors, rooms with undo); later K4 board, K5 talk scenes. Plus 4A-retro (move 4A franchise data onto registries; townsfolk quest givers).
4. Wave 4B batch 1: tide (water/sailing), stomp (scale shift, rampage, monster trucks), gulch (rails, trains, heist/tycoon), meadow (challenge canon, ~120 parts in src/franchises/meadow). Batch 2 after 4K: realm (top-down dungeon, siege), gloom (stealth/puzzle fixed rooms), volt (side-scroller, rhythm), champ (sports league, party board). Lessons: use registries; never import parts/kit_* from franchise index; def.clockwork for structural clockwork; enemy table (pattern x size x role, >=9 roles, all sizes) first; rand()/ctx.time only; chunk < 400 KB; max 2 heavy tests.
5. Wave 5 built-in games (src/games/<id>, lazy chunks, bot-completable with golden replay): G9 tutorials + Maker School and G10 front end first; then G1/G2 flagship hub platformer (8 worlds), G3 Grand Prix, G4 creature RPG, G5 Metroidvania, G6 challenge pack, G7 cosy village; G8 Arcade Shelf last.
6. Wave 6 polish loops (>=3) with exit criteria: menu.nav at 30/60/144 fps; scale.sweep/gallery.scale/combo clean; camera.metrics; perf.budget (<=350 draws, 600k tris, 4 ms sim); bundle/boot; replay determinism; text/originality lint; bots finish every built-in game; human-style checklists scored >=17/20; no open P0/P1 in docs/BUGS3.md.
7. Wave 7 RC: serial regression, sandbox packaging, export/import round trip on a fresh profile, save migration, originality review, 30-min soak, known issues.

Full gap audit (genres, hub/narrative thinness, tutorials, editor intuitiveness, enemies for 4B franchises, cars variety, named polish items, playtesting, bundle) is in the planner report; key P0s: 2D side-scroller, top-down, puzzle, arena/mode card, hub/narrative game layer depth, tutorials, built-in games, bundle size, playtest baseline.
