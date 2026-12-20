# Build 42 · Possession

[Maker guide](Maker-guide.md) · [Exceptions](Exceptions.md) · [First tick](spawn.csv) · [After native AI](warm.csv) · [World and input logs](node.txt)

## Changes and rationale

Previous turns used a small set of shared forms. Taking control dropped the first-person view. A hero overlapping a host could stomp it when the host resumed, and formations could snap back to their old slot. The new controller takes over the same actor, drives it in its current gravity frame and gives the player a single input route. It keeps the hero's equipment, suspends competing actions, checks the space needed to leave and gives the released actor time to separate. A moving formation keeps its original clock.

Movement, attacks and poses draw on species data. The 521 playable bodies use 21 movement profiles and 151 primary attacks. Related creatures share mechanics. Each has its own ordered signature sequence. Some distinctions rely on timing and combinations of shared moves. Ten first-person silhouettes vary in palette, gesture and equipment. Third person uses the placed model. The CSV column `joints` counts driven subparts. Sniper Nest, Fan Battery and Raider Fighter use their body pose without separate limb joints.

The controls expose abilities, sequences and cooldowns, including when a designer remaps Interact, turns off a signature or changes a movement form. Scope and two-hit recovery work during possession. The health warning has a text countdown independent of tint. Level files retain the older `$form` field and can store optional `$borrow` tuning.

## Scope of the world tests

Tests instantiate the game world and run fixed steps of 1/60 s. Scripted control, seeded scenarios, setup teleports and instrumentation make these runs repeatable. They cannot evaluate every creature's appeal or whether a whole adventure is fair.

| Exercise | Result and limits |
| --- | --- |
| First-person roster, on spawn | 647 fresh worlds. 521 successful turns, 126 protected entries. The Zoomer used a live hatch. |
| First-person roster, after one native AI tick | 647 fresh worlds. 521 successful turns, 126 protected entries. The Zoomer used a hatch, nine distant spawns needed an approach and two burrowers had to surface. |
| Restoration in each pass | 510 normal exits and 11 deliberate bomb bursts. Each normal exit resumed native updates. The largest initial step was 0.759 m. No other host died in the observation interval. |
| Primary contacts | All 151 primary attacks reached an unguarded instrumented enemy or pushed it. None reached through a tall intervening wall. The tests used one representative per attack, aimed at a 2 m training target 1.86 m away. |
| Hidden members and groups | 18 live parent spawns plus directed shell and sheep spawns. Eight extra spawner checks compared forced flight with capture disabled. |
| Gameplay and save formats | 54 cases covered movement, interactions, interruptions, protection, alarms, lights, two-hit recovery, equipment, twins, scaling, gravity, view changes and data round trips. See the log for exact cases. |
| Input | Nine checks covered remaps, short chords, blur, held triggers, camera controls and simulated standard pads. |
| Scaled signatures | Each pass enumerated 599 visible enemies and exercised 501 playable bodies at 1.8× size with the Pace behaviour. Flat ground, a sideways gravity field and a spherical planet each passed 501 turns. |

The roster ledgers record each body's classification, half-second travel, actual sequence stages, primary effect, reason for exit and first displacement. `nativeFrames` counts calls to the actor update hook over the test interval. A live update may run more than once in a displayed frame. Seeing the actor resume for 80 ticks is a short-term check. The spawner tests additionally exercise members in their own groups. They do not cover every possible route, group composition or signal graph.

## Offline play and visual review

Chromium ran the packaged single-file build with network access disabled. The harness used real key and mouse events, pointer lock, a fixed 60 Hz game clock and manual renders with shadows disabled. It moved bodies and exercised combat in a modified Popgun Park. Separate fixtures tested the view models, weapon return and editor controls. The roster tests above used fresh game worlds without rendering.

All [seven browser groups](browser.txt) passed with no console or page errors. The editor case changed a Wobbler to Swoop, set 1.45× pace and disabled its signature. The test reloaded the editor's JSON and played a new turn using those saved settings. An earlier attempt typed after the default value while the panel scrolled. The harness now selects the field before typing and verifies its content before committing.

Visual checks covered the borrowed Sniper Nest, Knight, Flit and Diggle plus seven other grips. The narrow Flit review exposed a profile notice covering the title. The revised layout keeps the notice to the left of the controls. The new wing and claw silhouettes separate the leading feathers and pincer tips. [Narrow flight view](flight.png) and [Knight riposte](riposte.png) show two reviewed frames.

The browser run samples are too short for performance or long-session balance conclusions. Physical controllers, Firefox, every skin, every attack animation and every authored encounter were outside this browser pass. A different camera or type of body can still expose occlusion or readability issues. Changes to hosts should run the roster tests again and exercise a representative set in motion.

## Repeating the work

Run from the project root with dependencies installed. The browser test uses the single-file build and writes screenshots only if given an output directory.

```sh
node dev/qa/host42_roster.mjs --csv /tmp/host42-spawn.csv
node dev/qa/host42_roster.mjs --warm --csv /tmp/host42-warm.csv
node dev/qa/host42_attacks.mjs
node dev/qa/host42_spawns.mjs
node dev/qa/host42_mechanics.mjs
node dev/qa/host42_input.mjs
node dev/qa/signature30.mjs
node dev/qa/signature30.mjs gravity
node dev/qa/signature30.mjs orbit
npm run build
node dev/build/offline.mjs dist ../Toybox-Builder.html
node dev/qa/host42_browser.mjs --file ../Toybox-Builder.html --out /tmp/host42-views
```
