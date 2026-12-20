# A visible opening

An offline Chromium replay caught the Drowned Dreadnought flashing almost solid white. The attached frame is from its moon trial after 356 world updates. The damage feedback used the same bright emissive overlay on dark eyes, armour and already luminous surfaces.

Boss flashes now scale by the base colour brightness and compensate for strong emissive materials. The smallest accents retain their contrast. The existing hitstop, invulnerability and ordinary enemy flashes are unchanged. The playback harness also updates the environment and defaults unspecified skies to daytime, avoiding inheritance from a previous course.

In the earlier gallery the Cornice King's eyes and crown sank into the snow. The Aurora Stag had disconnected legs and its pale antlers were hard to distinguish from their dark recovery state. Their rebuilt features account for which mesh primitives have a foot origin. The Stag lowers its neck as it charges, moves the legs in diagonal pairs and loses light and colour as it recovers. The default Boss Builder gained a visible belly, two fangs and a moving mouth. Madame Cobwebb's legs have brighter joints.

## Checks

Run from the project root with Node.

- `node dev/qa/boss45/paint.mjs` passed 14 deliberate controls. On each of five bosses on both surfaces the test checked private emissive colour changes and restoration against an ordinary Tin Drummer. The other four controls sample Stag leg and neck attachments, bright and dark antlers, crown height and face clearance. The pose checks use bounding boxes and material values. They cannot judge the final lighting.
- `node dev/qa/boss45/bodies.mjs boss_core gloom_madame` passed both Builder mesh and collision checks at sizes 1, 2.2 and 4.
- `node dev/qa/boss45/run.mjs frost_cornice frost_aurora boss_core gloom_madame` replayed all eight fights with input alone, through the reward. These repeat existing coverage.
- Separate reruns of `release.mjs`, `owned.mjs`, `interruptions.mjs` and `../w4_frost.mjs` all exited successfully.
