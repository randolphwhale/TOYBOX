# Toybox Builder 2: Franchises, Gear, Spells, Mounts, Flight, Sports (architecture plan by Fable)

Ground rules: all PLAN.md conventions stay (local-space defs, part.pos bottom-centre, props read with defaults, streams own files, build passes). ORIGINALITY: every name, silhouette and mechanic is our own; no real IP or look-alikes. Sports are generic. MOVEMENT FEEL IS FROZEN: nobody edits TUNING or the core ground/air/move/land steps beyond the hooks in section 4. DATA-DRIVEN: weapons, spells, props, mounts, craft are declared via `define*` factories (src/systems/api.js) that auto-generate their pickup parts.

## 1. Franchise system
Def fields (additive): `franchise` (stamped by the aggregator; content files needn't repeat it), `tier` 0..3 (unlock tier), `tags` (search synonyms). Id convention `<franchise>_<name>`; existing ids stay unprefixed. Existing ~180 parts = franchise #1 `meadow` "Wobble Meadows" (src/franchises/meadow/index.js re-exports src/parts/* lists; no files move).
constants.js: `FRANCHISES = [{id,label,glyph,color,accent,sky,blurb}]` (9 entries); CATEGORIES += gear 'Weapons & Tools', spells 'Spells', sports 'Sports & Toys', mounts 'Mounts'. Spacecraft/aircraft stay in 'vehicles' with tags ['flying','space'].
Registry: imports src/franchises/index.js which exports `[{id, defs, weapons, spells, costumes}]`; stamps franchise; API adds `registry.franchises()`, `registry.query({franchise, category, q, unlockedOnly})`, `registry.byCategory({franchise}?)`, `getWeapon/getSpell/getCostume(id)`.
Palette: franchise chips row ("All" + 9, glyph on franchise colour, multi-select, persisted `toybox.ui.v1`); search across all; tile corner glyph; locked tiles silhouette + padlock, "Unlock everything" toggle; per-franchise counts in "In this level".
Visual identity: `src/franchises/_shared/fkit.js` exports `fkit(kit, franchiseId)` -> `{pal, m(name), panel(), trim(), glowStrip(), eyes(style), rigBase()}`. Each franchise has models.js with palette + 5-6 named cached materials. Everything stays toon + low-poly so mixed worlds cohere; identity from palette, trim language, eye style.
Layout:
```
src/franchises/index.js                 aggregator (INT)
src/franchises/_shared/{fkit,enemyKit,sceneryKit}.js
src/franchises/<id>/index.js            export default { id, defs:[...], weapons:[...], spells:[...], costumes:[...] }
src/franchises/<id>/{models,enemies,enemies_ai,land,mechs,items,gear,spells,vehicles}.js
src/systems/*.js                        cross-cutting systems
```
Costumes (stretch): `settings.costume`; `defineCostume({id, franchise, label, colors:{body,accent,skin}, hat(kit), back(kit), face})`; `PlayerModel.setCostume(c)`.

## 2. The eight new franchises (contract lists; streams should EXCEED them, see IDEAS.md)
### star "Starhopper Squadron" (space opera). Navy, white hull, signal orange, cyan glow; glossy panels with emissive strips. Sky space, gravity 0.6.
Enemies: Blip (saucer drone, strafes+zaps); Trundle-bot (shielded front, hit from behind); Zap Trooper (cover, 3-shot bursts); Orbiter (circles, drops mines); Gravi-Jelly (pulls you, pops on stomp); Mag-Mine (homes, explodes); Laser Sentry (sweeping beam); Hull Crawler (walls/ceilings); Phase Wisp (blinks, vulnerable after attack); Rock Mite (splits); MB Vanguard Walker (stomp shockwaves, weak cockpit); B Admiral Quasar (drone swarm, beam sweep, flees to ship you chase).
Scenery: hull plate, hull ramp, window corridor, airlock arch, antenna, solar wing, cargo pod, landing pad, crater rock, moon dust slab, crystal spire, pipe bundle, hologram sign, fuel tank (explodes), star-glass bridge.
Mechanisms: gravity lift, low-grav bubble zone, energy bridge (channel), laser grid, tractor beam, launch catapult rail, rotating ring station, airlock door, oxygen vent. Items: star-chip, energy cell, data core (key), token.
Gear: Pip Blaster, Pulse Rifle (auto), Scatter Beam, Rocket Pod, Arc Baton, Jetpack (back), Grav Boots. Spells: Gravity Flip, Shield Bubble, Tractor Pull. Vehicles: Dart fighter, Bumble shuttle, Moon buggy, Hover-saucer.
### realm "Emberhold" (sword & sorcery). Parchment stone, forest green, royal purple, ember orange.
Enemies: Squire Tin (blocks frontal), Gobbin (pack rusher), Bone Rattler (reassembles unless blunt/fire), Hex Imp (slow curse), Bog Slime (splits, immune pierce), Archer Reed, Mimic Chest, Stone Gargoyle, Bat Swarm, Troll Bridgekeeper; MB Ser Cinder (parry windows, mounted charge); B Wyrm Emberjaw (flies, fire-breath lanes, lands to be struck).
Scenery: castle block, crenel wall, round tower, keep roof, drawbridge deck, cobble road, thatched hut, market stall, well, hay bale, rune stone, great oak, mushroom ring, crystal cave wall, throne. Mechanisms: portcullis, drawbridge, spike pit lid, ballista (mountable), rune plate (spell switch), swinging log trap, magic lift, torch brazier (lit by fire -> signal). Items: crown coin, mana potion, heart potion, token.
Gear: Short Sword (3-hit), Greatsword, War Hammer (ground slam), Spear, Battle Axe (spin), Longbow (charge), Kite Shield (hold aim to block). Spells: Fireball, Ice Bolt, Lightning Chain, Heal, Summon Familiar. Mounts: Destrier horse, Griffet (flap x3 + glide), Royal Cart.
### tide "Brinebeard Bay" (pirates & undersea). Teal sea, coral, bleached wood, brass.
Enemies: Deckhand Crab, Cutlass Swab, Powder Monkey (kegs you can throw back), Gull Bandit (steals carried item), Urchin, Jelly Lantern (shock aura), Eel Dart, Barnacle Turret, Ghost Sailor (hittable only while attacking), Hammerhead; MB Brine Bess (two cutlasses, rope swings); B Maelstrom Kraken (tentacles you chop, weak eye, ship cannons).
Scenery: dock planks, pier post, ship hull section, mast+sail, crow's nest, sand cay, palm, tide pool, coral fan, kelp, shipwreck rib, treasure pile, rope net wall, lighthouse, sea cave arch. Mechanisms: deck cannon, rope swing, capstan, plank trap, tide riser, bubble column, whirlpool, powder keg chain. Items: doubloon, pearl, map piece, token.
Gear: Cutlass, Rapier, Boarding Axe, Cork Popper (pistol), Blunderbuss (spread, recoil hop), Harpoon Grapple, Spyglass. Spells: Water Jet, Tidal Wave, Bubble Float. Vehicles: Sloop (broadside), Rowboat, Skipjack (leaping fish mount), Sea Turtle.
### gulch "Brasswater Gulch" (wild-west steampunk). Rust red, sandstone, brass, steam white. Sky sunset.
Enemies: Tumble Rustler, Clank Deputy (wind-up key weak), Dynamite Dan, Vulture Vane, Rattle Coil, Cactus Jack, Steam Hog, Sharpshooter (laser sight), Lasso Lad, Minecart Bandit; MB Boiler Twins; B Iron Baron & Loco-Fort (train boss).
Scenery: mesa block, canyon ramp, saloon front, water tower, windmill, rail straight/curve/slope, trestle bridge, mine entrance, boardwalk, barrel stack, wagon-wheel fence, cog wall, smokestack. Mechanisms: minecart on rails (rideable), steam geyser, gear lift, saloon doors, TNT plunger, turntable, valve platform, burning rope bridge. Items: brass nugget, sheriff badge (key), cog, token.
Gear: Six-Popper (6 shots + reload), Lever Rifle (pierce), Scattergun, Slingshot, Lasso (pull/swing), Pickaxe, Dynamite (carry). Spells: Dust Devil, Quick Draw (time slow). Mounts/vehicles: Clockwork Mustang, Handcar, Steam Wagon, Gyro-copter.
### gloom "Gloomwick Hollow" (friendly-spooky). Violet night, pumpkin, green glow, bone. Sky night.
Enemies: Shylight (solid only in lantern light), Pumpkin Hopper, Web Dangler, Candle Imp (fire trail), Coffin Lurker, Scare Crow (moves when back turned), Gloom Bat, Cauldron Blob, Poltergeist (throws props), Wailing Portrait; MB Headless Coachman; B Countess Vesper (mirror teleports, bat storms).
Scenery: crooked house, iron fence, gravestone, crypt, dead tree, pumpkin patch, cobweb arch, candelabra, bookshelf wall, grandfather clock, fog marsh slab, lantern post, stained window, organ, moon gate. Mechanisms: ghost wall, flickering platform, haunted elevator, trap floor, sliding bookcase, wisp guide rail, bell (stuns ghosts), mirror portal pair. Items: candy corn coin, soul wisp (mana), skeleton key, token.
Gear: Lantern, Spook-Vac (suck up + fire), Silver Rapier, Scythe, Pumpkin Bombs. Spells: Blink, Spirit Ally, Fear Shout, Levitate. Mounts: Broomstick (free flight), Bone Steed (gallops over water), Ghost Carriage.
### fern "Thunderfern Valley" (prehistoric + jungle temple). Jungle green, clay orange, bone white, lava.
Enemies: Nipper (raptor pack), Bonk-head, Spitter Frill, Ptero Snatcher (lifts & drops you), Tar Blob, Carnivine (eats props), Trilo-roller, Tribal Mask, Boulder Beetle, Sabre Cub; MB Stegoshield; B Grumblejaw the Thunder Monarch (collapsing tiles; rideable after defeat).
Scenery: jungle block, vine wall, giant fern, palm log bridge, temple block, glyph pillar, stepped pyramid, idol head, bone arch, rib tunnel, tar pit, volcano cone, nest, waterfall cliff, amber block. Mechanisms: rolling boulder run, dart wall, rising temple floor, vine swing, stone face door (needs N idols), geyser, collapsing tiles, counterweight log elevator. Items: amber coin, idol, dino egg (carry to nest), token.
Gear: Bone Club, Stone Spear (throwable), Flint Axe, Boomerang, Blowpipe, Vine Whip (grapple), Leaf Glider (back). Spells: Vine Bridge, Earthquake Stomp, Beast Call. Mounts: Raptor (double jump, bite), Tricera-tank, Pteranodon, Bronto (walking platform).
### volt "Voltage City" (cyber-neon, ninjas & caped vigilantes). Asphalt black, magenta, cyan, acid yellow; emissive edges. Sky neon.
Enemies: Patrol Drone (searchlight alarm), Riot Bot, Neon Ninja (teleport slash, shuriken), Hack Spider (disables gear 3 s), Turbo Skater (trail hazard), Billboard Bot, Taser cable, Sniper Drone, Compactor Mimic, Holo Decoy; MB Mecha-Bouncer; B Overlord MAINFRAME (tower climb, power nodes).
Scenery: skyscraper block, rooftop slab, AC unit, neon sign (text), billboard, fire escape, glass skybridge, street lamp, traffic barrier, vending bot, subway entrance, pipe run, antenna mast, holo-tree, wall-run panel. Mechanisms: grind cable, bounce awning, elevator pod, laser tripwire, magnet crane, holo-bridge, speed strip, fan vent, security door + hack terminal. Items: chip coin, battery (ammo), keycard, token.
Gear: Katana (dash slash), Stun Tonfas, Shuriken, Plasma SMG, Rail Lance, Grapple Gun, Hover Cape, Water Cannon. Spells: Overclock, Holo Decoy, EMP Burst. Vehicles: Hoverbike, Rooftop Copter, Mono-wheel, Delivery Drone platform.
### champ "Champions' Playground" (toy sports). Turf green, track red, chalk white, trophy gold; foam & vinyl.
Enemies: Goalie Glove, Linebacker Lug, Dodge Baller (balls you can catch), Puck Pup, Referee Whistle, Tennis Turret, Sumo Bumper, Hurdle Hopper, Shuttle Birdie, Mascot Mob; MB Coach Klaxon; B The Grand Champion (multi-event gauntlet).
Scenery: turf slab, clay court, ice rink, hardwood floor, track straight/curve, bleachers, scoreboard tower, locker, podium, foam pit, climbing wall, pool lane, ski ramp, court lines decal, trophy statue. Mechanisms: pitching machine, ball dispenser, trampoline wall, treadmill, starting gate + finish arch, checkpoint ring, tee, ski-jump ramp, pin setter. Items: medal coin, trophy, whistle (freeze enemies), token.
Balls/props: soccer, basketball, football, baseball, tennis, bowling, golf, volleyball/beach, dodgeball, puck, frisbee. Gear: Baseball Bat, Tennis Racket (reflects), Hockey Stick, Golf Club, Boxing Gloves, Bow, Pogo Stick, Skateboard. Goals: soccer goal, hoop, end zone, bases + home plate, pin rack, golf hole, archery target, dunk tank. Spells: Super Kick, Magnet Hands. Vehicles: Race Kart 2, Bobsled, Sprintbird, ice buffer.

## 3. Cross-cutting player systems (src/systems/). The player owns one `Loadout` (constructed in PlayerController); it is the only new thing movement code talks to.
### 3.0 Input contract
| Field | Keyboard/mouse | Gamepad | Touch |
|---|---|---|---|
| attack {pressed,held,released} | LMB (pointer-locked), X | RT(7) | ATK |
| aim {held} | RMB (pointer-locked), V | LT(6) | AIM toggle |
| cast {pressed} | G, MMB | RB(5) | card tap |
| swap {pressed} | T | Y(3) | SWAP |
| drop {pressed} | H | hold Y | - |
| spellSel (-1 or 0..5), spellCycle (±1) | Digit1-6 | d-pad L/R | card tap |
Unchanged: Space, Shift/C, E/F/J action, R, Tab, Q/Z + wheel zoom. Gamepad crouch narrows to LB(4)+L3. LMB maps to attack only; PlayerController treats attack.pressed as action.pressed when `loadout.wantsAttack()` is false, so unarmed LMB-dive/dismount work as today.
### 3a Carry (systems/carry.js, systems/props.js)
```js
defineProp({ id, franchise, label, radius, mass /*0.2..8*/, bounce /*0..0.9*/, roll, shape:'ball'|'box'|'oval', carry:'overhead'|'hand'|'none',
  kickable, throwSpeed, hit:{kind:'ball',damage}, fuse?, gravityScale?, onImpact?(prop,hit,ctx), buildMesh }) -> part def (category 'sports' or 'items') creating a PhysProp
class PhysProp extends Actor  // isProp, carryable; moveBody; restitution; rolling spin; sleeps; reports to goal sensors; onHit applies impulse
player.loadout.carry: { item, pickUp(prop), throw(charge 0..1), drop(), kickCheck() }
```
Action priority: mount, then pick up nearest carryable within 1.6 m in front 120°, then powerup onAction, then dive. Carrying: parented to overhead/handR socket, colliders disabled, run speed x(1-0.06*mass), no dive/pound/wall slide; attack throws (hold 0.6 s to charge; aim ray or facing+25° arc); action drops; hurt drops. Kick: running (>3 m/s) into a kickable prop -> impulse; dive/slide = power kick. Thrown prop hitting an Actor -> onHit({kind:'ball'|'blunt'|'explosion', damage, from, dir}). Base props: crate, barrel, bomb (3 s fuse), + the champ balls.
### 3b Equipment (systems/loadout.js, weapons.js, combat.js, projectileKit.js)
```js
defineWeapon({ id, franchise, label, slot:'hand'|'back', kind:'melee'|'ranged'|'tool', buildMesh(kit), icon,
  combo:[{time, active:[t0,t1], range, arcDeg, damage, hit:'slash'|'blunt'|'pierce', lunge, knock}], heavy?,
  projectile:'<projDefId>', fireRate, spread, pellets, ammo, clip, reload, charge?, recoil, auto, reflect?,
  tuning?(t), onUse?(player,ctx,aim), onHold?(player,ctx,dt), passive? }) -> registers weapon + pickup part `gear_<id>` (category 'gear')
defineProjectile({ id, speed, gravity, radius, life, hit:{kind,damage,element}, bounce, pierce, homing, splash, trail, onImpact, buildMesh }) -> hidden part def
ctx.equipment = { give(id), remove(id), has(id), active, list /*<=4 hand*/, back, cycle(dir), ammo(id), addAmmo(id,n) }
ctx.combat = { meleeArc(origin, yaw, {range, arcDeg, height, hit}) -> Entity[], fire(projId, {from, dir, owner, speedMul}), explode(pos, r, hit), aimRay() -> {origin, dir, point, entity} }
```
4 hand items (T cycles, H drops), 1 back item. Melee: combo steps with buffered chaining, full locomotion, small lunge via addExternalVelocity; heavy attacks 0.25 s controlLock. Each entity hit once per swing. reflect flips enemy projectile owner. New hit kinds: slash, blunt, pierce, shot, ball, ice, shock, magic, water (+hit.element, hit.knock, hit.damage). Actor.onHit applies hit.damage ?? 1 for unknown kinds, so existing enemies work. Enemies may declare `resist:{pierce:0}`, `weak:{fire:2}`. Ranged: hip-fire soft auto-aim (nearest enemy within 35° of facing and 25 m); hold aim -> camera setMode('aim') (shoulder 0.9 right, dist 3.5, FOV 50), player.faceLock = camera.yaw, speed x0.6, HUD reticle. Tools: Grapple (aim ray hit within 22 m; pull; jump cancels with fling), Jetpack (back; hold jump in air, fuel gauge), Glider (t.glide), Pickaxe (crush), Lantern/Spook-Vac (onHold cone). powerups.js gains registerPowerup(def) with absorbsHit:false.
### 3c Spell deck (systems/spells.js)
```js
defineSpell({ id, franchise, label, color, glyph, mana, cooldown, cast(player, ctx, aim, level) -> bool, hold? }) -> pickup part `spell_<id>` (category 'spells')
ctx.spells = { deck /*[{id,level,cd}] max 5*/, selected, mana, maxMana:100, add(id), remove(i), select(i), cast(i?), canCast(i) }
```
Duplicates level up (max 3). Mana regen 6/s. Digit1-6 select+cast, G/MMB cast selected. Deck persists across respawns. World.timeScale for Time Slow (entity dt only).
### 3d Mounts (systems/mounts.js)
`class Mount extends Actor`; mountable contract + `seatYaw`, `riderPose:'ride'|'sit'|'stand'|'hang'|'pilot'|'prone'`, `usesJump`, `usesAttack` (attack -> mount.onAttack), `allowLoadout`, protectsPlayer, hidePlayer.
`defineMount({ id, franchise, label, gait:{walk,run,accel,turn}, jump:{vel,airJumps,glide,flap}, swim:'none'|'surface'|'dive', ability(mount,ctx), wild, buildMesh, rig })`. Gallop sprint w/ stamina, double jump, flap+glide, dive. PlayerModel.setRiderPose(pose).
### 3e Flight & spacecraft (systems/flight.js)
`defineCraft({ id, franchise, label, model:'fighter'|'hover'|'heli'|'plane'|'balloon'|'broom', speed:{min,cruise,boost}, turn:{yaw,pitch}, hull, weapons:[{projectile,rate,mounts:[[x,y,z]]}], vtol, buildMesh })`. move.x yaws with visual bank; move.z pitches (fighters/planes) or forward/back (hover/heli); jump = boost/ascend; crouch = brake/descend; attack fires; action exits. Hull hp; explode + respawn at home after 5 s. Camera setMode('flight'). Landing pads refuel + checkpoint. Level settings: `gravity` multiplier (0.2..1.5), skies += space, nebula, neon, storm, undersea; `bounds`.
### 3f Sports & objectives (systems/objectives.js)
```js
settings.objectives = [{ type:'reach_goal'|'collect'|'defeat'|'score'|'pins'|'race'|'survive'|'deliver', tag?, count?, time?, label? }]  // empty = legacy (goal_star wins)
settings.objectiveMode = 'all' | 'any'
ctx.objectives = { list, report(type, {tag, n=1, by}), progress(i), done(i), allDone, onChange(fn) }
ctx.game.score = { add(team:'player'|'rival', n, tag), get(team) }  // emits 'score'
```
Goal parts own sensors detecting PhysProps (or the player) -> objectives.report('score', {tag}) + confetti. Pins down when tilted >45°. 'defeat' listens to enemyDied. HUD: objective checklist, scoreboard, race timer.
### 3g Collection & unlocks (core/Collection.js)
localStorage `toybox.collection.v1 = {tokens:{[franchise]:n}, unlockAll:false, seen:[]}`. `<fr>_token` collectible (+ capsule worth 5). Tiers at 0/5/15/30 tokens; ~55% of parts tier 0; meadow all tier 0. "New toys!" toast. Levels with locked parts always load/play. "Unlock everything" toggle.

## 4. Changes to existing modules
- core/constants.js: FRANCHISES; 4 categories; SKIES += space, nebula, neon, storm, undersea; SFX_NAMES += swing, slash, clang, bow, laser, blast, reload, empty, cast, zap, freeze, heal, gallop, neigh, roar, thrust, whistle, cheer, bounce, pickup, equip, unlock; PARTICLE_KINDS += slashArc, muzzle, magic, ice, shock, bubble, leaf, ember, trail; EVENTS += equip, ammo, spell, mana, score, objective, unlock, mount.
- play/World.js: ctx gains equipment, combat, spells, objectives, collection, aim; timeScale; settings.gravity; actor activation radius; shared-geometry guard on dispose.
- play/PlayerController.js: hooks only: loadout = new Loadout(this, ctx); _computeTuning: loadout.tuning(t) + gravity scale; start of fixed update: loadout.step(dt, input); action: carry pickup + attack->action fallthrough; faceLock; mounted step: usesAttack, allowLoadout, seatYaw; hurt/kill/respawn -> loadout.onHurt()/onRespawn(). No tuning numbers change.
- play/PlayerModel.js: sockets handR, handL, overhead, back, head; swingAnim(step), aimPose(on), castAnim(), setRiderPose(), setCostume().
- play/Input.js: 3.0 fields + touch buttons. play/ThirdPersonCamera.js: setMode('follow'|'aim'|'flight'), aimRay().
- play/Actor.js, parts/enemies_base.js: gravity scale, resist/weak, frozen status, time scale.
- play/GameState.js: score, win gate, mana passthrough. ui/Hud.js + ui/hud/*: weapon/ammo widget, reticle, spell bar + mana, objectives, scoreboard, stamina/hull, unlock toasts, context-sensitive control hints.
- editor/*: franchise chips, locked state, level settings (objectives editor, gravity, sky, costume, start loadout), thumbnail policy. gfx/environment.js: new skies.

## 5. Work breakdown
Phase S0 (integrator, serial): constants; src/systems/api.js exporting WORKING define* factories that return real part defs with stub entity classes (plain pickups/mounts/props); ctx.* no-op stubs in World; Input fields (false); src/franchises/index.js + 9 folder scaffolds each with one sample part. Build green.
Phase S (systems, parallel with F):
- S1 Combat: systems/{loadout,carry,props,weapons,combat,projectileKit}.js, play/PlayerController.js, play/PlayerModel.js, play/powerups.js, base props + base weapons.
- S2 Magic & rules: systems/{spells,objectives,sports}.js, core/Collection.js, play/GameState.js, ui/Hud.js, ui/hud/*.
- S3 Engine & travel: systems/{mounts,flight}.js, play/{World,Actor,Input,ThirdPersonCamera}.js, gfx/environment.js, parts/enemies_base.js.
- S4 Editor & scale: editor/*, registry.js, gfx/{thumbnails,instancing}.js, franchises/_shared/*, franchises/meadow/*, perf.
Phase F (8 streams): each owns only src/franchises/<id>/**. Code against PLAN.md contracts, EnemyBase/Patroller/Mech/Collectible + partkit/mech_util helpers (read-only), systems/api.js define* signatures, fkit, hit kinds, new SFX/particle names. Missing things go in the handback.
Recipe: pick file by kind; id `<fr>_<name>`; models with fkit materials and module-level cached geometries flagged `geometry.userData.shared = true`; buildMesh pure; scenery = def without create; enemy = subclass EnemyBase, think(dt,ctx), hp, stompable, resist/weak, ctx.combat.fire for shots, editorGizmo; gear/spell/prop/mount/craft = one define* call; set tier/tags; build; test.

## 6. Performance guardrails
Don't dispose shared geometries/materials on despawn. Only cached materials; clone only for flashes. Canvas textures <=256 px, <=6 per franchise. Instancing for coins/tokens/pins. Actor activation radius (70 m slow think, 120 m frozen; bosses exempt); separation via spatial hash. Budgets: 64 projectiles, 40 awake PhysProps, 6 summons, 80 active enemies. Thumbnails only for visible tiles (3/frame, LRU 400). Virtualised palette grid. Franchise modules do no work at import time; models built lazily. Bundle target < 3 MB. No per-frame allocations. world._perf < 4 ms on showcase.
