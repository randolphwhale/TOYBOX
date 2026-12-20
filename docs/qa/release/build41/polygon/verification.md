# Polygon Studio test record

The [first test build](build.log) used the original Build 39 code with Polygon Studio. The [combined candidate](integrated.log) added the Build 40 changes, brush corrections and backdrop control. Both used headless Chromium with SwiftShader on shared Linux CPUs.

The combined candidate passed the Node geometry and gameplay checks, the [Orchard Post editor](orchard.log), a [new browser import](play.log) of the original Mothlight Lane download and the [full workshop repeat](browser-repeat.log). The repeat used an offline HTML with SHA-256 `3293f5cea6a75e372919c8a75d6cc3a7f19c22d84687f00be62c9f13268520ef`. It adds checks for shelf quota failure and overdue background frames. A later candidate replaced the periodic backdrop refresh with invalidation on visible changes. The rendering section identifies the build for each measurement.

## Reproduce

Use Node 24 and npm from the project root. The brush test needs Node 22.15 or later to skip the CSS import. The last five commands use the shared Puppeteer helper and its test-slot lock. Run each browser command to completion. Set `ORCHARD` to the absolute path to the authored `src/parts/orchardPost.js` if it is in a separate checkout.

```sh
npm run build -- --outDir dist41
node dev/build/offline.mjs dist41 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist41
node dev/qa/workshops28.mjs
node dev/qa/extra29.mjs
node dev/qa/appearance21.mjs
node dev/qa/text.lint.mjs polygon_decor
node dev/qa/originality.lint.mjs
node dev/qa/determinism.lint.mjs
node dev/qa/polygon41.mjs
node dev/qa/polygonBrush41.mjs
node dev/qa/polygonBackdrop41.mjs
node dev/qa/polygonRoute41.mjs
node dev/qa/studio31.mjs
node dev/qa/polygonStudio41.mjs ../polygon41
node dev/qa/polygonPlay41.mjs ../polygon41/files/mothlight-lane.level.toybox ../polygon41-play
node dev/qa/polygonOrchard41.mjs ../orchard41
node dev/qa/polygonFrames41.mjs --live
```

The gallery and play tests use fresh browser profiles. Use the exported file path printed by polygonStudio41 if a previous download had the same name. Evidence logs omit queue-only lock messages. Sample timing depends on concurrent load.

## Geometry, ownership and play

[Full checks](geometry.log) run against the actual registry, Three.js meshes, collider distance queries, LevelStore and World.

- Twelve drawings include all six examples, a 3 × 10 × 4 cm piece, whole-sheet faces and a model spanning 14 m front to back. Each runs against three collision modes and five scales including ¼×, 64× and mixed-axis extremes. The 180 combinations check the world-space bounds, footprint, every authored corner, preview wire, drawing fit, hitbox fit and inverse grid transform. Strict validation also covers crossed and touching edges, short edges and non-finite points.
- Eighteen invalid file cases cover malformed formats, scalar types, names, geometry, depth, pivot, ID, finish and size. Recovery tests include missing artwork, damaged shapes, a damaged shelf entry and a malformed shelf.
- Six transfers cover current and legacy level codes, readable and compact level files, a game code and a game file. Each carries three 24-layer, 64-point-per-layer designs, with appearance overrides, across two areas. The history test checks independent object ownership, duplicate placement IDs across rooms, shared Apply, Undo, Redo and detachment.
- Twenty 120-tick drop tests check ordinary, rotated, shifted, thin, wide and tall proxies. They distinguish disabled terrain, starts-hidden parts and invisible solids. Separate runs exercise a wall, a false wall, a jump, a moving platform, an off-centre spin and a stationary enemy.
- Two karts and three mounts run on custom floor and ceiling pieces with a stationary walker. Each is mounted directly, rides through normal → inverted → normal gravity, then moves under scripted input. This tests support and controls after the flip. Mount pickup and race rules are outside the fixture.
- Moving surfaces run for 360 ticks at 60 Hz for each of the six field directions and a planet. The first combined run missed all four side approaches. The old fixture compensated for a Build 39 shift around Pip’s middle. Build 40 places the feet at the start marker. Moving the starts to the centre of the same 50 cm slab fixed the test setup. After first contact the hero stayed grounded. Maximum drift along the route was 5 mm in the planet case.
- The repeated-drawing CPU sample builds 24 copies of a 24-layer, 1,536-point design. It checks shared mesh geometry and distinct colliders. It measures 180 world updates after 30 warm-up ticks. It excludes GPU time and does not represent a full Arcade scene.

### Brush placement

[Line, Scatter and stamp checks](brush.log) use the editor methods, LevelStore, Three.js scene, ground raycasts and history. They supply the cursor position directly and omit the DOM, keyboard, sound and gizmo hooks.

A 107° placement has an off-centre pivot and unequal scale. Before correction, the line brush placed all nine copies 1.2 m below ground. The new test measures the resulting meshes along the curve, on raised pads under the feet, on a straight line without ground following and with a low pivot. It also checks an ordinary Toy Block. Scatter checks include the original facing, a displaced narrow support, 30 turns with size variation, a flower mix, an updated drawing, removal and an unlinked sample. A saved stamp's actual base, dimensions and colour must match. Resize and Undo must retain footing.

## Editor and standalone transfer

The [isolated workshop run](browser.log) and the combined repeat used local offline HTML files. The test pauses the renderer's automatic loop after boot for repeatable interaction and advances the simulation explicitly. It uses the editor API for selection, scene setup and export, Puppeteer pointer and keyboard actions inside the workshop, the design file picker and the game's import dialog for the downloaded level.

- Layout checks cover 390 × 844, 650 × 840, 760 × 540, 800 × 600, 960 × 720, 1190 × 800 and 1200 × 768. The narrow layouts scroll vertically. Tested controls had labels and no horizontal overflow. Both canvases were in the tab order. The test includes a keyboard-only drawing and Cancel. Screen readers, touch devices and physical controllers remain untested.
- Drawing checks cover pointer creation, editing, one-centimetre nudges, a layer clone, mirroring, colour, finish, pivot, hitbox, turning and zoom, Undo and Redo, Apply, browser reload, standalone export and reimport. They also exercise a 16 m drawing displaced 6 m, extreme unequal scale, a 1,536-point draft, attempts past the layer limit and file errors that must preserve work.
- Placement checks exercise the inspector brush, an unlinked copy, Alt+click, ghost and frame dimensions, coloured invisible solids, disabled collision, three copies across two rooms, stale shelf entries and staged shelf removal. Forcing a shelf write to throw in the combined repeat left the previous shelf intact, saved the in-level design and allowed Undo.

### Orchard Post

[Orchard Post](post-office-level.png) uses a 23-layer office with a separate banner, a parcel marker, pinwheel, cable support and moving parcel. The Node check imported the authored stage into the Polygon Studio checkout. It compared runtime geometry to the actual artwork, checked every collider, turned the pinwheel through 60° and rode the parcel 2.35 m with 7 mm maximum offset.

The combined browser opened every drawing, verified its preview, cancelled and compared the full level. It placed distinct drawings with one pivot and suppressed exact repeats. A saved stamp retained colour, changed size, dropped to ground and undid correctly. The Line and Scatter panels displayed the sampled drawing with the correct facing and scale after another part joined the mix.

### Workshop rendering

The [controlled frame test](backdrop.log) exercises an idle workshop, navigation, animation, camera movement, preview, pop, flash, resize, close, detachment and gameplay. Before the correction a slow renderer could redraw the scene on all 60 requests. An interim timer reduced this to five refreshes with every request overdue and zero in 30 ordinary idle requests. A [live test of that timer](frames-timer.log) showed why it was insufficient on a busy software renderer. Thirty point changes on Sunwheel coincided with three background renders and a 1,846.5 ms 95th-percentile frame interval. Thirty orbits of the maximum stack also coincided with three background renders and a 5,964.9 ms 95th percentile.

The [current controlled check](backdrop-current.log) records one initial draw, then zero redraws on both 30 ordinary and 60 overdue requests. The renderer watches the model, camera, lights, canvas, visibility, world and store. Animated previews, moving cameras, live effects, play and a closed or detached dialog still render normally. The drawing grid and orbit preview have separate update paths. These counts measure scheduling only.

The [live repeat](frames-live.log) uses roll/41 dc207b6 offline, SHA-256 `5dc7e6a71707160e3b7843d9482975f70e8bd4c6d7788ddb37e1b379d56ad7af`. Run `node dev/qa/polygonFrames41.mjs --live` with the target file in `OFFLINE`. Chromium 151 used SwiftShader at 960 × 720. Each of the eight actions had six warm-up and 24 measured frames on a shared host.

| Drawing | Action | Median interval, ms | 95th percentile, ms | Worst, ms |
| --- | --- | ---: | ---: | ---: |
| Sunwheel | Idle | 19.4 | 2,986.0 | 3,308.8 |
| Sunwheel | Pan | 16.7 | 25.6 | 27.8 |
| Sunwheel | Orbit | 16.9 | 126.3 | 133.5 |
| Sunwheel | Point edit | 80.9 | 157.4 | 2,295.7 |
| 24 layers, 1,536 vertices | Idle | 19.5 | 119.6 | 130.5 |
| 24 layers, 1,536 vertices | Pan | 20.4 | 866.8 | 1,159.6 |
| 24 layers, 1,536 vertices | Orbit | 16.7 | 43.8 | 76.6 |
| 24 layers, 1,536 vertices | Point edit | 160.2 | 1,612.0 | 2,905.8 |

All eight scenarios had zero backdrop renders after warm-up. The orbit and point tests each submitted one model update during the burst. Keyboard handler costs stayed at or below 4.5 ms. Long stalls remained, particularly on dense point edits, so these tests do not establish smooth desktop performance. The browser test also dispatched a visibility event and confirmed exactly one background refresh. It confirmed that the first editor frame after Cancel was live and that the dialog and watcher were both removed. An earlier version checked synchronous rendering and asynchronous native close cleanup together, which could report a false failure. The two checks now observe their respective events.

### Mothlight Lane

[Route checks](route.log) import the exported level in the Node gameplay engine. Three linked lamps have distinct glass colours and both moths move. A variant toggles one lamp and the step with a signal, leaving the other lamp colours and the hero's footing intact. With no jump, the hero falls in the gap. After one jump, the second ledge stops the hero. All 25 tested two-jump timings finish. On the earliest second jump, one coin goes uncollected.

A browser transfer test timed out waiting for the import action in a second window while the screenshot showed the correct preview. The [receiving test](play.log) then started a separate browser and opened the original download through the file picker in the combined candidate. Play now opened all 38 parts. After 120 settling ticks, Puppeteer held W and jumped at ticks 58 and 116. The level ended after 151 movement ticks with 10 coins, no deaths and a star. The test observed no script errors or external requests.

The combined workshop repeat produced another 17,244-byte download. The only changes were the export timestamp and four generated identifiers. Its Node route log matched the original byte for byte, including both failure cases and all 25 successful jump pairs. A [second receiving run](receive-repeat.log) imported and played that repeat download in another fresh browser. The same inputs collected all 10 coins in 151 movement ticks with no deaths. The file bundled here is the first download.

## Other tests and known failures

[Studio 31](studio31.log) passed against the same `dc207b6` offline HTML as the live rendering study. `node dev/qa/studio31.mjs` selected the box collider, switched back to Layers, added a star and confirmed one undo and redo restored all six layers and the box. It then opened Tune game and Pet moves, edited a species and checked the game had exactly one modified learnset. This test pauses the outer render loop and calls the inspector directly. It confirms game settings could be opened and applied. It does not independently check the balance value.

The older Studio 31 script selected a dropdown by position. An initial update timed out waiting for the inspector, and a later one selected the main editor's Layers button behind the modal. The passing version renders the inspector first and scopes its controls to the open workshop.

[Compatibility checks](compatibility.log) pass the Build 28 workshop, Build 29 extras, Build 21 appearance, Custom Decor text and originality tests. The repository-wide determinism lint fails on the unchanged Build 39 files `src/parts/obstacles.js` and `src/play/regionStream.js`. The test baseline was left intact.

## Limits of local browser storage

In an independent probe outside the workshop, four immediate reloads of the offline game retained both an autosave and an unrelated key. After saving and downloading an arbitrary JSON Blob, one of three immediate reloads returned an empty local storage area. The same procedure on a small blank HTML file kept both values. The cause is unconfirmed. This behavior was observed in a temporary headless profile using `file://`. Save a level or design file before moving between browsers or computers.
