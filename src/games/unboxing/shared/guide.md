# Lad and the Great Unboxing

Each world lives in wN/index.js and exports world with n, id, name, need, color, map, hub, levels and missions. Level IDs use wN-hub, wN-c1 through wN-c5, wN-boss and wN-secret. A hub has a door to attic with entrance from-wN-hub. Never reset a published persistence ID. Use wN-cK-button-location for the three typed pickups of kind wNbuttons in each course. Three world stars open the boss and fifteen buttons open its secret. Each boss clear is one permanent Lid Key. No duplicate physical key can interrupt progression.

Each world supplies 20 stars. Hubs have two bonuses. Courses have two named bonuses in addition to the goal. Secrets have one extra bonus and no checkpoint. The attic has five bonus stars, since the prologue already earns its own clear star. The three finale goals plus one bonus bring the total to 170. Each level gets two or more maker notes. Stage the checkpoint before the arena, outside the boss activation radius. Place a new checkpoint after each extended hazard section. Name rules for their result. Dot is a runaway adhesive label who likes puns and notices practical details. Give one hint at a time, using glyph tokens for controls.

The campaign tests live in dev/qa/games/tb-unboxing. Run chapter.mjs for structural progression, g_authoring for maker validation and g_route with --record before running g_replay. A level clear route proves access to that goal, not every bonus.

Lagoon Lanes uses the Grand Circuit water surface and a Regatta Cutter. The standard bot steers on foot using camera yaw, whereas a boat needs relative rudder input. Run node dev/qa/g_route.mjs --game tb-unboxing --only w2-c4 --record to follow the spline for three laps and record the result board Continue action. The resulting w2-c4.json runs under g_replay like the other goldens. The campaign and individual route tests use the same steering callback from regatta.mjs.

In Salt and Brass the approaches are a tidal sandbar with a diving branch, a moving safe car beside a freight climb, a pressure-driven water basin, a regatta, a reef crossing over a salvage dive, the armoured locomotive and a timed rail sprint. The boss uses the Overland Juggernaut’s three-phase engine to make wall crashes punishable. The Grand Sorter mixes boss modules on the existing conductor rig. Its final channel reveals a fixed star.

## Checking a new save

Run these commands from the project root. The first test uses in-memory fixtures for the locks and save format. The last command plays from a new slot, travels only to unlocked stages and checks that the credits start. Each replay is independent, including those for the eight secret courses.

```sh
node dev/qa/games/tb-unboxing/chapter.mjs
node dev/qa/g_route.mjs --game tb-unboxing
node dev/qa/g_replay.mjs --game tb-unboxing
node dev/qa/g_complete.mjs --game tb-unboxing
```

The route visits each hub once, plays all five courses, and defeats the local boss. Compare the running star count after each boss if the next door stays shut.

| World | Door threshold | Stars held after the boss |
| --- | ---: | ---: |
| Sunny Side Up | 0 | 19 |
| Salt and Brass | 8 | 31 |
| Pantry Peaks | 18 | 46 |
| Paper Sands | 30 | 61 |
| Midnight Fair | 44 | 71 |
| Wild Keep | 58 | 81 |
| Wind and Wire | 72 | 94 |
| Big and Far | 88 | 101 |

Doors leave the star total intact. The finale checks for 80 stars and all eight boss clears. The tested run reaches the credits with 104 stars. It leaves some bonuses, collectibles and the button-gated secret courses for later. The optional `--full` test still needs more collection routes.

For the early doors, collect the counter, rug and shelf stars in the attic. In Sunny Side Up, use the low crossing in Kickabout Canal and take the scenic lane in the sprint. Salt and Brass has four dive prizes. The wreck star floats above the bottom, so ease up on crouch as Lad reaches the bow. The west bend of Lagoon Lanes rewards taking a wider line. If a change breaks a single route, pass `--only w2-c4` or the corresponding level ID to `g_route` and check its expected pickups before recording a new replay.
