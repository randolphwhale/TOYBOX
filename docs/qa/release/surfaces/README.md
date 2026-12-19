# Build 14 verification

These are development and release checks. The offline checksum in the parent directory identifies the HTML. Browser measurements used Chromium with SwiftShader on Linux. The editor and menu runs used the final CSS. Some mechanical checks ran earlier in the same pass. The previous playhouse directory documents build 13.

## Surface tests

- Run `node dev/qa/surface_scan.mjs` for the registry audit. It checks projected triangle overlap for opaque, visible, differently coloured surfaces on separate meshes in default builds. It does not exercise animation, transparency, depth precision at long range, instanced faces or every property combination.
- The source map in src/gfx/trimOffsets.json was generated using WRITE_TRIM=1 with the scanner. Rerun the scan normally after regenerating. Entries check geometry and colour before moving a decorative mesh. If the mesh order changes, check the result visually. Favour separate model surfaces for animated components.
- The scale sweep checks a different set of risks, including nearby faces, collision and walking surfaces. A warning can describe faces the renderer already orders. See scalefull for the older timed family and catalog-scale for the broader quick run.
- isolated checks creation on minimal stages. playhouse, festival_hazards and odd_hazards exercise gameplay. The gallery is a contact sheet, not a motion test.

## Playthroughs

Run `node dev/qa/g_complete.mjs --game tb-gauntlet --full` or use tb-unboxing. The main runs start new saves. Unboxing includes revisits and timed inputs, and uses game APIs for some actions such as puzzle pushes. A missing entry is a route failure, which alone cannot distinguish inaccessible content from a missed manoeuvre. Look at the Missing lines alongside the final counters. Some bits of progress are linked to the same objective.

## UI and performance

prop_layout renders the default selection panel for each visible piece at 1024 × 700 with placeholder thumbnail boxes. It checks element overflow, allowing intentional ellipses. It does not check all conditional panels, translations, keyboard focus or occlusion by siblings. release_layout tests front-end screens. pins_browser checks the maker annotation setting and Music Room entry. menusFinal tests real menu input with 3D rendering enabled.

Use `node dev/qa/large_world.mjs 100 --mixed --festival --pauses --soak` for the 3,600-update run. Each timing vector lists median, 95th percentile, 99th percentile and maximum wall time in milliseconds. CPU timings include simulation, transforms and scene hooks, excluding GPU work. The before run used the Node CPU profiler. Scheduling, compilation and garbage collection affect the tails. large_browser compares submitted draws and pixel differences at a single camera pose, without measuring frame times.

The final runtime change was to Zap Floor. zap, zapMotion, zapsurface, playhouse2 and pinsFinal include this change. Other browser checks predate it. hud records the initial full-resolution run. hud2 uses --software-layout, retaining CSS dimensions while reducing WebGL backing resolution, with frame-based waits. taps used the full renderer and two frame callbacks after each key. The full-screen matrix is still open.

The profiled log includes long stalls. Compare both soak runs before drawing conclusions. No claim of smooth frame delivery follows from the CPU median.
