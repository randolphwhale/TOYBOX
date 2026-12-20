# Build 40 · Gameplay and regression record

19–20 December 2026 UTC. This checkpoint continues the system work from Build 39. Stages 1 and 2 remain open.

See [Sunny Side Up](world1/README.md) for campaign replay, input, water, NPC movement, terrain edges and signs, including the Unbeaten Mascot vibration. The [Clover Common door](topiary/README.md) has its own clearance tests.

## Play a course

Use **Import**, choose the file, then **Play now** or edit a copy. Orchard Post also appears in **Add level**.

| Course | What to try |
| --- | --- |
| [Orchard Post](view/orchard-post.level.toybox) | Carry the parcel behind the post office, return over the marked lane and put it down on the item plate. Take the bridge. Try the mount, or collect all 30 coins on foot. |
| [The Hidden Bend](view/the-hidden-bend.level.toybox) | Try the shorter two-flip route with 13 coins. |
| [Signal Hill](climbing/signal-hill.level.toybox) | Climb the mast. Hold forward and jump off its cap. Pull up the ladder. Spin through the net near the yellow stripes and jump to the next pier. Run and jump at the red stripe to vault the final wall. |
| [Tumbling Ferry](gravity/tumbling-ferry.level.toybox) | Hold forward over the linked, turning decks to the star. All 15 coins lie on the route. |

## Movement and effects

[Climbing and trail checks](climbing/README.md) cover the lesson tower, Signal Hill, all six gravity directions, moving grips and ledges, collisions, remaps and Harbour Moon. They distinguish the model from the body and the effects from both. The [original speed reference](climbing/ledge39-full.log) can be compared with [the current replay](regression/r8/ledge40.log).

## What the checks establish

- [Moving supports, gravity and browser captures](gravity/README.md) and [conditional contacts, mounts and karts](special/README.md) have separate coverage notes. The latter covers all 27 entries from the Build 38 approach list and checks the three quick kart dismounts. The loaded weapons at that starting point actually hit the kart. The comparison file matches 494 named fixtures on both versions. The 203 differences include assertions on newly tracked state.
- [View and control regression](regression/r4/run.json) includes [39 lane checks](regression/r4/flip40.log), [36 oriented returns](regression/r4/flip40Gravity.log), [three travel checks](regression/r4/flip40Areas.log) and [24 layer-door crossings](regression/r4/door40Gravity.log). These exercise moving obstructions, blocked returns, preserved holds, forced views, checkpoint and death, moving supports, a carried load, and mounting. Doors cover six directions, 37° and 90°, and both orders of Interact and Up. These are directed fixtures with explicit initial conditions.
- [Editable level transfer](regression/r4/view40Travel.log) checks 93 and 19 parts through both file and code. Twelve routes used the input bindings at 20, 30, 60 and 120 updates/s. They include both control schemes and remapped keys. The walking route earned 30/30 and the Bend 13/13 at each rate. The riding route finished with 21 or 22 coins. The goal does not require full collection. The combinations of schemes, bindings and frame rates are sampled.
- [Mechanism cycles](regression/r4/mechanisms40.log) cover the extending bridge, castle drawbridge, piston and portcullis at two placements and four frequencies. A latched endpoint used to receive repeated impacts. [The earlier result](regression/before/b39/mech39.log) includes the visual effects. Each of the eight retests registered one impact, one smoke signal and one dust signal at the checked arrival.
- [Aiming](regression/r4/aim40Gravity.log) includes 18 actual Toy Blaster shots on a 1.6× Tinker Dummy, with side, top and first person views and six local up vectors. [Enemy starts](regression/r4/foe40Entry.log) cover seven kinds at three scales on those six orientations. These 126 placement checks concern the first update. They do not establish ongoing AI or projectile quality.
- [The 20 move hooks](regression/r5/knack40.log) include individual conditions, legacy wildcards, equipment, locks and teaching. [HUD](regression/r4/v2_hud.test.log) 46/46, [controls](regression/r4/v1_controls.test.log) 1,701/1,701, [rules](regression/r5/v2_rules.test.log) 36/36 and [vocabulary](regression/r5/v1_rules_vocab.log) 53/53 include the earlier instruction and race failures. [Race routing](regression/r5/race40.log) checks named and unknown grids, a plain circuit and a mixed level. [Kart subset](regression/kart40.log) ran with `--only=data,rules,gp`. Its static last line names every group. No credit here for AI races, battle, ghosts or an item sweep.

## Encounters and attacks

The [outcome table](regression/encounters40.csv) comes from a fresh [eight-script group](regression/r3/run.json). There are 67 encounter IDs on each of two surfaces. The 134 unique outcomes consist of 106 Goal Stars, 26 other pickups and two finishes with both Twin Tugs defeated. The report checks zero or lower final health, prizes and the Build 38 keys. It excludes the Twin B and Power Node component fixtures and combines repeated victories. These scripted inputs can steer and aim with direct access to game state. Short wins can miss whole phases.

- The first group lost the [Ringmaster on the cylinder](regression/r1/clock35.log). A descending player could reach the enemy’s crown with the rim of a shoe before the centre crossed its height threshold. The revised check requires descent in both local frames and rejects side approaches. The [contact tests](regression/r2/stomp40.log) check 165 classifications. The [updated fight](regression/r3/clock35.log) finished on both surfaces.
- The first two groups lost [Overlord MAINFRAME on the sphere](regression/r2/duel37.log). Powerful rebounds could take the player outside the arena's gravity field. Later nodes could appear away from the actual catwalks. The new trial has a deeper field and wider landings. The sockets follow their own decks. Existing authored sizes and field depths are preserved. [Power Spiral](regression/r3/tower40.log) verifies all eight landings in sequence at three different jump settings on each shape. Separate fights on both shapes checked three waves of 3, 4 and 4 shield nodes and the final pickup. Peak measured climb height was 18.13 m. [The probes](regression/before/diagnostics/) are diagnostic traces, excluded from the outcome count.
- Other checks include [144 pulse cases](regression/r2/pulse38.log), [eight press and Slamjack runs](regression/r2/press38.log) with 24 direct boundary calls each, [360 attack-window cases](regression/r2/windows38.log) and [contact classification](regression/r2/contact37.log) across 436 IDs with 116 skips. The latter counted 15,696 successful assertions and 14 vertical checks. These isolated samples include stub hit callbacks. They do not represent that many live attacks.

## Camera budget

The [older camera suite](regression/r4/v1_camera.test.log) failed its timing check on this busy Linux host. The [repeat](regression/camera/v1-camera-repeat.log) also failed. During Boss Rush the old rig reported [384 stale readings in 600 updates](regression/camera/boss-camera-base.log), counting the last third-person frame for the entire director sequence. The rig now resets the counters and marks an idle frame inactive, including when first person takes over. [The transition check](regression/camera/stats-after.log) covers returning, missing camera and missing player.

[After the fix](regression/camera/camera-corrected.log) idle readings were zero on all six scenes, with 384 cutscene frames in Boss Rush. The [unchanged budget test](regression/camera/v1-camera-corrected.log) passed all 46 assertions. Its limits are 12 mean follow rays and 1.5 ms mean follow update per frame on each scene. The separate instrumented run still measured a 1.566 ms mean on Meadow Speedway. There are large wall-clock outliers in both the [Build 39](regression/camera/camera-base39.log) and [pre-fix Build 40](regression/camera/camera-final40.log) measurements. The thread CPU clock has coarse resolution. These timings use an invulnerable steering fixture, shared CPU and no renderer. The corrected counters do not establish a speedup or a real-time frame budget.

## Offline play and visual review

[Firefox 153 at 1152 × 648](view/browser/ff02.log) opened the local HTML, imported the exported level through the file chooser, selected Play now and finished Orchard Post with the parcel delivered, three hearts and 22 coins on the Trotter. The input path uses real browser keys, with the game clock stepped at 1/60 s. No player or encounter state was edited on that route. [An earlier run](view/browser/ff01.log) failed the mounted HUD check. After the placement fix the sampled hint-to-meter gap stayed at least 10 CSS pixels across seven different viewport sizes from 800 × 480 to 1920 × 1080. This is a software-rendered Linux run on a virtual display. It used the development snapshot fd7457b, offline SHA-256 `6d952734f1d31ad803c1237606664a1c02b604fe90a868f80a09aa3522395c47`.

| Captures from the mounted run | What to look for |
| --- | --- |
| [Behind the office](view/browser/ff02/behind.png) | The pointer stays visible through scenery, so it can appear on a roof when the target is on the ground behind it. In the high view a carried crate obscures much of the player. A height cue and clearer carried silhouette are worth investigating. |
| [Delivering the crate](view/browser/ff02/bridge.png) | The set-down sign, plate, resting parcel and bridge are visible together after returning to the lane. |
| [Trotter](view/browser/ff02/trotter.png) | Check the space above the stamina meter and the legibility of the Flip prompt. |

Chromium also ran offline with SwiftShader. [Import at 1024 × 640](view/browser/cc02.log) finished Orchard Post on foot with all 30 coins. [The Hidden Bend at 854 × 480](view/browser/cc03.log) collected 13/13. These ran on the 40h candidate. [A mounted file-picker run](view/browser/cc06.log) on 40i finished with 22 coins and three hearts, following [a timed-out attempt](view/browser/cc05.log). Compare [the import preview](view/browser/cc02/import.png), [the parcel delivery](view/browser/cc02/bridge.png) and [the short-course finish](view/browser/cc03/goal.png).

[A separate keyboard test](view/browser/cc04.log) found an Interact press could expire during a long frame. After a correction to how held presses are sampled, [the 40j repeat](view/browser/cc07.log) used Y for the on-foot flip and V in the saddle. It reached the goal at 960 × 540. [The hold tests](regression/r8/grip40.log) and [hitch tests](regression/r7/interaction_hitch.log) are distinct. Only an eligible held button can wait for its original scene.

[Earlier Ribbon Moon](view/browser/browser39.log) and [encounter](view/browser/browser38.log) checks ran again on 40i. The former travelled 53.27 m with root drift below 3 × 10⁻¹⁴ m in the scenario. The latter exercised openings. Both predate the later climbing and ribbon changes.

These checks cover specific states and sizes. No Windows, physical GPU, controller hardware, real-time playability, complete HUD survey or player difficulty judgement is claimed.

## Reproduce and audit

Run from `toybox/` with the dependencies in the lockfile. The records use Node 24.22.3 and Python 3.12. Browser checks also require Playwright or Puppeteer and the corresponding browser. Firefox on Linux used a virtual display with software OpenGL. Each log directory must be new. For example,

```sh
npm ci
npm run build -- --outDir dist40
node dev/build/offline.mjs dist40 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist40
python dev/qa/record.py ../b40-controls moves40 view40 gravity
python dev/qa/record.py ../b40-contact special40 attacks
python dev/qa/record.py ../b40-fights encounters roster power40
python dev/qa/report40.py ../b40-fights --out ../verified.csv
node dev/qa/race40.mjs
node dev/qa/cameraStats40.mjs
node dev/qa/cameraCost40.mjs
node dev/qa/v1_camera.test.mjs
node dev/qa/view40Travel.mjs --out ../pass40/shares
node dev/qa/view40Import.mjs --browser chromium --route foot --width 1024 --height 640
node dev/qa/view40Import.mjs --browser firefox --route ride --sweep
```

The grouped executions used isolated checkouts. Each `run.json` contains the exact commands, overrides, timings, raw statuses and SHA-256 hashes of the logs. The accompanying `inputs.json` fingerprints the inputs. No differences were found between their pre- and post-run input hashes. Review notes are here, separate from the original machine output. The groups overlap and should not be summed.

| Point in development | Cases selected and outcomes |
| --- | --- |
| [r1](regression/r1/run.json) · 950a0ba | 38 invocations. Two losses, Ringmaster and MAINFRAME. |
| [r2](regression/r2/run.json) · 2fff642 | 25 invocations. Ringmaster recovered. MAINFRAME still lost. |
| [r3](regression/r3/run.json) · 0bd19a0 | Eight invocations. All encounter scripts and Power Spiral exited cleanly. The separate ledger checks the actual wins and rewards. |
| [r4](regression/r4/run.json) · e9eb822 | 31 requests. A race-vocabulary failure also seen in [Build 39](regression/before/b39/v1_rules_vocab.log), a timing failure and a mistaken path to a missing `entry.mjs`. That entry did not run here. |
| [r5](regression/r5/run.json) · 59bf4d7 | 15 clean exits including the corrected [gravity entry script](regression/r5/entry.log), ten other gravity groups and the race rerun. |
| 8c2fd4e | Camera counter correction, focused camera reruns and intermediate bundle. |
| [r6](regression/r6/run.json) · 5357799 | 19 clean exits after changing grip and ledge motion. |
| [r7](regression/r7/run.json) · 1563f09 | 28 of 29 clean exits. The [terrain limits sweep](regression/r7/v1_terrain.test.log) exposed 17 excessive mesh costs. [Build 39](regression/before/b39/terrain39.log) fails on the same cases. Keep this open for the next geometry pass. |
| [r8](regression/r8/run.json) · 664ab12 | 18 clean exits after the open net camera correction. Includes the new combination course, bindings, ledges, gravity, cameras, swimming and model tests. The complete earlier encounter matrix was not repeated after these changes. |
| [r9](regression/r9/run.json) · 5dee6d8 | All 23 exited cleanly after changes to the keyboard, replay, low hang and camera ownership. Includes 46 camera checks, terrain bevels and two actual Sunny Side Sprint runs. |
| [r10](regression/r10/run.json) · 59d9301 | All 16 exited cleanly after sign framing. Includes two Mascot traces, NPCs and shops, repeated clears, releases in the canal, moving supports and battle regression. |
| [r11](regression/r11/run.json) · 4e7fc52 | All ten ran cleanly after the cursor and standalone restart changes. Includes the seven modal cases, campaign retry, frame cadence and NPC regression. |

Build 40u adds [result screen ownership checks](world1/README.md#mouse-and-keyboard-ownership). The [build](vite17.log) and [chunk report](chunks17.log) produced 52 modules with no static cycles. The standalone is 19,212,278 bytes, SHA-256 `55459ea33cffe617096ef6f4847d497463d0db45e1f2ad37beb206099acf8f03`.

The previous 40s [clean reinstall](reinstallBuild40s.log) produced an identical HTML file from the archived source. The [Vite build](vite15.log) and [module check](chunks15.log) produced 52 offline modules with no static cycles. The chunk report identifies the imports that remain eager. Standalone HTML size 19,211,535 bytes. SHA-256 `0715e9957b8ec8ee4d4409d3503270c0aae64fafaf6838ae5e6b132cbd86cef0`. See the checkpoint manifest for archive and sample hashes.

## Follow-up

Keep testing separate moving joints, concave joins, size extremes, shots and effects through multiple gravity fields, mount and companion transfers, pipe exits, all boss phases, independently timed host actions and readable depth cues. Preserve the separate mission tools pending the maker's decision. Continue game-wide rules, equipment, original content, editing freedom, visual and mechanical reviews, balancing and large-scene profiling. Older figures remain historical until rerun.

