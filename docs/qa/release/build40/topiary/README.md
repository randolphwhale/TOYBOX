# The Sunny Side Sprint ledge

## Replay the catch

In Clover Common, approach Sunny Side Sprint over the round topiary on the Kickabout Canal side. A running jump can catch the outside of the arch as Pip descends. Keep pushing toward the door for a vault. To hang, release the controls just before contact. Jump pulls up, holding away drops back, and Jump while pushing away kicks off. Action and Crouch release the grip.

The [original trace](before.log) used all 58 pieces of Clover Common on source `b6cdae7`. It positioned Pip on the lawn 7.2 m along the negative local X axis of the 65° door, facing 155°. At 60 Hz, stand for six frames, hold W for eight, then W and Space for 42. Release Space for 14 frames while running, then try W and Space for 15 frames. Release both for 20 frames.

Pip was hanging at world position (−15.970, 3.2, −4.892), with the hands tied to the lintel. The door was advertising its entrance from the side. The bottom of the hanging body overlapped the ball. The pull-up path failed on its very first clearance check, and retrying the pull also postponed the settle into the grip. Action released the ledge on the next frame. It never needed to roll or activate the door.

## What changed

* A catch checks the whole body at its settled position. If the boots encounter an obstacle, Pip can lift them by at most one step and 0.35 m per unit of player scale. Five subdivisions find a clear height within about a centimetre at ordinary size. The usual pull-up checks still apply from the actual starting pose.
* A brief vault request survives the settle. A blocked pull-up leaves the player free to shimmy, including beside an overhang. If a solid closes into the grip, Pip lets go. The grip and pending motion clear on interruption.
* The movement hint uses the current control bindings and stays visible while hanging. The nearby door prompt yields during the catch and pull-up. Neither the door trigger nor the solid geometry of the topiary or doorway changed.

The [new readings](after.log) show the initial falling pose can still touch the foliage. The feet settle at 2.441 m relative to the base of the door, about 24 cm above the former grip. Across 1,388 boot and sole vertices the deepest original contact was 4.66 cm inside the ball. In the settled samples at 20, 30, 60 and 120 Hz the nearest vertex was 9.98 to 10.21 cm clear. This compares rendered vertices against the ball collider. It is a sample of a moving pose.

## Test scope

Run `node dev/qa/topiary40.mjs` from the source root. The `--reference` mode is for the old source only. Copy the same script into that checkout to assert the original blocked grip and release. The Node cases use the real game input mapper, camera, physics, player and level parts. The runner supplying locked or open state in Node records travel requests without changing levels. The tests place the player at the start of each approach.

The initial pass covered [37 cases](after.log). The four rates exercise both a running vault and a settled jump. Other checks include rotations, plant variants, scaled plants and heroes, a rebound release key, backward exits, shimmy, a late obstruction, warp, portal entry and locked bars. A large ball or a larger player can land on the foliage instead of taking the grip. The test requires a clean exit with lateral movement in those cases.

The [integrated pass](integrated-5dee6d8.log) repeated those cases and added a W + D jump from a 200° heading. The live camera faced 8° west of negative Z at the catch. All 38 cases passed.

| Control suite | Result |
| --- | --- |
| [ledge40](ledge40.log) | 21 movement, vault, shimmy and release checks |
| [grip40](grip40.log) | 60 input, moving-piece and contact cases |
| [climb40](climb40.log) | 18 climbing and transition cases |
| [knack40](knack40.log) | All 20 public editor moves observed, including rule-driven controls |
| [door40Gravity](door40Gravity.log) | 24 gravity door and carried-item cases |
| [gravity40/grips](gravity40_grips.log) | 45 oriented grips and moving decks |

Run `node dev/qa/topiaryBrowser40.mjs --file ../Toybox-Builder.html --out /tmp/door-lip` for the offline campaign check. It starts a test save in the W1 hub with levels unlocked, sends browser key events at a stepped 60 Hz and saves the normal game view and a separate close-up.
