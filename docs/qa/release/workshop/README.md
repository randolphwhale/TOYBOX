# Build 16 test record

The two CSV files are work lists, one for authoring decisions and the other for scale warnings. Sort by category or by ID to compare with the current catalogue in docs/editing-review.csv. Each row in the authoring list retains the original questions. A blank remaining question indicates that the existing heuristic no longer prompts. It does not certify gameplay.

## Reproduce the targeted checks

From the extracted toybox directory, install the project dependencies and use Node 24. The browser tests require Puppeteer and Chromium. The offline tests expect Toybox-Builder.html in the parent directory.

```sh
node dev/qa/workshop.mjs
node dev/qa/workshop_play.mjs
node dev/qa/pickup_review.mjs
node dev/qa/actor_review.mjs
node dev/qa/isolated_parts.mjs
node dev/qa/edit_audit.mjs
node dev/qa/scale.sweep.mjs --ids=dev/qa/review16.json --quick --out=prior-resize.json
node dev/qa/scale.sweep.mjs --ids=dev/qa/expanded16.json --quick --out=new-resize.json
node dev/qa/festival_hazards.mjs
node dev/qa/kart.slope.mjs
node dev/qa/kart.feel.mjs
node dev/qa/p5_track_hazards.mjs
node dev/qa/w3_battle_engine.test.mjs
node dev/qa/battle_pairs.mjs --moves 'Last Laugh' --n 2000 --seed check16
for id in school buttonwood gauntlet unboxing
do
  node dev/qa/g_complete.mjs --game tb-$id --full
done
npm run build -- --outDir dist16
node dev/build/offline.mjs dist16 ../Toybox-Builder.html
node dev/qa/workshop_browser.mjs
node dev/qa/prop_layout.mjs 1024
node dev/qa/s4_menus.mjs --dist dist16 --dom-only --v
node dev/qa/v2_hud.browser.mjs --dist dist16 --out hud-captures --software-layout
node dev/qa/large_browser.mjs
node dev/qa/large_world.mjs 100 --mixed --festival --soak --pauses
node dev/qa/large_world.mjs 150 --mixed --pauses
```

## Interpreting the logs

- The campaign logs with final_ prefixes cover the second progression run. Earlier checks ran throughout development. A later change added the original kart's surface response and independent controls. The dedicated kart checks ran after that change.
- The pickup check tests the display-only rule, zero spin and zero bob. Several items have separate sparkle, sway or lighting effects. The workshop check also verifies exactly-once rewards and signal activation.
- Each row in final_actor_review has ID, scale mode, constructor name, actor and no-contact flags, radius and height at 1×, then radius and height at 2×, then a hit-handler flag. Compound bosses and independent attacks need individual review.
- The first HUD run missed a transient badge. Keep the original log alongside the repeat. Panel scans use placeholder thumbnails, skip hidden definitions and allow intentional ellipses. The full panel run preceded the final Go-Kart controls. The six updated panels were also checked against the final offline file.
- Performance arrays contain the median, 95th percentile, 99th percentile and maximum in milliseconds. The large world test runs one simulation tick and scene preparation per sample. It does not draw. The large browser test compares rendering of a fixed view before and after batching. It cannot establish sustained frame rate. The baseline and intermediate traces are retained to show variability.
