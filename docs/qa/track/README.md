# Track collision and camera checks

The initial run in kt-before.log reported 30 mismatches among 132 definitions. The post-change run in kt-end reports none across 264 cases. No tolerance changes were made. The previous classification snapshot and the live flags differ by one entry. The kit tracks and 15 loop variants have independent results in kt-end and kt-terr. The latter also includes the cannon.

The new upright, banked and inverted sections use the path's own left and up vectors, with per-column contact heights from the top, underside and sides of short closed sections. This preserves clearance under an overpass. The same calculation covers terrain loops. Halfpipes use an analytic circular cross-section. The cannon has a hollow barrel and an entry wedge. AI arrows are editor guides and the floating rings over a fan show air movement. These indicators remain non-solid. The wind ring itself has a solid rim. Meadow barn walls, bales, logs and windmill pieces use the mesh kit's foot origin. The wires and flags on the markers are decorative.

The new tilted track walls exposed an abrupt camera release as the kart returned to level track. In one 60 Hz radius-6 test, relative lens speed peaked at 35.4 m/s. The camera now eases its translation relative to the kart during exit, before the final obstruction check. The run results cover both loop orientations and multiple radii. Actual frame pacing on a physical laptop and a player's perception of comfort remain separate checks.

Reproduction commands from the source root

~~~sh
node dev/qa/p1_collide.mjs --only kt_ --verbose
node dev/qa/p1_collide.mjs shape_loop --verbose
node dev/qa/p5_track_walk.mjs
node dev/qa/w3_kart_track.test.mjs
node dev/qa/p3_kart.mjs --fps 30
node dev/qa/p3_kart.mjs --fps 60
node dev/qa/p3_kart.mjs --fps 144
node dev/qa/p3_kart_max.mjs
~~~

## Franchise circuits

The first focused run reproduced all 45 open collision defects in the franchise track set and four more on kitchen machines. The corrected set passes all 117 franchise track definitions and eight kitchen hazards at default scale, each at two headings. The new contact test checks 48 points and animation states, including headroom under two tunnels and the cannon, the arch walls and lintels, the rotating spiral, and whether the airlock leaves actually meet when the crush effect is active.

Mounted arches now keep their hollow cross-sections. The paper tube faces up and the cannon has an open muzzle. Static roofs, posts, sugar cubes and toaster bodies support the player. The rolling pin rolls about its long axis, and the cleavers swing clear of the road on the safe beat. The moving parts of the machines use their timed gameplay contacts. Dust and orbit guide lights are effects.

The initial two-lap race suite passed its completion threshold, but the snow course still left one rival stuck and the jungle course needed 11 recoveries. After tracing those incidents to the moguls and the jump, we spaced out the moguls, eased their height and shortened the jungle gap to four metres. Repeat runs finished all seven rivals in 65 seconds on snow with no recoveries and 61 seconds in the jungle with one. The eight race logs and the follow-up runs are in the franchise directory. The 24-grid Grand Prix smoke test used one lap per grid. These are automated races. Human handling and difficulty are separate judgments.

~~~sh
node dev/qa/p1_collide.mjs --ids "$(cat docs/qa/track/franchise/ids.txt)" --verbose
node dev/qa/p1_collide.mjs _kt_ --verbose
node dev/qa/p1_collide.mjs crumb_kh_ --verbose
node dev/qa/p5_track_hazards.mjs
node dev/qa/w4_retro.mjs --section=track
node dev/qa/kart.ai.mjs --laps=1
~~~

Six affected Grand Prix tracks were rerun after the race adjustments. All 42 rivals finished with zero recoveries. A final review of the five pieces classified as effects in the raw collision report found missing gantry contacts on the laser toll and tractor beam, plus overwide sun pylons. Their structures are solid. The timed laser light retains its gameplay hit, and the airflow and illuminated lane indicators remain passable. These five pieces returned an empty raw mismatch list on rerun.

~~~sh
node dev/qa/kart.ai.mjs --laps=1 --only=clover-3,brass-2,brass-3,lantern-2,comet-2,comet-3
node dev/qa/p5_track_hazards.mjs
~~~
