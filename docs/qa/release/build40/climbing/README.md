# Climbing, ledges and trail alignment

20 December 2026 UTC. This record separates fixed-step simulations, real input in a browser and inspection of individual frames. All distances are game metres. The clips that prompted the work remain outside the source archive.

## Signal Hill

Import [the level](signal-hill.level.toybox), then choose **Play now** or open it for editing. The course has 87 parts and 22 coins. It leads from a pole to a ladder, a freestanding net and a final wall. Jump from the cap, spin through near the yellow stripes, jump off the far side and use the red stripe to time the last running leap.

The [four full routes](../regression/r8/signal40.log) used keyboard input in the game simulation at 20, 30, 60 and 120 updates per second. All collected 22 coins, reached the goal and raised the expected movement events. Both code and file transfers were used. [First attempt](signal01.log) missed the approach to the pole. [Second attempt](signal02.log) came off course after crossing the net. [Third](signal03.log) and [fourth](signal04.log) record the camera and course adjustments. The routes do not establish difficulty for a new player.

## Movement

The table compares the largest single step in the indicated part of a 60 Hz replay. The first four rows compare the [earlier tower and pole](climb-before.log) with [the revised lesson](../regression/r8/climb40.log). The last two compare [Build 39](ledge39-full.log) with [the revised wall](../regression/r8/ledge40.log). A catch can include the incoming fall. The last two rows measure the ensuing transfer to the top.

| Transition | Earlier | Revised |
| --- | ---: | ---: |
| Tower attachment | 0.439 | 0.030 |
| Ladder and net pull-ups | 0.407 | 0.128 |
| Pole to cap | 1.581 | 0.139 |
| Cap to pole | 1.756 | 0.152 |
| Running ledge vault | 0.326 | 0.173 |
| Pull-up from hanging | 0.200 | 0.134 |

At 60 Hz, the mean tower transition grew from 0.200 s to 0.472 s. The running vault took 0.350 s and the hanging pull-up 0.467 s in the sampled frames. The handoff retains the actual contact position and settles over time. The body has to clear the lip before moving onto the deck. The animation follows the same motion, including the return to the shaft on a pole.

The straight run and jump produced matching measurements in Build 39 and Build 40 at each of the four rates. Full-speed running covered 8.5 m in one simulated second. The 60 Hz apex was 2.66688 m above the start. The game still caps a simulation step at 1/20 s. Very slow real frames can change the wall-clock pace. These measurements do not measure frame rate on the reporting player's machine.

- [18 lesson and grip scenarios](../regression/r8/climb40.log) and [60 interaction cases](../regression/r8/grip40.log) include a jump away, sliding and braking, deliberate release, controls on the first grip frame, rebound keys, attack priority, obstructions, turning, missing landings, triggers and injuries. A wall behind a net permits a spin in place. An open net can be crossed. Release inhibits immediate recapture while the same input stays down.
- [45 gravity checks](../regression/r8/grips.log) include all six cardinal directions, fixed and moving supports and ledges. The [first run](gravityGrip01.log) passed only nine. The [second](gravityGrip02.log) includes corrected tilted sensors and support frames.
- [21 ledge and locomotion checks](../regression/r8/ledge40.log) include shimmying, drops, kick timing, disappearing ground and injury. [The first fixture](ledge01.log) conflated incoming fall speed with the pull-up. The test now bounds the initial step by incoming speed and gravity and checks motion independently after the catch. [Lost footing and injury](ledge03.log) also found stale references. The [later test](ledge04.log) covers their cleanup.
- Development traces include [the first control run](grip01.log), [the second](grip02.log), [expanded controls](grip03.log), [the follow-up](grip04.log), [missed triggers](grip05.log), [the corrections](grip06.log) and [additional edge cases](grip07.log). Counts across successive runs overlap.

## Harbour Moon

The long white streak was a ribbon joining two coordinate systems. On a curved world the stored attachment could still be in the local gravity frame while the rendered character was already in the final scene pose. The game now samples the final chest and weapon positions, stores their history in world space and resamples it at a consistent interval. Discontinuous travel clears the history. The authored gravity depth is unchanged.

[An early run](trail01.log) reproduced the error. The [latest simulation](../regression/r8/trail40.log) covers four rates, a true three-jump chain and six gravity directions with weapon swings. [The offline Chromium comparison](browser/st01.log) used physical key events in the existing Harbour Moon level in two builds, before and after the attachment change. Pip collected seven coins and reached the same position in both. The largest measured distance between the head of the ribbon and its attachment fell from 23.194134 m to 0.000001 m at the recorded precision.

| Moment | Earlier build | Revised build |
| --- | --- | --- |
| Takeoff | [Launch](trails/old-throw.png) | [Launch](trails/new-throw.png) |
| Changing up direction | [Turn](trails/old-turn.png) | [Turn](trails/new-turn.png) |
| At the rim | [Rim](trails/old-rim.png) | [Rim](trails/new-rim.png) |

## Browser controls

The [earlier opening card](browser/opening-before.png) still showed the generic running controls on a ladder. The game now uses the current grip and key bindings in the opening card, hint strip and pause guide. [The initial run](browser/cl01.log) caught the mismatch. The next queued job was withdrawn before launch to correct the pause command. [The tower run](browser/cl03.log) reached the victory screen. Its assertion required the running state after the final star, which had already put Pip in idle. The updated test checks for idle and the win together.

The [next attempt](browser/cl04.log) used a browser automation key alias which sent Numpad Divide. The [successful 40p run](browser/cl05.log) used the physical Slash key in the two-hands scheme. It reached the goal in Walls and Ledges, climbed onto and lowered from the pole cap, launched from balance, spun through the open net and slid down. It checked the pause controls after rebinding Let go to M and used that key to release. The same job completed the running vault and hanging pull-up. The [traces](browser/cl05/traces.json) sample the tower, pole and both vaults. The net spin has state and screenshot evidence only.

[Top rung](browser/cl05/02-ladder-knee.png) · [Balance](browser/cl05/09-pole-top.png) · [Rebound controls](browser/cl05/15-remap-pause.png) · [Other side](browser/cl05/17-back.png) · [Pull-up](browser/cl05/21-pullup-pull.png)

## Repeating a check

Run in the source directory after installing dependencies. The browser checks additionally need Puppeteer and Chromium. They run offline, use scripted key events and advance simulation in fixed steps. The browser timing is unsuitable as a frame-rate benchmark.

```sh
node dev/qa/climb40.mjs
node dev/qa/grip40.mjs
node dev/qa/gravity40/grips.mjs
node dev/qa/ledge40.mjs
node dev/qa/trail40.mjs
node dev/qa/signal40.mjs --out ../shares
node dev/qa/climb40Browser.mjs --file ../Toybox-Builder.html --out ../climb-captures --width 960 --height 540
node dev/qa/trail40Browser.mjs --file ../Toybox-Builder.html --out ../trail-captures
```

To compare the original movement, copy the ledge test into the original Build 39 QA directory and run it with `--reference`. Compare the four lines beginning with `Motion`. For a ribbon comparison, supply the previous offline file to the browser test with `--before`. The retained browser comparison used the build before the ribbon fix and the first one after it. Later regression checks used the final development source.

## Further play tests

Check other combinations of moving edges, obstructed net backs, tiny and giant grips, attacks while hanging, multiple simultaneous prompts and camera cuts. Inspect hand and boot placement under differently proportioned costumes. A correct attachment and a clean landing cannot establish every pose or the best difficulty for players.

