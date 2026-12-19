# Combat mechanics: audit and depth plan

Scope: weapons, loadout, combat core, spells and deck, fusion, weapon mods, style meter, elements, power-ups / power suits, enemy combat variety, bosses, and (Part C) 40 clockwork obstacle-course enemies.
Everything named here is original. Priorities: **P1** must, **P2** should, **P3** nice.

Contents: A. Audit | B0 Combat core | B1 Weapon families | B2 Rarity and upgrades | B3 Spells and decks | B4 Fusion | B5 Mods | B6 Style | B7 Elements | B8 Power suits (24) | B9 Enemy combat roles | B10 Boss patterns | C. Obstacle-course enemies (40) | D. Counts, dependencies, tests

---

## A. Audit (what the code does today)

Numbers come from loading the real registry in Node (`allWeapons()`, `allSpells()`, `allProjectiles()` in `src/systems/api.js`) and reading the system files. "Verb" below means a distinct thing the player does with their hands, not a stat.

### A.1 Summary table

| Subsystem | Files | Count now | Honest read |
|---|---|---|---|
| Weapons | `src/systems/weapons.js`, `loadout.js`, `franchises/*/gear.js`, `_base/combat.js` | 261 records: 80 melee, 94 ranged, 87 tool/utility | 87 (33%) are stat-only: 40 melee with nothing but a combo table, 47 ranged that fire one plain projectile. A further ~25 are non-combat toys (instruments, camera, whistle, putter). Depth lives in 79 `onUse` one-offs that share no vocabulary. |
| Melee model | `combat.js meleeArc`, `weapons.js step()` | 1 hit shape (flat cone), 6 swing anims | Every melee weapon is "cone in front, N steps". Only 17 have a heavy, 8 reflect, 6 parry. No launch, no air string, no cancel, no directional input, no dash attack. A rapier and a maul differ by `range`, `time`, `damage`. |
| Ranged model | `projectileKit.js` | 228 projectiles | Flags used: gravity 126, pierce 49, splash 37, homing 26, bounce 19, returns 5, stick 5; 46 have `onImpact`. 11 weapons charge, 21 auto, 7 clips, 7 multi-pellet, 2 `maxActive`. No beams (faked with fast shots), no placed objects, no tethers as a kit, no lobbed-arc preview. |
| Loadout | `loadout.js` (636 lines) | 4 hand slots + 1 back | One attack button, hold = heavy or charge, aim = block. No secondary fire, no weapon-swap attacks, no per-weapon resource except clip and fuel. |
| Spells | `spells.js`, `_base/magic.js`, `franchises/*/spells.js` | 135 (16 base + 119 franchise) | By function roughly 45 distinct. Duplicate clusters: blink x6, bubble/force shield x5, sky-drop meteor x5, summon helper x6, slow time x4, quake x3, fireball/ice bolt/chain lightning/heal/levitate/gust/thunderclap x2 each. Levels 1-3 only scale numbers (+2 m, +1 hop). |
| Deck | `spells.js createSpells` | 5 slots, mana 100, regen 6/s | A hotbar, not a deck: no draw, no deck building, no schools, no card types, no synergy between cards. Deck is "the first 5 cards you touched". |
| Fusion | `fusion.js`, `_base/w6_fusion.js` | 17 aspects, 29 recipes | 29 of 153 possible aspect pairs. Aspects are guessed by regex over ids/labels (`WORDS`), so a rename changes gameplay. Spells only; weapons, suits, pals and terrain never fuse. Needs a `fusion_tome` part in the level or it is off. 5 aspects (summon, treasure, arcane, nature, gravity) have 1-2 recipes each. |
| Mods | `mods.js`, `_base/w6_mods.js` | 14 mods, 2 per weapon | Good variety per mod, but all are "on hit / on shot" payloads; none changes the input verb. Wired in by heuristics (projectile spawn within 0.3 s of an attack press, swing identity polling) because `loadout.js` exposes no events: fragile. No slots, rarity, or sets. |
| Style | `style.js` | 5 ranks D-S | Reads variety well (weapon id, move id) but only pays sparks. Rank never changes what you can do. Only on when a `style_judge`/`style_gate` part exists. |
| Elements | `elements.js` | 5 elements x 8 materials, statuses burn / wet / stun (+ freeze, chill) | Solid table. Missing: wind, earth, light, shadow (fusion has them as aspects, elements does not: two vocabularies). No persistent surfaces as a system (oil/wet floor are single parts). |
| Power-ups | `play/powerups.js`, `shapeshift.js` | 6 core + 5 shape forms = 11 | Only wings, cape and the 5 forms change movement; boots/starshine are multipliers; blaster is a weapon. Forms are 20 s timers, so a maker cannot build a level around one. No suit that adds a new traversal verb to terrain (burrow, cling, freeze water, ride wires). |
| Enemies (combat) | `parts/enemies*.js` (24 base), `franchises/*/enemies.js` (15 files, ~7k lines) | 24 base + franchise sets | Mostly notice-and-chase (PLAN3 1.5). `enemies_base.js` has hp, resist/weak multipliers, freeze, stomp. No shared guard / armour / weak-point / poise vocabulary (grep: `poise` 0 files, `armor` 1, `stagger` 3), no telegraph standard, no squad roles. |
| Bosses | `enemies_more.js`, `franchises/*/bosses.js`, `waves.js` lists | 9 bosses + 10 mini-bosses listed; 44 boss-tagged defs | Base boss phase = hits taken (`maxHp - hp`) widening a projectile fan. Each franchise boss is hand-coded; no reusable attack modules, no maker-facing boss builder, arenas do not participate. |

### A.2 Where weapons are samey (examples)

- `realm` has 39 weapons; `practice_sword`, `short_sword`, `longsword`, `scimitar`, `falchion`, `emberbrand`, `frostfang`, `stormcaller`, `hand_and_half`, `mace`, `morning_star`, `spear`, `hatchet` are the same cone-combo with different numbers (3 of them add an element).
- Every franchise ships the same trio: a 3-step sword, a single-shot popper, an auto squirter. `tide_cork_popper` = `carni_cork_popgun` = `star_pip_blaster` = `stomp_corps_blaster` in function.
- Shields x10, gliders x6, grapples x4, jetpacks x2 are true reskins (same `tool` branch, different `fuel`/`glideFall`).
- The interesting ones (`tide_harpoon_grapple`, `volt_rail_lance`, `gloom_spook_vac`, `champ_tennis_racket`, `fold_stamp_hammer`, `star_tether_gun`) are each a private `onUse`; their ideas cannot be reused by other weapons or tweaked by makers.

### A.3 Root causes

1. `defineWeapon` has two real templates (combo cone, fire projectile) and an escape hatch (`onUse`). Variety was added as records, not as verbs.
2. One attack button and no weapon resource means there is nothing to decide mid-fight.
3. Enemies do not ask questions that different weapons answer (no guard to break, no weak point to snipe, no armour to launch).
4. Systems are islands: style does not feed combat, fusion ignores weapons, mods ignore spells, elements and fusion use different element lists.

---

## B0. Combat core upgrades (shared foundation, P1)

Owner: `src/systems/combat.js`, `loadout.js`, `weapons.js`, `projectileKit.js`, `parts/enemies_base.js`.

### B0.1 Inputs

| Input | Meaning | Notes |
|---|---|---|
| Attack (tap) | Primary verb | string step, shot |
| Attack (hold, release) | Charge verb | per family; shows a 3-pip ring at the hand |
| Special (aim button / RMB / second key) | Secondary verb | per family: parry, tether, place, alt-fire. Replaces today's "aim = block only" |
| Attack in air | Air verb | per family; refreshes once per jump |
| Attack out of run/roll/dive | Dash verb | per family |
| Move direction + Attack | Directional variants | only for families that list them |
| Swap (wheel / Q) during a hit window | Swap strike | the incoming weapon performs its entry move; feeds style variety |

Both control modes (two-hand keyboard, keyboard+mouse) must reach all of these: Special defaults to RMB or `K`. Depends on Wave 1 Controls (`src/input/*`).

### B0.2 Hit shapes (replace the single cone)

`meleeArc` stays; add `combat.sweep(shape, opts)` with shapes `arc` (cone), `line` (thrust capsule), `ring` (360), `slam` (disc at a ground point), `rise` (vertical capsule, launches), `cleave` (wide flat box), `trail` (follows the weapon tip between frames, for flails and spins). Each combo step names its shape.

### B0.3 Hit properties (one vocabulary for every source)

`hit = { damage, kind, element, knock, launch (m/s up), pull, stagger (poise damage), guardBreak (0-3), pierceArmor, weakMul, mark, status:{id,t}, source:{weapon|spell|suit|mod, id} }`

### B0.4 Enemy defence vocabulary (so weapons answer different questions)

| Trait | Rule | Countered by |
|---|---|---|
| Guard (front arc 120 deg) | hits from the front clang, no damage | `guardBreak` >= guard level, hits from behind, parry, launch from below, explosions |
| Armour plates (N) | each plate absorbs one hit, then pops off | blunt/charge hits remove 2, `pierceArmor` ignores |
| Weak point (tagged node on the rig) | x3 damage, pops armour | precise projectiles, thrust line, stomps when on top |
| Poise (0-10) | stagger accumulates; at 0 the enemy is stunned 1.5 s and takes x1.5 | heavy hits, parry (full break), status combos |
| Airborne | launched enemies cannot attack or guard | launchers, wind, bounce mod |
| Shell / spikes | stomp-unsafe on top or sides | ranged, flips, element |
| Ghostly | physical x0.35 (exists) | magic, light |

All are props on any enemy (`guard`, `armor`, `poise`, `weak:[...]`) so makers can toughen a basic enemy without a new type. Defaults are 0: existing enemies are unchanged.

### B0.5 Telegraph standard

Every enemy attack has three beats with fixed feedback: **wind-up** (white flash on the attacking limb + rising chirp, >= 0.35 s), **commit** (colour by counter: yellow rim = parryable, red rim = must dodge, blue rim = stompable now), **recover** (>= 0.4 s where poise damage is doubled). A level setting `combatPace: gentle|normal|sharp` scales wind-ups (1.4 / 1 / 0.75).

### B0.6 Soft target and camera

No hard lock-on by default. `combat.softTarget()` picks the enemy nearest the stick/camera direction within 9 m and tints its ground ring; melee lunges curve up to 25 deg toward it. Optional hold-to-focus on its own key frames player + target using the Wave 1 camera's `cameraHint`.

### B0.7 Loadout events (unblocks mods, style, rules)

`ctx.events`: `weaponSwing {weapon, step, shape, heavy}`, `weaponShot {weapon, proj, charge}`, `weaponHit {weapon, entity, hit}`, `parry {weapon, source}`, `weaponSwap {from, to}`, `chargeFull`. Rules (Wave 1 `src/logic`) get triggers `onParry`, `onDefeatWith {family|element}`, `onStyleRank`.

### B0.8 Juice rules

Hitstop scales with `stagger` (0.03-0.09 s); launches get a 2-frame zoom punch; parry freezes 0.12 s with a ring flash and a bell; kills by a finisher pop coins outward in the hit direction; every family has its own swing whoosh pitch band so the ear can tell them apart. Weak-point hits show a star spark and a higher ping.

---

## B1. Weapon families: 16 families, each a different verb

Rule: **the family decides what your hands do; the individual weapon decides how that verb is bent.** Every weapon record gains `family`, `archetype`, `traits[]`. A lint test (D.3) fails the build if two weapons share `(archetype, traits, element)`.

### B1.1 Family table

| # | Family | Tap | Hold | Special | Air / Dash | Resource | Platforming use |
|---|---|---|---|---|---|---|---|
| 1 | **Blades** | 3-5 step string with a branch: pause one beat after step 2 for the alt finisher | Rising cut (launch 7 m/s) | Deflect: 0.18 s reflect window on projectiles only | Air: 3-hit hover string (each hit holds height) / Dash: run-through slash | Edge: hitting on the blade's glint (last 0.08 s of each step) makes the next step x1.5 | Hover string crosses small gaps over enemies |
| 2 | **Greats** (two-handers) | Slow cleave, super armour during commit | 3 charge tiers; tier 3 = slam with 3 m shock ring that breaks cracked blocks and flips shells | Shoulder check: short armoured dash, guardBreak 2 | Air: plunging slam (pound) / Dash: dragging uppercut | none; movement x0.85 | Breaks terrain, presses heavy switches, slam-jump (+30% jump if you jump on the shock frame) |
| 3 | **Twins** (daggers, claws) | 4-6 fast hits, low stagger | Dash-through: pass 4 m through the target, backstab x2 from behind | Sidestep: 0.25 s i-frame hop, next hit is a crit | Air: dive-kick that bounces off the enemy (chainable) / Dash: slide cut | Flurry: each hit within 1 s adds +6% swing speed (max 10) | Dive-kick bounce chains over pits |
| 4 | **Polearms** | Long thrust `line` 3.2 m | Sweep `ring` that keeps a 2.5 m bubble (pushes, no damage to guards) | Brace: plant the butt; charging enemies impale and are stunned | Air: downward pogo thrust, bounces on enemies and spikes / Dash: pole vault (jump height x1.6, uses run speed) | none | Pole vault and spike pogo are traversal tools |
| 5 | **Flails** (chains, anchors) | Whirl overhead `trail` hit that grows each rotation | Throw the head 6 m; it stays where it lands | Tether: head latches an enemy/crate; swing it as a wrecking ball, release to throw | Air: latch an anchor point and swing / Dash: clothesline | Momentum: rotation speed = damage | Swing from anchor rings; drag crates |
| 6 | **Bats** (rackets, clubs, mallets) | Swing that turns anything it touches into a projectile (enemy shots, balls, small enemies, bombs) | Charged launch: angle set by how long you hold (low drive -> high lob), preview arc | Bunt: soft tap that sets an object in place for a follow-up | Air: spike downward / Dash: sliding swing | Sweet spot: release within 0.1 s of full = "crack" x2 speed | Launch balls at far switches; bat yourself off a bounce pad for extra height |
| 7 | **Shields** | Bash (guardBreak 1) | Shield surf: hold while on a slope or after a dash to ride it; steer, jump, grind rails | Guard; first 0.15 s = parry (full poise break, reflects, +20 mana) | Air: drop guard (land on shield, bounce off enemies/spikes) / Dash: ram | Guard meter 3 pips; a broken guard stuns you 1 s | Surf slopes, cross spike floors, block wind and flame jets |
| 8 | **Bows** | Quick shot | Draw 3 tiers with arc preview; tier 3 pierces and pins | Arrow type cycle (2-3 per bow): rope arrow (makes a 6 m tightrope between two wood surfaces), peg arrow (a 1-step foothold for 8 s), plain | Air: slow-fall while drawn (0.6 s) / Dash: slide shot | Quiver 12, refills from stuck arrows you walk over | Rope and peg arrows build routes |
| 9 | **Returners** (boomerangs, discs, chakrams) | Throw; returns; catch for a style bonus and instant re-throw | Paint up to 4 targets/points; the throw visits them in order | Recall: yank it straight back, hitting along the way | Air: stand on a thrown disc for one hop (0.4 s platform) / Dash: skim throw along the ground | 1-2 discs out | Hits switches round corners, fetches pickups, disc-hop |
| 10 | **Blasters** (clip guns) | Shot | Overcharge: dumps the clip into one shot | Active reload: press again in the marked window for +25% next clip; miss = jam 0.6 s | Air: recoil hop from Overcharge (rocket-jump lite, 3 m) / Dash: slide and fan | Clip + heat | Recoil hop; precise switch shooting |
| 11 | **Streams** (hoses, sprayers, beams) | Continuous stream; pushes, soaks, paints, lights or freezes surfaces | Pressure builds 2 s for a burst | Nozzle swap: cone / jet | Air: aim down to hover (stream thrust, tank-limited) / Dash: trail behind you | Tank 4 s, refills in water or 1.5 s rest | Hover-jet, grow vines, fill basins (water core), freeze paths, spin water wheels |
| 12 | **Lobbers** (mortars, bombs, kegs) | Lob on a preview arc | Cook the fuse; longer hold = bigger blast, shorter arc | Sticky + remote: up to 3 charges, Special detonates | Air: drop straight down / Dash: roll a bomb along the ground | 6 shells | Area denial puddles (see B7 surfaces), blast-jump, remote switches |
| 13 | **Trappers** (nets, bolas, glue, mines, turrets) | Throw/place a device | Aimed long throw | Trigger / pick up all placed devices | Air: place a mid-air snare that holds 2 s / Dash: lay a line of 3 | 3 devices out | Glue makes wall footholds; nets hold moving enemies as platforms |
| 14 | **Staves** (wands, rods) | Element bolt, costs no mana | Channel: beam/zone of the staff's school while held, drains mana 12/s | Attune: the next spell cast is free but takes the staff's element; also the weapon half of Imbue fusion (B4) | Air: hover while channelling / Dash: blink-step 2 m | Mana | Channel zones light, freeze, lift |
| 15 | **Fists** (gauntlets, gloves, claws) | Jab string that steps in | Uppercut: launches you and the target (acts as a second jump) | Grab: pick up a staggered or small enemy; throw or pile-drive | Air: grab-slam / Dash: rocket punch that carries you 5 m | Combo heat: 3rd consecutive finisher is an area burst | Uppercut height, enemy-as-ammo |
| 16 | **Instruments** | Note on the level beat (music core BPM): on-beat = full effect | Sustain an aura (speed, shield pip, mana) for you and pals | Call-and-response: enemy attacks on-beat can be "answered" (parry by rhythm) | Air: note pulse that stalls your fall / Dash: marching step | Groove 0-4, rises on-beat, drops off-beat | Activates beat blocks, wakes sleeping mechanisms, leads pals |

Back gear (jetpacks, gliders, skates, boots: 20-odd records) stays outside families as **Rigs**: one small movement modifier each, never a transformation (those are suits, B8). Non-combat toys (camera, whistle, putter) become **Gadgets** and leave the weapon wheel for a gadget slot so they stop diluting the weapon list.

### B1.2 Archetypes (three or four per family: differences of kind inside a family)

| Family | Archetypes |
|---|---|
| Blades | Quickblade (5-step, Edge window wider) / Longblade (3-step, each step a different shape: arc, line, rise) / Curveblade (strings curve round guards: hits from the side) / Echo blade (finisher sends a ground wave 6 m) |
| Greats | Maul (shock ring) / Cleaver (cuts ropes, vines, cloth; tier 3 is a spinning hold) / Pillar (plant it: becomes a 2 m post you can stand on, recall with Special) |
| Twins | Fangs (bleed marks; 5 marks pop) / Hooks (dash-through pulls the target along) / Fans (Sidestep throws 3 blades) |
| Polearms | Pike (longest, brace specialist) / Glaive (sweep hits twice) / Vaulter (vault x2, pogo x1.3, weak hits) / Trident (throwable, pins, swim thrust underwater) |
| Flails | Ball-and-chain (wrecking) / Anchor (thrown head is a climbable chain for 6 s) / Lash (long whip; cracks at the tip for x2, grabs pickups) |
| Bats | Slugger (distance) / Racket (precise returns; reflects aim where you look) / Mallet (bunt squashes enemies flat into platforms for 4 s) / Stick (dribble a ball/puck while running) |
| Shields | Buckler (parry window 0.22 s, small arc) / Tower (plantable wall, no surf) / Mirror (reflects beams; solves light puzzles) / Disc shield (throwable, ricochets 3) |
| Bows | Longbow (tier-3 snipe, weak-point x4) / Shortbow (move at full speed, 2-arrow fan) / Crossbow (pre-loaded, shoots pegs and rope by default) |
| Returners | Boomerang (wide curve) / Chakram (bounces surfaces, 5 ricochets) / Yo-disc (stays out on a string: orbit it around you while Special is held) |
| Blasters | Popper (semi-auto) / Scatter (pellets, strong recoil hop) / Coilgun (pierce line, long charge) / Repeater (auto, heat) |
| Streams | Hose (push + soak) / Torch (ignite, melt) / Froster (freeze surface) / Painter (paint surfaces: slick, sticky or bouncy paint) |
| Lobbers | Mortar (high arc) / Keg (rolls, big) / Cluster (splits at apex) / Seed pod (grows a thing where it lands: bounce flower, vine pillar) |
| Trappers | Net / Bola (links two targets) / Glue (surface) / Deployable (mini turret, decoy, spring) |
| Staves | Rod (channel beam) / Wand (rapid bolts, Attune cooldown halved) / Censer (channel = moving cloud zone) |
| Fists | Boxers (weave: Special is a duck-counter) / Grapplers (grab range 3 m, spin-throw) / Pistons (rocket punch charge, blast-jump) |
| Instruments | Drum (ring pulses) / Horn (cone push, wakes/scares) / Strings (targets one creature: charm or stun) / Bell (parry-by-rhythm specialist) |

Target: **16 families, 54 archetypes**.

### B1.3 Signature traits (the per-weapon twist)

Each franchise weapon picks 1 trait (2 at high rarity). 36 traits, grouped:

| Group | Traits |
|---|---|
| On hit | Marking (marked enemies take the next hit from any source x2), Chilling, Kindling, Soaking, Jolting, Gust (launch +3), Gilded (finisher kills drop +2 coins), Sapping (hit returns 4 mana) |
| On kill | Chain-reaction (dead enemy pops for 1.5 m), Momentum (kill resets dash/air verb), Harvest (drops a heart every 8 kills) |
| Movement | Featherstep (air verb can be used twice), Skater (no slow while charging), Springheel (jump-cancel any step), Anchored (cannot be knocked back while attacking) |
| Shape | Wide (+35 deg), Reach (+25%), Twin (hits twice at 60%), Returning (thrown heads/arrows come back), Splitting, Ricochet (+2 bounces), Burrowing (shots travel through ground and pop up) |
| Rules | Glass (x2 damage, breaks guard meter on being hit), Patient (first hit after 2 s idle x3), Rhythm (on-beat hits x1.5), Tall order (x2 vs airborne), Giant-killer (x2 vs armour/poise), Crowd-pleaser (style gains x1.5) |
| World | Lumber (cuts vines/ropes/wood), Miner (breaks cracked stone), Key (opens a lock type: maker picks), Conductor (carries current between two metal things it touches), Wet-work (works at full speed underwater), Lantern (lights dark areas) |

### B1.4 Re-homing the existing 261

No record is deleted (levels reference ids). Each is assigned `family/archetype/traits` in its gear file. Estimated spread: Blades 34, Greats 16, Twins 9, Polearms 12, Flails 9, Bats 14, Shields 10, Bows 9, Returners 9, Blasters 24, Streams 18, Lobbers 14, Trappers 12, Staves 10, Fists 6, Instruments 7, Rigs 22, Gadgets 26. The 87 stat-only weapons get their difference from archetype + trait (for example `realm_scimitar` -> Curveblade/Wide, `realm_falchion` -> Longblade/Giant-killer, `realm_rapier` -> Quickblade/Patient, `tide_cork_popper` -> Popper/Ricochet, `star_pip_blaster` -> Popper/Jolting with a low-gravity arc). The 79 `onUse` one-offs are ported onto family verbs where one fits and kept as `onUse` where truly unique. New weapons to reach the v3 "triple" goal fill thin families first (Fists, Twins, Instruments, Returners, Flails): **+90 new, about 350 combat weapons total, all lint-distinct**.

### B1.5 Maker props (gear pickups and level settings)

| Where | Prop | Values |
|---|---|---|
| `gear_<id>` pickup | `tier` | stock / tuned / prime / fabled (B2) |
| | `traits` | override list (max 2) |
| | `mods` | pre-fitted mod ids |
| | `locked` | player cannot drop or swap it (tutorial and puzzle levels) |
| | `respawn` | seconds, 0 = once |
| Level settings | `loadoutSlots` | 1-4 hand slots |
| | `families` | allow-list (a "bows only" level) |
| | `startLoadout` | exists; gains tier/mods |
| | `combatPace` | gentle / normal / sharp |
| | `friendlyFire`, `ammoMode` | off/on; normal / infinite / scarce |
| Rules | triggers | `onDefeatWith`, `onParry`, `onWeaponEquipped`, `onAmmoEmpty` |
| | actions | `giveGear`, `takeGear`, `lockGear`, `setTier` |

---

## B2. Rarity, upgrade paths, mastery (P1 rarity + ranks, P2 mastery)

### B2.1 Tiers (a tier adds options, never just damage)

| Tier | Colour | Traits | Mod slots | Other |
|---|---|---|---|---|
| Stock | white | 1 | 1 | base verbs |
| Tuned | green | 1 | 2 | +1 upgrade rank available |
| Prime | blue | 2 | 2 | unlocks the archetype's 4th verb variant (listed per archetype) |
| Fabled | gold | 2 | 3 | a unique named rule (one per fabled weapon, 32 total; for example "Last Word": the 6th shot of a clip always ricochets to the nearest weak point) |

Damage scaling across tiers is capped at +25% so skill and verbs matter more than colour.

### B2.2 Upgrade ranks (Tinker Bench, existing `mods.js` bench part)

Three ranks per weapon; each rank is a **choice of two** perks from its family's tree, re-pickable at the bench. Costs use satchel/making materials (`satchel.js`, `making.js`) plus sparks.

| Family | Rank 1 (A / B) | Rank 2 (A / B) | Rank 3 (A / B) |
|---|---|---|---|
| Blades | +1 string step / wider Edge window | Launcher finisher / Ground-wave finisher | Deflect returns shots homing / Air string +1 hover |
| Greats | Faster tier 1 / Bigger ring | Shock ring flips shells / Slam-jump +50% | Tier 3 leaves a cracked-ground zone / Shoulder check breaks guard 3 |
| Twins | Flurry cap 14 / Flurry decays slower | Dash-through chains to 2nd target / Sidestep leaves a decoy | Dive-kick bounce +25% / Backstab x3 |
| Polearms | Reach +20% / Brace reflects | Vault carries momentum / Pogo damages armour | Sweep pulls in / Thrust pierces all |
| Flails | Longer chain / Faster spin-up | Tether two targets / Thrown head explodes on recall | Swing release +40% speed / Wrecking-ball hits shock-ring |
| Bats | Bigger sweet spot / Bunt freezes target mid-air 1 s | Launched objects pierce / Launched objects split in 3 | Crack hits ricochet / Batted enemies explode |
| Shields | Parry window +0.05 / Guard meter +1 | Surf speed +20% / Surf spins hit | Parry fires a shock cone / Planted shield is a bounce pad |
| Bows | Faster draw / +6 quiver | Rope arrows longer (9 m) / Peg arrows last 16 s | Tier 3 splits behind target / Pinned enemies are platforms |
| Returners | +1 painted target / Faster flight | Recall drags enemies / Catch gives a free dash | Second disc / Disc-hop twice |
| Blasters | Bigger clip / Wider reload window | Overcharge pierces / Recoil hop +2 m | Perfect reload = elemental clip / Heat vents as a ring |
| Streams | Tank +2 s / Faster refill | Hover costs half / Burst knocks down | Stream chains between wet targets / Surfaces last x2 |
| Lobbers | +3 shells / Faster cook | 4 stickies / Blast-jump +30% | Cluster of 5 / Puddle x2 size |
| Trappers | 4 devices / Faster arm | Devices re-arm once / Linked traps trigger together | Trapped enemies carriable / Devices follow a path |
| Staves | Channel costs -25% / Bolt speed | Attune holds 2 casts / Channel while moving full speed | Zone lingers 3 s / Bolt forks |
| Fists | Step-in range / Throw speed | Uppercut height +25% / Grab armoured enemies | Pile-driver ring / Rocket punch steers |
| Instruments | Wider on-beat window / Groove cap 5 | Aura reaches pals at 12 m / Answer stuns | Full Groove = free spell / Notes ricochet |

### B2.3 Mastery (P2)

Per family, earned by doing the family's verb well (parries, sweet spots, catches), tracked in the Game layer save (`src/game`). Five levels; each unlocks a **technique** (a new input, not a stat): for example Blades 3 = "Riposte" (attack within 0.3 s of a Deflect is a guaranteed Edge hit); Returners 4 = "Juggle catch" (catching in the air refunds the air jump). 16 families x 5 = 80 techniques, P2 for the first 3 levels, P3 for 4-5. Makers can set `mastery: fixed N | earned | off` per game.

---

## B3. Spells: schools, card types, deck building

### B3.1 Eight schools (shared with elements B7 and fusion B4: one vocabulary)

| School | Element | Identity | Resonance (3+ cards of the school in the deck) |
|---|---|---|---|
| Ember | fire | damage over time, light, melting | burning enemies drop mana motes |
| Rime | ice | freezing things into terrain, slides | frozen enemies last x2 and can be carried |
| Tempest | shock + wind | chains, launches, speed | every 5th cast is free |
| Tide | water | pushing, soaking, floating water | casts while wet or swimming cost half |
| Grove | earth + nature | growing terrain, roots, walls | grown things last x2 |
| Dawn | light | healing, reveal, wards | parry/perfect dodge restores 15 mana |
| Dusk | shadow | blinks, swaps, tricks, fear | first hit after a blink crits |
| Clockwork | time + gravity | slow, rewind, weight | cooldowns tick 25% faster in the air |

Every spell record gains `school`, `type`, `aspects:[...]` (declared, replacing the regex in `fusion.js`).

### B3.2 Card types (what the card does to the game state)

| Type | Rule | Example use |
|---|---|---|
| Bolt | projectile or beam at the aim point | damage, switches |
| Zone | persistent area 4-10 s (uses surfaces, B7) | area denial, hazards turned on enemies |
| Ward | defensive state on you or a target | shields, reflect, anti-element |
| Move | changes your position or movement for a moment | blink, leap, glide, swap |
| Shape | makes or changes terrain for 6-15 s | bridges, walls, steps, frozen water |
| Summon | a helper with its own simple rule | decoy, carrier, turret |
| Charm | buff/debuff on a creature | shrink, slow, befriend, mark |
| Trick | rule-bender | copy last card, refund, redraw |

### B3.3 Two play modes (maker picks per level/game: `spellMode`)

| Mode | How it plays | For |
|---|---|---|
| **Bar** (today, kept) | up to 5 fixed cards, mana + cooldowns | action platforming, young players |
| **Deck** (new, P1) | build 8-12 cards at a Deck Table; **hand of 4** on keys 1-4; casting discards the card and draws the next after 0.6 s; empty deck reshuffles (1.5 s shuffle, no casting). Mana still gates cost. Cards may appear up to 2x. | RPG and challenge games; makes order, cycling and Trick cards matter |

Deck mode extras: **Keep** (hold a hand key 0.4 s to pin a card; a pinned card is not discarded but costs +50%), **Opening hand** (maker or player marks 1 card as always drawn first), deck size and hand size are level props.

### B3.4 Card growth

| Step | Rule |
|---|---|
| Lv 1 -> 2 -> 3 | duplicates level up as now, but each level adds a **listed rule change** (see B3.6), not only numbers |
| Twist (at Lv 3) | choose 1 of 2 named variants; can be re-chosen at a Deck Table |
| Overcast | hold the cast key: at 1.0 s spend x2 mana for the Overcast version (bigger shape or second effect). Shown as a second ring. |
| Foil cards (P2) | rare pickup variant with a fixed extra trait (Echoing: casts twice at 60%; Thrifty: -30% cost; Lingering: zones/shapes +50% time) |

### B3.5 De-duplicating the existing 135

Keep every id. Give each cluster member a different **rule**, so franchise versions stop being recolours:

| Cluster | Members become |
|---|---|
| Blink x6 | `blink` straight 9 m / `realm_blink` to the aim point if in sight / `gloom_blink` behind the soft target / `gloom_swap_places` swap with target or prop / `dune_mirage_step` leaves a decoy that enemies chase / `carni_sawdust_step` short hop leaving a blinding cloud / `gloom_veil_step` passes thin walls (< 1.2 m) |
| Shields x5 | bubble absorbs 2 hits / `star_shield_bubble` reflects shots / `crumb_toast_shield` orbiting slices that each block one hit and can be thrown / `stomp_force_field` planted dome for pals and you / `frost_aurora_veil` anti-projectile curtain wall |
| Meteors x5 | `star_rain` scatter over an area / `star_meteor_call` one aimed rock that leaves a standable boulder / `realm_meteor_rain` walks forward in a line / `crumb_cookie_meteor` bounces 3 times / `stomp_airstrike` delayed strafing line with markers |
| Summons x6 | sprite shoots / familiar fetches pickups / spirit ally possesses an enemy / beast call is rideable for 8 s / snow golem is a slow wall that throws / wind-up call is a walking bomb-toy |
| Slow time x4 | world slow / bubble of slow at the aim point / `dune_hourglass` rewinds your own position 3 s / `champ_time_out` freezes enemies only, you cannot attack |
| Quake x3 | ring shock / line fissure that leaves a gap for 5 s / raises a stone step under you |
| Others (fireball, ice bolt, chain, heal, levitate, gust, thunderclap pairs) | base = plain; franchise copy takes its school's secondary rule (for example `realm_fireball` splits on walls, `realm_ice_bolt` freezes water it crosses into a walkway) |

### B3.6 New spells: 48 (6 per school), chosen for traversal value

| School | New spells (type; rule; Lv3 twist A / B) |
|---|---|
| Ember | **Cinder Trail** (Zone; your footsteps burn for 6 s; A: trail explodes at end / B: trail gives you speed) - **Kiln Hand** (Shape; touch sand/soup/slime surface to bake it solid 10 s; A larger / B bouncy crust) - **Flare Lift** (Move; fire a flare at your feet: rocket hop 6 m; A double / B damages) - **Wick** (Charm; mark target, it ignites whatever it touches) - **Sunspot** (Zone; lens of light: lights torches, melts ice in 3 m) - **Backdraft** (Bolt; cone that pulls then blasts) |
| Rime | **Floe** (Shape; ice raft on water that you steer, 12 s) - **Icicle Rungs** (Shape; 5 rungs up a wall = ladder 10 s) - **Glaze** (Zone; ice sheet: you slide fast, enemies slip) - **Snow Globe** (Ward; frozen shell, immune, roll as a ball 3 s) - **Cold Snap** (Charm; freeze one moving platform/mechanism 4 s) - **Hailstone** (Bolt; lobbed block that stays as a 1 m cube 8 s) |
| Tempest | **Updraft** (Zone; 8 m column of rising air 8 s) - **Lightning Rail** (Shape; draw a 10 m arc you can grind once) - **Static Cling** (Charm; next 3 metal things touched are tethered to you) - **Thunderhead** (Summon; cloud that follows the soft target and strikes every 2 s; rideable at Lv3-A) - **Slipstream** (Move; dash line; anything crossing it after gets a speed boost for 5 s) - **Ball Lightning** (Bolt; slow orb, detonate by hitting it) |
| Tide | **Hover Bead** (Shape; a floating water sphere 2 m at the aim point you can swim through, 10 s; depends on water core `water_blob`) - **Riptide** (Zone; current lane that carries anything) - **Bubble Lift** (Move; exists as bubble float: now steerable) - **Tidepool** (Shape; fill a basin/pit with water 12 s) - **Spout** (Move; geyser under you or an enemy) - **Brine Mirror** (Ward; puddle clone absorbs the next hit and splashes) |
| Grove | **Beanstalk** (Shape; climbable vine 8 m from soil) - **Lilypad Hop** (Shape; 3 pads on water or air-thin mist for 8 s) - **Bramble Fence** (Zone; thorn wall, enemies path around) - **Springcap** (Shape; bounce mushroom) - **Burrow** (Move; dive into soft ground, travel 6 m, pop up) - **Pollen Puff** (Charm; enemies sleep, become stompable platforms) |
| Dawn | **Lantern Wisp** (Summon; light source that reveals hidden blocks and scares shades) - **Prism** (Shape; place a prism: splits beams and your Bolts in 3) - **Second Chance** (Ward; next fall into a pit returns you to the last ground) - **Halo Step** (Shape; 3 light discs appear under your next 3 air jumps) - **Radiant Brand** (Charm; marked enemy takes x2 and heals you on defeat) - **Daybreak** (Zone; dispels curses, fog, darkness in 8 m) |
| Dusk | **Shade Door** (Shape; place 2 doors (cast twice) linked for 15 s) - **Puppet String** (Charm; steer one small enemy with your movement keys for 5 s) - **Umbral Hand** (Bolt; grabs a far pickup/lever) - **Pocket** (Trick; store one carried object or projectile, release on recast) - **Gloomcloak** (Ward; unseen by sentries and clockwork eyes 5 s; ends on attack) - **Trade** (Trick; swap this card with the top of the deck, refund half) |
| Clockwork | **Rewind Mark** (Move; drop a mark, recast to return to it with the height/velocity you had) - **Heavy / Light** (Charm; toggle a target's weight: light things float up, heavy things sink and press plates) - **Pause Frame** (Charm; freeze one projectile/enemy mid-air as a platform 4 s) - **Encore** (Trick; recast the previous card at half cost) - **Orbit** (Ward; nearby loose objects orbit you and block shots, release to fling) - **Metronome** (Zone; inside it everything moves on the beat grid: enemies step in time) |

Target: **183 spells, about 120 distinct rules**, 8 schools x (6+ types).

### B3.7 Maker props and hooks

Spell pickup props: `level`, `foil`, `twist`. Level settings: `spellMode`, `deckSize`, `handSize`, `manaMax`, `manaRegen`, `schools` allow-list, `startDeck`. New part **Deck Table** (edit deck, pick twists) and **Mana Font** (refill zone). Rules: triggers `onSpellCast {school|id}`, `onDeckShuffle`, `onManaEmpty`; actions `giveCard`, `takeCard`, `setMana`, `lockCard`. Shape spells create temporary parts through `ctx.spawn` with a lifetime ring so the player can see time left.

---

## B4. Fusion: fill the matrix and widen what can fuse

| Change | Detail | P |
|---|---|---|
| Declared aspects | `aspects` on every spell/weapon/suit; regex kept only as fallback with a console warning | P1 |
| Always available | fusion is a core system with level setting `fusion: off/on/discovered-only`; the tome part becomes the recipe book UI | P1 |
| Pair coverage | 29 -> **72 pair recipes**; each of the 8 element aspects gets at least 8 partners, utility aspects (blink, summon, heal, shield, time, gravity, nature) at least 4; treasure and arcane stay thin until P2 (table below adds 43) | P1 |
| Imbue (weapon x spell) | cast while holding Special with a weapon out: the spell is absorbed; the next 6 hits / 1 clip / 5 s of stream carry a family-specific version (16 families x 8 schools resolved by rule: Blades = wave on finisher, Bows = arrow leaves the spell's Zone where it lands, Shields = parry releases the spell, Bats = batted object carries it, Returners = disc drops the Zone at each painted point, etc.) | P1 |
| Terrain fusion | spells react with surfaces and water (B7): Ember + water body = steam lift column, Rime + water = ice floor, Tempest + water = charged pool, Grove + water = lily bridge | P1 (via elements) |
| Suit fusion | a suit's element counts as a held aspect: any single cast fuses with it at 50% strength (Ember suit + Gust = fire tornado) | P2 |
| Grand fusions | three different aspects within 2.5 s: 12 named set-pieces, once per 30 s | P2 |
| Pal fusion | a pal's element fuses with your cast if the pal is within 6 m | P3 |

New pair recipes (43):

| Pair | Name | Effect |
|---|---|---|
| fire+light | Sunflare | blinding flash; all burning things burst |
| fire+shadow | Black Flame | fire that does not light the area and burns ghosts x3 |
| fire+gravity | Magma Bob | floating lava blob drifts to the aim point, drips |
| fire+time | Slow Burn | fuse zone: detonates after 3 s, x3 |
| fire+summon | Cinder Imp | helper that runs lighting torches and fuses |
| fire+heal | Cauterise | heal 1 and clear all statuses; next hit taken ignites the attacker |
| fire+treasure | Mint | melts nearby coins into one big coin worth x1.5 |
| ice+earth | Permafrost | ground zone: frozen floor you can skate, enemies rooted |
| ice+light | Prism Ice | ice lens: Bolts through it split in 5 |
| ice+shadow | Black Ice | invisible slick patch; enemies slide off ledges |
| ice+gravity | Hail Cage | orbiting ice ring around you, blocks 5 shots |
| ice+summon | Frost Twin | ice statue of you that draws aggro, shatters for area freeze |
| ice+blink | Shatterstep | blink leaves an ice pillar at the origin (a platform) |
| ice+nature | Winter Bloom | frozen flowers: step = 1 bounce each |
| shock+light | Signal Flare | reveals map area, stuns flyers |
| shock+shadow | Blackout | disables lights, lasers, sentry eyes 6 s |
| shock+gravity | Maglev | you hover 0.5 m over metal, fast |
| shock+time | Stutter | enemies in 6 m move in 0.5 s freeze-frames |
| shock+summon | Spark Sprite | rides wires, powers the next machine on the line |
| shock+blink | Arc Leap | chain-blink through up to 4 enemies |
| shock+nature | Live Vine | conductive vine between two points (powers things, climbable) |
| water+light | Rainbow Bridge | walkable arc 10 m for 8 s |
| water+shadow | Ink Tide | floor of ink: you swim in it flat (fits Umbra suit) |
| water+gravity | Sky Pool | lifts a 3 m water sphere into the air (water core) |
| water+time | Still Water | water surface becomes solid 6 s |
| water+heal | Spring | healing puddle; pals revive |
| water+summon | Tide Pal | water blob that carries you across hazards once |
| wind+earth | Dust Wall | moving sand wall blocks sight and shots |
| wind+light | Kite Light | glowing kite platform that rises while you stand on it |
| wind+shadow | Whisper | enemies turn to face the aim point (distraction) |
| wind+gravity | Lift Shaft | strong updraft 12 m |
| wind+nature | Seed Storm | plants bounce flowers at 5 random valid spots in 8 m |
| wind+summon | Courier | bird carries the nearest pickup or carried item to you |
| wind+blink | Tailwind Step | blink + keep x1.5 speed for 4 s |
| earth+light | Sundial | stone pillar; its shadow is solid to shade-walkers, light side heals |
| earth+nature | Root Bridge | stone-and-root arch between two points within 10 m |
| earth+summon | Clay Pal | carriable golem that holds down switches |
| earth+shield | Bulwark | ring of 4 stone slabs, standable |
| light+summon | Guide Star | star that flies the intended route to the next objective |
| shadow+summon | Shade Twin | shadow copy repeats your last 3 s of actions |
| shadow+time | Deja Vu | rewinds all enemies 3 s, not you |
| gravity+time | Hang Time | next jump's apex is held 1.2 s |
| nature+heal | Orchard | grows a tree that drops 3 hearts over 10 s |

Grand fusions (12, names only at this stage, each a one-screen set-piece with a maker-triggerable rule action `castGrand`): Supercell, Tidal Forge, Glass Garden, Eclipse Engine, Avalanche Choir, Aurora Road, Clockwork Garden, Black Sun, Storm Orchard, Star Foundry, Mirror Sea, Long Night.

Juice: fusing shows both aspect glyphs colliding at the hand, a 0.1 s hold, then the name on a ribbon; first discovery plays the card as now. Rule trigger `onFusion {id}` lets makers gate doors on discoveries.

---

## B5. Weapon mods: slots, verb mods, sets

Changes: mods hook the new loadout events (B0.7) instead of heuristics (P1). Three slot kinds so builds have structure:

| Slot | What it changes | Existing mods that move here |
|---|---|---|
| **Core** (1) | how the weapon delivers: shape, count, flight | splitter, bouncer, featherweight, heavy_head, seeker, needle, echo |
| **Payload** (1) | what a hit carries | frostcoil, emberwick, zapline, popcorn, gale, leech, lucky_spark |
| **Trigger** (1, Fabled or bench-unlocked) | adds a conditional event | new |

New mods (34, total 48):

| Slot | Mod | Rule |
|---|---|---|
| Core | Tether Coil | hits leave a 4 m elastic line to you for 2 s: Special yanks you to the target or it to you (by weight) |
| Core | Orbit Ring | shots circle you (r 2 m) for 3 s before flying; swings leave an orbiting blade |
| Core | Mortar Sight | shots gain a high arc and +50% splash; melee finishers lob a shock |
| Core | Mirror Twin | a ghost copy of the weapon attacks from the opposite side of the target |
| Core | Long Fuse | effects apply 1.5 s later, x1.6, shown as a ticking mark |
| Core | Skipper | shots skip on water and floors like stones (5 skips, +10% each) |
| Core | Rail | shots become hitscan lines with a 0.4 s pre-aim laser |
| Core | Drill | shots/thrusts bore through 1 m of soft terrain and breakables |
| Core | Sawtooth | every third attack is automatically the Hold verb at tier 1 |
| Core | Pinwheel | thrown/returning things spin wide (+60% width, -20% speed) |
| Core | Volley | Hold verb fires 3 at 50% in a fan |
| Core | Rebound | missed shots return once |
| Payload | Tar | leaves a slow surface (B7) |
| Payload | Bubblewrap | 3rd hit bubbles the enemy (floats up, carriable, poppable) |
| Payload | Magnetise | hit enemies pull nearby coins/metal props onto themselves |
| Payload | Shrink Ray | 4 hits shrink a normal enemy for 6 s (stompable, kickable) |
| Payload | Marker | paints the target: pals and turrets focus it; x1.3 from all |
| Payload | Sugarcoat | defeated enemies drop a small speed candy |
| Payload | Root | hits grow a vine on the target: 3 stacks root it 2 s |
| Payload | Soaker | applies wet |
| Payload | Dazzle | applies dazzled (B7) |
| Payload | Hex | applies hexed (B7) |
| Payload | Quake | hits on grounded enemies send a 2 m ring |
| Payload | Tuning Fork | hits on-beat ring nearby beat blocks and add Groove |
| Trigger | On Parry | releases the Payload as a cone |
| Trigger | On Perfect (sweet spot, Edge, active reload) | next attack is free of clip/tank cost and x1.5 |
| Trigger | On Kill | 2 s of +30% move speed (stacks to 3) |
| Trigger | On Airborne | attacks made in the air reset one air jump per target once |
| Trigger | On Low Heart | at 1 heart, Core effect doubles |
| Trigger | On Swap | swap strike carries the previous weapon's Payload |
| Trigger | On Full Mana | spends 30 mana to double the next hit |
| Trigger | On Combo 10 | style combo of 10 fires the Hold verb for free |
| Trigger | On Stomp | stomping an enemy reloads/refills the weapon |
| Trigger | On Catch | catching a returner/disc/batted ball releases a shock ring |

**Sets** (P2): fitting 2+ mods with the same set tag gives a named bonus (8 sets, for example *Stormworks*: zapline + Rail + On Parry = parries call a lightning strike). **Spell mods** (P2): 12 of the Payload/Core mods can be socketed into a card at the Deck Table (1 per card). Maker props: mod pickups (`mod_<id>`), `modSlots` override, rule action `fitMod`.

---

## B6. Style meter: make rank change what you can do

Keep the D-C-B-A-S variety scoring. Add feedback into play (all toggled by level setting `style: off/score/full`; `full` needs no judge part).

| Rank | Perk while held (full mode) |
|---|---|
| D Dashing | mana regen +2/s |
| C Cool | charge times -15% |
| B Bold | 1 **Flourish** pip |
| A Awesome | 2 pips; perfect windows (parry, sweet spot, Edge, reload) +0.04 s |
| S Superstar | 3 pips; weapon trails and footsteps sparkle; kills drop double sparks |

**Flourish** (spend a pip: Attack + Special together): a family-specific finisher, the only way to do the biggest move of each family. 16 finishers, for example Blades "Curtain Call" (dash through every enemy within 6 m in a line), Bats "Out of the Park" (the next batted thing pierces everything and breaks cracked walls), Shields "Encore Guard" (2 s of auto-parry), Bows "Thread the Needle" (one arrow bounces between all weak points in view), Instruments "Crescendo" (all pals and beat mechanisms trigger at once).

New score sources so style rewards the new verbs: parry, sweet spot, Edge hit, catch, swap strike, weak-point hit, guard break, air launch + follow-up, environment kill (surface, crusher, pit), fusion, Imbue release, using 3 families in one combo, using a suit action on an enemy, no-ground chain (stomp/dive-kick/pogo/disc-hop).

Maker tools: `style_gate` (exists) gains `requires: rank | flourish | move list`; **Style Challenge card** on any arena ("reach A using only stomps", "S rank without touching the ground"); rule triggers `onStyleRank {rank}`, `onFlourish {family}`; scorecards (`scorecards.js`) can rank a level by peak style. HUD: the meter sits by the weapon icon; the last 5 move icons scroll so the player sees what counted and what was stale.

---

## B7. Elements: eight elements, statuses, surfaces

Extend `elements.js` to the same 8 as schools: **fire, ice, shock, water, wind, earth, light, shadow** (`magic` stays as neutral). New materials: `stone`, `plant`, `cloth/paper`, `sand`, `glass`, `shade`.

### B7.1 Statuses (9)

| Status | From | Effect | Cleared by |
|---|---|---|---|
| Burning | fire | 0.5/s, spreads, lights things (exists) | water, roll |
| Wet | water | shock chains, ice freezes longer (exists) | fire, time |
| Chilled -> Frozen | ice | slow; second ice hit or wet = frozen block, carriable, slides | fire, time |
| Stunned | shock | no action 1.5 s (exists) | time |
| Lofted | wind | airborne and floaty 2 s, takes x2 launch | landing |
| Rooted / Muddy | earth | cannot move, can attack; flyers grounded | fire, strong hit |
| Dazzled | light | attacks miss-aim 30 deg, sentry eyes blinded, shades revealed | time, shade |
| Hexed | shadow | next hit taken x2; enemy drops guard | light |
| Brittle | fire then ice (or reverse) within 3 s | armour gone, next blunt hit shatters | time |

### B7.2 Surfaces (area denial as a system)

`ctx.elements.surface(pos, r, kind, t)`: decals with a volume, capped at 24 live, merged when overlapping. They affect player, enemies and props alike.

| Surface | Made by | Effect | Reacts |
|---|---|---|---|
| Flame patch | fire on wood/oil/plant | burns | water -> steam cloud (blocks sight, lifts light things); wind -> spreads downwind |
| Puddle | water | wet; slick x0.9 friction | ice -> ice sheet; shock -> charged puddle |
| Ice sheet | ice on water/puddle | low friction; fast slide | fire -> puddle |
| Charged puddle | shock on puddle | stun on entry, 4 s | drains to puddle |
| Oil / Tar | lobbers, mods | slow; flammable | fire -> big flame patch |
| Mud | water on sand/earth | rooted on heavy landing; no run | fire -> baked clay (solid, +0.2 m) |
| Bramble | Grove | hurts walkers, climbable by player with Thornvine suit | fire burns it |
| Glow pool | light | reveals hidden blocks inside it; dispels shade | shadow cancels |
| Shade pool | shadow | hides player from sentries; shade-walk | light cancels |
| Updraft | wind | lifts | fire -> hot updraft x1.5 |
| Paint (slick / sticky / bouncy) | Painter stream | changes friction / wall-cling / bounce | water washes |

Combos to teach (each shown in a "Field Notes" help page and unlockable as discoveries): wet + shock, wet + ice, oil + fire, steam + wind (moves the cloud), burning + wind (spread), frozen + blunt (shatter), lofted + shock (sky chain), rooted + fire, dazzled + shade.

Maker props: any part can take `material`; new **Element Shrine** variants for all 8; surface painter tool in the editor (brush a starting oil/ice/mud patch); rule actions `makeSurface`, `clearSurface`, `infuse`; weather (`weather.js`) feeds surfaces (rain makes puddles and douses, sun dries, wind pushes clouds). Depends on water core for puddle/ice interplay with real water volumes.

---

## B8. Power suits: 24 originals, each transforms movement

### B8.1 Suit rules (differences from today's power-ups)

| Rule | Detail |
|---|---|
| Persistent | a suit lasts until you take a hit (hit removes the suit, not a heart) or swap; makers may set `duration`, `hitsToLose` (1-3 or never), `keepOnCheckpoint` |
| One at a time | picking up another swaps; the old one pops out as a pickup for 6 s (maker toggle `reserveSlot` allows one stored suit, key to swap) |
| Whole-body | costume overlay on the hero rig (`PlayerModel` look layer), own idle, a colour-coded HUD chip showing the Action glyph and any gauge |
| Action button | every suit owns the Action press (`onAction`) and may own hold / air variants |
| Terrain contract | suits name the surface tags they use (`soft`, `metal`, `wire`, `soil`, `shade`, `thin-gap`, `glass`); terrain and parts carry these tags so makers build around them. Depends on terrain core materials. |
| Existing items | `wings`, `boots`, `starshine`, `cape`, `blaster`, `grow` and the 5 timed shape forms stay as **boosts/forms** (short, simple). Suits are the deep tier. Pillbug, Anchor, Bubble and Umbra below supersede the ball, boulder, balloon and ghost forms in new levels. |
| Parts | `suit_<id>` pickup, **Suit Wardrobe** (choose from a maker's list), **Suit Stripper** gate (removes suits: lets makers bound a section) |
| Rules | triggers `onSuitGained/Lost {id}`, `onSuitAction {id}`; actions `giveSuit`, `takeSuit` |

Implementation: extend `registerPowerup` defs with `suit:true, tags, gauge, hold(p,dt,ctx), air(p,ctx), surfaces`; movement changes go through the Wave 1 player state machine (`src/play/player/*`) as extra states rather than tuning multipliers.

### B8.2 The 24

| # | Suit | Movement transformation | Action | Combat use | Limit / weakness | Course idea | P |
|---|---|---|---|---|---|---|---|
| 1 | **Springtail** | Hold crouch to coil (3 tiers: x1.5 / x2.2 / x3 jump height); stomps bounce x1.5; landing from a tier-3 jump re-coils free if you hold jump | Coil-hop: instant tier-1 hop in any direction, also off walls | Tier-3 landing = shock ring | Run speed x0.85; no long jump | tall shafts with timed ledges | P1 |
| 2 | **Gecko** | Run on any wall and under `cling`-tagged ceilings; grip gauge 4 s, refills on ground; jump leaves the wall along the camera direction | Tongue-snap: grab a pickup or small enemy 5 m | Drop from ceiling = stomp | Wet or ice walls give no grip; gauge flashes at 1 s | wall-run galleries over pits | P1 |
| 3 | **Drillmole** | Dive into `soft` ground (sand, soil, snow): move under the surface at run speed, pass under walls/fences, burst up with a 4 m leap | Drill dash: horizontal bore through cracked blocks and `soft` walls | Burst-up launches enemies; undersides of shelled enemies are weak | Cannot enter stone/metal; 6 s air gauge underground | sand mazes with hidden veins of coins | P1 |
| 4 | **Kite** | Hold jump to glide with real lift: gain height in updrafts and from speed dives (pull up after a dive converts speed to height) | Unfurl: one 4 m upward gust per airtime | Dive-bomb pierce | Rain/wet halves lift; no ground attacks | cloud canyon with thermals and wind lanes | P1 |
| 5 | **Anchor** | Heavy: sinks and walks on sea floors at full speed, ignores currents, wind and conveyors; jump x0.7 | Slam: from any height, shock ring, presses heavy switches, breaks cracked floors; hold to stay planted and immovable | Body-block chargers (they bounce off) | Cannot swim up, cannot wall jump; breaks fragile platforms | seabed walks under current lanes; wind tunnels | P1 |
| 6 | **Bubble** | Hold jump to sit in a bubble: drift, slow fall, rise in water, immune to spikes while bubbled (one bounce per spike touch) | Pop: burst jump in the held direction (6 m) and re-blow after 1 s | Pop pushes enemies | Any projectile pops the bubble; wind pushes you x2 | spike corridors and bubble-drift across hazards | P1 |
| 7 | **Ember** | Sprint (after 1.5 s of running) ignites: fire trail, can run across lava/hot coals for 2.5 s, melts ice blocks on touch, lights torches by passing | Flare dash: 5 m fire dash, also in air; chains off each lit torch | Trail is a flame patch surface | Water (rain, puddles, swimming) douses the suit for 4 s | torch relay doors, lava skips | P2 |
| 8 | **Rime** | Water freezes under your feet (2 m disc lasting 5 s): run on water; any slope becomes a fast slide with steering; skating keeps speed round corners | Freeze breath: turns a small enemy or a falling water stream into an ice block/pillar for 6 s | Frozen enemies are platforms and kickable | Fire and lava melt your path; poor traction when stopping | lake crossings with patrols; frozen waterfalls as ladders | P1 |
| 9 | **Sparkplug** | Touch a `wire`/rail/metal cable to become a spark and ride it at 14 m/s in either direction; jump off at any point with the speed | Arc hop: jump from one wire to another within 5 m, or to an enemy (stun) | Riding through enemies shocks them | Wires end at breaks (switch-controlled); water shorts you out | circuit-board levels, powering machines by arriving | P2 |
| 10 | **Lodestone** | Stick to `metal` walls and ceilings and walk on them; polarity gauge red/blue | Flip polarity: attract (pull yourself to metal within 8 m, or pull metal crates to you) / repel (push off metal = big jump, shove metal enemies) | Hurl metal props; disarm metal weapons from knights | Only metal; magnets in the level also pull you | ceiling walks over acid, magnet-launch chains | P2 |
| 11 | **Umbra** | Enter any shadow or `shade` surface as a flat silhouette: slide along floors and up walls inside shade, pass under gates and through grates | Shade dive: leap from one shadow to another within 6 m | Ambush from shade = crit; unseen by sentries | Lit areas eject you; moving lights sweep paths | light-and-dark puzzle halls, moving shadow platforms | P2 |
| 12 | **Foldling** | Paper-thin: slip through `thin-gap` slots, ride any wind lane at wind speed, fall slowly | Fold: plane mode (fast forward glide, shallow sink) or stamp mode (flat on a wall as a poster: hazards pass you) | Paper cut dash, weak | Fire burns the suit away; water makes you heavy for 5 s | letterbox mazes, fan gauntlets | P2 |
| 13 | **Thimble** | Quarter size: fit mouse-holes and pipes, light enough for leaves, bubbles and cobwebs; jump height keeps normal metres (so relatively huge) | Toggle size at a `grow dot` only (maker places), or always if `freeToggle` | Enemies do not notice you; cannot hurt them | One hit from anything; puddles are lakes, breezes are gales | dollhouse interiors inside normal levels | P1 |
| 14 | **Stomper** | Double size: step over 3 m gaps, wade 2 m water, walk through brick walls and small enemies; your landings shake loose blocks | Stamp: quake ring that flips, and collapses `crumble` terrain | Everything small dies on touch | Cannot fit doors < 4 m; fragile floors break under you; slow turn | city-scale stomps with collapsing routes | P2 |
| 15 | **Lasher** | Vine arm: latch any ceiling, pole or `hook` point within 9 m and swing with real pendulum physics; reel in/out | Lash: latch at the aim point; in air it auto-picks the best point ahead | Yank enemies, shields and pickups | Needs something overhead; rope burns in flame | canopy swing-lines with no floor | P1 |
| 16 | **Fizzrocket** | Hold Action to shake up (1 s), release to launch along the aim line for up to 12 m; steer 15 deg; bounce off walls keeps going | Launch (ground or air, one per airtime, refilled by stomp or fizz bottle pickup) | Launch pierces enemies, breaks cracked walls | Overshoot danger; cannot stop mid-flight except by wall | cannon-less cannon courses, wall-bounce shafts | P1 |
| 17 | **Tick-Tock** | Leaves a ghost trail of your last 4 s | Rewind: snap back to where you were 4 s ago, with that velocity; hold Action first to drop an **echo** that replays your last 4 s once (it presses switches, holds plates, can be stomped on) | Echo distracts enemies | 6 s cooldown; no rewind across checkpoints | one-player two-person puzzles, escape-then-return | P2 |
| 18 | **Twinling** | A mirror twin appears across a maker-placed or player-dropped mirror line and copies your moves reflected | Swap places with the twin; hold to drop/move the mirror line | Twin's hits count | If either twin is hit you lose the suit; twin blocked by walls desyncs | symmetric rooms with asymmetric hazards | P3 |
| 19 | **Lilyhop** | Swim x1.6 with dolphin leaps (exit water at speed for a 5 m arc); skip across water surface if running (3 skips); wet hops x1.3 height for 3 s after leaving water | Splash pound: from air into water makes a wave that carries floating things; on land, a long charged leap | Leap stomp | Dry land run x0.9; dries out (bonus ends) | pond-to-pond arcs, floating water blobs (Cosmic-cove style, original) | P1 |
| 20 | **Nimbus** | Slow fall; puff gauge of 3 | Puff: make a small cloud platform under you in mid-air (lasts 4 s, 3 out max, refills on real ground) | Clouds block shots from below; rain puff douses | Wind blows your clouds along; cannot puff under ceilings < 2 m | open-sky gaps where the player builds the route | P1 |
| 21 | **Pillbug** | Roll as a ball with momentum: slopes accelerate you, loops and wall-rides work at speed, bump off bumpers | Curl/uncurl; in air, drop-dash (hold to rev, land to burst) | Rolling at > 8 m/s hurts enemies; shell blocks top hits | Slow acceleration on flats; cannot use weapons while curled | pinball tables, half-pipes, loop tracks | P1 |
| 22 | **Thornvine** | Climb any `plant` or bramble surface freely; walk on bramble unharmed | Sow: on `soil`, grow a vine pillar (up to 6 m, hold to grow) that is climbable; aimed at a wall, grows a vine ladder; max 3 growths | Vines root enemies they grow under | Needs soil (maker places soil patches or allows anywhere); fire burns growths | gardens where the maker hides soil spots | P2 |
| 23 | **Echo Bell** | Passive ping every 3 s outlines hidden blocks and enemies through walls | Ring: 8 m pulse makes `hidden` and `phase` blocks solid for 4 s, shatters `glass`, wakes or stuns | Stuns flyers; breaks armour made of glass/ice | Loud: alerts every sentry in 20 m | invisible-path rooms, glass mazes | P2 |
| 24 | **Orbit** | Personal gravity: Action flips you between floor and ceiling (in open sky you fall up until a surface or 12 m, then flip back) | Flip (once per landing); hold to pick any of 4 wall directions in `gravity room` volumes | Drop on enemies from above/below | Pickups and enemies keep normal gravity; open sky is deadly | ceiling runs, alternating-spike corridors | P2 |

Each franchise also ships 2 suits (PLAN3 3.x): they should be franchise skins of these 24 plus one rule change, not new undercooked suits, until all 24 are solid.

---

## B9. Enemy combat variety (non-clockwork enemies)

### B9.1 Roles (every franchise's combat roster should cover at least 8 of 12)

| Role | Asks the player to | Signature behaviour |
|---|---|---|
| Fodder | keep moving | approaches, single telegraphed swipe |
| Guard | get behind / break guard / parry | front shield, turns slowly (120 deg/s) |
| Lancer | sidestep | long wind-up straight charge, stuck in walls 1.5 s if it misses |
| Lobber | close the distance / bat shots back | arcing bombs with ground markers |
| Sniper | use cover / reflect | 1.2 s laser line then a fast shot |
| Leaper | look up / anti-air | jumps onto the player's position with a shadow marker |
| Swarm | use area verbs | 6-10 weak units, share one hp-bar ring |
| Support | prioritise | shields / heals / buffs others, flees |
| Summoner | interrupt | channels 3 s to add fodder; interrupted by any stagger |
| Tank | manage poise / use heavy verbs | armour plates, slow area slam |
| Trickster | read tells | teleports, fake-outs, steals your held item |
| Hazard-maker | control ground | leaves surfaces (oil, ice, fire) |

### B9.2 Squad director (`director.js` extension, P2)

At most 2 enemies in **commit** at once near the player (others circle or feint), tokens scaled by `combatPace`. Encounters are authored as **Encounter cards**: a `territory` volume + a roster + triggers (lock doors, waves, reward), built on Wave 1 rules. Enemy props added for makers: `role` override, `guard`, `armor`, `poise`, `weak`, `element`, `drops` (loot table), `level` (RPG kit), `aggro: native|never|inZone` (already in `$ai`).

---

## B10. Boss design patterns

### B10.1 Standard structure

Every boss: intro (existing `bossIntro`), 3 phases, each phase = **read** (learn one new attack) -> **answer** (a window where one verb works) -> **punish** (poise broken, weak point open 4-6 s). Phase changes are staged (arena changes, checkpoint if `bossCheckpoints`), never just more bullets. HP bar (`bossBar.js`) shows phase pips and a poise bar.

### B10.2 Twelve reusable patterns

| # | Pattern | Loop | Arena participates by | Best with |
|---|---|---|---|---|
| 1 | **Return to Sender** | boss fires a special shot among normal ones; bat/parry/reflect it back 1-2-3 volleys | pillars for cover break over time | Bats, Shields, Blades |
| 2 | **Climb the Giant** | boss is terrain: limbs are moving platforms (`$motion`), weak points up high | hands slam to make climbable ramps | Gecko, Lasher, Polearms |
| 3 | **Arena Wrecker** | each phase the boss destroys part of the floor; fight on less ground | maker-drawn floor groups vanish via rules | platforming skill |
| 4 | **Machine Tender** | boss is invulnerable while N devices run; devices are small platforming challenges | generators on side routes | suits, switches |
| 5 | **Chase** | the boss pursues along an auto-scroll course; damage it at 3 choke points | path-driven boss on a `path_track` | Pillbug, Fizzrocket |
| 6 | **Duelist** | mirror of the player: guards, parries, punishes button mashing; opens after its own missed heavy | small flat ring | parry and Edge timing |
| 7 | **Conductor** | attacks land on the music beat; safe tiles light on beat | beat blocks, Metronome zones | Instruments, rhythm |
| 8 | **Swarm Mother** | weak body, endless adds; adds are the ammo (grab, bat, tether them) | spawner nests breakable | Fists, Flails, Bats |
| 9 | **Element Lock** | armour only breaks with the counter element provided by the arena | braziers, puddles, wires to exploit | elements, surfaces |
| 10 | **Tug of War** | tether/hook the boss and pull it into hazards; it pulls back | pits, crushers, spikes on timers | Flails, Lasher, Lodestone |
| 11 | **Shell Game** | boss hides among copies or under shells; reveal by ping, light, or watching the shuffle | shuffling platforms | Echo Bell, Dawn spells |
| 12 | **Rising Tide** | water/lava level changes per phase (rule action `waterLevel`); fight moves up a tower | vertical arena with water core | swim suite, Lilyhop, Rime |

### B10.3 Attack modules (mix-and-match, each with telegraph, counter colour, and 3 difficulty steps)

Slam ring / Sweep beam (jump or duck) / Charge lane / Bullet fan / Bullet spiral / Homing orb (reflectable) / Lob barrage with markers / Floor wave (jump timing) / Grab and throw (mash or parry) / Summon adds / Laser grid (rotating) / Suction + bite / Drop from ceiling (shadow) / Burrow and erupt / Shield phase with orbiters / Arena tilt / Wind push / Surface flood (oil, ice, fire) / Clone split / Enrage timer.

### B10.4 Boss Builder for makers (P1 light, P2 full)

A `boss_core` part: choose **body** (any boss-tagged model, or any enemy scaled x3 with a crown), **pattern** (table above, sets the loop), **3-6 attack modules** per phase from a list with sliders (speed, count, interval), **weak rule** (always / after N dodges / device-gated / element), phase triggers as rule cards (`onBossPhase n` -> appear/vanish groups, waterLevel, music, camera hint). Mini-boss = same with 1-2 phases. Franchise bosses are re-expressed as presets of this builder where practical, so their attacks become reusable modules. Tests: every boss beatable by a scripted bot using only base moves on `gentle` (dev harness).

Target: 20 attack modules, 12 patterns, 2 bosses + 2 mini-bosses per franchise (PLAN3) expressed through them.

---

## C. Platforming obstacle-course enemies: 40 clockwork designs

These are for building courses. They never chase, never roll dice, and do the same thing on every attempt.

### C.1 Shared rules (all 40)

| Rule | Detail |
|---|---|
| Clock | position is a pure function of `T = ctx.time - levelStart` (resets on retry and on checkpoint respawn if `resetOnRespawn`, default true) plus `phase` (0-1 of a cycle). No `Math.random`, no player-seeking unless the row says "reactive", and reactive ones use only the stated rule. |
| Beat sync | `sync: time | beat`; with `beat`, one cycle = `beats` beats of the level BPM (music core), so courses line up with beat blocks. |
| Motion core | each is a thin behaviour over Wave 1 `$ai` modes (`path, pace, loop, circle, sentry, timed, hop, guard`) and `$motion`; any of them can also be parented to a moving platform or path. |
| Touch contract | one icon per enemy in the palette: **S** stompable (dies or flattens, gives a bounce of `bounce` m), **B** bounce-only (not killed, reusable springboard), **P** platform (safe top, rides like a platform), **H** harmful all over, **X** cannot be killed. Spikes always visibly mark harmful faces. |
| Telegraph | any state change is preceded by a `warn` window (default 0.4 s: squash + tick sound, pitch rising); eyes look where the body will go next. |
| Respawn | `respawn: never | onRetry | seconds`; emitters cap live children. |
| Editor | selecting one shows its full path as a ghost ribbon with tick marks at each second and a scrub slider that previews the whole level's clockwork at time T; `phase` can be dragged on the ribbon. `formation` part lays N copies evenly phased. |
| Rules | every one fires `onDefeated`, `onStomped`, `onCycle` (each cycle start) for rule cards, and accepts `motionStart/Stop/Reverse/setSpeed`. |
| Combat | weapons work on them only if the maker sets `combat: on`; default courses are stomp/dodge puzzles. |

Common props on all: `speed`, `period`, `phase`, `pause`, `warn`, `sync`, `touch`, `bounce`, `respawn`, `combat`, `group`.

### C.2 Ground pacers

| # | Name | Look | Exact movement rule | Touch | Extra props (default) |
|---|---|---|---|---|---|
| 1 | **Trundle** | round wind-up beetle with a key | Walks A->B along its facing line at `speed` 2 m/s for `range` 6 m, stops `pause` 0.3 s, turns 180 deg in 0.3 s, walks back. Stays on the line even past ledges only if `ledge: ignore`; default turns at ledges and walls early. | S | `range`, `ledge: turn|ignore|fall` |
| 2 | **Hemcrawler** | flat caterpillar with sucker feet | Follows the surface it stands on around every edge: top -> side -> underside -> side, clockwise seen from its right, constant 1.5 m/s, no pauses. Loop length = perimeter of the block's cross-section. | H on spiny back, S only when on a top face | `dir: cw|ccw` |
| 3 | **Boxstep** | cube robot on one wheel | Moves on a 1 m grid: each step slides exactly 1 cell in 0.25 s then rests 0.25 s. Path = `steps` string of F (forward), L, R (turn 90 deg then step), B, W (wait); repeats forever. Default `FFRFFRFFRFFR` (a 2x2 square). | S | `steps`, `cell` 1 m, `stepTime` 0.5 s |
| 4 | **Conga** | line of bobbing lantern bugs | A leader follows a drawn path at `speed` 2.5 m/s (loop or ping-pong); N followers occupy the leader's past positions at fixed delays `gap` 0.45 s each. Stomping one removes it and the rest close up (delays shift down). | S (leader: H if `armoredLead`) | `count` 5, `gap`, `armoredLead` false |
| 5 | **Sidler** | crab-knight with a spiked visor | Faces a fixed yaw. Slides sideways: offset = `range/2 * sin(2*pi*T/period)`, range 4 m, period 3 s. Never turns. | Front H, top S | `range`, `period`, `ease: sine|linear` |
| 6 | **Ramrail** | ram on a visible floor groove | Cycle of 4 beats: wait `pause` 1.2 s (last 0.5 s shaking), dash forward `range` 8 m at 12 m/s, wait 0.6 s, walk back at 2 m/s. Total period = pause + range/12 + 0.6 + range/2. | H front, S top while walking back, X while dashing | `range`, `dashSpeed`, `returnSpeed` |
| 7 | **Whirligig** | spinning top with a smiling knob | Traces a figure-eight: x = `a*sin(w*T)`, z = `b*sin(2*w*T)`, w = 2*pi/period; a 3 m, b 1.5 m, period 6 s. Spins visually; knob is the only safe spot. | B on knob (bounce 4 m), H on rim | `a`, `b`, `period` |
| 8 | **Rollo** | grinning stone ball | Spawned by a **Rollo Chute** every `period` 4 s; rolls along a drawn path at `speed` 5 m/s (speeds up 20% per metre of drop), falls off the path end and pops. Max `live` 4. | H, X; can be jumped | `period`, `live`, `size` 1-3 m |
| 9 | **Dozer** | flat-topped bulldog bulldozer | Drives forward at 1.2 m/s until a wall or ledge, waits 1 s, reverses. Pushes the player and crates without hurting; flat head is a ridable platform. Crushes only against walls. | P on top, pushes on sides | `pushForce`, `crush` true |

### C.3 Hoppers and droppers

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 10 | **Pogopod** | seed pod on a spring | Hops in place: airborne for `air` 0.9 s reaching `height` 2.2 m (parabola), grounded `rest` 0.5 s. Run under it while it is up, or stomp it at the bottom. | S on ground, H underneath while landing | `height`, `air`, `rest` |
| 11 | **Leapfrog** | paper frog | Every `period` 1.2 s makes one hop of exactly `hop` 2 m length, 1.2 m high, 0.6 s air, along its path; ping-pongs between path ends, turning during the rest. Lands only on its marked hop points, so it can cross gaps of < `hop`. | S; B if `sturdy` | `hop`, `period`, `sturdy` |
| 12 | **Stackaroo** | tower of 2-6 stacked drums with a face on top | Paces like Trundle at 1.5 m/s. Height = 0.8 m x segments. Each stomp removes the top segment (bounce 3 m); body segments are harmful from the side. Regrows one segment every `regrow` s if set. | S top only, H sides | `segments` 4, `regrow` 0 |
| 13 | **Popper** | mole-flower in a pot | Hidden in its pot (pot is a safe platform). Cycle `period` 3 s: 0-0.4 s rattle, rises `height` 2.5 m in 0.3 s, stays 1 s, sinks in 0.3 s. If `polite`, will not rise while the player stands on the pot. | H when up; pot is P when down | `height`, `up` 1 s, `polite` true |
| 14 | **Slamjack** | square weight with sleepy eyes on a chain | Timer-driven (not proximity): hangs at `height` 4 m for whatever is left of `period`; at cycle start eyes open 0.5 s, drops at 20 m/s, rests on the floor `rest` 1 s (top is a platform), rises at 2 m/s. Optional `trigger: proximity` drops when the player's ground position is within 1 m of its footprint, same timings. | H underneath, P on top | `height`, `rest`, `period` 4 s, `trigger` |
| 15 | **Bounder** | rubber ball with a stitched grin | Bounces across a lane between two walls or markers: constant horizontal speed `speed` 3 m/s, reverses at the ends; vertical motion is a fixed bounce of `height` 2.5 m every `hopLen` 3 m of travel (so its arcs are in the same place every pass). | B on top (bounce 5 m), H from below/sides | `height`, `hopLen` |

### C.4 Fliers and orbiters

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 16 | **Carousel Moths** | ring of 2-8 lantern moths | `count` bodies evenly spaced on a circle of `radius` 2.5 m around the part origin, angular speed `360/period` deg/s (period 4 s), plane horizontal, vertical or tilted. Radius may breathe: `radius + breathe*sin(2*pi*T/breathePeriod)`. | S each (others keep their slots) or X | `count`, `radius`, `plane`, `breathe` 0, `dir` |
| 17 | **Bobwing** | puffy bird with tiny wings | Hovers at a point; y offset = `amp*sin(2*pi*T/period)`, amp 1 m, period 2.5 s. Stomping it does not kill: it dips 0.5 m and springs you `bounce` 4 m. Chains of phased Bobwings make stepping-stone bridges. | B | `amp`, `period` |
| 18 | **Penduloon** | spiked balloon on an invisible string | Swings as a pendulum from a pivot `length` 4 m above: angle = `maxAngle*cos(2*pi*T/period)`, maxAngle 60 deg, period 3 s (ideal pendulum timing, not physics-simulated). | H; S on top if `cap` | `length`, `maxAngle`, `period`, `cap` false |
| 19 | **Zoomer** | goggle-wearing dart beetle | A **Zoom Hatch** launches one every `period` 2.5 s; it flies a straight line at `speed` 6 m/s for `range` 20 m then pops. Constant height. Stomp to bounce across gaps; stomped Zoomers drop 2 m and keep flying for 1 s. | S/B (bounce 3.5 m) | `period`, `range`, `live` 6 |
| 20 | **Flitter** | ribbon dragonfly | Flies along its axis at `speed` 3 m/s ping-ponging over `range` 10 m; lateral offset = `amp*sin(2*pi*d/wavelength)` where d is distance travelled (so the wave is fixed in space), amp 1.5 m, wavelength 4 m, in the horizontal or vertical plane. | S | `amp`, `wavelength`, `plane` |

### C.5 Wall, ceiling and rail dwellers

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 21 | **Plumbob** | spider-like weight on a thread | Lowers from the ceiling `drop` 4 m in 1 s, hangs `hang` 1 s, climbs back in 2 s, waits `rest` 1 s (period = 4 + rest). The thread is a climbable rope for the player (uses the vertical kit rope) while it is extended. | H body, thread climbable | `drop`, `hang`, `rest` |
| 22 | **Wallcreep** | flat beetle on a wall | Climbs a wall face up and down over `range` 5 m at 2 m/s with 0.4 s pauses at ends. Blocks wall-jumps and wall-runs where it is. Several phased ones turn a wall-kick shaft into a timing puzzle. | H; S if hit from above on a ledge | `range`, `axis: vertical|horizontal` |
| 23 | **Stalacto** | sleepy rock bat on the ceiling | Reactive. Walks a ceiling line (pace, 1.5 m/s). When the player's ground position passes within 0.7 m of directly beneath, it stops 0.4 s (eyes snap open), drops straight down at 18 m/s, sits stunned 1.5 s on the floor (stompable), then flutters back up at 3 m/s to the spot it left and resumes. | H falling, S on the floor | `sense` 0.7 m, `stun` |
| 24 | **Railbug** | wheel-footed bug hugging a rail | Follows a named `path_track` (or the rim of any moving part) at constant `speed` 3 m/s, mode loop / ping-pong / once; orientation follows the path, including upside-down. Several on one track keep fixed spacing by `phase`. | H, or P if `saddle` (then it is a living platform) | `track`, `mode`, `saddle` false |
| 25 | **Peekaboo** | accordion snake in a wall pipe | Piston motion out of a wall hole along its facing: out `reach` 2.5 m in 0.25 s, holds `hold` 0.8 s, back in 0.5 s, hidden `rest` 1.5 s. Extended body is a safe platform on top if `flatBack`. | H at the head, P on body if `flatBack` | `reach`, `hold`, `rest`, `flatBack` true |

### C.6 Timed and rhythmic

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 26 | **On-Off Imp** | translucent imp holding a switch | Alternates solid `on` 2 s and ghost `off` 2 s (0.5 s flicker before each change). Solid = harmful body; ghost = passable. Can sit on a path. Two imps with phase 0 and 0.5 make alternating gates. | H when solid, none when ghost, X | `on`, `off` |
| 27 | **Flipshell** | turtle-clock with spikes on one side | Paces like Trundle. Every `flip` 2 s it rolls over (0.3 s): spike side up (stomp hurts) or smooth side up (safe ridable platform). | P or H on top alternating; sides H | `flip`, `startUp: smooth|spike` |
| 28 | **Swellfish** | air-breathing puffer on a stalk | Stationary or on a path. Radius 0.5 m for `small` 2 s, inflates to `big` 1.6 m over 0.3 s, holds `hold` 1 s, deflates over 0.5 s. Inflated it plugs a corridor; deflated you slip past. Stomp while small bounces. | B small, H big | `big`, `small`, `hold` |
| 29 | **Huffkin** | kettle-shaped idol | Fixed turret. Breathes a straight jet `length` 4 m for `on` 1.5 s, then `off` 1.5 s (0.5 s glow warning). Optional `turn` 90 deg after each breath (clockwise), or continuous sweep at `sweep` deg/s. Jet element selectable (fire, frost, wind push, water). | X; jet H (wind/water jets only push) | `length`, `on`, `off`, `turn`, `sweep`, `element` |
| 30 | **Metrognome** | gnome with a pendulum hat | One action per beat (or per `stepTime` 0.6 s) from a maker string: F step 1 cell, L/R turn, J hop 1 cell up/over a 1 m gap, W wait, A attack (0.3 s spike burst in the cell ahead). Loops. A whole troupe sharing one string moves in unison. | S | `program` "FFJFWRR", `cell`, `sync` beat |
| 31 | **Lighthouse Eye** | eyeball lamp on a post | Rotates a beam cone (`width` 30 deg, `length` 8 m) at constant `rate` 45 deg/s, or sweeps between two angles. Standing in the beam > `grace` 0.3 s triggers its `effect`: hurt, send to checkpoint, raise channel (alarm rule), or wake linked enemies. Blocked by solids (shadows are safe). | X | `rate`, `arc`, `width`, `length`, `effect`, `channel` |
| 32 | **Spitpod** | pod plant with a drum mouth | Fires one seed along its facing every `period` 2 s: seed flies straight at `shotSpeed` 5 m/s for `range` 12 m, no gravity (or `arc` true: fixed lob landing exactly `range` away). Seeds are stompable stepping stones (bounce 3 m) if `seedTouch: B`. Burst patterns via `pattern` (for example "x.x.xx.." one char per period/2). | X pod; seeds H or B | `period`, `pattern`, `shotSpeed`, `arc`, `seedTouch` |

### C.7 Water courses

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 33 | **Arcfin** | silver jumping fish | Leaps out of water on a fixed parabola between two points A and B (both on the surface): apex `height` 3 m, air time 1.2 s, then swims back underwater along the straight line B->A in `under` 1.8 s. Period 3 s. Several phased = a moving arch to jump through or bounce along. | B on back at apex (bounce 3 m), H at the snout | `height`, `under` |
| 34 | **Bellyjelly** | bell jellyfish | Underwater or in floating water blobs: pulses up `rise` 2 m in 0.6 s, sinks back over 2.4 s (period 3 s). Bell top is bouncy (in water: boosts a swim stroke x2); tentacles below harm. | B top, H below | `rise`, `period` |
| 35 | **Snapclam** | giant clam | Shell opens over 0.4 s, stays open `open` 2 s (inside is a safe platform holding a pearl coin or item), rattles 0.5 s, snaps shut in 0.1 s, closed `shut` 2 s (top of closed shell is a platform). Being inside at the snap hurts and ejects. | P; H at the snap | `open`, `shut`, `holds` item id |
| 36 | **Lungeel** | eel in a rock hole | Hidden in a hole in a wall/sea floor. Every `period` 3.5 s: bubbles 0.6 s, lunges straight out `reach` 4 m in 0.3 s, holds 0.4 s, retracts in 0.8 s. Works in or out of water. | H | `reach`, `period` |

### C.8 Reactive but deterministic (puzzle enemies)

| # | Name | Look | Exact movement rule | Touch | Extra props |
|---|---|---|---|---|---|
| 37 | **Mirrormite** | two-faced mask bug | Moves only when the player moves: its horizontal velocity = player horizontal velocity reflected across its `axis` (x, z or both) times `gain` 1; clamped to its territory box. Jumps when the player jumps if `mirrorJump`. Stops when you stop. | H, or S if `soft` | `axis`, `gain`, `mirrorJump`, `zone` |
| 38 | **Hopsync** | drum-frog | Stands still. Each time the player presses jump (leaves the ground by jumping), it advances one hop to the next point of its path (hop time 0.5 s). Path loops or ping-pongs. Also usable as a platform if `flatHead`. | S, or P | `path`, `flatHead`, `perJump` 1 |
| 39 | **Bashful Blot** | shy ink ghost | Moves along the straight line toward the player at `speed` 2.5 m/s only while the player's facing direction is more than 90 deg away from it; freezes (covers its eyes) the moment the player faces it. Leashed to `leash` 12 m from home; out of leash it glides home at the same speed. | H, X | `speed`, `leash`, `look: facing|camera` |
| 40 | **Afterimp** | scribbled copy of the hero | Appears `delay` 2 s after the player enters its trigger zone and then replays the player's exact recorded positions and poses with that delay, forever, until the player leaves the zone or reaches its `end` marker. Up to `count` 3 copies at `delay` spacing. Touching one hurts. | H, X | `delay`, `count`, `zone`, `end` |

### C.9 Using them (maker guidance to ship in the editor help)

- **Bridges**: Bobwing, Zoomer, Spitpod seeds, Arcfin, Bounder give "enemy as platform" routes; set `phase` steps of 1/N for a wave.
- **Gates**: On-Off Imp, Swellfish, Peekaboo, Slamjack, Lungeel are timing doors; pair two with phase 0 and 0.5.
- **Lanes**: Trundle, Sidler, Ramrail, Rollo, Flitter fill corridors; Carousel Moths and Penduloon guard jumps.
- **Programs**: Boxstep and Metrognome take step strings: the "write your own pattern" enemies.
- **Puzzles**: Mirrormite, Hopsync, Bashful Blot, Afterimp react to the player by a rule the player can learn in one try.
- **Franchise skins**: each of the 40 is a behaviour + a default look; franchises reskin them (PLAN3 asks for >= 10 clockwork types per franchise) by supplying a mesh, keeping the rule and touch icon.

Priority: P1 = 1, 3, 4, 5, 6, 10, 11, 13, 14, 16, 17, 18, 19, 24, 25, 26, 27, 29, 30, 32, 33, 35 (22). P2 = 2, 7, 8, 9, 12, 15, 20, 21, 22, 23, 28, 31, 34, 36 (14). P3 = 37, 38, 39, 40 (4; 40 needs the ghost-replay recorder from the challenge kit).

---

## D. Targets, dependencies, tests

### D.1 Target counts

| Thing | Now | Target | Distinctness rule |
|---|---|---|---|
| Weapon families / archetypes | 2 templates | 16 / 54 | each family owns 4-5 verbs |
| Combat weapons | 261 (87 stat-only) | ~350, 0 stat-only | unique (archetype, traits, element) |
| Traits / Fabled rules | 0 | 36 / 32 | - |
| Upgrade perks / techniques | 0 | 96 / 80 | choice of two per rank |
| Spells | 135 (~45 rules) | 183 (~120 rules) | unique (school, type, rule) |
| Schools / card types | 0 | 8 / 8 | - |
| Fusion pairs / Imbues / grands | 29 / 0 / 0 | 72 / 16x8 rule-resolved / 12 | - |
| Mods | 14 | 48 in 3 slots, 8 sets | - |
| Elements / statuses / surfaces | 5 / 5 / 0 | 8 / 9 / 11 | - |
| Power-ups | 11 (6 boosts + 5 forms) | 11 boosts/forms + 24 suits | each suit adds a traversal verb |
| Enemy roles / defence traits | - | 12 / 7 | - |
| Boss patterns / attack modules | hand-coded | 12 / 20 + Boss Builder | - |
| Clockwork course enemies | ~0 | 40 | exact rule each |

### D.2 Dependencies on Wave 0/1 cores

| Core | Needed for |
|---|---|
| Input (`src/input`) | Special button, hold/tap split, hand keys 1-4, both control modes |
| Player moves (`src/play/player/*`) | suits as states; pole vault, shield surf, pogo, disc-hop, dive-kick bounce; climbing for Gecko/Thornvine/Plumbob thread |
| Motion (`src/motion`) | Railbug, Conga, Rollo, boss limbs, path-driven chases, moving surfaces |
| Rules (`src/logic`) | all new triggers/actions; Encounter cards; Boss Builder phases; Lighthouse alarm |
| Behaviours (`behaviors.js`, `$ai`, `territory`, `formation`) | every Part C enemy; squad director zones |
| Water (`src/water`) | Rime, Lilyhop, Anchor, Tide spells (Hover Bead, Tidepool), puddle/ice surfaces, water enemies 33-36, Rising Tide boss |
| Terrain (`src/terrain`) | surface tags (`soft`, `metal`, `wire`, `soil`, `thin-gap`, `glass`, `shade`), Shape spells, Drillmole |
| Camera | soft-target framing, boss `cameraHint`, aim arcs for Lobbers/Bows |
| Game layer (`src/game`) | mastery, tiers, decks, discoveries saved per game; RPG kit stat blocks on gear |
| Music core | beat sync (Instruments, Metrognome, Conductor boss, Rhythm trait) |
| Engine services (seeded `ctx.rng`, `ctx.time`) | determinism for Part C and replay tests |

### D.3 Tests (dev harness)

- `weapons.distinct.mjs`: fails on two weapons with equal (archetype, sorted traits, element); fails on a weapon with no family.
- `spells.distinct.mjs`: same for (school, type, ruleId); every spell has declared `aspects`.
- `fusion.matrix.mjs`: prints the aspect grid; fails if an element aspect has < 8 partners.
- `clockwork.determinism.mjs`: runs each Part C enemy 60 s twice (and at 30/60/144 fps step patterns); positions must match to 1 mm at every whole second.
- `suit.course.mjs`: one scripted micro-course per suit that is only completable with that suit's verb.
- `boss.bot.mjs`: scripted bot beats every boss preset on `gentle` with base moves; no attack lacks a telegraph >= 0.35 s.
- `combat.budget.mjs`: 40 enemies + 24 surfaces + 64 projectiles stays inside frame budget (existing caps: `MAX_PROJECTILES` 64, `MAX_AWAKE_ENEMIES` 80).

### D.4 Build order

1. P1 core: B0 (inputs, shapes, hit vocabulary, defence traits, telegraphs, loadout events).
2. P1 families 1, 2, 4, 6, 7, 8, 9, 10, 11, 12 with re-homing of existing weapons; tiers; rank perks.
3. P1 Part C set of 22 + shared clockwork rules + editor ribbon preview.
4. P1 suits (13 marked P1), schools + Deck mode + de-dup, declared aspects + 72 fusions + Imbue, 8 elements + surfaces, mod slots.
5. P2: remaining families, suits, mods, mastery 1-3, squad director, full Boss Builder, style Flourish, P2 clockwork.
6. P3: mastery 4-5, pal fusion, Twinling, reactive clockwork, foil cards polish.
