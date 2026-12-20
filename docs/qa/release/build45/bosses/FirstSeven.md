# Tide, Star and Gloom

[Early victory runs](first-seven-legacy.log) cleared every one of these encounters with the existing Build 38 roster pilot. Both Gloom fights finished in the idle state. The Kraken fell in the first round. [Follow-up probes](first-seven-probes.jsonl) delayed the finishing shots to see what happened next. Those diagnostic scripts evolved during development. In particular the early Kraken probe used a prism and a 780-frame limit. Read the root offsets directly. Its timeout is not evidence that the original encounter was unbeatable. There was no equivalent early Bess probe.

[Completed runs](first-seven.jsonl) cover the same seven fights on a sphere and on the curved side of a cylinder. Two additional runs defeat the tug pilots in the reverse order. The replays use real first-person movement, jump, aim and fire inputs, deterministic randomness and 60 updates per second. Gear is supplied at the start. The scripts wait for particular attacks, read live enemy positions and wrap attack methods to count events without changing their results. The pilots have access to internal positions and timers. They are not measures of player difficulty, aim assist, visual perception, or a no-damage challenge. There are no health, phase, protection or reward overrides during a fight.

Run from the source folder.

```sh
node dev/qa/boss45/run.mjs kraken brine quasar tugs vanguard coachman vesper
node dev/qa/boss45/run.mjs tugs --config='{"rival":true,"variant":"Pax first"}'
```

Each row gives the frame of the final blow and the update count at reward collection. For the tugs the success condition is both enemies defeated, without a pickup. Frame zero is the first update. The elapsed times are simulation times. Ground fields have radius 16. The arena comes from Orbit Trials or a substitute using the Solstice layout. The Coachman has a real block wall placed behind the starting point, without the usual resupply ring. The controllers and observations are in `dev/qa/boss45/{drive,levels,tide,star,gloom}.mjs`.

| Encounter | What happened in play |
|---|---|
| Brine Bess | A real shot met the front guard and drew a three-blow counter. Both health bands played. Four leaps landed within 0.045 m of their final warning centers. The visible cork pistol fired two three-shot bursts. The token was collected. |
| Maelstrom Kraken | The tentacle bases had moved 32.148 m and 33.832 m from their intended roots by the first slam. The roots now stay fixed under each bending chain. The model tip, contact point and impact cue converge on the same material site. Three, four and five tentacles appeared, with at least one full slam in every wave. The carbine reached the mantle for four, two and two hits respectively. Ink, cannon shots and the goal were all observed. Existing burst-damage strategies can still shorten this fight. |
| Vanguard Walker | Entering cockpit stun used to suspend an active pulse for 183 and 178 frames. It now keeps expanding past 10.9 m even during stun. The fan and open hatch also appeared before the goal pickup. |
| Twin Tugs | The visible tether originally missed a hull by as much as 4.265 m and persisted for 250 or more frames after the first defeat. The maximum measured endpoint gap is now 0.075 m in either kill order, including motion between the two updates. Neither surviving pilot kept the tether. Each fired twice alone. |
| Admiral Quasar | The admiral blocked incoming shots, released one drone pair per deployment and performed a full rotation before the escape. Repeated dispatch used to produce four drones. The old beam departed from its damage path by over 2.5 m. Its rendered center now follows the same curved path as the collision test. The ship fired seven times during 423 frames, returned and lost the fight. Minimum cylinder altitude rose from 2.146 m to 4.989 m. |
| Headless Coachman | The charge ran over 8 m into a wall after a sidestep. The 91-frame daze ended with no extra visible dizzy frames, down from over 100. The pumpkin fan played. The capsule was collected. |
| Countess Vesper | She sent three bats and then four, fired 16 shots and completed two curtsies. Committed bat dive targets no longer followed changing local coordinates by up to 10.637 m. The curtsies ended 0.05 m above the material on both sites instead of dipping as far as 1.475 m below the cylinder. The controller recorded no damage to the countess while she faded. Both Gloom bars appeared before damage. |

The first seven rows per surface passed in the fixed-step harness. Browser samples and flat, moving-support or optional loadout tests are separate evidence. This table makes no claim about those cases.
