# QA baseline (dev/qa, stream 0D)

Generated 2026-12-17T03:15:04.387Z by `node dev/qa/run-all.mjs --baseline` on the shared tree (other wave 0 streams were editing it at the same time).
Browser harnesses run headless Chrome with SwiftShader on the container: draw calls / triangles / bundle sizes are exact, times are indicative only.

## Summary

| harness | status | secs | summary |
|---|---|---|---|
| menu.nav | FAIL | 2 | 4/12 panel x fps cases pass (tap=1, 1 s hold <=8); 3 DOM panels skipped |
| gallery.scale | FAIL | 4 | 62/108 textured scalable parts lose UV density at scale 6 (>15%); 806 untextured, 5 over 20000 tris, 0 failed to build |
| level.compat | PASS | 10 | 37/37 showcases match the snapshot |
| replay | WARN | 32 | 30/37 showcases replay bit-identically (480 frames, seeded Math.random); goldens 1/1 ok |
| camera.metrics | FAIL | 24 | 0/37 showcases meet all camera targets; fails: camIn 0, occluded 15, jerk 3, autoManual 37, safe 21 (levels) |
| text.lint | WARN | 0 | 911/2300 defs have text issues: no label 0, no desc 0, short 1, props without label 0 / tip 3001 of 3001 |
| originality.lint | FAIL | 1 | 5 blocklisted real-IP names, 0 weak hits to review (118 strong + 15 weak names) |
| bundle.budget | FAIL | 15 | initial JS 2.97 MB (<=1.8), 15 franchise chunks (0 > 400 KB), boot 5.19 s (<=2.5), @4x 9.17 s (<=6) |
| perf.budget | FAIL | 285 | 11/37 showcases within budget (calls<=350, tris<=600k, sim<=4 ms, heap<=5 MB/10 cycles on first 3); max calls 825, max 562k tris, max sim 12.9 ms |
| A:movement.test | PASS | 2 | 67 passed, 0 failed |
| A:world.smoke | PASS | 21 | construct errors 0, update errors 0 |
| format.test (0B) | PASS | 1 | 44 passed, 0 failed |
| A:specials.smoke | PASS | 12 | 0 showcases with errors |

## menu.nav: top offenders (panel @ fps: moves for a 70 ms tap / a 1 s hold)

| panel | fps | tap | hold1s | idx/blips | result |
|---|---|---|---|---|---|
| garage | 30 | 3 | 31 | 3/3 31/31 | FAIL |
| garage | 60 | 5 | 60 | 5/5 60/60 | FAIL |
| garage | 144 | 1 | 1 | 1/1 1/1 | PASS |
| dialogue | 30 | 3 | 31 | 3/3 31/31 | FAIL |
| dialogue | 60 | 5 | 60 | 5/5 60/60 | FAIL |
| dialogue | 144 | 1 | 1 | 1/1 1/1 | PASS |
| shop | 30 | 3 | 31 | 3/3 31/31 | FAIL |
| shop | 60 | 5 | 60 | 5/5 60/60 | FAIL |
| shop | 144 | 1 | 1 | 1/1 1/1 | PASS |
| bench | 30 | 3 | 31 | 0/3 0/31 | FAIL |
| bench | 60 | 5 | 60 | 0/5 0/60 | FAIL |
| bench | 144 | 1 | 1 | 0/1 0/1 | PASS |
| stickers | - | - | - |  | SKIP (DOM keydown) |
| workshop | - | - | - |  | SKIP (DOM keydown) |
| boxgen | - | - | - |  | SKIP (DOM keydown) |

- garage @60fps: tap=5 (want 1), 1s hold=60 (want <=8)
- dialogue @60fps: tap=5 (want 1), 1s hold=60 (want <=8)
- shop @60fps: tap=5 (want 1), 1s hold=60 (want <=8)
- bench @60fps: tap=5 (want 1), 1s hold=60 (want <=8)
- garage @30fps: tap=3 (want 1), 1s hold=31 (want <=8)
- dialogue @30fps: tap=3 (want 1), 1s hold=31 (want <=8)
- shop @30fps: tap=3 (want 1), 1s hold=31 (want <=8)
- bench @30fps: tap=3 (want 1), 1s hold=31 (want <=8)

> Root cause (all four panels, same pattern): the panel edge-detects inp.move inside its per-SUBSTEP step, then lockInput() zeroes inp.move; the next substep of the same frame sees 0 and re-arms prev, so a held key fires again on the next render frame. With SUB_DT 1/100 every frame at 30 / 60 fps has >= 2 substeps -> one move per frame (60 moves/s at 60 fps); at 144 fps (1 substep) there is no repeat at all. Files: systems/garage.js panelStep ~515-535, systems/npc.js tick/readEdges ~129-184 (dialogue, shop, stickers lectern), systems/satchel.js readKeys/benchStep ~245-262. Fix = shared MenuNav per render frame from raw key state (PLAN3 3.9).
> Confirms the user report for the garage panel (too-fast scrolling); the npc hub panels and the satchel bench have the identical bug.

## gallery.scale: top offenders (UV density ratio at scale 6 vs 1; 1.0 = world-scale UVs, 0.167 = fixed UVs stretched 6x)

By franchise: fold 19, meadow 17, volt 10, tide 4, gloom 3, gulch 3, realm 3, frost 2, star 1

- fold_great_unraveller (fold/enemies, uniform) ratio 0.167
- fold_shredder_shogun (fold/enemies, uniform) ratio 0.167
- fold_pencil_lancer (fold/enemies, uniform) ratio 0.167
- fold_ink_river (fold/contraptions, xyz) ratio 0.167
- fold_paper_steps (fold/land, xyz) ratio 0.167
- fold_fan_wall (fold/land, xyz) ratio 0.167
- fold_card_tube (fold/land, xyz) ratio 0.167
- fold_scroll_wall (fold/land, xyz) ratio 0.167
- fold_paper_house (fold/land, uniform) ratio 0.167
- fold_tape_roll (fold/land, xyz) ratio 0.167
- fold_blossom_tree (fold/land, uniform) ratio 0.167
- fold_origami_pine (fold/land, uniform) ratio 0.167
- fold_folded_mountain (fold/land, xyz) ratio 0.167
- fold_arch_bridge (fold/land, xyz) ratio 0.167
- fold_curl_ramp (fold/land, xyz) ratio 0.167
- fold_card_ramp (fold/land, xyz) ratio 0.167
- fold_washi_block (fold/land, xyz) ratio 0.167
- fold_kraft_block (fold/land, xyz) ratio 0.167
- fold_craft_table (fold/land, xyz) ratio 0.167
- frost_snow_stairs (frost/land, xyz) ratio 0.167
- frost_frozen_waterfall (frost/land, xyz) ratio 0.167
- volt_catwalk (volt/land, xyz) ratio 0.167
- volt_neon_gate (volt/land, uniform) ratio 0.167
- volt_dumpster (volt/land, uniform) ratio 0.167
- volt_subway_entrance (volt/land, uniform) ratio 0.167
- volt_billboard (volt/land, uniform) ratio 0.167
- volt_neon_sign (volt/land, uniform) ratio 0.167
- volt_lowrise (volt/land, xyz) ratio 0.167
- volt_skyscraper (volt/land, xyz) ratio 0.167
- volt_mecha_bouncer (volt/enemies, uniform) ratio 0.167
- volt_spam_popup (volt/enemies, uniform) ratio 0.167
- tide_sand_cay (tide/land, xyz) ratio 0.167
- star_holo_sign (star/land, uniform) ratio 0.167
- fun_crumble_gloom_wall (gloom/land, xyz) ratio 0.167
- fun_crumble_gloom_block (gloom/land, xyz) ratio 0.167
- fun_crumble_gloom_chunk (gloom/land, xyz) ratio 0.167
- fun_crumble_gulch_wall (gulch/land, xyz) ratio 0.167
- fun_crumble_gulch_block (gulch/land, xyz) ratio 0.167
- fun_crumble_gulch_chunk (gulch/land, xyz) ratio 0.167
- fun_crumble_tide_wall (tide/land, xyz) ratio 0.167

> champ_bleachers 36652 tris @x6
> crumb_cake_tiers 30592 tris @x6
> champ_cheer_pyramid 29084 tris @x6
> gloom_pumpkin_patch 23052 tris @x6
> champ_pool_lane 22324 tris @x6

## level.compat: PASS

37/37 showcases match the snapshot

_none_

## replay: WARN

30/37 showcases replay bit-identically (480 frames, seeded Math.random); goldens 1/1 ok

- fusionShowcase:Fusion_Grounds: diverges at frame 298 (max 0.24 m, final 0.19 m)
- realm:Emberhold:_The_Ember_Crown: diverges at frame 88 (max 17.67 m, final 5.80 m)
- gloom:Gloomwick_Hollow:_Lanterns_&_the_Veil: diverges at frame 425 (max 3.92 m, final 0.00 m)
- fern:Thunderfern_Valley:_Grumblejaw_Awakens: diverges at frame 400 (max 14.28 m, final 14.28 m)
- champ:Champions'_Playground:_The_Grand_Final: diverges at frame 74 (max 6.83 m, final 6.83 m)
- crumb:Crumb_Kingdom: diverges at frame 110 (max 35.66 m, final 32.66 m)
- stomp:Big_Stomp_Boulevard: diverges at frame 297 (max 31.82 m, final 23.83 m)

> Divergence today comes from performance.now / Date.now / module state in gameplay code; ctx.rng + ctx.time determinism (0B) should drive this to 0.

## camera.metrics: FAIL

0/37 showcases meet all camera targets; fails: camIn 0, occluded 15, jerk 3, autoManual 37, safe 21 (levels)

- champ:Champions'_Playground:_The_Grand_Final: occluded 2.08%, autoManual 449
- bossRush:Boss_Rush: jerk p95 1382.9, autoManual 389, safe 96.8%
- dune:Sunscript_Dunes: occluded 0.87%, jerk p95 1275.5, autoManual 355, safe 91.1%
- tide:Brinebeard_Bay: autoManual 351, safe 92.3%
- volleyShowcase:Net_Sports_Park: occluded 7.86%, autoManual 308, safe 93.8%
- athleticsShowcase:Decathlon_Stadium: autoManual 357
- modsShowcase:Tinker_Bench:_Target_Range: occluded 0.77%, autoManual 325, safe 95.8%
- meadow:Meadow_Games: autoManual 326
- stickersShowcase:Sticker_Safari: autoManual 308, safe 97.2%
- realm:Emberhold:_The_Ember_Crown: occluded 1.93%, autoManual 296, safe 96.7%

> jerk bound 400 rad/s^3 is provisional

## text.lint: WARN

911/2300 defs have text issues: no label 0, no desc 0, short 1, props without label 0 / tip 3001 of 3001

- wave_director (meadow): 16 prop(s) without tip
- mutator_dice (meadow): 15 prop(s) without tip
- cloud_wind_lane (cloud): 15 prop(s) without tip
- npc_meadow_baker (meadow): 13 prop(s) without tip
- npc_meadow_farmer (meadow): 13 prop(s) without tip
- npc_meadow_kid (meadow): 13 prop(s) without tip
- npc_star_mechanic (star): 13 prop(s) without tip
- npc_star_cadet (star): 13 prop(s) without tip
- npc_realm_smith (realm): 13 prop(s) without tip
- npc_realm_wizard (realm): 13 prop(s) without tip

## originality.lint: FAIL

5 blocklisted real-IP names, 0 weak hits to review (118 strong + 15 weak names)

- thwomp @ def fold_stamp_press: fold stamp press | Stamp Press | A giant rubber stamp that rises, wobbles, then SLAMS down (timer or channel).
- thwomp @ def dune_glyph_slab: dune glyph slab | Glyph Slab | Floating carved block with a watching eye: slams down when you walk under it, t
- thwomp @ src/franchises/dune/enemies.js:346: crusher | thwomp | block | trap | stone | number | Hover height | number | Stunned time
- thwomp @ src/franchises/fold/mechs.js:61: crusher | thwomp | trap | hazard | piston | Lift height | Rest (s) | First delay
- goomba @ src/systems/objectives.js:25: tag | Enemy kind (blank = any) | text | e.g. goomba or boss |

## bundle.budget: FAIL

initial JS 2.97 MB (<=1.8), 15 franchise chunks (0 > 400 KB), boot 5.19 s (<=2.5), @4x 9.17 s (<=6)

- initial JS 2.97 MB > 1.8 MB (assets/app.js)
- boot 5.19 s > 2.5 s
- boot @4x 9.17 s > 6 s

## perf.budget: FAIL

11/37 showcases within budget (calls<=350, tris<=600k, sim<=4 ms, heap<=5 MB/10 cycles on first 3); max calls 825, max 562k tris, max sim 12.9 ms

- townShowcase:Town:_Wobbleton_Square: draw calls 778, sim 12.9 ms
- champ:Champions'_Playground:_The_Grand_Final: draw calls 764, sim 8.2 ms
- meadow:Sunny_Summit: draw calls 765, sim 5.2 ms
- heroesShowcase:Hall_of_Heroes: draw calls 825
- raceShowcase:Grand_Circuit:_Meadow_Speedway: draw calls 589, sim 6 ms
- gulch:Brasswater_Gulch: draw calls 442, sim 7.5 ms
- cloud:Cloudcastle_Cadets: draw calls 560, sim 4.4 ms
- carni:Cogwork_Carnival: draw calls 614
- dune:Sunscript_Dunes: draw calls 501, sim 4.2 ms
- frost:Frostfiddle_Peaks: draw calls 643

> SwiftShader headless: sim ms is CPU wall time on this container, not a mid-range laptop

## A:movement.test: PASS

67 passed, 0 failed

_none_

## A:world.smoke: PASS

construct errors 0, update errors 0

_none_

## format.test (0B): PASS

44 passed, 0 failed

_none_

## A:specials.smoke: PASS

0 showcases with errors

_none_
