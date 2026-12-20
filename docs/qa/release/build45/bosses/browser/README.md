# Offline Chromium review

## Studio views

[Original sheet one](before/models-default-1.jpg) and [sheet two](before/models-default-2.jpg) show the preset models before the art pass. Compare the [revised sheet one](builder/models-default-1.jpg) and [sheet two](builder/models-default-2.jpg) from the offline file with the Frost and contrast corrections. Look at the eye line, wrist and ankle joins, fencer's mask, clock hands, Hollow King's chains, exposed locks, moon and halo, suspended anchors, cabin and grouped controls.

The other four sheets in `builder` use strike poses at size 1 and windups at size 4. A mint primary colour replaces the default at size 4. Each silhouette is fitted to its cell for inspection. These views show component placement and the effect of changing colour. The [Builder report](../builder/README.md) covers actual world size and contact tests. [Sheet data](builder.jsonl) identifies all 23 presets in each pass.

```sh
node dev/qa/boss45/gallery.mjs /path/to/offline.html /tmp/pose-review
```

## Live views

These are earlier development checkpoints. They retain the contemporary HUD and equipment, including an earlier Kraken crown, earlier boss hit flashes and the original first-person weapon meshes. In the first browser batch, a substitute course without an explicit sky could inherit the last one. The later harness sets the day default and advances the environment as well as the HUD and particles.

- [First run](first.jsonl) sampled 15 frames, with complete replays for Kraken, Admiral Quasar and Countess Vesper. The [raised tentacle](live/tide_maelstrom_kraken-moon-175.jpg) presents a separate target to the left of the head. The [Admiral](live/star_admiral_quasar-column-600.jpg) is taking a prism hit.
- [Second run](second.jsonl) sampled 24 frames, with complete replays for Coachman, Vesper, the Unbeaten Mascot, Grandmother Glacier, Cornice King and Aurora Stag. The [Coachman's lane](live/gloom_headless_coachman-moon-318.jpg) points down the player's approach. [Vesper](live/gloom_countess_vesper-column-371.jpg) shows the fan during a hit. The later Twin Tugs sample includes the pickup alignment correction.

A row with `frame` is a still. A row with `pickupAt` contains the separate input-only replay outcome. Full replays advanced at fixed simulation steps and rendered at selected frames. They overlap the headless coverage and are not a frame-rate benchmark. The images under `live` are a selection.

```sh
node dev/qa/boss45/browser.mjs /path/to/offline.html /tmp/boss-views tide_maelstrom_kraken@moon@131,175,490@full star_admiral_quasar@column@452,600,1150@full
```
