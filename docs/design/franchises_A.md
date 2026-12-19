# Franchise expansion A: meadow, star, realm, tide, gulch, gloom, fern, volt

Wave B design doc. Audience: Wave 3/4 franchise content streams. Measured against the PLAN3.md section 5 parity checklist.
Companion: `franchises_B.md` (champ, crumb, frost, fold, dune, stomp, carni, cloud).

## 0. How to read this doc

### 0.1 Audit method
Counts come from loading `src/registry.js` in node and grouping `registry.allDefs()` by `franchise` and `category` (plus `allCostumes/allMounts/allCrafts`). They include helper defs (projectiles, spell fx, spawned children), so "real" counts are given beside raw ones. Behaviour notes come from reading each `enemies.js`, `mechs.js`, `vehicles.js`/`mounts.js` and the def descriptions.

| Franchise | Raw defs | Land/decor | Enemies (regular / mini / boss) | Mechanisms | Items | Rides | Townsfolk | Costumes | Showcases |
|---|---|---|---|---|---|---|---|---|---|
| meadow (own world, excluding shared systems) | ~250 of 596 | 63 | 22 / 1 / 1 | 45 + 21 obstacles | ~25 | 5 + 9 travel + 10 mounts | 3 | 0 | 3 |
| star | 139 | 26 | 21 / 1 / 2 | 22 | 12 | 8 | 2 + shop | 4 | 1 |
| realm | 170 | 28 | 17 / 0 / 2 | 17 | 9 | 10 | 3 + shop | 5 | 1 |
| tide | 147 | 27 | 21 / 1 / 2 | 22 | 13 | 11 | 2 + shop | 3 | 1 |
| gulch | 128 | 28 (6 are rails) | 16 / 0 / 2 | 20 | 9 | 8 | 2 + shop | 4 | 1 |
| gloom | 130 | 28 | 18 / 0 / 2 | 13 | 9 | 7 | 2 + shop | 4 | 1 |
| fern | 129 | 23 | 18 / 1 / 1 | 18 + 2 obstacles | 9 | 9 | 2 + shop | 3 | 1 |
| volt | 120 | 25 | 17 / 1 / 1 | 20 | 9 | 6 | 2 + shop | 2 | 1 |

### 0.2 What is thin everywhere (cross-cutting findings)
1. **No obstacle-course enemies at all.** Every franchise enemy class (`StarFoe`, `FernBeast`, `VoltEnemy`, `Gloomy`, realm/tide/gulch equivalents) is notice-then-react. The only regular movers are 5 `Patroller` subclasses with a half-length prop. Enemy files call `Math.random` 4 to 24 times each (gulch 24, volt 14, gloom 10), so nothing is replay-deterministic.
2. **The same six enemy verbs repeat under new skins**: shielded-front walker (star trundle_bot, realm squire_tin, gulch clank_deputy, volt riot_bot, meadow knight), keep-distance lobber (zap_trooper, archer_reed, powder_monkey, dynamite_dan, cauldron_blob, spitter_frill), circling swooper (blip/orbiter, gargoyle, gull_bandit, vulture_vane, bat/witchling, ptero_snatcher, patrol_drone), ambush dropper (hull_crawler, web_dangler, chandelier_spider, moss_sloth, mine_bat), charger-into-wall (steam_hog, bonkhead, headless_coachman, ser_cinder, stegoshield, grumblejaw), mimic (void_angler, mimic_chest, compactor_mimic, coffin_lurker). New enemies below deliberately avoid these six.
3. **Bosses share one loop**: bait a charge into a wall or jump a shockwave ring, then stomp. Five of the eight worlds' bosses use it.
4. **Mechanisms are mostly channel doors, lifts and launchers.** The signature systems (veil, flow/hack, pecking order, steam pressure, rails, tide riser, forge/imbue, oxygen) each have 2 to 5 parts feeding them; that is the "token" feeling the user describes. Each needs 6+ parts and at least one enemy and one item that only make sense inside it.
5. **Rides are numerous but handle alike**: fliers are all "jump = rise, crouch = sink"; mounts are "double jump + attack verb". No world has a ground kart, so none can host a race.
6. **Zero content for the new kits**: no battle species, cards, furniture, fish, bugs, track pieces; 2 townsfolk per world with flat `|` dialogue; one showcase each; no per-world music.
7. **Scenery is prop-heavy, terrain-light**: each world has 3 to 6 walkable terrain blocks and ~20 decor props. None has slopes, corners, arches, tunnels or domes in its own style (fixed by the 60-shape universal pack, PLAN3 3.5).

### 0.3 Conventions for every table below
- **Pri**: P1 must (parity floor), P2 should, P3 nice.
- **Clockwork enemy** = runs on `$ai` (PLAN3 3.3) with phase from `ctx.time`, no RNG, no aggro by default (`aggro:'never'`). Every one exposes the shared props `speed`, `period`, `phase`, `pause`, `path`/`track`, `facing`, plus the listed extras. All accept `$motion`, `$group`, `territory`, and `formation` (N copies evenly phased). Makers can flip any clockwork enemy to `aggro:'inZone'` for a hybrid.
- **Defeat** column: S stomp, H any hit, X cannot be killed (pure obstacle), or a stated trick. Every enemy emits `defeated` for rules (`defeatedAll`, `defeatedN`).
- **Mechanisms** all take a free-form channel and expose `emits`/`accepts` for rule cards. "Sig" marks the six signature mechanisms.
- **Battle type** names here (Sprout, Astral, Valor, Brine, Steam, Spook, Primal, Spark) are placeholders; `battle.md` owns the 16-type chart and the 20 moves per type. Species lines are written A > B > C (evolves at levels ~16 and ~32).
- **Furniture**: 20 pieces per set; * marks interactive pieces (sit, toggle, play, store).
- **Kart track** names a built-in track made only from that world's pieces plus universal ribbon pieces (`kart.md`).
- Ids: `<franchise>_<snake_name>`. All names are invented; run `originality.lint.mjs` on them.

### 0.4 Dependencies on Wave 0/1 cores
| Core | Needed by |
|---|---|
| Motion (`$motion`, `path_track`, riders carried) | every clockwork enemy, ship decks, trains, ghost processions, stampedes, drone convoys |
| Behaviours (`$ai`, `territory`, `formation`) | all clockwork enemies, sieges, guard posts |
| Rules (groups, triggers, appear/vanish) | every quest chain, dungeon keys, light puzzles, heists, veil rules |
| Water (blob, tube, sea, current, `waterLevel`) | star zero-g blobs, tide (everything), fern rapids, gloom marsh, gulch flumes |
| Terrain (60 shapes, ribbon, patch, poly, world UVs) | all worlds; ribbon is the base for rails, grind lines, vines, track pieces |
| Climbing (`climb:` flags) | beanstalks, rigging, vines, ladders, wall-run towers, chains |
| Camera volumes | planetoids (up-vector), side2d mansion rooms, topdown dungeons, boss arenas |
| Gravity field hook (new, small): `body.gravityDir` settable per volume | star planetoids only. Request in HOOKS3.md; without it planetoids fall back to low-g domes |
| Game layer (flags, `$pid`, dialogue trees) | townsfolk, quest chains, legend-card rewards |
| Kits (kart, battle, cards, home) | per-world karts/tracks, species, cards, furniture, fish/bugs |

---

## 1. Wobble Meadows (meadow)

### 1.1 Audit
Folder: `src/parts/*` (7,730 lines) + `src/franchises/meadow/` (index + showcase, 72 lines). Meadow is the default palette, so it also hosts every shared system (logic, sports, garage, satchel, hatchery: ~345 defs that are not "the meadow world").

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 63 | 5 mini-biomes (grass, sand, snow, castle, candy) of 4 to 7 pieces each; none complete. 7 curve pieces with hard caps (`land_curves.js`). |
| Enemies | 24 | `enemy_walker`... generic ids, charming models, all chase/react (`enemies_ai.js`). 1 boss (`enemy_boss`), 1 mini (`enemy_golem`). |
| Obstacles | 21 | Good base: saw, fire_bar, thwomper, piston, sweeper. Each is a standalone timer; no sync, no path. |
| Contraptions | ~45 | Widest set in the game, mostly A-to-B. |
| Vehicles | 5 + 9 travel | `kart` exists but is one handling model. |
| Townsfolk | 3 | baker, farmer, kid. No costumes, no meadow weapons with identity. |

Thin or samey: enemies have no names or personalities (ids are roles); the "challenge canon" does not exist (nothing a maker would reach for to build a tight course); biomes inside meadow blur its identity (snow and sand now belong to frost and dune); no vertical growth (beanstalks) or underground (burrows) despite the pastoral theme; the boss is a generic crowned blob. Also note for originality: rename `thwomper` (too close to a famous name) to **Grumpstone**.

### 1.2 Identity
The reference world: clean readable shapes, the canonical obstacle-course vocabulary, and two pastoral signatures: **things that grow** (beanstalks, bloom platforms, vines that follow water and sun) and **things that burrow** (hole networks, underground side rooms, popping critters). Everything here must also be the best-documented, since makers learn the editor on it.

### 1.3 Enemies (+18 new; target 42 total, 14 clockwork)
Clockwork (the challenge canon; these twelve are the tutorial set for `$ai`):

| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Trundlebud | Flower-bugs marching single file round a closed path; turn as a column | S (each stomp gives a rising bounce) | `count`, `gap` | P1 |
| Pogo Pip | Hops pad to pad through a numbered sequence, one hop per beat | S at any time; touching from side hurts | `hopHeight`, `beat` | P1 |
| Hedgeroll | Spiked roller pacing A to B, dwells at each end | X (fire or star only) | `dwell`, `width` | P1 |
| Dandypuff | Bobs vertically; stomping it is a high spring, it regrows after 3 s | S (respawns) | `regrow`, `boost` | P1 |
| Ringaround Bees | N bees orbit a hive with evenly spaced gaps; optional counter-rotating second ring | X bees; hive S x2 stops them | `count`, `radius`, `rings` | P1 |
| Snoozecap | Mushroom alternating asleep (bouncy platform) and awake (spikes out); snores as telegraph | S while asleep | `sleep`, `wake` | P1 |
| Clipper Beetle | Walks the full perimeter of whatever block it sits on, including walls and underside | S when on top face | `clockwise` | P1 |
| Peekamole Row | Pops from a row of burrow holes in a fixed order like a sequencer | S while up | `order` (e.g. 1-3-2-4), `upTime` | P1 |
| Skipstone Frog | Leaps a fixed loop of lily pads; each pad dips when it lands | S mid-air only | `arc`, pads via path nodes | P2 |
| Whirligig | Winged seed that spins down a shaft and back up; grab its stem to ride (pole) | X; rideable | `drop`, `bladeLen` | P2 |
| Leafcutter Column | Ant column carrying a leaf along a path: the leaf is a platform, the lead and tail ants pinch | H lead ant stops the column | `leafSize`, `ants` | P2 |
| Gust Goose | Flies a figure-eight; honks a wind puff at marked path nodes | S | `puffForce` | P2 |
| Bumblebarge | Fat bee flying a path with a rideable back; drops if you stand more than `patience` s | X; rideable | `patience` | P2 |
| Thistle Tumbler | Rolls down slopes from a spawner on a timer, despawns at a catcher | S or dodge | `interval`, `life` | P3 |

Reactive (distinct verbs only): **Burrow Badger** (guards a territory, drags carried items into its hole: retrieve from the burrow room, P2); **Scarecrow Sentry** (stands still until crows on its arms are scared off, then runs at you once, P3); **Honey Glob** (slow sticky blob; stomping makes a sticky floor patch usable as a wall-cling surface, P2); **Seedspitter Vine** (turret that only fires along its own vine path, aimable by rotating the pot, P3).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Queen Bumblemum | Hive arena; she conducts three bee rings whose gaps you thread to reach honey-drip switches; each switch drops her to stomp height | P1 |
| Miniboss | Old Rootsnap | A snapping root that chases you **up a beanstalk** (vertical auto-scroll); kick seed pods down onto it at three leaf stations | P1 |
| Boss | King Wobbleton (rework of `enemy_boss`) | Three phases keyed to arena props: shockwave rings, summoned Trundlebud columns, then he bounces between Dandypuffs you must pop out from under him | P1 |
| Boss | Strawgantua | A scarecrow colossus that is the level: climb straw-net legs, cut three rope knots (hit targets) while crows patrol clockwork loops; falls into a bridge | P2 |

### 1.4 Mechanisms (+24)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Beanstalk Seed | Sig | Plant spot that grows a climbable stalk along an authored path when watered, hit by sun, or signalled; leaf platforms unfurl at nodes; `climb:'pole'` | path, `growTime`, `leafEvery`, `trigger: water/sun/channel`, `wilt` | P1 |
| Burrow Hole | Sig | Paired holes: crouch to enter, travel a hidden tube (camera follows a dirt mound), exit with a pop-jump. Enemies with `burrower` use them too | `pair`, `speed`, `oneWay`, `exitBoost` | P1 |
| Burrow Room | Sig | Hole that loads a small underground side-view room (cam `side2d`) built in a named group; exit returns you to the surface hole | `group`, `entrance` | P2 |
| Bloom Platform | Sig | Flower that is a platform only while open: opens in sun/day, closes in rain/night/shade, or on a beat | `rule: sun/rain/day/night/beat`, `invert` | P1 |
| Dandelion Lift | Sig | Grab a giant puff: floats you along the nearest wind lane path, release to drop; sheds seeds as it tires | `life`, `speed`, `track` | P1 |
| Sprout Blocks | Sig | Dirt blocks that become solid hedge cubes when watered and wither after a time: water pistol, rain cloud and waterfalls all count | `life`, `grownShape` | P1 |
| Windmill Sails | | Four sail platforms rotating in a vertical plane; speed follows weather wind | `rpm`, `sails`, `windLinked` | P1 |
| Seed Pod Cannon | | Aimable pod: climb in, rotate with move keys, launch; chains pod to pod | `power`, `autoFire`, `aimLock` | P1 |
| Honey Wall | | Sticky surface: slow slide, unlimited wall kicks, no running | `drip` | P2 |
| Hay Baler | | Conveyor that compresses anything on it into a pushable hay bale (crate substitute) every N s | `interval` | P3 |
| Scarecrow Post | | Territory emitter: clockwork birds and bees avoid its radius; carryable | `radius` | P2 |
| Water Wheel | | Spins while water flows over it (any water volume with current); outputs a channel and is a rotating platform | `channel` | P2 |
| Garden Sprinkler | | Rotating jet arcs: push you, water Sprout Blocks and Beanstalks | `arcs`, `rpm` | P2 |
| Log Flume | | Water-tube slide segment with a rideable log | ribbon path | P2 |
| Mole Lift | | Dirt mound platform that rises when a Peekamole under it pops (sync by phase) | `phase` | P3 |
| Picnic Catapult | | See-saw launcher: drop a heavy prop on one end to launch yourself | `ratio` | P2 |
| Kite Anchor | | Kite on a string forming a zipline whose far end sways with wind | `sway` | P3 |
| Beehive Gate | | Door that opens when N honey drops (group count) are delivered | `need` | P2 |
| Turnstile Flower | | One-way rotating gate; counts passes for rules | `dir` | P3 |
| Stepping Reeds | | Reeds that sink while stood on and spring back; timing bridge on water | `sink`, `rebound` | P1 |
| Rain Barrel | | Fills in rain; tip it (hit) to release a short stream that runs downhill and waters things | `capacity` | P3 |
| Tumble Gate | | Channel gate that releases Thistle Tumblers or hay bales down a slope | `payload` | P3 |
| Sun Lens | | Focuses sunlight into a beam that opens Bloom Platforms or lights campfires at range; rotatable | `range` | P2 |
| Challenge kit skins | | Meadow wood-and-paint skins for the universal challenge kit (path saws, timed crushers, beat blocks, flip panels: see `mech_*` docs) | | P1 |

### 1.5 Terrain and decor (+45 signature, plus the 60 universal shapes in grass/dirt, cobble and hedge styles)
- **Farm**: plough field strip, hay loft, barn (enterable), silo (climbable ladder), picket corner/gate, cart, well, orchard tree (shake for fruit), pumpkin, scarecrow deco, windmill tower base.
- **Hedge maze**: hedge wall/corner/T/arch/gate, topiary x3, garden bench.
- **Giant garden**: giant mushroom cap (3 sizes, bouncy variant), toadstool stairs, giant daisy, clover patch, log tunnel, tree stump table, root arch, acorn, ladybird rock.
- **Brookside**: brook ribbon bank, stepping stone, reed clump, lily pad (static), mill pond wall, footbridge, pebble beach.
- **Under-meadow**: burrow dirt wall/floor/ceiling, root pillar, worm-rail (decor), crystal seam, lantern beetle light.
- **Sky garden**: beanstalk leaf (static), cloud lawn, vine curtain (climb net), hanging basket.
- Move legacy snow/sand/candy pieces out of the default meadow chip into a "classic" tag so the world reads as one place.

### 1.6 Items (+12)
Watering Can (carry; waters Sprout/Beanstalk, 6 pours; P1), Seed Pouch (throw to plant a one-use mini beanstalk 4 m tall; P1), Honey Jar (throw: sticky patch; P2), Clover Charm (one free pit rescue; P2), Bug Jar (carry a caught clockwork critter and release it elsewhere as a platform or weight; P2), Acorn (throwable, ricochets twice; P2), Butter Churn Key (wind-up key that restarts stopped clockwork enemies in a radius; P3), Turnip (pull from ground: random small pickup; P3), Kite (glide item; P2), Milk Bottle (heal 2; P1), Meadow Medal (challenge medal collectible; P1), Petal (100 = 1-up style counter; P1).

### 1.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Clover Kart | drift kart | Balanced reference kart, all stats 3/5 | P1 |
| Tractor "Old Chug" | buggy | Tows a trailer that carries props/NPCs; cannot be bumped | P1 |
| Hay Wain | rail cart on any `path_track` | Passenger ride for path tours | P2 |
| Bumblebarge (tamed) | helicopter | Slow hover, carries one prop underneath | P2 |
| Lily Punt | boat | Pole boat: speed comes from timed pushes | P3 |
| Snailback (class-unique) | wall-crawler mount | Drives up walls and across ceilings at walking pace; no jump | P1 |

Track pieces (8): hay-bale chicane, barn drive-through (split: loft ramp or ground), windmill gate (sails block lanes on a timer), brook ford (shallow water slows; stones are a dry line), mole-hill whoops, hedge maze split, log bridge jump, sunflower hairpin (banked). **Kart track: "Windmill Whirl"**: easy figure-eight around a mill pond; shortcut through the barn loft needs a boost.

### 1.8 Kits
- **Battle (type Sprout)**: Budkin > Bloomkin > Grandiflora (healer line); Hopkin > Pogopad > Springlord (speed, priority moves); Molebit > Tunnelug > Underbaron (ground-dodging "burrow" charge moves); Bumblebub (swarm multi-hit); Woolump (wall, guard moves); Scarecraw (status: fear). 12.
- **Legend cards**: King Wobbleton, Queen Bumblemum, Old Rootsnap, Strawgantua, Farmer Tilly, The First Beanstalk.
- **Furniture "Cottage"**: bed*, quilt rug, rocking chair*, kitchen table, stool, dresser*, kettle stove*, bookshelf, flower box, wall clock*, coat rack, milk churn, picnic basket*, lantern*, window with shutters*, braided mat, birdhouse, wheelbarrow planter, cuckoo clock*, beanstalk houseplant (grows over real days).
- **Fish**: Pond Minnow, Speckled Brookie, Moss Carp, Old Whiskers (rare, rain only). **Bugs**: Clover Ladybird, Lantern Beetle (night), Meadow Hopper, Emperor Flutter (rare, on beanstalk leaves above 20 m).
- **Townsfolk (6)**: Farmer Tilly (existing sample name), Baker Pim, Kid Dot, Miller Oswin, Beekeeper Marigold, Old Mole Grubb (lives in a Burrow Room). **Quest chain "The Sky Garden"**: (1) Tilly's seed crate was dragged off: follow Burrow Badger holes; (2) Oswin needs the windmill turning: free the Water Wheel; (3) Marigold: return 5 bees (Bug Jar); (4) Grubb trades the Giant Seed for crystals from his burrow room; (5) plant it, climb the beanstalk while Old Rootsnap chases; (6) picnic finale in the sky garden, reward Snailback and the First Beanstalk card.
- **Power suits**: **Mole Suit** (dig through dirt blocks and travel between any two Burrow Holes in view; claws climb dirt walls), **Bee Suit** (short hover with stamina, stick to Honey Walls, bees ignore you).
- **Music**: bouncy pastoral: pizzicato strings, clarinet, glockenspiel, 110 BPM, major pentatonic; layers add accordion when moving fast, music-box only when underground.

### 1.9 Showcase levels
1. **Tight course: "Clockwork Clover"**: 3 minutes, no combat: Trundlebud bounces chain into Ringaround Bees, Snoozecap bridges, Peekamole Row over a pit; medal times.
2. **Open explore: "Tilly's Acres"**: farm hub with brook, hedge maze, barn, four burrow rooms; 8 stars, the Sky Garden quest chain.
3. **Signature: "Up the Beanstalk"**: one vertical level, 120 m: water Sprout Blocks to reach the seed, then climb with leaf platforms, Dandelion Lifts between stalks, Old Rootsnap chase on the last third.

---

## 2. Starhopper Squadron (star)

### 2.1 Audit
Folder `src/franchises/star/` (2,188 lines). 139 defs.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 26 | Hull plate/ramp/wall, catwalk, hangar floor, glass bridge; rest are props. `star_planetoid` is a round rock under ordinary down gravity. |
| Enemies | 21 + 1 mini + 2 bosses | The most inventive roster (chrono_cadet rewinds, shield_projector, swarm_hive) but all reactive. |
| Mechanisms | 22 | gravity_lift, lowgrav_bubble, tractor_beam, warp_gate, oxygen parts. Gravity is only a scalar. |
| Rides | 6 craft + 2 mounts | All craft are free-fliers; no ground kart. |
| Items / gear | 12 / 14 weapons, 8 spells | Fine. |
| Townsfolk | 2 + shop | |

Thin or samey: the "space" promise is unfulfilled: you cannot walk round a planetoid, there is no zero-g movement, no floating water, and the oxygen system has exactly three parts. The station half (hull, doors, lasers) is solid; the cosmos half is decor. Four craft share one flight model with different guns.

### 2.2 Identity
Two halves, each deep: **the Station** (airlocks, power, lasers, conveyors, rotating rings: hard-edged timing courses) and **the Void** (planetoids with their own gravity, zero-g water blobs, drifting belts, tethers). The signature feeling is changing which way is down.

### 2.3 Enemies (+20; target 44, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Orbitkin | Tiny moons that circle a planetoid or any anchor at fixed radius and inclination; several make a shell with gaps | S (bounce chain) | `incline`, `count` | P1 |
| Hull Scuttler | Walks a hull-plate seam loop including walls and ceilings (magnetic); never leaves its seam | S when upright; shock when inverted | `loop path` | P1 |
| Pulse Pylon | Stationary; emits an expanding ring on a beat that you jump; ring radius capped | X; hit base to skip one beat | `beat`, `maxRadius` | P1 |
| Shuttlebug | Flies a closed route, docks at marked ports for `pause`, opens its top as a platform only while docked | X; rideable | `ports` | P1 |
| Laser Skimmer | Slides along a rail with a vertical beam between it and its twin on a parallel rail | X; hit either twin to cut beam for 3 s | `beamLen` | P1 |
| Gyro Sentinel | Rotates in place sweeping two opposite shield arcs; touch only through the gaps | H through gap | `arc`, `rpm` | P1 |
| Comet Train | Chain of 3 to 8 ice chunks following a long elliptical path; ride the chunks, the head burns | X head; chunks are platforms | `cars`, `ellipse` | P1 |
| Airlock Lurker | Sits in a doorway; lunges exactly when the door cycles (door period is its clock) | S after lunge | `door ref` | P2 |
| Mag Hopper | Hops between metal plates only, in a numbered sequence; non-metal floor is safe from it | S | `sequence` | P2 |
| Drift Jelly | Swims a fixed lap inside a water blob; stings; exits and re-enters if the blob moves on a path | H | `lap` | P1 |
| Solar Moth | Follows the lit side of a rotating ring station: always opposite the shadow | S | `offset` | P3 |
| Sweepbot | Cleans a floor in boustrophedon rows inside its territory; pushes props and you off edges | X; pushable into pits | `rowGap` | P2 |

Reactive: **Tether Leech** (latches a cable between you and an anchor: you swing; cut it; P2), **Gravity Imp** (flips local gravity for 4 s when it claps; telegraphed; P1 if gravity hook lands), **Vac Mite** (opens a breach decal that pulls props and O2 until patched with Freeze Foam; P2), **Echo Trooper** (replays your last 3 s of movement as a hostile hologram; P3).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Vanguard Walker (existing) | Keep; add cockpit climb using ladders | P1 |
| Miniboss | Warden Halo | A Gyro Sentinel scaled up inside a ring station: run the ring against its sweep to three consoles | P1 |
| Boss | Admiral Quasar (existing) | Add a planetoid-hopping middle phase | P1 |
| Boss | The Hollow Moon | A planetoid boss: you run round its surface under its own gravity, pound three craters while Orbitkin shells tighten; final core opened from inside a water blob | P1 |
| (existing boss-tagged) | Twin Tugs | Reclassify as miniboss | |

### 2.4 Mechanisms (+24)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Planetoid Core | Sig | Gravity field: inside `radius`, down points to the core (sphere), an axis (cylinder: walk round a tube) or a plane (flip). Camera up-vector follows. Works on any terrain inside | `shape`, `radius`, `strength`, `falloff`, `priority` | P1 |
| Zero-G Zone | Sig | No gravity: you drift, push off surfaces (jump = kick-off along the surface normal), air-dash to steer | `drag`, `dashCount` | P1 |
| Water Blob skin | Sig | Star look for `water_blob`/`water_tube`: starfield refraction; blobs carry momentum when you leap out; blobs on `$motion` | via water props | P1 |
| Tether Post | Sig | Fire or grab a cable: swing round it in an orbit, release to fling; in zero-g it is your steering | `length`, `reel` | P1 |
| Gravity Flip Plate | Sig | Stepping on it flips gravity for everything in its volume until the next plate (ceilings become floors) | `volume`, `channel` | P1 |
| O2 system: Breach, Patch Panel, Air Tank Rack | Sig | Rooms have air unless breached; breaches (rule-triggerable) drain a room timer; patch to restore; makes the oxygen meter a level mechanic, not a tax | `room group`, `leak rate` | P2 |
| Rotating Drum Corridor | | Tunnel that rotates round its axis; with a cylinder gravity core you walk its inside | `rpm` | P1 |
| Power Conduit + Fuse Cell | | Carry a fuse cell between sockets to move power between channels (one cell, many doors: a routing puzzle) | `channel` per socket | P1 |
| Conveyor Belt (hull) | | Belts incl. wall and ceiling variants for magnetic boots | `speed`, `dir` | P1 |
| Mag Strip | | Metal path: Grav Boots stick; carried metal props snap to it and ride | | P2 |
| Blast Door Sequence | | Row of doors that open in a travelling wave | `count`, `wave` | P2 |
| Thruster Platform | | Platform that only moves while you shoot or pound its thruster; coasts in zero-g | `thrust`, `drag` | P1 |
| Slingshot Star | | Enter orbit round a small star, release with timing to launch along a preview arc | `power`, `orbits` | P1 |
| Solar Panel Switch | | On while a light beam or the sun side hits it; pairs with rotating stations | `channel` | P2 |
| Cargo Claw | | Overhead claw on a path that grabs a prop or you at node A and drops at node B | path, `grab: prop/player/both` | P2 |
| Hologrid Floor | | Tiles that exist in a marching pattern (rows, checker, snake) on a beat | `pattern`, `beat` | P1 |
| Decompression Door | | Opens to space: everything is pulled toward it for `time`; hold a rail (hang) to survive | `time`, `force` | P3 |
| Meteor Catcher | | Dish that redirects falling meteors (debris_field) toward a target | `aim` | P3 |
| Cryo Vent | | Freezes water blobs solid for N s (walkable ice ball) | `time` | P2 |
| Teleport Pad Network | | Named pads; choose destination by stepping on coloured tiles | `net` | P2 |
| Scanner Arch | | Passes only if you carry / do not carry an item tag; else alarm channel | `tag` | P3 |
| Docking Clamp | | Holds a craft or moving platform until signalled; aligns boarding | `channel` | P2 |
| Star Chart Table | | Maker-defined constellation puzzle: rotate dishes to link stars | `solution` | P3 |
| Launch Tube | | Fires you along a path as a streak (fast travel inside a level, camera on rail) | path | P2 |

### 2.5 Terrain and decor (+45)
Station: hull slope 15/30/45, hull inner/outer corners, ring segment (1/8 torus walkway), window dome, truss beam/corner/cross, vent floor, grated floor (see-through), bulkhead arch, tube corridor straight/bend/junction, hangar bay frame, antenna farm, cable bundle (ribbon), server wall, hydroponic bed, bunk pod, mess table, observation blister. Void: planetoid kits in 5 skins (dust, ice, moss, crystal, magma) each as sphere, half-sphere, peanut and ring; asteroid chunk x4, crystal arch, crater bowl, ice spike, moon arch, regolith dune, comet tail deco, nebula backdrop card x3, dead satellite, ringed gas giant backdrop, starlight tree, glow lichen, alien egg pod, monolith.

### 2.6 Items (+12)
Fuse Cell (carry, powers sockets; P1), Tether Spool (gives 3 free tethers anywhere; P1), Mag Clamp (stick any carried prop to a wall as a step; P2), Air Bubble (portable 20 s O2 dome; P2), Gravity Marble (throw: 4 s mini gravity well that bends projectiles and pulls coins; P1), Patch Foam (seals breaches, also freezes a blob for 2 s; P2), Star Compass (points at nearest uncollected star-chip group; P2), Thruster Pack fuel (zero-g dash refills; P1), Beacon (place: personal respawn; P2), Specimen Jar (bug-catching in space; P2), Black Box (story collectible with holo message; P3), Squadron Wings (medal; P1).

### 2.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Moon Buggy "Pogo-6" | buggy (kart-legal) | Low-g suspension: long floaty jumps, air pitch control | P1 |
| Hull Racer | drift kart | Mag wheels: holds any ribbon at any roll (anti-grav) | P1 |
| Orbital Pod (class-unique) | rocket, Newtonian | Thrust and rotate only, no drag: momentum piloting, docking challenges | P1 |
| Tug "Pollux Jr." | hover | Tractor-tows props and trailers of platforms | P2 |
| Star Whale (existing) | airship | Make it path-capable with a walkable back | P2 |
| EVA Scooter | sled/board in zero-g | Hand-held thruster, good for blob-to-blob | P3 |
Existing dart_fighter/nova_lancer should diverge: lancer gets boost-and-brake energy management, fighter gets barrel-roll dodge.

Track pieces (8): anti-grav ribbon twist, ring-station loop (drive the inside), airlock gate pair (alternating open lanes), low-g jump crater, comet-tail boost lane (moving), glass tube straight, mag-wall ride (90 degree bank), meteor chicane (rocks land on a fixed schedule). **Kart track: "Ringside Run"**: starts in a hangar, corkscrews onto the outside of a station ring, low-g crater jumps on a moon, back through a launch tube.

### 2.8 Kits
- **Battle (type Astral)**: Blipling > Saucerel > Mothership (drone summon line); Pebblet > Rockhound > Meteorox (recoil hitters); Nebbit > Nebulon > Stormveil (field effects: low gravity); Gravijel (trap, pull); Chronokit (once-per-battle rewind ability); Whalet (huge HP support). 12.
- **Legend cards**: Admiral Quasar, The Hollow Moon, Warden Halo, Star Whale Matriarch, Chrono Cadet Zero, The Squadron Ace.
- **Furniture "Bunkdeck"**: bunk pod*, porthole window*, holo-table*, swivel chair*, locker*, food dispenser*, hydroponic planter, star projector*, zero-g lamp, control console*, cargo crate table, airlock door frame, grav-rug, model rocket, trophy shelf, sleeping bag, treadmill*, comms radio*, floating fishbowl, wall decal set.
- **Fish** (in water blobs): Glimmer Guppy, Vacuum Eel, Comet Koi, Abyssal Lantern (rare, moving blobs only). **Bugs**: Dust Mite, Static Moth, Crystal Weevil, Aurora Dragonfly (rare, lit side of planetoids).
- **Townsfolk (6)**: Mechanic Wrenna (existing role), Cadet Pip, Quartermaster Odo, Dr. Lumen (astro-botanist), Captain Vey, Scrap the salvage bot. **Quest chain "Dead Reckoning"**: (1) Wrenna: restore hangar power with fuse cells; (2) Odo: recover three cargo pods using the Tug; (3) Lumen: catch a Glimmer Guppy from a drifting blob; (4) Pip's flight exam: Orbital Pod docking course; (5) Vey: board the derelict (O2 breach rooms) for the Black Box; (6) coordinates lead to the Hollow Moon; reward Hull Racer and a legend card.
- **Power suits**: **Magnet Suit** (walk on any metal wall/ceiling, pull metal props and coins), **Comet Suit** (charged air-dash that passes through enemies and freezes water blobs you exit).
- **Music**: heroic synth-brass fanfare over arpeggiated pads, 124 BPM; zero-g and blob sections drop drums and add a slow chorus pad; station interiors add a ticking sequencer.

### 2.9 Showcase levels
1. **Tight course: "Hull Breach Dash"**: station exterior: Laser Skimmers, Hologrid floors, Gyro Sentinels, a rotating drum; 2.5 minutes.
2. **Open explore: "The Pebble Belt"**: nine planetoids with own gravity, tethers and slingshot stars between them, a star on each, Star Whale taxi.
3. **Signature: "Dewdrop Nebula"**: zero-g water blobs on paths: leap blob to blob, Drift Jellies inside, Cryo Vents freeze stepping stones, Comet Train finale.

---

## 3. Emberhold (realm)

### 3.1 Audit
Folder `src/franchises/realm/` (2,633 lines). 170 defs, the largest, but 58 are gear (39 weapons, 18 projectiles) and 17 spells.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 28 | castle block/wall/tower/stairs/gate, village props, one crystal cave wall. |
| Enemies | 17 + 2 bosses | Strong damage-type identity (pierce/blunt/fire immunities), no minibosses. |
| Mechanisms | 17 | 4 are the same font in four elements; rest are portcullis, drawbridge, traps. One key (`realm_castle_key`), no dungeon logic. |
| Rides | 7 mounts + 3 fliers | Mounts differ mainly by attack verb. |
| Gear | 39 weapons | Many swords differ only by stats (short/long/great/claymore/falchion/scimitar). |

Thin or samey: it is an armoury with a small castle attached. The world a player expects (dungeons with keys, locked doors and a big key; sieges with walls that fall; a village that reacts) is absent. Mechanisms cannot express a dungeon room ("defeat all, door opens, chest appears") without the rules system, and no part is styled for it.

### 3.2 Identity
**Dungeons and sieges.** Indoors: key-and-door logic, room clears, pushable blocks, torches, secret walls, a dungeon map. Outdoors: siege engines you operate and that operate against you on schedules, walls that break, banners to capture. The forge/imbue system is the item backbone: elements open element locks.

### 3.3 Enemies (+19; target 38, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Halberd Sentry | Paces a corridor; halberd sweeps a half-circle at each turn-around | S from behind; X from front | `sweepArc` | P1 |
| Rampart Marcher | Squad marching the battlement loop in step; shields up in step, down on the fourth beat | H on the down beat | `count`, `beat` | P1 |
| Blade Trap Knight | Armour on a floor groove: slides the groove end to end when you cross its line (deterministic trigger, fixed speed) | X | `groove path`, `speed` | P1 |
| Chain Mauler | Chained ball circling a post; chain length pulses long-short on a period | X ball; post H x3 | `minLen`, `maxLen` | P1 |
| Torch Wisp | Flame hopping torch to torch along a sconce sequence, lighting each and dousing the last | H with frost only | `sequence` | P1 |
| Gargoyle Spouter | Fixed; breathes fire/water in a rotating 90 degree step each beat | X; blunt cracks | `steps`, `element` | P1 |
| Portcullis Rat Pack | Rats streaming from grate A to grate B in waves of N every period | S each | `wave`, `interval` | P2 |
| Drawbridge Troll | Raises and lowers the bridge he sits on to a fixed rhythm; stomp his head while it is down to lock it down | S when down | `up`, `down` | P1 |
| Pendulum Monk | Rides a swinging censer; the smoke trail is the hazard and lingers one swing | H | `arc`, `linger` | P2 |
| Tapestry Moth | Flies a square route along walls, pausing on each tapestry; reveals a secret behind the one it rests on longest | S | `route` | P3 |
| Battering Crew | Four goblins carrying a ram along a path; anything in front is shoved; ride the ram | H any carrier stalls them 2 s | `shove` | P1 |
| Wheel Skeleton | Skeleton in a rolling cage wheel following slopes and a set lap | X; blunt at rest nodes | `lap` | P2 |

Reactive: **Key Goblin** (grabs a dropped key and runs a fixed escape route to a hole: head him off; P1), **Mage Apprentice** (swaps places with a marked statue each cast; P2), **Shield Wall Trio** (advance as one line, only flanking breaks them; P2), **Siege Sapper** (plants a bomb on the nearest breakable wall then flees: defend or exploit; P1).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Gatewarden Brannoc | Fought on a drawbridge he raises under you; lure his mace into the winch chains (two) | P1 |
| Miniboss | The Vault Mimic | A treasure room where one of N chests is him; wrong chests spawn rats; he relocates on a fixed shuffle you can read | P1 |
| Boss | Ser Cinder (existing) | Add a joust phase on rails (mount vs mount) | P1 |
| Boss | Wyrm Emberjaw (existing) | Add ballista phase: operate castle ballistae between breath lanes | P1 |
| Boss (third, P2) | The Siege of Castle Grimgate | Set-piece boss made of parts: three wall sections with health, catapult schedule, tower climb to cut the banner | P2 |

### 3.4 Mechanisms (+24)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Dungeon Door set | Sig | Small-key door, boss-key door, shutter door (closes behind you until room clear), bombable wall, one-way door. All pre-wired to rule defaults | `lock`, `room group` | P1 |
| Room Seal | Sig | Volume that defines a dungeon room: on enter shut doors, on `defeatedAll` open and fire channel/chest appear. One-drop room-clear logic | `group`, `reward`, `channel` | P1 |
| Key Ring items | Sig | Small key, boss key, element keys (ember, frost, storm, bloom) matching element locks opened by imbued weapons | `count shown on HUD` | P1 |
| Push Block + Floor Rail | Sig | Pushable/pullable block, slides until stopped on ice rails; socket plates | `weight`, `rail` | P1 |
| Siege Engines (operable and scheduled) | Sig | Trebuchet (aim, long arc, breaks walls), Siege Tower (rolls along a path, drops a ramp), Battering Ram (push with mount or crew), Boiling Cauldron (tip on timer/channel) | `schedule`, `target`, `team` | P1 |
| Breakable Fortifications | Sig | Wall, gate, palisade, tower top with hit points and staged damage meshes; emits `broken` | `hp`, `weakTo` | P1 |
| Capture Banner | | Stand to raise; flips a zone's team (spawners, turrets, doors) | `time`, `zone` | P1 |
| Torch Sconce Sequence | | Light in order within a time limit; any fire source counts | `order`, `window` | P1 |
| Eye Switch | | Hit with a projectile only; closes when looked at up close | `channel` | P2 |
| Crystal Switch | | Hit to toggle orange/blue pillars level-wide (two-state blocks) | `state` | P1 |
| Rotating Room | | Whole chamber (group) rotates 90 degrees on a signal; doors re-align | `group`, `axis` | P2 |
| Lift Cage + Winch | | Crank winch (run circles or hit) to raise a cage/portcullis; ratchets down slowly | `rate`, `fall` | P2 |
| Murder Hole Row | | Ceiling slots dropping stones in a wave pattern | `wave` | P2 |
| Rolling Portcullis Gauntlet | | Three gates rising/falling in phased sequence | `phase` | P2 |
| Secret Wall | | Looks solid; hollow knock sound on hit, opens to bombs or a pulled book/torch | `opensTo` | P1 |
| Mirror Shield Pedestal | | Reflects light/spell beams 90 degrees; rotate to route to an Eye Switch | | P2 |
| Rune Bridge | | Segments appear in the order runes are struck | `order` | P2 |
| Statue Pressure Puzzle | | Statues to drag onto plates; statues can be Mage Apprentice swap targets | | P2 |
| Moat Sluice | | Raises/lowers a named water volume (`waterLevel` action) | `water`, `levels` | P1 |
| Arrow Slit Volley | | Wall firing a volley on a fixed cadence across a courtyard; shield-carry or cover | `cadence` | P2 |
| Throne Lever | | Sit to trigger; used for story beats and secret stairs | `channel` | P3 |
| Tournament Tilt Rail | | Joust lane: two mounts on rails, lance timing minigame | `rounds` | P2 |
| Dungeon Map and Compass chests | | Reveal room layout / chest markers on the map screen | | P2 |
| Font merge | | Replace the four element fonts with one **Element Font** (`element` prop) | | P1 |

### 3.5 Terrain and decor (+42)
Castle exterior: curtain wall straight/corner/T, wall-walk with crenels, gatehouse, barbican, round and square tower kits (base, mid, top, spiral stair core), buttress, moat bank, palisade, scaffold. Dungeon interior: dungeon floor (3 tile patterns), wall, pillar, vaulted arch, barred cell, pit edge, stair down, sewer channel, torch wall, rubble pile, cracked wall deco. Great hall: long table, hearth, chandelier (swingable, `climb:'rope'`), stained window, royal carpet ribbon, armour stand, bookshelf. Village and wilds: timber house x3, mill, smithy, stable, cart, signboard, hay cart, standing stones, fairy ring, cliff face, cave mouth, crystal grotto arch/floor, ruined arch, graveyard cross, wizard tower top.

### 3.6 Items (+12)
Small Key, Boss Key, Element Key x4 (P1); Bomb Flower satchel (5 bombs; P1); Lantern Oil (lights dark dungeon rooms for 60 s; P2); Grapple Arrow (bow makes a rope line to wooden targets; P1); Ward Charm (blocks one curse/hex; P2); Royal Writ (opens guard doors without a fight: stealth route token; P3); Horn of Rally (summons 3 allied squires for 20 s: siege pushes; P2); Dungeon Map / Compass (P2); Phoenix Feather (one revive in place; P2); Coin Purse upgrades (P3); Crown Shard (5 per level, world collectible; P1).
Gear cleanup (P2): collapse stat-only swords into 4 archetypes (fast, balanced, heavy, reach) each with a unique charged move; freed ids become skins.

### 3.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Tourney Chariot | drift kart | Heavy, top speed high, lance bump on drift release | P1 |
| Siege Tower (class-unique) | walker/tank on path or free | Slow rolling tower: you ride the top platform, it lowers a ramp on walls; cannot turn fast | P1 |
| Royal Cart (existing) | buggy | Add passenger seats for escort quests | P2 |
| Dragonling (existing) | helicopter | Give fire breath that lights torches/braziers | P1 |
| Trebuchet Wagon | tank (turret) | Drive, deploy, lob | P2 |
| Barrel Raft | boat | Moat and sewer travel, low headroom | P3 |

Track pieces (8): drawbridge jump (timed open), portcullis gate row, castle wall-walk straight (narrow, crenel gaps), spiral tower climb (inside), throne hall straight (carpet boost), courtyard roundabout with well, moat tunnel (underwater), tilt-yard chicane (jousting dummies swing). **Kart track: "Grimgate Gauntlet"**: village lane, drawbridge, up the tower spiral, along the wall-walk, down through the dungeon to the moat tunnel.

### 3.8 Kits
- **Battle (type Valor)**: Squirelet > Bucklet > Paladrake (guard and counter line); Gobsnip > Gobbard > Warchief (ally-buff "banner" moves); Emberwhelp > Cinderdrake > Emberjaw (charge-up breath); Bogmass (split: survives once at half HP as two hits); Hexling (status curses); Gargoyl (stone form: immune but cannot act, timed). 12.
- **Legend cards**: Ser Cinder, Wyrm Emberjaw, Gatewarden Brannoc, The Vault Mimic, The Ember Crown, Smith Hale's Masterwork.
- **Furniture "Keep"**: four-poster bed*, throne*, round table, bench, hearth* (lightable), suit of armour* (salutes), weapon rack* (displays your gear), tapestry x2, chandelier*, treasure chest* (storage), banner stand, candelabra*, bookshelf, alchemy desk*, barrel, stained window, wolf rug, harp*, portcullis divider*.
- **Fish**: Moat Perch, Armoured Pike, Torchfin, Crown Carp (rare, castle moats at dusk). **Bugs**: Forge Firefly, Stag Knight Beetle, Tapestry Moth, Crystal Cicada (rare, grottos).
- **Townsfolk (6)**: Smith Hale (existing role), Wizard Quillon, Squire Bram, Innkeeper Maud, Bard Lirra, Queen Isolde. **Quest chain "The Ember Crown"** (reuses the existing showcase name): (1) Bram's lost practice sword in the cellar (first dungeon room, small key); (2) Hale needs ember ore: forge an ember key; (3) Quillon: light the four tower sconces in order; (4) Maud's cellar is the secret way into the dungeon (bombable wall, boss key, Vault Mimic); (5) defend the gate in a siege (Sapper, siege tower schedule); (6) Isolde sends you to Emberjaw with the ballistae; reward Tourney Chariot.
- **Power suits**: **Knight Suit** (shield-block on crouch reflects projectiles, heavy: sinks and walks moat floors, breaks cracked floors by pound), **Mage Robe** (double-jump is a short blink through bars and grates; holds one extra spell charge).
- **Music**: modal (dorian) lute-and-recorder theme, 96 BPM, hand drum; dungeon layer swaps to low strings and dulcimer; siege layer adds snare rolls and brass stabs.

### 3.9 Showcase levels
1. **Tight course: "The Rampart Run"**: one lap of castle walls: Rampart Marchers, Chain Maulers, portcullis gauntlet, arrow volleys; medal times.
2. **Open explore: "Emberhold Town and Keep"**: village hub, castle with 9 rooms, grotto; crown shards, the quest chain.
3. **Signature: "The Sunken Dungeon"**: 12-room key dungeon: Room Seals, push blocks, crystal switch, moat sluice at three water levels, boss key, Vault Mimic. Second signature alt: "Siege of Grimgate".

---

## 4. Brinebeard Bay (tide)

### 4.1 Audit
Folder `src/franchises/tide/` (2,349 lines). 147 defs.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 27 | beach, dock, ship deck/hull/mast pieces, reef block, coral fan, kelp. All above-water. |
| Enemies | 21 + 1 (tentacle) + 2 bosses | Good variety of tricks (gull steals carried item, siren shell pull, coral golem tied to tide). Only hammerhead and eel are true water foes. |
| Mechanisms | 22 | tide_riser + moon_dial + tidal_mill is a real system. Rest: cannons, planks, capstan. |
| Rides | 9 mounts + 2 craft | Most rides of any world, but six are "boat with one attack". |

Thin or samey: the sea is a surface, not a place: nothing to do underwater (no terrain, hazards, air, treasure loop). `tide_ship_wheel_deck` is the only moving ship and it is one fixed slab. There is one tide gimmick and it is level-wide in feel.

### 4.2 Identity
**Above, on and below the water.** Three stacked layers every level can use: ships as moving levels (decks on paths, boarding, rigging), the tide as a clock that re-shapes the level, and full underwater play (currents, air, caves, pressure doors, sunken wrecks).

### 4.3 Enemies (+20; target 44, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Shoal Wheel | Ring of small fish circling a point underwater; gap count set; optional figure-eight | X; scatter 3 s with any splash | `count`, `gaps` | P1 |
| Reef Patrol Ray | Glides a closed path; its back is a platform, its tail a hazard | X; rideable | `tailLen` | P1 |
| Clam Row | Clams opening and shutting in a phased wave; open clam = spring, shutting clam bites | X | `wave`, `open`, `shut` | P1 |
| Tide Crab March | Crabs that walk only on wet sand: their path extends and retreats with the tide level | S | `band` | P1 |
| Bobber Mine | Chained mine bobbing vertically; chain length sets depth range | X; H at range detonates | `range`, `period` | P1 |
| Rigging Monkey | Climbs a fixed circuit of ropes and nets; throws nothing; blocks the rope | S; knock off by shaking rope | `circuit` | P1 |
| Moray Gate | Eel popping from a wall hole across a corridor on a beat; pairs make a gauntlet | X | `reach`, `beat` | P1 |
| Deck Swabber | Mops a deck in lanes leaving a slippery wet strip that dries in N s | S | `lanes`, `dry` | P2 |
| Lantern Angler | Swims a slow lap in dark water; its light reveals hidden platforms near it | H | `lightRadius` | P2 |
| Sea Urchin Roller | Rolls down slopes with the tide outflow and back with inflow | X | linked `tide` | P2 |
| Pelican Ferry | Flies dock to dock on a timetable; ride in its beak; dunks into water at marked nodes | X; rideable | `timetable` | P2 |
| Cannon Crew | Three-man crew firing a deck cannon on a strict load-aim-fire cycle; visible fuse | S any crewman delays one cycle | `cycle` | P1 |

Reactive: **Boarder** (swings from an enemy ship deck to yours when decks pass within range; P1), **Anchor Ghost** (drops the anchor of any moving ship, stopping its path until hauled; P2), **Inkcap Octo** (inks a water volume dark for 8 s, hiding currents; P2), **Mermaid's Purse** (egg case that tethers you underwater, burning air; cut it; P3).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Kraken Tentacle cluster (existing) | Keep as standalone miniboss set | P1 |
| Miniboss | Bosun Barnaby "Two-Anchors" | Fought across two ships sailing parallel paths; he leaps between; cut his anchor chain on each deck | P1 |
| Boss | Captain Brine Bess (existing) | Add rigging phase: duel on the yards (rope and net climbing) | P1 |
| Boss | Maelstrom Kraken (existing) | Add an underwater eye phase inside the whirl | P1 |
| Boss (P2) | The Drowned Dreadnought | Ghost ship boss as a moving level: three decks, each a cannon-timing course, hull breached from underwater | P2 |

### 4.4 Mechanisms (+24)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Ship Kit on a path | Sig | Modular hull bow/mid/stern, decks, masts as one named group that sails a `path_track`, bobbing and rolling on the sea surface; carries everything aboard | `track`, `speed`, `roll`, `stops` | P1 |
| Rigging set | Sig | Rope ladder, ratlines (net), yard-arm (bars), stay line (zip), crow's nest; all climb flags | lengths | P1 |
| Boarding Hook and Plank | Sig | Auto-links two ships within range for N s (walkable plank), emits `boarded` | `range`, `hold` | P1 |
| Tide Clock | Sig | Level-wide or per-volume tide schedule with named states (low/mid/high/spring); every tide part reads it; rule trigger `tideIs` | `states`, `period`, `manual` | P1 |
| Current Stream | Sig | Underwater/surface flow lanes on a path; rideable jet streams; can reverse with tide | path, `speed`, `tideLinked` | P1 |
| Air Supply set | Sig | Air bubble vent, air-pocket cave ceiling, giant clam bubble; makes long dives designable | `interval` | P1 |
| Pressure Door + Flood Chamber | | Airlock for sunken rooms: flood or drain a chamber to pass; drained rooms are walkable | `water`, `time` | P1 |
| Sunken Bell | | Ring underwater: reveals hidden chests in radius; wakes sleeping fish foes | `radius` | P2 |
| Float Barrel Chain | | Barrels that rise with water level as stepping stones; chain length limits rise | `chain` | P1 |
| Sluice and Canal Lock | | Two gates and a basin: raise your boat between levels | `levels` | P2 |
| Harpoon Winch | | Fire at a ring: tows a raft or floats; underwater it tows you fast | `reel` | P2 |
| Broadside Battery | | Row of deck cannons firing in a rolling wave; aim follows ship heading | `wave` | P1 |
| Kelp Elevator | | Kelp stalk that carries you up while you hold it (climb:'pole' moving) | `height` | P2 |
| Giant Clam Vault | | Opens only at low tide; holds a pearl/key; snaps shut at mid | `opensAt` | P1 |
| Wave Machine | | Sends a travelling swell across a sea volume: lifts floats, pushes swimmers, surfable | `height`, `interval`, `dir` | P1 |
| Whale Spout | | Timed geyser on a path-moving whale back | | P3 |
| Treasure Map Table | | Assemble map pieces: reveals X marks (dig spots appear via rules) | `pieces` | P2 |
| Signal Flags | | Hoist a flag code: sequence puzzle that ships respond to (stop, go, turn) | `code` | P2 |
| Smuggler's Hatch | | Trapdoor between deck and hold; one-way from below when battened | | P3 |
| Sinking Wreck | | Platform group that sinks on a timer after being stepped on; refloats at low tide | `sinkTime` | P2 |
| Coral Gate | | Grows shut over time; cut it or bring a parrotfish (Bug Jar style) | `regrow` | P3 |
| Lighthouse Beam | | Rotating light: stuns ghost foes, reveals fog-hidden rocks, steers ghost ships | `rpm` | P2 |
| Net Trap / Cargo Net Lift | | Crane net that hauls props or you between dock and deck on a path | | P2 |
| Bilge Pump | | Hold to pump: lowers water in a hold room; stops when released | `rate` | P2 |

### 4.5 Terrain and decor (+48)
Underwater: seabed sand floor, seabed slope, trench wall, coral shelf x4, coral arch, brain-coral dome, tube sponge pillars, kelp forest (climbable variant), sea cave tunnel straight/bend/junction, air-pocket dome, sunken hull halves, broken mast bridge, anchor chain (climb), amphora pile, sunken statue, vent chimney, pearl bed, glow anemone. Ship kit: bow, stern castle, mid hull (2 lengths), gun deck, hold, great cabin, bowsprit, yards, sails set/furled, gratings, capstan deck, ship's boat on davits. Port: stilt house x3, fish market, crane, warehouse, sea wall, breakwater, jetty T, lighthouse rock, shanty stairs, cliff path, lagoon rim, sandbar, tidal flat (wet/dry look by tide), mangrove root arch, palm bend, hammock, lobster pots.

### 4.6 Items (+12)
Air Bladder (refill air once; P1), Diving Weights (sink and walk the bottom, toggle; P1), Spyglass marks (tag far collectibles on HUD; P2), Sea Biscuit (heal; P1), Pearl (currency, from clams at low tide; P1), Map Piece set (P1), Conch Horn (summons the Pelican Ferry or your ship to the nearest stop; P2), Fishing Rod (opens fishing anywhere here; P1), Bottle Imp (message collectible; P3), Powder Charge (place on cracked hull/reef; P2), Lucky Doubloon (reroll a chest; P3), Captain's Ticket (world collectible; P1).

### 4.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Barrel Buggy | drift kart (amphibious) | Floats and paddles at half speed, so water is a slow shortcut, not a wall | P1 |
| Brig "Saucy Gull" (class-unique) | crewed ship | A drivable Ship Kit: steer, set sail speed in 3 steps, fire broadsides left/right; walk the deck while it coasts | P1 |
| Bathy-Bulb (existing) | submarine | Add ballast depth hold and a claw for sunken chests | P1 |
| Jet Skiff (existing) | jetski | Wave-jump tricks off Wave Machine swells | P2 |
| Manta Glide | glider (underwater and air) | Breach from water into a glide and back | P2 |
| Rowboat (existing) | boat | Keep as the slow, exact option | |
Prune overlap: merge cannon_raft into rowboat variant; wave_dancer and skipjack become one mount with two skins.

Track pieces (8): pier boardwalk straight (gaps at low tide become ramps), ship-deck jump (two moving decks), sandbar S-curve (covered at high tide: alternate route), sea-cave tunnel with tide-height ceiling, open seabed lane (slow drag, air boosts), cannon launch barrel, whirlpool banked bowl, shipwreck corkscrew. **Kart track: "Low Tide Lap"**: three laps where the Tide Clock changes the route each lap (beach line, then piers, then the cave).

### 4.8 Kits
- **Battle (type Brine)**: Pinchling > Clawdeck > Admiral Crust (armour up line); Guppo > Skipjet > Wavelancer (speed, hit-and-switch); Inklet > Inkwell > Krakling (accuracy drops, bind); Barnaclad (sticks to foe: damage over time); Sirenelle (lure: forces switch); Puffbomb (self-destruct with benefit). 12.
- **Legend cards**: Captain Brine Bess, Maelstrom Kraken, Bosun Two-Anchors, The Drowned Dreadnought, The Moon Dial, The Saucy Gull.
- **Furniture "Captain's Cabin"**: hammock*, sea chest* (storage), chart table*, ship's wheel* (spins), porthole*, lantern*, barrel stool, cider cask, anchor ornament, net wall hanging, ship in a bottle, parrot perch* (parrot talks), spyglass stand*, rope rug, figurehead, fish tank* (displays caught fish), cannon planter, tide clock* (shows real level tide), shell lamp, plank shelf.
- **Fish** (tide gets 6 as the fishing home): Sand Dab, Stripe Snapper, Lantern Jack (night), Coral Trumpet, Ghost Marlin (rare, from moving ships only), Old Barnacle Boot (junk, counts). **Bugs**: Sand Hopper, Hermit Scuttler, Tide Skater, Pearl Scarab (rare, low tide flats).
- **Townsfolk (6)**: Captain Marlow (existing role), Fishmonger Dabs, Shipwright Odessa, Lighthouse Keeper Finn, Diver Coralie, Parrot "Bosun Crackers". **Quest chain "The Moon Pearl"**: (1) Dabs: catch a Stripe Snapper (fishing tutorial); (2) Odessa: gather 4 hull planks from the wreck at low tide; (3) Finn: relight the lighthouse (rigging climb, beam puzzle); (4) Coralie: first dive: air vents to the Giant Clam Vault for map piece 3; (5) sail the Saucy Gull along the map route, repel Boarders; (6) dive under the Maelstrom for the Moon Pearl; reward the brig as a persistent hub ride.
- **Power suits**: **Diver Suit** (unlimited air, walk on the bottom, pressure doors open by hand, slow on land), **Gull Suit** (flap-glide with three flaps, dive-bomb pound, snatch items in flight).
- **Music**: 6/8 sea-shanty feel: concertina, fiddle, bodhran, 104 BPM; underwater applies a low-pass and swaps lead to marimba and whale-song pad; ship combat adds snare and brass.

### 4.9 Showcase levels
1. **Tight course: "Rigging Race"**: three ships sailing in line: climb, zip and swing mast to mast past Rigging Monkeys and Cannon Crews.
2. **Open explore: "Brinebeard Lagoon"**: port town, lagoon, reef, sea caves and a wreck; Tide Clock opens different areas; sail, dive and dig for 8 tickets.
3. **Signature: "Twenty Fathoms"**: a full underwater level: currents, air planning, Moray gates, Shoal Wheels, pressure-door wreck, dark trench with Lantern Anglers.

---

## 5. Brasswater Gulch (gulch)

### 5.1 Audit
Folder `src/franchises/gulch/` (2,360 lines). 128 defs.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 28 | 6 are rail pieces (straight, curve, slope, trestle, switch, bumper); mesa block/pillar/ramp; town fronts. |
| Enemies | 16 + 2 bosses | Characterful; `minecart_bandit` is the only rail foe; 24 `Math.random` calls. |
| Mechanisms | 20 | Steam pressure network (boiler, valve, pipe, piston, whistle, turret) is the best systemic set in the game. TNT plunger/crate. |
| Rides | 2 rail carts, 2 fliers, 4 mounts | Rail riding works (`rails.js` RailNet, hop between ends within 0.8 m). |

Thin or samey: six rail pieces cannot make a network (no crossing, loop, lift hill, station logic, long curves); there is no train, only single carts; the steam system has no puzzle goal parts (nothing consumes pressure in interesting amounts); the town is facades with no interiors; no mine interior terrain.

### 5.2 Identity
**Rails and steam.** A full railway toolkit (ribbon track, junctions, signals, trains with walkable cars on timetables) plus the steam-pressure network grown into a resource puzzle. Town above, mine below.

### 5.3 Enemies (+20; target 38, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Handcar Pumpers | Two bots pumping a handcar along rails end to end; reverse at bumpers | S either; car keeps rolling one length | `speed` | P1 |
| Piston Stomper | Bot whose legs are pistons: steps a fixed grid route, each footfall a small shockwave | X; S head between steps | `route`, `step` | P1 |
| Swing-Door Bouncer | Stands in saloon doors; doors swing out on a beat and knock you back | X; pass on the in-swing | `beat` | P1 |
| Ore Cart Convoy | Loaded carts rolling a mine loop; some carry spikes (ore), some are empty (rideable) | X | `pattern` e.g. O-E-E-O | P1 |
| Gear Crawler | Rides the rim of any rotating cog: effectively orbits at cog speed; switch cogs at mesh points | S | `cog ref` | P1 |
| Tumble Regiment | Tumbleweeds blown along wind lanes in ranks with fixed gaps | X; fire burns | `rank`, `gap` | P1 |
| Steam Vent Gopher | Pops from vents in sequence, each pop a scalding puff | S when up | `order` | P1 |
| Crane Claw Buzzard | Circles a derrick; drops at set compass points to grab; carries you to its nest node | S on drop | `points` | P2 |
| Lamp Lighter | Walks the boardwalk lighting lamps at dusk in order; lit lamps reveal you to sharpshooters | S | `route` | P3 |
| Dynamite Mule | Plods a path carrying lit bundles that fall off every N metres and blow after a fuse | H mule (drops all) | `drop`, `fuse` | P2 |
| Clockwork Posse | Riders circling a wagon or a marked ring at gallop; lasso reach on the outside only | H | `radius`, `count` | P2 |
| Signal Flagman | Stands at a junction and throws the switch on a fixed timetable (alters your rail route) | S locks the switch | `timetable` | P1 |

Reactive: **Train Robber** (boards any train car from horseback, uncouples cars; P1), **Card Sharp** (throws three cards: only one is real, pattern rotates; P3), **Claim Jumper** (steals ore from your cart and runs to a mine exit; P2), **Boiler Imp** (overpressures the nearest boiler unless vented; P1).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Engine No. 9 "Old Spite" | A runaway locomotive on a loop track; throw switches to route it into bumpers three times while dodging its cars | P1 |
| Miniboss | Foreman Grizzle | Mine lift fight: he rides the opposite counterweight cage; pull levers to slam cages | P1 |
| Boss | Boiler Twins (existing) | Keep; tie vents to the pressure network so makers can script it | P2 |
| Boss | Iron Baron (existing) | Expand into a train-top chase across 6 cars | P1 |

### 5.4 Mechanisms (+26)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Rail Ribbon | Sig | Track swept along any path (`terrain_ribbon` rail profile) with bank and slope; replaces fixed pieces for long runs; auto-joins RailNet | path, `ties`, `trestle auto` | P1 |
| Junction set | Sig | Y-switch, three-way, diamond crossing, turntable junction, spring switch (one-way), all with lever/channel/timetable control and a visible signal arm | `default`, `channel` | P1 |
| Train | Sig | Locomotive + N cars (flat, box, tank, passenger, caboose) on a `path_track` or RailNet; walkable roofs, couplings you can pull; timetable with station stops | `cars`, `speed`, `stops`, `whistleAt` | P1 |
| Signal and Block | Sig | Semaphore that holds trains/carts while a block is occupied or a channel is off; rule trigger `trainArrived` | `block`, `channel` | P1 |
| Cart Launcher / Lift Hill / Brake Run | Sig | Chain lift, booster, brakes: coaster vocabulary for minecarts | `speed` | P1 |
| Pressure Gauge Door + Steam Accumulator | Sig | Door needing N units; accumulators store pressure; valves split it. Turns the steam net into a routing puzzle with numbers shown on gauges | `need`, `capacity` | P1 |
| Rail Loop and Corkscrew | | Loop, corkscrew, jump gap with catch rail | | P2 |
| Water Tower Spout | | Swing the spout: fills boilers/tenders, makes a waterfall platform | `swing` | P2 |
| Mine Lift (counterweight) | | Two cages; weight difference moves them; ore carts count | | P1 |
| Ore Chute and Hopper | | Drops ore props on a schedule into carts; a filled cart is a weight/key | `rate` | P2 |
| Stamp Mill | | Row of stamps in a phased crush pattern (timed crusher skin) | `phase` | P1 |
| Flume | | Water-tube log ride from mine to town | ribbon | P2 |
| Bank Vault + Tumbler Lock | | Three-dial lock read from clues in level; opens vault | `code` | P2 |
| Powder Trail | | Draw a fuse line (path) from plunger to charges; burn speed visible | path, `speed` | P1 |
| Collapsing Trestle | | Bridge sections fall in sequence behind a cart | `delay` | P1 |
| Wind Pump | | Turns in wind; pumps a water volume up a level | | P3 |
| Telegraph Key | | Tap a dot-dash code to send a channel pattern; trains and doors respond | `code` | P2 |
| Swinging Lantern Shaft | | Dark mine: lanterns on pendulums light safe footing | | P2 |
| Rolling Boulder Track | | Boulder that follows rails like a cart | | P2 |
| Mail Hook | | Grab ring beside the track: lets a rider snatch items at speed or leave the train | | P2 |
| Saloon Piano | | Player piano platform keys moving to a tune; wrong keys drop | `tune` | P3 |
| Gold Scale Gate | | Opens when the pan holds an exact nugget weight | `weight` | P2 |
| Stagecoach Stop | | Timetabled moving platform with a roof route | | P3 |
| Cog Wall (functional) | | Meshing cogs as rotating platforms; speed and direction propagate through the mesh | `rpm` | P1 |
| Steam Hammer Bridge | | Hammer that flattens a drawbridge segment each stroke | | P3 |
| Hot Coal Conveyor | | Belt carrying coal hazards with gaps | `pattern` | P2 |

### 5.5 Terrain and decor (+40)
Canyon: mesa cliff wall straight/corner/overhang, stepped butte, arch rock, hoodoo x3, canyon floor wash, dry riverbed ribbon, slot canyon walls, cliff ledge path. Mine: shaft timber frame, tunnel straight/bend/junction, cavern dome, ore vein wall x3 (brass, copper, crystal), support beam, plank scaffold, ladder shaft, minecart depot, dripstone. Town with interiors: saloon (enterable, 2 floors), bank, jail (cells), general store, livery stable, hotel balcony, church steeple, depot platform, roundhouse, signal box, coal bunker, cattle pen, clock tower, boot hill fence. Decor: tumbleweed deco, wagon wheel, lantern, anvil, crate stack, rail handcar deco, steam drill, bison skull, telegraph line (ribbon), prospector camp, bedroll, campfire.

### 5.6 Items (+12)
Coal Lump (feeds boilers/locomotive speed; P1), Oil Can (un-rusts stuck switches and stopped clockwork foes turn friendly for 10 s; P2), Train Ticket (boards passenger cars, world collectible; P1), Spare Cog (socket into Cog Walls to bridge a mesh gap; P1), Blasting Cap (remote-detonate placed dynamite; P2), Canteen (heal x3 sips; P1), Wanted Poster (bounty target marker: miniboss quest hook; P2), Lantern (light in mines; P1), Gold Pan nuggets by weight (P2), Skeleton Whistle (calls your mount or stops the nearest train at the next node; P2), Deed (opens a claim: side area; P3), Sarsaparilla (speed burst; P3).

### 5.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Boiler Buggy | drift kart | Steam gauge: drifting builds pressure for a bigger turbo, overheat if held too long | P1 |
| Locomotive "Brass Belle" (class-unique) | rail cart, heavy | Drive a train: throttle and brake only, switches thrown ahead by whistle; pulls cars you load | P1 |
| Minecart (existing) | rail cart | Add lean-to-jump-rails and two-seat variant | P1 |
| Stagecoach | buggy | Four-horse, wide, passengers and roof riders | P2 |
| Gyro-Copter (existing) | helicopter | Keep | |
| Rail Bike | bike on rails or dirt | Can leave and rejoin rails freely | P2 |

Track pieces (8): trestle straight (no walls), canyon banked wall-ride, mine tunnel with cart cross-traffic on a timetable, level crossing (train blocks on schedule), mesa jump with glide, saloon drive-through, water-tower splash boost, switchback hairpins. **Kart track: "Brasswater Express"**: race beside and across a live train line; the train's timetable is the track's moving hazard and shortcut (ride the flatcars).

### 5.8 Kits
- **Battle (type Steam)**: Boilit > Kettleback > Locomotaur (pressure: stronger each turn, must vent); Rustler > Tumblord (hazard-setting); Coilsnake > Rattlegear > Sidewinder (priority strikes); Nuggit > Goldgolem (defence, drops money); Vultvane (weather: dust storm); Dynamule (delayed blast moves). 12.
- **Legend cards**: Iron Baron, Boiler Twins, Old Spite No. 9, Foreman Grizzle, The Brass Belle, Sheriff Dusty's Badge.
- **Furniture "Frontier"**: brass bed*, pot-belly stove*, saloon piano* (plays), swing doors*, card table, bar counter, bar stool*, wanted board, rocking chair*, oil lamp*, cowhide rug, wagon-wheel chandelier, model train loop* (runs), safe* (storage), washstand, cactus pot, coat hooks with hat, telegraph desk*, water pump*, barrel.
- **Fish**: Gulch Chub, Copper Catfish, Steam Trout (hot springs), Gilded Gar (rare, flumes). **Bugs**: Brass Scarab, Rail Cricket, Dust Devil Moth, Clockwork Mantis (rare, on cog walls).
- **Townsfolk (6)**: Sheriff Dusty (existing role), Tinker Ada, Stationmaster Orrin, Prospector Mabel, Saloon-keeper Lou, Telegraph kid Morse. **Quest chain "The Midnight Special"**: (1) Orrin: the points are jammed: Oil Can run; (2) Ada: restore steam to the water tower (pressure routing); (3) Mabel: escort a full ore cart out of the mine past Claim Jumpers; (4) Morse decodes a robbery plan (telegraph code clue); (5) ride the train and stop the Train Robbers uncoupling cars; (6) Dusty deputises you: chase the Iron Baron over the trestles; reward Brass Belle.
- **Power suits**: **Engineer Suit** (wrench-turns valves and switches from 8 m, repairs broken bridges/rails for 10 s, immune to steam), **Outlaw Poncho** (quick-draw auto-targets up to 3 things on a hold-and-release, roll through swing doors and under carts).
- **Music**: twangy slide guitar, jaw harp, honky-tonk piano, train-shuffle snare at 132 BPM; the percussion locks to train speed when riding; mine layer is sparse banjo and reverb drips.

### 5.9 Showcase levels
1. **Tight course: "Stamp Mill Sprint"**: mine and mill: Stamp Mills, Cog Walls with Gear Crawlers, Steam Vent Gophers, Ore Cart Convoy hops.
2. **Open explore: "Brasswater Junction"**: town with interiors, canyon, mine, a ring railway with three stations and a timetabled train as fast travel.
3. **Signature: "The Great Switchback"**: a rail-network level: ride carts, throw switches against Signal Flagmen, lift hills, loops, collapsing trestles; second half on a moving train.

---

## 6. Gloomwick Hollow (gloom)

### 6.1 Audit
Folder `src/franchises/gloom/` (2,573 lines). 130 defs.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 28 | Graveyard and exterior house props; `gloom_crooked_house` is a shell. Mansion interior is 5 props (bookshelf wall, clock, organ, window, candelabra). |
| Enemies | 18 + 2 bosses | Best "look-based" set (shylight, scare_crow, mirror_twin). Every one has the same single prop `tough`. No minibosses. |
| Mechanisms | 13 | Fewest of the eight. The Veil (`veil.js`) works on any part via `props.veil`, and lantern light reveals 3 part types. |
| Rides | 5 mounts + 2 fliers | |

Thin or samey: the Veil is a two-state toggle with only bells and gates to flip it; lantern light interacts with four parts and one enemy; there is no mansion to puzzle in (no rooms, doors, stairs, portraits that matter). Enemy tuning props are absent (`tough` only), so makers cannot shape encounters.

### 6.2 Identity
**Light and dark as rules, in a mansion built for puzzles.** Light is a measurable thing (lit / dim / dark volumes from lanterns, windows, moonbeams, candles) that enemies, platforms and doors obey. The Veil is the second axis. The mansion is a room-kit with side-on and fixed cameras, secret passages, and a clock that changes the house.

### 6.3 Enemies (+20; target 40, 12 clockwork)
First, give all existing gloom foes real props (`speed`, `range`, `lightRule`) alongside `tough` (P1).

| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Candle Procession | Hooded candle-bearers walking a path in file; their pooled light is safe, the dark gaps between them are not (when paired with Dark Floor) | X; they are the platform of light | `count`, `gap` | P1 |
| Pendulum Wraith | Swings like a clock pendulum through walls; solid and harmful only at the bottom of the arc | H at apex | `arc`, `period` | P1 |
| Suit of Hours | Armour that steps one tile each time the house clock ticks (level beat); chess-like | S from behind | `route`, `ticksPerStep` | P1 |
| Dust Bunny Train | Dust clumps rolling a skirting-board loop round a room, under furniture | S | `count` | P1 |
| Portrait Hopper | Ghost that jumps portrait to portrait in sequence; the occupied portrait blows a gust | X; light the portrait to trap it | `sequence`, `dwell` | P1 |
| Stair Coil Spook | Tumbles down a staircase end over end, floats back up the bannister | S on the bannister | `stairs ref` | P1 |
| Grave Riser Row | Hands/zombies rising from a row of graves in a wave, like piano keys | S when up | `wave` | P1 |
| Moon Moth Ring | Moths orbiting any light source; if the light goes out they fly a fixed path to the next lit one | X; follow them to secrets | `radius` | P2 |
| Rocking Chair | Rocks forward and back shoving anything in front; rides rails across a room when the clock strikes | X | `rails` | P2 |
| Organ Pipe Ghouls | Pop from pipes in the pattern of the organ's tune (sequencer) | S | `tune` | P2 |
| Waltzing Pair | Two ghosts dancing a box-step loop across a ballroom; the space between them is safe | X; ring a bell to pause | `box`, `tempo` | P1 |
| Cobweb Shuttle | Spider that shuttles across a web line, re-spinning a web bridge that decays behind it | S (web stops regrowing) | `decay` | P2 |

Reactive (light rules): **Dimling** (harmless in light, multiplies in dark: count doubles every 6 s to a cap; P1), **Glare Bat** (flees light, so light beams herd it into cages/switches; P1), **Shadow You** (your shadow detaches in strong light and repeats your inputs 2 s late; P2), **Snuffer** (walks to the nearest light and puts it out; guard your candles; P1).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | The Grandfather | The mansion clock: arena floor is the clock face, hands sweep as hazards, pound the numerals it chimes in order | P1 |
| Miniboss | Madame Cobwebb | Chandelier spider matron: cut four web anchors by swinging chandeliers into them | P1 |
| Boss | Headless Coachman (existing) | Make the arena a carriage road loop with lamp posts you light to see him | P2 |
| Boss | Countess Vesper (existing) | Add a Veil phase: her mirrors exist only in one world each | P1 |
| Boss (P2) | The House Itself | Final set-piece: rooms rearrange (rotating groups) while you carry one candle to the heart | P2 |

### 6.4 Mechanisms (+28: this world needs the most)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Light Sources | Sig | Candle, candelabra, wall lamp, fireplace, window moonbeam, carried lantern: each defines a light volume with radius/cone; lightable, snuffable, channel-driven; rule trigger `litCount` | `radius`, `fuel`, `startLit`, `channel` | P1 |
| Light-rule tag | Sig | Any part may carry `$light: 'onlyLit' / 'onlyDark' / 'solidLit' / 'solidDark'` beside `veil`; platforms, walls, enemies, hazards obey | per-part prop | P1 |
| Dark Floor | Sig | Floor that is a pit while unlit; any light makes it solid within the light's radius | | P1 |
| Moonbeam and Mirror | Sig | Skylight beam routed by rotatable mirrors and prisms to Moon Locks; clouds/shutters interrupt on a timer | `rotStep` | P1 |
| Shutter and Curtain | Sig | Open/close windows to switch daylight in a room: the room-wide light toggle | `channel`, `room` | P1 |
| House Clock | Sig | Level beat source: `strike` every N s; at each hour named groups appear/vanish, stairs flip, Suits step. Clock hands can be turned by the player | `hours`, `period` | P1 |
| Mansion Room Kit doors | | Door, locked door, double door, creaky one-way, portrait door, fireplace passage, dumbwaiter (crawl lift), trapdoor and attic ladder | `key`, `secret` | P1 |
| Possessable Furniture | | Step into a Veil outline to ride a chair, wardrobe, or suit of armour as a slow tank (shape-shift hook) | `kind` | P2 |
| Seance Table | | Place N collected items: spawns a ghost NPC/boss, fires a channel | `needs` | P2 |
| Rotating Bookcase Wall | | Stand on the half-disc; pull the book; you rotate to the other room | | P1 |
| Painting Portal | | Step into a painting: a small level-in-a-frame (named group, fixed camera) | `group` | P2 |
| Chandelier Swing | | Rope-climb and swing; drop it by cutting to break floors/enemies | `climb:'rope'` | P1 |
| Piano Stairs | | Stair treads are keys; wrong note flattens the stairs into a slide | `tune` | P2 |
| Spirit Scales | | Veil-only weights: something heavy in the Waking world is light in the Veil | | P3 |
| Ghost Light Rail | | Carried candle slots into a cart that ferries the light along a rail; you escort it | path | P1 |
| Will-o-Wisp Guide | | Follows a path only while watched (or only while not watched); leads over Shadow Bridges | `rule` | P2 |
| Coffin Lift | | Vertical lift between crypt and garden; closes you in dark (Dimlings) | | P3 |
| Bell Pull Board | | Servant bells: each pull rings a room and summons its ghost to that door (moves a guard away) | `rooms` | P2 |
| Creaky Floor | | Noise-emitting boards for stealth; pattern is visible in lantern light | | P2 |
| Fog Gate | | Fog bank that turns you around unless you carry a light (maze wall) | | P2 |
| Hourglass Platform | | Solid for N s after being flipped (hit); sand visible as timer | `time` | P1 |
| Web Bridge | | Burnable; re-spun by Cobweb Shuttle | | P2 |
| Pumpkin Lamp Row | | Light in order to open; Snuffers attack it | `order` | P2 |
| Tombstone Organ Stops | | Pull stops to raise/lower crypt pillars (set by set) | `sets` | P2 |
| Mirror Room | | Reflection shows the Veil version of the room: a hint device with no state | | P3 |
| Veil Rift (timed) | | Flips the Veil for N s inside a radius only: lets a course alternate worlds | `time`, `radius` | P1 |
| Lightning Flash controller | | Storm flashes every N s reveal invisible things for 0.6 s | `period` | P2 |
| Candle Snuff Draft | | Window draft on a timer that blows out candles in a lane | `period` | P2 |

### 6.5 Terrain and decor (+45)
Mansion room kit (2 m grid): floor boards / checker tile / carpet, wall panel with wainscot, wall with window, wall with door frame, corner, ceiling with beams, grand staircase straight/L/landing, spiral stair, banister, balcony rail, hallway arch, fireplace wall, attic gable and dormer, cellar vault, conservatory glass wall/roof, tower turret, roof ridge/slope/chimney. Furnishings: four-poster, dining table long, armchair, wardrobe, piano, harp, globe, suit of armour deco, trophy plaque, portrait x6 (maker-tintable), rug, drape, cobweb corner. Grounds: hedge maze wall (dead), mausoleum, crypt stairs, crooked gate, well, greenhouse, gazebo, garden statue x3, marsh boardwalk, willow, pumpkin field strip, scarecrow cross, mist pool, standing lantern.

### 6.6 Items (+12)
Candle (carry: small light, blows out when you run or get hit; P1), Matchbox (relight N sources at range; P1), Lantern Oil (extends lantern radius 30 s; P2), Moon Shard (place: fixed moonbeam emitter; P1), Skeleton Key (existing; add key ring HUD), Spirit Bell (pause clockwork ghosts 3 s; P1), Garlic Bulb (one-time repel ring; P3), Clock Key (advance/rewind the House Clock one hour at a clock face; P1), Sugar Skull (Veil sight 10 s without flipping; P2), Ghost Photo (snap-camera collectible of each ghost type; P2), Dust Cloth (reveals hidden writing on walls; P3), Raven Feather (world collectible; P1).

### 6.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Hearse Hot-Rod "Creeper" | drift kart | Headlights reveal Veil shortcuts; ghost-boost phases through one obstacle | P1 |
| Ghost Carriage (existing) | buggy | Add phasing through `ghost_wall` | P2 |
| Broomstick (existing) | glider/plane hybrid | Change from free hover to momentum flight with stall, to differ from giant_bat | P1 |
| Possessed Armchair (class-unique) | walker, tiny | Indoor ride: fits doors, hops stairs, hides you from ghosts while still | P1 |
| Marsh Gondola (existing) | boat | Lantern prow lights Dark Floors over water | P2 |
| Coffin Sled | sled | Staircase and hill bobsled | P3 |

Track pieces (8): mansion hallway straight (doors slam on a beat), grand staircase descent, graveyard chicane with Grave Riser wave, hedge-maze split (one path Veil-only), ballroom floor (Waltzing Pairs cross), dark tunnel (headlights only), crooked bridge with missing planks lit by lightning, library spiral ramp. **Kart track: "Midnight Manor"**: in the front door, through the ballroom and library, out the conservatory, around the graveyard; lap 2 is in the Veil with different walls.

### 6.8 Kits
- **Battle (type Spook)**: Wisplet > Lanternwick > Candelord (burn and light-field); Sheetling > Shylight > Phantomime (evasion, copies last move); Pumpkit > Hoppumpkin > Jack O'Gourd (traps); Vesperbat (drain); Tomebite (seal: disables a move); Strawhex (curse: delayed faint). 12.
- **Legend cards**: Countess Vesper, Headless Coachman, The Grandfather, Madame Cobwebb, The Veil Bell, The Last Candle.
- **Furniture "Manor"**: canopy bed*, grandfather clock* (strikes real hours), pipe organ*, candelabra*, cobweb corner, portrait* (eyes follow), wardrobe* (storage; sometimes a ghost waves), fainting couch*, crystal ball*, bookcase with secret book*, black cat cushion, jack-o-lantern*, coffin table, chandelier*, rocking horse*, stained lamp*, raven perch, potion shelf, gargoyle bookends, moon window*.
- **Fish**: Marsh Lampfish, Bone Pike, Ghost Koi (Veil only), The Drowned Bell-fish (rare, midnight). **Bugs**: Gloom Moth, Deathwatch Tick-beetle, Wisp Fly (Veil), Moon Spider (rare, on lit webs).
- **Townsfolk (6)**: Ghost butler Mr. Mope (existing ghost role), Witch Hazel (existing role), Gravedigger Ned, Librarian Miss Quill (ghost), Pumpkin farmer Odette, the Cat (dialogue via choices only). **Quest chain "The Thirteenth Hour"**: (1) Mope: light the hall candles (light tutorial); (2) Quill: return three books to the right shelves (rotating bookcase rooms); (3) Ned: find his spade in the Veil graveyard; (4) Hazel brews a Sugar Skull: gather marsh items by gondola; (5) wind the House Clock to 13 with the Clock Key: defeat the Grandfather; (6) the hidden wing opens: Vesper; reward Creeper and the Possessed Armchair.
- **Power suits**: **Ghost Sheet** (hover-float, pass through `ghost_wall` and bars, invisible to enemies while still; cannot carry lights), **Lamplighter Coat** (you are a light source, relight by touch, light-dash leaves a 3 s glowing trail that counts as lit floor).
- **Music**: waltz in 3/4, 92 BPM: harpsichord, celesta, bass clarinet, theremin-like lead; in the dark the arrangement thins to celesta and heartbeat drum; the Veil reverses and detunes the pad layer.

### 6.9 Showcase levels
1. **Tight course: "Candle Dash"**: carry one candle through a draughty wing: Dark Floors, Snuff Drafts, Pendulum Wraiths, Candle Procession crossings; the candle is the timer.
2. **Open explore: "Gloomwick Manor and Grounds"**: 14-room mansion with cellar and attic, graveyard, marsh; clock hours change which doors exist.
3. **Signature: "Moonbeam Gallery"**: light-and-dark puzzle level: mirrors, shutters, Glare Bats herded into cages, Dimling rooms, a Veil Rift finale.

---

## 7. Thunderfern Valley (fern)

### 7.1 Audit
Folder `src/franchises/fern/` (2,087 lines). 129 defs.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 23 | Fewest. jungle/temple block, mossy slab, mud slide, stairs, pyramid, bones. `fern_vine_wall` is a plain wall "great for wall jumps": not climbable. |
| Enemies | 18 + 1 mini + 1 boss | All `FernBeast` with rank; Pecking Order (`pecking.js`: roar, rank, taming, diet) is a real system. |
| Mechanisms | 18 + 2 obstacles | vine_swing, geyser (3 fluids), egg nest/incubator, stampede trigger. |
| Rides | 8 mounts + 1 flier | Rank-gated mounts are the highlight. |

Thin or samey: "vine climbing" is one swing; "stampede" is one tripwire with fixed herd; terrain cannot build a jungle (no canopy layers, cliffs, roots, rivers); one boss; lava/tar exist as decor blocks rather than flows.

### 7.2 Identity
**A living, layered jungle.** Vertical canopy play on vines of every kind; herds and stampedes as terrain that moves; the Pecking Order as the puzzle language (who scares whom, who eats what); volcano and temple as the two set-piece interiors.

### 7.3 Enemies (+22; target 42, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Herd Grazer | Long-neck calves walking a grazing circuit nose to tail; backs are platforms; they stop to eat at marked nodes | X; rideable | `count`, `graze` | P1 |
| Stampede Lane | Authored herd: N beasts in set rows running a path on a period, with fixed gaps; replaces the random tripwire herd | X; hide in dips or behind rocks | `rows`, `gap`, `interval` | P1 |
| Vine Shuttler | Monkey-lizard shimmying a vine or net loop; you share the vine | S; or wait | `loop` | P1 |
| Dragonfly Ferry | Hovers a route between flowers, pausing at each; carry-hook under it (hang, `bars`) | X; rideable | `stops` | P1 |
| Snapjaw Log | Croc floating a river lap; mouth opens-closes on a beat; closed = stepping stone | X | `beat` | P1 |
| Pollen Puffer | Plant inflating and bursting on a timer; burst = bounce cloud for 1 s, then spores hurt | S when deflated | `inflate`, `burst` | P1 |
| Beetle Pusher | Dung-style beetle rolling a ball along a fixed route up and down slopes; ball is the hazard and a moving step | S beetle (ball rolls free downhill) | `route` | P1 |
| Canopy Sloth | Hand-over-hands along a branch incredibly slowly as a moving hanging platform | X; rideable | `speed` (slow) | P2 |
| Geyser Hopper | Frog that rides geyser plumes in sequence: marks which vent fires next | S | `order` | P2 |
| Pterodrift | Glides thermals in a tall helix above lava; talons carry you one loop up | S | `helix` | P2 |
| Trilo March | Armoured bugs in a conga along temple grooves, curling into balls on the down-slope | S when uncurled | `count` | P1 |
| Lava Skipper | Skims a lava channel in arcs, each landing a splash ring | X | `arc` | P2 |

Reactive (Pecking Order): **Alpha Howler** (rank 3 troop leader: scare it and its troop of 5 scatters to fixed perches; P1), **Egg Mother** (rank 4: calm unless an egg is carried within range, then relentless: route planning; P1), **Mimic Orchid** (tames with fruit into a spring platform; P2), **Burr Tick** (clings and adds weight: lower jump until shaken off with a roll; P2), **Tar Stalker** (only moves through tar/mud, which you can drain or flood; P2).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Stegoshield (existing) | Keep | |
| Miniboss | Queen Carnivine | A vine-climb fight up her stalk; feed bombs to three mouths that open in sequence | P1 |
| Boss | Grumblejaw (existing) | Add a stampede phase you ride through on a mount | P1 |
| Boss | Mount Thunder (the volcano) | Escape-and-climb boss: rising lava, falling bombs on a schedule, plug three vents with boulders, finish by riding a geyser into the caldera eye | P1 |

### 7.4 Mechanisms (+26)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Vine set | Sig | Climb vine (pole, sways), vine net (wall and ceiling), monkey-bar liana, hanging loop rings (swing chain), slide vine (zip, down only), grow-vine (extends along a path when watered/sunlit, retracts in dark) | lengths, `sway`, `grow` | P1 |
| Vine ribbon | Sig | A climbable vine swept along any path (`terrain_ribbon` with `climb`) for spiralling trunk climbs | path, `kind` | P1 |
| Stampede Director | Sig | Schedules Stampede Lanes: on signal/interval/roar; dust-cloud telegraph and ground shake 2 s before; `stampedeStart/End` triggers | `lanes`, `warn` | P1 |
| Herd Bridge | Sig | A herd crossing a river on a period: their backs are the bridge | linked lane | P1 |
| Roar Stone network | Sig | Roar stones with rank dial 1 to 5: roaring re-sorts every beast in radius by the Pecking Order (flee/enrage) deterministically | `rank`, `radius` | P1 |
| Feeding Trough and Bait Pole | Sig | Place food: named beast groups path to it and wait; bait pole on your mount leads a herd | `diet`, `group` | P1 |
| Lava Flow | | Lava as a `water`-family volume with `hurt` and current; level via `waterLevel`; cools to rock where water touches | `level`, `cool` | P1 |
| Tar and Mud Flow | | Slow-current sticky volumes; mud slides are ribbon slides | | P2 |
| River Rapids | | Current ribbon with rocks; raft ride | | P1 |
| Giant Leaf Slide / Leaf Catapult | | Dew-slick leaf slides; bent leaf launches | | P2 |
| Canopy Elevator Flower | | Closes around you and rises up a stalk path | | P2 |
| Temple Dial Door | | Three rotating glyph rings; align to clue | `code` | P2 |
| Idol Weight Pedestal | | Swap idol for equal weight (prop) or the trap fires | | P1 |
| Rolling Boulder Path | | Boulder follows an authored path with slopes, loops back | path | P1 |
| Sun Totem | | Rotatable totem casting a shadow pointer onto a dial; time-of-day puzzle | | P3 |
| Spore Lift | | Updraft of spores: glide suits and Leaf Glider gain height | | P2 |
| Fossil Bridge (assemble) | | Bring 3 bone props: skeleton stands up into a bridge | | P2 |
| Nest Elevator | | Pterodactyl nest on a rope: weight of eggs lowers it | | P3 |
| Amber Trap wall | | Sap wall catching projectiles and small foes; makes stepping pegs of what it catches | | P3 |
| Drum Log | | Pound to send a rhythm pulse: beasts of rank 1 to 2 march to it | `beat` | P2 |
| Waterfall Curtain | | Hides caves; current pushes down; climb vines behind | | P1 |
| Quake Plate | | Any heavy footfall (rank 4+ beast, pound) fires it: enemies and mounts can trigger puzzles | `minRank` | P1 |
| Hatching Ground | | Eggs hatch into the species set by nearby warmth (lava = fire pal, water = swim pal) | | P2 |
| Thermal Vent | | Lifts gliders; cycles | | P2 |
| Spike Fern Maze | | Ferns that fold flat when roared at by rank 2+ | | P2 |
| Bone Xylophone | | Rib-cage stepping keys: order puzzle | | P3 |

### 7.5 Terrain and decor (+50: most needed)
Jungle floor and cliffs: jungle cliff wall straight/corner/overhang, root arch, buttress root ramp, fallen trunk bridge (hollow: tunnel inside), giant trunk segment (stackable, climbable bark), trunk with spiral ledge, canopy platform round/crescent, branch walkway straight/fork, leaf ledge, hanging basket nest, moss boulder x3, river bank ribbon, gravel bar, stepping stone, mangrove knee, bamboo wall/poles (pole climb), termite spire. Temple: block set with carved trims, stepped corner, colonnade, lintel gate, sunken court floor, altar, glyph wall x4, cracked floor, snake-mouth door frame, ball court ring, observatory top, ruin fragments x4. Volcano: basalt column cluster (hex), lava tube tunnel, caldera rim, obsidian shard, ash slope, cooled-lava floor, sulphur vent, crater island. Life: fern x3 sizes, cycad, giant flower, pitcher plant, glow mushroom, nest, eggshell, footprint decal (trail clue), skeleton parts x4, tar seep, amber nodule.

### 7.6 Items (+12)
Meat / Melon / Fern bundle (existing: add **Honey Comb** for rank 5; P2), Bait Pole (P1), Roar Shell (one roar at rank +1; P1), Sap Glue (stick a prop to a wall as a foothold; P2), Vine Coil (place a 6 m climb vine on any ceiling edge; P1), Hot Stone (carry: hatches eggs, lights tinder, melts amber; P2), Dew Gourd (water for grow-vines, 4 uses; P1), Feather Token (calls Dragonfly Ferry to nearest stop; P2), Fossil Fragment set (world collectible, assembles in the museum; P1), Sun Stone (key for temple dials; P2), Thorn Sandals (walk on spike ferns for 10 s; P3), Thunder Egg (rare: hatches a random battle species; P2).

### 7.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Bone Buggy | drift kart | Log-roller wheels: unaffected by mud and tar slow zones | P1 |
| Raptor (existing) | bike-like mount | Lean cornering, pounce jump | keep |
| Log Raft | boat | Rapids ride; pole-push | P1 |
| Bronto (existing, class-unique upgrade) | walker, colossal | Neck is a climbable ramp you can raise/lower as a bridge or lift for the party | P1 |
| Pteranodon (existing) | glider | Thermals only: no free climb | P2 |
| Rolling Trilo-Ball | board/ball | Ride inside a curled trilobite: momentum ball physics on slides | P2 |

Track pieces (8): jungle mud straight (slow outside the ruts), fallen-trunk tunnel, vine-bridge sag (bounces), stampede crossing (herd on schedule), temple steps descent with boulder lane, rib-cage arch boost, lava-tube bank with cooling crust (breaks on lap 3), waterfall-curtain jump. **Kart track: "Stampede Run"**: valley loop where a herd runs the same road in the opposite direction every 40 s; temple shortcut needs a mushroom-style boost.

### 7.8 Kits
- **Battle (type Primal)**: Nipkin > Raptail > Thunderclaw (speed, pack bonus per same-line ally); Domelet > Bonkhorn > Ramparton (recoil charges); Frillip > Spitfrill > Dreadfrill (intimidate: lowers attack on entry); Tarmass (speed-drop hazards); Sabrequeen (crit line); Chirplet (compy swarm: multi-hit scaling by party size). 12. Pecking Order maps to a "rank" ability: moves gain priority vs lower-level foes.
- **Legend cards**: Grumblejaw, Mount Thunder, Queen Carnivine, Stegoshield, The Monarch (tamed), The First Idol.
- **Furniture "Treehouse"**: leaf hammock*, log bed*, stump table, mushroom stool*, bone rack, hide rug, clay oven* (cooks), fossil display* (shows collected fragments), vine swing* (indoor), gourd lamp*, egg incubator* (hatches thunder eggs over time), drum*, woven screen, totem, water gourd, rope ladder* (loft access), amber lamp*, giant flower pot, canoe shelf, feather mobile.
- **Fish**: River Darter, Armoured Placo, Tar Eel (tar pits), Thunderscale Coel (rare, behind waterfalls). **Bugs**: Jewel Beetle, Giant Damsel, Leaf Mimic, Amber Hornet (rare, canopy tops).
- **Townsfolk (6)**: Elder Moa (existing role), Explorer Fitz (existing role), Egg-keeper Tamsin, Drummer Bo, Fossil hunter Prof. Gneiss, Raptor wrangler Kesh. **Quest chain "The Long Migration"**: (1) Tamsin: return a stolen egg past the Egg Mother; (2) Kesh: tame a raptor (feeding tutorial) and win a short race; (3) Bo: drum the herd across the river (Herd Bridge); (4) Gneiss: assemble the Fossil Bridge to the temple; (5) Moa: carry the idol out (weight pedestal, boulder path); (6) the volcano wakes: lead the herd through Stampede Lanes to safety, then Mount Thunder; reward Bone Buggy and the Monarch card.
- **Power suits**: **Raptor Hide** (sprint with wall-run up bark and vines, pounce lunge, rank 2 so small beasts flee), **Frond Glider** (hold jump to glide, thermals and spore lifts raise you, roll into a leaf-ball to cross spike ferns).
- **Music**: big log drums and shakers, 118 BPM, pan-flute and kalimba lead, low brass "footstep" hits; stampede layer doubles the drums; canopy layer removes drums for flute and birdsong texture.

### 7.9 Showcase levels
1. **Tight course: "Canopy Dash"**: never touch the ground: vine nets, loop rings, Canopy Sloths, Dragonfly Ferries, Pollen Puffer bounces.
2. **Open explore: "Thunderfern Basin"**: river valley with canopy layer, temple, tar flats and volcano foot; tame mounts to reach rank-gated areas; fossil fragments.
3. **Signature: "Run With the Herd"**: stampede level: cross and ride Stampede Lanes, roar-stone sorting puzzles, Herd Bridge, final gallop on a tamed mount ahead of the lava.

---

## 8. Voltage City (volt)

### 8.1 Audit
Folder `src/franchises/volt/` (2,245 lines). 120 defs, the fewest of this half.

| Kind | Now | Notes |
|---|---|---|
| Land/decor | 25 | skyscraper, lowrise, rooftop slab, street, ramp, catwalk; rest props. Buildings are boxes with no interiors or facades to climb. |
| Enemies | 17 + 1 mini + 1 boss | Hack-to-convert is a strong hook (drone, billboard, turret). 14 `Math.random` calls. |
| Mechanisms | 20 | grind_cable and kunai_cable are two near-identical A-to-B rails (`offset` prop); wall_run_panel is one flat panel. Flow meter (`flow.js`) is a local DOM widget feeding only volt gear damage. |
| Rides | 3 craft + 3 mounts | Two of three craft are the same hover model. |
| Spells / costumes | 5 / 2 | Lowest. |

Thin or samey: the two headline moves (grind, wall-run) each have one straight part, so a "grind network" or "wall-run tower" cannot be built. Flow rewards only damage, not movement. Hack flips single objects; there is no hacking puzzle. Streets are empty: no traffic, no interiors.

### 8.2 Identity
**Momentum city.** Grind rails as a network (curved, branching, looping, moving), wall-run surfaces as architecture (towers you ascend by chaining runs), Flow as the world's currency (doors, boosts and bridges that need Flow), and hacking as a wire-routing puzzle. Below the rooftops: traffic, subway, arcades.

### 8.3 Enemies (+22; target 41, 12 clockwork)
| Name | Movement pattern | Defeat | Extra props | Pri |
|---|---|---|---|---|
| Rail Runner | Skates a grind rail loop at constant speed in the opposite direction; jump it or switch rails | S (keeps your grind) | `dir`, `speed` | P1 |
| Traffic Pod | Cars driving street lanes on signal-controlled timing; roofs are platforms | X | `lane`, `gap` | P1 |
| Scan Sweeper | Drone flying a fixed patrol box with a ground scan-line; touching the line raises a barrier for 3 s (no damage) | S | `box`, `lineWidth` | P1 |
| Billboard Flipper | Rotating tri-panel sign: each face is wall-run surface, spikes or blank, turning on a beat | X | `faces`, `beat` | P1 |
| Elevator Bot | Rides the outside of a tower up and down; its head is a lift, its sides shock | X; rideable | `floors` | P1 |
| Laser Jumprope | Two bots spinning a beam between them at a tempo; several in a row at different phases | H either bot | `tempo`, `span` | P1 |
| Neon Centipede | Segmented sign-bug crawling a building's perimeter ledge; segments light in sequence: only the lit segment hurts | S unlit head | `segments` | P1 |
| Courier Swarm | Delivery drones crossing a gap in timetable lanes: stepping stones that dip under weight | X; rideable | `lanes`, `interval` | P1 |
| Turnstile Guard | Subway gate bot spinning bars; passes one "ticket" per rotation | X; Flow 3+ dashes through | `rpm` | P2 |
| Beat Bouncer | Speaker bot pulsing a knockback ring exactly on the music beat | S off-beat | `everyNBeats` | P1 |
| Window Washer Twins | Two cradles rising and falling in counterphase on a facade, squeegee arms sweep | X; rideable | `phase` | P2 |
| Pixel Snake | Voxel snake following a grid path that grows one segment per lap up to N; classic space-pressure | H tail | `maxLen` | P2 |

Reactive (hack/flow): **Firewall Warden** (immune unless you arrive with Flow 3+: speed is the key; P1), **Repo Drone** (steals the vehicle or board you left parked and flies a fixed route to an impound roof; P2), **Tag Crew** (three taggers who repaint Paint Pads to their colour: territory tug-of-war with the paint blaster; P2), **Proxy** (when hacked it relays your hack to everything on its channel: chain design; P1), **Blackout Bug** (kills power in a block for 8 s: holo-bridges vanish, but lasers too; P1).

| Tier | Name | Fight | Pri |
|---|---|---|---|
| Miniboss | Mecha Bouncer (existing) | Keep | |
| Miniboss | DJ Overdrive | Dance-floor arena of beat blocks; his drops change which tiles are solid; grind the speaker rails to reach his deck | P1 |
| Boss | Overlord Mainframe (existing) | Rebuild its tower as a true wall-run ascent with hack-routing between phases | P1 |
| Boss | The Midnight Express | Boss on and inside a speeding maglev train looping the city: grind its roof rails, wall-run its flanks, cut three couplings | P1 |

### 8.4 Mechanisms (+26)
| Name | Sig | What it does | Maker props | Pri |
|---|---|---|---|---|
| Grind Rail ribbon | Sig | Rail swept along any path with bank, loops and corkscrews; auto-joins neighbours; speed carries between rails; replaces grind_cable/kunai_cable (kept as presets) | path, `speedFloor`, `neon`, `oneWay` | P1 |
| Rail Junctions | Sig | Lean left/right at a fork to choose; channel-set default; rail-to-rail jump gaps with magnet assist; rail switch-back; drop-rail (falls after N s) | `default`, `channel` | P1 |
| Moving Rails | Sig | Rails on `$motion` (crane-carried, train roof, rotating star of rails) | via motion | P1 |
| Wall-Run Surfaces | Sig | Tagged facade pieces: straight, inner/outer corner (carry the run round), curved drum, up-run strip (vertical run with wall-kick exit), ceiling-run strip at Flow 4+; `wallRun` collider flag on any terrain via paint | `maxTime`, `dir` | P1 |
| Flow Gate set | Sig | Doors, bridges, boost rings and elevators that need Flow N to activate (pips shown on the part); Flow becomes a level key. Move the Flow meter into the HUD shell | `need` | P1 |
| Hack Network | Sig | Terminals show a mini wire board: route power from source to targets through relays you rotate (3x3 to 5x5, maker-authored or auto from channels); solved boards latch | `grid`, `timeLimit` | P1 |
| Flow Chain Tokens | | Collect in sequence within a window to hold max Flow (combo line through a course) | `window` | P1 |
| Launch Kicker | | End-of-rail kicker: converts grind speed to height | `ratio` | P1 |
| Neon Sign Climb | | Letters as ledges that light and go live in sequence | `sequence` | P2 |
| Maglev Train | | Path train with roof rails and flank wall-run panels; stops at stations on a timetable | `cars`, `stops` | P1 |
| Traffic Light | | Controls Traffic Pods by channel/timer; hackable | `cycle` | P1 |
| Holo Billboard Platform | | Platforms that are only solid while their ad plays (video loop timeline) | `on`, `off` | P2 |
| Subway Tunnel Wind | | Wind burst ahead of each train | | P3 |
| Glass Floor (shatter) | | Breaks from above speed X or pound: drop-through routes | `breakSpeed` | P2 |
| Zip Drone | | Grab a handle drone that follows a path (hang) | path | P1 |
| Charging Pad and Battery Door | | Carry batteries (existing item) to sockets; pads recharge them over time | | P2 |
| Signal Jammer | | Disables hacking and drones in a radius until destroyed | `radius` | P2 |
| Vent Shaft network | | Crawl-speed pneumatic maze with fans on timers | | P2 |
| Rooftop Pool | | Water volume that conducts: live while power channel is on | | P3 |
| Arcade Cabinet Portal | | Enter a cabinet: a side2d retro room (named group) | `group` | P2 |
| Data Stream | | Vertical light column: ride up as a digitised streak when Flow is 2+ | `need` | P2 |
| Crane Rail Carrier | | Crane that moves a whole rail segment between two sockets on a timer | | P2 |
| Scaffold Poles and Bars | | Pole/bars climb pieces for street-level verticality | | P1 |
| Rotating Ad Drum | | Cylinder of wall-run surface spinning: run against the spin to hold place | `rpm` | P2 |
| Power Grid Map | | A switchboard part that shows and toggles named city blocks' power (maker-named channels) | | P2 |
| Spray Tag Spot | | Paint with the blaster to claim; all tags = rule trigger | | P3 |

### 8.5 Terrain and decor (+42)
Facade kit (stackable 4 m floors): plain wall, window wall, balcony wall, ledge course, fire-escape wall (ladder), wall-run billboard wall, corner inner/outer, parapet roof edge, roof with skylight (breakable), water-tank roof, penthouse, lobby front (enterable), parking deck ramp, elevated highway straight/curve/on-ramp (ribbon), monorail pylon and beam, subway platform, tunnel bore, stair entrance. Street: crosswalk street, pavement kerb, alley with pipes, market awning row, noodle stand, holo kiosk, bus shelter, bollard, manhole (pneumatic), bench, planter, bike rack. Rooftop: vent stack cluster, solar array, drone nest, neon arrow, antenna forest, clothes line (bouncy), pigeon-bot coop, crane arm, scaffolding bay x3 sizes, construction girder beam/cross/diagonal, glass dome, rooftop court.

### 8.6 Items (+12)
Flow Capsule (instant +2 pips; P1), Rail Wax (next 3 grinds are 30% faster and cannot be knocked off; P2), Grip Tape (wall-run time x2 for 20 s; P1), Spare Battery (existing: add socket uses), Hack Chip (auto-solve one board; P2), Signal Flare (calls a Zip Drone to you; P2), Byte (currency coin; P1), Skate Tool (repair a broken rail segment for 10 s; P2), EMP Charm (one-time pulse stuns all bots 4 s; P1), Holo Decoy puck (existing spell as item; P3), Metro Pass (world collectible; opens turnstiles; P1), Mixtape (music-layer collectible: each one adds a stem to the level's adaptive track; P1).

### 8.7 Rides, track pieces, kart track
| Ride | Class | Hook | Pri |
|---|---|---|---|
| Street Kart "Neon Drifter" | drift kart | Longest drift, sparks build Flow; fourth mini-turbo tier at Flow 5 | P1 |
| Maglev Board (existing, class-unique upgrade) | board | True trick board: grind any rail, wall-ride facades, manual to hold Flow, trick inputs in air | P1 |
| Hoverbike (existing) | hover, fast | Make it forward-biased with strafe boost so it differs from the copter | P1 |
| Monowheel (existing) | bike | Add lean and wheelie boost | P2 |
| Courier Van | buggy | Cargo bay carries props/NPCs; delivery missions | P2 |
| Rooftop Copter (existing) | helicopter | Winch for carrying rail segments and batteries | P2 |
Delivery Drone becomes a mechanism (Zip/Courier), not a vehicle.

Track pieces (8): elevated highway straight with traffic, neon tunnel (anti-grav wall ride), rooftop gap jump chain, parking-garage spiral, subway rail section (trains on timetable), grind-rail shortcut (karts lock on, needs boost to mount), billboard ramp through a breakable sign, market alley (narrow, awning bounce line). **Kart track: "Rush Hour Ring"**: highway loop with live traffic, drop into the subway, up a parking spiral to a rooftop jump finish.

### 8.8 Kits
- **Battle (type Spark)**: Dronelet > Patrolux > Skywarden (accuracy and lock-on); Glitchit > Glitchmaw > Nullbyte (randomised-looking but seeded move order; disables abilities); Houndbit > Volthound > Thunderpack (speed, pursuit of switching foes); Turbopunk (builds "flow" stacks each turn it attacks first); Sirenette (sound: hits through guards); Spamlet (clones as decoys). 12.
- **Legend cards**: Overlord Mainframe, The Midnight Express, DJ Overdrive, Mecha Bouncer, The Vigilante, Zero-Day (the first hack chip).
- **Furniture "Loft"**: capsule bed*, neon sign* (editable text), arcade cabinet* (playable micro-game), gaming chair*, holo-TV*, vending machine* (gives a daily item), turntable* (plays collected Mixtapes), speaker stack, skate rack* (displays boards), bean bag, LED strip set*, mini fridge*, pegboard desk, server rack lamp*, fire-escape planter, bonsai drone*, graffiti canvas* (paintable), ramen bowl stack, shoe wall, window to city (animated).
- **Fish**: Canal Tetra, Chrome Carp, Neon Eel (night), Koi-Fi (rare, rooftop pools while powered). **Bugs**: Circuit Roach, Glowfly, Pixel Moth, Golden Ladybyte (rare, on lit billboards).
- **Townsfolk (6)**: Hacker Nyx (existing role), Courier Dash (existing role), Noodle chef Mr. Brothwell, Board shaper Juno, Officer Bolt (friendly bot), DJ Lark. **Quest chain "Lights Out"**: (1) Dash: three deliveries on a timer (rail routes); (2) Juno: earn a board: hold Flow 5 through her line of Chain Tokens; (3) Brothwell: power is out in his block: Hack Network board; (4) Nyx: tail a Repo Drone to the impound roof; (5) Lark's rooftop show: beat DJ Overdrive on the beat floor; (6) board the Midnight Express to reach the Mainframe; reward Neon Drifter.
- **Power suits**: **Circuit Suit** (double wall-run time, cling-and-leap between facades, ride Data Streams at any Flow, hack by touch), **Skater Rig** (always-on skates: no skid, grind anything narrow including fences and ledges, manual-hop combo keeps Flow from decaying).
- **Music**: synthwave at 128 BPM: side-chained bass, gated snare, arpeggio lead; stems tied to Flow pips (pip 1 bass, 2 drums, 3 arp, 4 lead, 5 vocal chops) so speed literally builds the song; Mixtapes unlock alternate stems.

### 8.9 Showcase levels
1. **Tight course: "Line of the Night"**: one unbroken line: grind, kick, wall-run corner, rail fork, Laser Jumpropes; Chain Tokens score a Flow medal; under 2 minutes.
2. **Open explore: "Voltage Central"**: six city blocks with interiors, subway loop, traffic, rooftop layer; deliveries, Metro Passes, Mixtapes.
3. **Signature: "Spire 99"**: a wall-run tower: ascend 200 m outside and inside a skyscraper by chained wall-runs, up-run strips, Elevator Bots, Rotating Ad Drums and rail spirals; Flow Gates punish stopping.

---

## 9. Target counts and build order

### 9.1 New parts per franchise (parts only; kit content is listed separately)
| Franchise | Enemies | Mini/boss | Mechanisms | Land/decor (signature) | Items | Rides | Track pieces | Total new parts | PLAN3 target |
|---|---|---|---|---|---|---|---|---|---|
| meadow | 18 | 2 + 2 | 24 | 45 | 12 | 6 | 8 | ~117 | ~120 |
| star | 16 | 1 + 1 | 24 | 45 | 12 | 6 | 8 | ~113 (+60 styled shapes) | ~150 |
| realm | 16 | 2 + 1 | 24 | 42 | 12 | 4 new | 8 | ~109 | ~100 |
| tide | 16 | 1 + 1 | 24 | 48 | 12 | 3 new | 8 | ~113 (+60 styled shapes) | ~150 |
| gulch | 16 | 2 + 0 | 26 | 40 | 12 | 4 new | 8 | ~108 | ~100 |
| gloom | 16 | 2 + 1 | 28 | 45 | 12 | 3 new | 8 | ~115 | ~100 |
| fern | 17 | 1 + 1 | 26 | 50 | 12 | 3 new | 8 | ~118 (+60 styled shapes) | ~150 |
| volt | 17 | 1 + 1 | 26 | 42 | 12 | 2 new | 8 | ~109 | ~100 |

The 60 universal terrain shapes in each world's style come from the terrain stream and count toward the star/tide/fern totals. Non-part content per world: 12 species, 6 legend cards, 20 furniture, 4 fish (tide 6), 4 bugs, 6 townsfolk with trees, 1 quest chain, 2 suits, 1 music theme, 1 kart track, 3 showcases.

### 9.2 Order of work inside each franchise stream
1. P1 signature mechanisms (they define the world and unblock showcases).
2. The 12 clockwork enemies (shared `$ai` modes; mostly model work plus one custom step function each).
3. Terrain/decor signature set.
4. Rework/merge items flagged in the audits (realm fonts and swords, volt cables, tide boat overlap, gloom enemy props, star planetoid).
5. Minibosses and bosses.
6. Rides and track pieces, then the kart track.
7. Townsfolk, quest chain, showcases (need the game layer).
8. Kit content tables (species, cards, furniture, fish/bugs) as data files for the kit streams.

### 9.3 Engine asks raised by this doc (for HOOKS3.md)
| Ask | Used by | Fallback if refused |
|---|---|---|
| Per-volume gravity direction on bodies and camera up-vector | star Planetoid Core, Flip Plate, drum corridor | Low-g domes and flat "ring walk" only |
| Light volumes queryable by parts (`ctx.light.at(pos)`) and `$light` part rule | gloom | Lantern-only reveal as today |
| `wallRun` and `grind` collider flags usable on any terrain/ribbon | volt (and suits elsewhere) | Dedicated panel/rail parts only |
| Tide state as a rule trigger and per-volume schedule | tide | Level-wide tide plane |
| Trains: a multi-car follower on `path_track` with riders carried | gulch, volt, tide ships, fern herds, gloom processions | `formation` of platforms |
| Hazard liquids as water-family volumes (lava, tar) | fern, realm moat, gulch | Existing lava block and rising_liquid |
| Level beat clock (`ctx.beat`) shared by music and timed parts | gloom House Clock, volt Beat Bouncer, meadow beat blocks, carni | Per-part period props |

### 9.4 Quality rules for implementers
- No new enemy may be one of the six over-used verbs in 0.2 unless it adds a second, world-specific rule.
- Every clockwork enemy must be replay-deterministic (no `Math.random`; use `ctx.time`, `ctx.rng`) and must read clearly at a glance: silhouette shows its lane, a telegraph precedes any state change by at least 0.4 s, and its period is audible.
- Every mechanism lists `emits`/`accepts`, has a sensible default when dropped with no wiring, and has a wire-tool default (PLAN3 3.2).
- Every signature system gets at least 6 parts, 1 enemy, 1 item, 1 suit interaction and 1 showcase that depends on it.
- Every label and description written; every prop has a label and tip (text.lint).
