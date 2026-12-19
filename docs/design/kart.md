# Kart Toolkit design (kit-kart)

Scope: everything a maker needs to build a complete, original kart-racing *game* inside Toybox: track pieces, surface-space physics, drift/boost, 24 items, AI, modes, kart parts, editor flow. Companion doc: `mech_vehicles.md` (all other drivables; the kart is handling class 1 there).
Priorities: **P1** must ship in Wave 3, **P2** should, **P3** nice. Everything named here is original.

## 0. Honest audit of what exists

| Thing | File | What it really does | Verdict |
|---|---|---|---|
| Go-Kart | `src/parts/vehicles.js` (`Kart`) | Yaw-rate arcade car on world collision. Drift = hold jump/crouch + steer; one timer, two boost lengths (0.7 s / 1.1 s), three spark colours but only two tiers. Bounces off walls, sinks in water. | Good seed. No hop, no slide angle control, no slipstream, tricks, coins, weight, surfaces. Cannot leave a flat-ish floor. |
| Race Kart 2 | `src/franchises/champ/rides.js` | A `defineMount` gait record (legged-creature controller, camera-relative instant steering) wearing a kart mesh. | A reskin of a horse. Replace. |
| Grand Circuit | `src/systems/racing.js` | `RacePath` Catmull-Rom through `race_ring`s, laps, positions, results board, `RivalRacer` with lookahead steering, lanes, rubber band, stuck recovery. | Solid lap bookkeeping to reuse. Track = rings on any ground, so no track identity, no walls, no loops. Rivals are all one driver with a `skill` 1 to 5. |
| Kart items | `racing.js` `KART_ITEMS` | 3 items: Turbo x3, Zap Bolt x3, Star Dash. Uniform random, no position weighting, rivals never use items on you (they only get boosts). | Token. |
| Parts | `_base/games.js` | `circuit_start_gate`, `circuit_finish`, `circuit_rival`, `circuit_boost_pad`, `circuit_item_box`; garage has tyre wall and cone. | 5 race parts. No track pieces at all. |
| Garage | `src/systems/garage.js` | Paint, 7 wheels, 7 engines as stat multipliers on any ride. | Not kart-specific; see section 7 for how kart parts slot in. |

Summary: racing exists as "rings in a field with clones chasing you". The kit below turns it into authored tracks with their own geometry, physics and rules.

## 1. Architecture in one page

- **Track** = a graph of **segments**. Each segment is a `terrain_ribbon` (Wave 1 terrain, `curvekit.js`) with nodes `{pos, roll, width, flags}`. Track pieces are *presets that append nodes*; a maker can also free-draw the spline. One mental model, two ways to author.
- **Baked samples**: every 1 m along each segment: `pos, T (tangent), N (surface normal), B (side), halfWidth, surfaceId, edgeL, edgeR, flags`. Rotation-minimising frames plus per-node roll, so loops and corkscrews never flip.
- **Kart state in surface coordinates** `(seg, s, u, h)` = distance along, lateral offset, height above surface, plus heading `theta` relative to `T` and velocities `(vs, vu, vh)`. Gravity is `-N` on *stuck* segments (loops, mag-rail, pipes) and world-down elsewhere. When `h > 0` and not stuck the kart is ballistic in world space and re-acquires the nearest sample on landing.
- Why: loops/anti-grav/pipes become trivial, AI steers in 2D `(s,u)`, race position is just `lap + s`, minimap and wrong-way detection are free, ghosts compress to 6 bytes per sample, respawn points are `s` values.
- **World mode**: the same controller with frame = ground normal from world collision, for battle arenas, hub worlds and free roaming. A kart placed in a normal level still works exactly like today's `kart` part, but with the new handling.
- Data: `level.ext.kart = { track:{segments, links, startS}, rules:{laps, cc, items, racers, mode}, itemTable?, aiLine?, ghosts:{staff?}, music }`. Game-level: `GameProject.systems.kart = { cups:[{id,name,tracks:[levelId x4]}], unlocks, roster }`.
- Files (owner: Wave 3 kart streams): `src/kits/kart/{track,bake,physics,drift,items,ai,race,ghost,battle,hud,parts}.js`, chunk `assets/kit-kart.js`. `racing.js` lap logic is lifted into `race.js`; old `circuit_*` parts keep working through an adapter (rings become a width-8 flat ribbon).

## 2. Track pieces (130; P1 = 80)

All pieces snap end-to-end (magnetic sockets with position, tangent, roll, width), accept `$motion` (a moving bridge is a track piece on a path), take a **surface paint** and an **edge type** per side, and are recoloured per franchise theme. Every curve/hill/loop piece exposes its numbers; nothing is a fixed size.

Common props on every road piece: `width` (4 to 40 m), `lanes` (cosmetic), `surface` (see 2.9), `edgeL/edgeR` (rail, wall, bumper, kerb, open, ghost-wall), `bank` (deg), `theme`, `aiSpeedHint`, `stick` (auto / always / never).

### 2.1 Road basics (16, P1)
| Piece | Key props |
|---|---|
| Straight (short, medium, long) | `length` 4 to 200 |
| Curve: gentle 15, 30, wide 45, tight 45, wide 90, medium 90, tight 90, hairpin 180 | `radius` 6 to 120, `angle` 5 to 360, `bank` |
| S-bend, Chicane | `offset`, `length` |
| Taper wide-to-narrow, narrow-to-wide | `widthA`, `widthB` |
| Start/finish grid straight | `gridSlots` 2 to 12, `stagger` |

### 2.2 Elevation (12, P1 8)
Ramp up (gentle, steep), ramp down (gentle, steep), crest, dip, rollers (`count`, `amp`), climbing S, spiral up, spiral down (`turns` 0.25 to 12, `rise` per turn), arch bridge, washboard bumps.

### 2.3 Banking (8, P1 5)
Banked curve 45/90/180, bowl turn (parabolic cross-section: higher line = faster), wall-ride curve (bank up to 85), camber twist entry/exit, velodrome end, off-camber curve (banked the *wrong* way: a deliberate difficulty piece).

### 2.4 Stunt and 3D (12, P1 6)
| Piece | Behaviour | Props |
|---|---|---|
| Loop | stuck while `vs` > `minSpeed` (default 9 m/s); below that you peel off and get recovered | `radius` 6 to 40, `tilt`, `minSpeed` |
| Tilted loop | loop whose exit is offset sideways | `offset` |
| Corkscrew L / R | road rolls 360 while travelling | `length`, `turns` 0.5 to 4 |
| Barrel tube | closed tube; drive on any wall, `u` wraps 360 | `radius`, `length` |
| Half-pipe | open U; riding high then dropping gives a trick boost | `radius`, `length` |
| Full pipe curve | tube that also turns | `radius`, `angle` |
| Twist 180 | road ends upside down (pairs with inverted straight) | `length` |
| Inverted straight | ceiling road | `length` |
| Wall-to-ceiling transition | quarter roll | `dir` |
| Helix tower | stacked spiral with stuck surface | `turns`, `radius` |
| Vertical climb / dive | 90 degree wall up or down with rounded lips | `height` |

### 2.5 Mag-rail (anti-gravity) (8, P1 5)
Mag gate in, mag gate out (wheels fold into hover pads; camera rolls with `N`), mag ribbon straight, mag ribbon curve, mag wall, **planetoid wrap** (road around a sphere, `radius`), **mag bumper post** (hitting it = spin-bump boost), **spinner ring** (drive through = boost + 1 s auto-roll).
Mag rule that changes play: while magnetised, kart-to-kart and kart-to-bumper contact gives *both* parties a spin-bump boost instead of a shove, so you aim *at* things.

### 2.6 Jumps and glide (12, P1 7)
Kicker ramp (small, large), trick ramp (glowing lip = trick window), gap pair, **kite launcher** (deploys the kite, see 3.6), kite landing strip, updraft column, wind ring (air boost), **cannon** (auto-flight along an authored arc, used to stitch distant track islands), bounce cap, cliff drop, split-level jump (land on upper or lower road).

### 2.7 Water (10, P1 5)
Shore ramp, underwater road straight, underwater curve, kelp tunnel, bubble lift (rises to a higher road), current lane (`force`, pushes along or across), whirlpool hazard, **skim strip** (stay above `skimSpeed` to hydroplane a shortcut, sink to the slow road below otherwise), waterfall curtain (hides a shortcut), air-lock exit.
Underwater handling: see 3.7. Works with any Wave 1 water volume: the track only needs to pass through water.

### 2.8 Splits and shortcuts (10, P1 6)
Y-split, Y-merge, three-way split, over/under crossover, at-grade crossing (figure-8), **boost cut** (off-road gap only worth it with a boost), breakable wall (item or boost breaks it for everyone behind), secret tunnel, **toll gate** (opens for racers holding N coins), **switch junction** (branch chosen by rule: per lap, per position, by channel).

### 2.9 Surfaces and pads (12, P1 8)
| Surface | Top speed | Grip | Notes |
|---|---|---|---|
| Tarmac | 100% | 1.0 | default |
| Cobble | 97% | 0.95 | rumble, camera micro-shake |
| Grass verge | 70% | 0.85 | off-road (ignored while boosting) |
| Sand | 60% | 0.8 | off-road, dust plume |
| Mud | 55% | 0.7 | off-road, sticks to kart for 2 s |
| Ice | 100% | 0.35 | drift charges 1.5x, hard to exit |
| Rubber | 100% | 1.0 | bounces on landing, hop is 2x |
| Tar | 45% | 1.2 | cancels boosts |
| Glass / cloud / rainbow | 100% | 1.0 | cosmetic, transparent or glowing |
| Conveyor | +/- `speed` | 1.0 | adds velocity along or against |
| Boost pad / boost strip | boost | - | pad = one kick, strip = while on it |
| Rumble kerb | 100% | 0.9 | audio + slows only if held |

Surfaces are paint: apply to a whole piece or drag a patch `(s0, s1, u0, u1)` onto any piece.

### 2.10 Race objects (10, P1 8)
Start gate (owns the rules), hidden auto-checkpoints (generated every 40 m; makers never place them unless they want to), item box (single, row of N, double-item, on a path), coin line (`count`, `shape` line/arc/zigzag), lap banner, respawn marker (override), **AI lane ribbon** (optional hand-drawn racing line or shortcut permission), camera fly-by path for the intro.

### 2.11 Track hazards (12, P1 6)
Pendulum mallet, rolling boulder lane, crusher gate, crossing traffic (any part on a path flagged hazard), flame jet, storm cloud (zaps a lane on a timer: Wobble), puddle spawner, snapper plant, herd crossing, falling rocks, swing gate, geyser (launches you: a risk shortcut).
All are ordinary parts obeying `$motion`/rules, so their timing is deterministic and learnable.

### 2.12 Edges and scenery (8, P2)
Guard rail, tyre wall, soft bumper, open edge, tunnel shell, grandstand (crowd cheers by proximity and position), banner arch, auto arrow boards (placed automatically on the outside of any curve tighter than `radius` 30).

## 3. Driving model

Reference speeds are for the Brisk class. All tunables live in one table `KART_TUNE` so the Feel stream can adjust without touching logic.

### 3.1 Core
| Quantity | Value |
|---|---|
| Top speed (stat 5) | 20 m/s; each Speed point = +/-0.5 m/s |
| Acceleration | 0 to top in 3.2 s (stat 5); each Accel point = -/+0.25 s |
| Steering yaw rate | 1.9 rad/s at low speed, 1.3 at top; each Handling point +/-0.08 |
| Brake / reverse | 28 m/s2 / top 6 m/s |
| Coins | each coin +1% top speed, max 10; lose 3 when hit |
| Weight | kart-kart bumps exchange lateral speed by weight ratio; heavy shoves light |
| Wall contact | glancing (< 50 deg) = scrape, -15% speed per second, sparks; head-on = stop + 0.3 s stun |
| Off-road | per surface table; boosts ignore it |

### 3.2 Drift and mini-turbo (P1)
1. **Hop** on drift press: 0.12 s, 0.35 m. Steer during the hop commits drift left or right. No steer = plain hop (used for trick lips and dodging Soap Bars).
2. **Slide**: kart yaws into the turn at a base 1.35 rad/s; steering in/out changes it across 0.6 to 2.1 rad/s. The body shows a 25 degree slip angle; camera shifts 0.6 m to the outside.
3. **Charge** accrues at `0.5 + 1.0 x inwardSteer` units per second (steering hard in charges faster but demands room).
4. **Release** drift to fire the stored tier:

| Tier | Charge | Spark colour | Boost |
|---|---|---|---|
| Spark | 0.9 | blue | +20% for 0.5 s |
| Flare | 2.0 | orange | +25% for 1.0 s |
| Blaze | 3.4 | violet with a screech-whistle | +30% for 1.6 s |

5. Bumping a wall or dropping below 8 m/s cancels the charge. On ice, charge is 1.5x.
6. **Drift style** per body (P2): *Slide* (above) or *Carve* (bikes: no outward slide, tighter line, Blaze unavailable, but can wheelie on straights for +5% until bumped).
7. Assist option "Auto-drift" (for young players): drift engages automatically over 0.5 steer, max tier Flare.

### 3.3 Boost stack
One boost channel: strength = max of active sources, timer = max remaining; a new source always gives the "kick" (FOV +8, exhaust flame, 0.15 s of 60 m/s2 acceleration).

| Source | Strength | Time |
|---|---|---|
| Start boost: perfect (press in the 0.25 s window at "2") / good | +30% / +20% | 1.5 / 0.8 s |
| Start stall (pressed too early) | 0.8 s of smoke, no movement | |
| Mini-turbo | see 3.2 | |
| Trick (3.5) | +22% | 0.7 s (1.0 s for a flip) |
| Boost pad / strip | +35% | 1.0 s / while on |
| Slipstream (3.4) | +18% | 1.5 s |
| Mag spin-bump | +20% | 0.6 s |
| Wind ring | +25% | 0.8 s |
| Fizz items | +40% | 1.6 s each |

### 3.4 Slipstream (P1)
Stay within a 14 m, 12 degree cone behind any racer for 1.2 s (air streaks converge on screen, rising whistle) to earn the boost. Breaking the cone resets it.

### 3.5 Tricks (P1)
Press drift/hop within 0.2 s of leaving any lip flagged trick (all ramps, half-pipe rims, rollers above a set speed). Stick direction picks the animation (spin left/right, front flip, back flip); flips need 0.7 s of air and pay the longer boost. Landing while still animating = fumble (no boost, -20% speed).

### 3.6 Kite (glide) (P1)
Kite launchers deploy the kite: forward speed held, sink 2.5 m/s, pitch down trades height for speed (up to +25%), pitch up flares (min 70% speed, stalls into a drop after 1.5 s). Updrafts lift, wind rings boost. Kite folds on touching road. Kite part stats change sink and turn (section 7).

### 3.7 Underwater (P1)
Auto-switches when the road sample is inside a water volume: propeller out, gravity 45%, hop and ramps float 2x longer, top speed -5%, steering +10% slower to respond, bubbles trail, audio low-passed. Heavy karts lose less speed.

### 3.8 Hit reactions
| Hit | Effect |
|---|---|
| Spin (Soap, Bonk Nut, Wingding) | 1.0 s spin, speed to 35%, lose 3 coins |
| Tumble (Wasp, Keg, Tax slam) | 1.6 s tumble, speed to 0, lose 3 coins and held item |
| Squash (Jumbo) | 2.0 s flat, top speed 60% |
| Wobble (Gong, storm cloud) | 4 s: steering lags 0.2 s, top speed 75% |
| Stuck (Gum) | 1.5 s at 50% speed |
1.5 s of flicker-invulnerability after any hit. Starburst and Jumbo ignore all of it.

### 3.9 Recovery
Out of bounds, peeled off a loop, sunk, or stuck 3 s: a **tow balloon** lifts the kart to the last respawn `s` (cost: about 2.5 s, 2 coins). Player can also hold a key to request it.

### 3.10 Controls (both schemes, via Bindings context `vehicle`)
| Action | Keyboard + mouse | Two hands on keys |
|---|---|---|
| Steer / accelerate / brake | A D / W / S | A D / W / S |
| Drift + hop + trick | Space | Space |
| Use item (hold to hold behind) | LMB or E | / |
| Throw item backward | RMB + use, or S + use | . + use |
| Look behind | Q | RShift |
| Horn / request tow (hold) | F / R | , / Enter |

### 3.11 Speed classes
| Class | Speed scale | AI | Notes |
|---|---|---|---|
| Breezy | 0.8x | gentle | no Tax Collector, auto-drift default |
| Brisk | 1.0x | normal | |
| Blazing | 1.25x | sharp | |
| Mirror | 1.25x | sharp | track baked with `u` and curve signs flipped (free with the baker) |
| Bonkers (P2, unlock) | 1.5x | sharp | brake-drift enabled: braking while drifting tightens without cancelling |

## 4. Items: 24 originals

One item slot (maker option: two). Roulette spins 1.2 s; pressing use stops it early. Use = forward, back + use = behind, hold = trail it behind as a shield where noted.

| # | Item | Kind | What it does |
|---|---|---|---|
| 1 | Fizz Bottle | boost | One +40% boost, 1.6 s. Breaks breakable walls. |
| 2 | Fizz Crate | boost | Three Fizz Bottles. |
| 3 | Golden Fizz | boost | Unlimited boosts for 7 s (each press re-kicks). |
| 4 | Bonk Nut | projectile | Flies straight at 1.6x top speed, bounces off walls 5 times. Spin. Holdable shield. |
| 5 | Bonk Trio | projectile/shield | Three nuts orbit the kart, blocking hits; fire one per press. |
| 6 | Seeker Wasp | homing | Follows the racing line to the next racer ahead. Tumble. Can be blocked by a held item. |
| 7 | Tax Collector | leader hunter | A flying piggy bank cruises to 1st place, hovers 3 s casting a shadow, then slams whoever is 1st *at that moment*: tumble, lose all coins (they scatter for others). Counterplay: drop to 2nd, be airborne at the slam (Pogo or ramp), Honk Blast, Starburst. |
| 8 | Soap Bar | trap | Dropped behind or lobbed 12 m ahead. Spin. |
| 9 | Jack-in-the-Box | trap | Looks like an item box (spins the wrong way, question mark is upside down). Springs the victim 6 m up: lost time, but skilled victims trick off it. |
| 10 | Gum Glob | area trap | Lobbed; leaves a 5 m sticky puddle for 20 s. Stuck. Slows everything including projectiles. |
| 11 | Pop Keg | bomb | Thrown far or dropped; fuse 2.5 s or contact; 6 m blast. Tumble inside 3 m, spin to 6 m. Hits the thrower too. |
| 12 | Bubble Shield | defence | Absorbs one hit within 12 s; popping it gives a tiny hop. |
| 13 | Starburst | power | 7.5 s invincible, +20% speed, off-road immune, tumbles anyone touched. |
| 14 | Wobble Gong | global | Every racer ahead of the user gets Wobble for 4 s and drops their held item on the road (others can drive through it to grab it). |
| 15 | Jumbo Juice | power | 8 s giant: +10% speed, weight max, squashes karts, crushes traps and hazards. |
| 16 | Tow Kite | catch-up | Autopilot along the racing line at 1.6x for up to 6 s (ends early on reaching 4th). Knocks aside racers in the way. |
| 17 | Fog Horn | vision | Racers ahead get a fog bank on their screen edges for 5 s (AI: wider lines, -8% corner speed). Boosting blows it off early. |
| 18 | Coin Purse | economy | +3 coins now, and for 6 s a magnet pulls coins within 6 m. |
| 19 | Grapple Hook | skill | Latches the nearest racer within 30 m ahead in a 20 degree cone, reels you to +45% speed and slings past; miss = nothing. Target feels a 5% tug. |
| 20 | Magpie | theft | Steals the held item of the nearest racer ahead (within 60 m); if they hold nothing, steals 2 coins. |
| 21 | Pogo Spring | mobility | On-demand 4 m jump. Always trick-eligible; hops walls into shortcuts, clears traps and the Tax slam. |
| 22 | Wingding | projectile | Boomerang: flies 25 m out and returns; up to 3 throws; hits both ways. Spin. |
| 23 | Honk Blast | defence/area | 8 m shockwave: destroys every projectile and trap in range (including Wasps and the Tax Collector), shoves and spins racers. Two uses. |
| 24 | Ice Tray | terrain | Freezes the next 30 m of road behind you into Ice surface for 15 s. Great for drifters, awful for everyone else. |

### 4.1 Position weighting (percent chance; 12 racers)
Bands are scaled to field size and **blended with distance to leader**: a racer 2nd by 0.2 s rolls on band A/B mix, a racer 2nd by 8 s rolls one band lower. This stops the "close pack gets back-marker items" problem.

| Item | A: 1st | B: 2nd-3rd | C: 4th-6th | D: 7th-9th | E: 10th-12th |
|---|---|---|---|---|---|
| Fizz Bottle | 0 | 8 | 12 | 10 | 4 |
| Fizz Crate | 0 | 0 | 5 | 12 | 16 |
| Golden Fizz | 0 | 0 | 0 | 5 | 12 |
| Bonk Nut | 12 | 14 | 9 | 3 | 0 |
| Bonk Trio | 0 | 6 | 8 | 5 | 0 |
| Seeker Wasp | 0 | 8 | 11 | 8 | 3 |
| Tax Collector | 0 | 0 | 2 | 5 | 6 |
| Soap Bar | 24 | 12 | 5 | 0 | 0 |
| Jack-in-the-Box | 10 | 7 | 3 | 0 | 0 |
| Gum Glob | 8 | 8 | 5 | 2 | 0 |
| Pop Keg | 0 | 5 | 6 | 5 | 2 |
| Bubble Shield | 12 | 7 | 4 | 2 | 0 |
| Starburst | 0 | 0 | 2 | 7 | 13 |
| Wobble Gong | 0 | 0 | 0 | 3 | 7 |
| Jumbo Juice | 0 | 0 | 4 | 7 | 6 |
| Tow Kite | 0 | 0 | 0 | 5 | 14 |
| Fog Horn | 0 | 3 | 5 | 4 | 2 |
| Coin Purse | 22 | 8 | 3 | 0 | 0 |
| Grapple Hook | 0 | 5 | 6 | 5 | 3 |
| Magpie | 0 | 2 | 4 | 5 | 5 |
| Pogo Spring | 4 | 4 | 3 | 2 | 1 |
| Wingding | 0 | 3 | 3 | 3 | 2 |
| Honk Blast | 8 | 0 | 0 | 0 | 2 |
| Ice Tray | 0 | 0 | 0 | 2 | 2 |
| **Total** | 100 | 100 | 100 | 100 | 100 |

Extra roll rules: no Tax Collector or Gong in the first 20 s or while one is active; max one Starburst and one Tow Kite in play; a racer hit in the last 4 s cannot roll a Coin Purse (pity rule gives Bubble Shield instead).

### 4.2 Maker controls for items
- Item set presets: All, Skill Only (no Gong/Tax/Tow Kite), Boosts Only, Traps Only, Chaos (flat weights), Custom (tick boxes + weight sliders per band).
- Item box props: `set` (use track default / custom list / single fixed item), `respawn` s, `double`, `$motion`.
- Rule action `give item` and trigger `item used` (section 8) let makers build missions ("win using only Soap Bars").
- Items are also usable *outside races*: every item is a pickup part that works on any kart in any level (a Pop Keg in a platformer hub is a toy).

## 5. AI

### 5.1 Driving
- Follows a **racing line** `u(s)` auto-solved from the baked track (minimum-curvature pass, clamped to width), with a target speed profile from curvature, bank and surface. Makers can paint an override with the AI lane ribbon and mark shortcuts as `needs: boost | pogo | skill>=N`.
- AI drives the *same* kart physics as the player (same drift, boosts, items, weight). No hidden speed multipliers except the rubber band below.
- Drift plan: on any curve whose arc lasts over 0.9 s at target speed the AI hops in and holds to the tier its Drift skill allows.
- Avoidance: steers around traps/hazards in a 25 m lookahead according to Awareness; overtakes via lane offset; uses slipstream when Line skill >= 6.
- Rubber band (maker slider 0 to 100%, default 50%): scales AI top speed between -6% (far ahead) and +8% (far behind) over a 60 m window. Off in Time Trial and for ghosts.
- Recovery: same tow balloon; `kart.ai.mjs` requires every personality to finish every built-in track within 130% of par with at most 2 recoveries.

### 5.2 Twelve personalities
Scores 1 to 10. *Line* = corner speed accuracy, *Drift* = max tier and how often, *Aggro* = bumping and item targeting, *ItemIQ* = holds for the right moment, *Risk* = takes shortcuts and tricks, *Steady* = inverse of random mistakes.

| Name | Archetype | Line | Drift | Aggro | ItemIQ | Risk | Steady | Signature behaviour |
|---|---|---|---|---|---|---|---|---|
| Metronome Mabel | The Pacer | 9 | 6 | 2 | 6 | 2 | 10 | Perfect clean laps, never fights; the benchmark to beat. |
| Bash Brannigan | The Bully | 5 | 4 | 10 | 4 | 5 | 6 | Heavy kart, swerves to shove, saves Jumbo for packs. |
| Slidey Sol | The Drifter | 7 | 10 | 3 | 5 | 6 | 7 | Drifts everything, always Blaze; weak on straights. |
| Deadeye Dot | The Sniper | 6 | 5 | 7 | 10 | 3 | 8 | Holds projectiles until a straight shot; leads targets. |
| Pocket Percy | The Hoarder | 6 | 5 | 2 | 9 | 2 | 8 | Always trails an item as a shield; uses Honk at the perfect time. |
| Flash Fenna | The Rabbit | 8 | 7 | 4 | 4 | 7 | 4 | Perfect start boost, leads lap 1, fades 6% by the last lap. |
| Slowburn Bo | The Closer | 6 | 6 | 5 | 7 | 5 | 9 | Starts 5% slow, gains 2% per lap; dangerous on the final lap. |
| Cutty Quill | The Shortcutter | 6 | 6 | 4 | 6 | 10 | 5 | Takes every shortcut, saves Fizz/Pogo for them, sometimes fails spectacularly. |
| Wobbles McGee | The Clown | 3 | 3 | 5 | 2 | 8 | 2 | Uses items instantly, hits own traps, honks constantly. Comic relief and a soft opponent. |
| Shadow Shay | The Leech | 7 | 6 | 3 | 7 | 4 | 8 | Sits in the slipstream of whoever is ahead (often you), passes at the line. |
| Flip Fizzwick | The Showboat | 6 | 7 | 3 | 5 | 9 | 5 | Tricks off everything, takes kite routes high, fumbles 1 in 6 landings. |
| Gatekeeper Gru | The Blocker | 7 | 5 | 8 | 8 | 2 | 8 | Mirrors the lane of the racer behind, drops traps on the racing line. |

- A **rival** system (P2): each GP picks one personality as your rival; it gets +1 to all scores, taunts on the results board, and is always placed near you on the grid.
- Maker props per racer: `personality`, `difficulty` 1 to 10 (shifts all scores), `name`, `driver` (any hero/costume/NPC model), `kart` (body/wheels/kite), `scripted` (follow a ghost exactly: for boss races and tutorials).

## 6. Modes

| Mode | Rules | Priority |
|---|---|---|
| Grand Prix | 4 tracks per cup, 12 racers, points 15-12-10-9-8-7-6-5-4-3-2-1; trophies bronze/silver/gold; star rank (1 to 3) from points, hits taken and coins; grid order = previous result reversed top 8 | P1 |
| Single race / VS | any track, pick class, laps 1 to 9, item set, racer count 2 to 12, teams optional | P1 |
| Time Trial | solo, 3 Fizz Bottles, no boxes; splits per sector vs best; ghosts (6.1) | P1 |
| Balloon Bash (battle) | 3 balloons each, hits pop one; last standing or most pops in the time limit; popped-out players return as half-strength ghosts-with-traps so nobody sits out | P1 |
| Coin Scramble (battle) | most coins at time-up; hits spill half | P1 |
| Hot Keg (battle) | one lit Pop Keg; bump to pass it; holder at 0 loses a life | P2 |
| Crown Keeper (battle) | hold the crown to score; hits drop it | P2 |
| Last Wheel (elimination race) | last place is towed away every 25 s | P2 |
| Checkpoint Rush | point-to-point, clock tops up at gates; ideal for open-world road trips | P2 |
| Mission cards | 20 templates built from rule cards: gate slalom, collect N coins in a lap, no-wall lap, beat a scripted rival, reverse lap, items-only win, drift-score target, boss race (a big vehicle that drops hazards) | P2 |
| Paint Lap (battle) | karts paint arena floor cells their colour; most area wins | P3 |

### 6.1 Ghosts
- Recorded at 20 Hz as `(seg u8, s u16, u i8, heading u8, flags u8)`: 6 bytes per sample, about 22 KB for 3 minutes, deflated to roughly 8 to 10 KB (CompressionStream path already in LevelStore; memory fallback).
- Stored per track: personal best, previous best, and a **staff ghost** authored by the maker (recorded by simply driving a Time Trial in the editor and pressing "Save as staff ghost"). Beating the staff ghost unlocks a faster "expert" staff ghost if present.
- Ghost share: export/import as a text code (same mechanism as level codes).
- Ghost karts render translucent, never collide, and show a "+0.42" gap ticker at each sector.
- A scripted AI racer can replay a ghost with collisions on (boss races, tutorials "follow me").

### 6.2 Built-in content: 16 tracks, 4 cups (one per franchise, Wave 4/5)
| Cup | Track | Franchise | Signature piece or idea |
|---|---|---|---|
| Acorn | Clover Loop | meadow | wide beginner oval with one kicker and a burrow shortcut |
| Acorn | Trophy Park | champ | stadium figure-8, at-grade crossing, crowd |
| Acorn | Picnic Run | crumb | giant table: butter ice patch, soup skim strip |
| Acorn | Sandal Coast | tide | beach to underwater reef and back; tide rule opens a sand bar on lap 2 |
| Comet | Powder Chute | frost | downhill point-to-point in 3 sectors, half-pipes, avalanche boulders |
| Comet | Copper Canyon | gulch | crossing trains on paths, trestle jumps, mine split |
| Comet | Fernback Falls | fern | herd crossing, waterfall curtain shortcut, vine kite section |
| Comet | Crease Circuit | fold | track sections fold flat/up between laps (switch junctions + `$motion`) |
| Lantern | Candle Manor | gloom | indoor mansion, dark sections lit by headlamps, ghost-wall shortcut |
| Lantern | Midway Mayhem | carni | coaster corkscrews, spinner rings, rhythm crushers |
| Lantern | Mirage Mile | dune | sand flows as conveyors, mirror-beam hazards, toll gate oasis |
| Lantern | Stompton Streets | stomp | city scale-shift: lap 3 drives over rooftops as a giant |
| Crown | Castle Keepway | realm | drawbridge on a rule timer, rampart wall-ride, dungeon dive |
| Crown | Neon Spire | volt | helix tower, mag walls, grind-rail boost strips |
| Crown | Cumulus Causeway | cloud | kite-heavy, wind lanes, airship deck that moves on a path |
| Crown | Starlace | star | full mag-rail: planetoid wrap, loop, barrel tube, no rails (the finale) |

Unlock ladder: Acorn/Comet open; Lantern = any trophy in both; Crown = gold in one; Mirror = gold in all at Blazing; Bonkers = 3 stars in all.

## 7. Customisation (kart parts)

Six stats, 1 to 10: **Speed, Accel, Weight, Handling, Grip, Turbo** (Turbo scales mini-turbo and trick boost time +/-6% per point). Final stat = driver class + body + wheels + kite, clamped. Garage panel shows bars with live deltas and a spinning preview; MenuNav-driven (fixes the held-key scroll bug noted in `garage.js` `panelStep`).

**Driver class** (from the chosen hero/costume size): Feather (Accel +1, Handling +1, Weight -2), Middle (0), Hefty (Speed +1, Weight +2, Accel -1, Handling -1).

**Bodies (20; P1 = 8)** deltas from 5:

| Body | Style | Spd | Acc | Wgt | Hnd | Grp | Trb | Trait |
|---|---|---|---|---|---|---|---|---|
| Standard Sprocket | Slide | 0 | 0 | 0 | 0 | 0 | 0 | P1 baseline |
| Pipsqueak | Slide | -2 | +2 | -2 | +2 | 0 | +1 | P1 |
| Brick Wagon | Slide | +1 | -2 | +3 | -2 | +1 | -1 | P1 |
| Needle Nose | Slide | +3 | -1 | -1 | -2 | -1 | 0 | P1 |
| Dune Hopper (buggy) | Slide | -1 | 0 | +1 | 0 | +3 | -1 | P1 off-road penalty halved |
| Zip Cycle (bike) | Carve | 0 | +1 | -2 | +2 | -1 | 0 | P1 wheelie on straights |
| Chopper Hog (bike) | Carve | +2 | -1 | +1 | -1 | 0 | -1 | P2 wheelie, wide carve |
| Bathtub | Slide | -1 | +1 | 0 | 0 | -2 | +3 | P1 best mini-turbos |
| Soapbox Classic | Slide | -1 | +2 | -1 | +1 | 0 | 0 | P2 |
| Tri-Wheeler | Slide | +1 | 0 | -1 | +1 | -2 | +1 | P2 tight hops |
| Steam Roller | Slide | 0 | -3 | +4 | -1 | +2 | 0 | P2 crushes traps without spinning |
| Wind-Up Mouse | Slide | -2 | +3 | -3 | +1 | 0 | +2 | P2 start boost window doubled |
| Paper Dart | Slide | +2 | 0 | -3 | 0 | -1 | 0 | P2 kite sink -20% |
| Shellback | Slide | -1 | -1 | +2 | 0 | +1 | 0 | P2 underwater penalty removed |
| Rocket Sled | Slide | +3 | -2 | 0 | -3 | -2 | +2 | P2 boosts last +10% |
| Shopping Trolley | Slide | 0 | +1 | -1 | -2 | -3 | +3 | P3 comedy pick, coins magnetise 2 m |
| Royal Coach | Slide | +1 | -2 | +3 | -1 | 0 | 0 | P3 |
| Hover Saucer | Slide | 0 | 0 | -1 | +1 | -3 | +1 | P3 ignores surface grip (always 0.8) |
| Ice Cream Van | Slide | -1 | -1 | +2 | 0 | +1 | +1 | P3 horn plays a tune |
| Gold Standard | Slide | +1 | +1 | +1 | +1 | +1 | +1 | P3 reward for all gold trophies |

**Wheels (12; P1 = 5)**: Standard (0), Slicks (Spd +1, Grp -1 off-road), Chunkies (Grp +2, Spd -1), Rollers (Acc +2, Spd -1, tiny), Monsters (Wgt +2, Hnd -1, off-road halved), Wooden (Trb +1, Grp -1), Buttons (Acc +1, Hnd +1, Wgt -2), Sponge (Grp +1, underwater speed +5%), Ice Blades (ice grip = tarmac, tarmac Grp -2), Cloud Puffs (kite turn +20%, Wgt -1), Cogs (Trb +2, Acc -1), Gilded (all +0, cosmetic sparkle; reward).

**Kites (8; P1 = 3)**: Standard Kite, Parasol (sink -25%, speed -5%), Paper Plane (speed +8%, sink +15%), Leaf (turn +30%), Bat Wing (dive bonus x1.5), Cloud Tuft (updrafts +50%), Balloon Bunch (longest float, slowest), Royal Banner (reward).

Cosmetics (no stats): paint, decals/stickers (uses the stickers system), horn, exhaust trail, driver victory pose. Existing garage paints/horns/exhausts carry over unchanged.

Maker control: `roster` rule: free choice / fixed kart for everyone (pure skill) / unlock by cups / per-driver signature kart.

## 8. Editor and rules integration

### 8.1 Track tool flow (P1)
1. Drop a Start gate; a 20 m grid straight appears.
2. Click piece buttons or press hotkeys to **append** (the next piece snaps to the open socket and ghost-previews); drag handles to change radius/length/rise/bank live; or switch to *Draw* and sketch the centreline freehand (auto-fitted to curves).
3. **Close loop** button solves the last gap with a fitted curve (or reports the height/angle mismatch).
4. Paint surfaces, edges, item rows, coin lines directly onto the ribbon in `(s,u)` space.
5. **Track Doctor** (one click, results as a checklist): closed or valid point-to-point; min width; max slope without stick; loop min-speed reachable; respawn every 60 m; item boxes present; AI test lap (runs 3 personalities headless at 8x and reports lap time, crashes, recoveries, and marks trouble spots on the track).
6. **Test drive from here**: spawn at any `s`.

### 8.2 Rule cards (depends on Wave 1 rules)
| Triggers (emits) | Actions (accepts) |
|---|---|
| race starts / countdown hits N | start race, end race, restart |
| lap N starts (any racer / player / leader) | set laps, set class |
| final lap | switch junction to branch B |
| racer crosses gate/sector | open/close shortcut, toll |
| position changes (player becomes Nth) | give item X / take item |
| item used (which) / racer hit (how) | set item set |
| coins reach N | boost racer, slow racer, tow racer |
| race finished (place <= N) | spawn rival, set AI difficulty |
| battle: balloon popped / crown taken | win, lose, setGameFlag, playCutscene |

Examples a maker can build with three cards: "On lap 2 the drawbridge opens", "If the player is 1st on the final lap, release the boulders", "Finish top 3 to unlock the next cup".

### 8.3 Combos with other kits
- **Game layer**: cups are worlds; trophies are stars; a hub world can have a drivable paddock where walking into a garage starts a cup.
- **RPG/NPC**: racers are NPCs with dialogue; beat one in a road race to recruit them or win their kart part.
- **Cards**: trophy and personality cards drop from cups.
- **Battle kit**: a creature can be a driver; type-themed karts.
- **Motion**: track pieces, item boxes, hazards on paths; whole track sections as elevators or folding bridges.
- **Any other vehicle class** (see `mech_vehicles.md`) can enter a race when the maker sets `allowClasses`; bikes, buggies and hovers use the same surface-space contract.

## 9. Juice and HUD

- Speed feel: FOV 62 to 74 by speed, +8 on boost kick; speed lines above 90%; camera 0.6 m outside in drifts; roll with `N` on mag-rail, world-up elsewhere; look-behind key; landing squash.
- Drift: skid marks decal strip, tier-coloured sparks from the inside rear wheel, rising two-note whine per tier, controller-style screen nudge on tier-up.
- Hits: item-specific stings, coin spill arcs that can be re-collected for 4 s, driver reaction animations, short slow-mo (0.15 s) on a Tax slam.
- Race flow: intro fly-by on the authored camera path, 3-2-1 with engine revs, "Final lap!" music up a semitone and +8% tempo, photo-finish replay for gaps under 0.2 s, podium scene on the last track.
- HUD: position (big, pops on change), lap, item slot with roulette, coins, minimap generated from the baked spline with racer dots and incoming-Tax marker, wrong-way arrow, rear-threat indicator (which item, how close), sector split ticker, ghost gap.
- Audio: engine pitch from speed and class of body, surface loops, Doppler on passing karts, crowd swell near grandstands.

## 10. Dependencies

| Core | Needed for |
|---|---|
| Terrain (`terrain_ribbon`, `curvekit.js`) | all track geometry, frames, surface paint |
| Motion (`$motion`, `path_track`) | moving pieces, item boxes, hazards, cannons, AI lane ribbons |
| Rules | section 8.2, missions, unlocks |
| Water | underwater sections, skim strips, tide tracks |
| Camera (`kart` mode, `cam_volume`) | chase cam, roll-follow, intro paths, look-behind |
| Input (Bindings `vehicle` context, glyphs) | 3.10, HUD prompts |
| Game layer | cups, save of trophies/ghosts/unlocks, roster |
| Engine services (instancing, particles) | 12 karts + items at 60 fps, skid decals |
| MenuNav (Wave 2) | kart select, garage |

## 11. Targets and test gates

| Area | P1 | Full |
|---|---|---|
| Track pieces | 80 | 130 |
| Surfaces | 8 | 12 |
| Items | 16 (rows 1-6, 8, 10-13, 15, 16, 18, 21, 23) | 24 |
| AI personalities | 6 | 12 |
| Speed classes | 3 | 5 |
| Modes | 5 | 11 |
| Bodies / wheels / kites | 8 / 5 / 3 | 20 / 12 / 8 |
| Built-in tracks | 4 (one cup) | 16 + 4 battle arenas |

Gates: `kart.ai.mjs` (every AI finishes every track <= 130% par, <= 2 recoveries); `kart.items.mjs` (10k simulated races: win rate by starting band within 6 to 11%, no item above 14% of all hits); `kart.ghost.mjs` (record/replay drift under 0.1 m after 3 minutes); frame budget 12 karts + 40 active item entities under 4 ms sim.
