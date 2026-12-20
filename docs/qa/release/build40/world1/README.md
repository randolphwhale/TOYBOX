# Sunny Side Up

These cases use the first world of *Pip and the Great Unboxing*. They focus on the transitions reported during development. Timing in the simulations comes from directed steps. It does not measure a desktop frame rate.

## Additional offline checks

Two 40o and 40p runs in [the NPC capture](np02.log) had identical positions, headings and speed across 178 ticks. Compare the [original](browser/before-grubb.json) and [revised](browser/after-grubb.json) traces. Each run yielded 89 pictures. The angular peak while walking fell from 0.75861 to 0.08876 radians.

[The offline canal replay](bank01.log) compares 40p and 40s. [The old rim](browser/before-rim.png) and [the new one](browser/after-rim.png) show the change to the bevel. The grass on Sunny Side Sprint changed too ([before](browser/before-sprint.png), [after](browser/after-sprint.png)). At the [canal bank](browser/after-bank.png), both versions stood at the same position at ticks 451 and 573, then moved with a fresh A press. This particular route did not reproduce an intermittent missed key release.

## Mouse and keyboard ownership

On the [40p offline browser run](repl1.log), real keyboard input reached z = 98.07 with a star. Clicking **Play again** left the new attempt at the start with both input disabled and Pause showing. That run stopped at its first failed assertion. The earlier simulation isolates the disabled-input failure. The asynchronous pointer path needed separate tests.

- The app and the closing results screen now share a pending mouse capture. Losing the lock unexpectedly still pauses.
- When capture is refused, the click-to-resume layer yields to a new results screen or another cursor menu. A late response belongs to the request that opened it.
- An in-place restart closes an editor victory or loss screen, including its input handler. Detached HUD callbacks can no longer apply a previous respawn to a different level.

The [pointer simulation](locks0.log) reproduced five failures in seven cases. The [same checks](locks1.log) and [directed two-win run](../regression/r11/replay40.log) pass in 40u. The pointer test uses a simulated browser event queue. A new offline replay with native pointer capture and the editor restart check remain separate.

## Sunny Side Sprint

On the [original run](replay01.log) the course completed, the card offered Play again and the runner went back to play. Pip remained at z = −3 with input disabled. The Pause handler could still open because it has a separate path.

The 1.1-second victory sequence now owns a specific world's input until its result screen closes or the world is rebuilt. Leaving clears stale edges, restores the previous enabled state and cancels that result's timer. Every restart rebuilds the persistent pickup list and listeners once. The result cannot count twice if a host attaches again.

[The first correction](replay02.log) restored 3.683 metres of forward motion in half a second. The [integrated test](../regression/r10/replay40.log) used the real game runner with a headless host and the real input handler. It ran the lane twice with nine jumps per run, finished both times, waited for the actual clear callbacks and selected replay in the runner. The second run retained the earned star without a second award. It checked strafe, jumping and presses made under the card. Later tests deliberately requested a result to interrupt the fanfare and to check a direct restart, extra hearts, death counting, original disabled state and disposal.

## Kickabout Canal

The incident used keyboard and mouse without a connected controller. Pausing or switching windows ended the unwanted walk. There is no event trace from that incident. Tests therefore isolate multiple failure modes. The [initial route](river04.log) ran from spawn, passed the goal mouth, swam, jumped and landed on the starting bank. An ordinary S release produced a stop at z = 15.539. Steering included small alternating mouse inputs to avoid the automatic follow turn.

| Reproduction | Earlier | Revised |
| --- | --- | --- |
| Incomplete key release on the far bank | [6.672 metres in the final second](keys/walk-before.log) | [0 metres](../regression/r9/input40_handoff.log) |
| Established S repeat interrupted by jumping, one resumed repeat, then silence | [8.50 m/s](river05.log) | [Idle](../regression/r10/canal40.log) |
| Key tracker saw release, play listener missed it | [8.50 m/s](river05.log) | [Idle](../regression/r10/canal40.log) |
| 32 successive failed polls | [3.62 m of extra travel](river05.log) | [One error and a neutral frame on each failure](../regression/r10/canal40.log), including during recording |
| Controller takeover after keyboard input | [10 of 19 cases](keys/walk-pad-before.log) | [19 of 19](../regression/r9/input40_pad.log) with simulated devices |

The [focus and identity tests](keys/README.md) cover original keyboard layout, contradictory events, multiple matching characters, IME, visibility, input ownership and modal transitions. [Earlier input cases](fxinput07.log) passed 32/32 in Node. The controller work handles a separate source of drift.

An operating system can give repeat to Space and stay silent while W is still down. With neither a release nor a resumed repeat, that looks identical to a missing W release. [Withholding that signal](keys/lost-after-water-e48c3de.log) reproduces continued input. The test intentionally preserves real long holds. Age alone cannot cancel a movement key. The 1.5 s lost-repeat guard only applies to a demonstrated active repeat stream. The canal test advances that guard's clock explicitly. A real recovery can take longer than the illustrated frame. The precise cause on the original keyboard is unverified.

## Ground trim

The grass lip was classified in the wrong coordinate system. Bevels already built at the final world dimensions had their normals rescaled again for material selection. The [first mesh test](bevel01.log) found 32 side-material triangles on the upper bevel of each canal slab. [Nine explicit shape overrides](bevel02.log) remained after the first correction. The [integrated mesh check](../regression/r9/bevel40.log) verifies all three canal slabs, 48 material families by 11 scales, and 19 part definitions by 11 scales. A normal in the final geometry now gets classified once. The pattern on the side and the separate underside remain.

## Clover Common

A walk used to multiply total age by instantaneous speed. Speed changes could skip several poses in one frame. Animation now advances its own stride with distance and eases into and out of the walking pose. In a controlled 60 Hz walk at age 60 seconds the largest hip step fell from [0.75861 radians](npc02.log) to [0.08876](npc03.log). The swing crossed centre five times, down from 21. The [12 routes](../regression/r10/npcWalk40.log) cover three ages at four rates and compare travel, turning and leg motion.

The [rig check](../regression/r10/npcRigs40.log) inspected 9,968 supporting poses on 112 walking townsfolk and accounted separately for two floating characters. The maximum local sole gap was 0.000721 m. It also followed 36 seconds of wandering in the hub and tested interaction transitions. The [first test harness](nrig01.log) queried a wrapper instead of the render camera and stopped before the wandering run. Its corrected version uses the actual render camera.

See [the door and topiary](../topiary/README.md) for catching the arch at the side of Sunny Side Sprint and the clearance checks for the hanging pose.

## Signposts and The Unbeaten Mascot

Ordinary signs use their visible text planes, including the reverse face when it exists. In a clear free view a short shift and limited turn can keep Pip's head out of the writing. The change to the picture leaves the movement frame alone. A recent manual adjustment, authored camera, close obstruction or boss shot can take precedence. [Sign checks](../regression/r10/signFrames40.log) include six orientations, obstruction, scale, NPC and shop controls.

The arena introduced a second problem. Dialogue faced the sign every physics step while automatic boss framing turned back each render frame. At a constant frame rate the two could settle on a seemingly stable but wrong angle. At varying rates in a 1914 × 936 projection, an unmoving landmark ranged across [43.72 pixels](mascot01.log) with Pip stationary. Removing boss tracking in a control run removed the vibration. The [camera ownership correction](mascot02.log) eliminated the competing turn. With the [combined sign fix](../regression/r10/mascot40.log), the range was 0.000343 pixels horizontally after settling on the same route. A separate 74.5° approach held that bearing while reading and turned back toward the boss on close. [A second approach](../regression/r10/signMascot40.log) measured a peak step of 0.022 pixels including the last part of the stop. These are simulated camera projections, not measurements of the submitted video.

## Reproduction

From the source directory, after installing dependencies, run the cases below. Chromium checks require Puppeteer and a browser. Point the optional browser argument `--before` at an older standalone file for paired runs.

```sh
node dev/qa/replay40.mjs
node dev/qa/canal40.mjs
node dev/qa/input40_handoff.mjs
node dev/qa/input40_pad.mjs
node dev/qa/fx_input.mjs --no-browser
node dev/qa/bevel40.mjs
node dev/qa/npcWalk40.mjs
node dev/qa/npcRigs40.mjs
node dev/qa/topiary40.mjs
node dev/qa/mascot40.mjs
node dev/qa/signMascot40.mjs
node dev/qa/signFrames40.mjs
node dev/qa/replay40Browser.mjs --file ../Toybox-Builder.html --out ../results
node dev/qa/canal40Browser.mjs --file ../Toybox-Builder.html --out ../bank
node dev/qa/npcBrowser40.mjs --file ../Toybox-Builder.html --movie --out ../walk
```
