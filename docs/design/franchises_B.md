# Franchise expansion B — champ, crumb, frost, fold, dune, stomp, carni, cloud

Wave B design doc. Scope: the eight franchises below, measured against the PLAN3.md section 5 parity checklist.
Audit numbers come from loading each `src/franchises/<id>/index.js` and counting `defs` by `category` (hidden projectile/FX defs excluded from "content" counts). Everything proposed is original; names are invented for this game.

## 0. How to read this doc

### 0.1 Parity targets (PLAN3 section 5) and where each world stands today

| Checklist line | Target | champ | crumb | frost | fold | dune | stomp | carni | cloud |
|---|---|---|---|---|---|---|---|---|---|
| Visible defs today | — | 145 | 109 | 108 | 112 | 106 | 108 | 94 | 93 |
| Signature land/decor | ≥40 | 34 | 29 | 31 | 28 | 29 | 34 | 26 | 26 |
| Enemies (non-boss) | ≥24 | 14 | 14 | 14 | 16 | 14 | 15 | 14 | 13 |
| ...of which clockwork | ≥10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Minibosses / bosses | 2 / 2 | 1 / 1 | 0 / 2 | 1 / 1 | 1 / 1 | 0 / 2 | 0 / 2 | 0 / 2 | 0 / 2 |
| Mechanisms | ≥20 (6 signature) | 18 (+38 sports) | 19 | 17 | 22 | 25 | 14 | 15 | 15 |
| Items (pickups/props, excl. NPCs) | ≥12 | 6 | 12 | 13 | 12 | 10 | 13 | 12 | 10 |
| Vehicles + mounts | ≥6, 1 kart, 1 class-unique | 8 (kart yes) | 7 (no kart) | 6 (no kart) | 7 (Box Kart) | 6 (no kart) | 7 (no kart) | 5 (no kart) | 6 (no kart) |
| Track pieces / kart track | 8 / 1 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Battle species / legend cards | 12 / 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Furniture / fish / bugs | 20 / 4 / 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Townsfolk (dialogue trees) | 6 + quest chain | 0 | 3 | 2 | 1 | 2 | 3 | 2 | 2 |
| Power suits (costumes today are cosmetic) | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Showcase levels | 3 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |

"Miniboss" today = an enemy the code labels or plays as one (champ Coach Klaxon, frost Chief Yodelmop, fold Shredder Shogun); only crumb/dune/stomp/carni/cloud set the `boss` flag.

### 0.2 Cross-cutting findings (true of all eight)

1. **One enemy brain per world.** Every enemy file extends a single local base (`Rival` in champ, `Foe` in crumb/frost/fold/dune/carni/cloud, `Unit` in stomp) whose verbs are `chase / patrol(radius) / strike / lob`. Variety is in the model and projectile, not in how the enemy occupies space. No enemy can be placed to make a rhythm; all use `Math.random` (3 to 16 calls per enemies.js), so none are replay-deterministic.
2. **Signature mechanic lives in one file and stops there.** hype.js (130 lines), heat.js (28), windup.js (144), lanes.js (326), beams.js (377), paper.js (392), rampage.js (371). Enemies, items, vehicles and terrain mostly ignore it. The expansion rule for this doc: **at least a third of every new list must read or write the world's signature state.**
3. **Land is props, not terrain.** 26 to 34 land defs per world, of which only 3 to 8 are actual walkable shapes (block, slope, hill, arch). Makers cannot build a whole level in-style. Fixed by the 60 universal shapes (Terrain stream) plus the signature lists here.
4. **Rides are reskins.** Every world has 5 to 8 rides, but most share the generic mount/vehicle handling; none has a drift kart except champ and fold.
5. **Nothing for the kits.** No track pieces, species, cards, furniture, critters, suits; townsfolk are 0 to 3 one-line NPC items.
6. **Originality flags in existing code** (for originality.lint): champ `Zamboni Brute`, `Zorb Ball`, `Jet-Ski` are trade names. Rename to **Rink Buffer Brute**, **Tumble Orb**, **Wave Scooter**.

### 0.3 Conventions used in the tables

- **Clockwork enemy** = runs on `$ai` non-native mode (PLAN3 3.3), phase from `ctx.time`, no RNG, `aggro:'never'` by default. Every one exposes the common props `speed`, `period`, `phase`, `pause`, plus the listed extras. Each is listed with a **Pattern** (what it does in space) and a **Read** (the tell that lets a player time it). All can be dropped into a `formation` part and all accept `$motion` path tracks.
- **Stomp column**: Y = bounce-kill, B = bounce only (no kill; usable as a moving spring), N = hurts from above.
- **P** = priority: P1 must ship for parity, P2 should, P3 nice.
- **Dep** = Wave 0/1 core required: Mo(tion), Ru(les), Wa(ter), Te(rrain ribbon/patch/poly), Cl(imb), Be(haviours), Ca(mera volumes), GL (game layer/save), K(art kit), Ba(ttle kit), Cd (cards), H(ome kit).
- **Battle type**: each world owns one of the 16 battle types and its 20 moves (move lists are in battle.md; names here are proposals to reconcile): champ **Vigor**, crumb **Sugar**, frost **Frost**, fold **Paper**, dune **Sun**, stomp **Titan**, carni **Cog**, cloud **Gale**. Species are given as evolution lines `A > B > C`; dual types in brackets.
- **Legend cards** are the 6 top-rarity cards in that world's booster for Shelf Scuffle; each gets one rule-bending keyword line.
- **Furniture set** = 20 pieces, of which at least 3 are **interactive** (marked *), i.e. do something when used in a home plot.
- **Power suit** = a pickup-granted transformation with one movement verb, one attack verb and one passive, lost on hit (PLAN3 section 4 "24 original power suits"; two per world).

---

# 1. CHAMP — Champions' Playground

**Identity to deepen:** everything is an *event with a score*. Other worlds have puzzles; champ has heats, brackets, records and a crowd. The Hype meter should be the currency that the whole world spends.

## 1.1 Audit (`src/franchises/champ/`, 12 files, 2,446 lines)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 16 | All `Rival` subclasses in enemies.js. 1 boss (The Grand Champion), 1 de-facto miniboss (Coach Klaxon). |
| Sports (goals.js + props.js) | 38 | 15 goals/targets, 23 balls/props. The strongest list in the game. |
| Contraptions (mechs.js) | 18 | 5 are start/finish/checkpoint markers; 3 are mini-golf decor. |
| Land | 34 | 6 are flat floor reskins (turf, pitch, clay, ice, hardwood, track). |
| Gear | 19 | Good spread (bat, racket, pogo, skateboard). |
| Spells | 6 | |
| Items | 6 | Thinnest item list of the eight. |
| Rides (rides.js) | 8 | Bobsled, Sprintbird, Race Kart 2, Ice Buffer, Tumble Orb, BMX, Monster Truck, Wave Scooter. |
| NPCs | 0 | No townsfolk at all. |
| Showcase | 1 | showcase.js, 67 lines. |

**Thin or samey**
- The world is a pile of *equipment*, not a *competition*: nothing in the folder tracks a bracket, heat, record, rival standing or medal table. `hype.js` only gives a 10 s gold buff.
- Enemies are sports mascots that chase you. A sports world should be the natural home of lane runners, timed servers and synchronised teams; it has none.
- No officials, athletes, fans or commentators to talk to. A stadium with no people.
- Balls are plentiful but goals do not chain (no "score in A then B" without hand-wiring).
- Floors are six reskins; no banked velodrome, no bowl, no stadium stand terrain you can run up.

## 1.2 Enemies

### Clockwork obstacle-course types (12)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Lap Pacer | Runs a closed `path_track` at constant speed, staying in its painted lane; leans in bends. | Lane colour = speed class; footstep SFX on beat. | Y | `lane`, `laps` (0 = forever) | P1 |
| Relay Four | Formation of 4 on one loop, evenly phased; only the **baton holder** hurts and can be stomped; baton passes at each exchange node. | Baton glows; pass is a 0.4 s hand-off pose. | Y (holder) | `team` colour, `exchangeNodes` | P1 |
| Hurdle Bounder | `hop` mode: fixed arcs between ground marks; airborne time and gap exact. | Crouch squash 0.3 s before each hop. | B | `hopLen`, `hopHeight` | P1 |
| Serve-Bot | `timed` sentry: fires a ball down a fixed lane every period; balls are stompable stepping stones in flight. | Ball toss rises before each serve. | N | `ballSpeed`, `burst` (1 to 5), `pattern` string e.g. `x.xx.` | P1 |
| Curl Stone Slider | Slides a straight line at constant speed, rebounds off end bumpers; never slows. | Sweeper brushes mark its lane. | B (rideable) | `rideable` | P1 |
| Beam Tumbler | Cartwheels along a line `pingpong`; holds a pose at each end for `pause`. Spinning limbs hurt; safe to stomp only in pose. | Arms up = about to tumble. | Y (pose) | `poseTime` | P1 |
| Rope Twins | Two fixed posts turning a skipping rope across a corridor; rope sweeps floor every period, with optional double-unders. | Rope shadow on floor; whistle on double. | N | `width`, `doubleEvery` | P1 |
| Punchbag Pendulum | `swing` on a fixed arc from an anchor; knocks player sideways (no damage option). | Chain creak at apex. | B | `arc`, `knockOnly` | P2 |
| Face-Off Orbiter | `circle` mode puck pup skating a fixed radius around a dot; radius pulses in/out on a second period. | Ice trail shows radius. | Y | `radius`, `pulse` | P2 |
| Synchro Diver | In water: ring of N surfaces, holds, dives in sequence. Surfaced swimmers are platforms; submerged ones bump swimmers. | Bubbles 0.5 s before surfacing. | B | `ringSize`, `sequence` | P2 (Wa) |
| Shot-Put Arc | Stationary thrower lobbing a heavy ball on an identical parabola every period; ball dents a marked landing pad (pad is a trigger). | Spin wind-up. | Y | `range`, `landChannel` | P2 |
| Crowd Wave | A row of seated fans that stand in a travelling wave; standing fans are 1 m higher platforms and shove sideways. | The wave itself. | B | `count`, `waveSpeed`, `dir` | P1 |

### New free-roaming and tactical (4, to make roles distinct)

| Name | Role | Behaviour |
|---|---|---|
| Goal Poacher | Thief | Ignores the hero; steals any loose ball and runs it to *your* goal. Counter by tackling or scoring first. Reads Hype: faster when you are golden. |
| Heckler | Debuffer | Sits in bleachers out of reach, drains Hype with boos while it has line of sight. Silence it with a thrown ball or by scoring. |
| Tag-Team Grappler | Pair | Two wrestlers; only the one in the ring fights, the other heals on the apron. Knock the active one into its partner to stun both. |
| Photo-Finish Sprinter | Racer | On sight starts a 40 m dash to a marked line; if it wins you lose a medal coin, if you win it drops double. Territory-leashed. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| Coach Klaxon (exists) | Miniboss | Keep; add drill phases that spawn Rope Twins and Hurdle Bounders in set patterns. |
| **The Unbeaten Mascot** | Miniboss | Giant foam-suit bird in a dodgeball court. Catches anything thrown from the front; only balls banked off the trampoline walls hit. 3 rounds, court shrinks. |
| The Grand Champion (exists) | Boss | Keep. |
| **Decathlon Rex** | Boss | Ten-event gauntlet in one arena: each phase is a 20 s micro-event against the boss (sprint, hurdles, long jump, javelin duel...). You win a phase by *out-scoring* it, not by hitting it; each won phase removes a medal from its chest. Lose 3 phases and it resets. Uses athletics.js events. |

## 1.3 Mechanisms

Signature family: **the Tournament layer** (a new `champ/tourney.js` that owns heats, brackets, records and spends Hype).

| Name | Sig | What it does | Props a maker tweaks | Combines with | P |
|---|---|---|---|---|---|
| Event Board | S | Declares a scored event: metric (time, distance, goals, style), medal thresholds, attempt count. Starts on touch or rule; ends by emitting `bronze/silver/gold` channels. | `metric`, `thresholds[3]`, `attempts`, `resetOnFail` | Rules (`objectiveDone`), GL (records saved per `$pid`) | P1 |
| Bracket Gate | S | A door with a visible 4/8-slot bracket; each won Event Board fills a slot; opens when the bracket is complete. | `slots`, `events` group | Rules, hub unlocks | P1 |
| Hype Turnstile | S | Passes only at N Hype stars; optionally spends them. | `stars`, `spend` | hype.js | P1 |
| Crowd Stand | S | A bleacher block full of fans that converts nearby stylish actions into Hype at a multiplier and physically throws streamers that become temporary ropes/platforms at 5 stars. | `multiplier`, `reward:'ropes'|'platforms'|'confetti'` | Climb | P1 |
| Record Ghost Pad | S | Records the player's best run through a marked segment and replays it as a translucent ghost to race. | `segment` group, `ghost:'best'|'maker'` | Challenge kit ghosts | P2 |
| Instant Replay Rewinder | S | Hit it and every `$motion` mover in its zone rewinds 3 s at double speed (deterministic because phase is time-based). Costs 2 Hype stars. | `zone`, `seconds`, `cost` | Mo | P2 |
| Shot Clock | | World-space countdown ring over an area; emits on expiry; resets when a ball scores. | `seconds`, `resetOn` | Rules | P1 |
| Ball Return Chute | | Collects any ball entering it and delivers it along a visible tube path to an outlet. | `tube` path | Mo | P1 |
| Tee Launcher Rail | | Rail that slides a carried ball/hero to a fixed speed for long-jump style launches. | `length`, `exitSpeed`, `angle` | | P2 |
| Vault Horse | | Springboard + horse: run-up speed sets launch height (rewarding long run-ups). | `gain` | Feel moves | P1 |
| Uneven Bars | | Swing bars (`climb:'bars'`) with giant-swing release at the top of the arc. | `spacing`, `count` | Cl | P1 |
| Rings Line | | Hanging rings to swing hand over hand; rings retract on a timer. | `retract` period | Cl, Mo | P2 |
| Slalom Gate Pair | | Pass on the correct side or lose time/Hype; chains into a course with total count. | `side`, `penalty` | Rules (`collectedAll`) | P1 |
| Scrum Sled | | Heavy push sled; pushing it down a marked lane to the line is an event. Rivals push back. | `mass`, `rivalForce` | | P3 |
| Penalty Wall | | Line of cut-out defenders that jump on a period; shoot over or under. | `period`, `jumpH` | | P2 |
| Sprinkler Pitch | | Turf section that goes slick on a timer (grass to wet) changing ball roll and footing. | `period`, `duty` | weather | P3 |

Total after expansion: 18 + 16 = 34 mechanisms, 6 signature.

## 1.4 Terrain and decor (target +30 signature, on top of the 60 universal shapes in "stadium" style)

Style materials for the universal set: mown-stripe turf, rubber track red, parquet, painted concrete, foam blue.

| Group | New pieces |
|---|---|
| Walkable shapes | Velodrome Bank (ribbon-swept 45 degree banked curve), Stadium Bowl quarter, Stand Staircase (wide, runnable), Grandstand Tier (stackable, scale-correct seat rows via `repeatAlong`), Long-Jump Sand Pit (soft landing, records distance), Pole-Vault Mat, Diving Tower (3/5/10 m platforms), Swim Lane Pool edge kit, Skate Bowl (full), Snake Run channel, Ninja Course truss kit (4 pieces), Climbing Boulder (net/holds collider) |
| Arena kit | Tunnel Entrance, Dugout, Press Box, Floodlight Mast (casts cone at night), Podium Stage, Commentary Booth, Flag Row (world wind), Sponsor Hoarding (text prop), Net Fence curve, Turnstile Row, Trophy Cabinet (displays earned medals from save) |
| Small decor | Water Cooler, Kit Bag pile, Chalk Bucket, Bench, Whiteboard Tactics (text prop), Cone Stack, Towel Rack, Starting Blocks, Lane Number cubes, Pennant String |

## 1.5 Items (6 today → 16)

| Item | Effect | P |
|---|---|---|
| Gold / Silver / Bronze Rosette | Three-tier collectible awarded by Event Boards; persisted in save, shown in Trophy Cabinet. | P1 |
| Chalk Pouch | 20 s: no slip on ice/wet, +grip on bars and walls (longer wall-slide). | P1 |
| Energy Gel | Instantly fills one Hype star. | P1 |
| Sweatband | Passive while held: sprint does not decay on turns. | P2 |
| Captain's Armband | Nearby friendly NPC athletes follow and assist for 30 s. | P2 |
| Yellow Card | Throwable: target enemy is "booked" and frozen 4 s; a second card removes it. | P2 |
| Stopwatch | Freezes Shot Clocks and event timers for 5 s. | P1 |
| Lucky Laces | One free retry of the current Event Board attempt. | P2 |
| Foam Finger Beacon | Plant it: the crowd's Hype multiplier doubles in a 10 m ring. | P3 |
| Season Ticket | Key-type item for Bracket Gates across a game (GL flag). | P2 |

## 1.6 Vehicles, kart and track

| Ride | Class | What is distinct | P |
|---|---|---|---|
| **Podium Racer** (kart) | Drift kart | Balanced all-rounder; the kit's reference kart. Unique trait: mini-turbo charges 15% faster while Hype is 3+ stars. | P1 |
| **Trickdeck** (class-unique) | Board (trick skateboard) | Ollie, grind on any rail collider, manual; trick chains feed Hype and a speed bank that releases on landing. Replaces the current flat Skateboard gear feel. | P1 |
| Tandem Velo | Bike | Two-seater: a follower NPC or pal adds pedal power; drafts hard. | P2 |
| Scull Shell | Boat | Rowing rhythm: tap on the beat for speed, off-beat stalls. | P2 |
| Hang-Ten Hoverboard | Hover | Stadium-only magnet strips let it ride walls. | P3 |
| Existing 8 | — | Retune onto `defineVehicle` classes so Bobsled (sled), BMX (bike), Monster Truck (buggy), Wave Scooter (jetski) genuinely differ. | P1 |

**Track pieces (8):** Stadium Start Grid (with crowd and lights), Velodrome Bank 90, Pit Lane Split (slower path that grants an item), Hurdle Rumble Strip (row of low hurdles to hop or lose speed), Half-Pipe Straight (wall-ride either side), Ski-Jump Glide Ramp, Ice Rink Chicane (low grip tile), Podium Finish Arch.
**Kart track: "Champions' Circuit"** — the kit's home track (PLAN3 flavour line). A three-sector lap: athletics oval with banked velodrome ends, a dive through the swimming hall on a pool-deck shortcut, and the ski-jump glide back into the stadium. Wide, readable, drift-friendly: the tutorial cup opener.

## 1.7 Battle, cards, home, critters

**Species (Vigor type, 12):**

| Line | Types | Hook |
|---|---|---|
| Sprintlet > Dashound > Velocipaw | Vigor | Ability *False Start*: always acts first on turn 1. |
| Gloveling > Mittank > Keeperus | Vigor/Stone | *Clean Sheet*: takes half damage from the first hit each turn. |
| Shuttlechick > Birdieflit > Smashwing | Vigor/Gale | *Rally*: each consecutive use of the same move +20% power. |
| Whistlepip > Refflet > Umpirion | Vigor/Sound | *Red Card*: on switch-in, foe's last-used move is disabled for 2 turns. |

**Legend cards (6):** The Grand Champion (*Title Defence*: returns to hand instead of the shelf when beaten once); Decathlon Rex (*All-Rounder*: counts as every keyword); Coach Klaxon (*Drill*: your other cards attack twice this turn, then rest); The Unbeaten Mascot (*Catch*: negates the first attack against it each turn); Golden Ball (*Hat-Trick*: third hit this turn wins the slot outright); Crowd Roar (*Hype*: +1 energy for each card you played this turn).

**Furniture set "Locker Room" (20):** Podium Bed, Locker Wardrobe, Trophy Shelf* (shows your real medals), Scoreboard Clock* (shows playtime/records), Bench Sofa, Gym Mat Rug, Punchbag* (hit for combo counter), Mini Hoop* (throw anything), Treadmill* (run in place), Water Cooler, Pennant Wall, Kit Hamper, Whistle Lamp, Foam Roller Stool, Medal Hook Rack, Turf Rug, Net Curtain, Chalk Table, Cone Side-Table, Champion Banner.

**Fish (4):** Lane Minnow (swims straight lines), Whistle Carp, Medal Koi (gold/silver/bronze variants), Relay Eel (caught in fours). **Bugs (4):** Sprint Beetle (must be chased down), Hurdle Hopper cricket, Pom-Pom Moth, Scorekeeper Ant (trail of numbered ants).

## 1.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Marshal Tibbet | Head steward | Explains Event Boards; hands out Season Ticket. |
| Juno Splitsecond | Rival sprinter | Recurring friendly rival; challenges to races (`startRace`). |
| Old Bartram "Bench" Crewe | Retired coach | Teaches moves (moveset tutorial dialogue). |
| Pom & Pip Tasselby | Cheer captains | Sell Hype items; set style challenges. |
| Dr. Lindqvist | Physio | Heals; sells Chalk and Gel. |
| Rollo Vox | Commentator | Flavour: narrates the player's save stats ("that's 14 golds!"). |

**Quest chain "The Unclaimed Cup" (5 steps):** (1) Marshal Tibbet: the Cup has no winner because the final was never finished; qualify by earning any 3 bronzes. (2) Juno: beat her 200 m ghost. (3) Bench Crewe: find his 4 lost playbook pages hidden on the Ninja Course. (4) Pom & Pip: reach 5 Hype stars in front of a full Crowd Stand. (5) Bracket Gate opens: face Decathlon Rex; reward Golden Champ suit unlock + legend card.

## 1.9 Power suits, music, showcases

| Suit | Move verb | Attack verb | Passive |
|---|---|---|---|
| **Pole-Vaulter** | Hold jump while running: plant pole and vault 2.5x height; pole can bridge a 4 m gap as a temporary beam. | Pole sweep (wide, low). | No fall damage/stagger. |
| **Goalkeeper** | Dive (long horizontal lunge, i-frames). | Catch and return: any projectile caught in a dive is thrown back at 2x. | Carried balls never drop on hit. |

**Music:** brass-and-drumline stadium march, 126 BPM. Layers: snare cadence (base), sousaphone bass (moving), trumpet fanfare stabs (per Hype star), crowd clap layer that locks to the player's footfalls at 5 stars; a 4-bar "final lap" double-time variation driven by timers under 15 s.

**Showcases:**
1. *Tight course* — **"Qualifier Heat 7"**: a 90 s ninja-course sprint built from Rope Twins, Hurdle Bounders, Uneven Bars and Crowd Wave platforms, three medal times, ghost pad.
2. *Open explore* — **"Olympiad Village"**: a hub campus with 8 Event Boards scattered over pool, track, rink and skate bowl; Bracket Gate in the centre; all six townsfolk.
3. *Signature* — **"The Roar"**: a vertical stadium climb where the only way up is Hype: Crowd Stands throw streamer ropes at 5 stars, Hype Turnstiles gate each tier, Hecklers drain you.

**Budget:** +28 land, +16 enemies, +2 bosses/minibosses, +16 mechanisms, +10 items, +5 rides, +8 track = **~+95 parts** (plan: ~+100).

---

# 2. CRUMB — Crumb Kingdom

**Identity to deepen:** you are tiny in a kitchen where *matter changes state*. Heat and chill should be a full phase system (solid / soft / liquid / steam) that terrain, water, enemies and vehicles all obey: the "giant-kitchen physics, soup lakes" of the plan.

## 2.1 Audit (`src/franchises/crumb/`, 14 files, 1,759 lines — smallest codebase of the eight)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 14 + 2 bosses (Fridge Yeti, Head Chef's Gloves) | All `Foe`. |
| Mechanisms | 19 (+4 hidden) | Only 6 read heat: Butter Slab, Jelly Mould, Ice Cube Raft, Kettle Geyser, Thermometer, Freezer Vent. |
| Land | 29 | Mostly single props (teacup, mug, salt shaker). |
| Gear / spells | 15 / 7 | |
| Items | 12 + 3 NPCs | |
| Rides | 7 | Wind-up Mouse, Butter-Dish Sled, Sugar Ant, Teacup Paddler, Soap Bubble, Cupcake-Case Copter, Flying Saucer. No kart. |
| Showcase | 1 | |

**Thin or samey**
- `heat.js` is 28 lines: a scalar field with no states. Butter melts and jelly sets, and that is the whole chemistry. Nothing boils, nothing bakes, nothing caramelises, steam does nothing.
- "Dishwater" is the only liquid. A kitchen should have soup, syrup, oil, milk, batter, each behaving differently.
- No scale drama: almost no giant appliances you go *inside* (oven interior, fridge shelves, dishwasher, drawer).
- Enemies are cutlery that chase. Food should roll, pop, rise and set on timers.
- Land is ornaments on a flat counter; little you can build an actual course from.

## 2.2 Enemies

### Clockwork (11)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Rolling Pin Patrol | A pin rolls a straight lane `pingpong`, flattening anything; jump it or duck into a groove. | Flour dust trail. | N | `width` | P1 |
| Toast Popper | Toaster that ejects a toast slab every period; the slab is a platform at apex for 1 s, then falls. | Element glow ramps red. | B (toast) | `height`, `hang` | P1 |
| Pea Conveyor | A line of peas rolling down a fixed path in single file with exact gaps. | Rattle rhythm. | Y | `gap`, `count` | P1 |
| Meatball Orbit | `circle`: 1 to 4 meatballs on a rotating spaghetti arm around a plate. | Strand shows radius. | N | `arms`, `radius` | P1 |
| Whisk Top | Spins in place then dashes a fixed distance on a period, like a spinning top between marks. | Wobble before dash. | Y (when still) | `dashLen` | P1 |
| Egg Timer Walker | `pace` walker with a visible dial; at zero it stops and rings a shock ring, then rewinds. Everyone can see the countdown. | The dial. | Y | `ring` radius | P1 |
| Kettle Puffer | Stationary: emits a steam column on a period; steam lifts the hero (not damage) unless `scald`. | Whistle pitch rises. | N | `scald`, `lift` | P1 |
| Dumpling Hopper | `hop` in fixed arcs across liquid; each landing leaves a 3 s floating dumpling platform. | Splash ring. | B | `trail` | P2 |
| Pasta Slinky | Fusilli that flips end over end down stairs on a fixed cadence. | Sproing SFX. | Y | `stepLen` | P2 |
| Cutting-Board Chopper | Knife that chops down a row of marks in sequence (1,2,3,4 then back); safe squares obvious. | Shadow lands first. | N | `marks`, `order` string | P1 |
| Sugar Mite Column | Formation: ants carrying sugar cubes along a path; cubes are stepping stones riding on their backs. | — | B | `count`, `carry` | P2 |

### New free-roaming and tactical (4)

| Name | Role | Behaviour (reads heat) |
|---|---|---|
| Dough Golem | Phase tank | Soft and absorbing (attacks sink in) when cool; near heat it **bakes** into a brittle crust that shatters in one pound. Lure it to a hob. |
| Butter Sprite | Trail-layer | Skates leaving a slick trail; in cold it is slow and solid, in heat it melts into a puddle that slides away and re-forms elsewhere. |
| Popcorn Kernel Pack | Swarm | Harmless kernels that **pop** into bouncing hazards when heated; chilled, they are throwable pellets. |
| Fizz Tablet | Water hazard | Dropped in any liquid it becomes a foaming jet that pushes swimmers upward; dry, it is inert and carryable. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| **Souffle Sultan** | Miniboss | Rises (and gains a tier of arena height) while the oven is hot; loud impacts (pound, bell) collapse him. Fight is climbing his own rising body to ring the timer bell. |
| **The Blender Baron** | Miniboss | Arena is a blender jug: a rotating blade floor on a readable cycle, a vortex liquid phase where you swim against current to throw fruit into the lid switch. |
| Fridge Yeti (exists) | Boss | Keep; give phase 2 where shelves slide on `$motion`. |
| Head Chef's Gloves (exists) | Boss | Keep; add recipe phase: the Gloves call ingredients and the player must knock the right ones into the pot to scald them. |

## 2.3 Mechanisms

Signature family: **Phase Cooking** (extend heat.js into `phase.js`: every reactive part has states `frozen / set / soft / molten / steam` with thresholds; a debug overlay shows the field in the editor).

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Soup Lake | S | Water body with a `recipe`: **broth** (normal swim), **syrup** (slow, sticky, no dive), **oil** (frictionless surface skim, cannot swim down), **milk** (opaque: no underwater vision), **batter** (sets into solid cake when heated: cross it liquid, bake it into terrain). | `recipe`, `tempReact` | Wa (all volume shapes), phase | P1 |
| Chocolate Block | S | Solid; softens (sinking, slow) then melts into a flow that pours downhill and re-sets where it cools: makers "cast" bridges by pouring into a mould. | `meltAt`, `flowRate`, `mould` group | Te, phase | P1 |
| Dough Mound | S | Rises when warm (lift, up to 4x height), bakes solid when hot (permanent platform), deflates when struck. | `maxRise`, `bakeAt` | Rules (`stoodOn`) | P1 |
| Steam Vent Grid | S | Steam from any heated liquid surface rises as an updraft; lids (pot lid part) trap it and build pressure that launches the lid as a lift. | `pressure` | flight, Mo | P1 |
| Caramel Glass | S | Sugar heated becomes clear caramel: a see-through wall that shatters when chilled then struck. | `shatterChannel` | Rules (`broken`) | P2 |
| Ice Tray | S | Fill any 6 cells with liquid, chill, and it ejects 6 cubes (float, carry, melt). A block factory for puzzles. | `cells` | Wa, carry | P2 |
| Oven Interior | | Walk-in room part with a door, racks (platforms on rails) and a heat cycle on a visible dial; glows before each bake burst. | `cycle`, `burst` | Ca (fixed cam volume) | P1 |
| Fridge Shelves | | Walk-in cold room; shelves slide out on channels; door light toggles dark/light. | `shelves` | gloom light rules | P2 |
| Drainer Rack | | Plates on edge forming a row of thin walls to wall-kick between. | `count`, `gap` | Feel (wall kick) | P1 |
| Salad Spinner | | Rideable centrifuge: hold on to charge, release to be flung along its exit tangent. | `exitAngle`, `power` | | P1 |
| Pasta Rope | | Hanging spaghetti to climb and swing; cooks limp in heat (longer, swingier). | `length` | Cl (rope) | P1 |
| Colander Dome | | Lets liquid and beams through, not actors; flips on a channel. | | Wa, dune beams | P2 |
| Egg Slicer Gate | | Wires close on a timer; passable between wires at exact phase. | `period` | | P2 |
| Scales | | Two-pan balance: weight on one raises the other; emits when balanced within tolerance. | `tolerance`, `channel` | carry, Rules | P1 |
| Pop-Up Timer | | Kitchen timer: twist to set 5 to 60 s; emits on ring; ticking speeds up. Visible everywhere. | `max` | Rules | P1 |
| Sponge Block | | Absorbs adjacent liquid (lowers local water body), squeezes it back when pounded. | `capacity` | Wa (`waterLevel`) | P2 |
| Lazy Susan | | Large turntable that carries everything on it; speed by channel. | `speed` | Mo | P2 |

Total: 19 + 17 = 36 mechanisms, 6 signature.

## 2.4 Terrain and decor (+38)

Style for universal shapes: sponge-cake (soft crumb sides, iced tops), biscuit (stamped edges), tile, wood board, porcelain.

| Group | New pieces |
|---|---|
| Walkable shapes | Layer Cake Terrace (stackable, iced top any colour), Swiss Roll Spiral ramp, Baguette Beam (long, scale-correct), Waffle Grid (climbable `net` face), Pretzel Loop (walk-through knot), Cheese Block with tunnels, Pancake Stack steps (n stack), Biscuit Cliff, Noodle Bridge (sags), Stacked Plates tower (wobbles), Ladle Slide, Fork Ladder (`ladder`), Ribbon Lasagne (terrain_ribbon preset) |
| Appliance scale set pieces | Stand Mixer, Fridge Face (door opens), Oven Front, Sink with Plug (drains via rule), Dishwasher Rack room, Toaster Block, Kettle Mountain, Spice Rack Cliff (climb the labels), Recipe Book Ramp (open book), Cereal Box Tower, Fruit Bowl crater |
| Decor | Sprinkle scatter, Icing Drip trim (auto-fits edges), Crumb Rubble, Flour Drift (soft, leaves footprints), Tea-Stain decal, Fridge Magnet letters (text prop), Napkin Flag, Candle (heat source, lightable), Lollipop Tree, Sugar-Cube Brick wall kit (4), Jam Puddle (sticky decal) |

## 2.5 Items (12 → 20)

| Item | Effect | P |
|---|---|---|
| Chili Charm | Hero becomes a walking heat source (R 3 m) for 15 s: melts, bakes, pops. | P1 |
| Mint Leaf | Hero becomes a chill source for 15 s; walk on liquids by freezing a path. | P1 |
| Baking Powder | Throw on Dough/batter: instant full rise. | P1 |
| Syrup Bottle | Squirt a sticky patch: enemies and props stick; also a wall you can climb. | P2 |
| Oven Glove Token | Carry hot objects (heated cubes, coals) without damage. | P2 |
| Salt Pinch | Throwable: shrinks slug/jelly enemies, melts ice instantly. | P2 |
| Honey Drop | Slow-heal over 10 s and attracts critter-type enemies to where it is dropped. | P3 |
| Golden Whisk | Key item for the quest chain (GL flag). | P2 |

## 2.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Biscuit Tin Bolt** (kart) | Drift kart | Heavy, high top speed, wide drift; lid shield blocks one item hit per lap. | P1 |
| **Fizz Bottle Rocket** (class-unique) | Rocket | Shake to charge (hold), release for a ballistic arc with steerable descent; fuel = fizz, refilled at Soup Lakes. | P1 |
| Gravy Boat | Boat | Rides any recipe liquid; fast on oil, slow in syrup; pours a slick behind it. | P1 |
| Pizza-Cutter Unicycle | Bike | Slices through soft terrain (dough, butter) leaving a walkable groove. | P2 |
| Colander Sub | Submarine | Sinks in broth, cannot enter syrup; headlamp for milk. | P2 (Wa) |
| Existing 7 | — | Map to classes (sled, glider/copter, hover saucer). | P1 |

**Track pieces (8):** Countertop Straight (tile seams as rumble), Rolling-Pin Roller Bridge (rotating road), Spilled-Syrup Slow Patch, Hob Ring Corner (lit rings burn, cycle readable), Sink Plunge (underwater dip with whirl), Whisk Corkscrew, Cereal Bowl Banked Bowl, Chopping-Board Jump with falling knife gates.
**Kart track: "Sunday Roast Raceway"** — countertop to hob (timed burners), down the sink drain underwater, up the dish rack corkscrew, through the open oven (speed pads on the racks) and across a cooling-rack bridge to the finish.

## 2.7 Battle, cards, home, critters

**Species (Sugar type, 12):**

| Line | Types | Hook |
|---|---|---|
| Crumbkin > Biscuitten > Shortbrute | Sugar/Stone | *Crumble*: drops a guard hazard when hit hard. |
| Jellip > Wobblot > Aspicor | Sugar/Water | *Set*: defence doubles on turns it did not move first. |
| Peppit > Chilimp > Scovillain | Sugar/Fire | *Aftertaste*: its burns deal damage twice. |
| Lollibat > Sherbat > Sorbetwing | Sugar/Frost | *Brain Freeze*: foe hit by its Frost moves cannot use priority moves next turn. |

**Legend cards (6):** Fridge Yeti (*Chill*: enemy cards entering play arrive rested); Head Chef's Gloves (*Recipe*: if you played 3 different keywords this turn, draw 2); Souffle Sultan (*Rise*: +1/+1 each turn it is not attacked, resets when hit); The Blender Baron (*Puree*: shuffles all four enemy slots); Golden Spoon (*Serve*: give any card +2 power, it is discarded at end of turn); Nana Nibbles (*Second Helping*: replay the last non-legend card from your shelf).

**Furniture set "Patisserie" (20):** Macaron Pouffe, Layer-Cake Bed, Biscuit Table, Wafer Chair, Teapot Lamp* (pours light on/off), Jelly Sofa* (bounces), Fridge Wardrobe, Oven Hearth* (cooks fish/crops into consumables), Spice Rack Shelf, Cookie Clock, Icing Curtain, Doily Rug, Sugar-Cube Stool, Whisk Coat Stand, Cupcake Planter, Cutting-Board Desk, Jam-Jar Aquarium* (displays caught fish), Rolling-Pin Bench, Gingham Wallpaper, Tile Floor.

**Fish (4):** Noodle Eel, Soup Guppy (colour depends on the lake recipe), Syrup Sucker (only bites in syrup), Tea-Leaf Ray. **Bugs (4):** Sprinkle Beetle (7 colours), Crumb Weevil, Sugar Moth (drawn to candles), Fruit Fly Swarm (catch all at once with a bowl).

## 2.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Nana Nibbles (exists) | Baker | Cooking shop; recipes from critters and crops. |
| Sir Sprinkleton (exists) | Knight of the Cake | Combat trainer. |
| Pip Pepperpot (exists) | Spice courier | Sells Chili Charm, Mint Leaf. |
| Madame Brulee | Sugar glassblower | Explains Caramel Glass; crafts keys from sugar. |
| Osgood Strainer | Plumber of the Sink | Controls water level via quest. |
| Little Morsel | Lost crumb child | Hide-and-seek collectible NPC (5 spots). |

**Quest chain "The Birthday Nobody Baked" (6 steps):** (1) Nana: the kingdom's cake is unbaked because the oven is cold; fetch 3 Recipe Pages. (2) Pip: light the four hobs in order (channel puzzle). (3) Osgood: drain the sink to recover the Golden Whisk. (4) Madame Brulee: cast a caramel bridge to the Stand Mixer and whisk the batter lake. (5) Bake the batter lake into a cake island and climb it as Souffle Sultan rises beside you. (6) Light the candle on top: party cutscene, furniture set unlocked.

## 2.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Jelly Suit** | Squash-and-stretch triple-height bounce after any pound; squeeze through 0.5 m gaps and grates. | Body-slam wobble (AoE knockback). | Immune to sticky and to fall stagger; melts off in heat. |
| **Hot Sauce Suit** | Dash leaves a 3 s fire trail that melts/bakes; rocket-jump when dashing downward. | Flame breath cone. | Walk on molten chocolate and hobs; extinguished by water. |

**Music:** playful kitchen-percussion waltz that flips to 4/4 when running; 108 BPM. Instruments: spoons, pot lids, glass harmonica, pizzicato strings, clarinet lead. Heat layer: bubbling filter-swept bass grows with local temperature; chill layer: celesta arpeggios. Boss: frantic "dinner rush" with ticking timer.

**Showcases:**
1. *Tight course* — **"Five-Minute Fry-Up"**: a hob-top gauntlet timed by Pop-Up Timers: Toast Poppers, Chopper rows, Meatball Orbits over an oil lake.
2. *Open explore* — **"The Great Pantry"**: a towering shelf world (Spice Rack Cliff, Cereal Box Towers, Fridge interior), six townsfolk, 60 sugar coins, fishing in three recipes.
3. *Signature* — **"Bake the Bridge"**: every obstacle is solved by changing state: pour chocolate into moulds, rise dough lifts, set a batter lake, trap steam to launch lids.

**Budget:** +38 land, +15 enemies, +2 minibosses, +17 mechanisms, +8 items, +5 rides, +8 track = **~+150** with universal-style variants counted by the Terrain stream.

---

# 3. FROST — Frostfiddle Peaks

**Identity to deepen:** *momentum and the mountain*. Ice slides, avalanche runs and warmth management: a world about going downhill fast and uphill carefully, with snow as a material the player shapes.

## 3.1 Audit (`src/franchises/frost/`, 13 files, 2,086 lines)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 14 + Chief Yodelmop (miniboss) + Grandmother Glacier (boss) + Snow Golem ally | All `Foe`. |
| Mechanisms | 17 (+2 hidden) | Avalanche Trigger, Ski-Lift, Thin Ice, Blizzard Zone are the good ones. |
| Land | 31 | 9 decor (pine, bunting, snowman...), 6 slope-ish. |
| Gear / spells | 13 / 8 | |
| Items | 13 + 2 NPCs | |
| Rides | 6 | Yak, Husky Sled, Toboggan, Snow Hare, Snow Skimmer, Aurora Moth. No kart. |
| Showcase | 1 | |

**Thin or samey**
- The world has a Sled Chute and a Half-Pipe but no *slide system*: no banked chute pieces, no ice tube, no rails. One avalanche trigger, not avalanche *runs*.
- Warmth is a drain meter with refill stations: a tax, not a mechanic. Nothing interesting happens when cold or warm except damage.
- Rolling snowball growth (the best idea in the folder) is used by 2 items; snow cannot be piled, dug or packed into terrain.
- Ice is one slippery material; no thin/thick/black ice gradation, no breakable ice sheets over water, nothing under the ice.
- Aurora is decor only.

## 3.2 Enemies

### Clockwork (11)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Slalom Skier | Carves a fixed sine down a slope lane, respawns at the top on a period: a moving gate to weave through. | Pole plants on each turn. | Y | `amplitude`, `wavelength` | P1 |
| Icicle Row | Ceiling icicles drop in sequence left to right, regrow; pattern string. | Crack + shimmer 0.5 s. | N | `pattern`, `regrow` | P1 |
| Curling Penguin | Slides on its belly in a straight line between two marks, rebounding; rideable. | Honk at each turn. | B | `rideable` | P1 |
| Snow Roller | Snowball rolling a closed path, growing with distance then shedding at a reset node: size (and jump height needed) varies predictably along the loop. | Size itself. | N | `growRate`, `maxR` | P1 |
| Chairlift Swinger | Enemy seated on chairs of a lift loop, kicking as it passes; evenly phased. | Chair spacing. | Y | `everyNth` | P2 |
| Geyser Marmot | Pops from one of N burrows in a fixed order (whack pattern). | Snow puff at next hole. | Y | `order` | P1 |
| Aurora Ribbon | A wisp that flows a path in the air; touching it while it is green boosts, while red hurts; colour cycles on a period. | Colour. | N | `cycle` | P1 |
| Frost Breather | Stationary statue exhaling a freezing cone on a duty cycle; frozen hero slides uncontrollably (a movement modifier, not damage). | Inhale animation. | N | `duty`, `range` | P1 |
| Pendulum Lantern Bat | Hangs and swings a lantern arc; inside its light warmth refills (a friendly hazard). | Light pool. | B | `arc`, `warm` | P2 |
| Ice Skater Pair | Two skaters tracing a figure-eight in counter-phase; cross point alternates. | Blade lines on ice. | Y | `size` | P2 |
| Ram Charger Gate | Ram that charges a fixed corridor every period and walks back slowly (asymmetric timing). | Hoof scrape 0.6 s. | N (Y from behind) | `chargeSpeed`, `returnSpeed` | P1 |

### New free-roaming and tactical (4)

| Name | Role | Behaviour |
|---|---|---|
| Drift Burrower | Ambusher | Travels under snow terrain as a moving bump (visible), cannot cross ice or rock: herd it with terrain. |
| Thaw Thief | Resource enemy | Steals warmth from campfires (puts them out) rather than attacking; chase it down or lose the checkpoint warmth. |
| Echo Yodeller | Avalanche caller | Yodels at the mountain: after 3 uninterrupted calls triggers the nearest Avalanche. Interrupt by hitting or with Alphorn. |
| Glassback Tortoise | Mirror shell | Ice-armoured; projectiles ricochet off; melts down near any fire into a tiny fast runner. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| Chief Yodelmop (exists) | Miniboss | Keep. |
| **The Cornice King** | Miniboss | A giant overhanging snow-lip with a face. Fought entirely downhill: he chases as a rolling avalanche front while you slide a chute; steer through slalom gates that drop boulders on him. Three chute sections. |
| Grandmother Glacier (exists) | Boss | Keep; add the Sun Mirror melt puzzle per phase. |
| **Aurora Stag, Lantern of the North** | Boss | Night arena on a frozen lake. Its antlers paint aurora ribbons across the sky that become wind lanes and laser walls; the ice thins where ribbons touch down. Break thin ice under it to dunk and chill it; final phase under the ice in a free-swim blob. |

## 3.3 Mechanisms

Signature family: **Snowcraft and Slide** (snow as a buildable material; ice slides as a track system).

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Slide Chute kit | S | Ribbon-swept half-tube with bank; hero enters slide state (steer, hop, brake); speed carries out. Pieces auto-snap. | `width`, `bank`, `friction`, `speedCap` | Te (terrain_ribbon), Ca (rail/slide cam) | P1 |
| Avalanche Run | S | A path-authored avalanche: front advances along a path at a set speed when triggered, burying parts tagged `$tags:buryable` and re-shaping the snow terrain_patch behind it (new routes). | `path`, `speed`, `reshape` | Mo, Te patch, Rules | P1 |
| Snow Packer | S | A spot where rolled snowballs can be packed: 1 ball = step, 3 = pillar, 6 = ramp. Player-built terrain, melts on a timer or by heat. | `shapes`, `melt` | carry, Rules | P1 |
| Hearth Ring | S | Warmth as a *resource you carry*: light it, and warmth radius grows with fuel logs; warm zones melt thin ice, wake frozen NPCs, soften snow. | `fuel`, `radius` | weather warmth | P1 |
| Freeze Ray Icicle | S | Water volumes hit by cold freeze into walkable ice (surface only or solid); hot springs undo it. | `depth` | Wa | P1 |
| Aurora Loom | S | At night emits a ribbon between two looms: a glide lane in the sky (boost) whose colour maps to a channel. | `colour`, `channel` | cloud lanes, clock | P2 |
| Ice Sheet (graded) | | White (grip), blue (slippery), black (frictionless, invisible patches), thin (breaks after 0.6 s) | `grade` | Feel | P1 |
| Under-Ice Lake | | Water body with an ice lid: air pockets, breakable windows, fish visible from above. | `lid`, `pockets` | Wa | P1 |
| Gondola Line | | Path-following cabin with walkable roof and interior; stops at stations on rules. | `stations` | Mo | P1 |
| T-Bar Tow | | Grab it to be dragged uphill at speed; let go to keep momentum. | `speed` | Cl | P2 |
| Ice Climbing Wall | | `climb:'net'` only with Ice Pick gear or Chalk; otherwise slide off. | `needs` | Cl | P1 |
| Snow Bridge | | Looks solid, collapses after N crossings. | `uses` | Rules | P2 |
| Wind Scour Gap | | Lateral gust on a period across a ridge; snow fences block it. | `period`, `force` | weather | P2 |
| Frozen Bell | | Encased; thaw then ring to emit; ringing causes icicles in range to fall. | `channel`, `range` | Rules | P2 |
| Sauna Hut | | Checkpoint + full warmth + steams you (5 s immunity to freeze). | | GL checkpoint | P2 |
| Log Flume Splitter | | Chute junction switched by a lever or channel. | `channel` | Slide kit | P2 |

Total: 17 + 16 = 33 mechanisms, 6 signature.

## 3.4 Terrain and decor (+36)

Universal-shape style: packed snow (soft bevel, sparkle), blue glacier ice, grey granite with snow caps (snow cap auto-applied to up-facing faces), timber.

| Group | New pieces |
|---|---|
| Walkable | Chute Straight / Curve / S-Bend / Drop / Jump / Funnel (6, ribbon presets), Ice Tube (enclosed), Glacier Crevasse (wall-kick shaft), Serac Tower, Snow Cornice overhang, Frozen River ribbon, Ice Cave arch kit (3), Ridge Knife-Edge, Summit Cairn peak, Log Bridge, Rope-and-Plank Bridge, Timber Stair |
| Village kit | Chalet variants (3), Bell Tower, Market Stall, Sauna Hut shell, Sled Rack, Ski Fence, Woodpile, Ice-Fishing Hut, Bandstand, Lantern Post |
| Decor | Snow-laden Pine (shakes snow when hit), Ice Sculpture (4), Aurora Sky Band (sky prop), Frozen Bubble Wall, Hoarfrost Grass, Ski Tracks decal, Footprint decals, Snow Lantern, Yeti Totem |

## 3.5 Items (13 → 21)

| Item | Effect | P |
|---|---|---|
| Hand Warmer | Carryable warmth (R 2 m) for 30 s; throw to thaw. | P1 |
| Wax Block | Next slide: +30% speed cap, perfect grip in turns. | P1 |
| Crampon Charm | 20 s: full grip on all ice grades and Ice Climbing Walls. | P1 |
| Snow Globe | Throw: freezes water and enemies in a 4 m sphere for 5 s. | P1 |
| Fire Log | Fuel for Hearth Rings; carryable; a log that has been in water will not light until dried at a fire. | P2 |
| Avalanche Whistle | One-shot: triggers the nearest Avalanche Run on purpose. | P2 |
| Yodel Scroll | Echo-locate hidden collectibles (rings pulse toward them). | P3 |
| Northstar Compass | Quest key; points to Aurora Looms at night. | P2 |

## 3.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Sleighbell Sprinter** (kart) | Drift kart | Runners not wheels: best-in-class on ice/snow, poor on tarmac; drift sparks become snow plumes that briefly blind followers. | P1 |
| **Powder Plank** (class-unique) | Board (snowboard) | Carve edge-to-edge for speed, grab tricks off jumps, rides Slide Chutes and rails; switch stance. | P1 |
| Piste Basher | Tank/tracked | Slow, climbs any slope, grooms snow into a fast corduroy track behind it for others. | P2 |
| Ice Yacht | Sail/hover | Wind-powered on ice; tacks; extremely fast downwind. | P2 |
| Bathy-Bauble | Submarine | Under-Ice Lake explorer with an ice-breaker nose to surface anywhere. | P3 (Wa) |
| Existing 6 | — | Toboggan/Husky Sled onto sled class with distinct weight; Snow Skimmer to hover. | P1 |

**Track pieces (8):** Bobsled Chute Section (banked half-tube), Ice Cave Tunnel with stalactite gates, Frozen Lake Open Ice (free line, thin-ice shortcuts that break after lap 1), Mogul Rumble Field, Ski-Jump Glide, Avalanche Gallery (roofed section with timed snow dumps), Chalet Village Hairpin, Aurora Anti-Grav Ribbon.
**Kart track: "Yodelhorn Descent"** — a point-to-point-feeling lap that is almost all downhill: summit start, bobsled chute, frozen lake, village hairpins, and a gondola-pulled anti-grav aurora ribbon back to the top.

## 3.7 Battle, cards, home, critters

**Species (Frost type, 12):**

| Line | Types | Hook |
|---|---|---|
| Snoflet > Flurrowl > Blizzowl | Frost/Gale | *Whiteout*: sets snow field on entry (accuracy down for non-Frost). |
| Pebblice > Glacub > Glaciursa | Frost/Stone | *Thick Ice*: immune to critical hits. |
| Yodelkid > Yodelram > Alphornox | Frost/Sound | *Echo*: sound moves repeat at half power next turn. |
| Emberkit > Hearthfox > Aurovulp | Frost/Fire | *Thaw*: cures freeze on allies when switching in; rare dual type. |

**Legend cards (6):** Grandmother Glacier (*Advance*: each turn pushes the opposing card one slot along); Aurora Stag (*Northlight*: all your cards gain a random keyword each turn); The Cornice King (*Avalanche*: when it falls, deal its power to every card); Chief Yodelmop (*Call*: summon a 1/1 Snowball Imp to every empty slot); Snow Golem (*Rebuild*: returns at 1 health if you control a Frost card); Fiddler Fennick (*Reel*: swap any two cards, either side).

**Furniture set "Chalet" (20):** Sleigh Bed, Log Sofa, Stone Fireplace* (warmth + cook), Cuckoo Clock* (chimes real time-of-day), Fondue Table, Carved Pine Coat Rack, Fiddle Stand* (plays the theme), Wool Rug, Snow-Globe Lamp, Ski Rack, Cocoa Bar* (free heal), Quilt Throw, Pine Wardrobe, Rocking Chair, Ice-Block Stool, Lantern String, Frosted Window, Knit Wallpaper, Plank Floor, Sauna Barrel.

**Fish (4, ice-fishing):** Glass Char, Lantern Pike (glows under ice), Snowmelt Trout (spring only), Old Whiskers the Burbot (rare, deep). **Bugs (4):** Snow Flea, Aurora Moth (night), Frost Cricket (found by sound), Icicle Stick-Insect (disguised as an icicle).

## 3.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Granny Marzipan (exists) | Innkeeper | Cocoa, saves, rumours. |
| Fiddler Fennick (exists) | Musician | Music unlocks; rhythm challenge. |
| Lift-Warden Brask | Gondola operator | Unlocks lift stations (fast travel). |
| Pippa Snowshoe | Mountain guide | Sells Crampons/Wax; marks secret chutes on the map. |
| Sculptor Odalie | Ice artist | Commissions: build snow shapes at Snow Packers. |
| Tumble the Yeti Cub | Friendly yeti | Follows as companion once warmed up. |

**Quest chain "The Festival of First Light" (6 steps):** (1) Granny: the festival lanterns are out and the aurora has not come; light 5 Hearth Rings down the valley. (2) Brask: repair the gondola (find 3 cogs in the Ice Cave). (3) Pippa: ride the Cornice chute and survive the Cornice King. (4) Odalie: pack a snow stair to the frozen bell and ring it. (5) Fennick: play the reel at the summit (4-note rhythm at Aurora Looms). (6) The aurora returns as the Stag: boss; festival cutscene.

## 3.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Penguin Suit** | Belly-slide on any surface on demand (crouch while running) with full steering, and fast agile swimming with breach jumps. | Slide tackle. | Immune to cold and ice slip; warmth never drains. |
| **Snowsmith Suit** | Roll a snowball instantly from any snow; place it as a step or kick it. | Thrown snowballs freeze on hit. | Leaves a packed (grippy, fast) trail on snow. |

**Music:** alpine folk reel in 6/8, 132 BPM (dotted). Fiddle lead, hammered dulcimer, accordion drone, sleigh bells, alphorn pads. Slide layer: when sliding, percussion doubles and fiddle goes up an octave with Doppler whoosh; cold layer: mix thins to solo music box as warmth drops; aurora layer: glass pads at night.

**Showcases:**
1. *Tight course* — **"Icicle Alley Slalom"**: Slalom Skiers, Icicle Rows, Ram Charger Gates on graded ice with medal times.
2. *Open explore* — **"Fiddler's Valley"**: village, frozen lake with under-ice caves, three peaks linked by gondola, ice fishing, all townsfolk.
3. *Signature* — **"Outrun the Mountain"**: a 3-minute continuous avalanche run down chained Slide Chutes; the avalanche reshapes the level so the climb back is a different route.

**Budget:** +36 land, +15 enemies, +2 bosses, +16 mechanisms, +8 items, +5 rides, +8 track = **~+150** with styled universals.

---

# 4. FOLD — Paperfold Kingdom

**Identity to deepen:** the world is *one sheet*. Fold/unfold should scale from single props (today) up to terrain itself, plus the two other things paper does: it is **flat** (2D/3D play) and it is **drawn on** (ink makes things real).

## 4.1 Audit (`src/franchises/fold/`, 15 files, 1,988 lines)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 16 + Shredder Shogun (miniboss) + The Great Unraveller (boss) | All `Foe`. Best-themed roster of the eight. |
| Mechanisms | 22 (+1 hidden) | 12 in paper.js are FoldParts (two-state A/B). |
| Land | 28 | Many stationery props (pencil, ruler, eraser, tape). |
| Gear / spells | 14 / 8 | Fold Flat status exists (status.js, 38 lines). |
| Items | 12 + 1 NPC | |
| Rides | 7 | Frog, Paper Boat, Crane Steed, Box Kart, Paper Plane, Pinwheel Copter, Dragon Kite. |
| Showcase | 1 | |

**Thin or samey**
- Every FoldPart is a **two-state toggle of one prop**. "Fold/unfold terrain" (plan flavour) does not exist: you cannot fold a valley into a bridge or crease the ground.
- Paper physics (burn, soggy) is real but only punishes; no puzzle asks you to burn or soak on purpose.
- Fold Flat (the hero going 2D) is a spell with one use (slit walls). It should be a mode of play.
- Ink exists as a river, geyser and step; drawing is not a verb.
- One NPC. Seven rides, mostly generic fliers.

## 4.2 Enemies

### Clockwork (11)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Accordion Crawler | Concertina paper caterpillar: extends to full length along a line then contracts, on a period; body is a walkable bridge when extended. | Pleats tighten before extending. | B | `length` | P1 |
| Flip-Book Runner | Exists only on every other "page": visible/solid for half the period, a flat harmless outline for the other half. Pairs with opposite phases make alternating gates. | Page-flip SFX. | Y (solid) | `duty` | P1 |
| Paper Chain Dancers | Linked cut-out dolls sidestepping left-right in unison across a corridor; gaps between dolls. | Feet tap in rhythm. | Y | `count`, `gapEvery` | P1 |
| Pinwheel Sentry | Four spinning blades on a post; rotation speed steps with a channel. | Blade colour stripes. | N (hub Y) | `blades`, `rpm` | P1 |
| Shuriken Orbit | Star circling a pencil pole at fixed radius; N stars evenly phased. | Whirr pitch by speed. | N | `radius`, `count` | P1 |
| Stamp Marcher | Stamps down, lifts, steps one tile, repeats along a path; leaves an inked tile (sticky or solid Ink Step by prop). | Shadow + ink drip. | N | `leaves:'ink'|'step'|'none'` | P1 |
| Origami Hopper Frog | `hop` between lily marks; each hop refolds it (frog/flat), flat = harmless + lower. | Fold flash. | B | `hopLen` | P2 |
| Paper Plane Shuttle | Flies a closed air loop at constant speed; rideable on top for one segment. | Dotted flight line in editor and faintly in play. | B | `rideable` | P1 |
| Hole-Punch Line | Punches a row of holes across a paper floor in sequence, then the floor heals; holes are drops. | Clunk-clunk rhythm. | N | `pattern`, `heal` | P1 |
| Scroll Roller | A scroll that unrolls across a gap (bridge) then re-rolls, on a period; standing on it while it rolls carries you. | Tassel swings. | B | `length`, `hold` | P1 |
| Sticky-Note Flapper | Notes on a wall flapping out as 1 s ledges in a readable order (a climbing sequence). | Corner curls first. | B | `order` | P2 |

### New free-roaming and tactical (3)

| Name | Role | Behaviour |
|---|---|---|
| Crease Golem | Shape-shifter | Refolds between three forms on taking a hit: turtle (armoured), crane (flies), boar (charges). Wet it and it is stuck in the current form. |
| Blotter | Ink eater | Soaks up ink (rivers, steps, drawn lines), growing; when full it bursts into Ink Blots. Removing the level's ink is how it threatens you. |
| Paper Tiger | Bluffer | Huge and terrifying from the front, a flat sheet edge-on: zero thickness. Circle to its side to make it harmless, attack the edge. Always turns to face at a fixed turn rate. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| Shredder Shogun (exists) | Miniboss | Keep. |
| **The Bookworm** | Miniboss | Fought inside a giant open book. It burrows through pages; each page turn (a lever you must reach) changes the arena layout and exposes a different segment. Six pages. |
| The Great Unraveller (exists) | Boss | Keep. |
| **Empress Kirigami** | Boss | A cut-paper dragon whose body is the arena edge. She *cuts* the floor into falling shapes with a readable scissor line; you refold the fallen offcuts (crease switches) into ramps to reach her head. Final phase switches to side-on 2D on a hanging scroll. |

## 4.3 Mechanisms

Signature family: **Crease, Flat and Ink**.

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Crease Line | S | A hinge authored on **terrain**: everything tagged in its group on one side rotates about the line by an angle when triggered (valley/mountain fold 0 to 180). Carries riders; folded-over terrain can cover gaps, make walls into floors, hide rooms. | `angle`, `group`, `time`, `channel` | Mo (`$motion` kind pivot), Rules, Te | P1 |
| Pop-Up Spread | S | A book spread: on open, a whole authored sub-scene rises from flat via linked creases (castle, forest, stairs). Close it and it stores flat. Up to 3 spreads per book = 3 level layouts in one place. | `spreads[]` (groups) | Rules (appear/vanish), Crease Line | P1 |
| Flat Lane | S | A wall, scroll or page surface the hero enters as a 2D cut-out: side-scroll movement along the surface, around corners, through slits; camera goes `side2d`. Enemies with `flat:true` live here. | `enterFrom`, `exits` | Ca (side2d volume), status.js | P1 |
| Ink Brush Easel | S | Player draws a stroke between two anchor dots in play (pick from maker-allowed shapes: line, arc, stair); it becomes a solid Ink platform for `life` seconds. Ink is a limited resource. | `shapes`, `inkCost`, `life` | terrain_ribbon runtime, Rules | P1 |
| Wet / Dry Sheet | S | Paper terrain variant that becomes soggy when wet (sags into a slope, cannot fold) and crisp when dried by fan/heat (springy, bouncier). Deliberate state puzzles. | `sag` | Wa, crumb heat, weather rain | P2 |
| Burn-Away Wall | S | Paper wall that fire spreads across along a fuse pattern the maker draws; reveals what is behind; ash platform remains for 3 s. | `fuse` path, `respawn` | elements fire, Rules (`broken`) | P2 |
| Tape Line | | Sticky rope/zip-line drawn between two points; walkable tightrope, or hang beneath. Peels after N uses. | `uses` | Cl (rope) | P1 |
| Cut-Along-Dots Panel | | A panel that drops out when all its dotted marks are struck/run over. | `dots` | Rules (`collectedAll`) | P1 |
| Envelope Launcher | | Seal yourself in, get posted along a path to a letterbox exit. | `path` | Mo | P2 |
| Paper Fan Gust | | Wide gust that pushes all light paper actors and bends Wet/Dry sheets. | `force` | cloud lanes | P2 |
| Origami Transformer Pad | | Refolds any carried paper prop into another: crate to boat to plane to lantern. | `recipes` | carry | P2 |
| Staple Rungs | | Ladder rungs that shoot into a wall one by one on a timer and retract. | `count`, `period` | Cl (ladder) | P1 |
| Window Cut-Out | | A hole that only a Flat hero or flat enemy can pass. | | Flat Lane | P1 |
| Spiral Binding | | Wire coil you can pole-climb/spin up between notebook floors. | | Cl (pole) | P2 |
| Marble Paper Vortex | | Ink-on-water pool whose swirl is a current; pattern shows flow. | `swirl` | Wa current | P3 |
| Guillotine Trimmer | | Long blade that drops along a marked edge on a period, trimming anything overhanging. | `period` | | P2 |

Total: 22 + 16 = 38 mechanisms, 6 signature.

## 4.4 Terrain and decor (+40)

Universal-shape style: white card (visible corrugated edge), kraft, patterned washi (4 prints), graph paper, newsprint. All fold-capable (work with Crease Line).

| Group | New pieces |
|---|---|
| Walkable | Folded Valley, Folded Ridge, Zig-Zag Screen path, Concertina Stair (length scale-correct), Papercraft Cliff (faceted), Curled Corner ramp, Notebook Floor (ring-bound, pages stack), Open Book Plateau, Scroll Ramp, Card Tower (house of cards, collapses if base hit), Paper Tube Tunnel, Envelope Cave, Corrugated Slide, Papier-mache Boulder, Origami Bridge (crane-fold truss) |
| Desk-scale set pieces | Desk Lamp (light cone, heat), Pencil Pot Tower, Stapler Arch, Tape Dispenser ramp, Paint Palette islands, Ink Pot Lake rim, Sharpener Cave, Globe (rotating planetoid-lite), Cutting Mat floor (grid), Sewing Box stairs |
| Paper nature | Quilled Flower (4), Fringed Grass strip, Paper Bamboo (pole), Cut-Out Mountain backdrop layers (3, parallax), Paper Sun/Moon sky props, Honeycomb Ball tree, Tissue Waterfall (non-solid), Doily Snow, Confetti Meadow |
| Decor | Wax Seal, Postage Stamp decals (text prop), Paper Garland, Lantern (3), Bookmark Banner, Paperclip Chain (climbable) |

## 4.5 Items (12 → 20)

| Item | Effect | P |
|---|---|---|
| Ink Refill | Restores Ink Brush resource. | P1 |
| Bone Folder | Lets the hero trigger any Crease Line by hand, once. | P1 |
| Flat Charm | 20 s of Fold Flat at will (enter any Flat Lane, slip any slit). | P1 |
| Matchbook | 3 small fires: light fuses, burn paper. | P2 |
| Blotting Sheet | Dries the hero and nearby soggy paper instantly. | P2 |
| Eraser Nub | Erase one drawn/inked object or flat enemy. | P2 |
| Pop-Up Card | Throw: a temporary pop-up wall/stair unfolds where it lands. | P1 |
| Royal Seal | Quest key; stamps open Wax-Seal Doors across a game. | P2 |

## 4.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Box Kart → "Corrugator"** (kart, exists; rebuild on kart class) | Drift kart | Lightest kart: top acceleration, gets shoved; unique: can Fold Flat for 1 s to slip under barriers and through item hits. | P1 |
| **Dart Glider** (class-unique) | Glider | True paper-plane flight model: no engine, trades height for speed, stalls, loops; refold in flight between Dart (fast, sinks) and Wide Wing (slow, floats). | P1 |
| Ink Roller | Hover/paint | Lays an ink road wherever it drives, including across gaps for 5 s. | P2 |
| Paper Boat (exists) | Boat | Add: gets soggy over time, must dock or sink. | P1 |
| Clockwork Tin Crab | Walker | Walks on Flat Lanes and walls (surface-walking). | P3 |

**Track pieces (8):** Unfolding Road (flat until the lead kart arrives, creases up into banks), Page-Turn Fork (route alternates each lap), Scissor Gate, Ink Slick Corner (paints tyres: low grip 2 s), Pop-Up Jump (ramp rises on a beat), Flat Tunnel (karts go 2D through a slit: no overtaking, pure line), Paper Tube Corkscrew, Fan Updraft Glide.
**Kart track: "Origami Overpass"** — the track refolds between laps: lap 1 valley route, lap 2 the same sheet creased into a mountain pass, lap 3 a pop-up city springs from the infield.

## 4.7 Battle, cards, home, critters

**Species (Paper type, 12):**

| Line | Types | Hook |
|---|---|---|
| Foldlet > Cranelle > Senbazuru | Paper/Gale | *Thousand Folds*: +5% power per turn it stays in (max 50%). |
| Blotkin > Smudgeon > Calligrath | Paper/Shade | *Smear*: copies the foe's last stat change. |
| Snipper > Snipsnap > Kirigator | Paper/Steel | *Clean Cut*: ignores guards and screens. |
| Tackit > Staplet > Bindragon | Paper/Cog | *Bind*: foe cannot switch for 2 turns after contact. |

**Legend cards (6):** The Great Unraveller (*Unravel*: remove all keywords from one card permanently); Empress Kirigami (*Cut*: split an enemy card into two cards of half stats); Shredder Shogun (*Shred*: discard the top 2 cards of the foe's deck on each attack); The Bookworm (*Page Turn*: both players reshuffle hands and redraw); Golden Crane (*Wish*: after 3 turns in play, win the game's next slot contest automatically); Master Crease (*Refold*: transform a card into another of the same cost from your binder).

**Furniture set "Papercraft Studio" (20):** Origami Crane Mobile, Folding Screen* (changes room layout), Book Bed, Scroll Wall-Hanging* (shows a level's drawn map), Paper Lantern Lamp, Washi Chest, Low Tea Table, Floor Cushion, Easel* (set a custom sticker picture), Inkstone Desk, Pencil Stool, Pop-Up Bookshelf* (opens into a mini diorama), Fan Wall Fan, Paper Bonsai, Kite Rack, Envelope Mailbox* (receives NPC letters), Woven Reed Mat, Paper Lattice Door, Graph-Paper Wallpaper, Cutting-Mat Floor.

**Fish (4):** Paper Koi (folds flat when hooked: timing game differs), Ink Squidlet (clouds the water), Confetti Tetra (schools), Scroll Eel (very long). **Bugs (4):** Origami Mantis, Bookmark Butterfly, Paper Wasp (nest to knock down), Silverfish (eats paper decor, catch it fast).

## 4.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Inkwell the Scribe (exists) | Scribe | Saves; sells ink. |
| Master Crease (item exists; promote to NPC) | Fold master | Teaches Crease use; challenges. |
| Lady Vellum | Librarian | Lore; Pop-Up Spread keeper. |
| Tuck & Tab | Twin cardboard builders | Build bridges for materials (crafting hook). |
| Postmistress Dot | Courier | Envelope Launcher network = fast travel; delivery quests. |
| Smudge | Reformed Ink Blot | Sells Eraser Nubs; hints at secrets in Flat Lanes. |

**Quest chain "The Missing Page" (6 steps):** (1) Lady Vellum: the kingdom's storybook has a torn-out page and the land beyond it is blank. (2) Dot: deliver 3 letters by Envelope Launcher to gather witnesses. (3) Tuck & Tab: fold the Great Valley shut (three Crease Lines in order) to cross. (4) Smudge: enter the long Flat Lane mural and follow the thief's inked footprints. (5) Master Crease: earn the Bone Folder in his dojo course. (6) Draw the missing page's bridge with the Ink Brush and face Empress Kirigami; the blank land pops up as a new area.

## 4.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Crane Suit** | Wing-flap triple jump and slow glide; ride any fan gust or updraft at double lift. | Feather-dart fan (3-way). | Weightless on fragile paper (card towers, soggy sheets do not collapse). |
| **Flatfolk Suit** | Toggle flat at will: slide under 0.3 m gaps, enter Flat Lanes from any paper wall, and drift on wind like a leaf. | Paper-cut dash (edge-on slash through a line of enemies). | Projectiles pass through you while edge-on to them; weak to fire and water. |

**Music:** delicate plucked pentatonic-leaning chamber piece, 96 BPM. Plucked zither-like strings, bamboo flute, woodblock, brushed taiko-style drum, paper-rustle shaker. Flat layer: when in a Flat Lane the arrangement collapses to chiptune-thin square leads (2D motif). Fold layer: each fold event triggers a tuned woodblock hit quantised to the bar.

**Showcases:**
1. *Tight course* — **"Thousand-Fold Dojo"**: Flip-Book Runners, Hole-Punch Lines, Staple Rungs, Sticky-Note climbs: precise, short, ghost-raceable.
2. *Open explore* — **"The Scriptorium Isles"**: a desk-scale archipelago in an ink sea; Paper Boat routes, Flat Lane murals wrapping buildings, all townsfolk, fishing.
3. *Signature* — **"One Sheet"**: a compact level made of a single creased plain: every puzzle is folding the land (valley to bridge, wall to floor, pop-up town), ending by folding the entire level into a staircase to the star.

**Budget:** +40 land, +14 enemies, +2 bosses, +16 mechanisms, +8 items, +4 rides, +8 track = **~+150** with styled universals.

---

# 5. DUNE — Sunscript Dunes

**Identity to deepen:** *light and sand are both fluids you route*. Beams are already a real system (the best signature file of the eight); sand is not. Make sand a second routable medium and tie both to the sun's position.

## 5.1 Audit (`src/franchises/dune/`, 13 files, 2,063 lines)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 14 + 2 bosses (Sphinx of Riddles, Pharaoh Solstice) | All `Foe`. |
| Mechanisms | 25 (+2 hidden) | beams.js: altar, mirror, prism, lens, receiver, bridge, glass wall, brazier, eclipse disc. mechs.js: hourglass lift/chamber, quicksand, sand river, geyser, doors. Richest mechanism list. |
| Land | 29 | 7 dune shapes, tomb kit, statues. |
| Gear / spells | 11 / 7 | Mirror Shield reflects beams (good). |
| Items | 10 + 2 NPCs | |
| Rides | 6 | Camel-Strider, Sand Skiff, Giant Scarab, Sun Falcon, Sun Barge, Glyph Kite. No kart. |
| Showcase | 1 | |

**Thin or samey**
- Beams have one colour of logic: lit/unlit. No colour mixing, no moving beam sources, no beam *as platform/threat rhythm*, no shadows as a mechanic.
- Sand flow is local props (river, chute, quicksand) each with its own code; there is no shared "sand level" the way water has. Sand cannot fill a room and lift you, or drain to reveal a tomb.
- The sun never moves. A sundial is decor.
- Enemies ignore light almost entirely (only a damage-type weakness).
- Tomb kit is corridor + door + stairs: no modular dungeon rooms, no traps with pattern.

## 5.2 Enemies

### Clockwork (11)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Scarab Convoy | Dung-ball scarabs rolling a closed path single file; balls are rideable rolling platforms. | Ball size = speed. | B (ball) | `count`, `gap` | P1 |
| Pendulum Censer | Swinging incense burner; its smoke trail lingers 1 s as a soft hazard, so the safe gap is behind the swing. | Chain creak. | N | `arc`, `trail` | P1 |
| Glyph Slab Crusher | Wall slabs that slam across a corridor in a pattern string and withdraw. | Glyph lights up 0.5 s. | N (top is platform) | `pattern` | P1 |
| Sun Disc Sentry | Rotating statue with a visible light cone sweeping at constant rate; in the cone: seen (alarm channel) or burned by prop. | The cone. | N | `sweep`, `rate`, `onSee:'alarm'|'burn'` | P1 |
| Sand Shark Fin | Circles a fixed loop under sand, surfacing to bite at marked nodes only. | Fin height rises before a node. | Y (when surfaced) | `biteNodes` | P1 |
| Canopic Jumper | `hop` jar hopping pillar to pillar in a fixed order; each landing rings a tone (tone order = a puzzle hint). | Lid rattles. | Y | `order` | P2 |
| Mummy Wrap Line | Bandage that shoots across a gap on a period as a tightrope, then reels back with its mummy. | Arm cocks back. | B | `length`, `hold` | P1 |
| Hourglass Guardian | Walks only while its sand runs (period), frozen as a statue-platform while it flips. | Sand level visible. | B (frozen) | `run`, `flip` | P1 |
| Mirror Beetle | Paces a line carrying a mirror shell: periodically moves a beam's reflection on and off a receiver (doors that open on rhythm). | Glint. | Y | `pace` | P1 |
| Dust Devil | Small twister tracing a path; lifts hero 3 m and releases along its travel direction (a moving launcher). | Sand column. | N | `lift` | P1 |
| Obelisk Shadow Hand | A shadow that sweeps the ground like a sundial gnomon; standing in the shadow chills/damages (or hides you, by prop). | The shadow. | N | `period`, `effect` | P2 |

### New free-roaming and tactical (3)

| Name | Role | Behaviour |
|---|---|---|
| Shade Djinn | Light-phobic | Invulnerable and fast in shadow, a harmless wisp in direct beam light. Fight by routing beams or luring it into the open at noon. |
| Sand Sculptor | Builder | Raises sand walls between you and its allies; drain or blow the sand away. Never attacks. |
| Gilded Mimic Urn | Trap | One of a cluster of urns; glints once when a beam crosses it. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| **The Sundial Sentinel** | Miniboss | A colossus whose weak glyph is only exposed when its own shadow points at it; turn the sun (Sun Wheel) to rotate the arena's shadows while dodging sweeping Shadow Hands. |
| **Wormcaller Azet and the Dune Leviathan** | Miniboss | A rider on a huge sandworm that swims a figure-eight under a sand lake; drain the sand in three stages to strand the worm, then climb it. |
| Sphinx of Riddles (exists) | Boss | Keep; riddles become beam-colour locks. |
| Pharaoh Solstice (exists) | Boss | Keep; add eclipse phase where only player-carried light works. |

## 5.3 Mechanisms

Signature family: **Sun and Sand routing**.

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Sun Wheel | S | Sets the level's sun azimuth/elevation in steps (or on a clock). All shadows are real; Sun Altars set to `sky` emit along the sun direction. Emits `dawn/noon/dusk/night`. | `steps`, `auto` period | clock.js, weather/sky, Rules | P1 |
| Colour Beams | S | Beams carry a colour (red/yellow/blue); **Stained Lens** tints, **Prism** splits white into three, beams crossing at a **Mixing Crystal** combine; receivers demand a colour. | `colour` | beams.js, Rules | P1 |
| Hard-Light Path | S | A focused beam along a floor rail becomes a walkable light bridge *and* a conveyor in beam direction; blocked beam = no bridge. Rotating the mirror swings the bridge with riders on it. | `width`, `carry` | Mo, beams | P1 |
| Sand Body | S | Sand as a volume like water: level-wide or boxed; rises/drains via rules or Sand Valves; walkable surface (slow), buries parts, lifts floating props. Hourglass Chambers become two linked Sand Bodies. | `level`, `rate` | Wa volume code reused (`waterMode:'sand'`), Rules (`waterLevel`) | P1 |
| Sand Valve and Chute network | S | Routable sand: valves, T-junctions and chutes move sand between Sand Bodies along paths; flow carries the hero (slide) and props. | `open`, `channel` | Mo paths, Sand Body | P1 |
| Shadow Plate | S | Pressure plate triggered by **shadow** falling on it (from sun, blockers, the hero, moving platforms). The inverse of a receiver. | `invert` | Sun Wheel, Rules | P1 |
| Mirror Cart | | Mirror on a rail/path; push or motor it. | `track` | Mo | P1 |
| Heliostat Tower | | Auto-tracking mirror that always reflects the sky beam to a set target; break or shade it. | `target` | | P2 |
| Burning Glass | | Lens that ignites what its focus rests on after 2 s; with a moving sun the focus point sweeps a path of fire. | `delay` | elements, fold paper | P2 |
| Sandfall | | Vertical sand curtain: pushes down, hides alcoves, blocks beams; pass by shield or timing its valve. | `duty` | | P1 |
| Slab Maze Floor | | Grid of slabs that sink in a path-coded order; the safe path is shown once by a beam. | `path`, `showFor` | Rules | P2 |
| Rolling Boulder Run | | Boulder spawner with a fixed lane and period; boulders fill pits to make bridges. | `period` | Mo | P1 |
| Counterweight Statue | | Pushable statue whose weight holds a plate; its shadow also counts for Shadow Plates. | | carry | P2 |
| Wind-Carved Flute | | Rock holes that sound a note when wind/sand flows; three in order open a door. | `note` | weather wind | P3 |
| Sun Sail Lift | | Platform that rises only while lit; height proportional to beam power. | `gain` | beams | P1 |
| Scarab Lock | | Insert N Scarab Keys of matching colours. | `colours` | GL | P2 |

Total: 25 + 16 = 41 mechanisms; signature now 6 clearly-defined families on top of the existing beam set.

## 5.4 Terrain and decor (+38)

Universal-shape style: wind-rippled sand (ripple normal in world space), ochre sandstone block courses, polished lapis/gold trim, mudbrick.

| Group | New pieces |
|---|---|
| Walkable | Barchan Dune (large), Star Dune peak, Dune Crest ribbon (terrain_ribbon preset, knife ridge), Slipface slope (auto-slide), Wadi Canyon wall kit (3), Mesa Stack, Rock Arch (large), Slot Canyon (wall-kick), Salt Flat (tiled hex cracks), Sandstone Spire, Buried Colossus (head, hand, shoulder as platforms: 3), Stepped Ziggurat tier (stackable), Causeway |
| Modular tomb rooms | Chamber 8x8 / 12x12, Corridor straight/corner/T, Shaft (ladder), Ramp Hall, Hypostyle Hall (column grid), False-Floor room, Treasure Vault, Light Well (ceiling aperture for sky beams), Sand Cistern |
| Oasis and bazaar | Oasis Spring (water_poly preset), Reed Bank, Market Lane (awnings as bounce pads), Rooftop kit (flat roofs with ladders: 4), Well, Caravan Tent, Carpet Stall, Wind Tower |
| Decor | Hieroglyph Frieze (text prop in invented glyph font), Brazier, Gold Pile, Sarcophagus Lid, Ibis Statue, Scarab Relief, Rope Coil, Clay Lamp, Mirage Shimmer (non-solid heat haze volume) |

## 5.5 Items (10 → 18)

| Item | Effect | P |
|---|---|---|
| Hand Mirror | Carry and aim a beam by facing (portable mirror); set it down as a fixed one. | P1 |
| Tinted Glass (R/Y/B) | Hold in a beam to colour it; placeable. | P1 |
| Sand Pouch | Pour a 2 m sand mound: step, beam-blocker, or weight. | P1 |
| Shade Parasol | Cast your own shadow circle (Shadow Plates) and immunity to sun-burn zones; slow-fall. | P1 |
| Water Skin | Restores heat meter in `scorch` weather; pours to harden sand into walkable mud-brick for 20 s. | P2 |
| Sun Seed | Throw at an unlit brazier/receiver: 5 s of light. | P2 |
| Hourglass Charm | Slows all sand flow and Hourglass timers by half for 10 s. | P2 |
| Cartouche Fragment | 4-part quest collectible forming a key. | P2 |

## 5.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Scarab Speedster** (kart) | Drift kart | Excellent off-road: no speed loss on sand; drift kicks a sand cloud that hides item boxes behind you. | P1 |
| **Sun-Sail Skiff** (class-unique; rebuild existing Sand Skiff) | Hover (sail) | Hovers over sand and Sand Bodies only; speed scales with *light*: full speed in sun, crawling in shadow, boost when crossing a beam. | P1 |
| Dune Buggy "Ridgehopper" | Buggy | Long-travel suspension; crest jumps reward landing on downslopes. | P1 |
| Sandworm Saddle | Mount (burrower) | Dives under sand and breaches; cannot cross stone. | P2 |
| Rail Mine Cart | Rail cart | Tomb rail networks with switchable points. | P2 (Mo) |
| Existing | — | Sun Barge to airship class; Falcon/Kite to glider. | P1 |

**Track pieces (8):** Dune Crest Ribbon (narrow, fall = slow sand), Quicksand Trap Patch, Tomb Tunnel with Slab Crushers, Beam Gate Chicane (rotating beams: touch = spin-out), Sandfall Curtain (hidden shortcut behind), Pyramid Face Anti-Grav Climb, Oasis Splash Ford, Rolling Boulder Downhill.
**Kart track: "Solstice Sprint"** — sunrise bazaar start, dune crests, into the Great Pyramid up its inner face (anti-grav), out the apex on a glide over the oasis. The sun moves a step each lap: lap 3 runs at dusk with beam gates in new positions.

## 5.7 Battle, cards, home, critters

**Species (Sun type, 12):**

| Line | Types | Hook |
|---|---|---|
| Scarabit > Scarabolt > Khepridon | Sun/Bug | *Dawn Roll*: gains speed every turn under sun field. |
| Sandpup > Dunejack > Anubark | Sun/Shade | *Weigh*: deals bonus damage to foes with more remaining HP than it. |
| Urnling > Canopot > Sarcophage | Sun/Spirit | *Sealed*: cannot be hit by status while at full HP. |
| Glintlet > Mirrorim > Heliodrake | Sun/Glass | *Reflect*: returns 30% of beam/special damage. |

**Legend cards (6):** Pharaoh Solstice (*Zenith*: on your turn 5+, all your cards have double power); Sphinx of Riddles (*Riddle*: foe must name a keyword; if their next card lacks it, it enters rested); The Sundial Sentinel (*Shadow*: the card opposite cannot attack on odd turns); Dune Leviathan (*Swallow*: remove an enemy card of lower cost, return it when this leaves); Sun Orb (*Beam*: damage dealt to one slot also hits the slot behind); Archivist Nefret (*Decipher*: look at the foe's hand).

**Furniture set "Sunscript" (20):** Reed Daybed, Lotus Column Lamp, Sundial Table* (shows real time), Sarcophagus Wardrobe, Mirror Stand* (redirects room light to light gems for effects), Lapis Tile Rug, Canopic Jar Set, Reed Scroll Rack, Brass Brazier* (cook/warm), "Tomb Squares" Game Table* (plays a mini board game), Woven Awning, Urn Planter, Gilded Chair, Stone Bench, Hourglass Clock, Sand Garden* (rake patterns), Glyph Wallpaper, Sandstone Floor, Palm Pot, Falcon Perch.

**Fish (4, oasis and sand-fishing):** Oasis Lungfish, Gilded Tilapia, Sand Eel (fished from Sand Bodies), Mirage Koi (only visible in reflection). **Bugs (4):** Jewel Scarab, Sun Cicada (noon only), Glass Scorpion, Dune Antlion (dig for it in a pit).

## 5.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Archivist Nefret (exists) | Scholar | Lore, glyph translations (hints). |
| Caravaneer Hasim (exists) | Trader | Shop; fast travel by caravan. |
| Lens-Grinder Oru | Optician | Crafts Tinted Glass; explains colour beams. |
| Well-Keeper Samira | Oasis elder | Water/heal; controls Sand Valves in the hub. |
| Kit the Tomb-Mapper | Child explorer | Sells maps; lost in a tomb (rescue step). |
| Old Tamsin Dustwhistle | Astronomer | Runs the Sun Wheel; teaches time-of-day. |

**Quest chain "The Day That Would Not End" (6 steps):** (1) Tamsin: the sun is stuck at noon and the wells are drying; find the Sun Wheel's 3 missing spokes. (2) Oru: grind a blue lens (bring Lapis Gems) to open the colour-locked archive. (3) Nefret: decipher the 4 Cartouche Fragments. (4) Samira: drain the Sand Cistern to reveal the under-city; rescue Kit. (5) Turn the Sun Wheel to dusk and cross the desert by Shadow Plates while Shade Djinn wake. (6) Beat the Sundial Sentinel; night falls for the first time: new night-only areas and bugs.

## 5.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Sandswimmer Suit** | Dive into any sand surface and swim under it (dolphin leaps out), passing under walls that do not reach bedrock. | Breach uppercut. | No sink in quicksand; cannot enter stone or water. |
| **Sunmirror Suit** | Hold to become a living mirror: reflect beams precisely along your facing, and charge by standing in light to fire a stored beam. | Stored sun-lance. | Lit by beams = brief dash speed; powerless in shadow (visible glow meter). |

**Music:** hypnotic modal groove in 7/8 (2+2+3), 100 BPM. Frame drum and clay-pot percussion, plucked oud-like lute, double-reed lead, hand claps, low drone. Sun layer tracks time of day: bright plucked ostinato at noon, sparse reed and drone at dusk, bowed harmonics at night. Beam layer: each lit receiver adds a sustained chord tone, so a solved room resolves the harmony.

**Showcases:**
1. *Tight course* — **"Gauntlet of the Nine Slabs"**: Glyph Slab Crushers, Pendulum Censers, Boulder Runs, Mummy Wrap Lines; pure timing, three medals.
2. *Open explore* — **"The Thousand-Step Oasis"**: bazaar rooftops, open dunes with buggy, three tombs, a Sun Wheel that changes which areas are reachable by time of day.
3. *Signature* — **"Lightfall Archive"**: one large tomb solved with colour beams, hard-light paths and a rising/draining Sand Body that re-floors the room at four heights.

**Budget:** +38 land, +14 enemies, +2 minibosses, +16 mechanisms, +8 items, +5 rides, +8 track = **~+150** with styled universals.

---

# 6. STOMP — Big Stomp Boulevard

**Identity to deepen:** *scale*. The plan's flavour is "scale-shift": the same level played tiny (toy-city platformer among cars) and titanic (a monster among rooftops), with the transition being the mechanic. Today scale only goes up, only in a suit.

## 6.1 Audit (`src/franchises/stomp/`, 13 files, 1,964 lines)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 15 + 2 bosses (Colonel Crankshaft, Titan-Bot Five) | `Unit` (14), `Rival` (3: rival kaiju), 1 custom. Most Math.random of the eight (16 calls). |
| Mechanisms | 14 | Fewest. Rampage Gauge, Size Gate, Grow-Ray Pad, Suit Locker, Combine Dock, Lift Bridge, Siren Tower, Crane, Traffic Lane, Monorail. |
| Land | 34 | Good city kit: 7 buildings, streets, bridges, tunnel. |
| Gear / spells | 13 / 7 | |
| Items | 13 + 3 NPCs | |
| Rides | 7 | 2 monster suits, Beam Tank, Megabot, Scooter, Jet, Chopper. |
| Showcase | 1 | |

**Thin or samey**
- Size is a one-way reward track inside a mount (rampage.js). On foot the hero is always one size. There is no "small" at all: no going *into* a toy house, a drain, a vent.
- Only two monster suits and both use the same verb unlock ladder.
- Destruction is the only interaction with the city. No rescue, no rebuild, no protecting; the Allegiance Gong hints at a hero/monster choice that nothing else supports.
- Traffic Lane is the only clockwork-ish thing; a city should be full of timetabled movers (trams, lifts, crossings).
- Buildings are solid lumps: no interiors, no climbable facades, no window ledges.

## 6.2 Enemies

### Clockwork (11) — a city runs on timetables

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Rush-Hour Convoy | Toy cars/buses on a road path in fixed gaps and speeds per lane; bus roofs are platforms. Supersedes Traffic Lane with a real path. | Traffic lights ahead. | B | `lane`, `mix` string (c=car, b=bus, .=gap) | P1 |
| Crossing Warden Bot | Steps into the road on a period and holds a stop sign: traffic halts (making a bridge of car roofs) then resumes. | Whistle. | Y | `hold` | P1 |
| Patrol Chopper Searchlight | Flies a path with a ground spotlight; in the light = Corps alarm channel. | Light circle. | N | `onSee` | P1 |
| Wrecking Pendulum | Crane ball on a fixed swing through building gaps; breaks tagged walls on its arc each pass (opens routes on schedule). | Chain groan. | B (ride the ball) | `arc`, `breaks` | P1 |
| Lift-Bot Stack | Window-cleaner cradles going up/down a facade in counter-phase: a vertical ladder of moving platforms with a bot on each. | Cable hum. | Y | `count`, `travel` | P1 |
| Tram Trundler | Tram on a loop with stops (`wait` nodes); doors open only at stops; inside is safe passage through hazards. | Bell at stops. | B | `stops` | P1 |
| Drill Mole Line | Drill tanks surfacing through the street at marked manholes in sequence. | Manhole rattles. | Y | `order` | P1 |
| Steam Roller | Rolls a straight street `pingpong`, flattening (tiny hero: instant squish; large hero: just a bump). | Beeper when reversing. | N | `width` | P1 |
| Missile Metronome | Battery firing a fixed arc to a painted target every period; missiles are stompable in flight when hero is large. | Target reticle on ground. | N | `targets[]` | P2 |
| Pigeon Flock Loop | A flock circling a rooftop: tiny hero is carried off by it to its next perch (transport); normal hero is pecked. | Coo and shadow. | B | `perches` | P2 |
| Signal Gantry Arms | Railway semaphore arms that swing down across a rooftop rail on a pattern. | Lamp colour. | N | `pattern` | P2 |

### New free-roaming and tactical (3)

| Name | Role | Behaviour |
|---|---|---|
| Shrink Sniper | Size attacker | Long-range, visible laser sight; a hit drops the hero one size class for 10 s rather than damaging. Changes what routes are open mid-fight. |
| Rebuild Crew | Undoer | Little hard-hat bots that rebuild wrecked buildings (and re-block your path) unless stopped; friendly if Allegiance = city. |
| Bubblegum Blob | Scale twin | Splits when hit at large size, merges when hit at small size: must be fought at the right scale. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| **Gridlock, the Traffic Titan** | Miniboss | A golem of jammed toy cars at a crossroads. Its body parts are driven by the four traffic lights; switch lights (Signal Boxes) to pull limbs off down the streets. |
| **Professor Minim and the Micro-Corps** | Miniboss | Fought *tiny* inside an office block's floor: he shrinks you and himself; arena is a desk with a giant fan, stapler crushers, and a rolling chair; grow back at the end to pocket him. |
| Colonel Crankshaft (exists) | Boss | Keep. |
| Titan-Bot Five (exists) | Boss | Keep; add a phase fought from inside the bot at tiny scale (shut off five cores) after cracking it at giant scale. |

## 6.3 Mechanisms

Signature family: **Scale-Shift** (new `stomp/scale.js`: hero size classes `tiny 0.15x / toy 1x / big 3x / titan 8x` on foot; physics, damage, mass, jump and camera distance scale by class; parts declare `minSize`/`maxSize` interactions).

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Shrink / Grow Ray Arch | S | Walk through to change one size class up or down; optional timer back. | `to`, `duration` | Ca (zoom volume), Feel | P1 |
| Scale Zone | S | Volume that forces a size class while inside (interiors force tiny; plazas allow titan). | `size` | volumes, Ca | P1 |
| Dollhouse Building | S | Buildings with real interiors (3 floor templates) enterable when tiny through doors, vents and letterboxes; when titan the roof lifts off like a lid to reach in and move furniture-platforms for your tiny self later. | `interior`, `lidChannel` | Rules, Te | P1 |
| Weight Plate (scaled) | S | Triggers by mass class: `tiny` cannot, `titan` breaks it. Seesaws and lifts respond to size. | `min`, `breakAt` | Rules | P1 |
| Carry-Your-World Block | S | Objects that are scenery at toy size but carryable at big/titan (cars, bridges, water tower, a whole house). Place a bridge as a titan, cross it tiny. | `carryAt` | carry.js, breakables | P1 |
| Size-Locked Drain / Vent | S | Pipe network only tiny heroes can enter; water flow in it becomes a slide ride. | `path` | Wa tube, Mo | P1 |
| Signal Box | | Sets traffic lights/tram points for a district: changes clockwork convoy routes. | `district`, `states` | Mo (`setSpeed`, `reverse`) | P1 |
| City Power Grid | | Pylons carrying a channel visibly; knock one down (titan) or rewire (tiny, inside the junction box) to cut power. | `channel` | Rules | P2 |
| Elevator Shaft | | Building lift with floor buttons; titan can pull the car by hand. | `floors` | Mo | P1 |
| Fire Escape | | Zig-zag ladder kit on facades; drops when struck. | `floors` | Cl (ladder) | P1 |
| Awning Bounce Row | | Shop awnings as timed trampolines (roll up/down on a period). | `period` | | P1 |
| Construction Girder Lift | | Crane-carried girder following a path with pauses. | `path` | Mo | P1 |
| Evacuation Meter | | City-wide counter of rescued citizens (hero allegiance) parallel to the Rampage Gauge; gates on it. | `needs` | Rules, GL | P2 |
| Demolition Charge | | Plant on a building; timed collapse along a chosen direction makes a ramp/bridge of rubble. | `fallDir`, `fuse` | breakables | P2 |
| Billboard Flipper | | Three-sided rotating billboard: platform, wall, or spikes per face on a period. | `faces`, `period` | | P2 |
| Monster Footprint Crater | | Titan landings stamp a crater that fills with water in rain: emergent pools for the tiny hero. | `fill` | Wa, weather | P3 |

Total: 14 + 16 = 30 mechanisms, 6 signature.

## 6.4 Terrain and decor (+42)

Universal-shape style: pastel plaster with window decals (world-scale tiling so scaled blocks keep window size), asphalt with lane markings (auto along ribbon), concrete, park grass.

| Group | New pieces |
|---|---|
| Buildings (all climbable facades with ledge colliders, breakable) | Terrace Row, Clock Tower, Department Store (awning ring), Cinema, Fire Station (pole inside), Train Station hall, Bandshell Arena, Radio Mast (pole/net climb), Parking Garage (spiral ramp, scale-correct), Lighthouse, Factory with chimneys, Glass Atrium (see-through), Bridge Tower, Dockside Warehouse |
| Streets as ribbons | Road ribbon presets (2-lane, 4-lane, tram track, elevated monorail rail, canal), Roundabout, Flyover Loop, Stair Street, Alley (wall-kick width), Rooftop Garden, Subway Entrance + tunnel kit (3), Sewer Pipe kit (4) |
| Tiny-scale set (the same city from below) | Kerb Cliff, Storm-Drain Grate, Giant Toy Car (static, hollow), Lost Marble boulder, Spilled-Ice-Cream hill (sticky), Shoebox Garage, Pencil Bridge, Matchbox Stair, Bottle-Cap Stepping Stones, Coin Platform |
| Decor | Parked Car (6 types, pushable at big), Bus Stop, Mailbox, News Kiosk, Park Bench, Fountain, Flag Line, Neon Sign (text prop), Rooftop Tank, Antenna Cluster, Crater decal, Rubble Pile (3) |

## 6.5 Items (13 → 21)

| Item | Effect | P |
|---|---|---|
| Shrink Soda | Drop one size class for 20 s (portable). | P1 |
| Grow Candy (exists) | Rework: up one class for 20 s on foot (not only in suits). | P1 |
| Pocket City Block | Carry a miniaturised building; place it full size elsewhere (as titan). | P2 |
| Hard Hat | Immune to falling rubble and one squish. | P1 |
| Siren Decoy | Lures Corps units and convoys to it for 8 s. | P2 |
| Rescue Whistle | Citizens in range follow you to an evac point. | P2 |
| Monster Bait | Lures rival kaiju; they wreck what is between. | P2 |
| City Seal | Quest key; proves allegiance (GL flag `stomp.side`). | P2 |

## 6.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Boulevard Bumper** (kart) | Drift kart | Heaviest kart: slow launch, bullies others, breaks toy-traffic obstacles without losing speed. | P1 |
| **Stride Mech "Longlegs"** (class-unique) | Walker mech | Two-legged walker: steps over cars and one-storey buildings, crouch to pass under bridges, stomp shockwave, climbs facades by gripping ledges. | P1 |
| Monster Suit: Brontide | Suit (third suit) | Quadruped: charge and headbutt instead of claws; can carry a tiny co-op partner or pal on its back platform. | P1 |
| Monster Suit: Glidra | Suit (fourth) | Winged: no building throw, but glides between rooftops and dives. | P2 |
| Tow Truck | Buggy | Hooks and drags any carryable-at-big object. | P2 |
| Micro Racer | Kart (tiny) | Tiny-scale RC car for sewer/pavement races. | P2 |

**Track pieces (8):** City Grid 90 with tram rails (grip change), Skyscraper Wall-Ride (anti-grav up a facade), Subway Dive (with oncoming train on a timetable), Kaiju Footfall Zone (a giant foot stamps on a readable period; shockwave hop), Collapsing Flyover (drops after lap 1 into a ramp), Canal Jump, Shrink Tunnel (karts go tiny: the road becomes huge with kerb-cliff shortcuts), Rooftop Hop sequence (glide ramps).
**Kart track: "Rush Hour Rampage"** — downtown circuit while two kaiju fight in the infield: each lap they knock down a different block, opening or closing a shortcut.

## 6.7 Battle, cards, home, critters

**Species (Titan type, 12):**

| Line | Types | Hook |
|---|---|---|
| Stompip > Rumblet > Colossaur | Titan/Earth | *Outgrow*: +1 size stage each KO (stats up, speed down). |
| Voltot > Robuddy > Megabolt | Titan/Cog | *Combine*: bonus stats per fainted ally in party. |
| Mothlet > Lumaflit > Radiamoth | Titan/Light | *Scale Dust*: contact shrinks attacker's attack. |
| Gulpet > Gulpor > Gargantugulp | Titan/Water | *Swallow Whole*: holds a foe's held item hostage. |

**Legend cards (6):** Titan-Bot Five (*Combine*: sacrifice up to 4 cards, gain their total stats); Colonel Crankshaft (*Mobilise*: your 1-cost cards attack the turn they arrive); Mega Mungo (*Rampage*: after it wins a contest, attack the next slot too); Gridlock (*Jam*: no card may change slots); Professor Minim (*Shrink*: set an enemy card's stats to 1/1 until your next turn); Key to the City (*Evacuate*: return all your cards to hand, draw 1 per card).

**Furniture set "Toy City" (20):** Skyscraper Bookshelf, Bus Bed, Traffic-Light Lamp* (cycles; tap to change), Road Rug (connectable tiles), Billboard TV* (shows photo-mode shots), Hydrant Stool, Monorail Shelf Train* (runs a loop round the room), Crane Desk Lamp, Manhole Trapdoor Rug* (links two rooms), Toy Block Table, Garage Wardrobe, Park Bench Sofa, Lamp-post Floor Lamp, Mailbox Storage, Kaiju Plush, Corps Poster, Skyline Wallpaper, Asphalt Floor, Cone Planter, City Model Table* (tiny diorama you can stomp and it resets).

**Fish (4, canal/fountain):** Canal Carp, Fountain Coin-Fish, Sewer Glowgill, Toy Submarine Fish (wind-up, splashes). **Bugs (4):** Pavement Ant (carries crumbs), Neon Firefly (near signs), Taxi Beetle (yellow, fast), Skyscraper Spider (on facades; climb to catch).

## 6.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Mayor Plumtree (exists) | Mayor | Main quest giver (city side). |
| Sergeant Sparkplug (exists) | Corps | Vehicle unlocks; combat missions. |
| Kiko the Kaiju Fan (exists) | Superfan | Monster-side quests; suit unlocks. |
| Dot Girder | Chief engineer | Rebuild quests; Signal Box tutorial. |
| Dr. Ottoline Minim-Vale | Scale scientist (the Professor's honest sister) | Sells Shrink Soda/Grow Candy; explains Scale-Shift. |
| Benny the Bus Driver | Transit | Fast travel by tram; timetable hints. |

**Quest chain "Two Sides of the Boulevard" (branching, 6 steps):** (1) A rival kaiju is coming: Mayor and Kiko each ask for help; first choice sets `stomp.side`. (2) Dr. Minim-Vale: learn to shrink; fetch a part from inside a Dollhouse Building. (3) City path: evacuate 20 citizens and reroute traffic with Dot / Monster path: fill the Rampage Gauge through three districts. (4) Both: Professor Minim miniboss, tiny. (5) Both: as a titan, carry the Showdown Bridge into place. (6) City path fights the rival kaiju from the Megabot; monster path fights Titan-Bot Five. Epilogue dialogue and furniture differ by side; a second playthrough flag unlocks the other.

## 6.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Pocket Suit** | Toggle tiny/toy at will with a short cooldown; tiny form gets a 2x relative jump and rides air vents. | Tiny: none (stealth); on regrow: burst knockback. | Enemies lose track of you when tiny; fall damage nil. |
| **Kaiju-ling Suit** | Big (3x) on foot: step over low walls, ground-pound craters that launch props. | Tail spin and a short beam cough. | Breaks breakables by walking; too large for doors (clear trade-off). |

**Music:** big-band monster-movie swing with toy instruments, 138 BPM. Baritone sax and trombone riffs, toy piano, vibraphone, walking bass, brushed kit. Scale layer: at tiny size the mix high-passes to toy piano, glockenspiel and ticking; at titan size sub-brass, timpani and a slowed half-time feel take over. Sirens join as the Rampage or Evacuation meter fills.

**Showcases:**
1. *Tight course* — **"Rooftop Rush Hour"**: Lift-Bot Stacks, Awning Rows, Wrecking Pendulums, Rush-Hour Convoy roofs; a rooftop-to-street-to-rooftop sprint.
2. *Open explore* — **"Downtown Sandbox"**: 6 districts, both allegiance meters, enterable Dollhouse Buildings, sewer network, all townsfolk, trams.
3. *Signature* — **"The Long and the Short of It"**: one city block solved by alternating scale: as a titan lift a roof and place a bridge, shrink and run through what you set up, grow inside a room to burst it open.

**Budget:** +42 land, +14 enemies, +2 minibosses, +16 mechanisms, +8 items, +6 rides, +8 track = **~+155** with styled universals.

---

# 7. CARNI — Cogwork Carnival

**Identity to deepen:** *everything keeps time*. Wind-up gives the world a power source; the plan adds "rides on paths, rhythm courses". The carnival should be the franchise where music, motion and timing are one system: a world on a beat that the maker sets and the player can hear.

## 7.1 Audit (`src/franchises/carni/`, 12 files, 1,911 lines — fewest defs of any franchise: 94 visible)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 14 + 2 bosses (The Carousel Cavalry, Ringmaster Overwind) | All `Foe`; 11 Math.random calls. |
| Mechanisms | 15 (+1 hidden) | 9 wind-up (windup.js + mechs.js); Ferris Wheel, Trapeze, Cannonball, High Striker. |
| Land | 26 | 3 floors, 6 curves/ramps, the rest booths and lamps. |
| Gear / spells | 11 / 6 | |
| Items | 12 + 2 NPCs | |
| Rides | 5 | Carousel Horse, Bumper Car, Wind-Up Elephant, Loop Coaster Cart, Big Top Balloon. No kart. |
| Showcase | 1 | |

**Thin or samey**
- A "clockwork circus" whose enemies are not clockwork: jugglers and clowns chase and lob like everyone else. This world should own the deterministic enemy style and has zero.
- The Ferris Wheel, Carousel and Coaster Cart are fixed shapes: no coaster *track* you lay, no ride whose route the maker draws.
- Wind-up is binary power (wound/unwound/overwound). No gearing: nothing transmits, ratios, reverses or stores rotation.
- No rhythm anywhere despite a calliope, drums and a Tin Drummer.
- Midway games are two (High Striker, Duck Gallery). A carnival needs a dozen, each a real micro-game with prizes.
- Smallest land list; no big-top interior terrain (tiers, ring, rigging).

## 7.2 Enemies

### Clockwork (12) — this world's speciality; all tick to the level beat (`carni.bpm`), so `period` is entered in **beats**

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Tick-Tock Marcher | Tin soldier that steps exactly one tile per beat along a path, turning at nodes; never reacts. The base unit of every course here. | Step SFX is the metronome. | Y | `stepsPerBeat` | P1 |
| Cymbal Monkey | Stationary; claps a shock ring every N beats (pattern string). Jump on the clap. | Arms open one beat early. | Y (between claps) | `pattern` | P1 |
| Juggler's Arc | Stationary juggler whose pins travel fixed parabolas between two jugglers: the pins are the obstacle (and stompable stepping stones). | Constant cascade. | B (pins) | `pins`, `height` | P1 |
| Carousel Chargers | Horses on a rotating ring that also bob in alternation: gaps open high/low on the beat. | Bob phase. | B | `count`, `radius` | P1 |
| Unicycle Line Rider | Rides a tightrope `pingpong`; pauses at ends to juggle (safe window). | Wobble before turning. | Y | `pause` | P1 |
| Jack Sprung | Jack-in-the-box that pops on its beat to full height (blocks a lane or lifts you if you stand on the lid). | Crank turns faster. | B | `height`, `asLift` | P1 |
| Plate Spinner | Row of spinning plates on poles that wobble and fall in order unless stomped (stomp = re-spin); fallen plates remove platforms. | Wobble amplitude. | B | `order`, `fallAfter` | P1 |
| Hoop Roller | Flaming hoop rolling a path: jump *through* it (pass) rather than over. | Flame roar. | N | `flaming` | P2 |
| Knife-Board Thrower | Throws along fixed lines into a turning wheel on beats; lodged knives become 4-beat ledges up the wheel. | Arm draw. | N | `lines` | P2 |
| Clockwork Dove Flight | Formation of doves flying a figure path; each is a one-bounce stepping stone. | Wing clicks. | B | `count` | P1 |
| Strongbot Piston | Lifts and slams a barbell across a corridor on a slow period; ride the barbell up. | Hiss. | B | `lift` | P2 |
| Marching Band | Formation of 6 on a path playing the level's melody; walking in step behind them grants a speed buff, colliding scatters them angrily (they become native chasers). | The music. | Y | `tune` | P2 |

### New free-roaming and tactical (3)

| Name | Role | Behaviour (reads wind-up) |
|---|---|---|
| Key Thief Magpie | Thief | Steals the brass key from the nearest wound mechanism (stopping it) and flies to a nest; get it back. |
| Overwinder Imp | Saboteur | Winds things three times to SPROING them, including enemies (making them fast). Bait it into overwinding its allies to destruction. |
| Mirror-Maze Double | Copycat | Copies your inputs mirrored on the other side of a line; make it walk into hazards by your own movement. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| **Maestro Metronome** | Miniboss | A giant metronome-conductor. The fight is a rhythm course: his baton changes the arena's BPM (slow/fast/swing) and every hazard follows; hit the four gongs on the downbeat to stun him. |
| **Madame Auguri, the Fortune Machine** | Miniboss | A booth automaton that deals three cards face-up telling you its next three attacks; then shuffles them faster each round. A pure telegraph-memory fight. |
| The Carousel Cavalry (exists) | Boss | Keep. |
| Ringmaster Overwind (exists) | Boss | Keep; add a finale on a moving coaster track. |

## 7.3 Mechanisms

Signature family: **Gearworks, Rides and Rhythm** (extend windup.js with rotary power transmission; add `carni/beat.js`: a level BPM clock derived from `ctx.time`, exposed as `ctx.beat = {bpm, phase, bar, onBeat(cb)}` and driving the adaptive music).

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Coaster Track | S | Lay a roller-coaster as a path: lift hills, drops, loops, corkscrews, brake runs, stations. Carts are gravity-simulated on the rail (speed from height), walkable-on-top trains, and the hero can run on the rails. | `nodes` (bank, lift, brake), `trains`, `dispatch` period | Mo (path_track), Te ribbon, K (rail cart), Ca (rail cam) | P1 |
| Ride-on-a-Path kit | S | Any ride gondola (teacup, swing chair, ghost-train car, swan boat) follows a maker-drawn path with spin/bob; riders carried; boarding only at stations. | `car`, `count`, `spin` | Mo `distribute:N` | P1 |
| Gear Train | S | Placeable cogs (3 sizes) that mesh by adjacency: transmit wind-up, change speed by tooth ratio, reverse direction; a wound key anywhere powers the whole train. Cog faces are rotating platforms. | `teeth`, `axis` | windup.js, Mo (`setSpeed`) | P1 |
| Mainspring Barrel | S | Stores winds (up to N) and releases them slowly: a battery for timed sequences; visible coil gauge. | `capacity`, `rate` | Rules (`varCompare`) | P1 |
| Beat Blocks | S | Platforms that exist on beats per a pattern string (e.g. `x.x.xx..`); colour-paired sets alternate. Synced to level BPM and audible in the music. | `pattern`, `set` | Challenge kit beat blocks, ctx.beat | P1 |
| Calliope Organ | S | Step on pipes to play notes; a maker-set melody played right opens things; also *sets the level BPM* when its tempo lever is pulled (whole level speeds or slows). | `melody`, `tempoSteps` | Rules, music | P1 |
| Escapement Gate | | Passes one actor per tick (turnstile on the beat): meters crowds, convoys and the hero. | `per` | | P2 |
| Spotlight Rig | | Moving spotlights on a pattern; lit = safe from stage hazards or (inverse) seen. | `pattern`, `mode` | stealth, gloom light | P2 |
| Tightrope Rigger | | Draw a tightrope between two poles; balance mechanic (lean) with pole gear bonus; bounces at mid-span. | `sag`, `wind` | Cl (rope), Te ribbon | P1 |
| Trapeze Chain | | Rework existing Trapeze into chains: swings phase-linked so releases catch the next bar. | `count`, `phaseStep` | Cl (bars), Mo swing | P1 |
| Teeter Board | | Stand on one end; a weight (or Strongbot) drops on the other and launches you to a set height. | `height` | | P1 |
| Hall of Mirrors Panel | | Mirror walls: some are portals, some reflect beams, some show the *other* layout (reveal hidden platforms only in reflection). | `kind` | dune beams, teleport | P2 |
| Midway Game Booth (x8) | | Real micro-games with prize tickets: Ring Toss, Milk-Tin Topple, Whack-a-Cog, Balloon Darts, Hoopla Fish (fishing rules), Test-Your-Timing (beat tap), Coin Pusher (physics), Cork Shoot gallery (moving target paths). One part with `game` prop. | `game`, `difficulty`, `prize` | party.js micro-games, Rules (`objectiveDone`), shop | P1 |
| Prize Counter | | Spend tickets on items/cards/furniture; maker stocks it. | `stock[]` | shop.js, Cd, H | P1 |
| Dunk Seat | | Hit the target: whoever sits (enemy, NPC) drops into water; lowers a gate. | | Wa, Rules | P3 |
| Firework Mortar Line | | Fires on beats; shells are hazards rising and then brief light platforms at burst. | `pattern` | ctx.beat | P2 |
| Zoetrope Drum | | Slotted spinning drum: pass through a slot at the right phase; inside, a looping animation hints a secret. | `slots`, `rpm` | | P3 |

Total: 15 + 17 parts (the booth counts as 8 variants) = 32+ mechanisms, 6 signature.

## 7.4 Terrain and decor (+44, the biggest land gap)

Universal-shape style: candy-stripe canvas over timber, painted boardwalk, brass plate with rivets, sawdust.

| Group | New pieces |
|---|---|
| Walkable | Big Top Tier Seating (curved, stackable), Ring Curb (circular kerb any radius), Tent Roof Slope (bouncy canvas), Tent Peak, Guy-Rope (walkable diagonal rope), Rigging Catwalk + ladder kit (4), Pier Deck + Pier Pilings (over water), Boardwalk Stairs, Funhouse Barrel (rotating walk-through tunnel), Funhouse Shuffle Floor (sliding boards), Wobble Stairs, Slide Hump Lane (giant slide, ribbon preset), Coaster Trestle (auto-generated under Coaster Track), Carousel Deck (turntable), Bandstand, Stage with Trapdoors |
| Midway kit | Booth shells (6 fronts), Food Carts (4), Ticket Arch, Marquee Sign (text prop, chasing bulbs), Fortune Tent, Strongman Stage, Photo Cut-Out Board (photo mode pose spot), Prize Wall, Queue Rails (wall-kick/vault height), Bulb String (path-drawn) |
| Clockwork set pieces | Giant Cog (static, 3 sizes), Clock Face Wall (real time or level time), Spring Coil Column, Brass Pipe run kit (4), Music Box Cylinder (pins as climbing holds), Automaton Statue (4 poses), Key Rack |
| Decor | Balloon Bunch (pop for tickets), Pennant Pole, Popcorn Spill, Hay Bale, Poster Wall (4 invented acts), Lantern Garland, Confetti Drift, Barrel Stack, Circus Trunk |

## 7.5 Items (12 → 20)

| Item | Effect | P |
|---|---|---|
| Pocket Metronome | Shows the beat as a HUD pulse and grants a "perfect step" window: jumps on the beat go 15% higher. | P1 |
| Oil Can | One mechanism runs double time for 10 s without overwinding; or un-rusts a seized one. | P1 |
| Spare Key (rework Brass Key) | Plug into any keyless cog to make it windable. | P1 |
| Prize Ticket Roll | 10 tickets (currency of the Prize Counter). | P1 |
| Stage Smoke Bomb | Vanish: enemies and spotlights lose you 4 s. | P2 |
| Balloon Bouquet | Slow-fall and +1 air jump while held; pops on hit. | P1 |
| Tuning Fork | Strike near Beat Blocks to hold their current state 4 beats. | P2 |
| All-Rides Wristband | Quest key; boards any ride without a ticket (GL flag). | P2 |

## 7.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Dodgem Dasher** (kart; rebuild Bumper Car) | Drift kart | Rubber skirt: bumps cost you no speed and shove rivals hard; weakest top speed. Unique: a wind-up key on the back: stunt tricks wind it for a stored boost. | P1 |
| **Coaster Train** (class-unique; rebuild Loop Coaster Cart) | Rail cart | Gravity rail physics on Coaster Track: lean in turns, pump at crests, brake, jump between parallel rails, couple extra cars. | P1 |
| Penny-Farthing "Highwheel" | Bike | Tall: rides through shallow water and over low enemies; hard to stop. | P2 |
| Human Cannon Sled | Rocket | One aimed ballistic launch, then steerable parachute. | P2 |
| Swan Pedalo | Boat | Pedal rhythm on the beat for speed (ties to ctx.beat). | P3 |
| Wind-Up Elephant (exists) | Walker | Keep; trunk spray puts out flaming hoops. | P1 |

**Track pieces (8):** Coaster Loop (true loop-de-loop), Corkscrew Pair, Carousel Roundabout (rotating road disc), Funhouse Barrel Tunnel (rotating: gravity follows), Big Top Ring with jump-through flaming hoops (boost if clean), Hall of Mirrors Split (one real route, two dead-end reflections that swap each lap), Beat Block Bridge (road segments on the beat), Cannon Launch Glide.
**Kart track: "Calliope Loop"** — a night midway lap where the whole track is on the music's beat: Beat Block bridge, carousel roundabout, loop and corkscrew over the pier, finishing through the big top ring. Final lap raises the BPM (and hazard speed) with the music.

## 7.7 Battle, cards, home, critters

**Species (Cog type, 12):**

| Line | Types | Hook |
|---|---|---|
| Tickit > Tocklet > Chronogear | Cog | *Wound Up*: acts twice every third turn. |
| Jestlet > Japester > Harlequirk | Cog/Trick | *Misdirect*: first single-target move against it each battle hits the attacker's ally/self instead. |
| Pinnip > Jugglotter > Cascadeal | Cog/Water | *Juggle*: holds two items, uses both. |
| Sparkit > Fizzlefox > Pyrowheel | Cog/Fire | *Finale*: on fainting, deals damage equal to turns survived x 8%. |

**Legend cards (6):** Ringmaster Overwind (*Overwind*: a card may attack twice, then is discarded); The Carousel Cavalry (*Rotate*: all cards shift one slot clockwise each turn); Maestro Metronome (*Tempo*: you choose whether this round resolves fastest-first or slowest-first); Madame Auguri (*Foretell*: look at the top 3 of either deck and reorder); Golden Ticket (*Admit One*: play any card free); Tilly Sprocket (*Tinker*: give a card a random keyword and +1/+1).

**Furniture set "Midway" (20):** Carousel Horse Seat* (rides up and down), Popcorn Cart* (free snack item daily), Calliope Organ* (play notes; saves a tune), Big Top Bed, Ticket Booth Wardrobe, Bulb Marquee Sign* (custom text), Striped Sofa, Drum Table, Juggling Pin Lamp, Fortune Machine* (daily hint/fortune), Jester Trunk, Mirror (funhouse, distorts hero), Cog Wall Clock, Trapeze Swing* (sit and swing), Balloon Arch, Prize Plush Shelf, Sawdust Rug, Tent Wallpaper, Boardwalk Floor, Brass Key Rack.

**Fish (4, pier and pond):** Hook-a-Duck (tin, counts as fish), Goldfish-in-a-Bag Prize Fish, Pier Pufferbrass (clockwork), Candyfloss Jelly. **Bugs (4):** Clockwork Ladybird (wind to release), Bulb Moth (lights go out when caught near), Ticket Tick (hides in ticket piles), Brass Dragonfly.

## 7.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Barnaby Brassbell (exists) | Barker | Midway game master; ticket exchange. |
| Tilly Sprocket (exists) | Mechanic | Gear Train tutorial; ride repairs. |
| The Key Keeper (promote booth to NPC: Mr. Latchford) | Keeper of winds | Sells keys/oil; sets wind limits. |
| Signora Volanta | Trapeze star | Acrobatics trainer (moveset); trapeze challenge. |
| Maestro's Apprentice, Pip Quaver | Musician | Teaches the beat; rhythm challenges. |
| Gus the Night Watchman | Lantern bearer | Opens the carnival after dark; ghost-train lore. |

**Quest chain "The Show Must Wind On" (6 steps):** (1) Barnaby: the carnival has run down; win 30 tickets on the midway to buy the first Spare Key. (2) Tilly: build a Gear Train from the mainspring to the Ferris Wheel. (3) Latchford: recover the stolen key from the Key Thief Magpie's nest atop the Helter-Skelter. (4) Pip Quaver: play the opening melody on the Calliope to set the tempo. (5) Volanta: cross the big top by Trapeze Chain to reach the Maestro. (6) Maestro Metronome; the carnival runs at full tempo (hub changes state: all rides active).

## 7.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Acrobat Suit** | Automatic bar/trapeze catches, perfect tightrope balance, extra flip (a third air jump if the second was on the beat). | Spinning dive kick. | Landings on enemies chain: each stomp +10% height (max 5). |
| **Spring-Heel Suit** | Hold crouch to compress, release for a charged super-jump (up to 3x); wall-rebound as a spring. | Sproing punch that launches enemies as projectiles. | Winds any mechanism by standing on it and bouncing. |

**Music:** dusk fairground waltz that the gameplay literally conducts, 3/4 at 150 BPM by default (configurable 90 to 180 via `carni.bpm`; hazards scale with it). Calliope/steam-organ lead, tuba oom-pah, snare and bass drum, glockenspiel, musical-saw pad. Every Beat Block, Cymbal Monkey and Marcher adds its own percussion voice, so a dense course *is* the arrangement. Wind-down effect: when the level's main key is unwound, pitch and tempo sag like a tired music box.

**Showcases:**
1. *Tight course* — **"Three-Ring Rhythm"**: three short acts at rising BPM: Marchers and Beat Blocks, Juggler's Arcs and Plate Spinners, then a Trapeze Chain finale.
2. *Open explore* — **"The Midway at Dusk"**: pier, big top, funhouse and eight working game booths with a Prize Counter; rides on paths to board; all townsfolk.
3. *Signature* — **"Mainspring"**: a single huge clock tower powered by one key: route power through Gear Trains to wake a coaster, which carries you to the next gear room, ending on a hand-laid Coaster Track run.

**Budget:** +44 land, +15 enemies, +2 minibosses, +24 mechanisms (incl. 8 booths), +8 items, +5 rides, +8 track = **~+155** with styled universals.

---

# 8. CLOUD — Cloudcastle Cadets

**Identity to deepen:** *the level is the air between things*. Wind lanes exist (the second-best signature file); the plan adds "airship convoys". Make the sky a traversable network (wind, cloud states, altitude) and make ships moving levels.

## 8.1 Audit (`src/franchises/cloud/`, 13 files, 1,970 lines — fewest visible defs: 93)

| Kind | Count | Notes |
|---|---|---|
| Enemies | 13 + 2 bosses (Quartermaster Squall, Admiral Cumulo & the Anvilhead) | All `Foe`. Fewest enemies. |
| Mechanisms | 15 | lanes.js: Wind Lane, Vane, Storm Sail, Updraft, Bellows, Weathercock, Spark Coil. mechs.js: bounce/fading/drift clouds, rigging net, weak deck, cannon, balloon lift, storm cloud. |
| Land | 26 | 4 island pieces, 7 cloud pieces, airship kit (6), academy (3). |
| Gear / spells | 11 / 7 | Wing Pack, Grapnel Bow are strong. |
| Items | 10 + 2 NPCs | |
| Rides | 6 | Galleon Airship (walkable deck + helm), Cadet Skiff, Gyro-Kite, Storm Cutter, Sky Whale, Nimbus Ram. No kart. |
| Showcase | 1 | |

**Thin or samey**
- One Galleon. There is no convoy, no ship-to-ship play, no ships as path-following level chunks with their own crews.
- Wind lanes carry you, and that is all: no lane junctions, speeds, tolls, or anything that travels in them besides you.
- Clouds are three behaviours (bounce, fade, drift). No weather *states*: a cloud cannot rain, freeze, charge, or be shaped.
- Nothing uses altitude: no thin air, no cloud layer to dive through, no above/below the weather.
- "Academy" is three buildings and a medal: no classes, ranks, exams.
- Enemies fly at you; few use the wind.

## 8.2 Enemies

### Clockwork (11)

| Name | Pattern | Read | Stomp | Extra props | P |
|---|---|---|---|---|---|
| Lane Drifter | A balloon-fish carried by any Wind Lane at lane speed, evenly spaced; reverses when the lane does. Stepping stones across gaps. | Lane ribbon speed. | B | `spacing` | P1 |
| Propeller Patrol | Imp flying a closed 3D loop at constant speed and altitude changes; gust behind it pushes. | Prop pitch. | Y | `wash` | P1 |
| Barometer Bobber | Floats up and down a vertical line on a period; height can be driven by the level's pressure variable. | Needle dial on its belly. | B | `travel`, `var` | P1 |
| Thunderhead Pacer | Small storm cloud pacing a line, striking lightning straight down every N seconds onto a visible scorch mark. | Rumble + glow 0.6 s. | N | `interval` | P1 |
| Kite Train | String of kites on one line flying a figure-eight; the string is a tightrope for the nimble. | Tail streamers. | B | `count` | P1 |
| Deck Swabber Loop | Mops a deck lane `pingpong`, leaving a slippery wet strip that dries on a timer. | Bucket slosh. | Y | `dry` | P1 |
| Rigging Rat Relay | Rats running up and down shroud lines in counter-phase: a climbing-timing gate on nets. | Squeak. | Y | `count` | P1 |
| Broadside Battery | Row of ship cannons firing in a rolling sequence across a gap between two ships. | Fuse sparks travel down the row. | N | `sequence` | P1 |
| Weathercock Spinner | Rotates to four fixed bearings on a period, and the Wind Lane it is linked to turns with it: a living vane. | Crow before turning. | Y | `bearings` | P1 |
| Hail Hopper Line | `hop` enemies bouncing cloud to cloud in order, hardening each cloud to ice for 3 s as they land. | Ice crackle. | B | `freeze` | P2 |
| Signal Flag Semaphore | Stationary cadet-bot flagging a sequence; a gust fires in the flagged direction after each signal (a readable gust pattern). | The flags. | Y | `sequence` | P2 |

### New free-roaming and tactical (4, to lift cloud from the lowest count)

| Name | Role | Behaviour (reads wind) |
|---|---|---|
| Sail Slasher | Saboteur | Targets sails and balloons, not you: cuts your airship's speed or drops a Balloon Lift. Defend your rigging. |
| Cloud Shepherd | Mover | Herds Drift Clouds away from you (removing your platforms) with a crook; knock it off to take the crook and herd them yourself. |
| Boarding Party | Squad | Corsairs who arrive by grapnel from a passing ship along visible lines; cut the lines before they land. |
| Fog Lurker | Ambusher | Only exists inside fog/cloud volumes; clear the fog (wind, sun) and it evaporates. |

### Minibosses and bosses

| Name | Tier | Fight |
|---|---|---|
| **Captain Petrel and the Sister Sloops** | Miniboss | Convoy fight: three small ships flying a formation path around yours; board each by wind lane, grapnel or cannon-launch, cut its balloon, get back before your own drifts. |
| **Headmaster Nimbostratus** | Miniboss | The academy's final exam: a storm-giant examiner who sets three trials in sequence in one arena (glide slalom, lane navigation with shifting vanes, a duel on a tilting deck) and grades each; fail one and repeat only that trial. |
| Quartermaster Squall (exists) | Boss | Keep. |
| Admiral Cumulo & the Anvilhead (exists) | Boss | Keep; expand to a full convoy assault where the dreadnought is a moving level with interior decks. |

## 8.3 Mechanisms

Signature family: **Skyways, Weather-Shaping and Convoys**.

| Name | Sig | What it does | Props | Combines with | P |
|---|---|---|---|---|---|
| Skyway Junction | S | Wind-lane node: lanes join/split; a Vane picks the outlet; lanes have speed classes (breeze, gale, jetstream) and anything light travels them (crates, coins, enemies, karts with sails). Lanes become a routable network like rails. | `outlets`, `class` | lanes.js, Mo, Rules | P1 |
| Convoy Ship | S | Any authored group of parts flagged as a ship follows a path as one rigid body with walkable decks, own colliders, crew, cannons and a `formation` slot. Makers build a ship from the hull kit, tag it, draw its route. Ships dock on rules. | `group`, `track`, `speed`, `dockAt` | Mo (group mover with carry), Be (formation), Ru | P1 |
| Cloud Seeder | S | Changes a cloud's state: **vapour** (pass-through fog) → **puff** (soft, bouncy) → **heavy** (solid, rains: fills pools below, waters plants) → **ice** (slippery solid, hail) → **charged** (lightning source, powers Spark Coils). Seeders, sun and cold shift states. | `to`, `radius` | Wa, weather, frost/crumb heat, Rules | P1 |
| Cloud Sculpt Brush (editor) + Cloud Kiln (play) | S | terrain_patch in cloud material; in play, the Kiln lets the hero reshape a small cloud patch (raise/lower) with a limited charge. | `charge` | Te patch | P2 |
| Altitude Bands | S | Level-wide layers: **undercloud** (rain, low visibility), **cloud deck** (fog; lanes strongest), **clear** (default), **thin air** (floaty jumps, air meter, stronger glide). Band boundaries are authored heights; rules can raise the deck. | `heights[3]` | weather, Ca, Feel (gravity mul), water air meter reuse | P1 |
| Pressure Barometer | S | Level variable `pressure` that Balloon Lifts, Bobbers and cloud heights follow; valves and storm events change it. One knob that moves a whole level vertically. | `var`, `step` | Rules (`setVar`, `varCompare`) | P1 |
| Mooring Mast and Line | | Dock for ships; the line is a zip/tightrope while moored. | `channel` | Cl (rope) | P1 |
| Grapnel Ring | | Target for Grapnel Bow / swing points; chains for swinging traversal. | `swing` | Cl | P1 |
| Sail Trampoline | | Slack sail to bounce on; taut (wind on) launches along the wind. | | lanes | P1 |
| Deck Tilt Rig | | Ship deck that rolls with wind/turns; loose crates and cannonballs slide. | `maxRoll` | Convoy Ship | P2 |
| Lightning Rod Relay | | Chain of rods carrying a strike along a path to open things; charged clouds feed it. | `path` | Rules, Spark Coil | P2 |
| Rain Gutter Flume | | Channels rain from heavy clouds into a slide/water tube. | | Wa tube | P2 |
| Glider Launch Catapult | | Launch with a Wing Pack/glider at set speed and angle. | `power`, `angle` | flight | P1 |
| Wind Chime Lock | | Chimes ring in the order the wind reaches them; reroute lanes to play the code. | `code` | Rules | P3 |
| Sky Buoy Gate (rework Sky Buoy) | | Checkpoint rings for glide courses with total count and timer. | `course` | Rules (`collectedAll`), Challenge medals | P1 |
| Ballast Drop Hatch | | Drop ballast sacks from a ship to rise; take on to sink: altitude control by cargo. | | Convoy Ship, carry | P2 |

Total: 15 + 16 = 31 mechanisms, 6 signature.

## 8.4 Terrain and decor (+44)

Universal-shape style: cloud (soft rounded bevel, subsurface white, no hard edges), sky-island turf over hanging rock roots (underside auto-generated), brass-and-timber ship plank, academy marble.

| Group | New pieces |
|---|---|
| Walkable | Sky Island Large (terrain_poly preset with rooty underside), Floating Rock Chain (3), Hanging Vine/Root ladder, Cloud Shelf, Cloud Tunnel, Cloud Slide (ribbon preset), Cumulonimbus Tower (stackable anvil), Rainbow Bridge (solid only after rain + sun), Waterfall-to-Nowhere ledge, Star-point Spire, Stone Ring (floating, rotating optional) |
| Hull kit (for Convoy Ships) | Hull Bow / Mid / Stern (3 sizes each: sloop, frigate, dreadnought = 9), Deck Hatch, Captain's Cabin, Cargo Hold room, Gun Deck, Envelope/Balloon (3), Propeller Nacelle, Rudder Fin, Figurehead (4), Bridge Wheelhouse, Rope Ladder, Plank |
| Academy campus | Lecture Dome, Dormitory Wing, Observatory (rotating), Wind Tunnel Hall (indoor lane), Training Yard, Bell Cloister, Library Bridge, Flag Court, Launch Deck |
| Decor | Weather Vane (cosmetic), Telescope, Sky Lantern, Signal Flags line (text prop → flag code), Windsock (shows local wind: a teaching tool), Chart Table, Barrel, Crate, Cloud Sheep, Ribbon Streamer Pole, Sun Dog halo sky prop |

## 8.5 Items (10 → 18)

| Item | Effect | P |
|---|---|---|
| Pocket Vane | Bend the Wind Lane you are in toward your facing for 3 s (steer the wind itself). | P1 |
| Bottled Cloud | Throw: spawns a puff platform for 8 s anywhere. | P1 |
| Silver Iodide Flare | Seeds a cloud one state forward. | P1 |
| Updraft Feather | One free vertical burst while gliding. | P1 |
| Oxygen Lozenge | Refill air in thin air; +30 s. | P2 |
| Grapnel Reel | Consumable long grapnel shot without the bow. | P2 |
| Storm Glass | Shows upcoming wind/weather changes 10 s early (HUD forecast). | P2 |
| Commission Scroll | Quest rank item (Cadet → Ensign → Captain; GL flag gates). | P2 |

## 8.6 Vehicles, kart and track

| Ride | Class | Distinct | P |
|---|---|---|---|
| **Gale Racer** (kart) | Drift kart | Deployable sail: in any Wind Lane or tailwind gets a free boost, headwinds punish; best glider in the kart kit. | P1 |
| **Cadet Frigate** (class-unique; with Galleon rebuilt on it) | Airship | True airship handling: ballast for altitude, slow yaw, momentum, broadside cannons; walkable while flying; a second player or pal can man a cannon. Three hull sizes with different crews. | P1 |
| Thermal Sailplane | Glider | Gains height only in updrafts/lanes; longest glide ratio in the game. | P1 |
| Gyro-Kite (exists) | Helicopter | Retune as precise hover craft. | P1 |
| Lightning Kite Board | Board | Kite-surf on cloud tops; jumps hang; charged clouds give boosts. | P2 |
| Balloon Basket | Balloon | Altitude only (burner/vent); travels wherever lanes go: slow, scenic, strategic. | P3 |

**Track pieces (8):** Cloud Road (soft: slight sink, big bounce off crests), Wind Lane Boost Ribbon (visible lane along the track, direction flips per lap), Airship Deck Crossing (drive across a moving convoy; ships shift each lap), Storm Eye Tunnel (lightning strikes on scorch marks), Rainbow Anti-Grav Arc, Glide Gap with Updraft Rings, Mast Slalom, Thin-Air Summit (low gravity: floaty jumps).
**Kart track: "Jetstream Jubilee"** — academy launch deck, cloud road, a long glide through updraft rings onto a convoy of three moving airships, the storm eye, and a rainbow arc home. Wind direction changes each lap, flipping which line is fast.

## 8.7 Battle, cards, home, critters

**Species (Gale type, 12):**

| Line | Types | Hook |
|---|---|---|
| Puffling > Cumulamb > Nimburam | Gale/Water | *Rain Dance*: sets rain on entry. (Puffling and Nimbus Ram exist as enemy/mount: reuse models.) |
| Zephlet > Galegull > Tempestrel | Gale | *Tailwind*: party speed +1 stage for 3 turns on entry. |
| Sparkmoth > Voltwing > Thundroth | Gale/Volt | *Charged*: contact may paralyse; boosted in storm. |
| Kitekin > Windrake > Skywyrm | Gale/Dragon | *Soar*: untouchable by ground moves; drops when hit by Frost. |

**Legend cards (6):** Admiral Cumulo (*Flagship*: your other cards get +1/+1 while it is in play); The Anvilhead (*Broadside*: attacks all four slots for half); Quartermaster Squall (*Ration*: both players' energy is capped at 3 while in play); Headmaster Nimbostratus (*Exam*: reveal top card of each deck; higher cost wins a free play); Sky Whale (*Carry*: move with an adjacent card to any slots); Wingmaster Halloway (*Take Wing*: one card dodges all attacks this turn).

**Furniture set "Cadet Quarters" (20):** Hammock Bed* (sways; nap to change time of day), Chart Table* (shows world map), Brass Telescope* (look at the hub's sky/other players' islands), Barometer Wall Clock* (shows current level weather), Porthole Window, Cloud Sofa (bouncy), Ship's Wheel Coat Rack, Sky Chest, Lantern Mobile, Signal Flag Bunting* (custom message), Bunk Locker, Rope Rug, Propeller Ceiling Fan, Windsock Stand, Globe of Winds, Cadet Desk, Feather Quill Lamp, Sky Wallpaper (time-of-day tinted), Deck Plank Floor, Cloud-in-a-Jar Nightlight.

**Fish (4, "sky fishing" off island edges into cloud):** Cloud Minnow, Kite Ray (pulls you along if hooked), Stormgill (storm only), Silverlining Sturgeon (rare, after rain). **Bugs (4):** Zephyr Dragonfly (rides lanes), Thistledown Mite (drifts; chase on the wind), Halo Beetle (thin air only), Lightning Bug (charged clouds only; literal).

## 8.8 Townsfolk and quest chain

| Name | Role | Service |
|---|---|---|
| Wingmaster Halloway (exists) | Flight instructor | Glide lessons; Sky Buoy courses. |
| Quartermistress Pip (exists) | Stores | Shop; ship parts. |
| Professor Isobar | Meteorology master | Cloud Seeder and Barometer tutorials; forecasts. |
| Bosun Marlinspike Jo | Deck chief | Convoy crew quests; rigging challenges. |
| Cadet Wrenna Updike | Classmate rival | Friendly races and duels; later a companion. |
| Old Stratus | Lighthouse keeper of the Sky Beacon | Lore; lights fast-travel beacons. |

**Quest chain "Earning Your Wings" (rank-based, 6 steps):** (1) Halloway: pass the glide slalom (Cadet). (2) Isobar: make it rain on the academy garden by seeding the right cloud; then freeze a cloud stair to the Observatory. (3) Pip: salvage 3 hull parts from a wreck in the undercloud. (4) Jo: crew the Cadet Frigate on a convoy escort; repel a Boarding Party (Ensign). (5) Wrenna: race her through the Skyway network; she joins as companion. (6) Headmaster's Exam miniboss: graduate as Captain; your own Convoy Ship becomes a mobile hub/home plot.

## 8.9 Power suits, music, showcases

| Suit | Move | Attack | Passive |
|---|---|---|---|
| **Gale Cape** | Glide with real lift: flare to climb on speed, dive to gain it; hold in any wind to be carried at lane speed and steer across it. | Gust palm (pushes enemies/props, turns vanes, fills sails). | Never blown by hostile wind. |
| **Nimbus Suit** | Become a small cloud: float slowly upward, drift through grates and fog, then **rain** on things below (grow plants, fill pools, short out sparks) or condense to drop as a hail pound. | Lightning zap when charged by a storm cloud. | Immune to lightning; blown twice as hard by wind. |

**Music:** soaring adventure in 12/8, 116 BPM. French horn melody, harp arpeggios, solo violin, snare rolls (academy), wind chimes. Altitude layer: instrumentation thins and gains choir pads as you rise into thin air; undercloud adds low strings and distant thunder. Wind layer: riding a lane brings in a rushing string ostinato whose tempo feel follows your speed. Convoy combat swaps to a brassy hornpipe-style jig in 6/8.

**Showcases:**
1. *Tight course* — **"Cadet Trial: Crosswind"**: Barometer Bobbers, Lane Drifters, Thunderhead Pacers and Sail Trampolines over open sky; Sky Buoy Gate medals.
2. *Open explore* — **"The Archipelago Above"**: twelve islands and the academy linked by a Skyway network the player re-routes; four altitude bands; sky fishing; all townsfolk.
3. *Signature* — **"Convoy Run"**: the whole level is five airships flying in formation along a route: hop ship to ship by lane, grapnel and cannon as the convoy passes through a storm, with the ships re-ordering twice.

**Budget:** +44 land, +15 enemies, +2 minibosses, +16 mechanisms, +8 items, +5 rides, +8 track = **~+155** with styled universals.

---

# 9. Cross-franchise notes for implementers

## 9.1 What makes each world play differently (the distinctness check)

| World | The one question every room asks | Signature state (shared by enemies, items, rides, terrain) | New system file |
|---|---|---|---|
| champ | "Can you beat the score?" | Hype stars, medals, brackets | `champ/tourney.js` |
| crumb | "What state should this be in?" | Temperature → frozen/set/soft/molten/steam | `crumb/phase.js` (grows heat.js) |
| frost | "How do you keep your speed?" | Slide momentum, snow as material, warmth as carried resource | `frost/slide.js`, `frost/snowcraft.js` |
| fold | "How should the world be folded?" | Crease angles, flat/3D, ink | `fold/crease.js`, `fold/flat.js` |
| dune | "Where does the light and the sand go?" | Sun angle, beam colour, sand level | `dune/sun.js`, `dune/sand.js` |
| stomp | "What size should you be?" | Hero size class, city allegiance | `stomp/scale.js` |
| carni | "Are you on the beat?" | BPM clock, rotary power | `carni/beat.js`, gearing in windup.js |
| cloud | "Which way is the wind going?" | Lane network, cloud state, altitude, pressure | `cloud/skyway.js`, `cloud/convoy.js` |

Rule for reviewers: if a proposed part would work unchanged in another world, it belongs in the universal kit, not here.

## 9.2 Dependencies on Wave 0/1 cores

| Core | Needed by (highest-value uses) |
|---|---|
| Motion (path_track, group movers with carry, `distribute`) | cloud Convoy Ship (P1 blocker: needs a **group rigid mover**; request hook), carni Coaster Track and rides, stomp convoys/trams, frost Gondola and Avalanche Run, fold Crease Line (needs a `pivot` motion kind about an arbitrary hinge; request hook) |
| Behaviours (`$ai`, formation, territory) | All 90 clockwork enemies. Request: `pattern` string support (`x.xx.`) and `period` in beats when `ctx.beat` exists. |
| Rules | champ Event Board/Bracket, dune Shadow Plate, stomp meters, carni Calliope; all emit named channels and `objectiveDone`. |
| Water volumes | crumb Soup Lake recipes (viscosity, opacity, friction flags on the volume), dune Sand Body (`waterMode:'sand'`: walkable surface, slow sink), frost Under-Ice Lake and Freeze, cloud heavy-cloud rain fill. |
| Terrain (ribbon, patch, poly, world-scale UVs) | frost Slide Chute kit, carni Coaster Track, dune dune crests, cloud Cloud Sculpt, stomp street ribbons, fold runtime ink strokes (needs runtime ribbon creation with a collider budget). |
| Climb | champ bars/rings, fold Tape Line/Staple Rungs, carni tightrope/trapeze, stomp fire escapes, frost ice wall. |
| Camera volumes | fold Flat Lane (`side2d`), stomp Scale Zone (zoom by size class), frost slide cam, carni coaster rail cam. |
| Feel/moves | stomp size classes scale jump/gravity/step height (must go through the Feel stream; keep movement tests green at toy size), cloud thin-air gravity multiplier. |
| Game layer | Medals/records (champ), allegiance flag (stomp), rank flag (cloud), hub state changes after quest chains (all). |
| Kits | Kart (8 karts, 64 pieces, 8 tracks), Battle (96 species, 8 types), Cards (48 legends), Home (160 furniture, 32 fish, 32 bugs). |

## 9.3 Totals delivered by this doc

| | Per world | x8 |
|---|---|---|
| Clockwork enemies | 11 to 12 | 90 |
| Tactical enemies | 3 to 4 | 28 |
| New minibosses/bosses | 2 | 16 (every world ends at 2 + 2) |
| New mechanisms | 16 to 24 | ~137 incl. 8 midway booth variants (48 signature) |
| New signature land/decor | 28 to 44 | 310 |
| New items | 8 to 10 | 66 |
| New/rebuilt rides | 4 to 6 (1 kart, 1 class-unique) | 40 |
| Track pieces / tracks | 8 / 1 | 64 / 8 |
| Species / legend cards | 12 / 6 | 96 / 48 |
| Furniture / fish / bugs | 20 / 4 / 4 | 160 / 32 / 32 |
| Townsfolk / quest chains | 6 / 1 | 48 / 8 |
| Power suits | 2 | 16 |
| Showcases | 3 | 24 |

## 9.4 Build order within each franchise stream

1. **P1 system file** (the new signature state) with an editor debug overlay, before any content that reads it.
2. **10 clockwork enemies** on the behaviours core (cheap, high value to makers, unblock the tight-course showcase).
3. **Signature mechanisms (6)**, then the P1 general mechanisms.
4. **Styled universal shapes + walkable signature land**, then set pieces, then decor.
5. **Kart + class-unique ride + 8 track pieces + track.**
6. **Kit content** (species, cards, furniture, critters), which is data-heavy and model-light.
7. **Townsfolk, quest chain, suits, music**, then the three showcases as the acceptance test: each showcase must be completable by the replay harness.

## 9.5 Quality bars specific to this content

- Every clockwork enemy has a **tell at least 0.4 s long** in both animation and sound, and a ghost-path preview in the editor showing where it will be at each beat/second.
- Every signature mechanism shows its state at a glance from 20 m (colour, shape or motion; never text).
- No new part ships without label, description and prop tips (text.lint), and every scalable piece passes gallery.scale at 1x and 6x.
- Each world's three showcases together must use at least 80% of that world's new mechanisms and all 10+ clockwork enemies.
