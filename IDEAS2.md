# Toybox Builder: IDEAS 2 (round two of the idea engine)

Companion to IDEAS.md and PLAN2.md. Sections 2-4 are unbounded on purpose; section 5 (THE FUNNEL) sifts them into waves. Ground rules unchanged: every name, silhouette and mechanic is original; toon + low-poly; movement feel frozen; content goes through `define*` factories; ids `<franchise>_<name>`.

How this was written: PLAN2.md and IDEAS.md were read in full; the code inventory comes from file listings and file header comments in `src/systems`, `src/franchises`, `src/editor`, `src/ui`, not from running the game. Where a brief below assumes a hook exists, it says so.

---

## 1. What exists, and the gaps

### 1.1 Inventory (from the code)

- **14 franchises**, roughly 1,900 parts and 20 showcase levels (WAVE5.md's count): meadow, star, realm, tide, gulch, gloom, fern, volt, champ, plus the wave-4 five: crumb, frost, fold, dune, stomp. Each has enemies, bosses, land, mechanisms, items, gear, spells, rides and a showcase.
- **Signature mechanics that landed as real code:** gloom Veil (`veil.js`), fern Pecking Order (`pecking.js`), volt Flow (`flow.js`), gulch rails (`rails.js`), champ Hype (`hype.js`), crumb Heat & Chill (`heat.js`), dune light beams (`beams.js`), fold Fold & Unfold (`paper.js`), frost growing snowball (`props.js`), stomp Rampage Meter and monster suit (`rampage.js`).
- **Player systems (`src/systems`, 29 files):** loadout with 4 hand slots and a back slot, melee combos, ranged, tools; carry, kick and throw props; 5-card spell deck with mana and levels; mounts with stamina; flight for fighter, hover, heli, plane, balloon and broom; objectives; sports goal sensors.
- **World systems:** elements table, weather, day-night clock, tide, breakables with structural collapse, teams and hostility matrix, stealth, pals (taming), NPCs with dialogue, shops and sparks, Director cutscenes, wave director, mutators, shape-shift (5 forms), Jam Band music, Grand Circuit racing with AI rivals, Match Day with AI teams (soccer, kickball, hockey, hoops).
- **Generic content (`_base`):** 16 spells, 6 mounts, about 7 craft, Sparkwire logic gates, arcade cabinets (6 games plus a multi-cab), quests, townsfolk, vendor stalls, weather toys, pal toys, crumble blocks.
- **Editor:** franchise chips, virtualised palette, path and scatter brushes, blueprint stamps, share codes, minimap, level settings, Worlds browser, title screen with a featured strip, undo history.
- **Meta:** token tiers per franchise (`core/Collection.js`), Field Guide scan, photo mode, `defineCostume` records.

### 1.2 Biggest gaps against a Disney-Infinity-scale toy box

1. **No home.** There is a title screen but no hub world, no campaign, no reason to come back tomorrow. Meta-progression stops at token tiers.
2. **"Every sport" is about a third done.** Champ has balls, goals and gear for many sports, but only four have match rules and AI. Missing as playable loops: net games (tennis, volleyball, badminton), bat-and-base, golf with stroke scoring, bowling frames, archery rounds, boxing bouts, skate or trick scoring, swimming, skiing, track and field events, fishing.
3. **Weapons are wide but flat.** Lots of gear, no rarity, no mods, no upgrade path, no alt-fire standard, no dual wield, no weapon wheel past 4 slots.
4. **Spacecraft have no game around them.** Craft fly and shoot, but there are no dogfight AI wings, no space race, no docking, no ship customisation, no capital ship to board.
5. **Spell deck has no deck-building.** Fixed pickups, no combos between cards, no deck editor, no fusion, no ultimate.
6. **Mounts have no life.** No stable, no bonding, no growth, no barding, no races built for them specifically.
7. **Nothing is made by the player in play.** No build-in-play, crafting, farming, fishing, cooking, base ownership.
8. **Single player only.** No co-op, versus, sidekick or ghosts.
9. **Levels are single spaces with flat ground.** No interiors, no terrain sculpting, no procedural generation, no level linking.
10. **No vehicle customisation**, no destruction derby, no stunt scoring.
11. **Creation help is thin.** Stamps exist, but there is no assistant that drops themed sets, no auto-decorate, no playtest heatmap, no logic debugger.

---

## 2. Forty new big ideas

Numbering continues loosely from IDEAS.md; anything already listed there is only mentioned when the idea here changes it.

### Home and meta-progression
1. **The Attic (hub world).** A giant playroom attic you run around at toy scale. Each franchise is a playset on the floor with a doorway; the shelf holds trophies; a toy train circles the room and is rideable. The hub is itself a level built in the editor, so the player can redecorate it.
2. **Toy Chest ranks.** Account-level XP ("Stickers") from anything: first defeat of a creature, first use of a weapon, a built level played to the end. Ranks open hub wings, costume parts and editor decor sets. One number that always goes up.
3. **Sticker Book challenges.** A page per franchise and per system (40 pages), each with 12 small feats ("stomp three Nippers without landing", "score with a frozen puck"). Completing a row gives a cosmetic; a page gives a hub statue.
4. **Wonder Capsules.** Earned, never bought. Opening one in the hub shows a capsule-machine animation and gives a duplicate-protected cosmetic, stamp or rare weapon mod. Guarantees new items until the pool is empty.
5. **Museum of Me.** A hub gallery that auto-hangs your photos, your best replay ghosts, your tallest tower and a diorama of the last boss you beat, posed mid-defeat.
6. **Seasons Wheel.** A local calendar reads the real date and reskins the hub and enabled levels: Leaf Parade, Lantern Nights, Snowglobe Week, Bloomfest, Splash Days. Each brings a mutator, a decor set and a 10-feat sticker page. No server needed.
7. **Daily Box, Weekly Gauntlet.** A date-seeded generated level with three mutators (daily) and a five-stage boss gauntlet with a banned-loadout rule (weekly). Local best times and medals.

### Story and worlds
8. **The Great Unboxing (crossover campaign).** A villain called the Tidy-Upper is packing every world away into boxes. 14 chapters of three levels plus a boss, each chapter ending with a franchise hero joining your crew. All levels are editor-made, so every one opens in the editor afterwards.
9. **Cutscene Storyboard editor.** A timeline UI on top of the existing Director: drag shots, captions, actor marks, emotes and music cues; preview scrub. Makes cutscenes a creative tool rather than a prop list.
10. **Crossover Rifts.** A portal part that pulls a "slice" of another franchise into the level: its sky inside a dome, its gravity, its ambient creatures. Lets one level hold a pirate cove inside a neon city.
11. **Level Links and World Maps.** A door part that loads another saved level and carries your loadout, deck and pals. A world-map level type with nodes you walk between. Players can now build their own multi-level games.
12. **Pocket Rooms.** Interiors as sub-levels stacked far below the main level and reached by door teleports with a fade and separate sky. Cheap version of IDEAS.md's Rooms, shippable without a level-graph rewrite.
13. **Hero Roster.** Playable heroes per franchise with a small kit difference each (starting gear, one passive, one voice bark set). Swap at hub pedestals or at "hero stand" parts. This is the collectible-figure fantasy with no figures.

### Creation tools
14. **Build Buddy.** An in-editor helper that takes a typed or clicked request ("small pirate dock", "boss arena for Emberhold", "decorate this") and places a themed set. Version 1 is fully local: a tagged recipe library of stamps plus rules (fit to selection bounds, ground snap, palette match). Version 2 can call a language model to turn free text into a recipe.
15. **Shake the Box 2 (generator).** Chunk stitcher with typed sockets (ground, air, water, rail), a pacing curve (calm, challenge, reward, set-piece, boss) and a verification pass: a bot runs the level with a simple jump-reachability search and rejects seeds it cannot finish.
16. **Auto-Decorate brush.** Paint over an area and it adds franchise-appropriate clutter, edge trim, lights and foliage, using free-space sampling so nothing blocks paths.
17. **Terrain sheets.** A heightfield part with sculpt, smooth, flatten and paint brushes and 14 franchise material sets. One collider per sheet. Finally hills.
18. **Playtest Heatmap.** Record deaths, time spent and paths in play mode, then show them painted over the level in the editor. Teaches level design by showing where it hurts.
19. **Sparkwire Scope.** A debug overlay that lists channels, shows which are on, and lets you click to force them. Plus "logic chips": a stamp that hides a group of gates behind one part with named pins.
20. **Toy Maker.** Assemble a custom prop, enemy skin or vehicle body from primitive pieces with paint, then save it as a part in "My Toys". Behaviours are borrowed from an existing def ("acts like a Gobbin").
21. **Rule Cards.** A visual "when X, do Y" rule list in level settings (when score reaches 5, spawn boss; when night falls, double enemies). A friendlier layer over Sparkwire for whole-level rules.
22. **Speech and sign voice.** Text-to-babble: NPC lines play as pitched gibberish synth in the NPC's voice settings, with an optional browser speech-synthesis toggle for accessibility.

### Combat, weapons, magic
23. **Tinker Bench (weapon mods).** Every weapon gets two mod sockets. Mods are small data records: Splitter (two pellets), Bouncer, Frostcoil (element swap), Featherweight (faster swing), Vampire Thorn, Big Head (bigger blade). Mods drop from bosses and capsules and are applied at a bench part.
24. **Rarity and star levels.** Gear pickups roll Common to Mythic with a glow colour and one stat bump per step. Duplicates feed a star level. Entirely optional per level (a setting), so puzzle levels stay deterministic.
25. **Arsenal wheel and dual slots.** Hold swap to open a radial wheel of 8; assign an off-hand (shield, lantern, pistol) used by the aim button. Opens sword-and-board, lantern-and-rapier, twin pistols.
26. **Spell Fusion.** Casting two different cards within 1.5 seconds fuses them through a table: fire + gust = fire tornado, ice + water jet = ice bridge, blink + decoy = swap places with the decoy. Twenty fusions give the deck depth without new cards.
27. **Deck Binder and Ultimates.** A hub and in-level binder to build 5-card decks from everything you have found, save three decks, and slot one Ultimate that charges from combat (meteor parade, giant toy hand, time freeze).
28. **Combo meter and style ranks.** Hits, stomps, tricks and variety build a meter with ranks from "Nice" to "Legendary"; rank multiplies sparks. Rewards using many toys instead of one.
29. **Training Yard.** A dummy part that reports damage per second, a target range with scores, and a combo trial list per weapon.
30. **Trap Kit.** Player-placed gadgets from the loadout: spring trap, glue puddle, decoy toy, trip mine, turret-in-a-box. The seed of tower defence without needing full build-in-play.

### Vehicles, craft, mounts
31. **Garage.** Vehicle customisation at a garage part: body colour and decal, wheels (grip, bounce, float), engine (speed against acceleration), gadget slot (boost, jump jack, oil, plough). Saved per vehicle type.
32. **Starport: space game modes.** Dogfight skirmish with AI wingmen and enemy wings, asteroid slalom, cargo runs between pads, docking minigame, and a capital ship level you fly into and then board on foot.
33. **Shipwright.** Build a craft from modules (cockpit, wings, engines, guns) on a small grid; stats derive from parts. The result registers as a session-local `defineCraft`.
34. **Stable and bonding.** Mounts gain bond from riding and feeding. Bond levels unlock a trick, a barding slot and a second ability. A stable part stores three mounts and lets you whistle for one anywhere.
35. **Hatchery and pet evolution.** Pals level through play and evolve at level 5 and 10 along one of two branches chosen by diet (spicy treats give a fiery form, sweet treats a fluffy support form). Eggs drop from bosses and hatch after a set number of steps walked.
36. **Stunt Park.** Trick scoring for karts, boards, bikes and mounts: air time, flips, grinds, near misses. Half-pipes, kickers and a score-attack objective.
37. **Crash Bowl.** Destruction derby rules for any vehicles: hull bars, last one driving, a figure-eight with a crossing.

### Making and cosy
38. **Wand of Making, shipped small.** A tool that places from a level-chosen list of up to 8 parts, costs bricks, and snaps to the editor grid. Scoped to placing and removing its own parts.
39. **Homestead plots.** A persistent plot in the hub (or a "homestead" level type) where placed parts, crops and pals persist between sessions. Base building by reusing the editor in a limited, in-fiction form.
40. **Sprout, Hook and Pot (the cosy trio, redesigned).** Farming runs on the level clock only. Fishing is a three-beat timing game. Cooking is combining any two ingredient tags at a pot into one of 15 buffs. All three share one inventory, the Satchel.
41. **Satchel and crafting bench.** A small material inventory (wood, ore, cloth, goo, spark dust, plus one special per franchise). Breakables and enemies drop materials. Benches craft ammo, traps, treats, mods and bricks from recipes. This is the glue that makes loot matter.
42. **Factory belts.** Conveyors, sorters, pressers and packers that move PhysProps. With the Satchel, automation becomes a toy: build a treat factory for your pals.

### Modes and physics toys
43. **Party Pack (minigame collection).** Twenty 60-second minigames built from existing systems (coin scramble, hot-bomb pass, snowball roll, pin panic, lava hop), played as a random five-game cup against AI rivals, with a podium.
44. **Decathlon.** Ten track-and-field style events with their own tiny rules: sprint mash, long jump, hammer fling, hurdles, high dive, pole spring, javelin, climb wall, swim lane, relay with a pal.
45. **Racket and net sports.** One "volley" rule module covers tennis, volleyball, badminton and table-top paddle: a net plane, bounce counting, serve, sides, AI returner.
46. **Bat, club and lane sports.** Stroke-counted golf across linked holes, ten-frame bowling with proper scoring, and a bat-and-base game with pitcher AI, fielders and base running.
47. **Rope and Chain kit.** Verlet ropes between any two parts or props: swing, tow, tug-of-war, wrecking ball, drawbridge chains, tethered balloons.
48. **Marble Works.** Tube and half-pipe track from spline pieces plus marbles that carry Sparkwire signals when they hit switches. Roller coasters fall out of it later.
49. **Split-screen and Sidekick.** Two viewports, two inputs; or an AI sidekick with three orders (follow, stay, use that). The biggest single step toward the couch feel of the genre.
50. **Ghosts and Replays.** Record player transforms at 15 Hz; race your ghost, export a ghost in a share code, and replay the last 20 seconds from the Director with free camera.
51. **Tabletop Mode.** Tilt-shift camera, pause-and-plan: issue move orders to a squad of toy figures on any level. Turns existing levels into a tiny tactics game using the teams system.
52. **Boss Forge.** Compose a boss from a body, three attack cards, a weak-point rule and a phase count. The existing boss attack code becomes a library; every level builder can have a unique boss.

**Sift, in one line each.** Highest delight per effort: Party Pack, Tinker Bench, Spell Fusion, Combo meter, Stable, Garage, Build Buddy v1, Sticker Book, net sports, Daily Box. Structural but worth it: Attic hub, Level Links, Satchel, Shake the Box 2. Expensive and parked until the base is steady: split-screen, Shipwright, Toy Maker, terrain sheets, Homestead persistence.

---

## 3. Five more original franchises

### 3.1 carni "Cogwork Carnival" (clockwork circus at dusk)
**Pitch.** A travelling fair run by wind-up performers whose ringmaster has overwound everyone. Every ride is a platforming set-piece and every stall is a minigame.
**Palette.** Candy-stripe crimson and cream, brass, midnight teal, bulb yellow. Trim language: scalloped awnings and rows of bulbs.
**Signature mechanic: Wind-Up.** Anything with a key on its back (rides, platforms, friendly automata, some enemies) runs only while wound. Wind by holding action at the key, by hitting it with a blunt weapon, or by routing a belt from a spinning ride. Overwinding (three winds) makes it run double speed then spring-burst. Puzzles are about which thing gets your limited winds.
**Enemies.** Juggle Jack (throws three arcing pins you can bat back), Stilt Strider (legs must be knocked out first), Cannon Clown (fires itself), Pie Flinger (splat blinds the HUD edge), Mirror Mime (copies your last move one second late), Tightrope Tabby, Popcorn Poppers (swarm that scatters when heated), Strongbot (throws its dumbbell, then is unarmed).
**Mini-boss and boss.** The Carousel Cavalry (four horses that detach and charge on the music's beat); Ringmaster Overwind, fought across three rings while the big top's clock hand sweeps the arena.
**Gear and spells.** Juggling Clubs (three in the air equals triple damage), Ring Toss hoops (bind), Confetti Cannon, Balance Pole (wide melee and tightrope stability), Squirt Daisy, Unicycle (back item, speed with poor braking). Spells: Spotlight (stuns everything inside the beam), Encore (repeat your last cast for free), Sawdust Step.
**Mounts and rides.** Clockwork Carousel Horse (leaps on the beat), Bumper Car, Wind-Up Elephant (trunk water spray), Loop Coaster cart.

### 3.2 burrow "Bugburrow" (insect-scale garden)
**Pitch.** You are thumb-sized in a back garden. Grass is forest, a puddle is a lake, a dropped sandwich is a mountain. The Ant Queen's colony and the Wasp Court are at war over a fallen ice-lolly.
**Palette.** Leaf green, loam brown, ladybird red, dew blue, pollen yellow. Translucent wing materials.
**Signature mechanic: Scent Trails.** The player can lay pheromone trails with a dauber tool: Follow (worker ants march it carrying whatever they hold), Alarm (soldiers gather), Feast (everything swarms the spot). Ant columns become programmable conveyor belts, bridges (they link bodies across gaps) and armies.
**Enemies.** Wasp Lancer (dive attacks), Pillbug Roller, Spitting Aphid, Mantis Duelist (parry or be countered), Web Weaver (tethers you), Stag Bruiser (lifts and throws), Mosquito Siphon (steals mana), Firefly Flicker (only visible while lit).
**Mini-boss and boss.** Old Snapjaw the trapdoor spider (arena full of lids); Queen Vespine and her paper-nest fortress, brought down by leading an ant column up its stalk.
**Gear and spells.** Thorn Rapier, Acorn-Cap Shield, Dandelion Parachute (back), Sap Sling (sticky), Pheromone Dauber, Seed Popper, Snail-Shell Horn (calls allies). Spells: Pollen Cloud (sneeze stun), Dew Lens (focus sunlight into a burn beam), Chrysalis (cocoon heal that hatches you with a brief glide).
**Mounts.** Bumblebee (hover with short stamina), Grasshopper (charged mega-jump), Water Strider (skates on water), Rhino Beetle (ram that breaks crumble).

### 3.3 dream "Dreamdrift" (bedtime cloudscape)
**Pitch.** The inside of a sleeping child's head: floating beds, staircases to nowhere, a moon with a reading lamp. Nightmares are leaking in as ink.
**Palette.** Lavender, peach, moon cream, deep indigo, with ink black for nightmares. Soft gradients, rounded everything.
**Signature mechanic: Gravity Paintings.** Framed paintings act as doors; stepping through one sets "down" for a marked room to the painting's facing (implemented as a pre-rotated room plus a teleport, so core movement stays frozen). A second rule, Drowsy/Awake: a level-wide sleep meter. When Drowsy, cloud platforms are solid and nightmares slow; when Awake (ring an alarm clock) clouds vanish and hidden real-world objects appear.
**Enemies.** Ink Blotch (splits, hates light), Sock Goblin (steals one equipped item and runs), Counting Sheep (must be jumped in number order or they stampede), Alarm Rooster, Closet Lurker, Yawn Wisp (makes you drowsy: slow, floaty), Tick-Tock Beetle.
**Mini-boss and boss.** The Under-Bed (grabbing arms from a dark floor, beaten by lighting night-lights); The Long Night, an ink owl that erases platforms it flies over until you repaint them.
**Gear and spells.** Pillow Mallet (huge knockback, no damage), Night-Light Lantern, Blanket Cape (glide and block), Dream-Catcher Net (catches projectiles and flings them back), Music-Box Flail. Spells: Lullaby (sleep in a radius), Doodle (draw a short platform in the air), Wake-Up Call.
**Mounts.** Flying Bed (hover craft), Cloud Ram, Paper-Moon Boat, Rocking Horse that gallops only on its rocking beat.

### 3.4 cloud "Cloudcastle Cadets" (sky academy and airship pirates)
**Pitch.** A flying school on linked sky islands trains cadets to defend the trade winds from the Gale Corsairs. Half the levels are on foot across decks and rigging, half are in the air.
**Palette.** Sky blue, canvas white, cadet red, copper, storm slate.
**Signature mechanic: Wind Lanes.** Visible ribbon currents in the air. Gliders, capes, airships and light props inside a lane ride it at speed; lanes can be bent with wind vanes, blocked by sails and reversed by Sparkwire. A whole level becomes a rail network made of air. Second rule: boarding. Any airship can be flown, grappled onto and fought across.
**Enemies.** Gale Corsair (boards by rope), Kite Sniper, Balloon Bomber (pop the balloon), Storm Petrel swarm, Ballast Brute (falls through weak decks), Propeller Imp (stalls your engine), Lightning Eel-cloud.
**Mini-boss and boss.** Quartermaster Squall (duel across two moving ships); Admiral Cumulo and the dreadnought *Anvilhead*, a boss that is a level: knock out four engines from outside, then board for the bridge fight.
**Gear and spells.** Cadet Sabre, Flare Pistol (ignites sails, signals allies), Grapnel Bow, Wing Pack (back, three flaps), Storm Bottle (throwable lightning), Signal Flags (order AI wingmates). Spells: Tailwind, Cloud Step (three air platforms), Eye of the Storm (pulls enemies in).
**Craft and mounts.** Cadet Skiff (nimble), Galleon Airship (broadside, walkable deck), Gyro-Kite, Sky Whale (slow flying platform you can build on).

### 3.5 acre "Mudbucket Acres" (farm, diggers and county fair)
**Pitch.** A cheerful valley of farms and construction yards getting ready for the county fair, pestered by the Scrap Crows and their junk machines. The franchise that makes the cosy and making systems feel at home.
**Palette.** Barn red, tractor green, hay gold, mud brown, hi-vis orange.
**Signature mechanic: Dig and Pile.** Soft-ground cells can be dug down or piled up by shovels, diggers and ploughs (a coarse height grid on special "earth plot" parts, not full terrain). Dig trenches to route water, pile ramps to reach ledges, bury and unearth things, plough rows that seeds snap to.
**Enemies.** Scrap Crow (steals crops), Mole Miner (pops up under you), Scarecrow Stuffer, Runaway Mower, Billy Bonk (goat that rams anything red), Junk Hound, Weed Whacker vine, Combine Chomper.
**Mini-boss and boss.** Big Bertha the runaway bulldozer (flip her with dug ramps); Baron Rustbeak and his Junkyard Colossus assembled from stolen farm kit, taken apart piece by piece with the crane.
**Gear and spells.** Shovel, Pitchfork, Seed Slinger (plants where it lands), Watering Hose, Hay Hook (grapple bales), Jackhammer, Wrench (repairs vehicles and friendly machines). Spells: Rain Dance, Bumper Crop (instant growth), Scarecrow Decoy.
**Vehicles and mounts.** Tractor with swappable front tool (plough, bucket, forks), Mini Digger, Dump Truck (carries props in its bed), Crop Duster plane, Plough Ox, Prize Pig (sniffs out buried loot).

Bench seeds for later: **Mossgear Deep** (dwarven mine-city, minecart logistics), **Tinselwick Workshop** (toy factory at midwinter), **Neonreef Arcade** (you are inside the arcade cabinets), **Sproutling Academy** (wizard school of plant magic), **Quillport** (inky storybook harbour where pages turn to change the level).

---

## 4. Deluxe packs for the existing fourteen

Short lists; each item is a part, a rule or a set-piece. All additive inside the franchise folder unless noted.

**meadow "Wobble Meadows".** Windmill village set with rideable sails; Beehive Bounce (honey that slows, bees that chase the carrier of the honeycomb); Kite Field (kites that lift you on gusts); Picnic Raid event (ants steal food unless defended); River Raft run with rapids parts; Hedge Maze kit with moving hedges; Sheepdog Trial minigame (herd wobble-sheep into a pen); Giant Sunflower elevator that follows the clock.

**star "Starhopper Squadron".** Asteroid belt scatter set with mineable rocks; Wingmate drones that follow formation orders; Capital ship interior kit (corridors, reactor core, hangar); Docking Ring minigame; Meteor Surfing board; Alien Bazaar with three vendor species; Zero-G Kickball arena (ball and players float inside a dome); Warp Gate pair that carries craft.

**realm "Emberhold".** Siege kit (trebuchet you load with any prop, battering ram, siege tower); Tournament grounds with a joust event on mounts; Alchemist's lab (mix two potions for a third); Dungeon Delve tiles with torches and secret walls; Dragon Roost where a wyrmling pal hatches; Enchanting Table (adds an element to a weapon); Bard NPC who turns your deeds into a cutscene caption reel; Royal Feast food fight.

**tide "Brinebeard Bay".** Ship-to-ship battle mode with AI sloops and boarding; Diving Bell and deep trench set with pressure doors; Treasure Map dig quests; Sea Shanty rhythm capstan (crew rows on the beat); Mermaid Grotto with singing shells puzzle; Fishing Fleet contest; Sea Fort kit; Ghost Ship that appears only at night on the clock.

**gulch "Brasswater Gulch".** Train Heist template on a moving train; Stagecoach escort; High Noon duel minigame (reaction draw); Steam Pressure network (boilers, pipes, valves driving lifts); Gold Rush panning and mine-claim plots; Rodeo with a bucking Steam Hog; Player piano that plays Jam Band sequences; Airship Depot linking to cloud franchise.

**gloom "Gloomwick Hollow".** Haunted Manor room kit with rotating rooms; Potion Garden (night-blooming crops); Seance Table that summons a boss ghost by placing three items; Trick-or-Treat quest loop with costumed townsfolk; Monster Mash dance-off rhythm game; Ghost Train ride; Graveyard Shift wave mode; Familiar pals (bat, toad, black kitten) with spooky verbs.

**fern "Thunderfern Valley".** Dino Ranch (hatch, raise and ride through three growth stages); Fossil Dig sites with a museum assembly puzzle; Tar-pit rescue quests; Volcano eruption event with rising lava and lava boards; Stampede run set-piece; Tribe Village with drum signals; Jungle Canopy zipline network; Amber Lab that revives a random fossil as a pal.

**volt "Voltage City".** Rooftop parkour time-trial kit with ghosts; Hacking minigame terminals with three puzzle types; Street Race league on hoverbikes; Vigilante Signal events (random crimes to stop); Subway system linking stations; Drone Delivery job board; Neon Graffiti spray tool for player decals; Billboard that shows a player photo.

**champ "Champions' Playground".** Full rule modules for net sports, bowling frames, golf strokes and bat-and-base; Decathlon events; Skate Park kit with trick scoring; Mascot costume set with crowd-hype perks; Stadium builder set with crowd wave; Trophy Cabinet in the hub; Training Camp drills; Halftime Show using Jam Band.

**crumb "Crumb Kingdom".** Bake-Off mode (gather, mix, bake against a timer, judged by toppings); Sink Sea sailing in a soap-dish boat; Spice Rack elemental seasonings as weapon coats; Fridge Glacier zone; Toaster Launch network; Cereal Bowl whirlpool arena; Recipe Golem assembled from ingredients; Ant Picnic crossover hook to Bugburrow.

**frost "Frostfiddle Peaks".** Ski and snowboard slalom with gates and trick jumps; Ice Fishing holes; Snow Fort battle (build walls from snowballs, team snowball fight); Sled Dog team mount; Aurora Festival music event; Avalanche chase set-piece; Ice Sculpting tool that carves blocks; Hot Spring rest spot that gives a warmth buff.

**fold "Paperfold Kingdom".** Paper Plane folding bench (three folds decide flight stats); Pop-Up Book levels that open as you turn a page part; Ink Brush tool that draws bridges; Papercraft Theatre for puppet cutscenes; Kite Festival; Confetti Storm weather; Origami Zoo pals that refold into a second form; Cardboard Castle siege with tape and glue repair.

**dune "Sunscript Dunes".** Sand Sled racing down dune sheets; Caravan escort across a sandstorm; Tomb Generator (random puzzle rooms from the generator); Oasis Garden plot; Star Chart night puzzles using the clock; Scarab Ball rolling sport; Mirage zones that show a fake level layer; Sun Barge river cruise set-piece.

**stomp "Big Stomp Boulevard".** City Builder plots (place buildings that earn sparks, then defend or smash them); Kaiju Wrestling ring with rival monsters; Defence Corps combining robot (five vehicles dock into one); Evacuation rescue mode; Monster egg hatchery; Giant Sports (bowling with a boulder and towers, kick-a-bus goals); Tiny Mode flip (same level at citizen scale); Movie Set kit with fake cameras and a clapperboard cutscene trigger.

---

## 5. THE FUNNEL

### 5.0 How conflicts are avoided in Wave 6

Every Wave 6 item lives in **new files only**, one `src/systems/<name>.js` and/or one `src/franchises/_base/w6_<name>.js`, and systems attach themselves at runtime with `ctx.registerSystem` (present in `play/World.js`) when their first part spawns. HUD pieces are self-contained DOM overlays in new `src/ui/hud/<name>.js` files driven by `ctx.events`.

**W6-00 (integrator, 10 minutes, before the streams start).** Create each `_base/w6_*.js` as `export default []`, add the ten imports and spreads to `src/franchises/meadow/index.js`, and confirm how an overlay module gets its mount element (I did not verify whether `ui/hud/*` modules are mounted by `Hud.js` or mount themselves; if the former, the integrator adds the ten mount lines now so streams never open `Hud.js`). After that, no stream touches a shared file.

### 5.1 Wave 6 (ten items, one engineer, about 25 minutes each)

**W6-01 Party Pack.** New `src/systems/party.js`, `src/franchises/_base/w6_party.js`, `src/ui/hud/party.js`.
A `party_host` part runs a cup of 5 rounds picked from 8 micro-games, each a 45-second rule function over existing things: coin scramble, hot-bomb pass, pin panic, last on the platform, target rush, treat feed, ring dash, ball hoard. Two AI rivals reuse the Match Day player actor. Round banner, score tally, podium cutscene through the Director.

**W6-02 Volley rules (net sports).** New `src/systems/volley.js`, `src/franchises/_base/w6_volley.js`.
Parts: `volley_net` (net plane and court bounds), `volley_controller` (sport: tennis, volleyball, badminton; points to win), `volley_rival` (AI returner that moves to the predicted landing point and hits back with error by skill). Rule: ball landing on a side or a second bounce scores for the other side; serve reset. Uses existing PhysProp balls and champ rackets; scores through `ctx.game.score`.

**W6-03 Lanes, strokes and frames.** New `src/systems/scorecards.js`, `src/franchises/_base/w6_scorecards.js`, `src/ui/hud/scorecard.js`.
Two scorecard rules on existing props: ten-frame bowling (a `bowl_lane` part resets pins, counts knocked pins, handles strikes and spares) and stroke golf (`golf_hole_flag` with par, counts club hits on the ball since the tee, moves the player to the next linked tee). One shared scorecard overlay.

**W6-04 Tinker Bench (weapon mods).** New `src/systems/mods.js`, `src/franchises/_base/w6_mods.js`.
`defineMod({id, label, color, apply(hit, shot)})` with 8 mods (Splitter, Bouncer, Frostcoil, Emberwick, Zapline, Featherweight, Heavy Head, Lucky Spark). Mod pickups attach to the active weapon id in a per-play map (max 2). Applied by wrapping `ctx.combat.fire` and `ctx.combat.meleeArc` once at first use, so `loadout.js` and `weapons.js` are not edited. Bench part lets you swap mods off.

**W6-05 Spell Fusion.** New `src/systems/fusion.js`, `src/franchises/_base/w6_fusion.js`.
Listen to the existing `spell` event; when two different casts land within 1.5 s, look up the pair in a table of 12 fusions keyed by spell tags or elements (fire+wind, ice+water, shock+water, blink+summon and so on) and fire a bonus effect built from existing combat calls (explode, fire, elements, weather.push). A `fusion_tome` part enables it per level and shows the discovered list; discoveries toast once.

**W6-06 Combo meter and style ranks.** New `src/systems/style.js`, `src/franchises/_base/w6_style.js`, `src/ui/hud/style.js`.
Subscribe to enemy-defeat, hit, score and stomp events; meter decays after 3 s; variety (different weapon, spell or stomp than the last hit) adds more. Five ranks with a corner badge and a sparks multiplier applied by adding bonus sparks on rank-up. A `style_gate` part opens at a chosen rank; a `style_judge` part turns it on for a level.

**W6-07 Stable and bonding.** New `src/systems/stable.js`, `src/franchises/_base/w6_stable.js`.
A `stable_stall` part remembers up to three mounts by def id (localStorage `toybox.stable.v1`) with bond 0-3. Bond rises from seconds ridden and from treats thrown to the mount. Bond perks are multipliers set on the mount instance (stamina, run speed, extra air jump). A `stable_whistle` tool respawns your top-bond mount beside you with a 20 s cooldown.

**W6-08 Sticker Book.** New `src/systems/stickers.js`, `src/franchises/_base/w6_stickers.js`, `src/ui/hud/stickers.js`.
Sixty feats as data (`{id, page, label, event, test}`), tracked across sessions in localStorage `toybox.stickers.v1` by listening to existing events. Toast on unlock; a book overlay opened from a `sticker_book` lectern part shows pages per franchise with progress. No changes to `Collection.js`; it reads it only.

**W6-09 Build Buddy v1 (recipes).** New `src/editor/Buddy.js`, `src/editor/buddy_recipes.js`; the single integration line (a toolbar button calling `openBuddy(editor)`) is done by the integrator in W6-00.
A panel with a franchise picker and 12 recipe buttons (gate, bridge, tower, arena ring, coin trail, village corner, boss pad, garden, dock, checkpoint rest stop, obstacle run, secret nook). Each recipe is a function returning parts from a per-franchise role table (wall, floor, deco, light, enemy, reward) resolved through `registry.query`. Places at the camera target as one undo step using the existing stamp placement path.

**W6-10 Daily Box (generator, small).** New `src/systems/boxgen.js`, `src/franchises/_base/w6_boxgen.js` (holds the chunk data), and a title-screen entry wired by the integrator in W6-00.
Seeded generator: pick a franchise from the date, chain 8-12 hand-authored chunks (each a small parts array with an entry and exit offset and a difficulty tag) along a wandering line, add start, goal, tokens and two mutators. Ship 10 neutral chunks using meadow parts with the role table from W6-09 duplicated locally (no cross-import, to keep the items independent). Returns a normal level object, so it also opens in the editor.

### 5.2 Wave 7 (ten items; some touch shared files, so sequence or assign owners)

1. **The Attic hub.** A hub level authored in the editor plus `hub_portal` parts that launch showcases; title screen gains "Enter the Attic". Touches `TitleScreen.js`, `App.js`, new `franchises/_base/w7_hub.js`.
2. **Level Links and loadout carry-over.** `link_door` part that loads another saved level by name and passes gear, deck and pals. Touches `App.js`, `core/LevelStore.js`.
3. **Garage.** Vehicle tint, wheel and engine variants as per-instance multipliers and material swaps; garage part and overlay. Touches `parts/vehicles.js` read hooks, new `systems/garage.js`.
4. **Starport modes.** Dogfight AI (wingmen and enemy wings on the teams system), asteroid slalom objective, docking sensor. New `systems/dogfight.js`, small hook in `systems/flight.js`.
5. **Satchel and crafting bench.** Material inventory, drop tables on breakables and enemy death, bench recipes for ammo, treats, traps and bricks. New `systems/satchel.js`; touches `systems/breakables.js` for drops.
6. **Trap Kit and Wand of Making (small).** Player-placed gadgets and an 8-part build tool that spends bricks. New `systems/making.js`; depends on item 5.
7. **Hatchery and pal evolution.** XP, two-branch evolution, eggs. Touches `systems/pals.js`.
8. **Decathlon and bat-and-base.** Ten event parts and a pitcher, fielder and base-running rule. New `systems/athletics.js`, champ additions.
9. **Hero Roster and Costume Workshop.** Hero records with starting kit and a passive; workshop overlay over `defineCostume`. Touches `PlayerModel.js`, `LevelSettings.js`.
10. **Franchise "carni" and "cloud".** Two full franchise streams to the wave-4 brief; cloud's Wind Lanes reuse weather's wind vector with spline volumes.

### 5.3 Wave 8 and beyond (roughly in order)

1. The Great Unboxing campaign, chapter by chapter, with the Cutscene Storyboard editor and Rule Cards built first as its tools.
2. Shake the Box 2 with typed sockets, pacing curve and the bot verifier; Weekly Gauntlet; Seasons Wheel content.
3. Franchises **burrow**, **acre**, **dream** (dream's gravity paintings need the pre-rotated room trick proved first).
4. Sprout, Hook and Pot on top of the Satchel; Homestead plots with persistence; Factory belts.
5. Rope and Chain kit; Marble Works; Stunt Park; Crash Bowl.
6. Ghosts and Replays; Playtest Heatmap; Sparkwire Scope and logic chips.
7. Pocket Rooms, then Crossover Rifts.
8. Arsenal wheel and off-hand slot; rarity and star levels; Deck Binder and Ultimates; Training Yard; Boss Forge.
9. Terrain sheets; Auto-Decorate; Toy Maker; Shipwright.
10. Split-screen and Sidekick; Tabletop Mode; Build Buddy v2 with a language model behind an optional key.
11. Museum of Me, Wonder Capsules, Toy Chest ranks tied across everything.

### 5.4 Parked, and why

- **Networked play and an online gallery:** needs a server; share codes cover the need for now.
- **Real-money anything, timed scarcity:** capsules stay earned-only and duplicate-protected.
- **Full voxel terrain and true arbitrary-gravity movement:** both break the frozen movement contract; Dig and Pile plots and pre-rotated rooms give most of the fun.
- **Free-text Build Buddy as the first version:** the recipe library must exist first anyway, and it works offline.
