# Mechanic brainstorm: vehicles, mounts, craft, garage, stable, dogfights, racing

Goal: "the number and variety (actual functional variety) of cars you can drive feel expansive". Today there are many rides but few *ways of driving*. This doc audits every rideable, then specifies **90 drivable machines across 15 handling classes**, a deeper **mount** family, and full content for **garage, stable, vehicle combat (dogfight) and non-kart racing**. The kart racer itself is in `kart.md`.
Priorities: **P1** must, **P2** should, **P3** nice. All names original.

## 1. Audit (what the code really does)

### 1.1 Count versus variety
| Family | File(s) | Count | Distinct physics |
|---|---|---|---|
| Hand-built vehicles | `src/parts/vehicles.js` | 5: `kart`, `hoverboard`, `boat`, `hang_glider`, `rocket_cart` | 5 (each its own class; the best-differentiated rides in the game) |
| Mounts (`defineMount`) | `src/systems/mounts.js`, `api.js`, franchise files | about 78 | **1** controller: camera-relative heading, gait walk/run/sprint, jump (+air jumps, flaps, glide), swim none/surface/dive, one attack |
| Craft (`defineCraft`) | `src/systems/flight.js` | 45: hover 15, heli 10, plane 9, balloon 5, fighter 4, broom 2 (3 flagged `water`) | **4** branches: winged (fighter = plane), hover/heli/broom (one branch), balloon, water-hover |
| Rail carts | `src/franchises/gulch/rails.js` | 2: `gulch_minecart`, `gulch_handcar` | 1 |
| Ship helm | `src/franchises/cloud/mechs.js` | 1 galleon (hidden helm part) | 1 (steered moving platform) |

About 131 rideables, about **12 code paths**. The honest picture:

- **Machines that are secretly horses.** Roughly 35 "vehicles" are `defineMount` records: `champ_race_kart`, `champ_monster_truck`, `champ_bmx_bike`, `champ_bobsled`, `champ_ice_buffer`, `champ_zorb_ball`, `volt_monowheel`, `volt_maglev_board`, `volt_mech_tall_order`, `stomp_beam_tank`, `stomp_unity_megabot`, `stomp_toy_scooter`, `star_rocket_sled`, `star_walker_loader`, `fold_box_kart`, `fold_paper_boat`, `carni_bumper_car`, `carni_coaster_cart`, `gulch_steam_wagon`, `realm_royal_cart`, `gloom_ghost_carriage`, `gloom_marsh_gondola`, `tide_rowboat`, `tide_sloop`, `tide_cannon_raft`, `tide_skipjack`, `tide_wave_rider`, `tide_bathy_bulb`, `dune_sand_skiff`, `frost_husky_sled`, `frost_toboggan`, `crumb_butter_sled`, `crumb_teacup_paddler`... A monster truck turns on the spot toward the camera direction, has "walk" and "run", and differs from a pony by four numbers (`gait.walk/run/accel/turn`) and a jump velocity. No wheels steer, no suspension, no momentum.
- **Helicopter = hoverbike = saucer = dragon.** The hover/heli/broom branch sets horizontal velocity directly from the stick (`b.vel.x = sin(yaw) * speed`) and vertical speed from jump/crouch. Only the tilt angle and rotor animation differ. No inertia, no strafing, no rotor physics.
- **Fighter = plane.** Same winged branch; differences are numbers. Stall is a nose-drop below `speed.min`; no roll axis, no loops (pitch is clamped to +/-1.15 rad), no energy trading.
- **Water**: boats are either the hand-built `boat` (good: water-bound, bobbing), water-hover craft, or mounts with `swim:'surface'`. No waves, wind, planing, or submarine depth play (`tide_bathy_bulb` is a diving mount).
- **Mount verbs**: built-in abilities `charge` x14, `stomp` x8, `bite` x7, `tongue` x2, default kick, plus about a dozen custom functions (best ones: `champ` trick system, `carni` wind-up, `stomp` monster suits). Most creatures are speed/jump variants with one of three attacks.
- **Kart**: decent arcade drift (see `kart.md` audit).

### 1.2 Systems
| System | File | What exists | Where it is thin |
|---|---|---|---|
| Garage | `src/systems/garage.js`, `_base/w7_garage.js` | 12 paints, 7 wheels, 7 engines, 7 exhausts, 7 horns, nitro on/off; saved per vehicle def; bay with turntable; kit pickups | The same 4 multipliers (`top, accel, handling, boost`) for every ride, so "Racing Slicks" on a balloon. Wheels and engines are +/-5 to 40% number tweaks: none adds a verb. Panel re-fires on held keys (`panelStep`, the user-reported fast scrolling). No test drive, no per-class parts. |
| Stable | `src/systems/stable.js`, `_base/w6_stable.js` | 3 slots, bond 0 to 3 (time ridden, treats), 3 perks (stamina x1.3, run x1.15, +1 air jump), 5 saddles and 7 tints (cosmetic), whistle, gate-and-post time trial, hay hurdle | Same three perks for every species. Taming is "sit on it for 2 s" for all. Saddles do nothing. Bonding is passive waiting. |
| Dogfight | `src/systems/dogfight.js`, `_base/w7_dogfight.js` | One `Fighter` AI (patrol, escort, pursue, break, extend) at 3 skills, 5 looks, pooled bolts, lock-on with lead, slalom gates, docking bay, launch catapult, squadron spawner with waves, wingmen | One enemy type with one gun. Player manoeuvres are yaw/pitch/boost only. No missiles, bombers, turrets, capital ships, objectives beyond "shoot all / fly gates / dock". Air only. |
| Racing | `src/systems/racing.js`, `_base/games.js` | Laps through `race_ring`s, rivals on kart or 7 mount defs, rubber band, boost pad, item box | Covered by the kart kit; non-kart events (air, water, rally, downhill) do not exist. |
| Flight | `src/systems/flight.js` | Hull, fuel/boost with hysteresis, weapons list, landing pads, crash damage, parking | Solid shared services to keep (hull, fuel, pads, weapons mounts). |

### 1.3 What to keep
`Vehicle` base services (seat, respawn, sink, tilt-to-normal), `Craft` hull/fuel/pad/weapon plumbing, `Mount` rig animation and stamina, the garage's non-destructive per-instance paint/kit approach, the stable's persistence, `RaceState` bookkeeping, dogfight lock-on and HUD. Every existing id stays valid (section 4).

## 2. Framework: `defineVehicle` (Wave 3, `src/systems/vehicles/`)

```
defineVehicle({ id, label, class, stats:{...class stat block}, traits:[...], seats:[{pos, role:'driver'|'passenger'|'gunner'}],
                slots:{...garage slots}, weapons?, cargo?, hull, fuel?, surfaces?:{[surfaceId]: {speed, grip}}, water:'sink'|'float'|'ford'|'dive',
                camera:'<profile>', buildMesh, tags, tier })
```

One controller module per class (`classes/kart.js`, `bike.js`, ...), each a pure `step(state, input, env, dt)` so AI drivers, ghosts and the kart kit's surface-space mode reuse it. Shared services for every class:

| Service | Detail | Pri |
|---|---|---|
| Momentum physics | all classes integrate forces; no direct velocity-from-stick | P1 |
| Hull and damage states | 100/60/30%: smoke, sparks, one trait degraded (e.g. tank turret slows); repair at pads/bays | P1 |
| Seats | passengers and gunners: NPCs, pals, escort targets; "bus" gameplay; second seat aims weapons with mouse while AI or path drives | P2 |
| Cargo and towing | bed/hook/sling capacities; `tow_hitch` links trailer, caravan, another vehicle | P2 |
| AI driver | any vehicle can be driven by an NPC: `follow path`, `patrol`, `chase`, `flee`, `convoy`, `race`, `taxi` (waits, carries the hero as passenger along a route) | P1 path/race, P2 rest |
| Surfaces | per-class response table to kart-kit surfaces (ice, mud, sand, water depth) | P1 |
| Entry/exit | hop-in animation, eject key, locked vehicles needing a key item, "start occupied" | P1 |
| Lights and horn | headlamps matter in dark levels (gloom); horn pings rule trigger | P2 |
| Camera profile | per class (chase distance, roll follow, look-ahead, cockpit option for subs/mechs) | P1 |
| HUD card | speedo, class gauge (stall, heat, depth, fuel, stamina), hull pips | P1 |

Editor props common to every drivable: `stat overrides` (sliders within +/-30%), `paint/setup`, `locked` + `key`, `fuel` (infinite / finite + refuel), `respawn` (home / last pad / never), `driver` (none / NPC id + behaviour + `path_track`), `team`, `startOccupied`, `summonable`, `allowWeapons`, `invulnerable`, emits `entered, exited, destroyed, landed, docked, stuntScored`, accepts `lock, unlock, refuel, repair, destroy, setDriver, honk, eject`.

## 3. Fifteen handling classes, 90 machines

Stat columns: **Top** m/s, **Acc** seconds 0-to-top, **Turn** rad/s at cruise, **Mass** 1 to 10 (who shoves whom, what breaks), **Hull** hits. "was:" marks an existing id rebuilt on the class. Each row has one trait that changes how you play.

### Class 1: Drift Kart (P1)
Model: `kart.md` section 3 (hop, slide, three mini-turbo tiers, slipstream, tricks). Runs on kart tracks in surface space and anywhere else in world mode.

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Standard Sprocket (was `kart`) | 20 | 3.2 | 1.9 | 5 | 4 | baseline |
| Pennant Racer (was `champ_race_kart`) | 22 | 3.6 | 1.7 | 5 | 4 | Blaze tier charges 15% faster |
| Box Kart (was `fold_box_kart`) | 17 | 2.4 | 2.2 | 2 | 2 | unfolds a kite on any jump |
| Bumper Dodgem (was `carni_bumper_car`) | 14 | 2.0 | 2.6 | 6 | 8 | no drift; elastic 2x bumps, spin-turn on the spot |
| Bathtub | 18 | 3.0 | 1.9 | 4 | 4 | floats; longest mini-turbos |
| Ice Cream Van | 16 | 4.0 | 1.5 | 8 | 6 | rear door drops pickups/treats for followers (escort and taxi missions) |

### Class 2: Bike (P1)
Model: lean-to-steer (yaw rate = lean angle x speed; lean lags input 0.15 s), **wheelie** (back + throttle: +8% speed, no steering, falls back if held over 3 s), **hop**, **stoppie/endo** on hard brake, pitch control in air; a side hit over mass ratio 1.5 knocks the rider off (1 s remount). Narrow: fits 1 m gaps and planks that cars cannot.

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| BMX (was `champ_bmx_bike`) | 14 | 1.8 | 2.8 | 1 | 2 | highest hop (2.2 m), grinds rails, trick scoring |
| Pastel Scooter (was `stomp_toy_scooter`) | 13 | 2.0 | 2.6 | 1 | 2 | kick-push; carries one passenger |
| Dirt Hornet | 21 | 2.2 | 2.0 | 2 | 3 | motocross: air pitch control, whoops preload jump |
| Chopper Hog | 24 | 3.5 | 1.3 | 4 | 5 | wheelie has no time limit; sidecar seat |
| Mono-Wheel (was `volt_monowheel`) | 19 | 2.6 | 3.2 | 2 | 3 | spins in place; gyro lets it ride walls banked over 60 degrees |
| Tallwheel (penny-farthing) | 12 | 3.0 | 1.6 | 2 | 2 | rolls over obstacles up to 1 m; huge endo risk when braking |

### Class 3: Buggy and Truck (P1)
Model: four ray-cast spring wheels with travel and damping, body pitch/roll from weight transfer, can roll over (auto-right after 1.5 s or flip key), **handbrake** for pivot turns, landing compression eats jumps. Ground clearance and climb angle are real stats.

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Dune Hopper | 20 | 2.8 | 1.8 | 4 | 4 | long-travel suspension: off-road penalty halved, soaks 6 m drops |
| Big Stomper (was `champ_monster_truck`) | 16 | 3.4 | 1.3 | 9 | 8 | 1.2 m clearance, crushes breakables and small enemies, rear-wheel steer toggle |
| Gravel Gremlin (rally hatch) | 23 | 2.6 | 1.9 | 4 | 4 | handbrake drift on any surface; co-driver arrows |
| Moon Mule (6-wheel rover) | 12 | 3.0 | 1.5 | 5 | 6 | rocker-bogie climbs 1 m steps and 50 degree slopes; cargo bed 4 props |
| Steam Wagon (was `gulch_steam_wagon`) | 14 | 5.0 | 1.2 | 8 | 7 | boiler pressure: stoke (tap) to build speed, whistle stuns; tows 3 trailers |
| Rink Buffer (was `champ_ice_buffer`) | 8 | 3.0 | 1.6 | 7 | 8 | paints the surface behind it (ice or clean), sweeps props aside |

### Class 4: Hover (P1)
Model: four hover springs over ground *and* water, low friction (velocity keeps drifting after you turn), **strafe** (dedicated left/right thrust), twin air-brakes for sharp pivots, no grip on slopes (slides downhill), boost with heat.

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Hoverboard (was `hoverboard`) | 14 | 2.0 | 2.8 | 1 | 2 | hop 2.5 m, carve, grinds |
| Hoverbike (was `volt_hoverbike`) | 28 | 2.4 | 1.8 | 3 | 4 | fastest ground ride; air-brake drift |
| Snow Skimmer (was `frost_snow_skimmer`) | 20 | 2.6 | 1.9 | 4 | 5 | skis: full grip on snow, none on rock |
| Sand Skiff (was `dune_sand_skiff`) | 18 | 4.0 | 1.5 | 3 | 4 | sail: speed from wind angle; no engine |
| Mag-Lev Board (was `volt_maglev_board`) | 17 | 1.8 | 2.6 | 1 | 2 | sticks to metal walls, ceilings and rails |
| Wobble Saucer (was `travel_wobble_saucer`) | 15 | 2.2 | 3.0 | 4 | 6 | hover height adjustable to 6 m; tractor beam lifts props and small enemies |

### Class 5: Boat (P1)
Model: buoyancy sampled at hull points (rides Wave 1 water of any shape, including moving blobs and currents), rudder authority scales with speed, **planing** (drag falls above 60% speed), wake pushes floating props, waves pitch the hull, beaching stops you (push back in on foot).

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Motorboat (was `boat`) | 12 | 3.0 | 1.2 | 5 | 5 | baseline; tows a ski rope or raft |
| Wave Zipper (was `travel_wave_zipper`, `champ_jet_ski`, `tide_jet_skiff`) | 22 | 1.8 | 2.4 | 2 | 3 | jumps wakes and ramps, air tricks, can porpoise under low obstacles |
| Rowboat (was `tide_rowboat`) | 7 | - | 1.4 | 3 | 4 | alternate-stroke rhythm: on-beat strokes go further; silent (stealth) |
| Sloop (was `tide_sloop`) | 15 | 6.0 | 0.9 | 7 | 8 | sail and wind: trim to wind angle, tack upwind; broadside cannons |
| Fan Skimmer (airboat) | 18 | 2.5 | 1.6 | 3 | 4 | crosses shallows, mud and short land strips; slides everywhere |
| Churnbelle (paddle steamer) | 8 | 8.0 | 0.6 | 10 | 12 | walkable deck: steer from the helm, then walk around; ferry for NPCs and vehicles |

### Class 6: Submarine (P1)
Model: full 3D under water with neutral buoyancy; ballast up/down, pitch with throttle, slow yaw; **depth gauge** with a crush depth per hull; headlamp cone in dark water; **sonar ping** (reveals hidden parts and enemies as outlines for 4 s); on the surface behaves like a slow boat; cannot leave water.

| Machine | Top | Acc | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Bathy Bulb (was `tide_bathy_bulb`) | 9 | 3.0 | 1.4 | 5 | 6 | deepest crush depth; big lamp |
| Minnow (pocket sub) | 14 | 2.0 | 2.0 | 2 | 3 | fits 1.5 m pipes; shallow only |
| Pinchbug (claw sub) | 8 | 3.0 | 1.5 | 5 | 6 | grab arm: carry, pull levers, plug vents |
| Fizz Fin (tow scooter) | 16 | 1.2 | 2.6 | 1 | 1 | hero hangs on exposed: air still drains, fastest |
| Hummback (whale sub) | 7 | 6.0 | 0.8 | 9 | 12 | carries 4 passengers; moon-pool hatch lets the hero exit under water |
| Squirt Squid (pulse jet) | 12 burst | - | 2.2 | 3 | 4 | moves in timed jet pulses; ink cloud blinds enemies |

### Class 7: Plane (P1)
Model: lift from airspeed; throttle, pitch, **roll** (bank to turn), rudder; true **stall** (below stall speed the nose drops and controls go soft until speed recovers); energy trading (dive to gain, climb to lose); full **loops**, barrel roll (double-tap strafe: 0.4 s dodge with brief bolt immunity), half-loop reversal; needs runway/water/catapult per gear type.

| Machine | Top | Stall | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Puddlejumper (was `travel_puddlejumper`) | 18 | 6 | 1.8 | 3 | 5 | forgiving biplane; short take-off |
| Comet Dart (was `travel_comet_dart`, `star_dart_fighter`) | 30 | 10 | 1.9 | 3 | 6 | fighter: afterburner, twin bolts |
| Nova Lancer (was `star_nova_lancer`) | 32 | 12 | 1.4 | 6 | 9 | heavy fighter: missiles, wide turns |
| Pelican Float (seaplane) | 20 | 7 | 1.5 | 4 | 6 | lands and taxis on water; scoops water to douse fires |
| Loop Looper (stunt plane) | 24 | 5 | 2.6 | 2 | 4 | smoke trail (draws in the sky), stunt scoring, knife-edge flight |
| Crate Goose (cargo) | 16 | 9 | 0.9 | 8 | 10 | drop bay: parachutes props, pickups or the hero onto a target |

### Class 8: Helicopter (P1)
Model: **collective** (up/down) separate from **cyclic** (tilt gives horizontal *acceleration*, so you must counter-tilt to stop); independent yaw; ground effect cushion; rotor wash pushes light props, water and fire; hover-hold assist toggle.

| Machine | Top | Climb | Turn | Mass | Hull | Trait |
|---|---|---|---|---|---|---|
| Whirlybee (was `travel_whirlybee`) | 14 | 7 | 2.2 | 3 | 5 | baseline, assist on by default |
| Hoistwing (sky crane) | 10 | 5 | 1.4 | 7 | 8 | winch: lifts props, vehicles, bridge pieces; swinging load physics |
| Parcel Drone (was `volt_delivery_drone`) | 9 | 6 | 2.6 | 2 | 4 | hero stands on it; can be sent ahead by itself to press switches |
| Corps Chopper (was `stomp_corps_chopper`) | 17 | 8 | 2.0 | 5 | 7 | chin gun follows the camera; strafing runs |
| Giant Dragonfly (was `fern_giant_dragonfly`) | 20 | 9 | 3.4 | 1 | 3 | dart-and-stop: instant dashes, no inertia, perches on walls |
| Pinwheel Copter (was `fold_pinwheel_copter`) | 8 | 4 | 2.0 | 1 | 2 | pedal power: lift from tapping rhythm, stamina bar |

### Class 9: Glider (P1)
Model: no engine. Speed from height; **flare** and **dive**; lift sources are level-design objects: thermals, ridge lift along cliffs facing the wind, fans, updraft volumes. Variometer beep rises in lift.

| Machine | Glide ratio | Top | Turn | Hull | Trait |
|---|---|---|---|---|---|
| Hang Glider (was `hang_glider`) | 5:1 | 16 | 1.5 | 2 | run-and-leap launch |
| Paper Glider (was `travel_paper_glider`) | 7:1 | 13 | 1.2 | 1 | best glide; any hit folds it |
| Gull Glider (was `tide_gull_glider`) | 6:1 | 18 | 1.6 | 3 | skims waves for ground-effect lift |
| Flapjack Suit (wingsuit) | 2.5:1 | 30 | 2.2 | - | proximity flying score; parachute to land |
| Drift Brolly (parasol) | vertical 2 m/s | 6 | 3.0 | - | open/close mid-air; rides updrafts straight up; works on foot |
| Tether Kite | - | 14 | 2.0 | 2 | anchored to a ground post: swing in arcs, reel in/out (a flying grapple) |

### Class 10: Tank (P1)
Model: **differential tracks** (pivot in place, each side brakes separately), **turret aims with the camera independently of the hull**, shell arc with recoil shove, hull-down bonus, crushes fences/props/small enemies, slow on slopes over 35 degrees.

| Machine | Top | Acc | Hull turn | Turret turn | Mass | Hull | Weapon and trait |
|---|---|---|---|---|---|---|---|
| Beam Tank (was `stomp_beam_tank`) | 9 | 3.0 | 1.2 | 2.0 | 8 | 10 | sustained beam: heats, cuts marked blocks |
| Pod Popper | 15 | 2.0 | 1.8 | 3.0 | 4 | 5 | rapid pea shots; scout tank, can hop |
| Lobber (mortar) | 7 | 4.0 | 1.0 | 1.0 | 7 | 8 | high arc with a landing marker; must brace to fire |
| Douser (water cannon) | 10 | 3.0 | 1.3 | 2.4 | 7 | 8 | pushes, douses fire, fills basins, grows plants, spins water wheels |
| Shovelnose (dozer) | 8 | 3.0 | 1.2 | - | 9 | 12 | blade pushes rows of blocks, clears rubble, builds ramps from sand piles |
| Trundle Fort (carrier) | 6 | 6.0 | 0.8 | - | 10 | 16 | 4 gunner seats for allies; mobile checkpoint |

### Class 11: Walker Mech (P1)
Model: legs follow the move stick, **torso follows the camera** (twin-stick), steps over 1.2 m obstacles, never slides on slopes, foot-stomp damage, **jump jets** on a heat gauge, arms as verbs (punch, grab, throw), cockpit protects the hero until hull 0 then ejects.

| Machine | Top | Step | Jets | Mass | Hull | Arms and trait |
|---|---|---|---|---|---|---|
| Tall Order (was `volt_mech_tall_order`) | 8 | 1.2 | 1.5 s | 8 | 10 | rocket fist punch (breaks walls) |
| Walker Loader (was `star_walker_loader`) | 7 | 1.0 | - | 7 | 8 | forklift arms: carry 2x2 crates, hold doors open |
| Unity Megabot (was `stomp_unity_megabot`) | 9 | 2.0 | 2.5 s | 10 | 16 | giant: wades water, stomps buildings; combo punches |
| Crab Walker (was `tide_crab_walker`) | 13 sideways | 0.8 | - | 5 | 6 | fast only sideways; walks sea floors; pincers cut ropes/kelp |
| Strutbot (chicken walker) | 16 | 1.0 | 0.5 s | 3 | 4 | sprint and long jump; weak armour; chin gun |
| Skitter Rig (spider) | 10 | any | - | 4 | 5 | six legs stick to walls and ceilings (gravity follows surface) |

### Class 12: Rail Cart (P1)
Model: locked to a rail graph (`path_track` or rail parts); speed from gravity plus pump/brake/boost; **lean** into curves or derail above the curve's safe speed; choose branches at switches with left/right; hop to duck/jump gaps and to swap between parallel rails.

| Machine | Top | Mass | Hull | Trait |
|---|---|---|---|---|
| Minecart (was `gulch_minecart`) | 22 | 5 | 6 | brake sparks, hop, rams enemies |
| Handcar (was `gulch_handcar`) | 12 | 3 | 4 | rhythm pumping; two-player seesaw with an NPC doubles speed |
| Rocket Cart (was `rocket_cart`) | 45 | 4 | 4 | countdown launch, flings rider at rail end |
| Loop Coaster (was `carni_coaster_cart`) | 30 | 4 | 6 | loops and corkscrews; linked cars for passengers; hands-up bonus |
| Spark Trolley | 18 | 2 | 3 | hangs *under* the rail (zipline monorail); swing to kick switches and enemies |
| Tiny Tender (locomotive) | 16 | 10 | 14 | couples wagons (cargo, passenger, cannon); maker-built trains and heists |

### Class 13: Sled and Board (P1)
Model: gravity-driven: accelerates down slopes, bleeds speed on flat (push/kick to move); **edge carving** (turning costs speed unless carved cleanly); tuck (crouch) versus snowplough brake; surface-specific glide; grabs/spins in air; grinds.

| Machine | Glide surfaces | Top | Turn | Mass | Trait |
|---|---|---|---|---|---|
| Toboggan (was `frost_toboggan`, `crumb_butter_sled`) | snow, ice, grass slope | 26 | 1.2 | 3 | carries 3 riders; cannot brake well |
| Bobsled (was `champ_bobsled`) | ice chute | 36 | 0.9 | 6 | rides banked walls; push-start timing minigame |
| Powder Plank (snowboard) | snow, sand | 24 | 2.2 | 1 | carve boosts, trick scoring, grinds |
| Kerb Hopper (skateboard) | hard ground | 15 | 2.6 | 1 | push on flat, ollie, manual, grind, half-pipe pumping |
| Wave Dancer (was `tide_wave_dancer`, `tide_wave_rider`) | water waves | 20 | 2.4 | 1 | surfs wave faces and boat wakes; tube-ride bonus |
| Husky Sled (was `frost_husky_sled`) | snow | 19 | 1.5 | 4 | dog team has stamina and morale; "mush" and "whoa" calls |

### Class 14: Airship and Balloon (P2; Driftbloom P1)
Model: buoyant, huge inertia; altitude by burner/vent/ballast; **wind layers** (maker sets wind direction per altitude band, so balloons steer by changing height); large ones have **walkable decks**: leave the helm and the ship holds course.

| Machine | Top | Climb | Mass | Hull | Trait |
|---|---|---|---|---|---|
| Driftbloom (was `travel_driftbloom`, `carni_big_top_balloon`, `realm_wizard_balloon`) | 8 | 3.5 | 4 | 5 | classic burner balloon; sandbag drops |
| Soap Bubble (was `crumb_soap_bubble`) | 5 | 2 | 1 | 1 | bounces off walls, pops on anything sharp; steer by blowing |
| Bumble Blimp | 12 | 2.5 | 7 | 8 | engines give real steering; slings cargo; tows a banner (maker text) |
| Sky Galleon (was `cloud_galleon_helm`) | 10 | 2 | 10 | 20 | walkable deck, broadsides, boarding ladders, crew NPCs |
| Sun Barge (was `dune_sun_barge`) | 9 | 2 | 8 | 10 | solar: powered only in light; shade and night make it sink |
| Bunch Chair | 4 | 3 | 1 | - | lawn chair and balloons: pop balloons (attack) to descend, grab more to rise |

### Class 15: Rocket (P2; Rocket Pod P1)
Model: thrust along the nose, enormous acceleration, **finite burn** (fuel is the level-design lever), weak aerodynamic steering, gravity turn; coasts ballistically when dry; works with star gravity fields.

| Machine | Thrust | Burn | Turn | Hull | Trait |
|---|---|---|---|---|---|
| Rocket Pod (was `travel_rocket_pod`) | 40 m/s2 | 6 s | 1.0 | 6 | point and go; airbrake petals |
| Fizz Pack (jetpack) | 22 m/s2 | 3 s recharging | 3.0 | - | worn on foot: burst hover, hero keeps normal moves |
| Pogo Lander | 14 m/s2 | 20 s | 1.6 | 4 | rotate and thrust lander: soft-landing score on pads |
| Whizzbang (firework) | 60 m/s2 | 2.5 s | 0.6 | 1 | one-shot: steer slightly, bail before the bang or get flung (in a good way) |
| Rail Rocket Sled (was `star_rocket_sled`) | 50 m/s2 | 4 s | 0.3 | 5 | ground only, straight-line monster; parachute brake; ramp-jump records |
| Star Hopper | impulse | 5 charges | - | 4 | charge and leap between planetoid gravity fields; slingshots |

Total: 15 classes x 6 = **90**. P1 = one controller per class 1 to 13 with at least 3 machines each plus Driftbloom and Rocket Pod (about 45 machines); the rest P2; walkable decks, Tiny Tender coupling, Skitter Rig surface-stick P2/P3 as noted by engine risk.

## 4. Migration of existing ids

- Every id listed "was:" keeps its id, mesh and palette entry; only its `create` moves to the class controller. Old saved levels load unchanged (`level.compat.mjs`).
- Craft not listed above become **variants** of the nearest class with one trait of their own, never pure reskins:

| Existing | Class | Required unique trait |
|---|---|---|
| `volt_rooftop_copter`, `crumb_cupcake_copter`, `gulch_gyro_copter`, `cloud_gyro_kite`, `star_mining_pod`, `frost_aurora_moth` | Helicopter | searchlight / sprinkle bombs / autogyro (needs forward speed) / kite tether / mining laser cuts rock / pollen trail lights the dark |
| `stomp_corps_jet`, `fold_paper_plane`, `gulch_ornithopter`, `cloud_storm_cutter`, `realm_loomwing`, `dune_glyph_kite` | Plane | VTOL nozzle / folds flat through slots / flap-to-climb without throttle / rides lightning for boost / silent glide mode / writes glyphs that trigger rules |
| `star_comet_courier`, `star_star_whale`, `star_carrier_skiff`, `cloud_cadet_skiff`, `crumb_saucer_hover`, `gloom_giant_bat`, `realm_dragonling` | Hover or Helicopter | cargo hold / walkable back / launches wingmen / sail assist / plate spin attack / echo-sonar / fire breath |
| `travel_twig_broom`, `gloom_broomstick` | new sub-model "Broom" under Glider (P2) | powered glide: speed from dive, climbs by spending boost; side-saddle passenger |
| `fold_paper_boat`, `tide_cannon_raft`, `tide_skipjack`, `gloom_marsh_gondola`, `crumb_teacup_paddler` | Boat | soaks and sinks over time / recoil propulsion / skips like a stone at speed / punt pole pushes off the bottom / spins while paddling |
| `gloom_ghost_carriage`, `realm_royal_cart` | Buggy (drawn carriage) | phases through marked walls / royal horn clears NPC crowds |
| `champ_zorb_ball` | new mini-class "Ball" (P2) | pure rolling physics, momentum, bounce slam |
| `gloom_rocking_horse`, `crumb_windup_mouse`, carni wind-ups | Mount (wind-up family) | keep wind-up key energy mechanic |
| `stomp_monster_suit*` | Mount (suit) | keep Rampage Meter |

- Living creatures stay in the Mount family (section 5).

## 5. Mounts (living rides): from one controller to seven gaits

Mounts keep camera-relative steering (that is what makes an animal feel different from a machine) but gain **gait archetypes** with their own movement rule, and a **field verb** beyond attacking.

| Gait archetype | Movement rule | Existing members | Pri |
|---|---|---|---|
| Galloper | builds speed over 2 s in a straight line, wide turns at gallop, jump length scales with speed | `travel_trotter`, `realm_destrier`, `realm_pony`, `gulch_clockwork_mustang`, `gloom_bone_steed`, `carni_carousel_horse` | P1 |
| Sprinter biped | instant acceleration, tight turns, double jump, skids to stop | `travel_zoomstrut`, `champ_sprintbird`, `fern_raptor_mount`, `realm_cockerel` | P1 |
| Hopper | moves only in hops; charge (hold jump) for height; wall-kick | `travel_bounder`, `fold_origami_frog`, `frost_snow_hare`, `gulch_jackalope` | P1 |
| Flapper | limited flaps, glide, perch on poles; thermals lift | `travel_gustwing`, `travel_glimmer_drake`, `realm_griffet`, `dune_sun_falcon`, `fern_pteranodon_mount`, `fold_crane_steed` | P1 |
| Swimmer | slow on land, 3D under water, breach jumps, carries the hero's air | `travel_shellback`, `tide_sea_turtle`, `cloud_sky_whale` | P1 |
| Heavy | slow, unstoppable: cannot be knocked back, breaks marked walls by walking, shakes the ground | `travel_stomp_beetle`, `fern_tricera_tank`, `fern_bronto_mount`, `fern_mammoth_mount`, `fern_ankylo_mount`, `realm_siege_turtle`, `gulch_mech_bison`, `frost_woolly_yak`, `carni_windup_elephant`, `fern_monarch_mount` | P1 |
| Climber | walks up walls and across ceilings (surface gravity), web/vine swing | `gloom_spider_steed`, `crumb_sugar_ant`, `dune_giant_scarab` | P2 |

Field verbs (each mount gets exactly one in addition to its attack; makers gate puzzles on them):

| Verb | Effect | Example mounts |
|---|---|---|
| Dig | unearths buried pickups at sniff spots; tunnels through soft terrain | boar, scarab, hare |
| Haul | pulls carts, drags heavy blocks, turns capstans | yak, bison, mammoth |
| Ferry | walkable back for NPCs/props | bronto, sky whale, siege turtle |
| Ram | breaks cracked walls and gates at gallop | war boar, tricera, nimbus ram |
| Light | glows in darkness, scares shade enemies | glimmer drake, aurora moth |
| Sniff | highlights the path to the nearest secret for 5 s | dusk lope, pony |
| Warm / Cool | melts ice blocks or freezes puddles while standing | yak, drake / hare |
| Carry | grabs and carries a prop or small enemy in beak/trunk/claws | gustwing, mammoth, pteranodon |
| Graze | eats bushes/vines that block paths; refills stamina | camel, bronto |
| Tongue / Web | grapple-swing from rings | bounder, spider |

Target: all existing creatures assigned an archetype and verb (about 45), plus 15 new to fill gaps (P2): Burrow Mole (digs tunnels you ride through), Cliff Goat (stands on 70 degree slopes), Leap Lizard (wall run), Otter Raft (river currents specialist), Glow Snail (slow, sticks anywhere, leaves a walkable slime bridge), Thunder Emu (charges a static dash), Kite Ray (rides wind lanes), Pack Llama (8 inventory slots, spits), Bubble Seahorse (vertical swimmer, bubble shield), Sand Worm (dives under sand between dunes), Mossback Tortoise (mobile checkpoint and garden), Pogo Flea (tiny, 12 m jumps), Ember Fox (fire trail lights torches), Mirror Stag (reflects beams), Tandem Ostrich Cart (two seats).

## 6. Stable: full content

| Feature | Spec | Pri |
|---|---|---|
| Capacity | 3 stalls, expandable to 12 by placing more `stable_stall` parts or buying upgrades; named mounts | P1 |
| Species taming | each archetype tames differently instead of "sit 2 s": Galloper = stay on through a bucking balance bar; Sprinter = catch it in a chase; Hopper = match its hop rhythm; Flapper = offer food from a height, then hold on in flight; Swimmer = swim alongside matching depth; Heavy = bring its favourite food in quantity; Climber = follow it up a wall | P1 (3 types), P2 rest |
| Bond | 5 levels. Earned by *doing things together*: distance, jumps cleared, races, grooming, feeding favourites, discovering secrets while mounted | P1 |
| Skill tree | at each bond level choose 1 of 2 perks from the species tree (e.g. Galloper: "Second Wind" stamina refill once per ride / "Surefoot" no slip on ice; "Long Jump" / "Kick Start"; "Loyal" comes when whistled from any distance / "Brave" ignores fear hazards). About 10 perks per archetype, 70 total | P1 (4 per archetype), P2 full |
| Individual traits | each tamed animal rolls 2 of 16 temperament traits that change behaviour: Greedy (treats count double, wanders to food), Skittish (faster, bucks at loud noise), Stubborn (slow to start, immune to knockback), Curious (finds sniff spots unprompted), Lazy, Proud, Gentle, Fearless, Night-owl, Water-shy, Glutton, Show-off (trick bonus), Homing, Clumsy, Lucky, Loyal | P2 |
| Needs | optional (maker toggle): hunger and tidiness drop slowly; feeding trough and grooming minigame (brush strokes following highlighted patches) restore and give bond | P2 |
| Tack with function | Saddles: Racing (+8% run, -stamina), Pack (+6 satchel slots), War Barding (rider takes half damage), Glide Harness (adds glide to non-gliders), Two-Seat (passenger). Shoes: Studded (ice), Wide (sand, mud), Springs (+jump), Silent (stealth). Bridles: Bell (collects coins in 2 m), Lantern, Blinkers (immune to fear). Existing 5 saddles become skins for any saddle type | P1 saddles, P2 rest |
| Training yard | course parts that raise a stat when completed: sprint lane (speed), hurdle line (jump), weave poles (turn), swim lane (swim), endurance wheel (stamina); each stat trainable +20% over 5 ranks | P2 |
| Events | Flat race (uses race core), **Steeplechase** (hurdles, water jumps, faults add time), **Show-jumping** (faults and time, authored course), **Barrel dash** (cloverleaf time trial), **Dressage** (rhythm inputs on a marked arena), **Fetch trial** (send mount to retrieve), rosettes collected per event and grade | P1 flat + steeplechase, P2 rest |
| Commands | whistle (come), stay, follow, go-to-marker, wait-on-plate (mount as a puzzle weight) | P1 |
| Hatchery link | eggs from `hatchery.js` can hatch into mount foals that grow over play time; coat colours inherit | P3 |
| Parts | stall, trough, grooming post, tack rack, treat pickups by species, training pieces, event gates, paddock fence set, herd spawner (wild herd that flees or stampedes as a hazard) | P1/P2 |

Editor props: stall `capacity`, `species allowed`; mount `wild`, `tameStyle`, `bondStart`, `traits`, `tack`, `ownerNPC` (borrow/buy/win it), `herd`. Rules: emits `tamed, bondLevel, eventFinished(grade)`; accepts `giveMount, setBond, call, stampede`.

## 7. Garage: full content

Fix first (P1): panel input moves to MenuNav with initial-delay and repeat-rate (the held-key bug in `panelStep`).

### 7.1 Class-aware part slots
Each class exposes its own slots; parts list only what fits. Parts change behaviour, not just a percentage.

| Slot | Classes | Example parts (functional) |
|---|---|---|
| Power | all engined | Torque Box (accel), Turbo Twin (top end, lag), Clockwork Spring (wind up while stopped for a launch), Rocket Heart (boost capacity), Purr Pedal (silent: enemies do not hear you), Pedal Crank (no fuel use, stamina instead), Solar Leaf (free boost regen in light), Steam Kettle (boost builds from braking heat) |
| Contact | wheeled | Slicks, Chunkies, Studs (ice), Paddle Tyres (sand, shallow water), Balloon Tyres (float on water slowly), Spring Hubs (double hop), Sticky Treads (45 degree slopes), Caterpillar conversion (buggy gains pivot turn) |
| Suspension | buggy, bike | Soft (soaks drops), Stiff (handling), Lift Kit (clearance), Low Rider (cannot roll over), Hydraulics (hop on demand) |
| Hull | boat, sub, tank, mech | Ram Prow, Ice Breaker, Light Shell (-mass, -hull), Deep Shell (crush depth), Spiked (contact damage), Cork Lining (never sinks) |
| Lift | plane, heli, glider, airship | Long Wings (glide), Clipped Wings (roll rate), Floats (water landing), Skis, Big Rotor (lift, slower), Quiet Rotor |
| Gadget (1 to 2 per vehicle) | all | Winch, Plough, Magnet (pulls coins and metal props), Glide Wings, Floaties, Spotlight, Tow Hitch, Ejector Seat (launch the hero 12 m up: a traversal tool), Bubble Shield, Oil Dropper, Sprinkler, Radar (shows secrets on HUD), Sidecar, Roof Rack (cargo), Loudspeaker (lure or scare NPCs), Parachute |
| Weapon (if allowed) | craft, tank, mech, boat | section 8.1 |
| Boost | all | Nitro Bottle (burst), Fizz Drip (weak, constant), Slingshot (charge while stopped), Draft Fins (double slipstream), Afterburner (air only) |

Target: 8 power, 10 contact, 5 suspension, 6 hull, 7 lift, 16 gadgets, 5 boost = **57 functional parts** (P1: 24), on top of existing paints/horns/exhausts.

### 7.2 Tuning sliders (P2)
Three sliders per class with visible trade-offs: e.g. kart *Gearing* (accel vs top), *Steering* (quick vs stable), *Drift bias* (tight vs long charge); plane *Trim*, *Wing loading*; boat *Trim*, *Rudder*; mech *Stride*, *Jet reserve*. Saved per setup; three named setups per vehicle.

### 7.3 Looks (P1/P2)
Two-tone paint with 10 patterns (stripes, flames, checks, spots, camo, gradient, split, stars, waves, hazard), finish (matte, gloss, metal, pearl, glow), decal slots using the stickers system, number plates with maker text, underglow, wheel and trail colours, driver seat charms. Existing 12 paints become presets.

### 7.4 Garage as a place
| Feature | Spec | Pri |
|---|---|---|
| Test strip | "Test drive" from the panel drops you on an authored or auto-generated strip with a stat readout (top speed, 0-to-top, turn radius, jump length) | P1 |
| Showroom | owned vehicles on plinths; walk around and pick | P2 |
| Blueprints and scrap | parts unlock from blueprint pickups plus scrap earned by stunts, races, wrecks; maker sets prices or "all unlocked" | P2 |
| Driving school | per-class licence in 3 short tests (teaches wheelie, stall recovery, pivot turn, ballast...); doubles as the tutorial for every class | P1 (6 classes), P2 all |
| Performance rating | single PR number from stats; events can cap PR for fair races | P2 |
| Service parts | repair bay, fuel pump, car wash (random repaint, or removes mud for grip), paint booth pickup, crusher (scrap a vehicle for parts) | P1 repair/fuel, P2 rest |

## 8. Vehicle combat (dogfight grown up)

Generalise `dogfight.js` from "fighters in the air" to **any armed vehicle against any other**: air, sea (broadsides, torpedoes), ground (tank arenas), mixed.

### 8.1 Weapons (16; P1 = 8)
| Primary | Behaviour | Secondary | Behaviour |
|---|---|---|---|
| Pip Bolts | fast, weak, leads locked targets (today's gun) | Seeker Dart | lock-on missile; shaken by a barrel roll or Chaff |
| Scatter Peas | 5-pellet cone, close range | Tumble Bomb | drops on ground/sea targets with a falling marker |
| Beam Lance | continuous, overheats | Sky Mine | floats where dropped, 10 s |
| Lob Shell | arcing, splash (tank, boat) | Torpedo Fish | runs along the water, big hit to hulls |
| Rivet Gun | slow, pierces 3 targets | Chaff Confetti | breaks locks, blinds for 2 s |
| Flak Puff | bursts at set distance, area denial | Tow Harpoon | tethers and drags; yank parts off bosses |
| Water Jet | pushes, douses, no damage | Shock Ring | radial pulse, stuns electronics |
| Net Caster | wraps and slows (non-lethal captures) | Repair Flare | heals allies in 12 m |

### 8.2 Player manoeuvres (class 7/8; P1)
Barrel roll (dodge window), loop-over reversal, brake turn, boost, wing-waggle call for wingmen; a "threat ring" HUD shows missiles and bandits by bearing. Energy management matters because climbs cost speed (plane model).

### 8.3 Enemy and ally roster (14; P1 = 7)
| Unit | Behaviour | Counter |
|---|---|---|
| Raider (exists) | pursue, break, extend | out-turn |
| Wasp Swarm | 6 tiny drones that flock; individually weak | scatter, flak |
| Brute Bomber | slow, heads for the objective, tail gunner | attack from below/front |
| Shield Ray | projects a front shield for others | flank or harpoon |
| Sniper Kite | hovers far, telegraphed charged beam | break line of sight, roll |
| Mine Layer | flees, leaves Sky Mines | cut it off |
| Ace (named) | one of 6 authored aces with a signature move (scissors, hammerhead, cloud ambush, decoy clone, ram, missile spam), health bar and banter | learn the tell |
| Turret (ground/ship) | flak or beam, rotates | bombs, cover |
| Gunboat | sea unit, lob shells | torpedo, strafe |
| Tank Column | ground convoy on a path | bombs, mines |
| Balloon Barrage | tethered obstacles protecting targets | pop tethers |
| Carrier (capital ship) | moving level piece with subsystems: engines, hangar (spawns raiders), turrets, shield mast; destroy subsystems in any order; can be boarded on foot | multi-phase |
| Wingman (exists) | commands: attack my target, cover me, form up, hold | - |
| Tanker/Medic ally | refuels or repairs when you fly formation behind it | protect it |

### 8.4 Modes and mission parts (12; P1 = 6)
| Mode | Goal | Parts |
|---|---|---|
| Skirmish | defeat all waves | squadron spawner (exists) |
| Escort | keep a path-driven convoy alive | convoy unit + `path_track` |
| Intercept | stop bombers before they reach a target | objective marker |
| Base assault | destroy ground or ship targets | target buildings, turrets |
| Capital ship | subsystems then core, optional boarding | carrier |
| Balloon bust | pop N balloons on the clock | balloon clusters |
| Ring slalom / air race | gates (exists), pylon race with rivals | gates, pylons |
| Capture the pennant | grab and return a flag by vehicle | flag, base ring |
| Rescue | land or hover-winch to pick up stranded NPCs | rescue pad |
| Supply drop | hit ground targets with crates | Crate Goose, bullseyes |
| Stunt show | score from loops, rolls, low passes, through-hangar flights | stunt gates, score board |
| Sea battle / tank arena | same framework on water or ground | buoys, cover blocks |

Also: pickups (repair, ammo, shield bubble, wingman call), medals (bronze to gold on time, accuracy, damage taken), a hangar loadout screen (pick craft, 1 primary, 1 secondary, wingmen), difficulty per spawner (rookie/veteran/ace exists; add `tactics`: swarm, pincer, ambush from cloud).

Rules: emits `waveCleared, unitDestroyed(tag), subsystemDestroyed, escortDamaged, lockOn, playerShotDown`; accepts `spawnWing, retreat, setHostile, callWingman`.

## 9. Racing beyond karts

Uses the kart kit's race core (grid, laps or point-to-point, positions, ghosts, results, GP) with class-specific gates and AI controllers.

| Event | Class | What is different | Pri |
|---|---|---|---|
| Air race | plane, heli, glider | 3D gates with required attitude (knife-edge, inverted), pylon penalties | P1 |
| Regatta | boat | buoys, wind and current, wake riding | P1 |
| Rally stage | buggy | point-to-point, staggered start vs the clock, auto pace-note signs from the path | P1 |
| Motocross | bike | whoops, tabletops, trick bonus time | P2 |
| Downhill | sled/board | gravity race, gates, style score | P1 |
| Rail dash | rail cart | switch choices, parallel-rail duels | P2 |
| Sub slalom | submarine | depth gates, currents | P2 |
| Steeplechase | mounts | section 6 | P1 |
| Walker derby | mech | obstacle stomp course | P3 |
| **Transform relay** | mixed | change vehicle at pit gates: road to water to air in one race | P2 |
| Stunt park | bike, board, buggy | score attack: tricks, grinds, gaps, with combo multiplier | P2 |
| Demolition bowl | buggy, kart, tank | last one running; arena shrinks | P2 |
| Delivery / taxi | any with seats/cargo | timed pickups and drop-offs in an open level | P2 |

## 10. Level-maker playset parts (per class)

About 60 parts so every class has things to *do* (P1 = 28): kicker and landing ramps, half-pipe and quarter-pipe, grind rails, loop ramp, mud pit, crushable cars, slalom cones, stunt rings (ground and air), runway, hangar, windsock (shows wind), thermal column, ridge-lift volume, wind-layer volume, buoys, wave maker, lock gates and canal locks, dock and slipway, sonar beacon, depth gate, crush-depth marker, rail switch, turntable, buffer stop, coaster lift hill, fuel pump, repair pad, landing pad (exists), carrier deck with arrestor wire, catapult (exists), target bullseyes (ground, floating, airborne), cargo crates and sling hooks, tow trailers, car ferry, drawbridge, toll booth, traffic spawner (AI vehicles on a `path_track` loop: instant living town), parking meter (summon point), vehicle spawner/vending (choose from a maker list), vehicle-only and no-vehicle zones, speed trap (rule trigger on speed), jump-distance gate, stunt score board.

## 11. Juice checklist (every class)

Engine note with load and gear feel; surface audio; skid marks, wakes, contrails, rotor wash dust; suspension squash and stretch; rider animation that leans, ducks, stands for jumps; speed FOV and camera shake scaled per class; damage smoke and part wobble; landing thumps scaled by drop; near-miss whoosh and "close call" stunt score; unique horn per machine; hop-in and hop-out flourish; a per-class HUD gauge that animates (stall buzzer, heat bar, depth needle, boiler pressure, dog morale).

## 12. Dependencies

| Core | Needed for |
|---|---|
| Collision | wheel ray-casts, hull points, surface normals for stick classes (Skitter Rig, Mag-Lev, climbers) |
| Motion / `path_track` | AI drivers, traffic, convoys, rail graph, taxi routes |
| Rules | all emits/accepts above; missions, licences, unlocks |
| Water | buoyancy on any water shape, currents, waves, depth; submarine class entirely |
| Terrain (`terrain_ribbon`, surfaces) | roads, rails, chutes, surface ids shared with the kart kit |
| Camera modes (`flight`, `mount`, `kart`, cockpit) | per-class profiles, roll follow, turret aim |
| Input (`vehicle` context) | extra actions: strafe, handbrake, roll, collective, ballast, gadget 1/2; both control schemes, glyphs |
| Game layer | garage/stable/medal saves per game file (replaces the per-system localStorage keys) |
| MenuNav | garage, stable, hangar loadout panels |
| Kart kit race core | section 9 |
| Engine services | instanced traffic, particle budgets for wakes/contrails |

## 13. Targets

| Area | Now | P1 | Full |
|---|---|---|---|
| Handling controllers | about 12 (1 shared by 78 mounts) | 13 classes + 6 mount gaits | 15 classes + Ball/Broom sub-models + 7 gaits |
| Drivable machines | about 55 real vehicles, most sharing physics | 45 on true class physics | 90 + about 30 franchise variants with unique traits |
| Mounts | about 45 creatures, 4 stock abilities | all with archetype + field verb | 60 creatures, 10 verbs |
| Stable | 3 perks, cosmetic tack | 5 bond levels, 28 perks, functional saddles, 2 events | 70 perks, 16 traits, 13 tack items, 6 events |
| Garage | 14 stat-multiplier parts | 24 functional parts, test strip, 6 licences | 57 parts, tuning, showroom, all licences |
| Vehicle combat | 1 enemy, 1 weapon, 3 modes | 8 weapons, 7 units, 6 modes | 16 weapons, 14 units, 12 modes |
| Non-kart race events | 0 | 5 | 13 |
| Playset parts | about 12 | 28 | 60 |

Test gates: `vehicles.class.mjs` (each class: scripted input replay stays within tolerance; no NaN; no tunnelling at top speed), `vehicles.ai.mjs` (AI driver completes a reference path per class), `level.compat.mjs` (all existing ride ids spawn and are rideable), per-class feel metrics recorded like `movement.test.mjs` (0-to-top, turn radius, stop distance) so tuning changes are justified.
