# Transparent routes • verification record

## Reproduce

From the project root, use the project dependencies and Node 24. The browser scripts also need Puppeteer and Chromium, as described by `dev/qa/lib.mjs`. Use disposable output paths. A fresh browser profile contains all test saves.

```sh
node dev/qa/pipes44.mjs
node dev/qa/pipeStress44.mjs
node dev/qa/pipeCamera44.mjs
node dev/qa/pipeLanding44.mjs
node dev/qa/v2_palette.test.mjs
npm run build -- --outDir dist44
node dev/build/offline.mjs dist44 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist44
node dev/qa/pipeBrowser44.mjs --file ../Toybox-Builder.html --out ../pipe-browser
node dev/qa/pipeExport44.mjs --out ../pipe-browser
node dev/qa/numberBrowser44.mjs --file ../Toybox-Builder.html --out ../number-browser
```

The 19 December 2026 checkpoint used Node 24.22.3 and a clean copy of `fd7457b` plus the teleport and loadout changes from `3fa4b80` and this feature. It includes the Build 40 gravity, parcel and flip APIs. The other development branches were outside this run. Release integration should repeat these checks against the final combined game. The attached logs omit the queue status and trim trailing whitespace.

## What failed in Build 39

The original `glass28`, `extra29`, `linked31` and `motion31` scripts all passed on `9e2952d`. Two further scripted probes ran 42 and 38 scenarios on the unchanged game using real Worlds and synthetic input. They exposed these defects.

- Restarting ten frames into a straight ride retained a glass hold without a ride. A button retry, paused retry, teleport or new controller could lose to the next pipe position update.
- At a quarter turn around X a visibly connected rigid assembly had a simulation gap of 5.657 m. Its courier mesh drifted 2.187 m from its traffic position. Roll could move the rider 1.669 m from the intended line.
- A hidden duplicate blocked a good joint. Moving a ring a tenth of a millimetre across a rounding boundary could sever it. Spawning a missing section left the network unchanged.
- Under leftward or rightward gravity, the four cardinal inputs on a crossroads produced a single choice. A short tap ending five frames before the fork expired too soon. The preferred branch could send the hero into an inactive route.
- A blocked outlet could push the hero behind the exit. A route with two entrance-only docks could take 45 seconds to escape.

The regression scripts below exercise these cases with assertions. They also cover several defects found during development, including camera reversals at high speed, courier tunnelling, a shutter closing on an admitted passenger and blocked alignment onto a second layer.

## World and editor checks

The Node scenarios use the actual registry, World, camera transforms, collision and player code with scripted input. Several tests place the actor at a ring or supply a precise signal change, hold or edit. These measure simulation state and projection rather than rendered frames.

| Script | Checks |
| --- | --- |
| `pipes44` | 125 worlds, 6,080 generated extension placements and 56 gap fits through compact save and reopen. Includes hidden, removed, replaced and newly spawned pieces, ambiguous rings, restart subscriptions, a second owner, retries, interrupted rides inside solids, cinematic motion, local tempo and delay, switched gravity, button remaps, Jet timing, rewards, timed shutters and hero pose constraints. |
| `pipeStress44` | 300 deterministic topology changes matched fresh editor graphs. The timing samples cover 16, 128 and 1,024 lightweight straight-section proxies with zero, one or all moving. Each group records 120 calls after 24 warm-ups. These timings exclude meshes, full World ticks and GPU work. |
| `pipeCamera44` | 62 worlds including 56 m rides, ascent and descent, forced first person and overhead views, flip excursion, layer arrivals, room scroll and flip transitions, and all six field directions in four views. The projected centre of a rider must stay inside 85% of each screen half-extent. The camera must turn less than 0.4 radians per sampled frame. |
| `pipeLanding44` | 160 worlds including 144 combinations of horizontal, oblique, ascending and descending exits, six gravity directions, two carry sockets, and three obstruction controls. Also tests upside-down decks, orbital gravity, mounts, a same-position teleport and six layer transitions. A thin obstacle can block alignment even with clear endpoints. |
| `v2_palette.test` | Checks parsing, ranges, property tips and the displayed precision of lengths, fractions, transforms and imported values. |

With a rigid train turning around X, Y and Z at 20, 30, 60 and 120 Hz, maximum measured ring, centreline or courier discrepancy stayed below 0.000001 m. The head-on courier tests vary the start frame at a typed speed of 90 m/s and a doubled clock. A disconnected crossing is a control for false hits. A separate control tests the legacy High Road from both ends.

### Bell Harbour outcomes at 60 Hz

Each row is one scripted playthrough. Direction and shelter timing change the result. This is a regression target for the course, with no estimate of human difficulty.

| Route | Time | Coins | Hearts left |
| --- | ---: | ---: | ---: |
| Automatic | 8.45 s | 10 | 2 |
| Wait in bell | 11.62 s | 10 | 3 |
| 24 m/s and Jet | 5.07 s | 15 | 2 |
| 2 m/s | 24.53 s | 10 | 1 |
| Both banks | 11.90 s | 20 | 2 |

## Existing checks and packaging

All 19 Node scripts exited successfully. The [legacy log](logs/legacy.log) combines 14 existing scripts, including the 39 flip-return checks, 45 view-kit checks, door transfers and carried objects. The five focused logs cover [world routes](logs/pipes44.log), [cameras](logs/pipeCamera44.log), [landings](logs/pipeLanding44.log), [joint refresh](logs/pipeStress44.log) and [numeric controls](logs/v2_palette.test.log). The last suite passed 78 checks.

The [build and chunk report](logs/package.log) records 52 offline modules, 19,220,337 bytes and no static import cycle. The chunk checker covered 1,037 files. Vite also reported modules with both static and dynamic imports in kart physics, kit loading, GameProject and Sfx.

The refresh timings are particularly sensitive to other work on the same CPU. In the 1,024-piece test with one section moving, the median was 0.054 ms and the 95th percentile 0.155 ms. For all pieces moving together these rose to 0.391 ms and 8.57 ms. The longest sample was 36.51 ms. Recheck this with a frame profiler in a quiet environment before using it as a performance budget.


## Offline browser and exported level

The [browser run](logs/pipeBrowser44.log) used HeadlessChrome 151.0.7922.34, SwiftShader, a local HTML file and offline mode. The script stopped the normal animation loop, sent keyboard events and advanced the real World, HUD and particles at 60 fixed ticks per simulated second. It rendered selected moments for inspection. Reported course times are simulation time.

- Opened **Bell Harbour** in the Toy Sets showcase menu. Flushed autosave, reloaded and compared all 73 pieces, including their settings. Saved the share code, downloaded a plain level, selected it in the import file picker, saved the imported slot and checked the pipe settings.
- [Native and portable decoding](logs/pipeExport44.log) reopened the [downloaded level](Bell-Harbour.level.toybox) and [share code](Bell-Harbour.code.txt). Both matched every original part, transform and property, without a warning or unknown type.
- Walked from spawn, held Space through the bell, waited at the shutter, left at the merge and collected the star. Keeping the original speed saved all three hearts with this timing.
- Selected the entrance in the editor. Entered **24 m/s** in the inspector and tapped the indicated Jet key for one tick. Reached the goal with 15 coins and two hearts. Entered **2 m/s** and let both forks choose. Finished with 10 coins and one heart.
- Checked the two branch labels and lower prompt for mutual overlap and viewport clipping at 1200 × 800 and 760 × 480. The narrow view also showed the usual small-window advisory above the route. See the [passing bell](03-bell.jpg), [second fork](05-merge.jpg) and [fast tap](08-fast.jpg).
- The [inspector test](logs/numberBrowser44.log) measured field widths and checked off-step values, Escape, centimetres, millimetres, yaw, relative scales, mixed selections, undo and the 48 km fit option. Selecting a legacy 84 m tube preserved its saved value. Editing the length applied the 24 m maximum. The long fit stayed in preview.
- Staged two grouped docks at 37° with the editor API. Selected **Add at forward** on the suggested 57.375 m fit. One undo removed all three 19.125 m tubes. Redo and reload retained the lengths, facing, group and links. Placed the player at the lip for the full bridge crossing and checked release.
- Reopened **The High Road** by its original showcase key and walked onto the old upper path. The player exited alive on the upper deck.

These runs do not measure real-time rendering speed, subjective aiming comfort, gamepad input or other browser engines. They cover one editor viewport and two play sizes. The 48 km case tested planning only. The lane adjustment probes are finite samples at up to 0.1 m spacing. Very thin edge contacts and later motion still need playtesting. Vehicles do not board. Large riders or parcels can extend through the glass during a ride. See [the building guide](README.md) for recovery and course design.
