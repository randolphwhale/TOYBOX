# mech_world.md — World and progression systems

Wave B design doc. Scope: satchel / crafting / Wand of Making, hatchery and pals (outside battles), heroes and the Costume
Workshop, Sticker Book, townsfolk / dialogue / shops / quests / town, weather / clock / tide, stealth, logic and signals,
breakables, the Attic hub and link doors, collectibles and meta-progression.

Not covered here (owned by sibling docs, referenced where they touch): turn-based pal battles (`battle.md`), cards / home /
RPG stat layer (`cards_home_rpg.md`), rule-card vocabulary (`rules_vocab.md`), editor UX (`editor_ux.md`).

Priority key: **P1** must ship, **P2** should, **P3** nice. Everything named here is original.

---

## 0. The one-paragraph diagnosis

Every system in this doc works, and almost every one stops at its first idea. Crafting has 26 recipes but they all make
things you could already pick up. Pals have four verbs, each of which is "walk to a thing". Heroes differ by a 6 to 35 %
multiplier. Weather is mostly a look. Stealth has five parts. Quests are a flat list of twelve counters. Collectibles do
not persist beyond tokens and stickers. And the systems do not *feed each other*: materials do not come from weather,
pals do not open paths, stickers reward nothing, shops forget everything when the level ends.

The plan has three threads that run through every section:

1. **Every item is a verb.** A gadget, pal skill, hero trait or weather state must change what the player can *do* or
   what the level *is*, not scale a number.
2. **Everything is a key to something else.** Each system exposes locks (things only it can open) and the maker places
   them. This is what turns a level into a world: come back later with the right pal, gadget, weather or hero.
3. **Everything remembers.** With the Game layer (PLAN3 3.7) all of it writes to `GameSave`, so progress in one level
   changes the hub and the next level.

### 0.1 Shared concept: Ability Tags (P1)

One small contract ties the systems together. An **ability tag** is a string a lock can ask for. Sources are gadgets,
pal field skills, hero traits, power suits, weather states and held items.

| Tag | Opens / does | Sources (examples from this doc) |
|---|---|---|
| `dig` | dig spots, soft-earth plugs, buried chests | Burrow pal skill, Trowel Glove, hero Dusty |
| `burn` | vines, tinder, ice plugs, wax seals, unlit braziers | Ember pal skill, Spark Lighter, fire gear, lightning |
| `douse` | fires, lava crust, thirsty sprouts | Squirt pal skill, Rain Bottle, rain weather |
| `shock` | dead sockets, conductor plates, magnet cranes | Zap pal skill, Jump-Start Coil, storm |
| `freeze` | water surfaces, waterfalls, steam vents | Frostbreath pal skill, Ice Lolly Wand, snow weather |
| `heavy` | heavy plates, cracked floors, stuck levers | Hefty pal skill, Anvil Boots, hero Bruno, carried boulder |
| `small` | mouse holes, pipe crawls | Squeeze pal skill, Shrink Tonic |
| `light` | dark-only ghosts flee, glyphs reveal, moon moths gather | Glow pal skill, Lantern, day clock |
| `gust` | pinwheels, sails, dandelion lifts, fog banks | Fan pal skill, Bellows, wind weather |
| `cut` | ropes, webs, hedges, sealed parcels | Snip pal skill, sharp gear |
| `scent` | hidden trails, buried collectibles ping | Sniff pal skill, Truffle Compass |
| `sing` | sleeping doors, crystal chimes, lulls sentries | Chime pal skill, Tin Whistle |
| `float` | makes player/prop buoyant, crosses poison | Bubble pal skill, Cork Vest |
| `glide` | long gaps, updraft chains | Glide Cape, Kite pal skill, hero Origa |
| `climb` | bare walls with grip studs | Sticky Mitts, hero Kipa |
| `charm` | grumpy NPC gates, shop discounts, calms beasts | Bloom-branch pals, Friendship Badge |

Implementation: `ctx.abilities = { has(tag), sources(tag), use(tag, pos, by) }`; each source registers itself. Locks are
ordinary parts with `needs: '<tag>'` (see 9.3 and 11.5). The rule system gains trigger `abilityUsed {tag, zone?}` and
condition `hasAbility`. The editor shows, on any lock, a list of what currently in the level (or game) can open it, and
warns when nothing can. This warning is the single most useful authoring aid in this doc.

---

## 1. Satchel, crafting bench, Wand of Making, Trap Kit

### 1.1 Audit

Files: `src/systems/satchel.js` (338 lines), `src/systems/making.js` (431), `src/franchises/_base/w7_satchel.js` (344),
`src/ui/hud/satchel.js`.

| What | Count | Honest assessment |
|---|---|---|
| Materials | 10 (wood, stone, metal, cloth, goo, spark, feather, shell, bone, gem) | Fine as a base. Only `gem` is rare. No franchise-specific or condition-specific materials, so nothing to go looking for. |
| Sources | break drops (9 styles), foe drops (9 of 16 franchises mapped; 7 use a fallback pool), 10 gather nodes | Nodes are one mechanic (hit N times) in 10 colours. |
| Recipes | 26 in 6 tabs | 4 are bricks, 3 ammo, 4 treats, 6 traps, 5 potions, 4 gadgets. Most outputs are existing pickups (`pu_boots`, `base_jetpack`): crafting is a second shop, not a source of new play. No recipe discovery, no stations, no upgrades, no quality. |
| Wand pieces | 8 (block, ramp, plank, stairs, bounce pad, step platform, wall, torch) | Solid core. All static; only the bounce pad and torch *do* something. |
| Trap Kit gadgets | 6 (spring, snare, decoy, spikes, bubble wall, boom berry) | All anti-foe. Good variety within that one purpose. |
| Persistence | Bag lives on `ctx` for the play session only | Leaving the level empties it. Crafting cannot be a game-long loop. |
| Editor props | Bench has none of note; nodes have `hits`, `regrow` | Maker cannot choose which recipes a bench offers or gate recipes. |
| Menu | `prev` edge detection on `inp.move` (the too-fast-scroll pattern from PLAN3 1.9) | Migrate to MenuNav. |

Verdict: a working skeleton with a token content layer. Nothing you craft lets you go somewhere you could not go before
except by stacking bricks.

### 1.2 Materials: 10 → 36 (P1 for tiers 1 and 2, P2 for tier 3)

Keep the 10 commons. Add materials whose *source* is the interesting part.

| Tier | Material | Where it comes from (the hook) |
|---|---|---|
| Common (10) | existing | break / foe / node |
| Franchise (16) | Clover Thread (meadow), Stardust Grit (star), Ember Ore (realm), Sea Glass (tide), Brass Cog (gulch), Moon Wax (gloom), Amber Sap (fern), Neon Filament (volt), Trophy Foil (champ), Icing Sugar (crumb), Frost Shard (frost), Crisp Paper (fold), Sun Glass (dune), Titan Scale (stomp), Ticket Stub (carni), Cloud Fluff (cloud) | That franchise's foes, breakables and its signature node. Forces travel between worlds for advanced recipes. |
| Conditional (10) | Dew Drop (dawn only, on plants), Night Bloom (night only), Rain Pearl (collect while raining, in open basins), Bolt Glass (where lightning strikes sand or a rod), Snowmelt (snow, melts in 60 s unless a cold box is held), Tide Pearl (exposed at low tide), Driftwood (floats in at high tide), Echo Shell (drops only from foes defeated unseen), Pal Fluff (petting a pal, one per pal per level), Old Coin (dig spots only) | Each one teaches a system in this doc. |

Material props for implementers: `{ id, label, color, tier, stack: 99, source: text, icon }`. HUD pickup flash names the
material the first three times it is found, then icon only.

Gather nodes go from one mechanic to six (P1):

| Node kind | Interaction | Example |
|---|---|---|
| Strike | existing: hit N times | stone, ore |
| Shake | ground pound nearby or bump the trunk; drops fall and scatter, some roll away | fruit tree, bell tree |
| Pluck | press interact; instant, but only in the right clock phase | Dew Drop, Night Bloom |
| Fish-out | carry a bucket or net through it | Rain Pearl basin, Sea Glass shallows |
| Tool-gated | needs an ability tag (`dig`, `cut`, `burn`, `freeze`) | Amber Sap needs `burn`, Old Coin needs `dig` |
| Chase | a skittish critter that drops the material when caught or cornered | Cloud Fluff lamb, Brass Cog beetle |

Editor props for all nodes: `yield [min,max]`, `regrow s`, `phase: any|dawn|day|dusk|night`, `weather: any|...`,
`needs: tag`, `$pid` (so a one-time node stays harvested in the save).

### 1.3 Crafted items: what "full" means

Target: **140 recipes** (from 26), every one either a verb or a meaningful consumable. Stations split the list so the
panel stays short, and the maker chooses which stations a level has.

| Station (part) | Makes | Maker props |
|---|---|---|
| Workbench (`satchel_bench`, existing) | bricks, build pieces, tools | `recipes: all | list`, `tier 1-3`, `teaches: [ids]` |
| Cook Pot (`craft_cookpot`) | food, tonics, treats | `fuel: none|needs fire`; rain puts it out unless roofed |
| Tinker Lathe (`craft_lathe`) | gadgets, trap kits, upgrades | `power channel` (only works when its channel is ON: ties to logic) |
| Loom (`craft_loom`) | wearables, costume pieces, kites, nets | — |
| Kiln (`craft_kiln`) | glass, keys, sturdy bricks, lenses | needs `burn` to light; stays lit N seconds |
| Field Kit (crafted item) | a small subset anywhere | which recipes travel is a level setting |

**Recipe discovery (P1).** Recipes are known, learnable or secret. Learnable ones come from Recipe Scraps (a
collectible, section 11), NPC teachers and quest rewards. Secret ones are found by **Tinkering**: put any three
materials in the pot or lathe; if they match a secret recipe it is learned with a fanfare, otherwise you get a harmless
"Odd Lump" (which is itself an ingredient for three joke recipes). Maker props: `known` list per level or game.

#### Gadgets (Tinker Lathe). Target 36. Each is hand gear with one clear verb (P1 = first 18)

| Gadget | Verb | Mechanics an implementer needs | Tags |
|---|---|---|---|
| Trowel Glove | dig | interact on soft ground: 0.8 s dig, makes a 1 m pit you can drop through if hollow below | `dig` |
| Spark Lighter | ignite | cone 2.5 m, lights braziers / fuses / tinder; 8 charges, recharges at any fire | `burn` |
| Rain Bottle | douse / water | fills in rain or water; throw-arc splash 2 m; 3 splashes | `douse` |
| Jump-Start Coil | power | touch a socket: channel ON for 6 s; stuns one foe 2 s | `shock` |
| Ice Lolly Wand | freeze | freezes a 3 m disc of water surface for 10 s (walkable ice), freezes waterfalls into climbable walls | `freeze` |
| Bellows | blow | cone push on light props, sails, pinwheels; clears a fog bank for 8 s; in air gives a 2 m backward hop | `gust` |
| Sticky Mitts | wall-cling | grab any surface flagged `grip` for 4 s of stamina; climb at 2 m/s | `climb` |
| Anvil Boots | weight | toggle: no knockback, sink in water and walk the bottom, trip heavy plates, no jump higher than 1 m | `heavy` |
| Cork Vest | buoyancy | float on any liquid including poison and quicksand for 20 s | `float` |
| Lantern | light | 9 m light; reveals hidden glyphs and invisible-ink platforms; scares shade foes; widens your stealth visibility | `light` |
| Tin Whistle | call / sing | calls pals to your spot, wakes sing-doors, lures curious foes to the note (stealth noise at aim point, radius 9) | `sing` |
| Truffle Compass | seek | needle points at the nearest uncollected collectible of a chosen kind within 40 m; beeps faster when close | `scent` |
| Spyglass | scout | first-person zoom; tags foes (cones stay visible through walls for 20 s) and marks collectibles on the map | — |
| Grapple Reel (existing hook, upgraded) | zip / pull | zip to anchors; with upgrade pulls light props and levers to you | — |
| Pocket Bridge | span | throws out a 6 m rope bridge between two valid ledges; one live at a time | — |
| Balloon Bundle | lift | attach to a carriable prop or yourself: rises 1.5 m/s for 6 s; pop early with attack | — |
| Mirror Shield | reflect | reflects light beams (dune puzzles) and projectiles; blocks sentry searchlights | — |
| Magnet Mitt | attract | pulls metal props, coins and metal keys within 6 m; sticks you to magnet rails overhead | — |
| Echo Stone | record | records your last 6 s of movement, then replays it as a ghost that presses plates and holds levers | — |
| Paint Sprayer | mark | sprays a trail; foes slip on it, pals follow it as a path, washes off in rain | — |
| Spring Shoes | charge jump | hold crouch 1 s then jump: 2.2× height, no air control | — |
| Shrink Tonic Flask | small | 12 s at 40 % size: fits mouse holes, lighter (wind carries you), stomps do nothing | `small` |
| Kite Pack | ride wind | in wind, hold jump to climb along the wind vector; useless in calm air | `glide` |
| Bubble Wand | bubble | blow a rideable bubble that drifts with wind and currents for 8 s | `float` |
| Snap Trap Box | capture | throwable box that captures a small foe; release it elsewhere (to trip plates, feed a pal, start a team fight) | — |
| Clockwork Mouse | remote | drivable mouse for 15 s through pipes; presses small buttons; foes chase it | `small` |
| Seed Pouch | grow | plant on soil: Beanstalk (ladder), Lilypad (water platform), Puffcap (bounce), Thornhedge (wall); needs `douse` or rain to sprout | — |
| Weather Vane Rod | call weather | one use per rest: choose rain / wind / clear for 45 s inside a 25 m radius | — |
| Hourglass Charm | wind time | advance the level clock by one phase; 2 charges | — |
| Decoy Cutout | stealth | stand-up cutout of you; sentries stare at it for 10 s | — |
| Hush Slippers | stealth | run noise radius 0, landing noise halved; 30 % slower top speed | — |
| Smoke Puff Ball | stealth | 4 m cloud, 6 s: blocks vision cones through it | — |
| Signal Flare | logic | fires a named channel pulse (maker sets which) and marks a map pin | — |
| Tuning Fork | break | shatters `glass`-style breakables in a 5 m line; rings crystal chimes | `sing` |
| Trap Kit (existing) | place | see 1.5 | — |
| Wand of Making (existing) | build | see 1.4 | — |

Every gadget def: `{ id, label, slot:'hand'|'back'|'feet', verb, tags:[], charges, recharge:'time'|'station'|'source',
tier, upgrade:[ids] }`. **Upgrades (P2):** each gadget has two upgrade recipes that change behaviour, not numbers
(Lantern → Prism Lantern splits into a beam that triggers light sensors; Trowel Glove → Drill Glove digs sideways through
soft walls; Bellows → Storm Bellows lifts the player on a ground blast).

#### Cook Pot. Target 30 dishes (P1 = 12)

Food is the buff system. One dish active at a time; eating a new one replaces it. This keeps buffs readable.

| Dish | Effect (duration 90 s unless noted) |
|---|---|
| Honey Bun | heal 1 heart |
| Hearty Stew | heal all, +1 temporary heart |
| Pepper Pop | attacks carry `burn`; you leave a brief fire trail when sprinting |
| Mint Ice | immune to heat zones; water you touch gets a thin ice rim you can stand on for 2 s |
| Featherlight Flan | fall 25 % slower, +1 m jump apex |
| Stone Soup | no knockback, break `heavy` blocks by walking into them |
| Glow Jelly | you emit light (`light` tag) and see hidden collectibles sparkle |
| Whisper Tea | suspicion fills 50 % slower |
| Fizzy Lift | every third jump is a triple-height bubble jump |
| Diver's Chowder | air meter ×3, swim speed +25 % |
| Lucky Dumpling | next 5 breakables / foes drop double materials |
| Pal Picnic | all pals gain XP at double rate and use field skills on a shorter cooldown |
| Storm Cocoa | immune to lightning; struck = full mana and a shock aura for 10 s |
| Scout's Trail Mix | minimap shows uncollected items in the current zone |

Remaining dishes are franchise specials using franchise materials (one each, 16), each with an effect tied to that
franchise's signature mechanic (e.g. Cloud Meringue: updrafts lift you twice as high).

Other station output (summary): Loom makes 12 wearable trinkets (one equip slot; passive verbs such as Friendship
Badge = `charm`, Moth Cloak = invisible while standing still at night); Kiln makes keys from Key Moulds found in the
world (maker-defined: a crafted key is a legitimate lock solution), lenses for light puzzles, and Sturdy Bricks.

### 1.4 Wand of Making: 8 → 28 pieces, plus blueprints (P1 for the first 16)

Keep grid, ghost, refund and the 48-piece cap (make the cap a level setting 8 to 200). New pieces add *behaviour*:

| Group | Pieces |
|---|---|
| Structure (existing 6 + 4) | block, ramp, plank, stairs, step platform, wall + Half Slab, Pillar (1×3), Arch (walk-under), Fence (blocks foes, you vault it) |
| Movers | Lift Block (rises 3 m when stood on, returns), Rolling Cart (push it, ride it down slopes), Seesaw, Turntable (rotates what is on it 90° per stomp) |
| Traversal | bounce pad (existing), Ladder (uses climb core), Rope Anchor (two anchors = zipline), Cannon Barrel (aim then launch yourself), Glide Kite Stand (gives a 10 s glide) |
| Utility | torch/checkpoint (existing), Scarecrow (foes avoid 5 m), Lightning Rod (pulls strikes, pulses a channel), Rain Barrel (fills in rain; `douse` source), Signal Button (pulses a maker-allowed channel), Planter (soil for Seed Pouch), Pal Perch (a pal stationed here uses its skill on a loop) |
| Water | Dam Board (blocks a current), Raft (floats, poleable), Sponge Block (absorbs a 3 m water blob, becomes heavy) |

**Blueprints (P1).** A blueprint is a maker-authored ghost outline placed in the level (`blueprint_site`): a list of
pieces with a total cost. The player delivers bricks or materials to the site (interact to contribute); when full, it
builds itself with a satisfying piece-by-piece pop and fires a rule trigger `built`. This is the bridge between free
building and authored worlds: repair the broken bridge, raise the town windmill, build the shop. Props: `pieces` (or
"use this group of parts as the result"), `cost {mat:n}`, `stages 1-4` (partial builds are usable), `$pid`, `onBuilt
channel`. In a game, built state persists in `GameSave.flags`.

**Maker limits (P1):** level settings `making: { pieces: [allowed ids], maxPlaced, noBuildZones }` plus a `no_build_zone`
volume and a `build_only_zone` volume. Without these a maker cannot design a puzzle that the wand does not trivialise.

### 1.5 Trap Kit: 6 → 16 (P2)

Add traps that are not only anti-foe: Glue Patch (foes stick; you wall-jump off it), Fan Trap (constant updraft column,
4 m), Banana Slick (anything crossing slides in its travel direction), Mirror Post (reflects one beam / searchlight),
Noise Box (rings every 5 s at stealth radius 10), Bait Dish (lures tameable critters and pals' wild cousins), Freeze
Mine (`freeze` burst), Tripwire Bell (pulses a channel when a foe crosses: player-built alarm), Net Launcher (captures
a flying foe and drops it), Launch Plank (foe or prop stepping on the far end flings what is on the near end: you).

### 1.6 Persistence, juice, UI

- Bag moves to `GameSave.inventory` when a game is running; stays per-session in single-level play. Level setting
  `satchel: 'carry' | 'fresh' | 'locked'` decides whether a level uses the game bag (P1).
- Bench panel on MenuNav. Recipe rows show owned/needed per ingredient, a "track" pin that puts missing materials on
  the HUD, and a 3D turntable preview of the result (the workshop preview renderer already exists).
- Craft juice: ingredients fly from the HUD into the station, a 0.6 s build shake with material-coloured sparks,
  result pops with a bounce, a pitch-rising three-note sting; first-time craft plays a longer sting and adds a card
  to the Recipe page of the collection book.
- Rules: triggers `crafted {id}`, `built {site}`, `gathered {mat}`; actions `teachRecipe`, `give`, `take`.

---

## 2. Hatchery and pals (outside battles)

### 2.1 Audit

Files: `src/systems/pals.js` (542), `src/systems/hatchery.js` (404), `src/franchises/_base/w7_hatchery.js`,
`src/franchises/_base/creatures.js` (pal parts), `src/ui/hud/pals.js`.

| What | Count | Honest assessment |
|---|---|---|
| Field verbs | 4: fetch, dig, light, carry (`VERB_BY_FR` maps only 9 franchises; the other 7 default to fetch) | Each is "walk to nearest X". None is commanded by the player; none opens a route the level designer planned. |
| Evolution | 2 branches (blaze / bloom) × 2 stages, shared by every species | A fire fox and a paper crane evolve into the same two archetypes. Forms are scale + decor. |
| Species table | 14 franchises, 2 to 3 each (~38), all borrowed enemy models | carni and cloud have none. |
| Eggs | 16 egg pickups, walk 90 m to warm, nest hatches | One hatch outcome per franchise (random from 2 to 3). No egg variety, no reason to hatch twice. |
| Roster | 12, 3 followers, levels to 15 | XP sources fine. Nothing to spend a levelled pal on outside combat. |
| Care | treats (9 franchise + spicy/sweet + gummy), petting | Feeding is the only care verb. |
| Parts | nest, den, pal house, dig spot, bug net, treats | Thin world presence: pals have nowhere to *be*. |

Verdict: a charming follower with no agency. The battle doc will give pals depth in fights; this section makes them
matter while exploring, so an RPG maker's party is useful between battles and a platformer maker gets living keys.

### 2.2 Field Skills: 4 verbs → 20 commandable skills (P1 = 12)

Each species has one **innate** field skill; a second is learned at evolution stage 1 from its branch. Skills are
**commanded**: aim (RMB / `.`) at a target and press the pal key (new action `pal`, default `R` / `'`); with no aim the
lead pal uses its skill on the nearest valid thing. Valid targets get a paw-print highlight when a capable pal is out.

| Skill | What the pal does | Tag | Level-design use |
|---|---|---|---|
| Fetch | retrieves a pickup you aim at up to 15 m, across gaps it can jump | — | collectibles behind grates |
| Burrow | digs dig spots and soft plugs; can tunnel between two paired burrow holes carrying a small item | `dig` | buried chests, item relay under walls |
| Glow | lamp; holds position on a Pal Perch to light a room | `light` | dark rooms, glyph reveals |
| Haul | carries one carriable prop; follows you with it, drops on command | — | keys/batteries while you platform |
| Ember | lights fuses, braziers, tinder; thaws ice plugs | `burn` | torch puzzles at range |
| Squirt | douses fire, waters sprouts, fills basins | `douse` | grow-a-beanstalk routes |
| Zap | powers a socket while it stands on it; restarts stalled machines | `shock` | hold a door open while you run through |
| Frostbreath | freezes a water patch or waterfall | `freeze` | ice bridges |
| Hefty | sits on heavy plates; body-blocks rolling hazards; you can stand on it as a 1.2 m step | `heavy` | two-plate puzzles solo |
| Squeeze | enters mouse holes and returns with what is inside, or presses the button within | `small` | pipe mazes |
| Fan | blows pinwheels and sails, pushes you on a glide | `gust` | wind lifts on demand |
| Snip | cuts ropes, webs and hedges | `cut` | drop a hanging crate, free a caged NPC |
| Sniff | runs to the nearest hidden collectible and points; barks at secret walls | `scent` | secret hunting |
| Chime | sings: opens sing-doors, lulls a sentry to sleep for 8 s | `sing` | stealth support |
| Bubble | wraps you in a floating bubble for 6 s (cross poison, rise in water) | `float` | hazard crossings |
| Perch-lift | flying pal: grab its feet for a 3 s hover-carry; with a prop, airlifts it to a marked spot | `glide` | gap extensions |
| Ride | large pal: mountable, 1.3× run, 1.2× jump, keeps its other skill | — | traversal (uses mounts.js) |
| Decoy | runs through a vision cone and draws the chase, then vanishes and returns | — | stealth support |
| Forage | finds 1 to 2 materials in bushes on a 20 s loop; conditional materials if the weather fits | — | crafting feed |
| Charm | approaches an NPC or beast: unlocks a `charm` dialogue option or calms it | `charm` | social gates |

Skill def: `{ id, label, tag, range, cooldown, targetFilter(def/entity), perform(pal, target) }`. Level 1/8/15 give
each skill a rank (range and cooldown, plus one behaviour unlock at rank 3, e.g. Burrow rank 3 lets *you* follow the
tunnel).

### 2.3 Species, growth and care

- **Species: 96 field-capable** (6 per franchise × 16; shares the species list with `battle.md`, which targets 180 —
  every battle species gets `fieldSkill` in its record so the two docs stay one roster). Each franchise's six cover six
  different skills so one world's pals never duplicate. (P1 for 48, P2 for the rest.)
- **Evolution: per species family, not global.** Keep the raise-style idea (it is the system's best) but generalise:
  three care axes — **Bold** (spicy food, fighting), **Kind** (sweet food, petting, roaming), **Clever** (using field
  skills, puzzle solves). At level 5 the highest axis picks one of three stage-1 forms; at 10, stage 2. Each form has
  its own mesh add-ons, colour shift and second field skill. 3 forms × 2 stages × ~32 families (three species share a
  family skeleton). Blaze and Bloom survive as the Bold and Kind forms of the meadow family. (P2; P1 is giving existing
  two branches a second field skill each.)
- **Personality quirk** (rolled at hatch, 1 of 12): Sleepy (naps at night; +XP when rested), Greedy (auto-fetches
  coins), Brave (taunts bosses), Shy (hides near sentries, never spotted), Clumsy (occasionally drops an extra
  material), Musical (hums near secrets), and so on. One line of behaviour each; they make two pals of one species feel
  different. (P2)
- **Eggs with outcomes.** Egg pickup records where and how it was found; hatch conditions bias the result: hatched in
  rain → water-leaning species of that franchise; at night → the nocturnal one; next to a fire → the fiery one; nest
  lined with a franchise material → rare colour variant ("Shimmer", 1 in 40 baseline, 1 in 8 with lining). Nest props:
  `hatchTime`, `egg`, `lining`, `showOdds`. (P1)
- **Care verbs beyond feeding** (P2): Brush (short rhythm tap at a Grooming Stump: Kind axis, shiny coat for the
  level), Play (throw a Squeak Ball; the pal returns it: Bold), Teach (Puzzle Mat part: pal solves a 3-step sequence
  you demonstrate: Clever).

### 2.4 Places for pals (parts; P1 unless marked)

| Part | Function | Props |
|---|---|---|
| Pal Perch | station a pal; it loops its skill here (Glow lights, Zap powers, Fan blows) | `skillNeeded`, `channel` |
| Pal Gate | opens only for a party containing a tag / species / level / bond | `needs`, `count` |
| Burrow Pair | two linked holes for Burrow relay | `link name` |
| Mouse Hole | `small` targets; contains a pickup or button | `contents`, `channel` |
| Pal Playground | pals left here gain slow XP and bring gifts over real play time | `cap` |
| Pal Ranch (P2) | in a hub: roster pals wander visibly, can be petted, produce their franchise material every level cleared | `capacity`, `fence group` |
| Expedition Board (P2) | send 1 to 3 benched pals on a timed errand (measured in levels cleared); returns materials, eggs, scraps weighted by their skills | `table` |
| Wild Den (P2) | spawns tameable critters by clock / weather | `species`, `phase`, `weather` |
| Pal Race Start (P3) | your pal runs an obstacle sprint against NPC pals; stats from level and care axes | `track path` |

Rules: triggers `palSkillUsed {skill, zone}`, `palEvolved`, `palHatched`, `partyHas {tag}`; actions `givePal`,
`healPals`, `teachPalSkill`.

Juice: commanded pals answer with a short chirp unique per family, dash with a dust trail, and a successful skill use
pops a ring in the skill's colour plus a small "+bond" heart. A pal that cannot reach its target shrugs (so the player
learns the range) rather than failing silently.

---

## 3. Heroes and the Costume Workshop

### 3.1 Audit

Files: `src/systems/heroes.js` (299), `src/franchises/_base/w7_heroes.js` (272), `src/ui/hud/workshop.js`,
`src/play/PlayerModel.js` (look layer; 36 hat/back/face style entries total), `defineCostume` used ~80 times.

| What | Count | Honest assessment |
|---|---|---|
| Heroes | 17 (Pip + 16) | Good names, looks, barks. |
| Passives | 16 | Almost all are one multiplier (run +6 %, dive +12 %, fall −10 %). In play most are imperceptible. Pip correctly has none. |
| Starting kit | 1 gear + 1 spell | Fine. |
| Growth | none | A hero never changes. PLAN3 wants 17 × 12 skill nodes. |
| Workshop | hats, backs, faces, 17-colour palette, costume presets, randomise | Purely visual. Everything is unlocked from the start, so nothing to earn. |
| Parts | pedestal, workshop booth, banner | No hero-gated content anywhere. |

### 3.2 Signature Moves: one new verb per hero (P1)

Each hero keeps a (rebalanced, perceptible) trait and gains a **signature move** on a dedicated input (new action
`special`, default `G` / `;` — or double-tap jump for air moves where noted). Pip gains nothing by default and remains
the regression baseline; makers can lend Pip any move via level settings.

| Hero | Trait (felt, not measured) | Signature move | Ability tag |
|---|---|---|---|
| Clover | +1 air jump | **Puddle Skip**: bounce once off any liquid surface | — |
| Nova | longer dives | **Thruster Hover**: hold jump in air, 1.2 s level hover, recharges on ground | `glide` (short) |
| Tamsin | longer safety after hits | **Brightshield**: hold to block frontal hits and reflect beams; walk slowly | reflect |
| Marlo | fast swimmer | **Cannonball**: dive from height into water makes a wave that carries props and stuns swimmers; breach jump twice as high | — |
| Dusty | coin magnet | **Prospect**: ground-pound on dirt digs; pounding rock rings and reveals buried things in 6 m | `dig` |
| Wisp | quick casts | **Blink Step**: 4 m short teleport through grates and thin bars (not walls) | — |
| Kipa | wall grip | **Vine Whip**: swing from any `anchor`-flagged point; climbs grip walls bare-handed | `climb` |
| Zip | faster run | **Wall Run**: run along flagged or any vertical wall for 1.5 s | — |
| Rally | higher stomp bounces | **Rebound**: kick off any foe or ball in the air to redirect; chain keeps height | — |
| Muffin | wide pound | **Dough Roll**: curl into a ball, roll down slopes gaining speed, breaks `heavy` blocks at speed | `heavy` |
| Pinna | sure on ice | **Frost Skate**: sprint lays a 3 s ice path on water | `freeze` (self) |
| Origa | floaty | **Paper Glide**: fold into a plane; long shallow glide, steep in rain (paper gets soggy) | `glide` |
| Sefi | fast mana | **Sun Read**: reveals hidden glyphs and invisible platforms within 8 m while held, by day only | `light` |
| Bruno | half knockback | **Big Stomp**: pound triggers heavy plates and flips turtle-type foes; can push 2× heavier blocks | `heavy` |
| Tilly | higher flips | **Tightrope**: full speed on rails, ropes and edges under 0.3 m wide; cartwheel has i-frames | — |
| Skye | air control | **Updraft Call**: summon a 6 m updraft column once per jump-off | `gust` |

Tuning note for implementers: traits should be raised until a blind tester can name the hero from feel (e.g. Zip run
+12 % with a longer accel curve rather than +6 %). The Feel stream owns numbers; `dev/A/movement.test.mjs` stays pinned
to Pip.

### 3.3 Skill Sprouts: 12 nodes per hero (P2)

A small three-branch tree (Move / Fight / Explore, four nodes each) bought with **Hero Stars** (a collectible, section
11). Nodes are behaviours, for example Clover: Move 1 Puddle Skip chains twice; Move 2 air jump refreshes on stomp;
Move 3 pound-jump off liquid; Move 4 triple air jump while a pal is out. Stored in `GameSave` per hero. Makers can set
`heroTree: off | preset nodes | free` per game. (This is PLAN3's "17 heroes × 12 nodes"; node tables per hero belong in
the implementation stream's spec, generated from the pattern above: 2 nodes deepen the signature move, 1 improves the
trait, 1 synergy with another system in this doc per branch.)

### 3.4 Hero-aware world (P1)

| Part / feature | Function |
|---|---|
| Hero Gate | passes only a named hero or any hero with an ability tag; shows the hero's face on the lintel |
| Swap Post | change hero mid-level (maker lists allowed heroes); position kept. Enables "Zip runs the wall to drop the ladder for Bruno" designs |
| Tag Team setting | level/game setting: two or three heroes, swap on a key with a 0.4 s tag animation |
| Hero Challenge Door | a short bonus room tuned to one hero's move; rewards a Hero Star |
| Hero unlocks | in a game, heroes can be locked and unlocked by flag (rescue quest, shop, star count). `GameProject.heroes: {start:[ids], unlock:[{hero, needs}]}` |
| NPC reactions | dialogue condition `hero is X` (trees already support `if`); townsfolk from a hero's home franchise greet them by name |

### 3.5 Costume Workshop: wardrobe as collection (P1) and function (P2)

- **Earned pieces.** Target **240 pieces**: 60 hats, 40 backs, 30 faces, 30 scarves/neckwear, 40 outfit patterns
  (stripes, patches, stars, checks — a pattern layer on the shirt/shorts materials), 40 dyes. In a game, pieces start
  locked except a starter 24; sources are shops, quest rewards, sticker pages, crafting (Loom), hidden Costume Trunks.
  In single-level play everything stays unlocked (current behaviour).
- **Outfit Sets (P2).** 20 named sets of 3 to 4 pieces. Wearing a full set gives a small *verb*, not a stat: Beekeeper
  (critters never flee), Night Owl (see vision cones through walls), Raincoat set (no slip in rain, rain fills Rain
  Bottle automatically), Lighthouse Keeper (lantern radius doubles), Postie (NPCs with deliveries show on the map),
  Deep Diver (no air meter). Level setting `outfitPerks: on|off` for makers who want pure cosmetics.
- **Disguises (P1, ties to stealth 7.4).** A set flagged `disguise: '<faction>'` makes that faction's sentries treat
  you as calm unless you run, attack, or come within 2 m.
- **Workshop UX.** Saved outfits (6 slots), "wear what this hero wore" reset, colour picker gains the dye collection,
  locked pieces shown as silhouettes with a hint of where to find them. Mirror Booth part variant: changes outfit
  without opening the full workshop (cycle saved slots).

---

## 4. Sticker Book

### 4.1 Audit

Files: `src/systems/stickers.js` (302), `src/franchises/_base/w6_stickers.js`, `src/ui/hud/stickers.js`.

- About 130 feats: three general pages of 12 plus 16 franchise pages of 6. Of each franchise page, five are the same
  five templates (visit, defeat 10, clear, spot 15, token) and one is a signature feat. So functional variety is
  roughly 36 + 16 unique + 5 templates.
- Almost all are counters. Very few ask the player to do something *clever*.
- **A sticker rewards nothing.** No unlock, no currency, no visible change except the cork-board dots.
- Global only: a maker cannot define stickers for their own game.
- Tracking is installed by polling `window.app` every 0.5 s (a workaround; replace with the Wave 0 World hook).

### 4.2 Plan

**A. Feats that are challenges (P1).** Target **400 built-in feats**, restructured:

| Page group | Pages × feats | Character |
|---|---|---|
| Adventurer | 4 × 12 | onboarding counters (keep) |
| Tricks | 3 × 12 | movement feats: "triple jump onto a moving platform", "wall-jump 6 times without landing", "finish any level without jumping", "cross 20 m of water without swimming" |
| Systems (one per system in this doc and each kit) | 14 × 10 | "craft a secret recipe", "hatch an egg in a storm", "be struck by lightning in Anvil Boots", "finish a stealth level unseen", "open a lock three different ways" |
| Franchise | 16 × 10 | replace 3 of the 5 templates with franchise-mechanic feats; keep visit + clear |
| Hero | 17 × 3 | one feat per hero's signature move, one per trait, one "clear a level from another franchise as…" |
| Combos | 2 × 12 | cross-system: "freeze a rain puddle and slide a foe off a ledge on it", "let a pal power a door while you ride a mount through" |

Feat helpers to add: `seq` (ordered events inside a time window), `without` (win with a counter still zero), `while`
(event while a state holds, e.g. weather storm + hero id). These three cover most clever feats declaratively.

**B. Stickers pay out (P1).** Each sticker has a reward tier: bronze 1, silver 3, gold 8 **Glitter** (meta-currency,
section 11). Completing a page gives a page prize: a costume piece, a dye, a hero title, a hub decoration, a recipe.
Completing a group unlocks a border style for the title screen file card. The book UI shows the prize silhouette on
each page header so there is always a visible next goal.

**C. Stickers are placeable (P2).** A **Sticker Sheet** mode: earned stickers can be stuck on the hub's Sticker Wall
freely (position, rotation, size) and on your satchel icon and file card. The wall becomes a player-made trophy
display. The placement engine is the 2D cousin of making.js's ghost.

**D. Maker-defined stickers (P1).** `GameProject.stickers: [{ id, label, desc, icon, shape, when:<rule trigger>, if:
[...], reward }]`, authored in the game editor with the same sentence cards as rules. Up to 60 per game, shown as extra
pages titled with the game's name, stored in that game's `GameSave`. A rule action `awardSticker` covers anything the
declarative form cannot. This gives every maker an achievement system for free.

**E. Hints and tracking (P2).** Locked stickers show a hint after three views; a "pin" puts one sticker's progress on
the HUD; near-miss toasts ("Not a Scratch: so close, 1 hit taken") once per level.

Juice: unlock = sticker peels in from the screen corner with a paper rip sound, slaps down with a squash, glitter count
ticks; page completion plays a page-turn flourish and the prize pops out of the book.

---

## 5. Townsfolk, dialogue, shops, quests, town

### 5.1 Audit

Files: `src/systems/npc.js` (595), `src/systems/shop.js` (213), `src/systems/objectives.js` (283),
`src/franchises/_base/quests.js` (283), `src/ui/hud/questlog.js`.

| What | Count | Honest assessment |
|---|---|---|
| Townsfolk | 32 (20 in quests.js, 12 in franchise files); several franchises have 0 to 2 | Looks and voices are good. |
| Behaviours | idle anim (6 kinds), wander radius, flee when hit, escort-follow, auto-take delivery, proximity bark | No schedule, no home, no job, no memory, no reaction to weather, time, the player's hero, pals or outfit. |
| Dialogue | `|`-separated lines, `{Label>Channel>Reply}` choices | No branching depth, no conditions, no variables. PLAN3 3.7 specifies trees; this doc specifies what goes in them. |
| Quests | 12 objective types in a flat per-level list with `activate` / `reward` channels, `group`, `optional`, `sparks` | No multi-step chains, no branching, no fail states, no cross-level quests, rewards are a channel or sparks only. |
| Shops | 5 stalls; 4 slots; stock string; `auto` fill | Per-level economy, nothing persists, no restock, no selling, no shop personality. |
| Town parts | 5 quest items, quest flag, snap camera | No houses with interiors, no notice board, no bank, no inn, no services. |

### 5.2 Townsfolk behaviour: Routines (P1)

A **Routine** is a list of timed stops driven by `ctx.clock` (or a fixed order when the clock is off):

`routine: [{ at: 'dawn'|'day'|'dusk'|'night'|hour, go: '<spot name>', do: '<activity>', say?: '<bark set>' , if?: cond }]`

- **Spots** are a new tiny part, `npc_spot` (named marker with a facing and an activity hint), so makers place where
  NPCs stand, sit, sleep, sweep, fish. NPCs walk between spots along the ground (straight-line steer with obstacle
  hop is enough in authored towns; if a `path_track` named `<npc>:<spot>` exists it is used).
- **Activities** (target 24 animations on the shared townsfolk rig): stand, sit, sleep, sweep, hammer, water plants,
  fish, read, carry box, sell (behind counter), cook, sing, dance, wave, lean, look through spyglass, shiver, hold
  umbrella, cheer, cower, argue (paired), play catch (paired), feed birds, patrol with lantern.
- **Conditions** on steps: weather (shelter under roofs in rain; `umbrella` prop appears), flags (after quest done,
  the baker moves to the rebuilt shop), festival flag (everyone goes to the plaza).
- **Editor UX**: on an NPC, a day strip with four phase columns; drag a spot name into each. Presets: Shopkeeper,
  Farmer, Guard, Child, Night Owl, Wanderer, Homebody. A preset plus placing a `home` and `work` spot is a complete
  routine in three clicks.

**Reactions (P1).** A table of small context barks and behaviours every NPC gets for free, overridable per NPC:

| Stimulus | Default reaction |
|---|---|
| Rain starts | runs to nearest roofed spot, bark from "rain" set |
| Night | yawns, goes home if it has one |
| Player's pal nearby | coos; child archetype follows the pal for 5 s |
| Player wears a silly hat / disguise | comment line |
| Player hero is from NPC's franchise | greets by name |
| Player holds an item the NPC `likes` | "Ooh, is that for me?" prompt (gift) |
| Foe within 8 m | cower; guard archetype confronts |
| Player jumps on their head | squash, grumble; three times = they give you a coin to stop |
| Player breaks their stuff | scold; shop prices +10 % for the level |

**Friendship (P2).** Each named NPC has hearts 0 to 5 in `GameSave`. Sources: talking daily, gifts (each NPC has 2
loved, 3 liked, 1 disliked material/dish), finishing their requests. Thresholds unlock: 1 a new dialogue topic, 2 a
recipe or costume piece, 3 a discount or service, 4 their personal quest, 5 a keepsake collectible (section 11). This
is the cosy-village backbone and reuses the gift loop already present as `wants`.

**Archetypes with services (P1 for 8, P2 for the rest).** An NPC def or instance can carry a `service`:

| Service | What talking opens |
|---|---|
| Shopkeeper | shop (5.4) |
| Tinker | gadget upgrades without a lathe; repairs |
| Cook | turns 3 ingredients into a random dish; teaches a recipe per friendship heart |
| Pal Minder | roster, renaming, expedition board, skill tutor |
| Tailor | costume shop + Mirror Booth |
| Ferryman / Coach Driver | fast travel between discovered `travel_stop` parts in the level or to linked levels |
| Fortune Teller | hints: points the camera at the nearest missed collectible for a fee |
| Banker | stores sparks across levels; pays 5 % interest per level cleared (cap) |
| Innkeeper | rest: heal, set clock to dawn, save point |
| Postmaster | delivery jobs board (repeatable quests) |
| Guard Captain | bounties on named foes |
| Curator | accepts collectibles for the museum, pays set bonuses |
| Mayor | town projects (blueprint sites) and the festival trigger |
| Rival | challenges: race, duel, pal battle, card game (uses kits) |

Target NPC count: **6 townsfolk per franchise (96) + 24 generic archetype NPCs = 120**, each franchise's six covering
shopkeeper, quest-giver, child, elder, oddball, rival (matches PLAN3 section 5).

### 5.3 Dialogue content plan

PLAN3 defines the tree format. What makers need on top:

- **Conditions and effects vocabulary (P1):** `if` on flag, var compare, item held / in bag, hero, pal tag in party,
  clock phase, weather, friendship ≥ n, quest state, sparks ≥ n, outfit set, times talked. `set`/`do`: flag, var,
  give/take item or sparks, start/advance quest, open shop/service, play cutscene, friendship ±, teach recipe, any rule
  action.
- **Topics (P2):** a hub node listing unlocked topics ("About the storm", "About your sister") so NPCs feel like they
  hold knowledge without the maker hand-wiring a tree.
- **Templates (P1):** eight starter trees in the dialogue editor: Greeting, Shop Pitch, Fetch Request, Riddle (three
  wrong answers), Rumour (points at a secret), Gate Guard (needs item/flag), Teacher (gives recipe once), Gossip
  (rotating lines by day). Each franchise ships its six townsfolk already using these.
- **Emotes and staging (P2):** `emote: happy|sad|angry|shock|think|laugh` per node (head icon + rig pose + voice pitch
  shift), `face: player|spot|npc`, `camera: two-shot|over-shoulder|wide`.
- **Bark sets (P1):** every NPC has sets `idle, rain, night, hurt, thanks, festival`; the default sets are filled from
  its franchise so no NPC is ever silent.

### 5.4 Shops with character (P1 unless marked)

| Feature | Spec |
|---|---|
| Stock list | unlimited rows (scrolling list on MenuNav) with categories; row = `{give, price, qty, restock:'never'|'level'|'day', if}` edited in a table, not a string (string still parses) |
| Sell | sell materials and duplicates; each shop has `buys: [categories]` and a price factor |
| Currencies | sparks (default), any collectible id, or barter (`price: {wood:3}`); a stall can be coins-only or Glitter-only |
| Shop types (12) | General, Gear Smith, Spell Nook, Tinker's Cart, Seed & Feed, Costume Trunk, Pal Supplies, Black-Cat Market (night only, rare stock, sells secrets' locations), Travelling Peddler (appears on a path on some days; random rare), Vending Tube (no keeper, exact change), Fishmonger (buys catches), Curio (sells collectible duplicates you are missing, at a premium) |
| Haggle (P2) | optional 3-round higher/lower mini-game per purchase: ±20 %; keeper personality sets how hard |
| Loyalty (P2) | every 5 purchases adds a stamp; 3 stamps = a free pick from a prize shelf |
| Sales | rule action `shopSale {shop, pct}`; weather and festival hooks (umbrellas up 50 % in rain) |
| Persistence | stock and stamps in `GameSave` when in a game |
| Try before you buy (P2) | gear rows have "Try": 20 s with the item inside the shop's zone |

### 5.5 Quests

PLAN3 budgets a quest editor with 14 step types. Proposed list and structure (P1):

**Quest record:** `{ id, name, giver, steps:[...], branches?, rewards:[...], fail?, repeat?:'no'|'daily'|'always',
scope:'level'|'game', needs?: cond }`. Steps run in order; a step may be `any of` / `all of` a set. State lives in
`GameSave` for game-scope quests so a chain can span levels.

| # | Step type | Notes |
|---|---|---|
| 1 | Go to | zone or NPC or level; optional "by clock phase" |
| 2 | Talk to | with optional required topic |
| 3 | Collect | tag/count; group-aware (uses Groups) |
| 4 | Bring | item to NPC or pad; from bag or carried |
| 5 | Defeat | tag/count/named foe; optional "unseen" / "with element" / "with pal" |
| 6 | Escort | NPC to spot; with ambush rule hook |
| 7 | Follow / Tail | stay within 12 m of a walking NPC unseen (stealth) |
| 8 | Photograph | tag; optional "at night" / "while it does X" |
| 9 | Craft / Build | recipe id or blueprint site |
| 10 | Use ability | tag at zone ("water the three sprouts", "light the beacons") |
| 11 | Win activity | race, match, pal battle, card duel, micro-game, time trial |
| 12 | Wait until | clock phase, weather, flag (with a "sleep at inn" shortcut) |
| 13 | Choose | a dialogue choice that branches the quest |
| 14 | Protect / Survive | keep an NPC or object alive for a time or through waves |

**Quest templates (P1, 16 one-click presets):** Lost & Found, Delivery Round (3 stops, timed), Pest Control, Missing
Pet (sniff trail), Recipe Hunt, Rebuild (blueprint), Night Watch (stealth tail), Photo Safari, Rescue (escort + ambush),
Treasure Map (riddle steps), Rival's Dare (win activity), Festival Prep (four mini-fetches from four NPCs), Weather
Wish (make it rain on the farm), Ghost's Request (only at night), Heist (steal an item unseen and return), Champion's
Road (three activities in a row).

**Rewards:** sparks, items, recipe, costume piece, pal egg, hero unlock, friendship, sticker, flag, shop discount,
choice-of-three.

**Quest surfacing (P1):** Notice Board part (lists available quests in a town with giver portraits), `!` / `?` head
icons (the icon pool exists in stealth.js), quest log with step checklist and a "track" pin that draws a compass chevron
on the HUD edge, map pins. Fail and abandon are supported and never soft-lock (a failed quest returns to the board).

### 5.6 Town kit (parts; P1 for the first two rows)

| Group | Parts |
|---|---|
| Buildings with doors | House (3 sizes), Shopfront, Inn, Workshop, Barn, Tower — each in the level's franchise style, with a real walk-in interior when scaled ≥ 1, or an `interior: link target` prop for a separate small level |
| Civic | Notice Board, Town Bell (rings phases; rule trigger), Well (fast travel between wells), Mail Box (deliveries), Signpost (auto-labels directions to named spots), Street Lamp row tool, Market Awning, Bench (sit; time passes faster), Fountain |
| Life | npc_spot, travel_stop, Stage (festival), Garden Plot, Fishing Pier, Pal Trough |
| Dressing | fences, cobble paths (terrain_ribbon preset), bunting on a path, laundry lines, crates, carts |

**Town events (P2):** `festival` game flag bundles: bunting appears, NPC routines switch to plaza, stalls open with
sale prices, a micro-game booth row unlocks. One rule action (`festival on/off`) so a maker gets a living-town payoff
for a story beat with one card.

---

## 6. Weather, clock, tide

### 6.1 Audit

Files: `src/systems/weather.js` (188), `clock.js` (108), `tide.js` (178), `src/franchises/_base/worldfx.js` (656, 19
parts).

| System | What it does to *play* today | Gap |
|---|---|---|
| Weather (6 kinds) | wind pushes gliders and light props; storm lightning hits tall metal; snow + `cold` drains warmth; fog lowers visibility (for the player's eyes only) | Rain does nothing mechanically (`wet` is a flag few parts read). Fog does not affect enemy sight. No heat, no sandstorm, no weather schedule or forecast. One weather per level plus zones. |
| Clock | 4 phases, signals `time:*`, lamp halos; parts: sun dial, moon altar, day/night door, fireflies, sunflower | Night changes nothing about foes, NPCs, collectibles or platforming unless the maker wires a channel by hand. |
| Tide | one sine-wave level-wide plane, `tide:high/low` signals, floaters, air meter | Good primitive. Wave 1 water replaces the single plane; no tide-specific content (tide pools, exposed paths) exists as parts. |
| Parts | 19 | Rainbow bridge and campfire are the only ones where weather is a puzzle element. |

### 6.2 Weather that changes the rules (P1)

Give every weather kind a consistent, learnable effect on surfaces, fire, water, foes and stealth. Makers can switch
any row off in level settings (`weather.effects: {...}`), but defaults are on so weather is never just a filter.

| Weather | Surfaces | Elements | Water | Foes / NPCs | Stealth | Materials |
|---|---|---|---|---|---|---|
| Clear | — | — | — | — | — | — |
| Rain | puddles form in `basin`-flagged dips; clay and metal get slick (grip −40 %) | open fires go out; shock conducts through puddles | pools and rain barrels rise slowly; Rain Bottle fills; mud patches become bog | fire foes weaken; slug/frog types appear; NPCs shelter | footstep noise radius −40 %; vision range −20 % | Rain Pearl |
| Storm | as rain | lightning: strikes highest metal or rod; charges sockets; shatters Bolt-glass sand | waves on open water (bob amplitude) | flying foes grounded | thunderclap masks all noise for 1.5 s (telegraphed by the flash) | Bolt Glass |
| Snow | snow layer builds on flat tops (visual + soft landing: no fall damage ≤ 12 m); footprints | fires melt a clear ring; water surfaces freeze over after 20 s | frozen pools walkable; ice breaks under `heavy` | cold foes strengthen; lizard types sluggish | footprints: sentries follow tracks for 10 s | Snowmelt |
| Wind | light props roll; dust | spreads fire downwind; blows out candles | surface current along wind | small flyers pushed off path; paper foes tumble | noise carries downwind (+50 % radius) and dies upwind | Cloud Fluff drifts in |
| Fog | — | — | — | foes lose sight beyond 6 m; ghosts appear | vision range ×0.4 for everyone, including the player's lock-on | — |
| **Heat** (new) | sand/metal `hot` after 20 s in sun (hurt unless moving or shaded) | fire spreads faster; ice melts | puddles and shallow pools evaporate (level drops) | foes seek shade | heat shimmer: vision −15 % at range | Sun Glass |
| **Sandstorm / Blizzard** (new, wind + fog + damage tick outside shelter) | drifts build against walls: new ramps | — | — | all foes take cover | near-zero vision | franchise material |
| **Starfall** (new, night-only gentle event) | — | — | — | star critters appear | — | Stardust Grit lands as pickups |
| **Rainbow hour** (after rain ends, 30 s) | rainbow bridges solidify (existing part generalised: any `rainbow`-flagged part) | — | — | NPCs come out, cheer | — | — |

Implementation notes: surface effects key off collider flags (`basin`, `metal`, `clay`, `soil`, `sand`) set by terrain
materials (Wave 1 terrain), not regexes on part ids (the current `METAL_RE` approach). `ctx.weather.at(pos)` returns the
local state (zones already push/pop), plus `sheltered(pos)` via one upward ray, cached per entity for 0.5 s.

**Forecast and schedule (P1).** Level setting `weather.schedule: [{kind, minutes}] | 'random from: [...]'` with a seed;
`sky_controller` gains the schedule editor (a strip of coloured blocks). HUD forecast chip (next change + countdown)
when the maker enables it; a Weather Board part shows the forecast in-world. Rule trigger `weatherChanged`, existing
action `weather`.

### 6.3 Weather and time parts: 19 → 60 (P1 = 24)

| Part | Behaviour |
|---|---|
| Puddle Basin | fills in rain (walkable shallow → swimmable), drains in heat; `level` drives a channel value |
| Thirsty Sprout family | Beanstalk (climb), Lily Stack (platforms), Bounce Shroom, Bramble Gate (grows shut) — grow one stage per 10 s of rain or per `douse` |
| Water Wheel / Rain Gutter / Cistern | rain or current → channel power; gutter routes rain to a cistern that floats a platform |
| Mud Patch | dry: solid; wet: slows and swallows props; frozen: slick |
| Sun Lens / Solar Petal | by day focuses a beam (`burn` at focus; rotatable); petals open as platforms in sun, close at night or under cloud |
| Shade Sail | makes shade (heat-safe, hides from sun sensors) |
| Moonstone Platform | solid only at night; Sunstone the reverse; Twilight Stone only at dawn/dusk (brief windows = timing puzzle) |
| Night Bloom Bridge | petals unfurl at night into a path |
| Star Chart Pedestal | at night, rotate to match constellations (sky has 6 authored patterns) → channel |
| Shadow Sundial | the pillar's shadow points at a buried secret at one hour; dig there |
| Wind Sock Gate, Pinwheel Lift, Sail Cart, Dandelion Puffs | wind-driven movers: lift height ∝ wind speed; cart on rails runs downwind; puffs carry you along the wind vector |
| Kite Anchor | in wind, a kite line rises: climbable rope whose lean follows the wind |
| Chime Tree | plays notes in wind order; a melody lock listens for a sequence (wind direction puzzle with wind_vane control) |
| Tesla Tree / Storm Battery | stores a lightning strike as N seconds of channel power; Jump-Start Coil can top it up |
| Snow Drift Maker, Icicle Row, Thin Ice Sheet, Snowball Roller | drifts make ramps over time; icicles fall on noise; thin ice breaks on second step; push a snowball: it grows, becomes a `heavy` weight or a step |
| Warm Stone / Hot Spring | melts a ring; heals; steams (cover for stealth) |
| Fog Horn Tower / Lighthouse | lighthouse beam cuts a fog-free cone that sweeps; hidden platforms only visible in the beam |
| Tide Pool, Barnacle Stair, Mooring Post, Sea Cave Door, Stranded Hull | tide-specific: pool keeps water at low tide (with collectibles), stairs exposed at low, post floats a tethered platform up its pole, door only reachable at one tide, hull floats free at high |
| Tide Bell / Moon Dial | player-operated tide and clock controls with maker-set limits (uses rule actions `waterLevel`, clock skip) |
| Weather Altar set | offer a material to call a weather for 60 s (maker lists allowed kinds) |
| Almanac Stand | collectible log of which weather × time combos the player has seen in this game |

### 6.4 Clock depth (P1)

- **Night is a different level.** Per-part `$when: { phase: [...], weather: [...] }` (a tiny extension next to
  `$hidden`): the part only exists in those conditions, with a fade. Editor toggle "Preview: night / rain" to see both
  layouts. This one prop gives makers day/night enemy sets, night-only collectibles and tide-dependent routes with no
  rule cards.
- Default behaviours by phase: nocturnal foes flag (`$ai.active: 'night'`) sleep by day with `zz` icons (stompable
  bonus); sentries carry lanterns at night with shorter, brighter cones; shade foes cannot enter lit areas.
- Player sleep: Inn/Bedroll/Bench advance time. Calendar (P2): day counter in `GameSave`, weekdays 1 to 7 for shop
  restock, peddler visits, festival dates and NPC weekly routines.

### 6.5 Weather-driven puzzle patterns (authoring cookbook; ships as 8 template rooms, P1)

1. **Fill and float**: rain gutter → cistern → raft rises to the ledge. Player controls it with a Weather Altar.
2. **Freeze the fall**: snow (or Ice Lolly Wand) freezes a waterfall into a climbable wall; heat melts it to restore the
   water wheel that powers the exit.
3. **Storm circuit**: place Lightning Rods (wand piece) so a strike chain reaches the Storm Battery.
4. **Downwind fire**: set wind direction with the vane so fire crosses tinder to the far brazier but not to the bridge.
5. **Shadow hour**: turn the sun dial until the Shadow Sundial points at the dig spot.
6. **Low-tide dash**: Barnacle Stair and Tide Pool route with a timer set by the tide period; Tide Bell as checkpoint.
7. **Fog and beam**: sneak across a yard in fog; the lighthouse beam both reveals platforms and exposes you.
8. **Two-sky room**: Moonstone and Sunstone platforms interleaved; an Hourglass Charm with two charges.

---

## 7. Stealth

### 7.1 Audit

Files: `src/systems/stealth.js` (339), parts in `src/franchises/_base/creatures.js`.

- Model: vision cones (default 10 m / 100°), suspicion meter, three states (calm / curious / alert), noise events,
  bushes and a hiding barrel, x2.5 sneak attacks, cone decals. A good core.
- Content: **five parts** (barrel, bush, alarm bell, sentry tower, lantern guard). One guard type with `patrol` length
  and `sight`. No tools for the player except crouch. Light and dark are not modelled. No fail rules, no rating, no
  non-lethal options, no "search" phase, no hearing-only or sight-only viewers.

### 7.2 Model upgrades (P1)

| Upgrade | Spec |
|---|---|
| Light | visibility multiplier from light level at the player's position: daylight 1, shade 0.7, night 0.45, lit by lamp 1.2, Lantern in hand 1.5. Sources: clock, `light_zone` volumes auto-generated from lamp parts, shade volumes. Lamps can be doused, shot out or switched by channel |
| Search state | after losing the player: `search` (walks to last-seen, checks up to three nearby hiding spots, 8 s), then returns. Hiding in a spot a searching guard checks = caught |
| Senses per viewer | `$ai.senses: { sight:{range,fov}, hearing: mul, smell?: range }`: deaf lookouts, blind listeners (alert on any noise; sneak past by standing still), sniffers (follow your trail unless you cross water) |
| Communication | alerted viewers shout: others within 12 m go curious. Alarm parts escalate to `lockdown` (rule trigger) |
| Body language | cone decal colour already shows state; add a rising three-note sting per state, a suspicion arc above heads, and an edge-of-screen eye indicator pointing at whoever is seeing you |
| Rules | level setting `stealth.onSpotted: 'chase' | 'restart checkpoint' | 'fail' | 'alarm rule'`, `ghostBonus` (no alerts), `maxAlerts` |
| Patrols | guards use `$ai` path/pace/sentry modes from PLAN3 3.3 with per-node `wait` and `look` angles; deterministic so stealth rooms are replay-testable |

### 7.3 Watchers: 2 → 16 (P1 = 8)

| Watcher | Behaviour |
|---|---|
| Lantern Guard (existing) | patrol + cone |
| Searchlight Tower (existing) | sweeping light; props: arc, speed, pause |
| Snoozer | asleep; wakes on noise within radius; snore rhythm shows when its hearing dips |
| Peeper Plant | stationary, 360° but only blinks open on a beat (period prop) |
| Watch Hound | smell trail follower; distracted by food |
| Lookout Owl | high perch, long narrow cone, turns head 90° at intervals; night only |
| Mirror Eye | wall camera with a fixed cone; can be blinded by smoke, paint or a Mirror Post bounce |
| Laser Grid | beams by channel/timer; touching = alert at source |
| Squeaky Floor / Gravel Strip / Bell Curtain / Crow Flock | noise hazards: walking (not sneaking) rings them; crows scatter loudly if approached fast |
| Sweeper Bot | follows a path, cone forward, reverses on bump; can be ridden on top unseen |
| Sentry Pair | two guards who face each other while chatting; cones open when one leaves on its routine |
| Spotter Drone | flies a path; calls ground guards instead of chasing |
| Ghost Butler | sees only moving things (stand still to vanish from it) |
| Toll Troll | not hostile: blocks a door, moves if bribed, distracted, or shown a disguise |
| Portrait Eyes | watches only while you are not looking at it (camera-facing check) |
| Tattle Bird | harmless; if it sees you it flies to the nearest guard and brings it back |

### 7.4 Player stealth tools and spots (P1 = 12)

| Tool / spot | Function |
|---|---|
| Crouch-sneak (existing) | plus: sneaking against a low wall auto-hugs; peek with look input |
| Hiding spots: barrel, bush (existing), Tall Grass field (brush-painted), Locker, Hay Cart (moves on a path: ride it past guards), Curtain, Statue Niche (stand still in pose), Under-table crawl, Hanging Beam (hang from bars above cones) | each `hideSpot` flag + capacity; some one-way |
| Throwables: Pebble (noise at impact), Squeak Toy (noise for 5 s), Stink Puff (guards leave the area 8 s), Snack (hounds and snoozers) | all craftable or pickup |
| Gadgets (section 1.3) | Hush Slippers, Smoke Puff, Decoy Cutout, Tin Whistle, Spyglass tagging, Clockwork Mouse, Snap Trap Box, Paint Sprayer |
| Disguises (3.5) | faction outfits; blown by running, attacking, bumping, or a Watch Hound |
| Non-lethal takedowns | from behind while unseen: Bonk (sleep 20 s, `zz`), carry and hide sleeping guards in a locker; pal Chime skill |
| Pickpocket | from behind: take a guard's key, note or pass; fails if suspicion > 30 % |
| Environmental | cut a chandelier rope, switch off lamps by channel, open a steam valve for cover, call fog with a Weather Altar |
| Pals | Decoy, Chime, Squeeze, Glow (bad idea: raises your visibility, teaches the light rule) |

**Stealth scoring (P2):** end-of-level card rows: times seen, alarms, takedowns, time; ranks Shadow / Sneak / Loud.
Feeds stickers and optional star conditions. **Heist template (P2):** a level template with a vault item, a
`stealth.onSpotted: alarm rule` lockdown that closes shutters and starts a 60 s escape timer.

---

## 8. Logic gates and signals

### 8.1 Audit

Files: `src/play/Signals.js` (43), `src/franchises/_base/logic.js` (880).

- Gates and processors: AND, OR, XOR, NOT, latch, toggle, delay, pulse, timer, counter, random, sequencer, relay,
  compare (14). Sensors: player zone, enemy sensor, pressure plate, item plate, tripwire, lever (6). Outputs: bulb,
  buzzer, display, spawner (4). Plus camera/cutscene/wave/mutator parts. Editor gizmo draws channel wires.
- This is the most complete system in scope. Weak spots: only booleans are first-class (a numeric side value exists via
  `setValue` but few parts use it); the sensor list is small; there is no way to package a circuit; channel wires only
  draw when a logic part is selected; nothing teaches it.
- PLAN3 3.2 adds rule cards. The two must not compete.

### 8.2 Positioning (P1)

**Rule cards are for cause and effect; logic parts are for machines the player can see and touch.** Both speak
channels. The Rules panel lists logic parts' channels; a logic part can be converted to an equivalent rule card and
back where one exists ("Show as card"). Docs and tutorials say: start with a card; reach for parts when the player
should *see the mechanism* (a visible wire lighting up is feedback) or when you want analogue values.

### 8.3 Content plan

**A. Analogue channels (P1).** Promote the numeric side value: every channel has `value` (0..1 or any number) and
`on = value > 0.5`. Wires for analogue channels pulse faster with value.

| New part | Function |
|---|---|
| Dial / Slider (player-operated) | sets a value 0..1; props: steps, spring-return |
| Weight Scale | value = mass on it (props, pals, player with Anvil Boots) |
| Light Meter, Rain Gauge, Wind Meter, Tide Ruler, Clock Hand, Thermometer | world state → value |
| Distance Eye | value = distance to nearest player/foe/tagged prop |
| Counter Tally (group-aware) | value = collected / alive / broken count of a `$group` |
| Maths block | add, subtract, multiply, min, max, average, map range, threshold with hysteresis |
| Smoother / Ramp | ease a value over time |
| Driven outputs | any part with `$motion` can take `speed from channel` or `position from channel` (0..1 along its path); lamps take brightness; water takes level; doors take open fraction; music takes intensity |

Position-from-channel alone unlocks cranks that raise bridges by degrees, scales that balance two platforms, and sun
dials that drive real machinery.

**B. More sensors (P1 = first 10).** Look-at sensor (camera faces it), Speed gate (passes above/below a speed), Height
sensor, Element sensor (burn / freeze / shock / douse), Ability sensor (tag used in zone), Hero sensor, Pal sensor
(skill/species), Item-in-bag sensor, Coin slot (pay N sparks → pulse), Sound sensor (stealth noise), Sight sensor
(any watcher alert), Key rune (accepts a named key item), Combo lock (3 to 5 dials → ON when matched), Simon pad (plays
a sequence; ON when repeated), Tap code plate (stomp rhythm), Photo sensor (snap camera photographs tag).

**C. Memory and flow (P2).** State wheel (N named states with transitions on pulses: a visible finite-state machine,
each state has its own output channel), Queue (delays pulses in order), Stopwatch (value = seconds between two pulses),
Once-per-save latch (persists in `GameSave`), Randomiser with seed and weights, Clock divider (every Nth pulse).

**D. Visible plumbing (P2).** Decorative but functional: Spark Wire (drawn along a path; the pulse visibly travels at 12
m/s, so distance = delay, and it can be cut by `cut` or bridged by a metal prop or a puddle), Cog Train (mechanical
equivalent; can be jammed with a prop), Pipe Whisper (carries stealth noise to the other end). These make circuits into
level geometry the player can sabotage or repair.

**E. Chips (P1).** Select a set of logic parts → "Pack as Chip": one box with named input and output pins and a label.
Chips save to the maker's palette and copy between levels. Ship **20 prefab chips**: Timed Door (plate → open 5 s with
ticking), Two-Key Door, Combination Vault, Alarm System (any-of-N sensors → latch → siren + lamps, reset lever),
Elevator Call, Wave Arena (seal doors → waves → reward), Traffic Light sequence, Day/Night Switcher, Tug-of-war score,
Reaction Race (first of two plates), Coin-op Ride, Hot Potato timer, Hidden Switch Hunt (N of M), Morse Lock, Battery
Relay (carry battery → socket), Conveyor Sorter, Lights-Out grid (3×3 puzzle), Sliding Order (step plates in order),
Countdown Bomb (defusable), Checkpoint Gauntlet (timer extends per gate).

**F. Debug and teaching (P1).** In play-test: F9 rule log (PLAN3) plus an overlay that draws live wires and channel
values in world. Editor: channel names autocomplete and can be renamed everywhere at once; unused or never-driven
channels are flagged. Five "Sparkwire School" tutorial rooms in the meadow challenge pack.

---

## 9. Breakables

### 9.1 Audit

File: `src/systems/breakables.js` (353). Nine franchise materials (meadow … champ; **seven franchises have none**) ×
three sizes (chunk 1 m, block 2 m, wall 4×2×1) = 27 parts. `breakBy` presets (any / heavy / sharp / fire / explosive /
pound), crack stages, drops, respawn, signal on break, and structural collapse with cascades. Three material gimmicks
(powder kegs explode, crypt releases a wisp, foam is soft).

Strength: structural collapse is real physics-lite fun. Weakness: three box sizes only; six of nine materials are
visual variants of "takes N hits"; nothing regrows or reacts to elements beyond `fire`; nothing persists.

### 9.2 Plan

**A. Coverage and shapes (P1).** All 16 franchises get a material (add crumb Biscuit, frost Packed Snow, fold Card
Stock, dune Sandstone, stomp Model Tower, carni Balloon Block, cloud Cumulus Puff). Breakable becomes a **behaviour any
terrain shape can take**: terrain parts gain `breakable: {material, hp, by, drops, respawn, structural}` so slopes,
arches, pillars, bridges and poly prisms can crumble. Keep the three legacy defs as presets. Sizes scale freely; hp and
debris count derive from volume.

**B. Each material is a behaviour (P1 for the first 10).**

| Material | Distinct behaviour |
|---|---|
| Crate (meadow) | baseline; floats in water; can be carried when 1 m |
| Hull Glass (star) | transparent; shatters to `sing` (Tuning Fork) and sharp hits; shards hurt bare feet for 3 s |
| Rubble Stone (realm) | heavy only; falling pieces crush; leaves a rubble ramp instead of vanishing |
| Sandcastle (tide) | dissolves when the tide or any water touches it; rebuilds itself at low tide |
| Powder Keg (gulch) | explodes; chain reactions; fuse variant lit by `burn` with a visible 3 s fuse |
| Crypt Block (gloom) | releases a wisp; reforms after 10 s **only in darkness** (stays gone while lit) |
| Amber (fern) | melts to `burn` and frees whatever is frozen inside (item, critter, NPC) |
| Neon Glass (volt) | unbreakable while its channel is ON (powered shield); brittle when OFF |
| Foam (champ) | soft; bouncy until broken |
| Biscuit (crumb) | crumbles a bite per stomp (4 stages: makes its own stairs); soggy and weak in rain |
| Packed Snow (frost) | melts near fire/heat; regrows in snow weather; rollable into a snowball when chunk size |
| Card Stock (fold) | `cut` only; folds flat instead of breaking: becomes a bridge in the hit direction |
| Sandstone (dune) | wind and sandstorms erode it one stage per 20 s; pound cracks it |
| Model Tower (stomp) | only breaks to giant-scale actors or `heavy`; topples as a whole in the hit direction and bridges gaps |
| Balloon Block (carni) | pops to any hit with a loud noise (stealth!); pops in chains; floats up if untethered |
| Cumulus Puff (cloud) | you fall through unless it rained on it recently (dense); disperses to `gust`, reforms after 6 s |

**C. New breakable kinds (P2).**

| Kind | Function |
|---|---|
| Cracked Wall / Floor | secret-hiding variants: subtle crack decal, needs a specific `by`; Sniff and Truffle Compass detect them |
| Weak Point Boulder | only breaks when hit on a marked face (aim puzzle) |
| Ore Vein | breakable that is also a gather node, multi-stage, drops franchise materials |
| Regrowing Bramble | `cut`/`burn`; regrows in rain |
| Support Beam | break it to collapse a whole `$group` structure (authorable demolition) |
| Piggy Vault | takes many hits, sprays coins per hit, timer-based bonus |
| Loot Urn rows, Signboards, Fences, Windows | small dressing breakables with per-franchise looks; cheap pooled debris |
| Breakable Bridge Plank | breaks after N crossings or under `heavy` |
| Ice Sheet on water | covers a pool; pound to break a hole and dive |

**D. Systems glue (P1).** Rule triggers `broken` (exists in PLAN3) with group counts ("when all 4 supports are
broken"); `$pid` so a broken secret wall stays broken in the save; drops table editor (`drops: [{id, n, chance}]`
replacing the six-option select) with loot presets; satchel `BREAK_DROPS` extended to all 16 materials.

Juice: per-material debris shapes (planks, shards, crumbs, paper curls, snow puffs), three-stage crack decals, camera
micro-shake scaled by volume, a pitch ladder on chain breaks, slow-motion 0.15 s on a Support Beam collapse.

---

## 10. The Attic hub and link doors

### 10.1 Audit

Files: `src/systems/hub.js` (211), `src/franchises/_base/w7_hub.js` (457), `src/ui/hud/hub.js`.

- `hub_portal` (toy box → a showcase, returns you in front of it) and `link_door` (→ saved level or showcase, with
  carry-over of gear, deck and pals via `registerCarrier`). Eight attic scenery parts. The Attic showcase has a box per
  franchise and a mode island.
- It is a **menu you walk through**. No locks, no progress display, no reason to explore it, no change over time. The
  scenery kit builds exactly one room. Link doors have no entrance names (PLAN3 adds `entry_point` and
  `game:<level>#<entrance>`), no requirements, no completion badge.

### 10.2 Hub authoring kit (P1 unless marked)

| Part | Function | Key props |
|---|---|---|
| Level Door family (replaces/extends `link_door`) | 8 looks: Toy Box, Painting (jump in), Storybook (opens, you shrink in), Wardrobe, Pipe, Rocket Pad, Mirror, Mouse Door | `target`, `entrance`, `needs` (see below), `carry`, `showProgress`, `preview` |
| Door Requirements | a door can need: N of a collectible, a flag, a key item, an ability tag, a hero, a cleared level, a clock phase. Shown on the door as an icon and count; first failed attempt explains it in a toast | `needs: [{kind, id, n}]` |
| Progress Plaque | auto-generated above any door: level name, stars earned / total, collectible ticks, best time medal | on by default in games |
| Preview Diorama (P2) | a small live thumbnail of the target level's cover shot in the doorway | — |
| Star Pedestal / Tally Gate | spends or counts collectibles to open a route (count stays, or is consumed: maker's choice) | `collectible`, `n`, `consume` |
| Warp Pads | paired fast travel inside a hub or level, unlocked when both ends are touched | `link`, `$pid` |
| Shortcut Parts | one-way gate, kick-down ladder, unlockable lift: persistent once opened | `$pid` |
| Trophy Shelf | shows won trophies, boss mementos, rare collectibles as physical objects; slots fill as flags set | `slots: [{flag, part}]` |
| Hub NPC hooks | NPCs with `appearsIf` flag (rescued townsfolk move into the hub); routines work in hubs | — |
| Hub Unfolding | any part with `$when: {flag}` or the rule action `appear`: bridges, wings and rooms open as the save progresses; ship a "Reveal" cutscene preset (camera pans to the new thing, sparkle build) | — |
| World Map Table | interact to open the WorldMap UI (PLAN3 3.7) from inside the hub; pins show doors | — |
| Jukebox, Photo Wall, Sticker Wall (4.2), Wardrobe, Pal Ranch (2.4), Museum cases (11.3), Bank, Home plot | services that make the hub worth returning to | — |
| Secret Seam | a door that only appears when the game's collectible total passes a threshold: the post-game wing | — |

**Hub scenery (P1):** the attic kit grows from 8 to 60 parts (rafters, dormers, trunks, book stacks as stairs, model
railway on a path, dust-mote light shafts, toy shelves as platforms), and **each franchise gets a 12-piece hub set**
(plaza floor, gateway arch, fountain, signpost, lamp, banner, bench, two facades, podium, planter, door frame) so hubs
are not attic-only.

**Hub templates (P1):** five ready hubs in the game editor's "New world" flow, each a different structure a maker can
re-skin:

| Template | Structure |
|---|---|
| The Attic (existing, upgraded) | one room, doors along walls, central island |
| Wheel Plaza | hub-and-spoke: central fountain, six gated lanes, upper ring unlocked at 20 stars |
| Stacking Tower | vertical: each floor's doors open the lift to the next; platforming between floors |
| Island Chain | boats/bridges appear as levels clear; tide exposes two secret doors |
| Toy Town | a small open town with shops, NPC routines and doors as buildings; doubles as the RPG overworld start |

### 10.3 Carry-over rules (P1)

Replace the single `carry` bool with a per-door / per-game policy table:

| Kind | Options |
|---|---|
| Gear, spells | keep / reset to hero kit / keep only "key items" |
| Satchel bag | carry / fresh / locked |
| Pals | party follows / none / only lead |
| Hearts, sparks | carry / reset |
| Hero | same / forced / choose at door |
| Time and weather | continue game clock / level's own |

Level-select hubs want "reset"; RPGs want "keep"; the maker picks a preset (Arcade, Adventure, RPG) and tweaks.

### 10.4 The built-in Attic becomes a game (P2)

The shipped Attic should demonstrate all of this: toy boxes sealed with ribbon until their franchise's token count is
met, a rafters platforming route to a hidden skylight level, the Sticker Wall, a Pal Ranch corner, the Hall of Heroes
merged in as an alcove (pedestals fill as heroes are unlocked), a trophy shelf, and three secrets needing ability tags
earned in different worlds.

---

## 11. Collectibles and meta-progression

### 11.1 Audit

Files: `src/parts/pickups.js`, `src/parts/items*.js`, `src/core/Collection.js`, `src/systems/stickers.js`.

Pickups: coin, big coin, coin ring, coin line, blue coin, trail coin, gem, key, heart, star shard (+ shard goal), goal
star, 1-up balloon, time clock, item/mystery box, 16 franchise tokens. Persistence: tokens (unlock franchise tiers at
5/15/30) and Field Guide sightings in `toybox.collection.v1`; stickers separately. **Within a level, coins and stars
mean something; across levels, only tokens do.** No per-level completion record, no named sets, no hidden-collectible
hunt tools, no maker-defined collectibles.

### 11.2 A clear currency ladder (P1)

| Tier | Collectible | Scope | Spent on / gates |
|---|---|---|---|
| Moment | Coins → Sparks | level (bank in a game) | shops; 100 coins = a heart refill |
| Mastery | **Stars** (goal star, plus up to 6 per level from objectives, e.g. "all blue coins", "no damage", "under par time") | per level, saved | hub doors, world unlocks (`GameProject.unlocks`) |
| Exploration | **Hidden Trinkets**: 3 to 5 per level, each a named object in a set | per level, saved | set bonuses, museum, hero stars |
| Challenge | **Blue-coin trails / shard sets** (existing, now saved) | per level | one of the level's stars |
| Meta | **Glitter** (from stickers) | profile | cosmetics, hub décor, sticker sheets |
| Growth | **Hero Stars** (hero challenge doors, set bonuses) | game | Skill Sprouts (3.3) |
| Franchise | Tokens (existing) | profile | palette tiers in the editor (unchanged) |

Makers can rename and re-icon Stars and Trinkets per game (`GameProject.collectibles: [{id, label, icon, color,
perLevel}]`) and add up to 4 custom counters. All door requirements and rule conditions reference these ids.

### 11.3 Sets (P1 for A to D)

| Set | Size | How found | Completion prize |
|---|---|---|---|
| A. Franchise Curios | 16 × 8 = 128 named objects (e.g. meadow: Acorn Cap Bowl, Bent Weathervane …) | hidden in levels (maker places `curio` part and picks which, or "next missing") | franchise hub statue, a dye, 3 Hero Stars |
| B. Recipe Scraps | 60 | chests, NPC gifts, dig spots | each teaches a recipe; full set = Master Tinker apron |
| C. Costume Trunks | 100 pieces from trunks | hidden, shop, quest | outfit sets (3.5) |
| D. Pal Almanac | 96 species + forms + shimmer variants | hatch/tame | Pal titles, ranch décor |
| E. Tune Shells (P2) | 48 music tracks/stingers | hidden shells you hold to your ear | hub jukebox entries |
| F. Postcards (P2) | one per showcase level + maker levels: a photo spot (stand on the mark, frame the view) | `photo_spot` part | album page; unlocks the level's time trial |
| G. Lore Pages (P2) | maker-authored text notes in bottles/scrolls/tapes; ship 5 per franchise | `lore_note` part with text | a secret door in the franchise hub set |
| H. Keepsakes (P2) | one per named NPC at 5 hearts | friendship | Trophy Shelf item |
| I. Golden Critters (P3) | 16, one per franchise: a fast shy creature on a deterministic route that must be caught | chase | the Golden Net costume piece |
| J. Weather Almanac (P3) | 40 weather × time × franchise combos observed | play | Weather Vane Rod upgrade |

Cards (600) and furniture/fish/bugs are in `cards_home_rpg.md`; they plug into the same Collection Book UI.

### 11.4 Collection Book and Museum (P1 book, P2 museum)

- **Collection Book**: one pause-menu screen with tabs per set, silhouettes for missing entries, where-found hints,
  per-level completion percentages, and a game total. Replaces the scattered Field Guide / sticker / pal HUDs as the
  single front door (each keeps its own page inside).
- **Museum** (hub building or `museum_case` parts): donated curios appear physically on plinths; wings open at set
  milestones; the Curator NPC pays set bonuses. Makers can use cases alone as quest sinks.
- **Level-clear card** lists stars and trinkets as slots with the found ones filled, so the player sees what is left.

### 11.5 Making hidden things findable, and placing them well (P1)

| Feature | Spec |
|---|---|
| Containers | Chest (4 tiers; locked/needs key/needs tag), Buried Chest (`dig`), Bubble Cache (underwater, pops on touch), Cloud Stash (needs height), Wall Safe (combo lock), Nest (in trees: shake), Vending Capsule (pay), Mimic Chest (it runs: chase) |
| Ability Locks | one `lock` part with a `needs` tag and 16 looks (root plug, ice plug, web, dark veil, heavy plate, mouse hole …) so every tag in 0.1 has a visible, consistent lock |
| Hint tools | Truffle Compass, Sniff pal, Scout's Trail Mix, Fortune Teller, Spyglass; after a level is cleared once, a faint chime plays within 10 m of a missed trinket (toggle in options) |
| Path decoration | `$motion` on any collectible (PLAN3) + new placement brushes: line, arc, ring, spiral, along path, scatter in volume, "on beat" rows |
| Collectible behaviours | Shy (flees along a path when approached), Timed (appears for N s after a switch), Ordered (collect 1 to 8 in sequence), Split (8 fragments reform at the start if you take too long), Phase (only at night / rain via `$when`), Guarded (in a watcher's cone), Carried (a foe or NPC holds it), Vehicle-only, Pal-only, Hero-only |
| Persistence | every collectible with `$pid` ghosts once collected (PLAN3 `GameSave.got`); maker option "respawn as coins" |
| Editor checks | level panel shows counts per collectible kind, warns on unreachable-looking items (no ground within 12 m below and no mover nearby), and lists which ability tags the level requires |

### 11.6 Meta-progression curves

- **Profile level ("Toymaker Rank", P2):** XP from first clears, stickers and set completions across all games. Ranks
  1 to 30 unlock cosmetic things only (title-screen themes, editor cursor skins, sticker borders, hub décor), never
  editor parts beyond the existing token tiers. Keeps a through-line for players who hop between many small games.
- **In-game completion (P1):** each built-in and maker game shows a completion percentage on its file card computed
  from stars, trinkets, quests and stickers, with 100 % triggering the credits' gold border and the Secret Seam door.
- **Daily Toy (P3):** one rotating curio duplicate or dye in the Attic's Vending Tube per real day (no network: seeded
  from the date).

---

## 12. How it combines: games a maker can build

### 12.1 The world loop (all systems, one diagram in words)

Explore → gather materials (weather, time, breakables, pals) → craft a gadget or dish → that gives an **ability tag** →
which opens a **lock** → behind it a **collectible** or an NPC → which counts toward a **hub door**, a **quest** or a
**sticker** → which rewards recipes, costume pieces, pal eggs or hero moves → which give new tags. Every arrow is a
part or setting specified above. A maker can use any sub-loop alone.

### 12.2 Open-world platformer recipe ("collect-a-thon")

| Ingredient | From |
|---|---|
| Hub with gated doors and unfolding wings | 10.2 templates (Wheel Plaza or Stacking Tower) |
| 6 to 8 stars per level, 5 trinkets, blue-coin trail | 11.2, 11.5 |
| Three or four ability tags handed out across the game (e.g. Trowel Glove in world 1, Kite Pack in 2, a Frostbreath pal in 3) so early levels have locked corners to revisit | 0.1, 1.3, 2.2 |
| Time-of-day variants of each level via `$when` (the night star) | 6.4 |
| Hero swap posts and hero challenge doors | 3.4 |
| NPCs with small requests in each level; rescued ones move to the hub | 5.2, 10.2 |
| Chips for arenas, timed doors, vault rooms | 8.3 E |
| Level-clear card, Collection Book, completion % | 11.4, 11.6 |

Worked example, one level, "Puddleworks Quay": low tide exposes a Barnacle Stair to star 1. A rain schedule fills a
cistern every third minute, floating a raft to star 2; the Rain Bottle lets a patient player force it. A cracked wall
(star 3) needs `heavy`: come back as Bruno, or roll a snowball from the cold store, or craft Anvil Boots. A Black-Cat
Market stall sells a trinket hint at night. A Tattle Bird guards the lighthouse stair; fog hides you from it, but fog
also hides the Moonstone platforms unless you wait for the beam. Five trinkets, six stars, four ways in.

### 12.3 RPG recipe

| Ingredient | From |
|---|---|
| Toy Town hub as overworld start; routes as linked levels with entrances | 10.2, PLAN3 3.7 |
| NPC routines, friendship, services (inn, bank, tinker, pal minder) | 5.2 |
| Quest chains across levels with branching and a quest log | 5.5 |
| Shops with persistent stock, sell-back, barter | 5.4 |
| Party of pals whose field skills gate routes (the "field move" structure) and who also battle | 2.2 + `battle.md` |
| Crafting as the gear treadmill: franchise materials → gadget upgrades, dishes as battle and field buffs | 1.2, 1.3 |
| Calendar, weather schedule, night-only encounters and markets | 6.2, 6.4 |
| Stealth sections (tail the suspect, sneak into the keep) as quest steps 7 and 5 | 7, 5.5 |
| Hero skill sprouts as the level-up layer; stats from `cards_home_rpg.md` | 3.3 |
| Carry-over preset "RPG" | 10.3 |

Worked example, quest chain "The Bellfounder's Apprentice" (uses 9 of 14 step types): talk to the Mayor → go to the
quarry at dusk → tail the apprentice unseen → choose (confront / keep following) → collect 3 Ember Ore (needs `burn` to
free it from amber) → craft a Bell Mould at the kiln → protect the kiln through a storm (lightning rods help) → build
the bell tower blueprint → wait until dawn. Reward: the Town Bell part activates (fast travel between bells), the
apprentice becomes a Tinker in the hub, +1 friendship with three NPCs, sticker "For Whom It Tolls".

### 12.4 Other shapes these systems enable

| Game shape | Core systems |
|---|---|
| Cosy village life | routines, friendship, calendar, crafting, pal ranch, museum, costume collection, blueprints as town projects (+ home kit) |
| Stealth heist campaign | watchers, tools, disguises, heist template, shops as loadout prep, Ghost ranks as stars |
| Survival-crafting island | conditional materials, weather hazards with shelter, wand building with limited pieces, tide-timed foraging, cook pot |
| Puzzle adventure (no combat) | logic chips, analogue channels, weather puzzle rooms, ability locks, Echo Stone, lore pages |
| Creature-collector trek | eggs with hatch conditions, wild dens by weather/time, almanac, pal gates, expeditions |
| Metroidvania-in-3D | one large level + `$pid` shortcuts and warp pads, ability tags as upgrades, breakable terrain secrets, map pins |

---

## 13. Implementation summary

### 13.1 Target counts

| System | Now | Target | P1 slice |
|---|---|---|---|
| Materials | 10 | 36 | 26 |
| Gather node kinds | 1 | 6 | 6 |
| Recipes | 26 | 140 | 70 |
| Gadgets (hand/back/feet tools) | 4 craftable | 36 | 18 |
| Dishes | 5 potions | 30 | 12 |
| Wand pieces | 8 | 28 | 16 |
| Trap Kit gadgets | 6 | 16 | 6 (+10 P2) |
| Pal field skills | 4 | 20 | 12 |
| Field-capable species | ~38 | 96 | 48 |
| Pal world parts | 6 | 15 | 9 |
| Hero signature moves | 0 | 16 | 16 |
| Hero skill nodes | 0 | 204 | 0 (P2) |
| Costume pieces | 36 styles + presets | 240 + 20 sets | 120 |
| Stickers (built-in) | ~130 | 400 + maker-defined | 250 |
| Townsfolk | 32 | 120 | 96 |
| NPC activities | 6 idles | 24 | 14 |
| NPC services | 1 (shop) | 14 | 8 |
| Shop types | 1 | 12 | 8 |
| Quest step types / templates | 12 flat / 0 | 14 / 16 | 14 / 8 |
| Weather kinds | 6 | 10 | 8 |
| Weather/time/tide parts | 19 | 60 | 24 |
| Watchers | 2 | 16 | 8 |
| Stealth tools and spots | 2 spots | 30 | 12 |
| Logic parts | 24 | 70 + 20 chips | 40 + 10 chips |
| Breakable materials / kinds | 9 / 1 | 16 / 10 | 16 / 3 |
| Hub parts | 10 | 60 attic + 16 × 12 franchise | 30 + 16 × 6 |
| Hub templates | 1 | 5 | 3 |
| Collectible sets | 2 (tokens, sightings) | 10 | 4 |
| Ability tags / lock looks | 0 | 16 / 16 | 12 / 12 |

### 13.2 Dependencies on Wave 0/1 cores

| Needs | For |
|---|---|
| Level format v3 `$` props (`$pid`, `$group`, `$hidden`) and new `$when` (propose adding to 3.0) | persistence of nodes, locks, breakables, shortcuts; day/night layouts |
| Rules (3.2): new triggers `abilityUsed, crafted, built, gathered, palSkillUsed, weatherChanged, questStep, friendship, spotted`; new actions `teachRecipe, awardSticker, shopSale, festival, givePal, setRoutine, startQuest, advanceQuest` | every section |
| Groups | counter tally, breakable supports, quest collect steps |
| Motion (3.1) | NPC walk paths, hay cart, sweeper bot, moving collectibles, position-from-channel |
| Behaviours (3.3) `$ai` path/sentry + new `senses`, `active` phase | watchers, nocturnal foes |
| Water (3.4) volumes, `waterLevel` action, currents | puddle basins, cisterns, tide parts, freeze surfaces, Sponge Block |
| Terrain (3.5) surface material flags (`basin, metal, clay, soil, sand, grip, anchor`), poly prism collider | weather effects, breakable-as-behaviour, Sticky Mitts, Vine Whip |
| Climbing (3.6) | Ladder piece, beanstalks, kite line, frozen waterfall |
| Game layer (3.7) `GameSave` (inventory, flags, got, party, friendship, quests, calendar), `GameProject` additions (`stickers, collectibles, heroes, carry policy`), `entry_point`, dialogue trees | all persistence, hub doors, quests |
| Camera (3.8) | Spyglass first-person, dialogue two-shots, reveal pans, Look-at sensor |
| Controls (3.9) new actions `pal`, `special`; MenuNav for bench, shop, den, workshop, book, quest log | 1, 2, 3, 4, 5 |
| Feel stream | hero trait retune, signature moves, Spring Shoes, Anvil Boots, wall run |
| Engine services | pooled debris and weather particles within perf budget; deterministic `ctx.rng` for drops, weather schedule, hatch odds |

### 13.3 Suggested stream split for Wave 3 (mechanic-depth)

1. **Abilities + Locks + Collectibles core** (0.1, 11.2, 11.5, Collection Book): first, everything else hangs off it.
2. **Crafting** (1): materials, nodes, stations, gadgets, dishes, wand pieces, blueprints.
3. **Pals afield** (2): skills, perches, eggs, care; coordinates species records with the battle stream.
4. **Heroes + Wardrobe** (3): with the Feel stream for moves.
5. **Town** (5): routines, services, shops, quests, town kit; with the story/dialogue editor stream.
6. **Sky** (6): weather effects, schedule, 24 parts, `$when`, template rooms.
7. **Sneak** (7): model upgrades, watchers, tools.
8. **Sparkwire** (8) + **Breakables** (9): analogue channels, sensors, chips; materials, breakable terrain.
9. **Hubs** (10): door family, requirements, plaques, scenery sets, templates, carry policy.
10. **Stickers** (4): feat helpers, rewards, maker stickers; last, so it can reference everything.

### 13.4 Acceptance checks (for dev/qa)

- Lock coverage: for every showcase and built-in game level, each `lock` has at least one reachable source of its tag
  (static check from the editor's own warning).
- No dead items: every gadget, dish, pal skill, hero move and weather effect is exercised by at least one showcase room
  and one sticker.
- Blind-feel test: 16 heroes distinguishable by a tester from 30 s of movement each.
- A bot can complete each of the 16 quest templates and each of the 8 weather puzzle rooms via replay.
- Save round-trip: craft, hatch, befriend, break a `$pid` wall, open a hub door, quit, reload: all persist.
- Menu nav harness covers bench, shop, den, workshop, sticker book, quest log, collection book.
