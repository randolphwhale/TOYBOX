# Build 40 conditional contacts and rides

The 27 IDs in [Build 38's follow-up list](../../build38/follow-up.txt) now have directed checks on the wall of a radius-16 planet and a wrapped cylinder. The three first-frame kart dismounts have a separate set of checks. The files in this folder record **494 passing cases** across both surfaces, including extra controls outside those 30 IDs. A case is one run of a named fixture on one surface. The counts include 394 on foot, 66 with a class kart, 32 with the legacy Go-Kart and two motorboat controls.

## Reproduce

Run from the project root with Node and installed dependencies.

```sh
node dev/qa/ride40.mjs
node dev/qa/special40-traps.mjs
node dev/qa/special40-sight.mjs
node dev/qa/special40-heat.mjs
node dev/qa/special40-orbits.mjs
```

Pass part ID or test label substrings after a script name to narrow a run. Each script uses `dev/qa/special40-world.mjs`, a fresh game world and a seeded random source. The clock runs at 60 updates per second with normal physics substeps. Each test warms the clock, places the player or mounts a vehicle, and exercises the chosen interaction. Initial positions, velocities, rule verbs, selected hits and channel changes can be scripted. Player movement, collision, grip, hearts, hold ownership, signals, spawned prizes and outcome checks run through game code. Damage tests compare both hearts and playerHurt events, plus mount state in vehicle cases. The harness fails on logged engine errors.

The five logs are the Build 40 run. The [comparison file](comparison.csv) gives the same named checks on a clean Build 39 source tree, with the imports pointed at that tree. On that source 291 cases passed and 203 failed. All 494 matched by part, surface, case and player. A failed case records the first unmet assertion. A fixture can contain several checks, so the number of failures does not count individual defects. A few checks inspect internal ownership and state added in Build 40.

## Coverage

| Log | Cases | What it exercises |
| --- | ---: | --- |
| [ride40.log](ride40.log) | 124 | Deck contact, continuous carry, attack and release windows, endpoint marks, disabled geometry, rule control and respawn |
| [traps.log](traps.log) | 108 | Falling and lateral crushers, directional launches, temporary bridges, grabs, shell snaps and prizes |
| [sight.log](sight.log) | 54 | Assigned enemies, moving light, vision, walls, hiding, alarm ownership, hearing, disable and recovery |
| [heat.log](heat.log) | 118 | Live temperature, pressure, timed jets, arm sweep, expanding waves, moving projectiles and landing marks |
| [orbits.log](orbits.log) | 90 | Original and revised spawn geometry, controlled grazes, jumps, empty slots, rebound and recovery |

### Rides

- **Barometer Bobber** carries the rider on its own clock and follows a pressure signal up and down. **Bumblebarge** sags under the rider and rises after release. **Dragonfly** supports both a deck ride and a moving under-bar grip, including a missed grab and a jump off. The grip depends on the shared gravity correction that remaps projected overlap and climb handles after the local frame changes.
- **Snapjaw** carries while shut, warns, then bites a rider who stays. Stepping away is safe. The long shut interval in the carry test is intentional. **Reef Ray** faces the return leg. **Freight Beetle** and **Curling Penguin** project the two stops, hide them when disabled, and nudge to either side. **Dozer** yields and resumes in polite mode, obeys a separate rule stop, and crushes only in the tested wall pin. Both lane extent and direction use the surface-aware route helpers.
- **Steamroller** covers the outward run, rear, high clearance, return, wait and kart edges. Its 201-frame deck sample covers the outward trip, with the return strike tested separately. **Jack Sprung** includes the smallest launch, a normal launch, a head landing and a miss. **Crowd Wave** reaches its last fan at both clock settings. The test compares foot height to the rendered fan's top.
- **Pixel Flock** alternates solid bridge and stinging cloud. A successful stomp leaves a hole in the next bridge. Pause, phase, recovery and a kart graze are covered. A separate death test on four actors checks an intentionally disabled extra collider, a hidden respawn, vanish and reappear, and the current phase on revival. This caught invisible platforms and a stale bridge returning during cloud time.
- **Shuttlebug** and **Sweepbot** are extra safe-deck controls. Explicit zero stomp damage stays zero. Both used to lose hearts in the short approach. The older Sweepbot attack-window test still exercises pushing.

### Traps and signals

- **Falling Chandelier** drops through a tested crush interval between safe hang, shake, rest and rise. **Glyph Crusher** strikes only on its outward path in the tested pattern. Checks include fast travel, a riding roof, a fixed housing, warning, misses, a kart edge and the direction of expulsion. **Dust Devil** launches in opposite directions on each leg, with clearance and retrigger checks.
- **Cobweb Shuttle** links visible web, temporary support and decay. Burning the spider remotely no longer launches the player. **Grave Grabbers** exercise a real hold, two overlapping rows, a missed or stomped grab, a mounted pass, expiry, disable and removal.
- **Snapclam** exercises safe entry, rattle, normal and late snap, escape, chassis graze, closed lid and the coin, gem, decorative pearl and empty options. A shell gem pays once with or without the challenge kit. Its visibility follows the lid and owner through disable and timed revival. Removing the owner removes an unclaimed prize.
- **Territory** uses a live Walker in a box and cylinder with automatic, named and ignored assignment. The guard acquires, chases, drops an outside target and returns home. A forced excursion tests the real after-physics boundary clamp.
- **Candle Procession** turns a Dark Floor on and off while moving. **Falling Chandelier** also has a directed light test. **Gallery Gazer** covers darkness, front, rear, side, a solid wall, independent hiding, an alarm shared by two guards, respawn, hearing and local decoys. **Shadow Hand** checks brief exposure, dwell, leap, edge, overlapping sources, disable, destruction and a separate unseen flag.

### Heat and attacks

- A switched **Hob Burner** heats a **Kettle Geyser**, a **Thermometer** and a **Jelly Guard**. The lid launched the player on frame 41 after ignition on both surfaces. Cold fire volumes stay disabled. Tests include cooling, local heat puffs, the enemy orientation switch, field exit and return, a motorboat and both kart kinds. The mounted overlap change adds non-solid hazards for the kart chassis only. Rider-only sensors retain their existing reach.
- **Kettle Puffer** runs on its own timer. The steam lifts a standing player or scalds when configured. **Huffkin** covers all four elements, turning, sweeping and clear positions. **Signal Arm** uses its actual shaft angle and the player's current crouch height. A hero can pass below the raised tip or duck under a closed arm.
- **Steam Kettle** tests the growing surface pulse, winding up, a clear jump, the space behind it, repeated cycles and a kart crossing. Both the guide and moving front have sampled mesh-height checks. **Broadside Battery** checks an in-flight hit, clearance, landing and splash, chassis reach, pre-wrap fuse, all barrels firing on a compressed beat cycle, and disable.

### Three early kart dismounts

At the old start `[16.15, 0, -3]`, the first update puts the loaded **Shoal Wheel**, **Meatball Orbit** or **Flurry Devil** weapon inside the kart's contact range. The shortest measured centre-to-chassis clearance at that sample was 0 to 0.104 m for radii of 0.30 to 0.50 m. Both kart kinds legitimately lost a heart and dismounted within the first 1/60 s. At `[14.2, 0, -8]` both remained mounted for the first 12 frames. Separate contacts test the low chassis against an on-foot miss at the same offset. Shoal gaps, a clean Meatball rebound and Flurry's fire defeat and return have additional controls.

## Scope and limits

These are headless, scripted game-world checks. They do not measure human reaction time, controller feel, browser rendering quality or frame cost. Some measurements inspect mesh positions or collider state without rasterizing the scene. The Procession checks the light against the candle holder with a tolerance of 0.75 m and observed a maximum offset of 0.478 m. A light pool is an approximation. The moving actors run mainly on stationary supports at selected scales and timings. Continuous support tilt, custom paths, every possible command ordering and arbitrary compound levels remain separate work. Boss completion and attack coverage have their own records.
