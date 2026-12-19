# Toybox Builder: IDEAS (the idea engine's dump, then the funnel)

Companion to PLAN2.md. Sections 1-3 are deliberately unbounded: no regard for cost. Section 4 (THE FUNNEL) is where everything gets sifted into waves that an engineer with 20-25 minutes can actually land. If you are a franchise stream working right now, jump to **4.1 Wave 2 extras** and find your franchise.

Ground rules carried over: every name, silhouette and mechanic is original. Toon + low-poly. Movement feel is frozen. Everything data-driven through `define*` factories. All ids `<franchise>_<name>`.

Originality flags found in PLAN2 while reading (cheap to fix now):
- fern boss "Rexxar the Thunder King": both halves of that name are used by an existing fantasy game franchise. Suggest **"Grumblejaw the Thunder Monarch"**.
- gloom "Boo-let" (shy ghost that reacts to being looked at / lit) reads close to a famous platformer ghost. Suggest **"Shylight"** and keep only the lantern-light rule, not a look-away rule.

---

## 1. Big systems beyond PLAN2

Forty cross-cutting systems. Each is a toy that every franchise can feed.

### Making and logic
1. **Sparkwire (logic & wiring).** Visible cables in the editor from any emitter (button, sensor, kill counter, timer, score event) to any receiver (door, spawner, light, cannon, camera, music cue). Gate parts: AND, OR, NOT, latch, pulse, delay, counter, comparator, randomiser, sequencer drum. Cables glow when live in play mode so contraptions teach themselves. Builds on the existing `play/Signals.js` channels: wires are just named channels drawn as tubes.
2. **Wand of Making (build in play mode).** A tool that lets the player place and remove a level-designer-approved shortlist of blocks during play, spending "bricks" collected in the level. Enables bridge-building puzzles, tower defence, fort battles.
3. **Sculpt & Paint brushes (editor).** Raise/lower/smooth a heightfield island, paint biome materials (grass, sand, snow, neon tile, hull plate), scatter brush (trees, rocks, coins along a stroke), path brush (lays road/rail/river along a spline), and a "stamp" brush that repeats any selection.
4. **Blueprint Stamps.** Select any group of parts, save as a named stamp with thumbnail; stamps appear in a "My Toys" palette tab and can be shared by code. Ships with 60 curated stamps (a castle gate, a loop-de-loop, a boss arena).
5. **Shake the Box (procedural generator).** Pick franchises, length, difficulty and a seed; the generator stitches "chunks" (stamps tagged with entry/exit sockets) into a playable level, then drops it in the editor for remixing. Also powers an endless "Box Run" mode.
6. **Marble-Rail builder.** Spline track pieces (tube, half-pipe, loop, corkscrew, launcher, splitter, lift) for marbles, minecarts, karts, bobsleds and the player-as-ball alike. One track system serves roller coasters, marble runs, grind rails, rivers and race circuits.
7. **Rooms & Pocket Worlds.** Door parts that lead to interior sub-levels (a house interior, a ship's hold, a boss chamber, a bonus cloud). Each level becomes a small graph of spaces; a "tiny door" variant shrinks you into a diorama sitting on a table in the parent room.
8. **Scale Play.** Shrink ray / grow cake: the player (and any prop) can be 0.25x to 4x. Tiny: fit through mouse holes, ride a paper plane, enemies loom. Giant: stomp buildings, carry vehicles, wade through sea.

### Living world
9. **Clockwork Sky.** Day-night cycle with sun/moon arc, level-settable clock speed, and time-of-day triggers (shops close, ghosts come out, flowers open, street lamps fire a Sparkwire signal).
10. **Weather Vane.** Rain (puddles conduct shock, fires go out), snow (accumulates, slippery, snowball source), wind (pushes gliders, sails, tumbleweeds), fog, thunderstorm (lightning strikes the tallest metal thing), sandstorm, meteor shower, bubble drizzle. Weather zones or level-wide; controllable by a weather machine part.
11. **Townsfolk & Quests.** Placeable NPCs with a wardrobe, a daily schedule (stand, wander, work at a stall, sleep), dialogue trees authored in a mini node editor, and quest hooks: fetch, escort, deliver, defeat, photograph, win a match. Quest log HUD. NPCs react to chaos (cheer, flee, cower, scold).
12. **Critter Pals (taming & companions).** Any small enemy can be befriended (feed its favourite snack, win a staring contest, rescue it). A pal follows you, has one verb (dig, fetch, light, bite, carry, sniff out secrets, glide-carry) and levels up. Pal Ranch part stores them between levels. Up to three in a conga line.
13. **Allegiance & Rivalries.** Every actor has a team tag. Franchise enemies fight each other on sight (pirates vs. robots vs. dinosaurs), with an editor matrix to set who hates whom. Lets players build "who would win" arenas with a spectator camera and a betting stall.
14. **Sprout Garden.** Seeds, soil plots, watering can; plants grow on the level clock or real-time between sessions. Crops: bounce-shrooms, beanstalk ladders, bomb-melons, lantern-berries, coin-flowers, a carnivorous guard plant. Cross-pollination makes hybrids.
15. **Angler's Almanac (fishing).** Rod tool, bite timing, reel tension minigame; every water body has a franchise-specific fish table (star-koi in zero-g bubbles, ghost carp, neon tetra-bytes). Fish go in an aquarium part, the cooking pot, or are thrown at enemies.
16. **Snack Bench (cooking).** Combine 2-3 ingredients at a camp stove for timed buffs: Spicy Skewer (fire trail), Fizzy Float (double jump +1), Stone Soup (heavy, immovable), Glow Jam (see hidden things). Recipes discovered by experiment; a recipe book fills in.
17. **Liquid Lab.** Fluids as first-class parts: water volumes you can raise/drain with Sparkwire, lava, tar, ooze, soda (buoyant fizz), ice that freezes/thaws; floating props, water wheels, sluice gates, pumps, sprinklers.
18. **Crumble (destruction).** Breakable block family in every franchise material with shatter debris; chain reactions; a "structural" flag so unsupported pieces fall. Wrecking ball, demolition charges, collapsing towers, enemies that tunnel.
19. **Fire & Elements.** Elements propagate: fire spreads over wood/hay/rope and is doused by water; ice freezes water into platforms; shock chains through metal and wet things; wind fans fire. One table drives every interaction.

### Modes and games
20. **Arcade Cabinets.** Placeable cabinets with playable retro minigames rendered on their screens: Brick Bopper (breakout), Hop Lane (lane-crossing), Star Shoo (fixed shooter), Snakey Cable, Stack-It, a rhythm tapper. High scores emit Sparkwire signals, so beating a cabinet can open a door.
21. **Grand Circuit (racing league).** Track authoring via checkpoints; AI racers on any vehicle or mount; item boxes; drift boost; cups of 4 tracks with points; time trial ghosts; mixed-class races (horse vs. hoverbike vs. raptor) with handicaps.
22. **Match Day (sports with AI teams).** Team sizes 1v1 to 5v5, AI roles (keeper, striker, defender), quarters, a referee, crowd, replays of goals. Sports: kickball, hoops, puckslide, smashcourt (racket), bowl-off, target golf, dodge-brawl, plus invented ones like **Flagball** (carry flag through three rings) and **Boomerang Tag**.
23. **Gauntlet Tower (boss rush & waves).** Wave director part: spawn tables, intermissions, shop between rounds, escalating mutators. Boss Rush chains every miniboss and boss with a timer and a medal.
24. **Tabletop Corner.** In-world board games played with giant pieces: Checker-Hop, a dice-and-ladders track where the player is the token, a card duel using the spell deck cards as a tiny battler, toy-soldier skirmish with turn timers.
25. **Pinball Planet.** Flippers, bumpers, spinners, plungers, ramps, multiball locks sized for the player-as-ball or for kicked sports balls. A table is just a level with a score objective.
26. **Hide & Sneak (stealth).** Vision cones, noise rings, hiding spots (barrel, tall grass, cardboard box), distraction throwables, alarm state machine (calm, curious, alert, lockdown) wired to doors and reinforcements.
27. **Echo Clock (time toys).** Rewind the last 5 seconds; record a loop and play alongside your own "echo" to solve two-person puzzles alone; freeze-frame platforms from moving objects.
28. **Mutator Dice & Daily Box.** Level modifiers (low gravity, big heads, everything bounces, floor is lava, one-hit, mirror mode, enemies explode into coins). A seeded daily challenge combines a generated level with three mutators and a local leaderboard.
29. **Heist Mode.** Objective template: case the vault, grab the loot (a heavy carry prop that slows you), escape to the getaway vehicle as alarms escalate. Loot weight vs. greed trade-off.
30. **Tower-Toy Defence.** Paths, creep waves marching to a "toy chest" you defend; turrets are just existing mechanisms (cannons, ballistae, pitching machines) placed with the Wand of Making.

### Player and expression
31. **Shape-Shift Tokens.** Transform into: Rubber Ball (rolls, bounces, pinball-able), Paper Bird (free glide, weak), Boulder (smashes, sinks), Spring (charged super jumps only), Puddle (slips under doors, conducts), Balloon (floats up, pop to drop), Magnet (sticks to metal ceilings), Mole (burrows under soft ground), Ghost (passes ghost walls, cannot grab), Mini-Mech (stompy, punches).
32. **Costume Workshop.** Mix-and-match head, hat, face, torso, back, trail and emote; colour pickers; franchise costume sets unlock with tokens; costume perks optional (cosmetic by default). Save three outfits.
33. **Sidekick Bot & Split-Screen.** Second player on the same keyboard/gamepad in split-screen co-op or versus; or an AI sidekick that follows, revives you, and can be told "stand on that button". Versus templates: coin scramble, tag, king of the hill, kart battle.
34. **Jam Band.** Instrument tools (drum pad, keytar, kazoo-horn, bell lyre, bass tub) that play notes on a pentatonic scale so everything sounds good; note-block platforms; a step-sequencer part that drives Sparkwire in rhythm; doors that open to a melody; NPC band that joins in.
35. **Director's Chair.** Camera rail and camera trigger parts, letterbox, title cards, speech bubbles, slow-mo cue, boss intro stingers, end-of-level replay of your best moments, and a full "movie mode" that plays a level's camera script with actors on marks.
36. **Snapshot Mode & Sticker Album.** Free camera, filters, depth of field, poses, stickers; a photo album; "photo quests" (snap three different gloom creatures) feeding the Field Guide.
37. **Field Guide & Trophy Shelf.** Bestiary auto-filled on defeat/photograph, with 3D turntable and silly lore; a 3D trophy shelf room that fills with achievement toys you can pick up and throw.
38. **Sparks, Shops & Vendors.** Universal currency converted from franchise coins; vendor NPC with stock tables; in-level purchases (keys, ammo, snacks, pals, costume bits); haggling minigame; piggy-bank prop that enemies try to steal.

### Sharing and meta
39. **Share Codes & Remix Tree.** Compress a level into a pasteable code / URL fragment / QR sticker. Loaded levels remember their parent so remixes credit the original. A "Featured Shelf" of built-in showcase levels per franchise.
40. **The Playroom (hub) & Adventure Mode.** A 3D bedroom hub where each franchise is a toy on the shelf you jump into; an authored campaign of 5 levels + boss per franchise built entirely in the editor (so every level is a remixable example); crossover finale where all nine bosses team up.

Bonus scraps worth keeping: **Ghost Replays** (race your best run), **Announcer** (dynamic barks: "Triple stomp!"), **Adaptive Music** (stems layer in with danger/speed), **Toy Trains** (schedulable trains with stations, cargo, passengers), **Conveyor Logistics** (belts, sorters, crafters: a factory toy), **Rope & Chain kit** (tie any two parts together; bridges, swings, tow cables, tug-of-war), **Magnet kit**, **Domino kit**, **Ragdoll dummies**, **Balloon bundles** that lift props, **Fireworks composer**, **Kite flying**, **Treasure maps** (dig spots revealed by map item), **Postcards** (leave a message sign others read in shared levels), **Accessibility toys** (auto-aim strength, slow-mo toggle, one-hand layout).

---

## 2. Franchise expansion packs

Format per franchise: signature mechanic, then enemies / parts & contraptions / gear / spells / mounts & vehicles / set-pieces. All additive to PLAN2.

### 2.1 meadow "Wobble Meadows" (the original set)
**Signature mechanic: Bloom Pound.** Ground-pounding a seed pad sprouts a temporary plant platform (bounce-shroom, vine ladder, lily bridge) for 8 s; chains of pads bloom in a ripple. Spec: `meadow_seedpad{plant, life}` listens for player pound within 3 m, tweens a collider-bearing mesh up, wilts on timer.
- **Enemies:** Dandy Puff (floats, bursts into drifting seeds), Bumblebrute (charges flowers you stand on), Mole Major (pops from holes, whack on head), Snailtank (shell deflects, flip with pound), Thistle Twins (linked by a thorn rope), Honey Golem (sticky trail slows), Kite Hawk (tethered, cut the string), Acorn Lobber (treetop artillery), Puddle Frog (tongue grab pulls you), Scarecrow Stretch (long arms sweep), Wool Ram (headbutt, shear to make harmless + wool prop), Beehive Mine (shoot it to redirect swarm at enemies); MB Queen Nectarine (bee conductor); B Old Bramblehorn (walking hedge maze you climb).
- **Parts & contraptions:** seedpad family, beanstalk grower, haystack launcher, windmill lift, watering-can sprinkler (grows things), honeycomb crumble blocks, hot-air picnic balloon, see-saw log, maypole swing, hedge maze modules, garden gnome checkpoint, sunflower turret (friendly, follows sun), dandelion fan-lift, creek stepping stones, beekeeper gate (needs honey jars), kite anchor.
- **Gear:** Slingpea shooter, Garden Rake (pull enemies), Watering Can (grow/douse), Bug Net (capture critters as pals), Pitchfork (pin enemies to walls), Seed Satchel (throwable platform seeds).
- **Spells:** Overgrow (vines root enemies), Sunbeam (focused ray, lights braziers), Pollen Cloud (sleep), Stampede of Sheep.
- **Mounts/vehicles:** Hop-Hare (long leaps), Tractor Tug (tows wagons of props), Giant Snail (wall climbing, slow), Dragonfly (hover).
- **Set-pieces:** The Great Harvest Fair (ferris wheel you platform across, pie-flinging contest); Beanstalk Ascent (vertical level grown live as you climb).

### 2.2 star "Starhopper Squadron"
**Signature mechanic: Planetoid Gravity + Oxygen.** Gravity wells: within a planetoid part's radius "down" points at its centre, so you run fully around tiny moons and leap between them. Outside pressurised zones an O2 ring drains (60 s), refilled by vents and bubble plants. Spec: `star_planetoid{radius, pull}` overrides the player's up-vector hook; O2 is a HUD meter driven by zone volumes.
- **Enemies:** Comet Pup (ricochets off walls), Static Nebulon (cloud, only hurt while it discharges), Dock Loader (grabs and throws crates), Mirror Drone (reflects shots, hit from side), Swarmlings (20 tiny, flock), Void Angler (lures with fake star-chip), Meteor Mole (burrows through moon dust), Clamp Crab (latches onto vehicles), Chrono Cadet (rewinds its own death once), Shield Projector (invulnerable allies until destroyed), Plasma Slug (leaves hazard trail on hull), Ejector Seat Pilot (bails from destroyed craft and keeps fighting); MB Twin Tugs Pollux & Pax (tether beam between them); B The Hollow Star (dreadnought flown through: exterior dogfight, interior core run, escape).
- **Parts & contraptions:** planetoid family (rock, ice, candy-striped gas ball), asteroid belt conveyor, warp gate pair, docking clamp, cryo pod (frozen ally/enemy), zero-g corridor, magnetic walkway, hangar door, comm dish (aim it for a signal), reactor core (overload timer), escape pod launcher, solar sail lift, hydroponic bubble plant (O2), turret emplacement (mountable), debris field spawner, hologram projector (plays a recorded message).
- **Gear:** Tether Gun (rope two objects together in zero-g), Mining Laser (cuts crumble rock, heats metal), Bubble Helmet (O2 extender), Thud Maul (shock ring), Drone Buddy (back slot auto-turret), Freeze Foam Sprayer (makes platforms in space).
- **Spells:** Wormhole (place two linked portals), Meteor Call, Time Dilation Field, Magnetise (pull all loot/metal).
- **Mounts/vehicles:** Rocket Sled, Walker Loader (lifts heavy props), Star Whale (living transport), Mining Pod with claw, Carrier (drivable platform with landing pad).
- **Set-pieces:** Trench Dash (high-speed canyon flight with gates and turrets); Moon Hop Marathon (chain of 12 planetoids with shifting gravity).

### 2.3 realm "Emberhold"
**Signature mechanic: Imbue & Forge.** Dip any weapon into an element font (fire, frost, storm, bloom) to imbue it for 30 s; imbued hits apply the element table (ignite, freeze, chain, root). At an anvil, combine weapon + gem for a permanent in-level upgrade. Spec: `equipment.active.element` set by `realm_font` trigger; combat stamps `hit.element`.
- **Enemies:** Lantern Knight (shield only breaks to blunt), Hedge Witch (turns you into a frog for 4 s: Shape-Shift hook), Banner Bearer (buffs allies), Siege Ram crew (breaks your builds), Wisp Thief, Moat Lurker (pulls from water), Cursed Armour (empty suit, reanimates until helmet thrown away), Bard Goblin (song speeds allies; hit lute), Cockatrix (stone gaze, break line of sight), Sapper Kobold (digs under walls), Mirror Mage (copies your last spell), Tax Collector (steals coins, flees); MB The Jester Royal (trick arena, card throws); B Lich-Librarian Vellum (fight across flying bookshelves; silence zones).
- **Parts & contraptions:** element fonts, anvil, catapult (loads any prop, or you), trebuchet, siege tower (rolling), murder-hole ceiling, secret wall torch-pull, jousting lane + lance rack, tavern interior kit, alchemy table, wizard tower with rotating stairs, enchanted broom sweeper, banner pole (capture point), dungeon cell + lever, pressure-plate arrow corridor, summoning circle (spawner with ritual timer), crystal ball (shows another camera).
- **Gear:** Flail (wide orbit), Crossbow (pin enemies), Lance (mounted bonus), Bomb Flask set (fire/ice/smoke), Wand of Sparks (rapid weak magic), Grappling Halberd (pole-vault!), Buckler (parry timing reflects).
- **Spells:** Stone Wall (summon cover/platform), Polymorph (enemy becomes sheep), Feather Fall, Mirror Image, Meteor Rain, Animate Object (a crate fights for you).
- **Mounts/vehicles:** War Boar, Dragonling (short fire breath, hover), Siege Turtle (cannon howdah), Loomwing (flying tapestry).
- **Set-pieces:** The Siege of Emberhold (storm or defend a castle with working siege engines and waves); The Tourney (joust, archery, melee bracket with crowd and crown prize).

### 2.4 tide "Brinebeard Bay"
**Signature mechanic: Rising Tide.** A level-wide sea plane moves on a cycle or by Sparkwire (moon dial part). Low tide reveals caves, wrecks and sand paths; high tide floats boats, lifts driftwood platforms and drowns land enemies. Underwater: swim in 3D with an air meter. Spec: `settings.tide{low, high, period}` moves the water volume; buoyant parts ride it.
- **Enemies:** Anchor Chucker, Squid Inker (blots camera), Parrot Spy (alerts everyone), Coral Golem (regrows unless hit at low tide), Pufferbomb, Siren Shell (pulls you toward it; cover or attack), Mer-Lancer (rides waves), Bilge Rat pack, Cannon Hermit (crab in a cannon), Sawfish Cutter (cuts rope bridges), Kelp Strangler, Treasure Ghoul (guards chests, sleeps until loot moved), Rum-Barrel Roller; MB Captain Two-Hooks (duel on yardarms); B The Drowned Fleet (three ghost ships; board and scuttle each during tide changes).
- **Parts & contraptions:** moon dial, lock gates, drawable gangplank, ship wheel (steers a moving platform), diving bell (air refill elevator), anchor chain climb, sunken treasure vault with pressure door, tidal mill (Sparkwire power), fishing dock, message-bottle (hint text), smuggler tunnel, sea-shanty jukebox, cannonball stack (carry ammo), sail zip-line, shark cage, raft kit (buoyant buildables), geyser coral, signal lantern tower.
- **Gear:** Anchor Flail (heavy, pulls you to hit point), Trident (throw, electrified in water), Bomb Barrel Launcher, Diving Helm, Net Thrower (snare), Shovel (dig treasure spots), Parrot Scout (send to target).
- **Spells:** Maelstrom (vortex pulls enemies), Summon Wave Rider (surfboard of water), Fog Bank, Kraken's Grasp (tentacle holds one enemy), Lunar Pull (force tide change locally).
- **Mounts/vehicles:** Galleon (multi-deck drivable level), Submarine Bathy-Bulb (sonar ping, torpedoes), Wave Dancer (finned leaper, jumps through rings), Giant Crab Walker (sideways, pincers carry props), Cannon-raft.
- **Set-pieces:** Ship-to-Ship Boarding Battle (two drivable ships, grapples, swinging between); The Sinking Temple (race the rising tide upward).

### 2.5 gulch "Brasswater Gulch"
**Signature mechanic: Steam Pressure.** Boilers make pressure; pipes carry it; valves route it; pistons, lifts, whistles and turrets consume it. A pressure gauge HUD appears near networks; over-pressure bursts weak pipes (hazard or shortcut). Spec: pipe parts form a graph solved once per second; consumers read `pressure > need`.
- **Enemies:** Prospector Pete (throws pans; digs up mines), Stagecoach Gang (enemy on a moving coach), Coyote Clockwork (howl summons), Furnace Fred (heats floor), Telegraph Spider (calls reinforcements along wires; cut the wire), Buzzsaw Barber, Gold Golem (drops nuggets when chipped), Bank Vault Bot (only weak from behind; cracks open), Snake-Oil Seller (buffs enemies with tonics, throw them back), Mine Bat, Dust Wraith (only in sandstorm), Rail Cutter (sabotages track ahead of you); MB The Undertaker Automaton (coffin launcher); B Madame Calliope and the Carnival Engine (steam organ boss; dodge note-shaped shockwaves in rhythm).
- **Parts & contraptions:** boiler, pipe straight/elbow/tee, valve wheel, piston platform, pressure whistle (signal), steam turret, bank vault door, wanted-poster board (bounty quests), ore crusher, sluice box, water trough (mount stamina), shooting gallery targets, player-piano (Jam Band), telegraph pole network, collapsing mine supports, dynamite detonator line, hot-spring pool (heal), train station + schedule board, rail switch lever, mine elevator cage, stampede gate.
- **Gear:** Rivet Gun (nails props together / pins enemies), Steam Gauntlet (charged punch launches you), Hot Poker (fire melee), Bola, Prospector's Pan (reflect + sift for nuggets), Tonic Bottles (buff throwables), Gatling Crank (spin-up, mounted or carried slow).
- **Spells:** Ricochet (next shot bounces 5x), Tumbleweed Roll (become tumbleweed), Mirage (decoy oasis lures enemies), Gold Rush (enemies drop double for 10 s), Steam Burst.
- **Mounts/vehicles:** Full Locomotive (drive on rails, couple cars), Stagecoach (passengers = escort quests), Ornithopter, Mechanical Bison (charge breaks walls), Mine Drill Rig (bores tunnels in crumble).
- **Set-pieces:** The Great Train Chase (fight along the roofs of a moving train, decouple cars, tunnel ducks); High Noon Showdown (reflex duel minigame vs. escalating gunslingers).

### 2.6 gloom "Gloomwick Hollow"
**Signature mechanic: The Veil (light/dark world toggle).** Ringing a veil bell or stepping through a moon gate flips the level between Waking and Veil states. Parts carry `veil:'waking'|'veil'|'both'`; ghosts and spectral bridges exist only in Veil, living NPCs and solid floors only in Waking. Lantern light makes a small bubble of the other state. Spec: World toggles visibility+colliders by tag; sky/fog tween.
- **Enemies:** Lamp Moth (steals your light), Jack-in-the-Hex (pops from boxes), Mummy Wrap (unravels: pull the bandage to spin it), Bog Hand (grabs ankles from marsh), Mirror Twin (copies your moves inverted), Witchling on Besom (dive bombs), Gargle Gargoyle (spits water, puts out lanterns), Tome Biter (flying book), Grim Gardener (shears; plants hostile pumpkins), Chandelier Spider, Howl Hound (only in moonlight; fear aura), Phantom Conductor (possesses armour suits); MB The Tollkeeper (bell duel in clocktower); B The Hollow King (fought in both worlds: damage his shadow in the Veil, his crown in Waking).
- **Parts & contraptions:** veil bell, veil-tagged platforms, séance table (summons hint ghost), moonbeam mirrors (redirect light to open doors), jack-o-lantern checkpoint, creaky stair piano, dumbwaiter, rotating crypt puzzle, will-o-wisp cage (free them for a path), graveyard dig spots, cauldron brewing station (Snack Bench variant: potions), pipe-organ platform keys, spider-silk trampoline, hearse cart ride, tombstone domino run, shadow-only bridge (visible only by its shadow), scarecrow decoy post.
- **Gear:** Ghost Net, Candle Staff (plants light sources), Bell Hammer (stun ring), Bat-a-pult (launches friendly bats), Shadow Cloak (back: brief invisibility while still), Garlic Garland (aura repels).
- **Spells:** Possess (control a small enemy for 8 s), Moonbeam (reveals + burns ghosts), Raise Bone Bridge, Swap Places (with target enemy/prop), Curse of Pumpkins (enemy head becomes a pumpkin; confused).
- **Mounts/vehicles:** Giant Bat (ceiling perch, drop dive), Spider Steed (walls and ceilings), Haunted Rocking Horse (bucks), Gondola of the Marsh (pole boat).
- **Set-pieces:** The Midnight Masquerade (ballroom stealth: wear a mask, find the real Countess among dancers); Clocktower Climb (gears, pendulums, bell at the hour flips the Veil on a timer).

### 2.7 fern "Thunderfern Valley"
**Signature mechanic: Pecking Order.** Every creature has a size rank 1-5. A Roar (free verb when holding a bone horn, or while mounted) scares anything of lower rank than you/your mount; bigger creatures hunt smaller ones; feeding a creature its food tames it one rank at a time. The player is rank 1 on foot. Spec: `rank` on EnemyBase subclasses; AI picks flee/hunt by rank compare; `fern_food_*` props.
- **Enemies:** Egg Thief (steals nest eggs, chase), Dimetro Sail (sun-charged fire spit), Ankylo Basher (tail arc; armour except belly: flip with geyser), Compy Swarm, Moss Sloth (falls from canopy), Lava Newt (ignites ground), Mammoth Calf (snowball trunk shots, in highlands), Drum Shaman (wakes statues), Stone Idol Sentinel (laser eyes, moves when lit), Dragon-fly Giant, Quicksand Maw (antlion pit), Terror Bird Sprinter, Fossil Phantom (bones reassemble into different dino each time); MB Twin-Crest Matriarch (calls pack with roar; out-roar her); B Mount Cinder Awakes (the volcano itself: climb during eruption, plug vents with boulders).
- **Parts & contraptions:** food props (meat haunch, melon, fern bundle), roar horn stand, egg incubator (hatch a pal), mud slide, swinging rope bridge (cuttable), temple sun-dial door (Clockwork Sky), blow-dart idol puzzle, tar geyser, stampede trigger, pitfall trap, giant ribcage climbing frame, drum circle (Jam Band; rhythm opens door), lava flow channel + stone gate, amber prison (free frozen creature), tree-top village walkways, catapult palm (bend and release), fossil dig site.
- **Gear:** Roar Horn, Bola Vines, Tar Bombs (slow puddle), Flint & Tinder (set fires), Sabre-Tooth Claws (climb soft walls), Shell Shield (surfable!), Sling-Egg (throws hatchling helpers).
- **Spells:** Fossil Rise (summon bone platform/ally), Monsoon (rain: grows vines, douses lava surface), Primal Growth (become giant for 6 s), Stampede, Sunstone Flare (blind).
- **Mounts/vehicles:** Stego Glider-back (spiked roll attack), Mammoth (trunk grabs and throws props), Giant Dragonfly, Log Raft on rapids, Ankylo (wrecking tail), post-boss Thunder Monarch.
- **Set-pieces:** The Great Stampede (run with/against a herd down a canyon); Temple of the Sun Idol (multi-room puzzle temple with light beams, rising floors and a rolling-boulder finale you can ride).

### 2.8 volt "Voltage City"
**Signature mechanic: Flow & Hack.** Wall-run on marked panels, chain into grinds, wall-jumps and dashes to build a Flow meter (speed + damage bonus, decays on stop). Hack verb: aim at any tagged machine within 15 m and hold to flip it (turret to ally, door open, billboard to platform, drone to mount) via a 2-second ring-timing minigame. Spec: Flow reads existing movement events only (no tuning edits); `hackable{onHack}` component on parts.
- **Enemies:** Graffiti Ghoul (paints slippery/sticky floor), Spam Popups (holo ads block camera until swatted), Courier Bot (flees with keycard), Volt Hound, Mag-Lev Bruiser (sticks to metal walls), Firewall (moving energy barrier enemy; hack to pass), Glitch (teleports erratically; freezes when hit with EMP), Vending Mimic, Drone Carrier, Synth Siren (sound-wave rings, jump them), Katana Courier duo, Data Leech (drains mana), Street Sweeper (giant brush truck); MB DJ Faultline (arena floor is an equaliser); B The Board of Directors (five holo-executives; hack their podiums in the right order while their mech fuses).
- **Parts & contraptions:** hack terminal variants, camera network + monitor room, mag-lev train line, rotating billboards, window-washer lift, pneumatic mail tube (player transport), power substation (cut power to a block: lights, lasers, doors), neon piano crossing, arcade alley (Arcade Cabinets), drone delivery pads, rooftop garden, holo-advert platforms that phase on a beat, sewer pipe slide, parking-stack elevator, wire-walk cables, crowd of holo-pedestrians, satellite uplink.
- **Gear:** Hack Glove, Smoke Pellets, Kunai Rope (zip-line maker), Mag Gloves (climb metal), Boom Box (sonic knockback, Jam Band), Glide Wing-suit, Drone Remote (fly a scout that can press buttons), Paint Blaster (mark enemies / paint platforms solid).
- **Spells:** Short Circuit (chain stun through all wet/metal), Rewind (Echo Clock: 4 s), Ghost Protocol (invisible to cameras), Nanoswarm (repair/shield), Surge Dash (teleport along a wire).
- **Mounts/vehicles:** Mag-Lev Board (rides rails and walls), Mech Suit "Tall Order" (rocket fist), Blimp (billboard blimp platform), Spider Tank, Subway Car.
- **Set-pieces:** The Midnight Heist (Heist Mode showcase in a tower vault); Rooftop Chase (auto-scroller pursuit of a courier across 30 rooftops with Flow gates).

### 2.9 champ "Champions' Playground"
**Signature mechanic: Hype Meter & Tricks.** Stylish actions (trick jumps off ramps, long throws, catches, combos, near-misses, goals) fill a crowd Hype meter in five stars; at full Hype the player goes **Golden** (10 s: bigger, faster, balls ignite). Bleachers visibly fill and cheer with Hype. Spec: `ctx.hype.add(n, reason)` called from existing events; HUD star bar; `champ_bleachers` reads level.
- **Enemies:** Javelin Jack, Curling Stone Slider, Relay Runners (pass a baton that buffs holder), Masked Grappler (grab + throw; escape by mashing), Synchronised Swimmers (pool patterns), Rhythm Gymnast (ribbon arcs), Fencing Foil Duo, Zamboni Brute, Cheer Pyramid (stack of 6; knock the base), Discus Drone, Skate Punk, Water Polo Shark, Paintball Sneak, Ping-Pong Paddle Pair (volley a ball you must not let past); MB The Mascot Supreme (suit changes sport each phase); B Decathlon Titan (ten micro-events in a row, lose three and restart).
- **Parts & contraptions:** half-pipe, grind rail, vert ramp, trick ring of fire, ball cannon, batting cage, climbing wall with moving holds, obstacle course kit (monkey bars, balance beam, tyre run, rope net, warped wall), boxing ring (ropes bounce), swimming pool with diving boards (dive scores), bowling lane with returns, mini-golf pieces (windmill, loop, volcano hole), air-hockey floor, starting pistol (signal), slow-mo replay screen, medal podium (level end), concession stand (Snack Bench), referee chair NPC, foosball rods (giant, spin with a crank), score-triggered confetti cannons.
- **Gear:** Lacrosse Scoop (catch and sling any prop), Javelin, Curling Broom (ice path painter), Paintball Marker, Jump Rope (rhythm speed buff), Roller Skates (back/feet slot: fast, drift), Foam Finger (taunt: +Hype, aggro), Discus.
- **Spells:** Instant Replay (redo last 3 s), Time Out (freeze everyone but you 2 s), Home Run (next hit launches target to the horizon), Team Huddle (summon 2 AI teammates).
- **Mounts/vehicles:** BMX Bike (tricks), Snowboard, Jet-Ski, Zorb Ball (player-in-ball), Dashbird Deluxe (relay mount), Monster Truck.
- **Set-pieces:** The Toy Olympiad (decathlon level: ten events with a shared scoreboard and podium); Mega Mini-Golf (18 holes where you are sometimes the ball).

---

## 3. New franchises (later)

### 3.1 crumb "Crumb Kingdom" (you are tiny in a giant kitchen)
Palette: butter yellow, jam red, mint, porcelain white. Everything is food and cookware at 20x scale. **Mechanic: Heat & Chill**: surfaces have temperature; hobs turn on (Sparkwire), butter melts into slides, jelly sets into trampolines, ice cubes float in the sink sea. Enemies: Whisk Whirler, Angry Toaster (launches toast platforms), Pepper Grinder turret (sneeze stun), Jelly Wobbler, Fork Lancers, Gingerbread Guard, Fridge Yeti. Boss: The Head Chef's Gloves (two giant oven mitts and a rolling pin). Gear: Toothpick Rapier, Spatula (launcher), Whipped-Cream Cannon (foam platforms), Sprinkle Shotgun. Mounts: Wind-up Mouse, Butter-dish Sled, Soap-bubble. Set-pieces: escape the rising dishwater; conveyor-belt oven run. Ties to Snack Bench natively.

### 3.2 frost "Frostfiddle Peaks" (alpine festival, yetis, auroras)
Palette: ice blue, pine, wool red, aurora green. **Mechanic: Warmth & Snow**: a warmth ring drains in blizzards, restored by campfires/cocoa; snow accumulates and can be rolled into growing snowballs (platform, weapon, snow-golem body). Enemies: Snowball Imp, Icicle Bat, Ski Bandit, Frost Ram, Avalanche Roller, Aurora Wisp, Yodel Yeti (echo shockwaves). Boss: Grandmother Glacier (ice giant; melt her joints with redirected sunlight). Gear: Ice Pick pair (climb ice), Snow Shovel, Hot Cocoa Flask, Icicle Javelins, Sled Shield. Mounts: Woolly Yak, Husky Team sled, Ski-lift chair, Snow Skimmer. Set-pieces: outrun an avalanche on a sled; ice-sculpture gallery where statues thaw into enemies.

### 3.3 fold "Paperfold Kingdom" (origami & craft-table world)
Palette: kraft brown, primary paper colours, ink black, washi patterns. **Mechanic: Fold & Unfold**: marked paper parts fold between two shapes when hit or signalled (wall into bridge, boat into crane, staircase into slide); the player can fold flat to slip through slits and catch wind. Fire burns paper, water makes it soggy and heavy. Enemies: Scissor Snip, Stapler Chomper, Paper Samurai, Ink Blot, Glue Slug, Hole-Punch Hopper, Origami Crane flock. Boss: The Great Unraveller (a paper dragon that unfolds into different beasts). Gear: Brush Sword (ink trails become platforms), Paper Fan, Tape Launcher (sticks things), Stamp Hammer. Mounts: Paper Plane, Origami Frog, Pinwheel Copter. Set-pieces: a pop-up book level that turns pages around you; a river of ink in a paper boat.

### 3.4 dune "Sunscript Dunes" (desert tombs, light and sand)
Palette: sand gold, lapis, turquoise, obsidian. **Mechanic: Light Beams & Flowing Sand**: mirrors, prisms and lenses route sunbeams to light glyph receivers; sand pours through chutes to raise/lower rooms (hourglass timers), bury or reveal paths. Enemies: Scarab Roller, Bandage Dancer, Sand Shark, Jackal Sentry statue, Scorpion Catapult, Mirage Twin, Canopic Jar Hopper. Boss: Sphinx of Riddles (answers given by platforming to the right glyph) then Pharaoh Solstice. Gear: Mirror Shield (aim beams), Crescent Blade, Sand Glass (local slow), Scarab Sling. Mounts: Camel-Strider, Sand Skiff (wind sail), Giant Scarab (rolls a ball platform). Set-pieces: rotating hourglass chamber; solar-eclipse boss arena where beams fail on a timer.

### 3.5 stomp "Big Stomp Boulevard" (you are the giant monster; or the tiny city defends)
Palette: toy-city pastels, hazard yellow, monster green/purple. Uses Scale Play + Crumble. **Mechanic: Rampage Meter**: destruction feeds size; grow from bus-size to skyscraper-size through a level, unlocking new verbs (tail sweep, beam breath, building throw). Flip side levels: play the tiny Defence Corps with tanks and a combining super-robot. Enemies/rivals: Tank Platoon, Jet Wing, Beam Truck, rival monsters Lumawing (moth), Krabbadon (crab), Gulpgantua (slime). Boss: Titan-Bot Five (five vehicles combine). Gear: Lamp-post Club, Billboard Shield, Train Nunchuk. Vehicles: Super-robot (pilot mech), Beam tank. Set-pieces: bridge showdown; volcano-island monster brawl with Allegiance system.

Other seeds: **Cogwork Carnival** (circus), **Bugburrow** (insect-scale garden), **Dreamdrift** (surreal bedtime clouds with gravity paintings), **Mossgear Deep** (dwarven mine-city), **Cloudcastle Cadets** (sky pirates and airships).

---

## 4. THE FUNNEL

Sifting criteria: (a) delight per minute of engineering, (b) reuses a system PLAN2 already builds, (c) single-file ownership so parallel engineers do not collide, (d) no edits to frozen movement tuning, (e) can be verified by `npm run build` + a 30-second play test.

### 4.1 Wave 2 extras (do NOW, inside your own `src/franchises/<id>/**`, on top of PLAN2)

Each item is implementable with only EnemyBase/Mech/Collectible + `define*` + Signals. If a hook is missing, degrade gracefully (feature-detect `ctx.x?.`) and note it in the handback.

**meadow**
1. `meadow_seedpad` Bloom Pound platform (pound within 3 m sprouts an 8 s platform).
2. Mole Major (whack-a-mole enemy using 3 linked holes).
3. Snailtank (shell deflects; pound flips it).
4. Beehive Mine (shootable/throwable, swarm targets nearest enemy).
5. Sunflower Turret (friendly, fires seeds at enemies).
6. Gear: Slingpea shooter + Watering Can (water hit kind; grows seedpads).
7. Mount: Hop-Hare (big leaps via `defineMount`).
8. Spell: Overgrow (root enemies 4 s).

**star**
1. `star_planetoid_lite`: no gravity rewrite; a spherical low-grav bubble with strong inward pull on PhysProps and a visible atmosphere ring (full planetoid walking is Wave 4).
2. Warp gate pair (teleport player + props + projectiles).
3. Swarmlings (flocking minis from one spawner).
4. Shield Projector enemy (allies invulnerable until destroyed).
5. Mirror Drone (reflects shots from the front).
6. Gear: Tether Gun (spring-joint two PhysProps or prop-to-anchor) and Mining Laser (onHold beam, crush).
7. Spell: Wormhole (two placed portals, 10 s).
8. Vehicle: Rocket Sled (ground craft, boost only) + mountable turret emplacement.

**realm**
1. Element fonts (fire/frost/storm) imbue active weapon 30 s (`hit.element` + trail colour).
2. Catapult that launches any prop or the player.
3. Banner Bearer (aura buff) and Bard Goblin.
4. Cursed Armour (reanimates until helmet prop is carried away).
5. Hedge Witch frog curse (swap player mesh + reduced jump via `loadout.tuning` hook, 4 s).
6. Gear: Flail, Crossbow (pins), Bomb Flasks x3.
7. Spells: Stone Wall, Polymorph (enemy becomes harmless sheep actor 6 s).
8. Mount: War Boar (charge breaks crates/crumble).

**tide**
1. `tide_moon_dial` + local tide riser volume that bobs all buoyant parts in a radius (level-wide tide is Wave 3).
2. Squid Inker (HUD ink splat overlay for 3 s).
3. Pufferbomb, Cannon Hermit.
4. Siren Shell (pull toward it unless line of sight broken).
5. Ship wheel that steers a moving deck platform.
6. Gear: Anchor Flail (pulls you to hit point), Trident, Shovel + dig spots.
7. Spell: Maelstrom (vortex pull) and Kraken's Grasp.
8. Vehicle: Cannon-raft (buoyant mount with one forward cannon); message-bottle hint part.

**gulch**
1. Steam mini-network: boiler + valve + piston platform over Signals channels (pressure = boolean for now).
2. Telegraph Spider + cuttable wire.
3. Gold Golem (chip off nugget coins per hit).
4. Snake-Oil Seller (tonic throwables you can throw back).
5. Shooting gallery targets (pop-up, report `score`).
6. Gear: Rivet Gun (pins enemies/props), Steam Gauntlet (charged punch, self-launch), Bola.
7. Spell: Ricochet (next shots bounce 5x), Tumbleweed Roll.
8. Mount: Mechanical Bison; rail switch lever for the minecart.

**gloom**
1. Veil-lite: `gloom_veil_bell` toggles parts tagged `veil` in a 30 m radius (visibility + colliders), with a colour-grade tint.
2. Mirror Twin (inverted copy of player input).
3. Mummy Wrap (pull bandage to spin and stun).
4. Tome Biter flock, Chandelier Spider drop.
5. Shadow-only bridge and moonbeam mirror puzzle (beam -> receiver signal).
6. Gear: Candle Staff (plantable lights), Bell Hammer, Shadow Cloak.
7. Spells: Possess (pilot a small enemy 8 s), Swap Places.
8. Mount: Spider Steed (sticks to marked web walls); jack-o-lantern checkpoint.

**fern**
1. `rank` field + Roar Horn tool: scares lower-rank creatures (flee state), enrages higher.
2. Food props (meat/melon) that distract or tame (tamed = follows, attacks enemies; uses summon budget).
3. Egg incubator: carry egg to it, hatch a Nipper pal.
4. Ankylo Basher (flip with geyser), Quicksand Maw.
5. Stampede trigger (herd of non-solid runners that knock back).
6. Gear: Tar Bombs, Shell Shield (block + surf on slopes), Bola Vines.
7. Spells: Fossil Rise (bone platform), Primal Growth (scale 2x, 6 s).
8. Mount: Mammoth (trunk grabs and throws a PhysProp).

**volt**
1. Hack verb-lite: `volt_hack_glove` tool; aim + hold 1.5 s on `hackable` parts (turret flips team, door opens, billboard extends as platform).
2. Flow meter (HUD pips from grind/wall-run/dash chains; +speed via `loadout.tuning` multiplier only).
3. Firewall barrier enemy, Courier Bot (chase for keycard).
4. Spam Popups (HUD nuisance, swat with attack).
5. Power substation: cuts a Signals channel for a block (lights, lasers, doors).
6. Gear: Smoke Pellets, Kunai Rope (creates temporary grind cable between two points), Paint Blaster.
7. Spells: Short Circuit, Surge Dash (teleport along nearest cable).
8. Vehicle: Mag-Lev Board (hover mount that follows grind cables); pneumatic tube transport.

**champ**
1. Hype meter (`ctx.hype?` fallback to module-local): stars from goals, catches, long throws; Golden state 10 s.
2. Half-pipe + grind rail + trick ring (rings report `score`).
3. Mini-golf kit: windmill, loop, volcano hole.
4. Cheer Pyramid enemy, Zamboni Brute, Ping-Pong Paddle Pair.
5. AI Teammate/Rival dummy: one simple "chase ball, kick toward goal" actor with a team flag (seed of Match Day).
6. Gear: Lacrosse Scoop (catch + sling any prop), Roller Skates, Foam Finger taunt.
7. Spells: Home Run, Time Out.
8. Vehicle: Zorb Ball, BMX Bike; confetti cannon + podium parts.

### 4.2 Wave 3 (next batch; one engineer each; briefs)

**W3-01 Sparkwire gates and visible wires.** Touches `play/Signals.js`, new `src/parts/logic.js`, `editor/EditorScene.js`.
Add parts: AND, OR, NOT, latch, delay, pulse, counter, randomiser, sequencer; each reads `props.in[]` channels and writes `props.out`. In the editor draw a thin tube between parts sharing a channel; in play pulse emissive when live. No new runtime concept: channels stay strings.

**W3-02 Elements table.** Touches `systems/combat.js`, `play/Actor.js`, new `systems/elements.js`.
One table mapping `hit.element` x target `material` ('wood','metal','water','ice','flesh','ghost') to effects (ignite 4 s DoT + spread to wood within 2 m, freeze, chain shock through metal/wet, douse). Parts opt in with `material`. Statuses render via existing particle kinds (ember, ice, shock).

**W3-03 Level-wide tide and water volumes.** Touches `parts/water.js`, `play/World.js`, `editor/PropsPanel.js` (level settings).
`settings.tide{low, high, period, channel}`; World moves a global water plane; buoyant PhysProps and parts flagged `floats` ride it; swimming air meter HUD when submerged > 2 s. Sparkwire channel can force high/low.

**W3-04 Clockwork Sky.** Touches `gfx/environment.js`, `play/World.js`, level settings.
`settings.clock{start, speed}`; lerp sky gradient, sun direction, fog and ambient across 4 keyframes; emit Signals `time:dawn|day|dusk|night`. Lamp parts and gloom ghosts subscribe. Speed 0 = frozen (legacy behaviour).

**W3-05 Weather Vane.** Touches `gfx/particles.js`, new `systems/weather.js`, level settings.
Weather kinds rain/snow/wind/fog/storm as camera-following particle volumes plus gameplay flags on `ctx.weather` (wet, windVec, visibility). Wind adds external velocity to gliders and light PhysProps; storm strikes highest `material:'metal'` part every 6-10 s. A `weather_machine` part switches kinds by signal.

**W3-06 Townsfolk & dialogue.** New `systems/npc.js`, `ui/hud/dialogue.js`, `src/parts/npcs.js`.
`defineNPC({id, franchise, buildMesh, idle})`; props: `lines[]` (text, optional choice -> channel), `wander` radius. Action near NPC opens speech bubble; choices emit Signals; NPC flees when hit. Ship 2 NPC bodies per franchise via fkit rigBase.

**W3-07 Quests on objectives.** Touches `systems/objectives.js`, `ui/hud/*`.
Add objective types `talk`, `photo`, `escort`, `craft`; allow objectives to be activated by a channel (so an NPC hands them out) and to emit a channel on completion (reward door/chest). Quest log = existing checklist with groups.

**W3-08 Critter Pals.** New `systems/pals.js`; touches `parts/enemies_base.js` (add `tameable`, `favouriteFood`).
Feeding or Bug Net converts an enemy into a `Pal` actor: follow with spacing, auto-attack nearest enemy, one `verb` (fetch coin, dig spot, light, carry). Max 3; persists across respawn; counts against summon budget.

**W3-09 Shape-Shift tokens.** Touches `play/powerups.js` (registerPowerup), `play/PlayerModel.js` (swap mesh hook).
Five forms first: Ball (roll + bounce via tuning multipliers and restitution flag), Bird (glide + 3 flaps), Boulder (heavy, crush, sinks), Balloon (slow rise, pop on hit), Ghost (passes `ghostwall` colliders). Each is a powerup def with `tuning(t)`, `mesh`, `onAction`, 20 s timer or until hit.

**W3-10 Crumble blocks.** New `src/parts/crumble.js`; touches `systems/combat.js` (explode/crush queries).
Breakable block family (3 sizes x franchise material via fkit) with hp, `breakBy` hit kinds, debris burst (pooled, non-colliding), optional `drops`. `structural` flag: when a block breaks, blocks directly above with no other support fall as PhysProps.

**W3-11 Grand Circuit.** Touches `systems/objectives.js` (race), new `systems/racing.js`, `ui/hud/race.js`.
Checkpoint rings define an ordered path; `RivalRacer` actor drives any `defineMount`/kart def along the checkpoint spline with rubber-banding; laps, position HUD, 3-2-1 start gate, results board. Item box part grants a random gear/spell for 10 s.

**W3-12 Match Day AI.** New `systems/match.js`; touches `systems/sports.js`, `ui/hud/scoreboard.js`.
`TeamPlayer` actor with roles (keeper stays in goal box, striker chases ball and kicks at rival goal, defender marks). `settings.match{sport, teamSize, time}`; kickoff resets, timer, win/lose objective. Start with kickball and hoops; reuse PhysProp balls and goal sensors.

**W3-13 Gauntlet waves.** New `src/parts/wave_director.js`; touches objectives (`survive`).
Part with `waves:[{spawns:[{id,count}], delay}]`, spawn points by tag, intermission countdown HUD, channel out per wave and on clear. Boss Rush = a template level using it with every MB/B def.

**W3-14 Arcade Cabinets.** New `src/parts/arcade.js`, `ui/arcade/*.js`.
Cabinet part; action opens a 2D canvas overlay (also mirrored to the cabinet's CanvasTexture at 128 px). Three games on a shared tiny engine: Brick Bopper, Hop Lane, Star Shoo. `props.target` score emits a channel. Input reuses `play/Input.js` fields.

**W3-15 Jam Band.** Touches `audio/Sfx.js` (note(freq, voice)), new `src/parts/music.js`, gear via `defineWeapon` kind 'tool'.
Pentatonic note blocks (play on land), instruments (attack = note chosen by move stick), sequencer part (8 steps, emits channels + notes), melody lock (door opens when 4 notes match).

**W3-16 Director's Chair.** New `systems/director.js`; touches `play/ThirdPersonCamera.js` (setMode('script')), `ui/hud/*`.
Parts: camera mark (pos + look target + duration + ease), trigger volume/channel that plays a list of marks with letterbox, optional title card text and controlLock. Boss defs get `intro` using it.

**W3-17 Snapshot Mode + Field Guide.** Touches `ui/PauseOverlay.js`, new `ui/photo.js`, `core/Collection.js`.
Pause -> free camera (reuse EditorCamera), FOV/tilt/filter sliders, hide HUD, save PNG. Entities in frustum within 20 m are marked `seen` in Collection; Field Guide screen lists them per franchise with thumbnails and blurbs from `def.lore`.

**W3-18 Share Codes.** Touches `core/LevelStore.js`, `editor/Storage.js`, `editor/EditorUI.js`.
Serialize level -> minified JSON with id dictionary -> CompressionStream deflate -> base64url. Buttons: Copy code, Paste code, Copy link (`#lvl=`). Store `meta.parent` hash for remix credit. Guard: 200 kB cap with a friendly message.

**W3-19 Blueprint Stamps.** Touches `editor/Editor.js`, `editor/templates.js`, `editor/EditorUI.js`.
Save current multi-selection as a stamp (relative transforms + thumbnail) in localStorage `toybox.stamps.v1`; "My Toys" palette tab; place as a group with one undo step. Ship 3 stamps per franchise as data in `franchises/<id>/stamps.js`.

**W3-20 Path & scatter brushes.** Touches `editor/Editor.js`, `gfx/curvekit.js`.
Path brush: click points -> spline -> auto-place the selected def at arc-length intervals with yaw along tangent (coins, rails, fences, roads). Scatter brush: drag to place random picks from a set with jitter and ground snap. One history entry per stroke.

**W3-21 Costume Workshop.** Touches `play/PlayerModel.js`, new `ui/costume.js`, franchises' `costumes`.
UI to pick head/hat/back/colours from registered `defineCostume` pieces (split each costume into slots); 3 saved outfits in localStorage; level setting can force one. Each franchise supplies 3 sets.

**W3-22 Sparks & vendors.** Touches `play/GameState.js`, W3-06 NPC, new `src/parts/shop.js`.
All franchise coins add to `sparks`. Vendor stall part: `stock:[{give:'gear_x'|'spell_x'|'key', price}]`; action opens a 4-slot buy card. Persist nothing (per-level economy) to keep it simple.

**W3-23 Mutator Dice.** Touches `play/World.js` (apply at start), `ui/PauseOverlay.js`.
`settings.mutators[]` + a pause-menu toggle list: lowGrav, bigHeads, bouncy (restitution up), oneHit, mirror (flip camera X), coinsplosion, giantEnemies, tinyPlayer. Each is a 5-15 line function over World/tuning hooks.

**W3-24 Allegiance matrix.** Touches `parts/enemies_base.js`, `systems/combat.js`.
`team` on actors (default franchise id; player 'player'); `settings.hostility` matrix defaulting to "enemies only hate player"; when enabled, target selection picks nearest hostile actor, and projectiles respect teams. Spectator camera part for arena levels.

**W3-25 Hide & Sneak.** New `systems/stealth.js`; touches `parts/enemies_base.js`.
Optional `vision{range, fov}` cone (rendered as a floor decal), states calm/curious/alert, noise events from running/landing/throwables, hiding-spot parts (enter with action; invisible unless alert). Alarm part aggregates alerts into a channel.

**W3-26 Franchise showcase levels.** Touches `sampleLevel.js`, new `src/franchises/<id>/showcase.js`.
One small authored level per franchise demonstrating its signature mechanic, boss arena and a set-piece; listed on a "Featured Shelf" on the title screen. Doubles as integration tests.

### 4.3 Wave 4+ (bigger bets, roughly in order)

1. True Planetoid Gravity (arbitrary up-vector in PlayerController and camera; needs a movement-freeze exemption).
2. Split-screen co-op/versus and Sidekick Bot.
3. Shake the Box procedural generator + Daily Box + endless Box Run.
4. Rooms & Pocket Worlds (multi-space levels, tiny doors).
5. Scale Play (shrink/grow) and the **stomp** franchise on top of it.
6. Wand of Making, Tower-Toy Defence, fort battles.
7. Liquid Lab (drain/fill volumes, flow, pumps) and Fire propagation at scale.
8. Marble-Rail unified track system; roller coasters; Pinball Planet.
9. Sculpt/paint terrain heightfields.
10. Echo Clock (rewind, echo clones).
11. Heist Mode template; Tabletop Corner; Toy Trains and Conveyor Logistics.
12. Sprout Garden, Angler's Almanac, Snack Bench (the cosy trio; best shipped together with the Playroom hub).
13. The Playroom hub + Adventure Mode campaign + crossover finale.
14. Full Veil (level-wide dual world with per-part variants), full Steam graph with pressure values, full Flow/Hack minigame, full Pecking Order ecology.
15. New franchises in order of fit: **frost** (reuses weather), **crumb** (reuses Snack Bench + Scale), **dune** (light beams from gloom mirrors + sand as Liquid Lab), **fold**, **stomp**.
16. Movie mode, adaptive music stems, announcer barks, ghost replays, online gallery.

### 4.4 Cut or parked (and why)
- Real fluid simulation, real soft-body: fake with volumes and springs instead.
- Networked multiplayer: split-screen first.
- Card battler as a full game: keep as a Tabletop Corner toy only.
- Haggling minigame, real-time-between-sessions garden growth: low delight per cost.
