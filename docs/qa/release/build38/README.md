# Build 38 checks

From the extracted toybox directory run the named scripts under dev/qa with Node and the .mjs extension. Keep the browser HTML one directory above the source. The logs cover targeted runs during development. The final offline check and the six changed arena replays followed the last sightline adjustment.

## Encounters

Run arena33, clock35, giants36, replay36 and duel37. The latter is pinned to levels 12–20. Run roster38 with SHAPE=moon and SHAPE=column, saving output as finalmoon.log and finalcolumn.log. The lane logs repeat the six new trials with the forward sightline cleared. Use the same two commands with the six boss IDs in encounters.csv marked lane. report38.py checks all 134 keys against the previous roster and uses these last trials where available.

Pickup checks require actual collection or a spawned star and completion. Twin Tugs has no pickup. Both partners must reach zero health. Internal Power Node and younger Boiler Twin rows belong to their parent encounters. Boss inputs track targets using game state and are much more precise than typical human aiming. There are no direct health edits to force a win. The tests use the arena rules in the scripts, including wound recovery, a tighter Unraveller arena and wider gravity reach for repeated kitchen bounces. The Sultan needs a burner. His arena and the Baron's include healing. Auxiliary actors, all possible phases and custom signal chains remain separate concerns.

## Non-boss tests

- contact37 replays the original geometry and initial eligibility checks. approach38 foot and approach38 kart test the 116 skipped entries in isolated small worlds for at most 240 ticks each. The test logs calls to hurt and its return value. Death, riding, knockback and dismounts are allowed. A call is not proof that the expected cause applied the right amount of damage. Three immediate dismounts in kart-original.csv led to starts farther away in kart.csv. All 116 revised runs include at least one mounted tick. No sustained ride is implied.
- riders38 places Pip above each candidate after 40 ticks, then records first contact, longest continuous ride in ticks, maximum travel from a ride start and last support. Sixteen landings were observed. Pixel Flock changes from bridge to swarm. Snapjaw lost contact after 100 ticks and should be checked against its designed timing.
- press38 moves each gravity source in translation and yaw while the press cycles, then checks 192 body boundary cases. windows38 samples the controllers directly at fixed times for 360 contact cases. The two scripts use controlled chassis and callback substitutes for boundary isolation. pulse38 checks 144 samples for visible position, single-hit suppression, airborne clearance and kart reach. The motion tests cover yaw, not all possible axes of tilt.
- browser38 uses headless Chromium in offline mode at 1060 × 800. It opens 26 courses, checks a water exit, looks for runtime errors and measures HUD spacing. These screenshots and the chunk graph check are not performance benchmarks.
