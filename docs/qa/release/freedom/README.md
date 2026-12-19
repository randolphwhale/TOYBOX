# Build 15 regression runs

From the source directory, install the locked dependencies and run the following commands. The browser tests use Chromium through Puppeteer. Set PUPPETEER_EXECUTABLE_PATH to the installed browser if needed.

```sh
npm ci
npm run build -- --outDir dist15
node dev/build/offline.mjs dist15 ../Toybox-Builder.html
node dev/qa/edit_audit.mjs
node dev/qa/freedom.mjs
node dev/qa/isolated_parts.mjs
node dev/qa/scale.sweep.mjs --ids=dev/qa/resize-review.json --quick --out=resize-results.json
for g in school buttonwood gauntlet unboxing; do
  node dev/qa/g_complete.mjs --game tb-$g --full
done
node dev/qa/w3_battle_engine.test.mjs
node dev/qa/battle_pairs.mjs --n 100
node dev/qa/battle_pairs.mjs --moves 'Eclipse,Tag Out' --n 1500 --seed balance15
node dev/qa/large_world.mjs 100 --mixed --festival --pauses --soak
node dev/qa/large_world.mjs 150 --mixed
node dev/qa/large_browser.mjs
node dev/qa/starter_browser.mjs
node dev/qa/pet_shelf.mjs pets.png
node dev/qa/prop_layout.mjs
node dev/qa/release_layout.mjs
node dev/qa/pins_browser.mjs
node dev/qa/s4_menus.mjs --dist dist15 --dom-only --v
node dev/qa/v2_hud.browser.mjs --dist dist15 --out hudshots --software-layout
```

The scale sweep intentionally returns a warning while findings remain. The HUD test reduces the WebGL backing resolution for software rendering and preserves the CSS viewport. The menu test suppresses 3D drawing. The full collection runner uses simulation steps and game commands. It checks saved progress and credits. Run hands-on gameplay tests separately.

The first menu run missed opening photo mode after changing control schemes. The rerun allowed two animation frames for the released key before switching contexts and waited for the photo state. Inspect menus and menu2 together. The gallery was resized after the property panel sweep and tested separately in the final HTML.
