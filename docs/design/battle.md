# Pet Battles: turn-based creature RPG kit (`battle.md`)

Wave B design doc. Scope: the turn-based pet battle layer that grows out of `src/systems/pals.js` (taming, followers, one verb) and `src/systems/hatchery.js` (XP, two-branch evolution, eggs, roster, Pal Den), using franchise enemies as species. Everything here is original: names are invented, real creature-battle games are a quality reference only.

Priority tags: **P1** must ship for the built-in pet RPG (Wave 5), **P2** should, **P3** nice.

Contents: 1 Audit · 2 Pillars · 3 Battle core · 4 Types and chart · 5 Statuses, field, hazards, screens, tags · 6 Effect primitives · 7 Move list (320) · 8 Abilities (60) · 9 Held items (40) · 10 Species plan (180) · 11 Befriending (capture) · 12 Party and storage · 13 XP, levels, learnsets · 14 Trainers and AI · 15 Encounter zones · 16 Battle UI, camera, juice · 17 Maker workflow · 18 Engine plan, data, saves · 19 Balance and tests · 20 Dependencies, priorities, counts

---

## 1. Audit: what exists now

| Area | File | What is there | Honest verdict |
|---|---|---|---|
| Taming | `src/systems/pals.js` (542 lines) | Treats lure and feed enemies; Bug Net swings add affection in thirds (+1/3 unaware, +1/3 weakened); full hearts replace the enemy with a `Pal` actor. `tameable:false` and `favouriteFood` are real `EnemyBase` fields. | Good, original, physical. Keep as the overworld capture verb and reuse its affection maths inside battles. |
| Followers | `pals.js` `Pal` class | Max 3 (`MAX_PALS`), follow in slots, auto-bite nearest enemy for 1 damage (+level/6), 5 HP, KO for 10 s. | One real-time behaviour for every species. No stats, no types, no choices. |
| Verbs | `VERB_BY_FR` | fetch / dig / light / carry, assigned per franchise. Only 9 of 16 franchises are mapped; the rest fall back to fetch. | Four verbs, token. A walker and a dragonling play the same. |
| Levels | `src/systems/hatchery.js` (404 lines) | `MAX_LV = 15`, `xpNeed = 12 + 8*lv`; XP from pal hits, kills nearby, treats, walking, petting. | Levels only add `floor(lvl/6)` damage. Nothing to plan around. |
| Evolution | `hatchery.js` `BRANCHES` | Two branches (blaze / bloom) chosen by how the pal was raised (spicy vs sweet treats, fight vs roam XP), at levels 5 and 10. Bigger model plus procedural decor (`decoratePal`). | The raising idea is the best thing here. But all species share the same four form names (Cinder, Blazewing, Puffbloom, Dawnpetal) and the same two ability sets. |
| Eggs | `hatchery.js` | `hatch_egg_<fr>` pickups, pouch of 3, 90 m walk, `hatchery_nest`. `SPECIES` lists 2-3 hatchlings for 14 franchises; carni and cloud have none and fall back to a registry search. | Works. Small pool (about 36 ids). |
| Storage | `hatchery.js` | `MAX_ROSTER = 12`, lowest-level resting pal is deleted when full. Pal Den HUD with keys 1-6. | Silent deletion is hostile to collectors. |
| Persistence | `toybox.pals.v1` | Roster, active uids, eggs. | Fine seed; needs a v2 with stats and moves, owned by the game-layer save slot. |
| Battles | none | PLAN3 1.11: "pals one verb, no battles". No turn loop, moves, types, trainers, zones, almanac. | Entire layer is missing. |
| Creature supply | `src/parts/enemies*.js`, `src/franchises/*/enemies.js` | About 300 enemy defs across 16 franchises (16-25 each) with built models, sizes and bosses. | Plenty of bodies. This doc assigns 116 distinct models to 180 species. |

What we keep: treat and net taming, raising-driven branch evolution, eggs and nests, the Pal Den, overworld followers and verbs. What we add: a full deterministic turn-based battle engine with stats, 16 types, 320 moves, abilities, items, trainers, zones, an almanac, and maker-facing parts.

## 2. Pillars

1. **Every move is a decision.** No type is "the fire one that hits hard". Each of the 16 types has a play pattern (see 4.1), and at least half of each type's 20 moves are non-plain-damage.
2. **Combos are first-class.** Eight visible *tags* (Drenched, Tangled, Airborne, Wound-Up, Spotlit, Sugared, Creased, Charged) are set by one move and cashed in by another, often across types. A two-pet core should feel like a deck.
3. **Raising matters.** The hatchery's spicy/sweet and fight/roam counters already exist; they now pick the evolution branch *and* tilt stats (Upbringing, 13.3).
4. **Physical capture.** You befriend with treats and the net, in the overworld or mid-battle, with a hearts meter that fills over several throws. No capture balls.
5. **Data-driven, deterministic.** A move is a row: numbers plus a list of effect primitives. The engine is a pure function of (state, choices, seed), so it can be simulated 100k times headless (`battle.sim.mjs`), replayed, and fuzzed.
6. **A maker can build a creature RPG in an afternoon.** Drop a trainer, paint a zone, pick a species table, wire a gate to "trainer defeated".

## 3. Battle core (P1)

### 3.1 Stats

Six stats, original names used everywhere in UI:

| Stat | Abbrev | Role |
|---|---|---|
| Heart | HP | Hit points |
| Might | mgt | Attack stat for **Strike** moves |
| Guard | grd | Defence against Strike moves |
| Flair | flr | Attack stat for **Flair** moves |
| Will | wil | Defence against Flair moves |
| Zip | zip | Turn order |

Move categories: **Strike** (S, Might vs Guard, most make contact), **Flair** (F, Flair vs Will, no contact), **Support** (U, no damage).

Stat from base (levels 1-50): `HP = floor(base * L / 50) + L + 10`; others `= floor(base * L / 50) + 5`, then Upbringing bonus (13.3) and held item.

Stat stages: -6..+6 on mgt, grd, flr, wil, zip, accuracy, evasion. Multiplier `(2+n)/2` for n >= 0, `2/(2-n)` below (accuracy/evasion use 3-based). Crit stages 0..3: 1/24, 1/8, 1/2, always. Crits deal x1.5 and ignore the defender's positive stages and screens.

### 3.2 Damage

```
base   = floor( floor( (2*L/5 + 2) * power * A / D ) / 50 ) + 2
damage = base * sameType(1.5) * typeChart(0, 0.25, 0.5, 1, 2, 4) * crit(1.5)
              * roll(0.85..1.00, seeded) * weather * ground * screens(0.5)
              * status(Singed Strike 0.7) * ability * item * tagPayoff
```
Minimum 1 unless the chart gives 0. All randomness comes from one seeded stream (`ctx.rng` fork per battle) so replays and sims are exact.

### 3.3 Turn structure

1. **Choose** (both sides, simultaneously): Move / Switch / Bag / Befriend (wild only) / Flee (wild only).
2. **Order**: switches first, then bag items, then moves by priority bracket (-3..+3), then Zip (reversed under Zero-G), ties by seeded coin.
3. **Resolve** each action: gates, accuracy, guard, damage, secondaries, contact abilities, tag payoffs, faint checks.
4. **End of turn** in fixed order: weather chip, ground heal, Leeched, Singed/Blighted, Snared, delayed hits and heals land, tag and screen timers tick, abilities (Momentum, Shake It Off), items (Leftover Crumbs, Hot Coal).
5. **Replace** fainted pets (entry hazards, entry abilities).

Priority brackets used by the list: +3 guards and Boo!, +2 Kickoff/Misdirect, +1 quick attacks, 0 normal, -1 slow heavy hits, -3 counters, forced switches, Zero-G.

### 3.4 Formats

| Format | Rules | Pri |
|---|---|---|
| Wild | 1 wild pet (or a "pack" of 2-3 that come one after another). Befriend and Flee available. | P1 |
| Trainer single | 1v1 active, up to 6 each. No Befriend, no Flee. | P1 |
| Tag battle | 2v2 active (two trainers or one trainer with two out). Spread moves hit both foes at x0.75; "adjacent ally" clauses in abilities apply. | P2 |
| Boss pet | One apex or mythic pet with 2 actions per turn and a break bar: three super-effective hits stun it for a turn. | P2 |
| Rules variants | Set per trainer or zone: level cap, 3-pet pick, no items, inverse chart, mono-type, timer. | P2 |

## 4. Types and effectiveness (P1)

Sixteen types, one home type per franchise so every franchise chunk ships a complete slice (11 species, 20 moves, a trainer class). A pet has one or two types. Same-type bonus x1.5.

### 4.1 Type identities

| Type | Home franchise | Play pattern | Combo tag it owns |
|---|---|---|---|
| **Bloom** | meadow | Attrition: drain, Leeched, Thornbed, Overgrowth healing, sleep spores | Tangled |
| **Ember** | realm | Burst damage with costs: Singed, Heatwave, self-drop nukes, sacrifice revive | (cashes Sugared, Overgrowth) |
| **Brine** | tide | Bulky pivoting and setup for others: Drenched, Downpour, stage swap, forced switches | Drenched |
| **Spark** | volt | Tempo: speed control, Jolted, pivots, Livewire, counters to special hits | Charged (cashes Drenched) |
| **Frost** | frost | Control: Chilled slows and removes priority, Whiteout, twin screens, decoys, punish hits | (cashes Drenched) |
| **Gale** | cloud | Mobility and cleanup: Tailwind, Airborne, forced switches, removes weather/hazards/screens | Airborne |
| **Sand** | dune | Trapping and denial: Snared, Duststorm chip, accuracy drops, item lock, stat reset | (cashes Tangled) |
| **Gear** | gulch | Build then release: Wound-Up stacks, Caltrops, fixed/multi hits, Guard as a weapon | Wound-Up |
| **Gloam** | gloom | Disruption: Marked, Rattled, Fogbank, delayed hits, ability theft, take-you-with-me | (sets Marked) |
| **Primal** | fern | Raw aggression: lock-in rampages, crits, low-HP power, pursuit, forced switches | (cashes Tangled, Sugared) |
| **Grit** | champ | Fundamentals: priority, guards, counters, guard-breaks, endure, team baton | (punishes Airborne) |
| **Sugar** | crumb | Team support: heals, party cure, delayed heals, Syrup, baton, speed sabotage | Sugared |
| **Paper** | fold | Finesse: Creased stacks, crits, type/ability rewriting, Talismans, stage copying | Creased |
| **Titan** | stomp | Sheer size: recharge nukes, hazard crushing, HP-ratio power, flinch, anti-switch aura | (clears hazards and ground) |
| **Trick** | carni | Chaos with a plan: random/copy moves, item swaps, Spotlit, decoys, redirect, coin loot | Spotlit |
| **Astral** | star | Rules-bending: Zero-G order flip, delayed meteors, HP halving, stage inversion, field wipe | (sets Zero-G) |

### 4.2 Effectiveness chart

Rows attack, columns defend. `2` = strong (x2), `½` = weak (x0.5), `0` = no effect, blank = x1. Dual types multiply.

| Atk \ Def | Blo | Emb | Bri | Spa | Fro | Gal | San | Gea | Glo | Pri | Gri | Sug | Pap | Tit | Tri | Ast |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Bloom** | ½ | ½ | **2** |  | ½ | ½ | **2** | **2** |  |  |  |  |  |  |  |  |
| **Ember** | **2** | ½ | ½ |  | **2** |  | ½ | **2** |  |  |  |  | **2** | ½ |  |  |
| **Brine** | ½ | **2** | ½ |  | ½ |  | **2** |  |  |  |  | **2** | **2** |  |  |  |
| **Spark** | ½ |  | **2** | ½ |  | **2** | **0** | **2** | ½ |  |  |  |  |  |  |  |
| **Frost** | **2** | ½ | **2** |  | ½ | **2** |  | ½ |  | **2** |  |  |  |  |  |  |
| **Gale** |  |  |  | ½ |  |  |  |  | **2** | ½ |  |  | **2** | ½ | **2** |  |
| **Sand** | ½ | **2** | ½ | **2** | ½ | **0** |  |  |  |  |  | **2** |  |  |  |  |
| **Gear** |  | ½ | ½ | ½ | **2** |  |  | ½ |  | **2** |  | **2** | **2** |  |  |  |
| **Gloam** |  |  |  |  |  |  |  |  | **2** | **2** | **2** | ½ | ½ |  | ½ | **2** |
| **Primal** | **2** |  |  |  |  |  |  | ½ | ½ |  | ½ | **2** |  | ½ | **2** |  |
| **Grit** |  |  |  |  | **2** | ½ |  | **2** | **0** |  |  | ½ |  | **2** | ½ | ½ |
| **Sugar** |  |  | ½ | **2** |  |  |  |  | **2** | **2** | **2** | ½ |  | ½ |  |  |
| **Paper** |  | ½ |  |  |  |  | **2** | ½ | **2** | ½ | ½ |  |  |  | **2** | **2** |
| **Titan** | **2** |  |  | **2** |  | ½ | **2** |  | ½ |  | ½ |  |  |  |  | ½ |
| **Trick** |  |  |  |  |  |  |  | **0** |  | ½ | **2** |  | ½ | **2** | ½ | **2** |
| **Astral** |  | **2** |  |  |  | **2** | ½ |  |  |  |  |  | ½ | **2** |  | ½ |

### 4.3 Chart as lists (with the reason, for tooltips)

| Type | Strong against | Weak against | No effect on | Takes x2 from | Resists | Immune to |
|---|---|---|---|---|---|---|
| **Bloom** | Brine, Sand, Gear | Ember, Frost, Gale, Bloom | - | Ember, Frost, Primal, Titan | Bloom, Brine, Spark, Sand | - |
| **Ember** | Bloom, Frost, Paper, Gear | Brine, Sand, Ember, Titan | - | Brine, Sand, Astral | Bloom, Ember, Frost, Gear, Paper | - |
| **Brine** | Ember, Sand, Paper, Sugar | Bloom, Brine, Frost | - | Bloom, Spark, Frost | Ember, Brine, Sand, Gear, Sugar | - |
| **Spark** | Brine, Gale, Gear | Bloom, Spark, Gloam | Sand | Sand, Sugar, Titan | Spark, Gale, Gear | - |
| **Frost** | Bloom, Gale, Primal, Brine | Ember, Frost, Gear | - | Ember, Gear, Grit | Bloom, Brine, Frost, Sand | - |
| **Gale** | Paper, Trick, Gloam | Titan, Spark, Primal | - | Spark, Frost, Astral | Bloom, Grit, Titan | Sand |
| **Sand** | Ember, Spark, Sugar | Bloom, Brine, Frost | Gale | Bloom, Brine, Paper, Titan | Ember, Astral | Spark |
| **Gear** | Frost, Paper, Sugar, Primal | Ember, Brine, Spark, Gear | - | Bloom, Ember, Spark, Grit | Frost, Gear, Primal, Paper | Trick |
| **Gloam** | Grit, Gloam, Primal, Astral | Trick, Paper, Sugar | - | Gale, Gloam, Sugar, Paper | Spark, Primal, Titan | Grit |
| **Primal** | Bloom, Sugar, Trick | Gear, Titan, Gloam, Grit | - | Frost, Gear, Gloam, Sugar | Gale, Paper, Trick | - |
| **Grit** | Gear, Frost, Titan | Gale, Trick, Astral, Sugar | Gloam | Gloam, Sugar, Trick | Primal, Paper, Titan | - |
| **Sugar** | Primal, Grit, Gloam, Spark | Sugar, Titan, Brine | - | Brine, Sand, Gear, Primal | Gloam, Grit, Sugar | - |
| **Paper** | Sand, Gloam, Astral, Trick | Ember, Gear, Primal, Grit | - | Ember, Brine, Gale, Gear | Gloam, Trick, Astral | - |
| **Titan** | Bloom, Spark, Sand | Grit, Gale, Astral, Gloam | - | Grit, Trick, Astral | Ember, Gale, Primal, Sugar | - |
| **Trick** | Titan, Grit, Astral | Primal, Paper, Trick | Gear | Gale, Primal, Paper | Gloam, Grit, Trick | - |
| **Astral** | Titan, Gale, Ember | Paper, Astral, Sand | - | Gloam, Paper, Trick | Grit, Titan, Astral | - |

Mnemonics: roots drink Brine, hold Sand and jam Gear. Ember burns Bloom and Paper, melts Frost and Gear. Brine douses Ember, washes Sand, soaks Paper, dissolves Sugar. Spark shocks Brine, Gale and Gear but is grounded by Sand. Frost bites Bloom, Gale, cold-blooded Primal and freezes Brine. Gale scatters Paper, blows away Trick's smoke and Gloam's fog. Sand smothers Ember, grounds Spark, grits up Sugar, but cannot reach Gale. Gear crushes Frost, cuts Paper, grinds Sugar, out-tools Primal. Gloam spooks Grit, Primal, Astral and itself. Primal eats Bloom and Sugar and sees through Trick. Grit smashes Gear and Frost and topples Titan, but cannot punch Gloam. Sugar tames Primal, tempts Grit, sweetens Gloam, gums up Spark. Paper wraps Sand, seals Gloam, charts Astral, reads Trick's fine print. Titan tramples Bloom, Spark and Sand. Trick fools Titan, Grit and Astral, but a machine (Gear) cannot be fooled. Astral crushes Titan, grounds Gale, snuffs Ember.

Balance facts (checked by script): every type is strong against 3-4, weak against 3-4, takes x2 from 3-4 and resists 2-5; four immunities (Spark->Sand, Sand->Gale, Grit->Gloam, Trick->Gear). `inverse` rule variant flips 2 and ½ and turns 0 into 2.

## 5. Statuses, field effects, hazards, screens, tags (P1)

### 5.1 Ten statuses

Major statuses: one at a time, persist after switching and after battle until cured. Volatile: stack with anything, end on switch-out.

| Status | Kind | Effect | Typical sources | Immune |
|---|---|---|---|---|
| Singed | major | Lose 1/16 max HP per turn; Strike damage x0.7 | Ember moves, Hot Shell | Ember types |
| Chilled | major | Zip x0.5 and cannot use positive-priority moves; cured when hit by an Ember move | Frost moves | Frost types |
| Jolted | major | 25% chance to lose the turn; Spark moves cannot miss it | Spark moves, Static Fur | Spark and Sand types |
| Dozing | major | Cannot act for up to 2 turns; wakes early when damaged, and that hit deals x1.5 | Snooze Spores, Lullaby Pulse | on Livewire ground |
| Blighted | major | Lose 1/16, then 2/16, 3/16... per turn (resets on switch) | Thornbed, stings, gas | Gear types |
| Dizzy | volatile | 33% chance to hit itself (40 power Strike) for 2-4 turns | Strobe, Mirror Maze, lock-in moves | Clear Head |
| Rattled | volatile | Can only choose damaging moves for 3 turns | Trash Talk, Rattle Chains, Monster Roar | Clear Head |
| Snared | volatile | Cannot switch; lose 1/8 per turn for 4 turns (trap ends if the trapper leaves) | Quicksand, Whirl Cage, Glue Trap | Gloam types can always switch |
| Leeched | volatile | Lose 1/8 per turn; the foe's active pet heals that much | Creeper Seed | Bloom types |
| Marked | volatile | The next damaging hit against it cannot miss and deals x1.3, then the mark is spent | Jinx, Rubber Stamp, Talismans | none |

Design notes: no status takes control away for more than 2 turns; Dozing is a tempo tool that punishes follow-up damage timing rather than a coin-flip lockout.

### 5.2 Eight field effects

Two global slots: **sky** (weather) and **ground**. Setting a new effect in a slot replaces the old one. Default 5 turns.

| Effect | Slot | Rules | Sets it |
|---|---|---|---|
| Heatwave | sky | Ember x1.3, Brine x0.7; nobody can be Chilled; Sun Soak and Photosynth Beam improve | Heat Haze, Sunspot |
| Downpour | sky | Brine x1.3, Ember x0.7; Storm Surge, Overload Bolt, Cyclone never miss; active pets become Drenched when hit by any Brine move | Downpour Call, Squall Caller |
| Whiteout | sky | Frost x1.3; non-Frost lose 1/16 per turn; enables Northern Lights; Deep Freeze never misses | Snow In, Snowherald |
| Duststorm | sky | Sand x1.3; non-Sand/Gear/Titan lose 1/16 per turn; all accuracy x0.9 except Sand types | Sirocco, Dust Wake |
| Overgrowth | ground | Bloom x1.3; grounded pets heal 1/16 per turn; Grow Tall doubles; Wildfire burns it for bonus damage | Wild Growth, Groundskeeper |
| Livewire | ground | Spark x1.3; grounded pets cannot be Dozing; grounded Drenched pets take 1/16 per turn | Lay Live Wire |
| Fogbank | ground | Gloam x1.3; every move with accuracy below 100 loses 15 points; Moonlit Mend improves; any Gale damaging move blows it away | Fog Bank |
| Zero-G | ground | Turn order inside each priority bracket is reversed (slowest first); every pet counts as Airborne; Sand hazards and ground heals do nothing | Zero-G |

"Grounded" = not Airborne (tag, Hoverer, Kite String, Gale type).

### 5.3 Four entry hazards (per side)

| Hazard | Type | Layers | On entry (grounded pets only) | Removed by |
|---|---|---|---|---|
| Caltrops | Gear | 1-3 | Lose 1/8, 1/6, 1/4 max HP | Trample, Ashfall, Clear Skies, Tidy Paws |
| Thornbed | Bloom | 1-2 | Blighted (2 layers: starts at the 2/16 step); a Gear type entering crushes it | same; Gear entry |
| Syrup | Sugar | 1 | Zip -1 stage and Sugared for 3 turns | same; an Ember type entering melts it |
| Talismans | Paper | 1 | Marked (hits Airborne pets too: they hang in the air) | same; Gale type entering scatters them |

### 5.4 Five screens (per side, 5 turns)

| Screen | Effect | Source |
|---|---|---|
| Strike wall | Strike damage to this side x0.5 | Sandcastle, Northern Lights |
| Flair wall | Flair damage to this side x0.5 | Cake Wall, Northern Lights |
| Status ward | Side cannot gain new statuses | Pep Rally |
| Tailwind | Side Zip x2 (4 turns) | Following Wind |
| Steadfast | Side cannot flinch, be forced out or Snared | Unstoppable |

Crits, Shatter, Guard Break, Beam Breath, Scatter and Eclipse beat screens.

### 5.5 Eight combo tags

A tag is a visible chip on a pet's nameplate with a turn counter. Each has a small passive rule plus *payoff* moves that read it. Tags are the main cross-type combo glue.

| Tag | On | Lasts | Passive rule | Set by | Cashed by |
|---|---|---|---|---|---|
| Drenched | foe | 3-4 turns | Ember damage to it x0.75 | Drench, Tidal Roll, Flood Gate, Downpour | Conduct (Spark x2), Brittle Strike (Frost x1.5 + Chilled), Livewire chip |
| Tangled | foe | 3 turns | Zip x0.75, counts as grounded | Tendril Lash | Nectar Sip (full drain), Rend (sure crit), Tremor (x2) |
| Airborne | self | 3 turns | Immune to Sand moves, ground hazards and ground effects | Updraft, Kite String, Hoverer, Zero-G | Dive Bomb (x1.5); punished by Skyhook (x2) and Gravity Core |
| Wound-Up | self | until spent | Stacks 1-3; visible key turns faster | Wind Up, Wound Tight | Spring Release (+35 per stack), Autorepair (adds cure) |
| Spotlit | foe | 4 turns | Its evasion boosts are ignored and decoys are revealed | Follow Spot | Showstopper (x1.5 + flinch) |
| Sugared | foe | 3-4 turns | Its contact moves lower its own Zip 1 stage | Sticky Glaze, Syrup, Gooey | Sugar Crash (x1.5), Smelt (Ember x1.5 + Snared), Feeding Frenzy (Primal x1.5 + big drain) |
| Creased | foe | until spent or switch | Stacks 1-3; +10% Strike damage taken per stack | Crease | Final Fold (+30 per stack) |
| Charged | self | until spent | Next Spark move x1.5 | Coil Up, Zap Cell | any Spark move |

Example cores: *Reefcrab (Drench, Flood Gate) + Thunderhound (Conduct)*; *Chimecoil with Combo Artist keeps 3 Wound-Up stacks and fires Spring Release at 155 power every turn*; *Honeymite Sticky Glaze into Pyroraptor Feeding Frenzy*.

## 6. Effect primitives (47) (P1)

A move row is `{ id, name, type, cat, power, acc, pp, pri, fx: [ {p, ...params} ] , flags }`. `fx` runs in order; `hit` (or a damage variant) is where damage happens. Flags: `contact`, `sound` (passes decoys), `spread` (tag battles), `noMiss`. Implementers add a primitive once in `src/battle/effects.js`; content authors never write code.

| # | Primitive | Params | Behaviour | Pri |
|---|---|---|---|---|
| 1 | `hit` | - | Standard damage with the move's power | P1 |
| 2 | `multiHit` | min, max, rise | 2-5 hits (35/35/15/15%), fixed counts, or rising power per hit; each hit can crit, and breaks a decoy then continues | P1 |
| 3 | `fixed` | level, halfHp, average | Damage that ignores stats and the chart (except immunity) | P1 |
| 4 | `critUp` | stages, self, nextSure | Raises crit stage for this move, for the user, or makes the next move sure-hit sure-crit | P1 |
| 5 | `drain` | pct | Heal user by pct of damage dealt | P1 |
| 6 | `recoil` | pct, onMiss | User loses pct of damage dealt, or a chunk of max HP when the move misses | P1 |
| 7 | `charge` | turns, vanish, skipIf, after | Two-turn moves; `vanish` makes the user untargetable (underwater, sky, underground, shadow) except by listed counters; `after` = recharge turn | P1 |
| 8 | `powerBy` | hpLow, hpHigh, foeHp, zipRatio, status, boosts, party | Power computed from a battle fact | P1 |
| 9 | `revenge` | mul | Power multiplies if the user was hit earlier this turn | P1 |
| 10 | `rampUp` | mul, max | Power grows on consecutive successful uses; resets on miss | P2 |
| 11 | `lockIn` | min, max, then | User repeats the move for 2-3 turns, then gets a status | P1 |
| 12 | `mercy` | - | Cannot reduce the target below 1 HP (befriending tool) | P1 |
| 13 | `gate` | firstTurn, foeAttacking, notHit, usedAll | Move fails unless the condition holds | P1 |
| 14 | `chase` | mul | If the target is switching out this turn, hit it first for mul | P2 |
| 15 | `counter` | cat, mul | Returns mul times the damage of the last matching hit taken this turn | P1 |
| 16 | `delayedHit` | turns, power | Damage lands on the target slot N turns later, whoever stands there | P1 |
| 17 | `pierce` | guard, screens, decoy, boosts | Ignores or removes the named defences | P1 |
| 18 | `useStat` | atk, def | Swap which stat is used for attack or defence | P2 |
| 19 | `statSelf` | stat:stages..., chance, hpCost, later | Change the user's stages (optionally delayed, e.g. Sugar Rush crash) | P1 |
| 20 | `statFoe` | stat:stages..., chance | Change the target's stages | P1 |
| 21 | `statReset` | who | Clear all stages on foe, self or both | P1 |
| 22 | `statSwap` | swap, copy, invert, raw | Exchange, copy or invert stages; `raw` swaps base stats until a switch | P2 |
| 23 | `status` | id, chance, turns, self | Apply one of the ten statuses | P1 |
| 24 | `flinch` | chance | Target loses its action this turn if it has not acted | P1 |
| 25 | `cure` | self, party | Remove major status (and Dizzy) | P1 |
| 26 | `guard` | full, endure, bounce, onContact | +priority protection; fails more often when repeated (1, 1/3, 1/9...) | P1 |
| 27 | `decoy` | hpCost | Pay HP to create a decoy that absorbs hits until it breaks | P1 |
| 28 | `screen` | id, turns | Put a side screen up (5.4) | P1 |
| 29 | `pivot` | - | After the move resolves, the user switches to a chosen ally | P1 |
| 30 | `forceOut` | pick | Target is replaced by a random (or named) ally; ends wild battles when used on the last wild pet at higher level | P1 |
| 31 | `baton` | stages, decoy, tags | Switch and pass the listed state to the ally | P2 |
| 32 | `sacrifice` | effect | User faints (or pays its HP) for a big effect | P1 |
| 33 | `weather` | id, turns | Set the sky slot (5.2) | P1 |
| 34 | `ground` | id, turns | Set the ground slot (5.2) | P1 |
| 35 | `hazard` | id, layers | Lay an entry hazard on the foe's side (5.3) | P1 |
| 36 | `sweep` | weather, ground, hazards, screens, tags, decoy | Remove the listed field state | P1 |
| 37 | `heal` | pct, weatherMod, party, delay | Restore HP now, to the party, or to a slot later | P1 |
| 38 | `encore` | turns | Target must repeat its last move | P2 |
| 39 | `seal` | turns, pp | Disable the target's last move or cut its PP | P2 |
| 40 | `callMove` | random, foeLast | Use another move in place of this one | P2 |
| 41 | `itemOp` | steal, swap, knock, lock, fling, destroy, eat, restore | Held-item manipulation | P2 |
| 42 | `abilityOp` | suppress, swap, copy | Ability manipulation | P2 |
| 43 | `typeChange` | who, type | Change a pet's type until it switches | P2 |
| 44 | `typeFlex` | weather, dual, random | The move's own type is decided at use time | P2 |
| 45 | `tag` | id, who, turns, stacks, chance | Apply a combo tag (5.5) | P1 |
| 46 | `payoff` | tag or field, mul, bonus, consume | Extra power or effect if the tag or field state is present | P1 |
| 47 | `loot` | coins | Adds coins to the post-battle reward | P3 |

Usage across the 320 moves is tabulated at the end of section 7.

## 7. Move list: 320 moves, 20 per type (P1)

Columns: **Cat** S = Strike, F = Flair, U = Support. **Pow** base power (`-` = computed or none). **Acc** percent (`-` = cannot miss or targets self/field). **Pri** priority bracket. **Lv** default learn level for a home-type species (13.4). **Effect** lists primitives from section 6 in resolution order; text after a primitive is its parameters.

Every type has: a 40-power starter, a +1 priority jab or equivalent, at least one setup, one status or debuff, one field/hazard/screen or sweep, one guard or sustain option, one switch or anti-switch tool, and at least one combo or conditional payoff.

### 7.1 Bloom (meadow)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Petal Flick | S | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Sprout Jab | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Seedshot Volley | S | 25 | 100 | 20 | 0 | 1 | `multiHit`(2-5) |
| 4 | Tendril Lash | S | 65 | 100 | 20 | 0 | 14 | `hit`; `tag`(tangled, foe, 3 turns, 30%) |
| 5 | Nectar Sip | F | 50 | 100 | 15 | 0 | 10 | `drain`(50%); `payoff`(tangled: drain 100%) |
| 6 | Deep Root Drain | F | 80 | 100 | 10 | 0 | 28 | `drain`(50%) |
| 7 | Pollen Burst | F | 70 | 100 | 15 | 0 | 20 | `hit`; `statFoe`(acc-1, 30%) |
| 8 | Burr Bounce | S | 55 | 100 | 20 | 0 | 10 | `pivot` |
| 9 | Timber Slam | S | 120 | 100 | 10 | 0 | 40 | `recoil`(33%) |
| 10 | Maypole Whirl | F | 110 | 100 | 10 | 0 | 38 | `lockIn`(2-3 turns, then user dizzy) |
| 11 | Photosynth Beam | F | 120 | 100 | 10 | 0 | 39 | `charge`(1 turn; none in heatwave) |
| 12 | Sow Thorns | U | - | - | 15 | 0 | 14 | `hazard`(thornbed, 2 layers) |
| 13 | Creeper Seed | U | - | 90 | 10 | 0 | 24 | `status`(leeched) |
| 14 | Snooze Spores | U | - | 75 | 10 | 0 | 25 | `status`(dozing) |
| 15 | Wild Growth | U | - | - | 10 | 0 | 26 | `ground`(overgrowth, 5) |
| 16 | Sun Soak | U | - | - | 5 | 0 | 38 | `heal`(50%; 67% in heatwave, 33% in other weather) |
| 17 | Bramble Coat | U | - | - | 10 | +3 | 25 | `guard`(full; contact attacker loses 1/8) |
| 18 | Grow Tall | U | - | - | 15 | 0 | 14 | `statSelf`(mgt+1, flr+1; +2 each on overgrowth) |
| 19 | Clover Luck | U | - | - | 15 | 0 | 12 | `critUp`(self +2 stages) |
| 20 | Compost | U | - | - | 5 | 0 | 39 | `sacrifice`(user faints; next ally enters fully healed and cured) |

### 7.2 Ember (realm)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Cinder Flick | F | 40 | 100 | 30 | 0 | 1 | `hit`; `status`(singed, 10%) |
| 2 | Hotfoot | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Ember Bite | S | 65 | 100 | 20 | 0 | 16 | `hit`; `status`(singed, 10%); `flinch`(10%) |
| 4 | Torch Stream | F | 90 | 100 | 15 | 0 | 32 | `hit`; `status`(singed, 10%) |
| 5 | Flare Burst | F | 110 | 85 | 5 | 0 | 39 | `hit`; `status`(singed, 30%) |
| 6 | Forge Rush | S | 120 | 100 | 10 | 0 | 40 | `recoil`(33%); `status`(singed, 10%) |
| 7 | Meltdown | F | 130 | 90 | 5 | 0 | 44 | `hit`; `statSelf`(flr-2) |
| 8 | Wreath of Flame | F | 35 | 85 | 15 | 0 | 1 | `hit`; `status`(snared) |
| 9 | Burn Away | F | 70 | 100 | 10 | 0 | 22 | `hit`; `itemOp`(destroy foe snack or paper item) |
| 10 | Smelt | F | 75 | 100 | 15 | 0 | 20 | `hit`; `payoff`(sugared: x1.5 and snared, consume) |
| 11 | Wildfire | F | 80 | 100 | 10 | 0 | 27 | `hit`; `payoff`(overgrowth ground: x1.5, burns the ground effect away) |
| 12 | Last Ember | F | - | 100 | 5 | 0 | 28 | `powerBy`(user low HP: 20 to 200) |
| 13 | Backdraft | F | - | 100 | 10 | -3 | 26 | `counter`(any category, x1.5 of damage taken this turn) |
| 14 | Kindle | U | - | 85 | 15 | 0 | 13 | `status`(singed) |
| 15 | Heat Haze | U | - | - | 5 | 0 | 40 | `weather`(heatwave, 5) |
| 16 | Bellows Breath | U | - | - | 15 | 0 | 12 | `statSelf`(flr+2) |
| 17 | Stoke | U | - | - | 15 | 0 | 13 | `statSelf`(mgt+1, zip+1) |
| 18 | Ashfall | U | - | - | 10 | 0 | 26 | `sweep`(own-side hazards, overgrowth, fogbank) |
| 19 | Cinder Wall | U | - | - | 10 | +3 | 24 | `guard`(full; contact attacker singed) |
| 20 | Phoenix Vow | U | - | - | 1 | 0 | 47 | `sacrifice`(user faints; revive one fainted ally at 50%) |

### 7.3 Brine (tide)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Splash Shot | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Jet Dart | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Foam Stream | F | 65 | 100 | 20 | 0 | 16 | `hit`; `statFoe`(zip-1, 20%) |
| 4 | Tidal Roll | F | 80 | 100 | 15 | 0 | 26 | `hit`; `tag`(drenched, foe, 3 turns) |
| 5 | Pincer Pinch | S | 75 | 100 | 15 | 0 | 21 | `critUp`(+1); `statFoe`(grd-1, 20%) |
| 6 | Boiling Spray | F | 80 | 100 | 15 | 0 | 28 | `hit`; `status`(singed, 30%) |
| 7 | Storm Surge | F | 110 | 70 | 5 | 0 | 38 | `hit`; `payoff`(downpour: never misses) |
| 8 | Riptide | S | 60 | 100 | 20 | 0 | 15 | `pivot` |
| 9 | Undertow | F | 60 | 90 | 10 | -3 | 16 | `hit`; `forceOut` |
| 10 | Whirl Cage | F | 35 | 85 | 15 | 0 | 1 | `hit`; `status`(snared) |
| 11 | Depth Charge | S | 80 | 100 | 10 | 0 | 27 | `charge`(1 turn, vanish: underwater) |
| 12 | Kraken Grip | S | - | 100 | 10 | 0 | 28 | `powerBy`(foe remaining HP%: up to 120) |
| 13 | Drench | U | - | 100 | 20 | 0 | 6 | `tag`(drenched, foe, 4 turns) |
| 14 | Downpour Call | U | - | - | 5 | 0 | 39 | `weather`(downpour, 5) |
| 15 | Shell Up | U | - | - | 15 | 0 | 14 | `statSelf`(grd+2) |
| 16 | Pearl Polish | U | - | - | 10 | 0 | 24 | `heal`(50%) |
| 17 | Brinewash | U | - | - | 10 | 0 | 25 | `cure`(self); `heal`(25%) |
| 18 | Ink Jet Escape | U | - | 100 | 10 | 0 | 26 | `statFoe`(acc-1); `pivot` |
| 19 | Tide Turn | U | - | 100 | 10 | 0 | 24 | `statSwap`(swap all stat stages with foe) |
| 20 | Flood Gate | U | - | - | 10 | +3 | 25 | `guard`(full; attacker becomes drenched) |

### 7.4 Spark (volt)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Static Snap | F | 40 | 100 | 30 | 0 | 1 | `hit`; `status`(jolted, 10%) |
| 2 | Zap Dash | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Flash Step | S | 70 | - | 15 | 0 | 22 | `hit` (never misses) |
| 4 | Arc Lance | F | 90 | 100 | 15 | 0 | 32 | `hit`; `status`(jolted, 10%) |
| 5 | Overload Bolt | F | 110 | 70 | 10 | 0 | 39 | `hit`; `status`(jolted, 30%); `payoff`(downpour: never misses) |
| 6 | Dynamo Charge | S | 120 | 100 | 10 | 0 | 40 | `recoil`(33%); `status`(jolted, 10%) |
| 7 | Relay Jump | F | 60 | 100 | 20 | 0 | 14 | `pivot` |
| 8 | Conduct | F | 70 | 100 | 15 | 0 | 21 | `hit`; `payoff`(drenched: x2, consume) |
| 9 | Chain Lightning | F | 30 | 100 | 15 | 0 | 1 | `multiHit`(3; +15 power each hit) |
| 10 | Quickcurrent | F | - | 100 | 10 | 0 | 26 | `powerBy`(user Zip / foe Zip: 60 to 150) |
| 11 | Battery Drain | F | 60 | 100 | 10 | 0 | 15 | `drain`(50%); `seal`(foe's last move loses 3 PP) |
| 12 | Backfeed | F | - | 100 | 10 | -3 | 28 | `counter`(Flair, x2) |
| 13 | Blackout | F | 140 | 100 | 5 | 0 | 44 | `hit`; `sweep`(weather and ground); `charge`(recharge turn after) |
| 14 | Buzz Lock | U | - | 90 | 20 | 0 | 7 | `status`(jolted) |
| 15 | Strobe | U | - | 100 | 15 | 0 | 14 | `status`(dizzy) |
| 16 | Coil Up | U | - | - | 15 | 0 | 12 | `tag`(charged, self); `statSelf`(wil+1) |
| 17 | Lay Live Wire | U | - | - | 10 | 0 | 25 | `ground`(livewire, 5) |
| 18 | Overclock | U | - | - | 10 | 0 | 26 | `statSelf`(zip+2) |
| 19 | Surge Protector | U | - | - | 10 | +3 | 24 | `guard`(full; contact attacker jolted) |
| 20 | Hotwire | U | - | 100 | 10 | 0 | 25 | `statSwap`(swap raw Zip stat with foe until either leaves) |

### 7.5 Frost (frost)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Snow Toss | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Icicle Jab | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Hailburst | S | 25 | 100 | 20 | 0 | 1 | `multiHit`(2-5) |
| 4 | Rime Bite | S | 65 | 95 | 15 | 0 | 14 | `hit`; `status`(chilled, 10%); `flinch`(10%) |
| 5 | Frost Trail | F | 55 | 95 | 15 | 0 | 10 | `hit`; `statFoe`(zip-1) |
| 6 | Sleet Ray | F | 90 | 100 | 15 | 0 | 34 | `hit`; `status`(chilled, 10%) |
| 7 | Deep Freeze | F | 110 | 70 | 5 | 0 | 38 | `hit`; `status`(chilled, 30%); `payoff`(whiteout: never misses) |
| 8 | Zero Point | F | 110 | 85 | 5 | 0 | 39 | `hit`; `payoff`(whiteout: x1.5, ends the weather) |
| 9 | Shatter | S | 75 | 100 | 15 | 0 | 22 | `pierce`(removes foe screens before damage) |
| 10 | Brittle Strike | S | 70 | 100 | 15 | 0 | 20 | `hit`; `payoff`(drenched: x1.5 and chilled, consume) |
| 11 | Cold Snap | F | 60 | 100 | 10 | 0 | 15 | `powerBy`(foe is chilled: x2) |
| 12 | Snowslide | S | 60 | 100 | 10 | -3 | 16 | `revenge`(x2 if user was hit this turn) |
| 13 | Mirror Glaze | F | - | 100 | 10 | -3 | 26 | `counter`(Flair, x2) |
| 14 | Snow In | U | - | - | 5 | 0 | 39 | `weather`(whiteout, 5) |
| 15 | Chill Touch | U | - | 90 | 15 | 0 | 14 | `status`(chilled) |
| 16 | Northern Lights | U | - | - | 10 | 0 | 24 | `screen`(both walls, 5; only during whiteout) |
| 17 | Pack Snow | U | - | - | 15 | 0 | 13 | `statSelf`(grd+1, wil+1) |
| 18 | Numb | U | - | 100 | 15 | 0 | 14 | `statFoe`(mgt-1, zip-1) |
| 19 | Ice Sculpt | U | - | - | 10 | 0 | 24 | `decoy`(costs 25% HP) |
| 20 | Hibernate | U | - | - | 5 | 0 | 39 | `heal`(100%); `status`(self dozing, 2 turns) |

### 7.6 Gale (cloud)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Breeze Cut | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Slipstream | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Whistling Edge | F | 60 | - | 20 | 0 | 16 | `hit` (never misses) |
| 4 | Squall Slash | F | 75 | 95 | 15 | 0 | 20 | `critUp`(+1) |
| 5 | Dive Bomb | S | 85 | 100 | 15 | 0 | 27 | `hit`; `payoff`(airborne: x1.5, consume) |
| 6 | Cyclone | F | 110 | 70 | 10 | 0 | 40 | `hit`; `status`(dizzy, 30%); `payoff`(downpour: never misses) |
| 7 | Jet Stream | S | 120 | 100 | 10 | 0 | 38 | `recoil`(33%) |
| 8 | Swoop Around | S | 60 | 100 | 20 | 0 | 15 | `pivot` |
| 9 | Sky Lift | S | 90 | 95 | 10 | 0 | 34 | `charge`(1 turn, vanish: sky) |
| 10 | Thunderhead | F | 50 | 100 | 10 | 0 | 9 | `typeFlex`(takes the weather's type; x2 power in any weather) |
| 11 | Scatter | F | 50 | 100 | 15 | 0 | 10 | `hit`; `sweep`(foe screens and decoy) |
| 12 | Downburst | S | - | 100 | 10 | 0 | 28 | `powerBy`(user Zip / foe Zip: 60 to 150) |
| 13 | Updraft | U | - | - | 15 | 0 | 12 | `tag`(airborne, self, 3 turns); `statSelf`(zip+1) |
| 14 | Following Wind | U | - | - | 10 | 0 | 25 | `screen`(tailwind: side Zip x2, 4) |
| 15 | Blow Away | U | - | - | 10 | -3 | 26 | `forceOut` |
| 16 | Clear Skies | U | - | - | 10 | 0 | 24 | `sweep`(weather, fogbank, own-side hazards) |
| 17 | Featherweight | U | - | - | 15 | 0 | 13 | `statSelf`(zip+2) |
| 18 | Thermal Rest | U | - | - | 10 | 0 | 26 | `heal`(50%); user loses airborne this turn |
| 19 | Headwind | U | - | 100 | 15 | +1 | 12 | `statFoe`(zip-1) |
| 20 | Eye of the Storm | U | - | - | 10 | +3 | 25 | `guard`(full) |

### 7.7 Sand (dune)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Sand Flick | S | 40 | 100 | 30 | 0 | 1 | `hit`; `statFoe`(acc-1, 10%) |
| 2 | Sand Skim | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Scorpion Sting | S | 50 | 100 | 20 | 0 | 11 | `hit`; `status`(blighted, 30%) |
| 4 | Glass Shard | S | 70 | 100 | 15 | 0 | 20 | `critUp`(+1) |
| 5 | Dune Slam | S | 80 | 100 | 15 | 0 | 27 | `hit` |
| 6 | Sandblast | F | 65 | 100 | 15 | 0 | 16 | `hit`; `statFoe`(wil-1, 20%) |
| 7 | Solar Flare | F | 90 | 100 | 10 | 0 | 32 | `hit`; `statFoe`(acc-1, 30%) |
| 8 | Tremor | S | 100 | 100 | 10 | 0 | 33 | `hit`; `payoff`(tangled or underground foe: x2); misses airborne |
| 9 | Dune Collapse | S | 110 | 90 | 5 | 0 | 40 | `hit`; `statSelf`(zip-1) |
| 10 | Quicksand | S | 35 | 85 | 15 | 0 | 1 | `hit`; `status`(snared) |
| 11 | Burrow | S | 80 | 100 | 10 | 0 | 27 | `charge`(1 turn, vanish: underground) |
| 12 | Scarab Roll | S | 30 | 90 | 20 | 0 | 1 | `rampUp`(x2 per consecutive hit, 5 turns max) |
| 13 | Dust Devil | S | 60 | 100 | 10 | -3 | 14 | `hit`; `forceOut` |
| 14 | Grain Count | F | - | 100 | 15 | 0 | 27 | `fixed`(damage = user level) |
| 15 | Sirocco | U | - | - | 5 | 0 | 40 | `weather`(duststorm, 5) |
| 16 | Mirage | U | - | - | 10 | 0 | 24 | `decoy`(costs 25% HP) |
| 17 | Sandcastle | U | - | - | 15 | 0 | 13 | `screen`(strike wall, 5) |
| 18 | Sun Baked | U | - | - | 10 | 0 | 26 | `statSelf`(mgt+1, grd+1) |
| 19 | Tomb Seal | U | - | 100 | 10 | 0 | 24 | `itemOp`(lock foe held item, 5 turns) |
| 20 | Sands of Time | U | - | - | 5 | 0 | 39 | `statReset`(both sides); `sweep`(all tags) |

### 7.8 Gear (gulch)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Cog Toss | S | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Piston Jab | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Rivet Burst | S | 25 | 100 | 20 | 0 | 1 | `multiHit`(2-5) |
| 4 | Cog Crunch | S | 50 | 85 | 15 | 0 | 9 | `multiHit`(2 exactly) |
| 5 | Buzzsaw | S | 90 | 100 | 15 | 0 | 33 | `hit` |
| 6 | Steam Vent | F | 80 | 100 | 15 | 0 | 28 | `hit`; `status`(singed, 30%) |
| 7 | Spring Release | S | 50 | 100 | 15 | 0 | 9 | `hit`; `payoff`(woundup: +35 power per stack, consume) |
| 8 | Flywheel | S | - | 100 | 10 | 0 | 27 | `powerBy`(foe Zip / user Zip: 60 to 150) |
| 9 | Bolt Cutter | S | 70 | 100 | 15 | 0 | 22 | `pierce`(ignores foe stat boosts) |
| 10 | Bulwark Ram | S | 80 | 100 | 10 | 0 | 26 | `useStat`(user Guard as attack stat) |
| 11 | Spanner Throw | S | - | 100 | 10 | 0 | 27 | `itemOp`(fling held item: power 30-130 by item, applies its effect) |
| 12 | Boiler Burst | F | 150 | 100 | 5 | 0 | 46 | `powerBy`(user HP%: 150 at full) |
| 13 | Time Bomb | S | 120 | 100 | 5 | 0 | 38 | `delayedHit`(lands 2 turns later on that slot) |
| 14 | Scrap Blast | S | 200 | 100 | 5 | 0 | 45 | `sacrifice`(user faints) |
| 15 | Wind Up | U | - | - | 20 | 0 | 8 | `tag`(woundup, self, +1 stack, max 3); `statSelf`(grd+1) |
| 16 | Lay Caltrops | U | - | - | 15 | 0 | 12 | `hazard`(caltrops, 3 layers) |
| 17 | Iron Plating | U | - | - | 15 | 0 | 13 | `statSelf`(grd+2) |
| 18 | Magnetise | U | - | 100 | 10 | 0 | 26 | `status`(snared, no chip); Gear moves cannot miss the target |
| 19 | Autorepair | U | - | - | 10 | 0 | 24 | `heal`(50%); `payoff`(woundup: also cure, consume) |
| 20 | Safety Valve | U | - | - | 10 | +3 | 25 | `guard`(full; contact attacker Guard -2) |

### 7.9 Gloam (gloom)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Shade Poke | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Underbed Lunge | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Boo! | S | 40 | 100 | 10 | +3 | 9 | `gate`(first turn out only); `flinch`(100%) |
| 4 | Dusk Nip | S | 60 | 100 | 20 | 0 | 14 | `hit`; `flinch`(20%) |
| 5 | Soul Sip | F | 75 | 100 | 10 | 0 | 21 | `drain`(50%) |
| 6 | Wail | F | 80 | 100 | 15 | 0 | 28 | `pierce`(hits through decoy); `statFoe`(wil-1, 20%) |
| 7 | Misery Mark | F | 65 | 100 | 10 | 0 | 14 | `powerBy`(foe has any status: x2) |
| 8 | Dream Nibble | F | 70 | 100 | 10 | 0 | 21 | `drain`(50%); `powerBy`(foe is dozing: x2) |
| 9 | Phantom Step | S | 90 | 100 | 10 | 0 | 34 | `charge`(1 turn, vanish: shadow); `pierce`(guard) |
| 10 | Midnight Toll | F | 120 | 100 | 5 | 0 | 38 | `delayedHit`(lands 2 turns later) |
| 11 | Jinx | U | - | 100 | 15 | 0 | 13 | `status`(marked) |
| 12 | Rattle Chains | U | - | 100 | 20 | 0 | 8 | `status`(rattled, 3 turns) |
| 13 | Fog Bank | U | - | - | 5 | 0 | 38 | `ground`(fogbank, 5) |
| 14 | Even the Scales | U | - | 100 | 10 | 0 | 25 | `fixed`(both pets' HP set to their average) |
| 15 | Grudge Whisper | U | - | 100 | 10 | 0 | 26 | `seal`(foe's last move loses 4 PP) |
| 16 | Possess | U | - | 100 | 10 | 0 | 24 | `abilityOp`(swap abilities) |
| 17 | Creeping Dread | U | - | 100 | 15 | 0 | 13 | `statFoe`(mgt-1, flr-1) |
| 18 | Ghost Wall | U | - | - | 10 | +3 | 26 | `guard`(full; blocked move is sealed 2 turns) |
| 19 | Last Laugh | U | - | - | 5 | 0 | 38 | `sacrifice`(if user is KO'd before its next move, the attacker faints too) |
| 20 | Moonlit Mend | U | - | - | 5 | 0 | 39 | `heal`(50%; 67% on fogbank) |

### 7.10 Primal (fern)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Snap | S | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Raptor Dart | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Jaw Crunch | S | 80 | 100 | 15 | 0 | 28 | `hit`; `statFoe`(grd-1, 20%) |
| 4 | Rend | S | 70 | 100 | 15 | 0 | 20 | `critUp`(+1); `payoff`(tangled: always crits) |
| 5 | Tar Spit | F | 55 | 100 | 15 | 0 | 10 | `hit`; `statFoe`(zip-1) |
| 6 | Lava Lick | F | 70 | 100 | 15 | 0 | 22 | `hit`; `status`(singed, 30%) |
| 7 | Swamp Gas | F | 65 | 100 | 15 | 0 | 14 | `hit`; `status`(blighted, 30%) |
| 8 | Bonk Rush | S | 120 | 100 | 10 | 0 | 39 | `recoil`(33%) |
| 9 | Dino Dive | S | 100 | 95 | 10 | 0 | 34 | `recoil`(on miss: user loses 50% max HP) |
| 10 | Rampage | S | 110 | 100 | 10 | 0 | 38 | `lockIn`(2-3 turns, then user dizzy) |
| 11 | Cornered | S | - | 100 | 10 | 0 | 27 | `powerBy`(user low HP: 20 to 200) |
| 12 | Feeding Frenzy | S | 70 | 100 | 10 | 0 | 22 | `drain`(25%); `payoff`(sugared: x1.5 and drain 50%, consume) |
| 13 | Ambush | S | 80 | 100 | 10 | +1 | 26 | `gate`(only if foe chose a damaging move) |
| 14 | Hunt Down | S | 50 | 100 | 15 | 0 | 10 | `chase`(x2 and strikes first if foe switches out) |
| 15 | Pack Tactics | S | 20 | 100 | 10 | 0 | 1 | `multiHit`(1 hit per conscious party member) |
| 16 | Bellow | U | - | - | 10 | -3 | 24 | `forceOut` |
| 17 | War Paint | U | - | - | 15 | 0 | 13 | `statSelf`(mgt+2) |
| 18 | Molt | U | - | - | 10 | 0 | 26 | `cure`(self); `statSelf`(zip+1) |
| 19 | Expose | U | - | 100 | 15 | 0 | 12 | `statFoe`(grd-2) |
| 20 | Primeval Howl | U | - | - | 5 | 0 | 39 | `statSelf`(mgt+1, zip+1; costs 33% HP); `critUp`(self +1 stage) |

### 7.11 Grit (champ)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Quick Jab | S | 40 | 100 | 30 | +1 | 7 | `hit` |
| 2 | Kickoff | S | 90 | 100 | 10 | +2 | 33 | `gate`(first turn out only) |
| 3 | Body Check | S | 85 | 100 | 15 | 0 | 28 | `hit` |
| 4 | Pulled Punch | S | 60 | 100 | 20 | 0 | 14 | `mercy`(never drops the foe below 1 HP) |
| 5 | Slam Dunk | S | 100 | 90 | 10 | 0 | 33 | `recoil`(on miss: user loses 50% max HP) |
| 6 | Haymaker | S | 130 | 85 | 5 | -1 | 46 | `hit` |
| 7 | Guard Break | S | 75 | 100 | 15 | 0 | 20 | `pierce`(guard and screens) |
| 8 | Skyhook | S | 70 | 100 | 15 | 0 | 21 | `hit`; `payoff`(airborne or sky-vanished foe: x2, removes airborne) |
| 9 | Underdog | S | 60 | 100 | 10 | 0 | 16 | `powerBy`(+30 per fainted ally beyond the foe's count) |
| 10 | Victory Lap | S | 80 | 100 | 10 | 0 | 26 | `hit`; `statSelf`(mgt+1 if this KOs) |
| 11 | Riposte | S | - | 100 | 15 | -3 | 27 | `counter`(Strike, x2) |
| 12 | Hip Toss | S | 60 | 90 | 10 | -3 | 16 | `hit`; `forceOut` |
| 13 | Huddle | U | - | - | 15 | 0 | 12 | `statSelf`(mgt+1, grd+1) |
| 14 | Iron Will | U | - | - | 15 | 0 | 13 | `statSelf`(wil+2) |
| 15 | Dig Deep | U | - | - | 10 | +3 | 26 | `guard`(endure: survive this turn at 1 HP) |
| 16 | Hold the Line | U | - | - | 10 | +3 | 24 | `guard`(full) |
| 17 | Trash Talk | U | - | 100 | 20 | 0 | 7 | `status`(rattled, 3 turns) |
| 18 | Second Wind | U | - | - | 5 | 0 | 40 | `heal`(50%); `cure`(self); once per battle |
| 19 | Tag Out | U | - | - | 15 | 0 | 12 | `baton`(pass stat stages and decoy) |
| 20 | Pep Rally | U | - | - | 10 | 0 | 25 | `screen`(status ward, 5) |

### 7.12 Sugar (crumb)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Sprinkle Shot | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Gumball Gatling | F | 25 | 100 | 20 | 0 | 1 | `multiHit`(2-5) |
| 3 | Fizz Pop | F | 70 | 100 | 15 | 0 | 22 | `hit`; `status`(dizzy, 20%) |
| 4 | Sour Spray | F | 60 | 100 | 15 | 0 | 14 | `hit`; `statFoe`(wil-1) |
| 5 | Jawbreaker | S | 90 | 100 | 15 | 0 | 33 | `hit`; `statFoe`(grd-1, 20%) |
| 6 | Chili Bite | S | 75 | 100 | 15 | 0 | 22 | `typeFlex`(counts as Sugar and Ember; uses the better matchup) |
| 7 | Lullaby Pulse | F | 60 | 100 | 10 | 0 | 14 | `hit`; `status`(dozing, 30%) |
| 8 | Sugar Crash | F | 100 | 100 | 10 | 0 | 33 | `hit`; `payoff`(sugared: x1.5, consume); `statSelf`(zip-1) |
| 9 | Bake Off | F | 20 | 100 | 10 | 0 | 1 | `powerBy`(+20 per positive stat stage on user) |
| 10 | Syrup Trap | U | - | - | 15 | 0 | 12 | `hazard`(syrup) |
| 11 | Sticky Glaze | U | - | 100 | 20 | 0 | 7 | `tag`(sugared, foe, 4 turns); `statFoe`(zip-1) |
| 12 | Sweet Talk | U | - | 100 | 15 | 0 | 14 | `statFoe`(flr-2) |
| 13 | Sugar Rush | U | - | - | 10 | 0 | 24 | `statSelf`(zip+2, mgt+1; zip-2 after 3 turns) |
| 14 | Frosting Mend | U | - | - | 10 | 0 | 25 | `heal`(50%) |
| 15 | Soothing Song | U | - | - | 5 | 0 | 40 | `heal`(25% to every party member) |
| 16 | Share a Slice | U | - | - | 5 | 0 | 38 | `heal`(50% to whoever is active at the end of next turn) |
| 17 | Spoonful | U | - | - | 5 | 0 | 39 | `cure`(whole party) |
| 18 | Cake Wall | U | - | - | 10 | 0 | 26 | `screen`(flair wall, 5) |
| 19 | Second Helping | U | - | - | 10 | 0 | 24 | `itemOp`(restore user's consumed held item) |
| 20 | Pass the Plate | U | - | - | 10 | 0 | 25 | `baton`(pass stat stages and decoy) |

### 7.13 Paper (fold)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Paper Cut | S | 40 | 100 | 30 | 0 | 1 | `critUp`(+1) |
| 2 | Dart Volley | S | 20 | 100 | 20 | +1 | 8 | `multiHit`(2-3) |
| 3 | Rubber Stamp | S | 80 | 100 | 15 | 0 | 28 | `hit`; `status`(marked, 30%) |
| 4 | Ink Splash | F | 65 | 100 | 15 | 0 | 14 | `hit`; `statFoe`(acc-1, 30%) |
| 5 | Confetti Storm | F | 95 | 100 | 10 | 0 | 33 | `hit`; `status`(dizzy, 10%) |
| 6 | Papercut Cyclone | S | 100 | 95 | 10 | 0 | 34 | `hit`; `statSelf`(grd-1, wil-1) |
| 7 | Hole Punch | S | 65 | 100 | 15 | 0 | 14 | `hit`; `itemOp`(knock off foe item; x1.5 if it had one) |
| 8 | Final Fold | S | 60 | 100 | 10 | 0 | 15 | `hit`; `payoff`(creased: +30 power per stack, consume) |
| 9 | Paper Plane | S | 60 | 100 | 20 | 0 | 16 | `pivot` |
| 10 | Crease | U | - | 100 | 20 | 0 | 6 | `tag`(creased, foe, +1 stack, max 3); `statFoe`(grd-1) |
| 11 | Talisman Line | U | - | - | 10 | 0 | 25 | `hazard`(talismans) |
| 12 | Glue Trap | U | - | 100 | 15 | 0 | 14 | `status`(snared); `statFoe`(zip-1) |
| 13 | Recolour | U | - | 100 | 10 | 0 | 24 | `typeChange`(foe becomes pure Paper) |
| 14 | Origami Shift | U | - | - | 10 | 0 | 25 | `typeChange`(user becomes the type of its first move) |
| 15 | Tracing Paper | U | - | 100 | 10 | 0 | 26 | `abilityOp`(copy foe ability) |
| 16 | Rewrite | U | - | 100 | 10 | 0 | 24 | `abilityOp`(suppress foe ability until it leaves) |
| 17 | Flip the Page | U | - | 100 | 10 | 0 | 25 | `statSwap`(swap Might and Flair stages with foe) |
| 18 | Blueprint | U | - | - | 10 | 0 | 26 | `statSwap`(copy foe's stat stages) |
| 19 | Fine Print | U | - | 100 | 10 | 0 | 24 | `seal`(foe's last move, 4 turns) |
| 20 | Thousand Cranes | U | - | - | 5 | 0 | 39 | `heal`(100% and cure to whoever is active in 2 turns) |

### 7.14 Titan (stomp)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Tail Swipe | S | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Foot Fall | S | 65 | 100 | 20 | 0 | 15 | `hit`; `flinch`(20%) |
| 3 | Shockwave Step | S | 60 | - | 15 | 0 | 16 | `hit` (never misses; hits underground) |
| 4 | Rubble Toss | S | 75 | 90 | 15 | 0 | 20 | `hit`; `hazard`(caltrops, 1 layer) |
| 5 | Trample | S | 80 | 100 | 15 | 0 | 27 | `hit`; `sweep`(hazards on both sides) |
| 6 | Earthshaker | S | 100 | 100 | 10 | 0 | 34 | `hit`; `sweep`(ground effect) |
| 7 | Beam Breath | F | 95 | 100 | 10 | 0 | 32 | `pierce`(screens; 50% damage through guard) |
| 8 | Shrink Bolt | F | 60 | 100 | 10 | 0 | 15 | `hit`; `statFoe`(mgt-1, grd-1) |
| 9 | Gulp Down | S | 70 | 100 | 10 | 0 | 22 | `drain`(50%); `itemOp`(eat foe's snack item) |
| 10 | Aftershock | S | 60 | 100 | 10 | 0 | 14 | `hit`; `delayedHit`(60 power again next turn) |
| 11 | Tonnage | S | - | 100 | 10 | 0 | 27 | `powerBy`(user max HP / foe max HP: 40 to 120) |
| 12 | Kaiju Clash | S | 120 | 100 | 10 | 0 | 40 | `recoil`(33%) |
| 13 | Skyscraper Fist | S | 140 | 100 | 5 | -3 | 44 | `gate`(fails if user took damage this turn) |
| 14 | City Crusher | S | 150 | 90 | 5 | 0 | 45 | `charge`(recharge turn after) |
| 15 | Last Stand | S | - | 100 | 5 | 0 | 28 | `sacrifice`(damage = user's remaining HP; user faints) |
| 16 | Monster Roar | U | - | 100 | 10 | 0 | 24 | `status`(rattled, 3 turns); `statSelf`(mgt+1) |
| 17 | Tower Over | U | - | 100 | 15 | 0 | 13 | `statFoe`(mgt-2) |
| 18 | Grow Spurt | U | - | - | 5 | 0 | 40 | `statSelf`(mgt+1, grd+1, wil+1, zip-1) |
| 19 | Unstoppable | U | - | - | 10 | 0 | 24 | `screen`(steadfast: no flinch, forceOut or snare, 5) |
| 20 | Mend Scales | U | - | - | 10 | 0 | 25 | `heal`(50%) |

### 7.15 Trick (carni)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Cream Pie | S | 50 | 100 | 25 | 0 | 9 | `hit`; `statFoe`(acc-1, 20%) |
| 2 | Juggle | S | 20 | 100 | 20 | 0 | 1 | `multiHit`(3; power 20, 30, 40) |
| 3 | Prize Toss | S | 50 | 100 | 20 | 0 | 11 | `hit`; `loot`(coins = 5 x user level, once per battle) |
| 4 | Light Fingers | S | 60 | 100 | 15 | 0 | 14 | `hit`; `itemOp`(steal if user holds nothing) |
| 5 | Balloon Pop | F | 70 | 100 | 15 | 0 | 21 | `hit`; `statReset`(foe) |
| 6 | Showstopper | S | 80 | 100 | 10 | 0 | 28 | `hit`; `payoff`(spotlit: x1.5 and flinch) |
| 7 | Wild Card | F | 80 | 100 | 15 | 0 | 26 | `typeFlex`(random type each use, shown before the turn) |
| 8 | Jack-in-the-Box | S | 90 | 100 | 10 | 0 | 33 | `delayedHit`(springs next turn, even on a switch-in) |
| 9 | Grand Finale | F | 140 | 100 | 5 | 0 | 46 | `gate`(only after every other known move was used this stay) |
| 10 | Lucky Dip | U | - | - | 10 | 0 | 24 | `callMove`(random move from the whole list) |
| 11 | Mime Along | U | - | - | 10 | 0 | 25 | `callMove`(foe's last move) |
| 12 | One More Time! | U | - | 100 | 10 | 0 | 26 | `encore`(3 turns) |
| 13 | Sleight of Hand | U | - | 100 | 10 | 0 | 24 | `itemOp`(swap held items) |
| 14 | Follow Spot | U | - | 100 | 15 | 0 | 13 | `tag`(spotlit, foe, 4 turns) |
| 15 | Trapdoor | U | - | - | 10 | -1 | 26 | `pivot`; incoming ally ignores hazards |
| 16 | Mirror Maze | U | - | 100 | 10 | 0 | 24 | `status`(dizzy) |
| 17 | Body Double | U | - | - | 10 | 0 | 25 | `decoy`(costs 25% HP) |
| 18 | Limber Up | U | - | - | 15 | 0 | 14 | `statSelf`(zip+1); `critUp`(self +1 stage) |
| 19 | Hat Trick | U | - | - | 10 | 0 | 24 | `statSwap`(swap user's own Might/Flair and Guard/Will stats) |
| 20 | Misdirect | U | - | - | 10 | +2 | 25 | `guard`(bounce: foe's Support move is reflected back) |

### 7.16 Astral (star)

| # | Move | Cat | Pow | Acc | PP | Pri | Lv | Effect |
|---|---|---|---|---|---|---|---|---|
| 1 | Star Chip | F | 40 | 100 | 30 | 0 | 1 | `hit` |
| 2 | Comet Dash | S | 40 | 100 | 20 | +1 | 8 | `hit` |
| 3 | Shooting Star | F | 60 | - | 20 | 0 | 16 | `hit` (never misses) |
| 4 | Afterburner | S | 60 | 100 | 15 | 0 | 14 | `hit`; `statSelf`(zip+1) |
| 5 | Pulsar | F | 80 | 100 | 15 | 0 | 27 | `useStat`(targets foe Guard instead of Will) |
| 6 | Plasma Lance | F | 95 | 100 | 10 | 0 | 34 | `hit` |
| 7 | Black Hole | F | 100 | 90 | 10 | 0 | 32 | `hit`; `statFoe`(zip-1) |
| 8 | Nova Burst | F | 130 | 90 | 5 | 0 | 45 | `hit`; `statSelf`(flr-2) |
| 9 | Wormhole | F | 70 | 100 | 15 | 0 | 22 | `pivot` |
| 10 | Gravity Well | F | - | 100 | 10 | 0 | 26 | `powerBy`(foe Zip / user Zip: 60 to 150) |
| 11 | Dark Matter | F | - | 90 | 10 | 0 | 27 | `fixed`(half of foe's current HP) |
| 12 | Meteor Call | F | 120 | 100 | 5 | 0 | 40 | `delayedHit`(lands 2 turns later) |
| 13 | Supernova | F | 200 | 100 | 5 | 0 | 44 | `sacrifice`(user faints) |
| 14 | Zero-G | U | - | - | 5 | -3 | 39 | `ground`(zerog, 5) |
| 15 | Star Chart | U | - | - | 15 | 0 | 14 | `statSelf`(flr+1, wil+1) |
| 16 | Telescope | U | - | - | 10 | 0 | 24 | `critUp`(user's next move cannot miss and always crits) |
| 17 | Time Dilation | U | - | 100 | 10 | 0 | 25 | `statFoe`(zip-2) |
| 18 | Gravity Flip | U | - | 100 | 10 | 0 | 26 | `statSwap`(invert foe's stat stages) |
| 19 | Eclipse | U | - | - | 5 | 0 | 38 | `sweep`(weather, ground, screens on both sides) |
| 20 | Tractor Beam | U | - | 100 | 10 | -3 | 25 | `forceOut`(drags in the foe that last switched out, else random) |

### 7.17 Move list statistics

- Categories: 110 Strike, 84 Flair, 126 Support.
- Priority: -3: 13, -1: 2, 0: 278, +1: 15, +2: 2, +3: 10.
- Primitive usage (moves using each): `hit` 105, `multiHit` 9, `fixed` 3, `critUp` 9, `drain` 7, `recoil` 8, `charge` 7, `powerBy` 14, `revenge` 1, `rampUp` 1, `lockIn` 2, `mercy` 1, `gate` 5, `chase` 1, `counter` 4, `delayedHit` 5, `pierce` 6, `useStat` 2, `statSelf` 29, `statFoe` 27, `statReset` 2, `statSwap` 6, `status` 39, `flinch` 5, `cure` 4, `guard` 10, `decoy` 3, `screen` 6, `pivot` 8, `forceOut` 6, `baton` 2, `sacrifice` 6, `weather` 4, `ground` 4, `hazard` 5, `sweep` 8, `heal` 13, `encore` 1, `seal` 3, `callMove` 2, `itemOp` 8, `abilityOp` 3, `typeChange` 2, `typeFlex` 3, `tag` 9, `payoff` 20, `loot` 1.
- Plain `hit`-only moves: 27 of 320 (the simple reliable options every type needs). All others carry at least one rule.
- Shared signature mechanics by design: each of pivot, forced switch, full guard, counter, weather/ground setter and sacrifice appears in several types but with a different rider, so teams of any type mix can find the role they need while the rider keeps type identity.

## 8. Abilities (60) (P1 for 40, P2 for the rest)

One passive per pet, chosen from the 2 listed for its species (section 10) when it is befriended or hatched. Abilities hook the same event points as primitives (`onEntry`, `onContact`, `modifyDamage`, `onEndTurn`, `onSwitchOut`...). Groups: Entry, Aura, Absorb, Contact, Offence, Defence, Stat, Tempo, Sustain, Item, Combo, Reward.

| # | Ability | Group | Effect |
|---|---|---|---|
| 1 | Grand Entrance | Entry | On entry the foe's Might drops 1 stage. |
| 2 | Illusionist | Entry | Enters looking like the last healthy party member (model, name, type icons) until it takes a damaging hit. |
| 3 | Sunspot | Entry | On entry sets Heatwave for 5 turns. |
| 4 | Squall Caller | Entry | On entry sets Downpour for 5 turns. |
| 5 | Snowherald | Entry | On entry sets Whiteout for 5 turns. |
| 6 | Dust Wake | Entry | On entry sets Duststorm for 5 turns. |
| 7 | Groundskeeper | Entry | On entry sets Overgrowth for 5 turns. |
| 8 | Gravity Core | Aura | While active nobody is Airborne, vanish-to-sky moves fail, and Gale pets lose their Sand immunity. |
| 9 | Many Hands | Offence | Multi-hit moves always roll their maximum number of hits. |
| 10 | Scout | Entry | On entry reveals the foe's held item and one random move in the battle log. |
| 11 | Tidy Paws | Entry | On entry clears every hazard from its own side. |
| 12 | Mimic Coat | Entry | On entry copies the foe's ability (not Mimic Coat or Illusionist). |
| 13 | Kiln Heart | Absorb | Immune to Ember moves; being hit by one raises Flair 1 stage. |
| 14 | Sponge | Absorb | Immune to Brine moves; being hit by one heals 25% and cannot leave it Drenched. |
| 15 | Ground Wire | Absorb | Immune to Spark moves; being hit by one raises Zip 1 stage. |
| 16 | Root Drink | Absorb | Immune to Bloom moves; being hit by one raises Might 1 stage. |
| 17 | Sweet Tooth | Absorb | Immune to Sugar moves; being hit by one heals 25%. Snack items heal 50% more. |
| 18 | Hoverer | Absorb | Always Airborne: immune to Sand moves, ground hazards and ground effects (good and bad). |
| 19 | Static Fur | Contact | Attackers that make contact have a 30% chance to be Jolted. |
| 20 | Hot Shell | Contact | Attackers that make contact have a 30% chance to be Singed. |
| 21 | Bristles | Contact | Attackers that make contact lose 1/8 of their max HP. |
| 22 | Gooey | Contact | Attackers that make contact become Sugared for 3 turns. |
| 23 | Pop! | Contact | If knocked out by a contact move, the attacker loses 1/4 of its max HP. |
| 24 | Sore Loser | Offence | Might x1.5 while it has a major status; Singed does not cut its damage. |
| 25 | Home Turf | Offence | Moves of its primary type deal x1.5 when it is at or below 1/3 HP. |
| 26 | Fine Tuning | Offence | Moves with base power 60 or less deal x1.5. |
| 27 | All In | Offence | Its moves lose their secondary effects on the foe but deal x1.3. |
| 28 | Padded | Defence | Takes no recoil or crash damage (HP costs it chooses, like Decoy, still apply). |
| 29 | Bullseye | Offence | Critical-hit stage +1 on every move. |
| 30 | Thick Hide | Defence | Super-effective hits deal x0.75. |
| 31 | Fresh Start | Defence | Takes half damage while at full HP. |
| 32 | Stubborn | Defence | A hit that would knock it out from full HP leaves it at 1 HP. |
| 33 | Unshaken | Defence | Cannot flinch and cannot be forced out. |
| 34 | Clear Head | Defence | Immune to Dizzy and Rattled. |
| 35 | Decoy Skin | Defence | The first damaging hit after each battle start deals 0 and knocks a paper shell off (1/8 HP cost). |
| 36 | Warm Blooded | Defence | Immune to Chilled and Whiteout chip; cures an adjacent ally's Chilled in tag battles. |
| 37 | Rustproof | Defence | Its stats cannot be lowered by the foe. |
| 38 | Backwards | Stat | Stat changes on it are inverted (drops become boosts). |
| 39 | Wholehearted | Stat | Stat changes on it are doubled. |
| 40 | Deadpan | Stat | Ignores the foe's stat stages when attacking and defending. |
| 41 | Momentum | Stat | Zip rises 1 stage at the end of every turn it stays in. |
| 42 | Snowballer | Stat | Might rises 1 stage each time it knocks out a foe. |
| 43 | Looming | Aura | The foe's moves cost 2 PP while it is out. |
| 44 | Prompt | Tempo | Its Support moves gain +1 priority (blocked by Trick-type targets). |
| 45 | Slow Burner | Tempo | Deals x1.3 when it moves after its target. |
| 46 | Weather Runner | Tempo | Zip x1.5 while any weather is active. |
| 47 | Weather Sponge | Sustain | Heals 1/16 at end of turn in any weather and ignores weather chip. |
| 48 | Catnap | Sustain | Heals 1/3 of max HP when it switches out. |
| 49 | Shake It Off | Sustain | 30% chance at end of turn to cure its own major status. |
| 50 | Caretaker | Sustain | When it switches out, the incoming ally is cured of major status. |
| 51 | Magpie | Item | Steals the target's held item on contact if it holds none. |
| 52 | Butterfingers Field | Aura | Held items on both sides do nothing while it is out. |
| 53 | Hoarder | Item | A consumed snack item has a 50% chance to return at end of turn. |
| 54 | Wound Tight | Combo | Enters with 1 Wound-Up stack and gains 1 stack whenever a foe's move misses or is guarded. |
| 55 | Combo Artist | Combo | Its payoff moves do not consume the tag they use. |
| 56 | Relay | Tempo | When it leaves by pivot or baton, the incoming ally gets Zip +1. |
| 57 | Web Spinner | Aura | Grounded foes cannot switch out during their first 2 turns on the field. |
| 58 | Blunt | Offence | Its moves ignore the target's ability. |
| 59 | Pigment | Stat | Once per entry, it becomes the type of the first move it uses (before damage). |
| 60 | Coin Nose | Reward | Doubles coin loot from battle; in the overworld it marks buried coins within 8 m. |

Field-skill link: abilities with an overworld clause (Coin Nose) show that the same pet matters outside battle. The four existing follower verbs become **field skills** owned by species (10.2), not abilities, so a pet has both.

## 9. Held items (40)

One item per pet. Snacks are single-use and come back after the battle only in trainer rematches (maker toggle `consumeSnacks`). Items are normal satchel items (`src/systems/satchel.js`) with a `held` block, so shops, chests and `give` rules already distribute them.

| # | Item | Group | Effect | Pri |
|---|---|---|---|---|
| 1 | Type Badge (16) | Boost | Holder's moves of the badge's type deal x1.2. One badge per type. | P1 |
| 2 | Bold Bandana | Boost | Strike moves x1.5, but the holder is locked into the first move it uses until it switches. | P1 |
| 3 | Thinking Cap | Boost | Flair moves x1.5, locked into the first move used. | P1 |
| 4 | Racing Stripe | Boost | Zip x1.5, locked into the first move used. | P1 |
| 5 | Glass Gem | Boost | All damage dealt x1.3; the holder loses 10% max HP after each attack. | P1 |
| 6 | Chunky Vest | Bulk | Will x1.5; the holder cannot choose Support moves. | P1 |
| 7 | Hand-me-down Shell | Bulk | Guard and Will x1.5 if the holder can still evolve. | P1 |
| 8 | Spyglass | Boost | Accuracy x1.1. | P2 |
| 9 | Lucky Clover | Boost | Critical-hit stage +1. | P1 |
| 10 | Wise Monocle | Boost | Super-effective hits deal x1.2. | P2 |
| 11 | Sturdy Sash | Bulk | Survives one knock-out hit from full HP at 1 HP, then is used up. | P1 |
| 12 | Leftover Crumbs | Sustain | Heals 1/16 max HP at end of turn. | P1 |
| 13 | Echo Shell | Sustain | Heals 1/8 of the damage the holder deals. | P2 |
| 14 | Prickly Pad | Punish | Attackers that make contact lose 1/6 max HP. | P1 |
| 15 | Heavy Boots | Field | Holder ignores all entry hazards. | P1 |
| 16 | Kite String | Field | Holder is Airborne until it takes a damaging hit, then the string snaps. | P1 |
| 17 | Training Weights | Growth | Zip x0.5 in battle; holder earns x1.5 XP. | P2 |
| 18 | Long Forecast | Field | Weather and ground effects the holder sets last 8 turns instead of 5. | P1 |
| 19 | Stagehand Tape | Field | Screens the holder sets last 8 turns instead of 5. | P2 |
| 20 | Quick Whistle | Tempo | 20% chance to move first within its priority bracket. | P2 |
| 21 | Lagging Hourglass | Tempo | Holder always moves last within its priority bracket. | P2 |
| 22 | Eject Spring | Tempo | When the holder is hit, it switches out to a chosen ally. Used up. | P1 |
| 23 | Red Flag | Tempo | When the holder is hit, the attacker is forced out. Used up. | P2 |
| 24 | Hot Coal | Combo | Holder becomes Singed at end of turn (pairs with Sore Loser, Molt, Brinewash). | P2 |
| 25 | Zap Cell | Combo | Holder becomes Jolted at end of turn; its Spark moves gain Charged each time the jolt stuns it. | P3 |
| 26 | Cure-all Cookie | Snack | Cures any status the moment it is applied. Used up. | P1 |
| 27 | Juice Box | Snack | Heals 25% when HP falls to 50% or less. Used up. | P1 |
| 28 | Fizzy Pop | Snack | Zip +1 stage when HP falls to 25% or less. Used up. | P1 |
| 29 | Spice Drop | Snack | Might +1 stage when HP falls to 25% or less. Used up. | P2 |
| 30 | Brain Freeze | Snack | Flair +1 stage when HP falls to 25% or less. Used up. | P2 |
| 31 | Resist Wafer (16) | Snack | Halves one super-effective hit of the wafer's type. Used up. | P1 |
| 32 | Thermos | Snack | Restores 10 PP to the first move that runs dry. Used up. | P2 |
| 33 | Spring Coil | Tempo | Skips the charge turn of one charge move. Used up. | P1 |
| 34 | Tag Pin | Combo | Tags the holder applies (to itself or the foe) last 2 extra turns. | P1 |
| 35 | Mirror Shard | Punish | Reflects the first stat drop back at the foe. Used up. | P2 |
| 36 | Rubber Gloves | Bulk | Holder ignores the secondary effects of foe moves and contact abilities. | P2 |
| 37 | Grip Tape | Field | Snared lasts 7 turns and chips 1/6 instead of 1/8. | P2 |
| 38 | Lucky Coin | Reward | Doubles trainer prize coins if the holder entered the battle. | P1 |
| 39 | Share Bell | Growth | Holder earns a full XP share without entering battle. | P1 |
| 40 | Loaded Dice | Boost | Multi-hit moves roll at least 4 hits (when they can). | P2 |

Reserve (P3): Burr (holder loses 1/8 per turn; jumps to a contact attacker), Drumbeat (same move in a row +10% each, max +50%), Padded Mitts (holder's moves never make contact), Throwing Brick (does nothing; Spanner Throw power 130), Stay-Small Pebble (blocks evolution).

Bag items usable in battle (not held): Potion tiers (20 / 50 / 120 HP / full), Tonic (cure status), Revive Bell (revive at 50%), PP Tea, treats and nets (section 11), Smoke Pellet (sure flee). Using one costs the turn.

## 10. Species plan (180) (P1)

### 10.1 Structure

Every franchise contributes **11 species** on 7 existing enemy models, in a fixed shape that reuses the hatchery's raising-driven branch evolution:

| Line | Species | Models | Notes |
|---|---|---|---|
| A (branched) | 5: base -> Fiery 1 -> Fiery 2, or -> Gentle 1 -> Gentle 2 | 1 (the franchise's hatchery critter from `SPECIES`) | Evolved forms use the existing `decoratePal` + `formScale` (x1.2, x1.42) pipeline, extended with per-branch palette and 2 extra decor sets per franchise so the two branches read differently. Fiery = offensive archetype + aggressive second type; Gentle = supportive archetype + calmer second type. Replaces the shared Cinder/Blazewing/Puffbloom/Dawnpetal names with per-species names. |
| B (2-stage) | 2 | 2 different enemy models (small -> big) | |
| C (2-stage) | 2 | 2 different enemy models | |
| S (solo) | 1 | 1 odd enemy | A gimmick pet built around one ability |
| X (apex) | 1 | 1 miniboss or large enemy | Static encounter, one per game by default |

Plus 4 **mythics** on final-boss models, gated by quest flags. Total 16 x 11 + 4 = 180 species on 116 distinct existing models. Remaining enemies (about 180 defs) are the pool for maker custom species (17.2) and later expansions.

### 10.2 Base stat archetypes

Final-stage spread (base stat total 500). A species' stats = archetype spread x line scale, then +/-10 hand tweaks toward its signature stat.

| Archetype | Heart | Might | Guard | Flair | Will | Zip | Role |
|---|---|---|---|---|---|---|---|
| Striker | 70 | 115 | 65 | 55 | 65 | 130 | Fast physical attacker |
| Caster | 65 | 50 | 60 | 120 | 80 | 125 | Fast special attacker |
| Bruiser | 105 | 125 | 90 | 45 | 75 | 60 | Slow, hard-hitting, sturdy |
| Cannon | 85 | 50 | 70 | 135 | 95 | 65 | Slow special nuke |
| Wall | 85 | 80 | 140 | 55 | 90 | 50 | Physical wall |
| Ward | 90 | 45 | 80 | 85 | 140 | 60 | Special wall |
| Tank | 150 | 80 | 85 | 60 | 85 | 40 | HP sponge |
| Pivot | 80 | 85 | 75 | 80 | 75 | 105 | Balanced, quick, switch tools |
| Support | 100 | 50 | 85 | 75 | 110 | 80 | Bulky healer/buffer |
| Trickster | 70 | 75 | 65 | 90 | 80 | 120 | Fast utility and disruption |
| Glass | 50 | 125 | 45 | 125 | 45 | 110 | Mixed attacker, very frail |
| Allround | 85 | 85 | 80 | 85 | 80 | 85 | No weakness, no peak |

| Line stage | Scale | BST | Befriend ease | XP yield |
|---|---|---|---|---|
| A base | 0.60 | 300 | 1.0 | 30 |
| A stage 1 | 0.80 | 400 | 0.7 | 60 |
| A stage 2 | 1.00 | 500 | 0.45 | 90 |
| B/C base | 0.64 | 320 | 1.0 | 30 |
| B/C final | 0.98 | 490 | 0.45 | 90 |
| Solo | 0.92 | 460 | 0.6 | 70 |
| Apex | 1.12 | 560 | 0.25 | 140 |
| Mythic | 1.20 | 600 | 0.15 | 200 |

Field skills (overworld verb for followers, by franchise; extends `VERB_BY_FR` to all 16 and adds four verbs): fetch (grab coins/pickups), dig (dig spots), light (lamp), carry (bring props), **smash** (break cracked blocks, P2), **ferry** (ride across water, P2), **gust** (blow fans, sails, leaf piles, P2), **zap** (power a switch or channel for 5 s, P2).

### 10.3 Species tables

Model = existing part def id. Abilities = the two the species can have. Types list primary first. Off-home types are deliberate (2-3 per franchise) so no franchise is mono-type.

#### meadow (home type Bloom; field skill: fetch; favourite treat `pal_treat_meadow`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 1 | Tumblet | `enemy_walker` | A base | Bloom | Allround | 300 | Home Turf / Shake It Off |
| 2 | Emberoll | `enemy_walker` | A Fiery 1 (Lv16) | Bloom/Ember | Striker | 400 | Home Turf / Hot Shell |
| 3 | Blazeroll | `enemy_walker` | A Fiery 2 (Lv32) | Bloom/Ember | Striker | 500 | Sunspot / Hot Shell |
| 4 | Budroll | `enemy_walker` | A Gentle 1 (Lv16) | Bloom/Sugar | Support | 400 | Caretaker / Shake It Off |
| 5 | Bloomroll | `enemy_walker` | A Gentle 2 (Lv32) | Bloom/Sugar | Support | 500 | Caretaker / Groundskeeper |
| 6 | Digby | `enemy_mole` | B base | Bloom/Sand | Bruiser | 320 | Tidy Paws / Coin Nose |
| 7 | Moundlord | `enemy_golem` | B final (Lv24) | Bloom/Sand | Wall | 490 | Thick Hide / Stubborn |
| 8 | Flitwing | `enemy_flyer` | C base | Bloom/Gale | Caster | 320 | Hoverer / Momentum |
| 9 | Nimbloom | `enemy_cloud` | C final (Lv28) | Bloom/Gale | Cannon | 490 | Squall Caller / Weather Sponge |
| 10 | Chestnip | `enemy_mimic` | Solo | Bloom/Trick | Trickster | 460 | Decoy Skin / Magpie |
| 11 | Old Thornback | `enemy_boss` | Apex (static) | Bloom/Primal | Tank | 560 | Bristles / Root Drink |

#### star (home type Astral; field skill: carry; favourite treat `pal_treat_star`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 12 | Cometpup | `star_comet_pup` | A base | Astral | Allround | 300 | Momentum / Scout |
| 13 | Blazetail | `star_comet_pup` | A Fiery 1 (Lv16) | Astral/Ember | Glass | 400 | Momentum / Kiln Heart |
| 14 | Novatail | `star_comet_pup` | A Fiery 2 (Lv32) | Astral/Ember | Glass | 500 | Momentum / All In |
| 15 | Glimtail | `star_comet_pup` | A Gentle 1 (Lv16) | Astral/Gale | Pivot | 400 | Relay / Hoverer |
| 16 | Halotail | `star_comet_pup` | A Gentle 2 (Lv32) | Astral/Gale | Pivot | 500 | Relay / Fresh Start |
| 17 | Swarmlet | `star_swarmling` | B base | Astral/Gear | Striker | 320 | Many Hands / Fine Tuning |
| 18 | Hivemind | `star_swarm_hive` | B final (Lv24) | Astral/Gear | Tank | 490 | Many Hands / Looming |
| 19 | Pebblemite | `star_rock_mite` | C base | Astral/Sand | Wall | 320 | Stubborn / Thick Hide |
| 20 | Meteormole | `star_meteor_mole` | C final (Lv28) | Astral/Sand | Bruiser | 490 | Slow Burner / Stubborn |
| 21 | Gravijel | `star_gravi_jelly` | Solo | Astral/Brine | Ward | 460 | Gravity Core / Sponge |
| 22 | Voidlure | `star_void_angler` | Apex (static) | Astral/Gloam | Cannon | 560 | Web Spinner / Looming |

#### realm (home type Ember; field skill: light; favourite treat `pal_treat_realm`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 23 | Heximp | `realm_hex_imp` | A base | Ember/Gloam | Allround | 300 | Prompt / Home Turf |
| 24 | Scorchimp | `realm_hex_imp` | A Fiery 1 (Lv16) | Ember/Gloam | Caster | 400 | Home Turf / All In |
| 25 | Infernimp | `realm_hex_imp` | A Fiery 2 (Lv32) | Ember/Gloam | Caster | 500 | Sunspot / All In |
| 26 | Charmimp | `realm_hex_imp` | A Gentle 1 (Lv16) | Ember/Sugar | Support | 400 | Prompt / Caretaker |
| 27 | Hearthimp | `realm_hex_imp` | A Gentle 2 (Lv32) | Ember/Sugar | Support | 500 | Prompt / Warm Blooded |
| 28 | Slimelet | `realm_bog_slimelet` | B base | Brine/Bloom | Tank | 320 | Gooey / Catnap |
| 29 | Bogslime | `realm_bog_slime` | B final (Lv24) | Brine/Bloom | Tank | 490 | Gooey / Catnap |
| 30 | Gobbin | `realm_gobbin` | C base | Ember/Grit | Striker | 320 | Magpie / Sore Loser |
| 31 | Bridgetroll | `realm_troll_bridgekeeper` | C final (Lv28) | Ember/Titan | Bruiser | 490 | Unshaken / Catnap |
| 32 | Gargrim | `realm_stone_gargoyle` | Solo | Ember/Sand | Wall | 460 | Decoy Skin / Stubborn |
| 33 | Emberjaw | `realm_wyrm_emberjaw` | Apex (static) | Ember/Primal | Cannon | 560 | Kiln Heart / Grand Entrance |

#### tide (home type Brine; field skill: ferry; favourite treat `pal_treat_tide`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 34 | Deckcrab | `tide_deckhand_crab` | A base | Brine | Allround | 300 | Thick Hide / Home Turf |
| 35 | Snapclaw | `tide_deckhand_crab` | A Fiery 1 (Lv16) | Brine/Grit | Bruiser | 400 | Bullseye / Thick Hide |
| 36 | Cutlaw | `tide_deckhand_crab` | A Fiery 2 (Lv32) | Brine/Grit | Bruiser | 500 | Bullseye / Snowballer |
| 37 | Pearlcrab | `tide_deckhand_crab` | A Gentle 1 (Lv16) | Brine/Bloom | Wall | 400 | Sponge / Weather Sponge |
| 38 | Reefcrab | `tide_deckhand_crab` | A Gentle 2 (Lv32) | Brine/Bloom | Wall | 500 | Sponge / Squall Caller |
| 39 | Urchlet | `tide_urchin` | B base | Brine/Primal | Wall | 320 | Bristles / Stubborn |
| 40 | Puffbomb | `tide_pufferbomb` | B final (Lv24) | Brine/Ember | Glass | 490 | Pop! / Bristles |
| 41 | Dartle | `tide_eel_dart` | C base | Brine/Spark | Striker | 320 | Weather Runner / Static Fur |
| 42 | Hammerjaw | `tide_hammerhead` | C final (Lv28) | Brine/Primal | Striker | 490 | Weather Runner / Blunt |
| 43 | Lanternjel | `tide_jelly_lantern` | Solo | Brine/Gloam | Ward | 460 | Sponge / Clear Head |
| 44 | Maelkraken | `tide_maelstrom_kraken` | Apex (static) | Brine/Titan | Tank | 560 | Web Spinner / Many Hands |

#### gulch (home type Gear; field skill: dig; favourite treat `pal_treat_gulch`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 45 | Rattlecoil | `gulch_rattle_coil` | A base | Gear | Allround | 300 | Wound Tight / Rustproof |
| 46 | Fusecoil | `gulch_rattle_coil` | A Fiery 1 (Lv16) | Gear/Ember | Striker | 400 | Wound Tight / Pop! |
| 47 | Boilercoil | `gulch_rattle_coil` | A Fiery 2 (Lv32) | Gear/Ember | Bruiser | 500 | Wound Tight / Hot Shell |
| 48 | Chimecoil | `gulch_rattle_coil` | A Gentle 1 (Lv16) | Gear/Trick | Pivot | 400 | Combo Artist / Rustproof |
| 49 | Carilloncoil | `gulch_rattle_coil` | A Gentle 2 (Lv32) | Gear/Trick | Pivot | 500 | Combo Artist / Prompt |
| 50 | Minebat | `gulch_mine_bat` | B base | Gear/Gale | Striker | 320 | Hoverer / Magpie |
| 51 | Vanevulture | `gulch_vulture_vane` | B final (Lv24) | Gear/Gale | Pivot | 490 | Hoverer / Weather Runner |
| 52 | Tumblethorn | `gulch_tumble_rustler` | C base | Sand/Bloom | Trickster | 320 | Bristles / Dust Wake |
| 53 | Cactojack | `gulch_cactus_jack` | C final (Lv28) | Sand/Bloom | Tank | 490 | Bristles / Root Drink |
| 54 | Telespider | `gulch_telegraph_spider` | Solo | Gear/Spark | Caster | 460 | Web Spinner / Ground Wire |
| 55 | Goldgolem | `gulch_gold_golem` | Apex (static) | Gear/Sand | Wall | 560 | Coin Nose / Stubborn |

#### gloom (home type Gloam; field skill: light; favourite treat `pal_treat_gloom`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 56 | Pumpkhop | `gloom_pumpkin_hopper` | A base | Gloam | Allround | 300 | Home Turf / Clear Head |
| 57 | Jackoflare | `gloom_pumpkin_hopper` | A Fiery 1 (Lv16) | Gloam/Ember | Caster | 400 | Hot Shell / Home Turf |
| 58 | Lanternking | `gloom_pumpkin_hopper` | A Fiery 2 (Lv32) | Gloam/Ember | Cannon | 500 | Hot Shell / Grand Entrance |
| 59 | Gourdling | `gloom_pumpkin_hopper` | A Gentle 1 (Lv16) | Gloam/Bloom | Support | 400 | Catnap / Root Drink |
| 60 | Harvestkin | `gloom_pumpkin_hopper` | A Gentle 2 (Lv32) | Gloam/Bloom | Support | 500 | Catnap / Groundskeeper |
| 61 | Waxwick | `gloom_candle_imp` | B base | Gloam/Ember | Glass | 320 | Prompt / Kiln Heart |
| 62 | Polterwick | `gloom_poltergeist` | B final (Lv24) | Gloam/Trick | Trickster | 490 | Prompt / Illusionist |
| 63 | Shylight | `gloom_shylight` | C base | Gloam/Spark | Ward | 320 | Decoy Skin / Scout |
| 64 | Lampmoth | `gloom_lamp_moth` | C final (Lv28) | Gloam/Gale | Caster | 490 | Hoverer / Slow Burner |
| 65 | Tomebite | `gloom_tome_biter` | Solo | Gloam/Paper | Striker | 460 | Blunt / Magpie |
| 66 | Coachwraith | `gloom_headless_coachman` | Apex (static) | Gloam/Grit | Striker | 560 | Looming / Unshaken |

#### fern (home type Primal; field skill: smash; favourite treat `pal_treat_fern`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 67 | Compy | `fern_compy` | A base | Primal | Allround | 300 | Momentum / Sore Loser |
| 68 | Raptorch | `fern_compy` | A Fiery 1 (Lv16) | Primal/Ember | Striker | 400 | Momentum / Snowballer |
| 69 | Pyroraptor | `fern_compy` | A Fiery 2 (Lv32) | Primal/Ember | Striker | 500 | Momentum / Snowballer |
| 70 | Fernling | `fern_compy` | A Gentle 1 (Lv16) | Primal/Bloom | Pivot | 400 | Relay / Root Drink |
| 71 | Frondraptor | `fern_compy` | A Gentle 2 (Lv32) | Primal/Bloom | Pivot | 500 | Relay / Groundskeeper |
| 72 | Sabrecub | `fern_sabre_cub` | B base | Primal/Grit | Striker | 320 | Bullseye / Grand Entrance |
| 73 | Grumblejaw | `fern_grumblejaw` | B final (Lv24) | Primal/Titan | Bruiser | 490 | Grand Entrance / Padded |
| 74 | Trilobowl | `fern_trilo_roller` | C base | Primal/Sand | Wall | 320 | Stubborn / Rustproof |
| 75 | Ankylobash | `fern_ankylo_basher` | C final (Lv28) | Primal/Sand | Wall | 490 | Thick Hide / Bristles |
| 76 | Tarblub | `fern_tar_blob` | Solo | Primal/Gloam | Tank | 460 | Gooey / Web Spinner |
| 77 | Dreadbeak | `fern_terror_bird` | Apex (static) | Primal/Gale | Glass | 560 | Blunt / Snowballer |

#### volt (home type Spark; field skill: zap; favourite treat `pal_treat_volt`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 78 | Volthound | `volt_volt_hound` | A base | Spark | Allround | 300 | Static Fur / Momentum |
| 79 | Surgehound | `volt_volt_hound` | A Fiery 1 (Lv16) | Spark/Ember | Striker | 400 | Static Fur / All In |
| 80 | Thunderhound | `volt_volt_hound` | A Fiery 2 (Lv32) | Spark/Ember | Striker | 500 | Ground Wire / All In |
| 81 | Glowhound | `volt_volt_hound` | A Gentle 1 (Lv16) | Spark/Trick | Pivot | 400 | Relay / Scout |
| 82 | Neonhound | `volt_volt_hound` | A Gentle 2 (Lv32) | Spark/Trick | Pivot | 500 | Relay / Illusionist |
| 83 | Courierbot | `volt_courier_bot` | B base | Spark/Gear | Pivot | 320 | Relay / Hoarder |
| 84 | Riotbot | `volt_riot_bot` | B final (Lv24) | Spark/Gear | Wall | 490 | Rustproof / Unshaken |
| 85 | Dataleech | `volt_data_leech` | C base | Spark/Gloam | Ward | 320 | Magpie / Looming |
| 86 | Hackspider | `volt_hack_spider` | C final (Lv28) | Spark/Gloam | Trickster | 490 | Mimic Coat / Web Spinner |
| 87 | Glitch | `volt_glitch` | Solo | Spark/Trick | Glass | 460 | Pigment / Butterfingers Field |
| 88 | Mechabounce | `volt_mecha_bouncer` | Apex (static) | Spark/Gear | Bruiser | 560 | Ground Wire / Padded |

#### champ (home type Grit; field skill: fetch; favourite treat `pal_treat_champ`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 89 | Puckpup | `champ_puck_pup` | A base | Grit | Allround | 300 | Momentum / Sore Loser |
| 90 | Slapshot | `champ_puck_pup` | A Fiery 1 (Lv16) | Grit/Frost | Striker | 400 | Fine Tuning / Sore Loser |
| 91 | Hattrick | `champ_puck_pup` | A Fiery 2 (Lv32) | Grit/Frost | Striker | 500 | Fine Tuning / Snowballer |
| 92 | Mascub | `champ_puck_pup` | A Gentle 1 (Lv16) | Grit/Sugar | Support | 400 | Caretaker / Grand Entrance |
| 93 | Cheerhound | `champ_puck_pup` | A Gentle 2 (Lv32) | Grit/Sugar | Support | 500 | Caretaker / Grand Entrance |
| 94 | Hurdlet | `champ_hurdle_hopper` | B base | Grit | Striker | 320 | Momentum / Unshaken |
| 95 | Linebrute | `champ_linebacker_lug` | B final (Lv24) | Grit/Titan | Bruiser | 490 | Padded / Unshaken |
| 96 | Birdie | `champ_shuttle_birdie` | C base | Grit/Gale | Glass | 320 | Hoverer / Fine Tuning |
| 97 | Paddlewhack | `champ_pingpong_paddle` | C final (Lv28) | Grit/Gale | Pivot | 490 | Many Hands / Fine Tuning |
| 98 | Sumobump | `champ_sumo_bumper` | Solo | Grit/Sand | Tank | 460 | Thick Hide / Unshaken |
| 99 | Laurelord | `champ_grand_champion` | Apex (static) | Grit/Astral | Allround | 560 | Wholehearted / Snowballer |

#### crumb (home type Sugar; field skill: carry; favourite treat `pal_treat_crumb`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 100 | Sugarmite | `crumb_sugar_mite` | A base | Sugar | Allround | 300 | Sweet Tooth / Hoarder |
| 101 | Chilimite | `crumb_sugar_mite` | A Fiery 1 (Lv16) | Sugar/Ember | Striker | 400 | Hot Shell / Sore Loser |
| 102 | Scovillite | `crumb_sugar_mite` | A Fiery 2 (Lv32) | Sugar/Ember | Glass | 500 | Hot Shell / All In |
| 103 | Honeymite | `crumb_sugar_mite` | A Gentle 1 (Lv16) | Sugar/Bloom | Support | 400 | Gooey / Caretaker |
| 104 | Nectarmite | `crumb_sugar_mite` | A Gentle 2 (Lv32) | Sugar/Bloom | Support | 500 | Gooey / Caretaker |
| 105 | Wobblet | `crumb_jelly_wobbler` | B base | Sugar/Brine | Tank | 320 | Gooey / Fresh Start |
| 106 | Gingerguard | `crumb_gingerbread_guard` | B final (Lv24) | Sugar/Grit | Wall | 490 | Stubborn / Rustproof |
| 107 | Peapod | `crumb_pea_pod` | C base | Sugar/Bloom | Caster | 320 | Many Hands / Root Drink |
| 108 | Peppergrind | `crumb_pepper_grinder` | C final (Lv28) | Sugar/Gear | Cannon | 490 | Wound Tight / Slow Burner |
| 109 | Lollybat | `crumb_ice_lolly_bat` | Solo | Sugar/Gale | Trickster | 460 | Hoverer / Magpie |
| 110 | Fridgeyeti | `crumb_fridge_yeti` | Apex (static) | Frost/Sugar | Tank | 560 | Snowherald / Sweet Tooth |

#### frost (home type Frost; field skill: dig; favourite treat `pal_treat_frost`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 111 | Nipfox | `frost_frostbite_fox` | A base | Frost | Allround | 300 | Weather Runner / Home Turf |
| 112 | Fangfox | `frost_frostbite_fox` | A Fiery 1 (Lv16) | Frost/Primal | Striker | 400 | Weather Runner / Bullseye |
| 113 | Glacierfang | `frost_frostbite_fox` | A Fiery 2 (Lv32) | Frost/Primal | Striker | 500 | Weather Runner / Snowballer |
| 114 | Snowkit | `frost_frostbite_fox` | A Gentle 1 (Lv16) | Frost/Astral | Caster | 400 | Weather Sponge / Scout |
| 115 | Aurorafox | `frost_frostbite_fox` | A Gentle 2 (Lv32) | Frost/Astral | Caster | 500 | Snowherald / Weather Sponge |
| 116 | Cragmot | `frost_crag_marmot` | B base | Frost/Sand | Wall | 320 | Catnap / Thick Hide |
| 117 | Frostram | `frost_frost_ram` | B final (Lv24) | Frost/Grit | Bruiser | 490 | Padded / Unshaken |
| 118 | Snowimp | `frost_snowball_imp` | C base | Frost | Trickster | 320 | Prompt / Many Hands |
| 119 | Snowgolem | `frost_snow_golem` | C final (Lv28) | Frost/Titan | Tank | 490 | Snowherald / Slow Burner |
| 120 | Parcelguin | `frost_penguin_courier` | Solo | Frost/Brine | Pivot | 460 | Relay / Hoarder |
| 121 | Yodelyeti | `frost_yodel_yeti` | Apex (static) | Frost/Gale | Cannon | 560 | Grand Entrance / Warm Blooded |

#### fold (home type Paper; field skill: gust; favourite treat `pal_treat_fold`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 122 | Crumplet | `fold_crumple_ball` | A base | Paper | Allround | 300 | Decoy Skin / Fine Tuning |
| 123 | Shredball | `fold_crumple_ball` | A Fiery 1 (Lv16) | Paper/Gear | Striker | 400 | Fine Tuning / Bullseye |
| 124 | Shurikrump | `fold_crumple_ball` | A Fiery 2 (Lv32) | Paper/Gear | Glass | 500 | Many Hands / Bullseye |
| 125 | Foldlet | `fold_crumple_ball` | A Gentle 1 (Lv16) | Paper/Bloom | Support | 400 | Catnap / Pigment |
| 126 | Lotusfold | `fold_crumple_ball` | A Gentle 2 (Lv32) | Paper/Bloom | Support | 500 | Catnap / Pigment |
| 127 | Inkblot | `fold_ink_blot` | B base | Paper/Gloam | Caster | 320 | Gooey / Mimic Coat |
| 128 | Lanternyokai | `fold_lantern_yokai` | B final (Lv24) | Paper/Gloam | Cannon | 490 | Mimic Coat / Clear Head |
| 129 | Cranelet | `fold_origami_crane` | C base | Paper/Gale | Pivot | 320 | Hoverer / Relay |
| 130 | Kamikatana | `fold_paper_samurai` | C final (Lv28) | Paper/Grit | Striker | 490 | Bullseye / Blunt |
| 131 | Fortunesnap | `fold_fortune_snapper` | Solo | Paper/Trick | Trickster | 460 | Scout / Backwards |
| 132 | Shredshogun | `fold_shredder_shogun` | Apex (static) | Paper/Gear | Bruiser | 560 | Blunt / Looming |

#### dune (home type Sand; field skill: dig; favourite treat `pal_treat_dune`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 133 | Canopip | `dune_canopic_hopper` | A base | Sand | Allround | 300 | Stubborn / Home Turf |
| 134 | Scorchjar | `dune_canopic_hopper` | A Fiery 1 (Lv16) | Sand/Ember | Cannon | 400 | Kiln Heart / Home Turf |
| 135 | Solarn | `dune_canopic_hopper` | A Fiery 2 (Lv32) | Sand/Ember | Cannon | 500 | Sunspot / Kiln Heart |
| 136 | Oasisjar | `dune_canopic_hopper` | A Gentle 1 (Lv16) | Sand/Brine | Ward | 400 | Sponge / Caretaker |
| 137 | Lotusurn | `dune_canopic_hopper` | A Gentle 2 (Lv32) | Sand/Brine | Ward | 500 | Sponge / Caretaker |
| 138 | Sunwisp | `dune_sun_wisp` | B base | Sand/Astral | Caster | 320 | Sunspot / Hoverer |
| 139 | Miragemini | `dune_mirage_twin` | B final (Lv24) | Sand/Trick | Trickster | 490 | Illusionist / Deadpan |
| 140 | Lapisbat | `dune_lapis_bat` | C base | Sand/Gale | Striker | 320 | Hoverer / Bullseye |
| 141 | Duneglider | `dune_vulture_glider` | C final (Lv28) | Sand/Gale | Pivot | 490 | Dust Wake / Weather Runner |
| 142 | Coilcharm | `dune_basket_cobra` | Solo | Sand/Trick | Caster | 460 | Web Spinner / Shake It Off |
| 143 | Obsidigol | `dune_obsidian_golem` | Apex (static) | Sand/Ember | Wall | 560 | Dust Wake / Thick Hide |

#### stomp (home type Titan; field skill: smash; favourite treat `pal_treat_stomp`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 144 | Conehop | `stomp_cone_hopper` | A base | Titan | Allround | 300 | Unshaken / Stubborn |
| 145 | Sirenhop | `stomp_cone_hopper` | A Fiery 1 (Lv16) | Titan/Spark | Caster | 400 | Static Fur / Grand Entrance |
| 146 | Blarecone | `stomp_cone_hopper` | A Fiery 2 (Lv32) | Titan/Spark | Cannon | 500 | Static Fur / Grand Entrance |
| 147 | Parkcone | `stomp_cone_hopper` | A Gentle 1 (Lv16) | Titan/Bloom | Tank | 400 | Root Drink / Tidy Paws |
| 148 | Plazacone | `stomp_cone_hopper` | A Gentle 2 (Lv32) | Titan/Bloom | Tank | 500 | Groundskeeper / Tidy Paws |
| 149 | Gulpling | `stomp_gulpling` | B base | Titan/Brine | Tank | 320 | Sweet Tooth / Sponge |
| 150 | Gulpgantua | `stomp_gulpgantua` | B final (Lv24) | Titan/Brine | Tank | 490 | Sponge / Looming |
| 151 | Windmech | `stomp_windup_mecha` | C base | Titan/Gear | Bruiser | 320 | Wound Tight / Rustproof |
| 152 | Drilltank | `stomp_drill_tank` | C final (Lv28) | Titan/Gear | Bruiser | 490 | Blunt / Rustproof |
| 153 | Lumawing | `stomp_lumawing` | Solo | Titan/Gale | Cannon | 460 | Hoverer / Fresh Start |
| 154 | Krabbadon | `stomp_krabbadon` | Apex (static) | Titan/Primal | Bruiser | 560 | Thick Hide / Padded |

#### carni (home type Trick; field skill: fetch; favourite treat `pal_treat_carni`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 155 | Balloonpup | `carni_balloon_hound` | A base | Trick | Allround | 300 | Pop! / Hoverer |
| 156 | Poppup | `carni_balloon_hound` | A Fiery 1 (Lv16) | Trick/Ember | Glass | 400 | Pop! / All In |
| 157 | Bangpoodle | `carni_balloon_hound` | A Fiery 2 (Lv32) | Trick/Ember | Glass | 500 | Pop! / All In |
| 158 | Twistpup | `carni_balloon_hound` | A Gentle 1 (Lv16) | Trick/Gale | Pivot | 400 | Hoverer / Relay |
| 159 | Rainbowhound | `carni_balloon_hound` | A Gentle 2 (Lv32) | Trick/Gale | Pivot | 500 | Hoverer / Relay |
| 160 | Jugglejack | `carni_juggle_jack` | B base | Trick/Grit | Striker | 320 | Many Hands / Combo Artist |
| 161 | Cannonclown | `carni_cannon_clown` | B final (Lv24) | Trick/Ember | Cannon | 490 | Slow Burner / Backwards |
| 162 | Ropetabby | `carni_tightrope_tabby` | C base | Trick/Primal | Striker | 320 | Clear Head / Momentum |
| 163 | Hooplion | `carni_hoop_lion` | C final (Lv28) | Trick/Primal | Bruiser | 490 | Grand Entrance / Kiln Heart |
| 164 | Mirrormime | `carni_mirror_mime` | Solo | Trick/Gloam | Trickster | 460 | Mimic Coat / Illusionist |
| 165 | Strongbot | `carni_strongbot` | Apex (static) | Trick/Gear | Bruiser | 560 | Wholehearted / Padded |

#### cloud (home type Gale; field skill: gust; favourite treat `pal_treat_cloud`)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 166 | Puffling | `cloud_puffling` | A base | Gale | Allround | 300 | Hoverer / Fresh Start |
| 167 | Squallpuff | `cloud_puffling` | A Fiery 1 (Lv16) | Gale/Spark | Caster | 400 | Static Fur / Weather Runner |
| 168 | Stormpuff | `cloud_puffling` | A Fiery 2 (Lv32) | Gale/Spark | Caster | 500 | Squall Caller / Static Fur |
| 169 | Cirrupuff | `cloud_puffling` | A Gentle 1 (Lv16) | Gale/Brine | Support | 400 | Weather Sponge / Caretaker |
| 170 | Nimbupuff | `cloud_puffling` | A Gentle 2 (Lv32) | Gale/Brine | Support | 500 | Squall Caller / Weather Sponge |
| 171 | Propimp | `cloud_propeller_imp` | B base | Gale/Gear | Striker | 320 | Momentum / Magpie |
| 172 | Cannongrem | `cloud_cannon_gremlin` | B final (Lv24) | Gale/Gear | Cannon | 490 | Slow Burner / All In |
| 173 | Gustsprite | `cloud_gust_sprite` | C base | Gale | Pivot | 320 | Prompt / Tidy Paws |
| 174 | Stormpetrel | `cloud_storm_petrel` | C final (Lv28) | Gale/Frost | Striker | 490 | Weather Runner / Blunt |
| 175 | Thundereel | `cloud_thunder_eel` | Solo | Gale/Spark | Glass | 460 | Ground Wire / Momentum |
| 176 | Ballastbrute | `cloud_ballast_brute` | Apex (static) | Gale/Titan | Tank | 560 | Gravity Core / Unshaken |

#### Mythics: the Four Keepers (quest-gated static encounters)

| # | Species | Model | Line | Types | Archetype | BST | Abilities |
|---|---|---|---|---|---|---|---|
| 177 | Mainframe Prime | `volt_overlord_mainframe` | Mythic (quest) | Spark/Astral | Cannon | 600 | Looming / Deadpan |
| 178 | Duskess | `gloom_countess_vesper` | Mythic (quest) | Gloam/Frost | Caster | 600 | Looming / Prompt |
| 179 | Quintitan | `stomp_titan_bot_five` | Mythic (quest) | Titan/Gear | Bruiser | 600 | Unshaken / Wholehearted |
| 180 | Overwind | `carni_ringmaster_overwind` | Mythic (quest) | Trick/Gear | Trickster | 600 | Wound Tight / Combo Artist |

### 10.4 Coverage check

- Species per type (primary or secondary): Bloom 28, Ember 31, Brine 22, Spark 20, Frost 16, Gale 29, Sand 23, Gear 25, Gloam 23, Primal 20, Grit 20, Sugar 17, Paper 12, Titan 18, Trick 22, Astral 16.
- Distinct models used: 116. Every one of the 60 abilities is on at least one species.
- Each franchise file `species.<fr>.js` also sets per species: `favouriteFood`, `temperament` (roamer AI: timid / curious / bold / territorial), `height/weight` for the almanac, a one-line almanac entry, `shimmer` palette, and the signature move (13.4).
- Existing saves: a hatchery record's `src` id maps to the species whose model matches (A base where there are several); `branch`/`stage` map to the Fiery/Gentle forms directly.

## 11. Befriending (capture) (P1)

Capture reuses the existing affection system (`ctx.pals.affection(e, amount, how)`): hearts fill over several actions and stay filled.

**In the overworld** (unchanged, still works): lure with treats, sneak up with the Bug Net. A tamed critter joins at the zone's level with the species' default learnset. This is the stealthy route and needs no battle.

**In a wild battle** the Befriend action replaces a move for that turn:

| Tool | Hearts added (out of 3.0) | Notes |
|---|---|---|
| Plain treat | 0.5 | Sold in shops |
| Franchise treat (`pal_treat_<fr>`) | 0.75; **x2 if it is the species' favourite** | Existing items |
| Spicy / Sweet hatchery treat | 0.75; also nudges the pet's starting Upbringing | Existing items |
| Bug Net | 0.6; x1.5 on a Dozing, Snared or Tangled pet | Reusable, no cost |
| Feast Basket | 2.0 | Rare |
| Golden Treat | 3.0 (always works; not on apex or mythic) | One per game by default |

`gain = tool * (1 + 1.5 * (1 - hp/maxHp)) * (status major ? 1.5 : 1) * speciesEase * (almanac seen >= 10 of that line ? 1.2 : 1)`

`speciesEase`: base forms 1.0, mid 0.7, final 0.45, solo 0.6, apex 0.25, mythic 0.15.

- Hearts persist during the battle. At 3.0 the pet is yours: the battle ends with a nuzzle cutscene, a name prompt and an almanac entry.
- **Wariness**: after each Befriend action that did not finish the job, flee chance rises (10%, 20%, 35%, 50%...). Feeding its favourite treat resets wariness. Knocking it out ends the chance.
- Tools for the job: Pulled Punch (`mercy`), Snooze Spores, Glue Trap, Tendril Lash. Befriending is its own small puzzle per species.
- Trainer pets cannot be befriended. Apex pets are static encounters; mythics need a quest flag.
- Overflow goes to the Den (section 12), never deleted.

Maker knobs: per zone `befriend: 'normal' | 'easy' | 'off'`; per wild spawn `favouriteFood`, `ease`.

## 12. Party and storage (P1)

| Thing | Now | Target |
|---|---|---|
| Party | 3 followers (`MAX_PALS`) | **6** battle slots. The first 1-3 (maker setting `followers: 0-3`) walk with you in the overworld and keep their field skill. |
| Storage | 12, deletes the weakest | **Den boxes: 8 boxes x 24 = 192 slots**, named and coloured, search by type/level. Nothing is ever auto-deleted; if everything is full, befriending is refused with a toast before the battle. |
| Access | `hatch_pal_den` HUD, keys 1-6 | Same part, new full-screen Den UI (grid, drag between party and box, summary page, move reorder, item give/take, release with confirm). `den_terminal` skin for towns. |
| Healing | pal house, respawn | `heal_spot` part (nest, fountain, picnic) restores party HP, PP and status; optional price. Whiting out returns you to the last heal spot minus coins (maker toggle). |
| Eggs | pouch of 3 | Unchanged. Hatchlings arrive at level 1 knowing one egg-only move from a parent-type list (P2). |
| Almanac | none | Seen / befriended per species, habitat, size compare, move list unlocked as you see them used; completion rewards via rules (`almanacCount`). |

## 13. XP, levels, learnsets (P1)

### 13.1 Levels

- Level cap **50** (maker can lower per game). Existing `MAX_LV 15` saves are migrated `newLvl = round(lvl * 50 / 15)`.
- XP to go from level L to L+1: `need(L) = round(0.9 * L*L + 8 * L + 12)` (keeps the existing `12 + 8L` start, adds a curve). Total to 50 is about 48,000.
- XP for a defeated pet: `yield = baseYield * foeLevel / 5 * (trainer ? 1.5 : 1) * (Training Weights ? 1.5 : 1)`. `baseYield`: base form 30, mid 60, final 90, solo 70, apex 140, mythic 200.
- Split: participants share 100%; benched party pets each get 50% (a kind default; maker toggle `benchXp`). Befriending grants the same XP as a knock-out.
- Overworld XP from the existing hatchery sources (walking together, petting, treats, real-time helps) stays, scaled to at most about 15% of a level per level visit so battles remain the main source.

### 13.2 Evolution

| Line | Trigger |
|---|---|
| A (branched, 5 species) | Level 16 and level 32. Branch = existing `leaning(rec)`: Fiery if spicy treats and fight XP lead, Gentle if sweet treats and roam XP lead. Shown as a tilt meter on the summary page so the player can steer it. |
| B (2 stages) | Level 24 |
| C (2 stages) | Level 28, or earlier by a franchise treat feast (10 favourite treats) for makers who want item evolution |
| S, X, M | Do not evolve |

The existing 2.6 s evolution cutscene is kept and plays after the battle. Stay-Small Pebble (reserve item) blocks it.

### 13.3 Upbringing (stat tilt from how you raise it)

The hatchery already counts `spicy`, `sweet`, `fight`, `roam`, `treats` on each record. Each counter converts to a bonus of up to +12% on one stat, capped at +24% total per pet:

| Counter | Grows by | Stat |
|---|---|---|
| fight | battles won, real-time hits | Might |
| spicy | spicy treats | Flair |
| roam | metres walked together | Zip |
| sweet | sweet treats | Will |
| treats (any) | total treats eaten | Heart |
| guard (new) | hits survived in battle | Guard |

Summary page shows six bars. A "Fresh Start Gummy" resets them (P2).

### 13.4 Learnsets

Each pet knows **4 moves**. A species' learnset is generated from rules, then hand-tuned:

1. **Home type**: all 20 moves of its primary type at the "Lv" shown in section 7 (final forms learn them 4 levels earlier).
2. **Second type**: the 8 moves of its secondary type with the lowest Lv values plus two picked by archetype, each at Lv + 6.
3. **Archetype picks** (off-type coverage and identity), learned at 12, 22, 34, 44:

| Archetype | Four off-type picks |
|---|---|
| Striker | Quick Jab, Rend, Hunt Down, Jet Stream |
| Caster | Shooting Star, Star Chart, Arc Lance, Wild Card |
| Bruiser | Huddle, Body Check, Tonnage, Kaiju Clash |
| Cannon | Bellows Breath, Plasma Lance, Meltdown, Telescope |
| Wall | Iron Plating, Sandcastle, Bulwark Ram, Hold the Line |
| Ward | Pack Snow, Cake Wall, Even the Scales, Pearl Polish |
| Tank | Mend Scales, Tower Over, Foot Fall, Hibernate |
| Pivot | Burr Bounce, Relay Jump, Headwind, Trapdoor |
| Support | Frosting Mend, Spoonful, Pep Rally, Share a Slice |
| Trickster | Sleight of Hand, One More Time!, Body Double, Mime Along |
| Glass | Hotfoot, Clover Luck, Last Ember, Supernova |
| Allround | Pulled Punch, Huddle, Star Chart, Tag Out |

4. **Signature**: each final form, solo, apex and mythic gets one move from a third type that defines it (authored per species in the franchise battle file).
5. **Move Scrolls** (item, reusable, P1): 48 scrolls found in levels and shops teach any compatible pet (compatible = move type is one of its types, or the move is in its archetype picks). **Move Tutor** NPC (P2) re-teaches forgotten moves for coins.

On level-up with 4 moves known, the learn prompt shows old and new move side by side with a "what changes" line.

## 14. NPC trainers and AI (P1)

### 14.1 Trainer part: `battle_trainer`

A placeable NPC built on `src/systems/npc.js` (any NPC body or franchise costume).

| Prop | Values | Notes |
|---|---|---|
| `name`, `title` | text | "Deckhand Juno" |
| `party` | list of 1-6 `{species, level, moves?[4], ability?, item?, nickname?}` | Blank fields are auto-filled from learnset at that level |
| `autoParty` | `{zone table, count, level}` | Quick fill: "3 pets from this zone at level 12" |
| `ai` | `rookie` / `clever` / `champion` | Section 14.3 |
| `sight` | 0-12 m, `cone` 30-180 degrees | Sightline challenge: "!" pop, walks over, battle starts. 0 = only on talk. |
| `challenge` | `sight` / `talk` / `rule` | `rule` = only via `startBattle` action |
| `format` | single / tag / boss | 3.4 |
| `rules` | level cap, pick 3, no items, inverse, mono-type, turn timer | P2 |
| `intro`, `win`, `lose` | dialogue ids | From `level.ext.dialogues` |
| `reward` | coins, item ids, `gameFlag`, badge id | Given once |
| `rematch` | never / always / afterFlag / daily, `rematchLevels +N` | |
| `music`, `arena` | track id, arena name | Arena = a `battle_arena` part, else auto (16.1) |
| `$pid` | persistent id | Defeat is stored in the save slot |

Emits: `trainerSpotted`, `battleStart`, `battleWon`, `battleLost`. Accepts: `startBattle`, `setActive`, `setParty`.

### 14.2 Trainer classes (content, P1: 16 classes x 3 ranks)

One class per franchise for flavour and for auto-party defaults: Meadow Rambler, Star Cadet, Realm Squire, Deckhand, Gulch Prospector, Lantern Keeper, Fern Tracker, Volt Courier, Champ Rookie, Crumb Baker, Frost Skier, Fold Scribe, Dune Nomad, Stomp Fan, Carni Barker, Cloud Wingmate. Ranks: novice (2 pets, base forms), adept (3-4, mids, held items), ace (5-6, finals, real strategies). Plus set-piece roles: **Rival** (party mirrors and counters the player's starter branch), **Type Captains** x16 (gym-style, each with a field gimmick, e.g. the Brine captain's arena starts in Downpour), **the Four Keepers** (mythic users), **Champion**.

### 14.3 AI tiers

All tiers are pure functions of the visible battle state plus a seeded RNG; none read the player's choice for the current turn.

| Tier | Used for | Move choice | Switching | Items |
|---|---|---|---|---|
| Wild (0) | Wild pets | Weighted random; damaging moves x2 weight; never uses pivot/baton | Never; may flee at low HP if `timid` | None |
| Rookie (1) | Novice trainers | Picks the highest expected damage 60% of the time, otherwise random; ignores abilities and tags; never guards twice | Only when forced | One potion at under 25% HP |
| Clever (2) | Adept trainers, rivals | One-ply scoring (below); respects immunities, abilities seen so far, statuses and tags; sets weather/hazards on turn 1-2 if the party benefits; uses guard to scout charge moves | Switches when its best move is resisted and a party member resists the foe's last move type (max 1 switch per 3 turns) | Up to 2, heal at under 35% |
| Champion (3) | Captains, Keepers, Champion | Two-ply search over (my 4 moves + switches) x (their 4 moves + switches) with the known-information model; plans tag then payoff; predicts switches when it has a 4x hit; preserves its win condition (does not sacrifice the pet that carries the weather) | Full pivoting, hazard-aware | Uses held-item strategies authored in party |

Clever scoring per option: `score = expectedDamage% * 1.0 + koBonus(40) + statusValue(by status, 10-25) + setupValue(stages * 8 if foe cannot KO this turn) + fieldValue(15 if 2+ party members benefit) + healValue(missing HP% * 0.6) - risk(recoil, miss chance, being KO'd first)`, then softmax with temperature 0.15 so it is strong but not robotic.

Personality knobs on any tier (P2): `aggressive`, `cautious`, `tricky` (prefers Support), `showy` (prefers tags and payoffs), `mono` (will not switch).

Fairness rules: AI never has illegal moves, sees items only after they trigger or Scout reveals them, and difficulty comes from party quality, not stat cheating. Maker toggle `handicap: -3..+3 levels`.

## 15. Encounter zones (P1)

### 15.1 Part: `encounter_zone`

A named volume (box, cylinder, or painted polygon via `terrain_poly` footprint; shares the `territory` volume code from PLAN3 3.3).

| Prop | Values | Notes |
|---|---|---|
| `name` | text | Referenced by rules and trainers |
| `style` | `roaming` / `rustle` / `hidden` / `fishing` / `static` | See below |
| `table` | list of `{species, weight, lvMin, lvMax, time?, weather?, item?}` | Up to 12 rows; "Fill from franchise" button |
| `density` | 0-10 | Visible roamers alive at once, or steps per hidden roll |
| `rate` | 0-100% | For `hidden`: chance per 8 m walked |
| `packs` | 0-50% | Chance a wild battle is a pack of 2-3 |
| `rare` | species + 1-5% | Sparkle variant slot; also the "shimmer" palette swap chance (1/256 default, maker 0-10%) |
| `repel` | flag | Followers 10+ levels above the table suppress encounters |
| `befriend` | normal / easy / off | |
| `arena` | auto / named `battle_arena` | |
| `surface` | grass / sand / water / cave / snow / sky | Picks the auto arena dressing and default weather |

| Style | How it plays | Why |
|---|---|---|
| `roaming` (default) | Species from the table walk the zone as normal enemies using their existing models and `$ai` (pace, flee, chase by temperament). Touching one starts a battle; sneaking up from behind gives a free first turn; being charged from behind gives it one. Treat and net taming still work without a battle. | The engine's strength: creatures are already 3D actors. Visible, fair, skippable. |
| `rustle` | Shaking grass, bubbles or dust spots appear; walking into one starts a battle. | Classic tall-grass feel without invisible dice. |
| `hidden` | Invisible roll per distance walked. | For makers who want the old-school rhythm. |
| `fishing` | Needs the fishing rod (cards_home_rpg doc); bite minigame result picks the row. | Water zones. |
| `static` | One fixed pet standing at a marker (apex, mythic, gift). Respawn rule: never / onFlag / daily. | Legends and story beats. |

Time of day (`clock.js`) and weather (`weather.js`) filter rows; overworld weather at the moment of contact becomes the battle's starting sky (rain -> Downpour for 3 turns), so the existing weather system matters to battles.

### 15.2 Other placeables

| Part | Purpose | Pri |
|---|---|---|
| `battle_arena` | A marked flat pad (radius 6-12 m) with two stand points and camera hints; battles started nearby move here. Skins per franchise. | P1 |
| `heal_spot` | Section 12 | P1 |
| `den_terminal` | Storage access | P1 |
| `move_tutor`, `scroll_pickup` | Learnset tools | P2 |
| `battle_sign` | Shows a zone's table and levels to the player (auto-generated text) | P2 |
| `captain_gate` | Door that opens on a badge / flag (thin wrapper over a rule) | P2 |
| `rental_rack` | Lends a fixed team for a battle-facility level (maker-authored teams) | P3 |

## 16. Battle UI, camera, juice (P1)

### 16.1 Staging

Battles happen **in the level**, not on a separate screen. On start: a 0.6 s iris-wipe, the two sides are placed on the nearest `battle_arena` (or an auto arena: the engine samples a 7 m flat disc around the contact point, falls back to a floating franchise-themed pad if the ground is too rough or underwater), other actors freeze and fade to 30%, the player stands behind their pet.

### 16.2 Camera (`battle` mode in `src/play/camera/modes.js`)

| Shot | When | Framing |
|---|---|---|
| Wide two-shot | Choosing | Over the player's pet's shoulder, 35 degree yaw, both pets and nameplates clear; slow 4 degree drift |
| Attacker push-in | Move start | 0.25 s dolly to the user, name banner |
| Impact | Hit frame | Cut to defender 3/4 view, hit-stop 60-120 ms scaled by effectiveness, shake scaled by damage % |
| Field shot | Weather/ground set, hazards | Crane up to show the whole pad changing |
| Faint | KO | Low angle, slow-mo 0.5x for 0.4 s |
| Entry | Switch-in | Ground-level tracking of the pet hopping in |

All shots obey occluder fade and the zero-camera-in-wall rule from the camera core; a "Fast battles" option cuts everything to the wide shot with 2x animation speed, and "Skip animations" resolves a turn in under 1 s.

### 16.3 HUD

- **Nameplates** (both sides): name, level, type chips, HP bar with numeric for own pet, status icon, tag chips with counters, stat-stage arrows (hover/hold for detail).
- **Field strip** (top centre): sky icon + turns left, ground icon + turns, each side's hazards and screens as small chips.
- **Action menu** (bottom right, uniform menu-nav component): Fight / Party / Bag / Befriend / Flee. Fight opens the 4 moves as large cards: name, type colour, category icon, PP, power, and an **effectiveness hint** ("strong", "weak", "no effect", shown only for species in the almanac) plus a one-line effect text.
- **Info button** on any move, ability, item, status or tag chip opens a plain-language card. Every one of the 320 moves has a written description generated from its primitives and then hand-polished.
- **Turn ribbon**: predicted order for this turn (updates when hovering a priority move or under Zero-G).
- **Battle log**: last 3 lines, expandable full log. Colour-coded damage numbers pop over pets.
- Input: full gamepad/keyboard/touch through the Controls core; menus use held-repeat with acceleration limits (fixes the "too sensitive menu" class of bug by using the shared menu component).

### 16.4 Animation and feedback (data-driven)

Pets have no bespoke attack animations, so moves are staged from a small set of **animation verbs** applied to the existing model rig plus particles:

| Verb | Motion | Used by |
|---|---|---|
| lunge | Dash to target, squash, return | contact Strikes |
| pounce | Arc jump onto target | Dive Bomb, Slam Dunk |
| spin | Fast yaw spin with trail | Scarab Roll, Maypole Whirl |
| shoot | Recoil pose + projectile (reuses `projectileKit.js`) | most Flair |
| beam | Charge glow + beam mesh | Photosynth Beam, Beam Breath |
| rain | Objects fall on target | Meteor Call, Hailburst |
| aura | Ring pulse on self | stat boosts, guards |
| field | Whole-pad shader/particle change | weather, ground |
| toss | Lobbed prop from the franchise prop list | Cream Pie, Rubble Toss |
| vanish | Sink/fly/fade out and back | Burrow, Sky Lift, Phantom Step |

Each move row has `anim: {verb, fx, sfx, color}`; type supplies defaults so 320 moves need about 60 distinct fx presets. Reuses `ctx.particles.burst`, elements fx (ignite, soak, freeze, shock from `elements.js`) for Singed/Drenched/Chilled/Jolted visuals, and franchise spell fx already in the repo.

Juice checklist: super-effective = bigger hit-stop, chime up, "Strong!" stamp; resisted = dull thud; crit = white flash + star burst; tag applied = chip slides onto the nameplate with a click; payoff consumed = chip shatters into the hit; weather = sky colour and light change via the existing `sky`/`weather` actions; low HP = heartbeat and pet droop; befriend = hearts fill with the existing heart icons; evolution = existing cutscene.

## 17. Maker workflow: building a pet RPG

### 17.1 Five-minute path

1. **Editor > Kits > Pet Battles** adds the palette tab (trainer, zone, arena, heal spot, den terminal, static pet, sign).
2. Paint an `encounter_zone` over a meadow. Click "Fill from franchise" and pick levels 3-6. Roamers appear in the editor preview.
3. Drop a `battle_trainer`, pick class "Deckhand", rank novice. Party auto-fills. Drag its sight cone.
4. Drop a `heal_spot` and a `den_terminal` near the start.
5. In Level Settings > Battle choose the **starter offer** (3 species or "any base form") or give a pet with a rule.
6. Press Play. Everything works with zero rules written.

### 17.2 Editor panels

| Panel | What the maker edits |
|---|---|
| Party editor | Species picker (grid with type filters, search, almanac art), level slider, 4 move slots (dropdown filtered to legal moves, "allow any" toggle), ability, item, nickname. "Suggest set" button fills a sensible set by archetype. Team summary shows type coverage holes. |
| Zone table | Rows with weight sliders, level range, time/weather filters; live "odds" column; warning if a row's species has no model loaded (franchise chunk). |
| Battle rules (level or game) | Level cap, bench XP, whiteout penalty, followers count, befriend difficulty, shimmer odds, allowed species/moves ban list, tag battles on/off, animation speed default. |
| Custom species (P2) | Clone a species: rename, retype, restat within a BST budget, reassign model to any enemy/NPC def, pick learnset. Stored in `ext.battle.species`. |
| Custom moves (P2) | Compose a move from primitives with dropdowns (the same row format as section 7). Budget meter warns when power x accuracy plus effect value exceeds the type's band. |
| Test bench | "Simulate 200 battles" between two parties with chosen AI tiers; shows win rate and turn count. Uses the headless engine. |

### 17.3 Level and game data

```js
level.ext.battle = {
  v: 1,
  rules: { levelCap, benchXp, followers, befriend, whiteout, shimmer, tag, bans:{species:[], moves:[]} },
  starter: { mode:'offer'|'give'|'none', species:[...], level:5 },
  zones:   { [zoneName]: { table:[...], style, density, ... } },   // also editable on the part
  trainers:{ [pid]: { party:[...], ai, reward, rematch } },        // large parties live here, part holds the pid
  species: { [id]: {...} },   // custom/overrides (P2)
  moves:   { [id]: {...} }    // custom (P2)
}
GameProject.systems.battle = { enabled, rules (game-wide defaults), almanacScope:'game', badges:[{id,name,icon}], starter }
```
Save slot (game layer): `save.battle = { party:[rec x6], boxes:[[rec]], eggs, almanac:{seen:{}, owned:{}}, badges:[], defeated:{pid:true}, coins }`. `rec` is the hatchery record extended: `{uid, species, nickname, lvl, xp, moves:[{id,pp}], ability, item, hp, status, upbringing:{...}, branch, stage, shimmer, met:{level, zone}}`.

### 17.4 Rule cards (extends PLAN3 3.2)

| Kind | Name | Payload / args | Example sentence |
|---|---|---|---|
| Trigger | `battleWon` | trainer/group, zone | "When **Deckhand Juno** is defeated, open **Harbour Gate**" |
| Trigger | `battleLost` | trainer | "When the player loses to **Rival**, say **try again**" |
| Trigger | `battleStart`, `battleTurn` (n) | trainer/zone | "On turn 5 of **Captain Brine**, set weather Downpour" |
| Trigger | `petBefriended` | species, zone, n | "When 3 pets are befriended in **Fern Flats**, give **Net+**" |
| Trigger | `almanacCount` | op, value, scope | "When almanac owned >= 20, appear **Rare Egg**" |
| Trigger | `petEvolved`, `petLevel` | species, level | |
| Trigger | `partyHas` | species/type/level | "If the party has a **Brine** pet, open **Ferry**" (field-skill gating) |
| Trigger | `badgeEarned` | badge | |
| Action | `startBattle` (exists) | trainer name, or inline wild `{species, level}`, format, arena | "When the player enters **Shrine**, start battle **Old Thornback Lv 30**" |
| Action | `givePet` | species, level, moves?, egg? | Starter and gift pets |
| Action | `healParty`, `setEncounters` (zone on/off/table swap), `setTrainerParty`, `giveBadge`, `teachMove`, `setBattleRule` | | Night swaps a zone table; a story beat upgrades the rival |

`defeatedAll` on a group of trainers already works through Groups, so "beat all four trainers in this gym" is one card.

### 17.5 Combining with other kits

| System | Hook |
|---|---|
| Platforming | Followers keep their field skill (fetch, dig, light, carry, plus new smash, ferry, gust, zap). `partyHas` rules and skill-gated props (cracked wall needs smash, dark cave needs light) make pets the "keys" of a hub platformer. |
| Kart | Trainers can challenge to `startRace` instead of battle; race prizes can be eggs. Pets ride in the kart as a cosmetic passenger. |
| Cards | Each species has a trading card; befriending unlocks the common card, almanac milestones the foil. |
| Home | Den boxes appear as a pet room; placed pet beds let 6 stored pets wander your home. |
| Shops / satchel | Treats, snacks, held items, scrolls are normal shop stock and `give` targets. Crafting can cook treats. |
| Quests / NPC | `talkedTo` + `startBattle`; quest objectives "befriend a Frost pet", "win with only base forms". |
| Weather / clock | Feed zone tables and starting sky. |
| Stealth | Back-contact = free first turn; `sneak_lantern_guard` style sight cones are reused for trainer sight. |
| Bosses | A franchise boss can end in a boss-pet battle (format `boss`) instead of a platforming fight, by one rule. |

### 17.6 Templates shipped with the kit (P1)

"Route" (zone + 3 trainers + heal spot), "Captain's Hall" (puzzle room + 3 trainers + captain + badge gate), "Battle Tower" (7 trainers in sequence with rental rack, P3), "Safari" (befriend-only zone with step limit), "Starter Lab" (three pedestals wired to `givePet`).

## 18. Engine plan, data layout, saves

| File | Contents |
|---|---|
| `src/battle/engine.js` | Pure state machine: `createBattle(cfg, seed)`, `legalActions(state, side)`, `step(state, actions) -> {state, events[]}`. No THREE, no DOM. |
| `src/battle/effects.js` | The 47 primitives, hooks (`onEntry`, `onHit`, `onEndTurn`, `modifyDamage`, `modifyPriority`...) shared by moves, abilities and items |
| `src/battle/data/types.js`, `moves.<type>.js` x16, `abilities.js`, `items.js`, `species.<franchise>.js` x16 | Content tables. Each franchise chunk (`fr-<id>.js`) carries its 11 species and its type's 20 moves; core ships the chart, primitives and Bloom. |
| `src/battle/ai.js` | Tiers 0-3 |
| `src/battle/learnsets.js`, `xp.js`, `befriend.js` | Section 11-13 rules |
| `src/battle/scene.js` | In-level staging: arena pick, actor freeze, animation verbs, event playback from `events[]` |
| `src/ui/battle/*` | HUD, party, Den, almanac, summary, learn prompt |
| `src/systems/battleWorld.js` | `ctx.battle`: zones, roamers, trainers' sight, `startBattle`, rules bridge. Replaces nothing in `pals.js`; calls `ctx.pals.affection/tame` and `ctx.pals.hatch` for records. |
| `src/parts/battle_parts.js` | `battle_trainer`, `encounter_zone`, `battle_arena`, `heal_spot`, `den_terminal`, `static_pet`, `battle_sign`, `scroll_pickup`, `move_tutor`, `captain_gate` |
| `dev/qa/battle.sim.mjs` | 100k AI battles, balance report (section 19) |

Changes to existing files: `hatchery.js` (MAX_LV 50 when the battle kit is on; `need(L)`; record fields; `STORE_KEY` v2 with migration; `MAX_ROSTER` replaced by boxes; `SPECIES` gains carni and cloud lists from section 10), `pals.js` (`MAX_PALS` becomes `followers` setting; `VERB_BY_FR` covers all 16; tame() fills `species` + default moves), `enemies_base.js` (roamer contact starts a battle when inside a zone; `battleSpecies` field on defs).

Event stream: `step` returns events such as `{t:'move', side, id}`, `{t:'damage', target, amount, eff, crit}`, `{t:'status', ...}`, `{t:'tag', ...}`, `{t:'field', ...}`, `{t:'faint'}`; `scene.js` and the log both render from it, so skip-animations and replays are free.

## 19. Balance and tests

| Check | Tool | Pass bar |
|---|---|---|
| Engine determinism | replay 1,000 seeded battles twice | identical event streams |
| Move sanity | unit test per primitive + one per move row (auto-generated) | every move resolves without throwing in 16 matchups |
| Dominance | `battle.sim.mjs`: 100k Clever-vs-Clever battles with random legal level-50 teams | no move above 58% win contribution (PLAN3), no species above 57%, no type above 54%, no ability or item above 56% |
| Dead content | same run | every move chosen by AI in at least 0.05% of turns; anything lower is reviewed, not auto-cut |
| Pace | same run | median battle 9-14 turns for 3v3; under 2% reach turn 60 (stall guard: after turn 80 both sides lose 1/8 per turn) |
| Combo value | scripted pairs | tag + payoff over two turns beats two plain hits by 15-35%, never more than 60% |
| AI ladder | tier n+1 vs tier n, mirrored teams | 60-70% win rate each step |
| Story curve | bot playthrough of the built-in RPG | no trainer needs more than +3 levels of grinding with a sensible team |
| UI | checklist | every chip has an info card; all menus pass the uniform nav test |

Power budget used while authoring: plain 100%-accurate attacks top out at 90; 100-120 needs a real cost (accuracy, recoil, charge, self-drop); above 120 needs a severe one. Support moves that swing tempo (+2 stages, full guard, weather) have 5-15 PP.

## 20. Dependencies, priorities, counts

### 20.1 Dependencies on Wave 0/1 cores

| Core | Needed for |
|---|---|
| Game layer (`src/game/`, save slots) | Party, boxes, almanac, badges, trainer-defeated flags across levels; without it the kit falls back to `toybox.pals.v2` localStorage |
| Rules (`src/logic/`) | `startBattle` action, new triggers/actions (17.4), Groups for "all trainers" |
| Camera (`modes.js` battle mode, occluder fade) | Section 16.2 |
| Input / menu component | Battle menus, Den, almanac |
| Behaviours (`$ai`, `territory`) | Roamers in zones, trainer sight/walk-up |
| Motion | Trainers on patrol paths (`$motion`) who challenge on sight |
| Terrain / collision | Auto-arena flat-disc sampling; `terrain_poly` footprint for painted zones |
| Water | `surface: water` zones, fishing style, ferry field skill |
| Bundle (3.10) | `kit-battle.js` chunk + per-franchise species/moves in `fr-<id>.js`; `registry.ensureFor(level)` must load franchises referenced by zone tables and parties |
| Level format v3 | `level.ext.battle`, `$pid` on trainers |
| Seeded `ctx.rng` | Deterministic battles |

### 20.2 Build order

1. **P1 slice A (engine)**: stats, damage, chart, turn loop, 20 primitives, 80 moves (5 per type), AI tiers 0-1, sim harness.
2. **P1 slice B (world)**: `battle_trainer`, `encounter_zone` (roaming), auto arena, HUD, party of 6, befriend in battle, XP to 50, hatchery migration.
3. **P1 slice C (content)**: all 47 primitives, 320 moves, 60 abilities, 40 items, 180 species with learnsets, AI tier 2, Den boxes, almanac, heal spot, rule cards.
4. **P2**: tag battles, boss format, AI tier 3, custom species/moves editors, test bench, tutors, rule variants, shimmer.
5. **P3**: battle tower + rentals, loot moves, reserve items, online-style team codes (share a party as a string).

### 20.3 Target counts

| Content | Count | In this doc |
|---|---|---|
| Types | 16 | section 4 |
| Statuses / field effects / hazards / screens / tags | 10 / 8 / 4 / 5 / 8 | section 5 |
| Effect primitives | 47 | section 6 |
| Moves | 320 (20 per type) | section 7 |
| Abilities | 60 | section 8 |
| Held items | 40 (+5 reserve; 2 are 16-variant families) | section 9 |
| Species | 180 (176 franchise + 4 mythic) | section 10 |
| Archetypes | 12 | section 10.1 |
| AI tiers | 3 + wild | section 14 |
| Trainer classes | 16 x 3 ranks + rival, 16 captains, 4 keepers, champion | section 14 |
| Placeable parts | 10 | sections 14-15 |
| Rule triggers / actions added | 9 / 7 | section 17.4 |
| Animation verbs / fx presets | 10 / about 60 | section 16.4 |
