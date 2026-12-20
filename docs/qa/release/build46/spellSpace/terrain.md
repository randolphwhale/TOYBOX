# Spell terrain in play

## Authoring contract

A level may supply `settings.spellTerrain = {expiry:'vanish', waitForEmpty:false, channel:''}`. Each setting is optional. A natural timeout removes the support and releases an attached player. Choosing `boost` gives a rider a spring impulse while the support disappears. Enabling `waitForEmpty` defers timeout until the last rider or grip leaves. A named channel pulses once when removal actually happens. Each separate platform has its own clock. A Beanstalk's cap and stalk share one clock, occupancy decision and pulse. A one-use bounce, a broken device and a boss's scripted attack retain their own removal conditions.

The ring stays outside the solid, turns orange and pulses for the last second. It stays turquoise while waiting for release. On a climbing pole it follows the player's hands during the warning. A third Grove card doubles both the lifetime and the warning for a pole, flower, tree, disc or rope. It leaves pillars, pegs, boulders and devices unchanged. The preview and the eight school shape cards share `cardTerrain(id, level, growMul)` in `src/play/spellSpace.js`. The helper returns `{shape, life, warning}` in seconds, or null for a card without a terrain entry. Use `spellLifetime(shape, seconds, growMul)` for a terrain piece without an associated card. The clock is sampled at creation. It advances with the mechanism's simulation time.

## What failed

On c05b7db, the casting controller supplied scene positions to temporary shape constructors while keeping player movement in the local gravity frame. The meshes and contacts were still upright. Five rotated approaches missed the pole. The sparkles could appear 26 m away. On two side walls a jump even landed on the side of the misoriented spout and it pushed the player sideways. A resonant pole expired at 12 s below a cap still live until 24 s. An occupied spout could keep pushing into a low ceiling.

Temporary terrain now binds its mesh and collision geometry to the placement frame and follows a moving moon's material. Local yaw is applied exactly once. The player controller supplies the spring velocity and the ordinary grip-release path. The rising cap checks full rider clearance before moving.

## Reproduction

* `node dev/qa/spell46/terrain.mjs` passed 23 cases. The same script against c05b7db passed 4. Seven rooms use a card pickup and Cast, then held forward to climb and bounce. A second pass uses a jump, brief braking and a moving-platform landing. A further nine cases cast with Grove resonance, grip and shorten the remaining timer for release, boost and wait. They count grab, release and expiry channel edges.
* `node dev/qa/spell46/support.mjs` passed 15 cases. Six use a spawned platform under the player, with and without a ceiling. The roof was at 3.5 m. The three corrected lifts stopped with the player's head at 3.495 m and waited until the player walked off. The matching baseline subset was run with `'rising under roof'`. Four rotated rope cases compare rendered yaw with ground queries just inside and outside the long edge. Three use ordinary pickup, cast and climb controls on stationary, translating and yawing moons. The cap stayed on the pole to within 2 mm and each route ended in a bounce. Another right-wall run followed the entire 24 s timer at 60 Hz, including 120 warning frames and exactly one climb release. The final case invokes all eight shape implementations at three levels with and without resonance, comparing 86 physical pieces with the preview.
* `node dev/qa/w3_combat.mjs --only=cast` exercised 48 of 48 school cards before and after. It checks that casts succeed in its standard arena. It cannot establish full support or gravity behavior by itself.

Logs are in `before` and `after`. All checks above ran in engine worlds. They do not establish the readability of the visual cues in a browser, every mounting combination or every shape produced by older franchise spells.
