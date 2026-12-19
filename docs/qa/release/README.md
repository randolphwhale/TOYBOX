# Toybox Builder • 18 December 2026

The standalone HTML embeds the production modules. Its SHA-256 digest is in offline.sha256. Keep a copy of your saves before switching local files. Some browsers give each local file a separate storage area.

## What the automated checks mean

- start.json records the 390 open cases at the beginning of this pass. retired.log covers those 390 parts at 1,153 scale and rotation combinations. All passed. The inventory was reduced only after the checker reported zero mismatches. The separate mutant check still detects all three deliberately broken shapes.
- initial-catalog.log and catalog.json record the first complementary sweep. It caught five additional issues. The phase block's bell is a hologram. Empty nests now hide eggs promptly and the rim supports Pip. Awnings and the telescoping bridge start with their collision handles in the correct state. The bellows now has separate volumes for its base, folds and nozzle. additional.log covers these changes. The full sweep records its verdict in full.log. The follow-up spires.log and pairs.log cover the last mesh edits.
- initial-movement.log flagged five Challenge hazards. The measurement excluded the blades and bars because they are moving contact bodies. The updated hurt probe samples visible contact geometry at the moment of the hit. moving.log reports the Challenge rerun. movemutant.log is an expected failure with a mirrored saw and a detached hinge deliberately injected.
- combo.log keeps the original random-placement thresholds. Two overlapping pairs use renderer depth ordering. No unresolved coplanar fight or crossing was found. Two placements compare a physical floor with decorative geometry. The Ledge Platform's rear supports extend three metres below the one-way floor. The willow crown stays permeable when scaled to 16 times normal size. In stack.log, Pip walks through those supports and leaves, lands on the deck from below and stops at the trunk at all three rates. He also bounces off the moving cloud. The remaining two placement warnings are relevant if aligning pieces by their outermost decoration.
- initial-positions.log compares five seconds of play against the previous level snapshot. trajectory.json preserves the old positions and samples once a second for every revised entry. Changed positions cover the Stampede Run approach, three ordinary patrols that turn at new physical boundaries, and three relocated boarders on the convoy dock. The old right-hand boarder fell about 38 metres. All three now stay on the dock for twenty seconds at three frame rates. Only these ten reference positions changed. The follow-up comparison covers all 127 showcases.
- Scripts using g_replay compare the recorded path with a fresh simulation. The fresh-file completion test uses eligible level travel and the puzzle interface. The Great Unboxing reached credits at 47% with 103 stars. This tests progression through the finale. It does not prove every collectible is accessible. Hero Camp reached 100%. The Gauntlet comparison includes all sixty courses and separate staff ghost telemetry.
- Regression logs include the original battle warnings. The trainer ladder, full-roster analysis and paired move trials are in ../balance/REVIEW.md. Rare moves and contextual effects remain worth observing in human matches.
- Physical graphics cards, controllers, touch devices, long GPU sessions and human difficulty or comfort have not been certified. Software-rendered tests depend on machine load.

## Reproduction

After installing dependencies from the source root, run the following. For browser tests set PUPPETEER_EXECUTABLE_PATH to an installed Chromium if Puppeteer has no bundled browser.

~~~sh
node dev/qa/p1_collide.mjs --verbose --report=docs/qa/release/final.json
node dev/qa/p1_collide.mjs --selftest
node dev/qa/p2_moving.mjs --only-sec=hurt --only ch_
node dev/qa/p6_contacts.mjs
node dev/qa/p6_stack.mjs
node dev/qa/p6_dock.mjs
node dev/qa/combo.mjs
node dev/qa/level.compat.mjs
node dev/qa/games/tb-gauntlet/staff.test.mjs
for game in tb-unboxing tb-school tb-gauntlet tb-buttonwood; do node dev/qa/g_replay.mjs --game "$game"; done
npm run build -- --outDir release
node dev/build/offline.mjs release ../Toybox-Builder.html
node dev/qa/p3_offline.mjs ../Toybox-Builder.html ../shots inspect
node dev/qa/p6_sim.browser.mjs --dist release
node dev/qa/g_perf.mjs --game tb-school --only a4,a5,a6 --dist release
~~~

## Front end and editor

The first front-end run recorded failed keyboard navigation, including an Escape tap that left Settings above Pause. The menu now samples both edges immediately and uses one clock across key events and paints. Repeating the walk, navigation and game sections passed all 62 checks, including all three keyboard layouts and opening a copy from Pause. The separate offline p6_menu.browser test sends Enter twice and Escape twice in one task, before another animation frame can paint. It checks for overflow at three widths. menu.nav-final.log covers 24 panel and frame-rate combinations.

All 41 guided editor lessons passed 1,193 browser checks covering 255 steps. The game selector opened eight boards with 245 entries. The World 1 maker copy imported into a clean profile. The sharing suite round-tripped 127 showcases and tested 400 irregular inputs. See the logs ending in -final for the menu revision.

## Coverage notes

The first combined run in incomplete.log identified one missing case. The hidden realm_curse_fx status removes itself on update without an active curse. The diagnostic spawn pass identified case 6351. The checker now requires the effect to spawn, checks that it has no solid body and probes the spawn pose if it disappears on the first tick. Other missing entities still invalidate the run. Passable effects and sensors remain listed separately from solid scenery in the JSON details.

Browser performance measurements are sensitive to load. The first short sample ran alongside several suites. The follow-up uses a minimum sample count. In the fixed-step diagnostic the first timing script could measure a previous scene during travel. The verified scripts check the active level ID and level name before sampling. Use sim-verified.log and perf-verified.log for the level comparisons.

## Final swing correction

The complete scan in full.log found one additional mismatch among 6,066 definitions and 18,083 cases. The Swing Platform could first appear with its deck at one location and its solid surface at another. A controller could update an offset before its previous value had been sampled. World now places that first pose without a spurious velocity impulse. The pendulum initializes at its clock phase, and the top crossbar supports feet. The dedicated test follows the plank for a complete cycle at three frame rates, three angles and two activation distances. All 18 runs measured zero gap. The final focused check in closeout.log includes the swing and the original 390 definitions. Keep the earlier reports to see exactly what was retested.

~~~sh
node dev/qa/p6_swing.mjs
node dev/qa/p1_collide.mjs --ids "$(node -p 'Object.keys(require("./docs/qa/release/start.json").offenders).concat("ch_swing_plat").join(",")')" --verbose --report=docs/qa/release/closeout.json
node dev/qa/p6_menu.browser.mjs ../Toybox-Builder.html
~~~

## Release measurements

Use the isolated measurements for the final build. The three-lesson test, perf-isolated.log, took at least 120 updates per scene. Its 95th-percentile World.update times were 4.7 ms in Spin and Twirl, 3.9 ms in Dive, Roll, Pound and 2.8 ms in Walls and Ledges. The limit is 4 ms. sim-isolated.log measures 300 updates per scene at fixed 60 Hz without rendering. It covered the hub and all eleven tutorial courses. Its maximum 95th percentile was 0.60 ms. These are two different workloads. The active render loop can need several physics steps to catch up after a slow frame.

~~~sh
node dev/qa/g_perf.mjs --dist release --game tb-school --only a4,a5,a6 --min-updates 120
node dev/qa/g_perf.mjs --dist release --game tb-school --min-updates 60
~~~

The full tutorial run in perf-camp.log measured at least 60 rendered updates per scene. All scenes were under 350 draw calls and 600,000 triangles. Six of twelve missed the 4 ms simulation target on this headless software renderer. The hub took 8.9 ms, Two Ways to Play 5.3 ms, Hop, Skip, Triple 5.5 ms, Spin and Twirl 5.7 ms, In the Water 6.7 ms and Tools of the Trade 5.6 ms at the 95th percentile. The other six passed. The highest median was 1.6 ms. The timing target remains open. Verify on a hardware-accelerated desktop browser. These tests do not establish that physical GPUs will show the same stalls or meet the threshold.
