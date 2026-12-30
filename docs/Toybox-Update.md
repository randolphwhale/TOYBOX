# Toybox Builder • 20 December 2026

Open Toybox-Builder.html in a desktop browser. Export your levels from the older build before moving files. Browsers can keep local saves separate for different paths.

## Successor • Achievements in place of the Sticker Book

Makers set up achievements for the players of their game. Open **Level → Achievements** (or **Game Board → Settings → Achievements** for the whole game), give one a name, a description and a sticker, and choose the picture, the shape and both colours. It can take a number to earn, such as 50 enemies, and it can be secret. In **Rules**, choose **give the achievement** or **add 1 to the achievement**. The new trigger **any of a group is defeated** counts enemies one by one.

Players see the sticker pop up when they earn one, and all of them under **Achievements** in the pause menu. In a game they are kept in the save file, and the count carries on from level to level. What is earned stays earned after dying. A level outside a game can have achievements too; they last until the player leaves.

The built-in stickers are gone. The Sticker Book and Sticker Board pieces show the achievements of the game being played.

## Successor • Dying rewinds the level

When Lad dies, the level now goes back to how it was when the checkpoint was first reached: coins and the coin count, enemies, boxes, doors, keys, goals, gear and powerups. Before any checkpoint it goes back to the start of the level. Holding Retry does the same without counting a death.

To keep the earlier behaviour, open **Level → When the hero dies** and choose **Keep progress**. Older levels have no saved choice, so they rewind too. Matches, score games and survival games keep progress unless you choose otherwise.

## Build 42 • Borrowed Wings and Melt and Set

**Borrowed Wings** is a short flying course. Stand by Flit, press Shift + E, release Shift and fly forward with W. Hold Space to climb, let go to hover and press E over the garden to come back as Lad. These are the default bindings. Use the on-screen prompts with remapped controls. The [maker guide](qa/release/build42/hosts/Maker-guide.md) explains how to build a course and the [exceptions list](qa/release/build42/hosts/Exceptions.md) explains protected actors.

- Hosts use movement, abilities and poses drawn from their species. First-person view, control prompts, exit clearance and the return to ordinary enemy behaviour have changed.
- In **Melt and Set**, solid ice keeps its outline against the lake. Ice still lets some colour through, water in front can cover it, and thin ice shows an advancing fracture. Its collision, breaking and refreezing remain part of the challenge.
- On **Sunny Side Sprint**, clicking Play Again no longer leaves the character frozen. The game also filters the abrupt mouse movement some browsers send on recapture. In **Clover Common**, ledge grips sit closer to the rim and portal labels scale down at close range. A turning ledge releases Lad if it would drag the character through another solid.
- Reading signs now takes the lettering and Lad’s hat into account. During the Mascot challenge, reading takes priority over boss tracking. Base movement speed has not been increased.
- [Test record and limits](qa/release/build42/README.md) · [Where the roadmap stands](ROADMAP-STATUS.md) · [Wednesday handoff](CLAUDE-HANDOFF.md)

## Build 41 • Mothlight Lane and Polygon Studio

Import [Mothlight Lane](qa/release/build41/polygon/mothlight-lane.level.toybox) and run through the arch. Jump beneath the moth, then jump beyond the lamps. Open the level in the editor and inspect the blue step, the arch and the lamps. The step is solid. The arch is safe to walk through. One drawing supplies three lamps with different glass colours.

Select **Custom Decor → Polygon Studio** to draw your own prop. Move a corner, click an edge to add another, or drag an entire layer. Give it depth, a finish and a pivot. Preview the shape from the side and at its actual size before deciding which parts Lad can stand on. The [drawing guide](qa/release/build41/polygon/README.md) explains pivots, collisions, shortcuts, the design shelf and linked copies. Export a file to take a design to another computer.

Very long runs of stepping stones keep individual landing surfaces. The terrain renderer spends more detail near the camera. You can inspect [the close rim](qa/release/build41/sections/lip.png) and [the full field](qa/release/build41/sections/overview.png). Wind streaks and other trap effects now start consistently when you retry.

## Build 40 • Signal Hill, Orchard Post and Tumbling Ferry

**Signal Hill** is a short course you can [import and edit](qa/release/build40/climbing/signal-hill.level.toybox). Hold forward up the pole. Pause on the cap or jump to launch toward the pier. Climb the ladder, spin through the open net near the yellow stripes, then jump off. Take a running leap from the red stripe at the last wall. There are 22 coins to find.

### Trying again

**Play again** returns control to Lad. If a menu needs the mouse just as the browser asks you to click to resume, you can use the menu directly. Retrying from a kit also closes the editor's old victory card.

### Climbing and jumping

- Jump off, slide down and let go work on ladders, poles and nets. Release the slide button to brake. After letting go, you can keep holding forward without catching the same grip immediately. Follow the prompts for your current controls. Pause while hanging to see the full list.
- Move sideways on a net. Spin through when the other side is clear. Against a wall you can still spin in place. At the top of a pole, press down to lower yourself back onto it.
- Lad reaches over the lip and shifts weight onto the landing. Running straight into a ledge gives you a quicker vault. From a hang you can shuffle along the edge and then pull yourself up.
- The white jump trail follows Lad around curved worlds. The running speed, jump physics and gravity range in saved levels are unchanged.

### In Lad and the Great Unboxing

- You can choose **Play again** after a win and run straight from the start. The result card gives control back to Lad and keeps your best result.
- At Sunny Side Sprint’s door in Clover Common, Lad can draw up his feet over the topiary and finish a vault. If the path above is blocked, you can shimmy or let go.
- When you read, the camera finds the lettering on your side of the sign. It keeps your approach angle during a boss encounter, including at Dot’s sign in The Unbeaten Mascot.
- Townsfolk ease into their stride and slow down before standing still. Look for Grubb in Clover Common.
- The narrow strip of earth that crossed some grassy edges is gone. The patterned sides and the soil underneath stay visible.
- Movement can now stop after an incomplete keyboard release, a missed focus change or a failed input read. The [canal tests](qa/release/build40/world1/README.md) explain the remaining case when a browser sends no signal at all.

### Other courses

**Orchard Post** is a new side-scrolling starter under **Add level**. At the first sign, use Interact to pick up the crate. Use Flip to go behind the post office, then return to the lane and set the crate on the yellow plate. Wait for the bridge to unfold. Past the flag you can ride the Trotter or go after all 30 coins on foot. Try another excursion at the windmill. The buildings, signs, artwork and wiring are editable.

**The Hidden Bend** is a shorter lesson with 13 coins. **Tumbling Ferry** asks you to stay on two turning decks as the world tips upside down. Hold forward to cross both seams and follow the 15 coins. Open the [course files](qa/release/build40/README.md) using Import. Choose Play now to try one, or edit a copy.

### New controls for makers

- In the View settings, **Flip 2D / 3D** can keep a **Steady 3D heading**. Adjust **Look down** to see over scenery. **Flip on tamed mounts** lets the whole group change views. Both options start off in older levels. The normal keyboard binding is V. The on-foot and riding bindings can differ.
- A ring and pointer show the proposed return. A diamond means a nearby alternative or the takeoff point. A cross means there is no room yet. The marker stays visible through scenery. A clear spot in midair still requires a landing. Crates, the mount and the rider all need to fit. Moving doors recheck the destination before letting go.
- On an Item Detector Plate, turn on **Require a load resting on the plate** for deliveries. Carrying a crate above it no longer counts in this mode. Older plates keep the original detection mode.
- Rules can teach, remove and respond to all 20 hero moves. A **double jump** chains a second leap from the ground as you land. An **air jump** needs a source of extra jumps such as Wings. Existing spin rules still recognise air spins. You can also respond specifically to an air spin.
- A Start Race rule can select a kart grid by a unique track name. An empty or unmatched name keeps the selected grid. Legacy circuit gates work when there is no kart controller.

### Movement and combat

Turning platforms carry you around their pivot. Linked terrain pieces, enemy patrols, carried explosives, rideable mechanisms, pressure traps and sight lines now account for local gravity. A latched bridge, piston, portcullis or drawbridge no longer repeats its arrival effects while standing still.

In a new **Orbit Trials** game, **Power Spiral** has room for a full jump above the top catwalk. Destroy the glowing power nodes at the inner ends of the steps, then attack the exposed tower. The next set stays attached to the steps, even when the last hit comes from another side of the planet. Use **Catwalk width** on Overlord MAINFRAME to adjust the space for landing. Existing towers retain their original width.

This is a development checkpoint. [Test notes and open work](qa/release/build40/README.md) cover the tested combinations and outstanding checks.

## Build 39 • Ribbon Moon visual alignment

Corrected the moving-player sink/hover issue on the figure-eight Ribbon Moon. Step smoothing now respects the rotating gravity frame; mounted Lad stays aligned with the seat. Ordinary step animation remains supported. Tested the ring, figure eight, enlarged and translated variants at 20–120 FPS, and measured both model and physical position, including the actual rendered tube. Four enemy types and four ride types passed targeted alignment tests. Offline Chromium run passed. See docs/qa/release/build39 for evidence; broader gravity and release work remains open.

## Build 38 • Six new Orbit Trials and a gravity checkpoint

Choose **Orbit Trials** when creating a game. It now includes 26 editable first-person encounters. The six new ones appear after Brass Sunset. Existing games retain their own level lists.

| Trial | How to play |
|---|---|
| The Brass Giant | Jump the Walker’s orange rings and use rockets against its armour. |
| Ink Tide | Watch the tentacles and aim at the Kraken between volleys. |
| Spring Thaw | Use the Ember Lantern to melt Grandmother Glacier’s four glowing joints. |
| Thunder Run | Dodge Grumblejaw’s charges and fire between leaps. |
| The Last Shuttle | Follow Admiral Quasar with the prism when the shield opens. |
| The Fourth Fold | Look for openings through the dragon, tiger, crane and ribbon forms. |

### What changed during play

- Shock rings from the Vanguard Walker, Blender Baron, Soufflé Sultan, Chief Yodelmop and Grandmother Glacier use the curved surface for both the visible wave and its hit test. A passing wave can hit only once. The kart’s chassis matters when the rider is above it.
- The Twin Tugs tether now meets both partners on a planet. Fire hits register against Glacier’s joints in the same coordinates as her model. Grumblejaw’s leap stays closer to the planet and the reward returns to its surface even after an airborne defeat.
- The Sultan can feel a nearby burner on a curved world. His cream-puff platforms follow his gravity. The Baron’s button rises when it is ready, and the motor gives Lad a safe rebound after a successful stomp.
- Pulsar Press and Slamjack align their warning marks and strikes on curved and moving supports. Sweepbot pushes at its rotating brush, including a kart’s wider body. Pop-up rewards settle closer to the surface for collection.

### Evidence and limitations

All 67 tracked boss and mini-boss encounters reached their tested finish on a sphere and a cylinder. Across those 134 runs, 106 ended with stars and 26 with other pickups. Both Twin Tugs runs ended with both partners defeated. Some arenas use selected equipment, a particular arena radius or additional healing. These runs cannot establish every optional phase, custom configuration or difficulty curve.

The 116 entries skipped in the previous initial contact test received four-second approaches on foot and in a kart. Seventy-one produced a damage request in at least one approach. Twenty-seven showed no damage request, newly spawned entity or active parent body during the short runs. Eight of these supported Lad in separate landing tests. Some are deliberately harmless or need supporting pieces. The source archive contains the individual results and roadmap.

The offline Chromium checks cover opening views and HUD spacing across the 26 trials. Firefox, broad performance, balance and full playthrough testing remain outstanding.

## Build 37 • Gravity, return swings and the 2D landing preview

Choose **Orbit Trials** when creating a game. The template now has 20 editable levels. Existing games keep their level lists. The new levels use first-person controls. Some use the wound and recovery rule, so back off when the red border appears. The supplies around the arena provide ammunition and healing.

| New trial | What to try |
|---|---|
| Flight School | Jump through the rings in sequence, light four beacons and duel the Headmaster. |
| High Water | Use the pillars to line up shots and jump over the waves. |
| The Longest Day | Cut through the Pharaoh’s shield with the prism. |
| Break Formation | Dodge the fists, then watch the vents as the robot splits. |
| Double Oven | Shoot each resting mitt and use the short opening when both are dazed. |
| Board the Anvilhead | Find all four engines under the raised ship. Fight the Admiral after it sinks. |
| Power Spiral | Use the neon ledges to reach the nodes. Hit the core between sets. |
| Return Match | Face the incoming purple orb. Tap attack just before it reaches Lad, then close the distance. |
| Brass Sunset | Fire rockets at the armour and jump the steam rings. |

### Changes outside the trials

- The baseball and cricket bats can now return incoming shots during a normal swing. The active part of the swing must meet a shot approaching from the front. Charged swings still work.
- When leaving a 2D lane temporarily, look for the landing ring. Mint means a direct return. Amber marks a nearby opening or the original launch spot. Red means the lane is blocked. Return checks the current obstacles again, including doors that moved after the preview appeared.
- On curved terrain, patrols and timed machinery now use their original routes as gravity turns. The Shredder can follow a long sweep without losing the surface when its projected path extends beyond gravity capture distance. Changes also cover hovering enemies, jumping stations, landing markers, moving decks, the Headmaster’s course, Mainframe ledges and Broadside Battery impacts.
- Tilted body contact now accounts for the full width and end faces of the two bodies, including wide karts.

### What was checked

The previous foot and kart contact table exercised 415 unique types. This pass screened 532 ordinary enemy entries on a sphere and cylinder. Of those, 498 identified themselves as enemies in play. The remainder include spawners and controllers. The cylinder pass enlarged 397 entries and installed pacing on 279. Each initial run lasted up to two seconds. The number of ordinary placements moving more than two world units in one frame fell from 79 to four. Some moves deliberately teleport.

416 ordinary types passed 14,976 simulated boundary checks. They compare just-inside and just-outside contacts at nine relative angles on foot and in a kart. These tests intercept the contact callback. They do not measure whether damage, immunity or knockback happens at the right moment. The 116 entries skipped at startup received longer movement checks, up to ten seconds each. Attack-specific checks remain open.

Lad reached the intended reward in all 94 previously tracked boss and surface pairs, including 86 stars, six tokens and two Golden Spoons. Another 20 bosses and mini-bosses emerged during live inspection. Across their 40 extra runs, eight reached a Goal Star, 15 recorded a defeat without proving the intended reward and 17 remained unresolved. Those runs used a generic prism arena. Some fights need their own supports or a different objective. This is automated coverage. Difficulty and fairness still need player testing.

The source archive includes the roadmap, test programs, encounter table, individual enemy results and offline browser evidence under docs/qa/release/build37. Build 37 remains a development build.

## Build 36 • Five more Orbit Trials

Choose **Orbit Trials** when creating a game to get all eleven editable arenas. Existing projects keep their own level lists.

- **The Harvest Crown** and **King of the Hill** put Strawgantua and Mega Mungo on moons. Jump the shock waves, climb the temporary pillars or shoot high.
- **Rush Hour** pits you against Gridlock on a cylinder. Break the signal boxes to open a damage window. If you miss, another set appears.
- **Craterfall** gives you a cylindrical Hollow Moon arena. Move off the impact marks and use the fallen rocks for height.
- **Last Train Home** puts the Midnight Express across a moon. Break the couplings at each phase. The starting view now faces the train and its cab lights sit outside the hull.

Boss Builder's **Drop a star** now creates a Goal Star. If a boss should never finish a level, turn this off. Check older levels where the previous coin fallback may have masked an enabled setting. Machine bosses place their supports on curved ground. Temporary pillars and boulders align their visuals and collisions with the surface and follow translation and yaw. Launched pickups such as Ser Cinder's token now fall with local gravity.

Simulated controls verified 70 Goal Stars, six tokens and two Golden Spoons across 78 boss and surface combinations. Four historical rows are hidden components. Sixteen encounter combinations remain open. All eleven courses loaded offline in headless Chromium. The tests also covered missed openings, six pillar landings and eighteen thrown pickups. Difficulty, arbitrary moving terrain, other browsers and full release testing remain open. See docs/qa/release/build36 inside the source archive for the matrix, logs and reproduction steps.

## Build 35 • Water and After Midnight

**Exploration** is the new name for the former Quest panel. It handles gates, abilities, maps and reachability. Use **RPG → Quests** for missions. Existing data and commands retain their keys. The roadmap calls for a decision together about combining mission tools after reviewing the advantages and drawbacks. No migration has taken place.

**Water Blob** now uses Lad’s chest consistently. A manual leap can clear the same blob without immediately starting a new swim. A neighbouring blob can catch Lad straight away. A downward swim can leave through the bottom. Bubbles rise without making splash rings. One crossing produces one bounded spray and a small ripple oriented to the water surface.

**After Midnight** is a sixth editable level in the Orbit Trials game template. Jump the clock hand, evade each act and fire at Ringmaster Overwind while he winds down. The hand follows the surface and uses the same path to draw and check contact. The arena has hearts and supply caches.

Automated tests covered 24 blob exits at 30, 60 and 120 fps, three pool shapes, a moving blob, adjacent blobs and a tube. The Ringmaster tests completed three phases and collected both stars. These tests do not establish human difficulty or all combinations of moving terrain, water, gravity and vehicles. The source includes the roadmap and the latest boss results under docs/qa/release/build35.

## Build 34 • Returning to the lane

- Returning from 3D now starts from the live camera position and viewing direction. The camera arcs back to the lane, with extra time for longer crossings. Lad's model and shadow ease through the depth change. Gameplay uses the checked landing point immediately, so a hazard there can still hit during the transition.
- Holding a diagonal into a wall preserves movement along the wall. Lad braces when pushing hard into it. The quick check under a curved ceiling now samples the same rim as the detailed collision check.
- The new tests cover five return depths up to 16 metres, rotations and frame rates on walls and an enlarged Arch Bridge, an offline keyboard flip and a mission that opens a gate. The terrain suite passed 47 checks and failed its mesh budget sweep for some high section counts and scales. See docs/qa/release/build34 for logs.

### Which quest tool?

Use **Quest → Gate wizard** to control access to places. It also has tools for ability progression, rooms, maps and checking reachability. Use **RPG → Quests** for missions with steps, dialogue and rewards. RPG adds character progression and changes combat. The two systems maintain their own progress.

To connect them, enter garden_open in the mission reward's Game flag field. In the Gate wizard, choose A rule flag and type garden_open. Place the gate. The mission now unlocks it when you finish. Use the same spelling in both fields.

Level objectives can also be grouped by Quest name for a level checklist. The dialogue editor lists these groups. NPC dialogue checks matching RPG quest IDs first, so give groups and RPG quests different identifiers.

## Build 33 • Orbit Trials

Open the Game Board and choose Orbit Trials from the new game templates. The five first-person arenas are editable. Each starts with a weapon pickup. Look for supply crates to replenish ammunition and health. Collect the Goal Star after the fight.

- **The Three Seals** — Read the Sphinx’s clue, move onto the matching glyph and shoot during the stun.
- **The Last Reservoir** — Shoot a bullseye, then turn to fire on the stranded rider. Each distinct relay opens a stage. If the worm dives before you score a hit, the opening repeats.
- **Chasing Noon** — Jump the sweeping attacks and shoot when the Sentinel’s shadow reaches the glyph.
- **The Last Roundabout** — Jump the charge, hit dizzy horses and fire at the exposed carousel.
- **Brass Orbit** — Jump the baton, follow the blue cue to the next gong and use Interact on the downbeat. Three good strikes open a firing window.

The Sphinx’s plates, the Maestro’s baton and the Sentinel’s sweeps now follow curved arenas. The drawn paths and contact checks use the same samples for the baton and glare beam. Fixes also cover detached horses, knockback between different gravity orientations and rewards dropped after projectile hits.

Ten new simulated fights reached level completion across the sphere and cylinder. This brings the cumulative count to 70 of 98 boss and surface combinations. The Maestro gives you one bar before the first sweep. The older 60 wins used a different test that stopped at defeat. Human difficulty, unusual terrain, moving groups and full release testing remain open. The source includes the updated roadmap, test scripts and results.

## Build 32 • Hidden paths

### Give a room its own moves

Open **Level Settings → Hero moves** for 20 permissions. Turn off Jump to lock jump combinations. Their individual settings return when you enable Jump again. A second jump in a running chain is Double jump. Air jump allows the extra midair leap from an ability or item. Allowing a move does not grant the required equipment.

For a local rule, place **Logic → Move Zone**, stretch the volume over the room and open **Local moves** in its inspector. View Zone and View Room also have this section. Each permission can inherit, allow or block. A higher priority wins for that particular move. Smaller zones win ties. Entering and leaving a zone keeps the underlying level and event settings intact. An explicit local permission can override the top-down jump restriction. Swimming and vehicle controls retain their shared inputs.

Try a no-jump gallery with a single springboard alcove. Block Jump at level scope. Put a Move Zone over the alcove and choose Allow for Jump. Set Wall kick to Block there if the walls should be impassable. You can make a zone appear or vanish through rules.

### Choose what happens when scenery hides Lad

Set **When scenery blocks Lad** in Game Board → Settings → Game settings. Override it in **Level Settings → Hero moves**, or select an individual piece and open **Camera**. The piece takes priority over the level, which takes priority over the game.

- **See-through hole + silhouette** keeps the familiar automatic reveal.
- **Silhouette only** keeps the scenery intact and shows Lad’s outline.
- **Solid: Lad is out of sight** lets solid scenery obscure him completely.

A piece has one more choice, **Secret**, which also stops the camera from ever looking past it (this was the separate switch “Camera can't see through”). Existing secret blockers and camera limits still protect secrets. These options affect occlusion, leaving the piece’s normal material and collision intact.

### Build a hidden passage

- **Starts hidden** in Existence leaves a piece inactive until an event brings it into play.
- **Invisible in play** in Appearance hides the model. The piece can still block movement, respond to events and cast a shadow.
- **False** in Appearance → Terrain collision leaves the model visible and removes collision. Its own reveal takes priority over the Camera setting. Use **False • reveal nearby** for a soft-edged opening around Lad with a 0.5–12 m radius, or **False • fade whole piece** for a translucent wall. The surface returns as Lad leaves. Place a solid floor underneath the passage.

The reveal samples the interior of each piece’s collision shapes. Pieces without shapes use an approximate mesh bounding box. Very thin surfaces and irregular decorative outlines may need a thicker surrounding false wall. A false piece still exists for rules.

### Camera changes and verification

Crossing between fixed top-down and side views keeps a held direction aligned with the route until you steer or release. A perpendicular arrival stops instead of choosing a side. Hollowbell Keep’s matching quest and camera rooms now share one transition at West Well. A gentler rise over steep slopes reduced the worst measured camera jerk in the wall tests from 0.072 to 0.054 m/frame².

The source archive includes logs and screenshots under docs/qa/release/build32. Both directions through West Well were simulated with the guards removed to open the shutter. Separate tests exercised both directions and both view orders at 30, 60 and 120 Hz. All 134 wall tests, 55 camera checks, 45 view checks and 1,691 control checks passed. The terrain scan placed 1,932 visible catalogue definitions at nonuniform scale and found no active registered colliders in false mode. This scan does not judge each mesh visually or check every custom scripted interaction. The menu and rendering checks ran in offline Chromium. Windows Firefox remains unverified.

## Build 31 • Across the curve

### Try these changes

- In **Game Board → Settings → Game settings → Game balance → Tune game…**, open a group to adjust any of 22 rules. Try more XP with fewer stat points, a quicker reload with smaller magazines, or a tighter fusion window. Zero seconds disables fusion. Changes belong to that game. Growth settings affect future gains. Reset individual groups or restore defaults together.
- In **Pet moves**, change when an existing evolution happens or choose Never. Restore a species to undo its overrides.
- Try a recurring conversation with two companions. Set a friendship requirement for that pair, check any or all of a set of flags, and gate a sequel scene on an earlier ending. A reply can advance an active quest to a step by ID or number, change a channel, and lead to another scene. Recurring replies can still signal events on later visits, while rewards and quest changes apply once. Use exclusive groups for competing scenes and inspect the path checks before publishing.
- New Game Plus can carry pets and battle progress, home arrangements, pair relationships and RPG characters with inventory into a fresh save. Completed quests stay behind. Keep your original save for comparison.
- Export a Polygon Studio design as a .toybox.json file and import it into another project as an independent design. The preview reframes around the model bounds.
- Move a glass pipe junction on a line or bob it up and down. Sockets update when pieces move or turn. Steering uses local gravity. In a 2D flip, mint marks a clear return point and orange warns that it is obstructed.
- In first person, try a quick click on an automatic weapon, approach cover and reload. Set **Red tint (%)** in the recovery settings to change injury feedback without altering recovery time. Try borrowing the Sniper Nest, Fan Battery and Spotter Drone. Hold and release the nest’s shot, spray with the battery or pulse the drone. These actions can drive level signals.

### Verification

Offline Chromium checks covered firing, injury feedback, a story ending, possession, the model editor, tuning and pet settings. The RPG suite passed 56 checks and the input suite passed 32. Equipment checks validated 256 model transforms and aim across 13 guns in four orientations. These checks do not judge artistic quality. Windows Firefox and full game playthroughs remain pending.

The roadmap contains the acceptance criteria for all five stages. The source archive includes test scripts, screenshots, detailed results and the boss matrix.

## Build 31 progress

**Stages 1 and 2 remain open.** The roadmap records the acceptance criteria. The source archive includes the individual results in docs/qa/release/build31/boss-matrix.md.

- Gravity now follows moving anchors and curved scripted routes. Rotated belts, rebound direction, wind rounding and target-relative weak spots received fixes. The focused runs passed 432 size and movement cases and 120 directional defence checks. The 3,930 short placements screen for immediate simulation faults only.
- Lad beat 60 of 98 boss and surface combinations through simulated controls. Start the next pass with the 38 open rows. Build suitable arenas and give each fight the required switches, objectives and attacks. Trace phase transitions, damage sources, vulnerability and rewards. Recheck successful fights too. Record exclusions individually.
- Extend gravity trials to moving groups, concave seams, changing fields, mixed vehicle and mount transitions, spells, camera changes, saves and recovery. Compare attacks on screen with actual collision volumes throughout.
- Stage 2 gained game-wide tuning, deeper story conditions and inheritance, portable polygon designs, moving pipe updates, flip return feedback, equipment models and three host attacks. Remaining work includes species-specific movement and animation review, extreme model and collision cases, moving and tilted junctions, blocked flip returns, remapping, older saves and complete campaign playthroughs.

## Build 30 • Crossfire Courtyard

### Try the new moves

In **Borrowed Wings**, approach Flit and press Shift + E. Use left click to swoop. Right click (Aim, or LT on a standard controller) triggers **Rotor brake**. It tosses nearby foes into the air, pushes forward-facing foes away and gives you space by flying back. Tap E to leave. For your own courses, enable **Level Settings → View → Enemy possession**.

Each of the 501 default hosts has a named signature. Read the action order on the host card and watch the ring change colour. Aim starts the whole sequence. The clock on the card counts down to the next use. You can steer during a sequence. Leave room behind Wobbler when using **Bob and weave**. It deflects projectiles in the direction you face, then hops back. Accordion Crawler's **Squeeze box** draws enemies in, pushes them out and pulls them back. Use corners and cover to break line of sight.

The 26 primary control profiles remain. Changing Behaviour → Possession changes the primary profile while keeping the species signature. The signature animations combine shared poses, recoil, twists and limb movement where the model provides joints. These are procedural sequences. Creature-specific animation and combat review remain open.

### Build an ambush

Open the **Crossfire Courtyard** template. The gold beam tracks you until it turns red. Now step aside or duck behind a wall. Shoot the striped bullseye for eight seconds of safety. Use the supply crates beside cover. Try the same course with a free camera. Find the five pieces by searching for **lookout** or by name.

- **Sniper Nest** holds its aim during the last part of the windup. Use sight range, lock time and recovery to give players room to react.
- **Fan Battery** launches three slower projectiles. A longer approach gives the player more room to slip between them.
- **Spotter Drone** signals on a completed lock. Wire its output to a trap or gate. Cover prevents detection.
- **Bullseye Relay** accepts attacks as well as shots. Choose a hit count, time between hits and cooldown. Give its output and a guard's Sleep while ON the same channel, then set Extra sleep to make even a short pulse count.
- **Field Supplies** replenishes a limited-ammo weapon, or offers healing when ammunition is full. Adjust magazines and refill delay. Connect On use to an ambush.

### Gravity and verification

Circular routes could sink through a planet because the patrol ran on a flat plane. Spherical patrols now follow the surface and hop outward. Moving supports carry their previous contact through changes of gravity frame. A second correction keeps an already rotated ship from displacing its captain twice. A collision query also mistook a creature's boolean property for a set of objects to ignore.

The source archive includes the test scripts under dev/qa and results under docs/qa/release/build30.

- signature30 ran each host at 1.8× scale with a requested pacing behaviour on flat ground, in a sideways field and on a sphere. All 1,503 runs checked entry, ordered actions, finite orientation, positive vertical scale, synchronisation and exit. This does not measure the effectiveness of each action against every target.
- combo30 checked 128 configurations with four enemies, two sizes, four behaviours, four orientations and a moving platform nearby. ferry30 separately checked ten moving-platform rides at two speeds with a large patrolling enemy in the scene. The largest measured longitudinal slip after settling was about 0.002 m.
- orbit24 checked 49 bosses in three spherical placements for five seconds each. phases26 ran 36 seconds per boss on a cylinder with scripted health changes and selected phase transitions. All 49 passed the checks on rerun. These are placement and state tests. They cannot establish that every fight can be won naturally.
- lookout30 checked 18 cases across first-person and free cameras. courtyard30 checked the relay and wake-up in both. live30 opened the offline HTML in headless Chromium and checked the starting weapon, reticle, firing and injury overlay.

**Gravity remains open.** Test rotating supports, seams between irregular terrain groups, changes of field mid-attack, rider and enemy contact, and full fights with real inputs. The complete release and balance pass is still pending.

### Possession field guide

Default attacks and signature moves in Build 31. Search by enemy name or piece ID. Use Attack for the primary and Aim for the signature. Changing a host’s control profile in Behaviour changes the primary.

| Enemy | Attack | Signature | Sequence | Piece ID |
|---|---|---|---|---|
| Accordion Crawler | Electric pulse | Squeeze box | Pull → Push → Pull | fold_cw_accordion |
| Afterimp | Blink dash | Afterimage | Vanish → Drive → Vanish | cw_afterimp |
| Airlock Lurker | Ambush | Air seal | Pull → Push → Slash | star_airlock_lurker |
| Anchor Chucker | Arc shot | Anchor pull | Lob → Hook → Lift | tide_anchor_chucker |
| Anchor Drop | Arc shot | Chain crash | Lob → Slam → Lift | tide_anchor_drop |
| Angry Toaster | Air volley | Hot slices | Flare → Lob → Flare | crumb_angry_toaster |
| Ankylo Basher | Charge | Tail hammer | Retreat → Slam → Lift | fern_ankylo_basher |
| Anvil Squall | Air volley | Anvil rain | Lob → Lob → Slam | cloud_cw_anvil_squall |
| Arcfin | Snap | Fin blades | Crosscut → Bank shot | cw_arcfin |
| Archer Reed | Arc shot | Archer split | Pierce → Pierce → Spread | realm_archer_reed |
| Aurora Ribbon | Electric pulse | Ribbon dance | Crosscut → Frost → Crosscut | frost_aurora_ribbon |
| Aurora Wisp | Blink dash | Aurora trail | Vanish → Frost → Seeker | frost_aurora_wisp |
| Avalanche Roller | Snow roll | Avalanche | Frost → Slam → Slam | frost_avalanche_roller |
| Ball Roller Beetle | Swoop | Mud roller | Pull → Lob → Bank shot | fern_cw_dung_beetle |
| Ballast Brute | Ice slam | Ballast drop | Pull → Slam → Brace | cloud_ballast_brute |
| Balloon Bomber | Detonate | Air raid | Push → Lob → Flare | cloud_balloon_bomber |
| Balloon Hound | Charge | Air recoil | Push → Retreat → Retreat | carni_balloon_hound |
| Bandage Dancer | Whirlwind | Linen wrap | Hook → Bind → Slash | dune_bandage_dancer |
| Banner Bearer | Lance thrust | Rally flag | Brace → Push → Lift | realm_banner_bearer |
| Barbell Titan | Ice slam | Barbell curl | Lift → Pull → Lift | champ_barbell_titan |
| Bard Goblin | Electric pulse | Bard chorus | Push → Lift → Push | realm_bard_goblin |
| Barnacle Turret | Seed volley | Barnacle fan | Bind → Spread → Bank shot | tide_barnacle_turret |
| Barometer Bobber | Swoop | Storm gauge | Gust lift → Shock → Slam | cloud_cw_barometer_bobber |
| Barrel Roller | Snow roll | Barrel bounce | Brace → Bank shot → Drive | tide_barrel_roller |
| Bashful Blot | Blink dash | Ink retreat | Retreat → Vanish → Bind | cw_bashful_blot |
| Basket Cobra | Pincer clap | Venom bite | Spread → Bind → Slash | dune_basket_cobra |
| Bass Drop | Electric pulse | Bass quake | Lift → Slam → Shock | volt_cw_bass_drop |
| Bat Swarm | Swoop | Scatter bats | Vanish → Spines → Seeker | realm_bat_swarm |
| Beam Truck | Arc shot | Beam brace | Brace → Pierce → Pierce | stomp_beam_truck |
| Beat Bouncer | Landing quake | Bass landing | Vault → Shock → Slam | volt_cw_beat_bouncer |
| Bellows Jelly | Electric pulse | Bellows | Push → Shock → Push | tide_bellows_jelly |
| Bellyjelly | Electric pulse | Belly flop | Parry → Lift → Shock | cw_bellyjelly |
| Bilge Rat | Shoulder bump | Bilge bite | Retreat → Bind → Slash | tide_bilge_rat |
| Billboard Bot | Charge | Billboard block | Parry → Brace → Push | volt_billboard_bot |
| Blip | Shoulder bump | Warp ping | Vanish → Pierce | star_blip |
| Blizzard Sprite | Swoop | Blizzard | Gust lift → Frost → Spines | frost_blizzard_sprite |
| Blotter | Arc shot | Blot spray | Bind → Crosscut → Spread | fold_blotter |
| Bobber Mine | Swoop | Buoy burst | Brace → Spines → Slam | tide_bobber_mine |
| Bobwing | Swoop | Flutter kick | Vault → Retreat → Spread | cw_bobwing |
| Bog Hand | Ambush | Marsh drag | Hook → Slam | gloom_bog_hand |
| Bog Slime | Leaping strike | Bog splash | Vault → Bind → Slam | realm_bog_slime |
| Bog Slimelet | Leaping strike | Mud skip | Vault → Bind → Retreat | realm_bog_slimelet |
| Boing | Landing quake | Spring hammer | Vault → Slam → Lift | enemy_bouncer |
| Bomb Blimp | Detonate | Blimp drop | Push → Lob → Retreat | stomp_bomb_blimp |
| Bone Rattler | Rebound discs | Bone juggle | Bank shot → Lift → Bank shot | realm_bone_rattler |
| Bonk-head | Shoulder bump | Chin check | Lift → Slash | fern_bonkhead |
| Boulder Beetle | Swoop | Boulder drop | Vault → Brace → Lob | fern_boulder_beetle |
| Bounder | Landing quake | Long bound | Vault → Drive → Retreat | cw_bounder |
| Bounty Hound | Charge | Quarry chase | Hook → Seeker → Drive | gulch_cw_bounty_hound |
| Boxstep | Landing quake | Jack box | Vault → Brace → Slash | cw_boxstep |
| Broadside Battery | Seed volley | Broadside | Crosscut → Spread → Crosscut | cloud_cw_broadside_battery |
| Bubblegum Bit | Shoulder bump | Sticky retreat | Bind → Retreat | stomp_gum_bit |
| Bubblegum Blob | Arc shot | Gum bounce | Bind → Bank shot → Bind | stomp_bubblegum_blob |
| Bumblebarge | Swoop | Pollen ferry | Brace → Spines → Push | meadow_cw_bumblebarge |
| Cactus Jack | Needle burst | High noon | Pierce → Spread → Retreat | gulch_cactus_jack |
| Calliope Steamroller | Snow roll | Road press | Drive → Brace → Slam | carni_cw_steamroller |
| Candle Imp | Arc shot | Candle dance | Flare → Retreat → Flare | gloom_candle_imp |
| Candle Procession | Shoulder bump | Candle march | Flare → Flare → Push | gloom_cw_candle_procession |
| Cannon Clown | Seed volley | Circus shot | Bank shot → Spread → Lob | carni_cannon_clown |
| Cannon Crew | Seed volley | Three bells | Lob → Lob → Lob | tide_cannon_crew |
| Cannon Gremlin | Seed volley | Deck gun | Lob → Pierce → Lob | cloud_cannon_gremlin |
| Cannon Hermit | Seed volley | Heavy shell | Brace → Lob | tide_cannon_hermit |
| Canopic Hopper | Leaping strike | Jar guard | Vault → Brace → Spines | dune_canopic_hopper |
| Canopic Jumper | Leaping strike | Sand jar | Vault → Lob → Spread | dune_canopic_jumper |
| Carnivine | Pincer clap | Vine jaw | Hook → Pull → Slash | fern_carnivine |
| Catapult Elk | Arc shot | Ice lob | Lob → Frost → Lob | frost_catapult_elk |
| Cauldron Blob | Arc shot | Brew bomb | Lob → Bind → Flare | gloom_cauldron_blob |
| Chandelier Spider | Arc shot | Web lob | Hook → Bind → Lob | gloom_chandelier_spider |
| Cheer Pyramid | Ice slam | Pyramid pop | Lift → Lift → Push | champ_cheer_pyramid |
| Chili Imp | Arc shot | Chili dash | Drive → Flare → Retreat | crumb_chili_imp |
| Chrono Cadet | Shoulder bump | Time slip | Bind → Vanish → Pierce | star_chrono_cadet |
| Clam Row | Pincer clap | Snap line | Slash → Brace → Slash | tide_clam_row |
| Clank Deputy | Lance thrust | Deputy draw | Parry → Pierce → Slash | gulch_clank_deputy |
| Cleaver Chopper | Leaping strike | Cleaver drop | Vault → Slash → Slam | crumb_cleaver_chopper |
| Cobweb Shuttle | Pull foes | Silk swing | Hook → Bind → Retreat | gloom_cw_cobweb_shuttle |
| Coffin Lurker | Ambush | Coffin snatch | Vanish → Pull → Lift | gloom_coffin_lurker |
| Comet Pup | Charge | Meteor tail | Seeker → Drive → Flare | star_comet_pup |
| Compactor Mimic | Ambush | Compactor | Pull → Slash → Slam | volt_compactor_mimic |
| Compy | Charge | Pack feint | Retreat → Drive → Drive | fern_compy |
| Cone Hopper | Leaping strike | Cone flip | Vault → Slash → Lift | stomp_cone_hopper |
| Confetti Mortar | Seed volley | Cannon bounce | Lob → Bank shot → Lob | carni_cw_mortar |
| Coral Golem | Ice slam | Coral bloom | Slam → Spines → Brace | tide_coral_golem |
| Corps Tank | Charge | Siege salvo | Brace → Lob → Lob | stomp_corps_tank |
| Corps Trooper | Arc shot | March volley | Pierce → Drive → Spread | stomp_corps_trooper |
| Countess Vesper (boss) | Blink dash | Vesper bite | Hook → Seeker → Retreat | gloom_countess_vesper |
| Courier Bot | Shoulder bump | Rush delivery | Drive → Seeker → Crosscut | volt_courier_bot |
| Courier Swarm | Swoop | Flying parcel | Drive → Seeker → Seeker | volt_cw_courier_swarm |
| Coyote Clockwork | Shoulder bump | Coyote trap | Bind → Drive → Slash | gulch_coyote_clockwork |
| Crag Marmot | Leaping strike | Rock pitch | Vault → Brace → Lob → Bank shot | frost_crag_marmot |
| Crease Golem | Ice slam | Paper crease | Crosscut → Slam → Crosscut | fold_crease_golem |
| Crossing Warden | Lance thrust | Stop sign | Brace → Push → Brace | stomp_crossing_warden |
| Crowd Wave | Electric pulse | Stadium swell | Push → Gust lift → Push | champ_crowd_wave |
| Crumple Ball | Shell roll | Fold flat | Crosscut → Brace → Retreat | fold_crumple_ball |
| Curling Penguin | Shell roll | Banked slide | Frost → Bank shot → Drive | frost_curling_penguin |
| Cursed Armour | Lance thrust | Phantom mail | Vanish → Brace → Slash | realm_cursed_armour |
| Cutlass Swab | Lance thrust | Boarding step | Slash → Slash → Retreat | tide_cutlass_swab |
| Cymbal Monkey | Leaping strike | Cymbal clash | Vault → Parry → Push | carni_cw_cymbal_monkey |
| Dandypuff | Leaping strike | Seed drift | Vault → Gust lift → Push | meadow_cw_dandypuff |
| Data Leech | Pull foes | Tap current | Hook → Seeker → Shock | volt_data_leech |
| Deck Swabber | Lance thrust | Deck wash | Slash → Push → Push | cloud_deck_swabber |
| Deckhand Crab | Pincer clap | Sidestep snip | Retreat → Slash → Slash | tide_deckhand_crab |
| Diggle | Tunnel rush | Dig out | Vanish → Lift | enemy_mole |
| Dimetro Sail | Whirlwind | Sail gust | Gust lift → Brace → Push | fern_dimetro_sail |
| Dimling | Blink dash | Fade away | Vanish → Bind → Retreat | gloom_dimling |
| Dock Loader | Charge | Freight toss | Pull → Lift → Drive | star_dock_loader |
| Dodge Baller | Rebound discs | Dodge throw | Retreat → Bank shot → Bank shot | champ_dodge_baller |
| Dozer | Charge | Wide plough | Brace → Push → Slam | cw_dozer |
| Dozing Ogre | Ice slam | Wake roar | Brace → Slam → Push | realm_dozing_ogre |
| Dragonfly Ferry | Swoop | Pond dart | Vanish → Drive → Drive | fern_cw_dragonfly |
| Drawbridge Troll | Ice slam | Gate lift | Lift → Push → Brace | realm_cw_drawbridge_troll |
| Drift Jelly | Electric pulse | Drift spark | Gust lift → Shock → Seeker | star_drift_jelly |
| Drill Sergeant | Lance thrust | Drill lunge | Drive → Slash → Lift | realm_cw_drill_sergeant |
| Drill Tank | Charge | Twin drill | Drive → Slash → Slash | stomp_drill_tank |
| Dumpling Hopper | Leaping strike | Dumpling drop | Vault → Brace → Slam | crumb_dumpling_hopper |
| Dust Devil | Whirlwind | Dust column | Gust lift → Pull → Spread | dune_dust_devil |
| Dynamite Dan | Detonate | Twin sticks | Lob → Lob → Retreat | gulch_dynamite_dan |
| Echo Eclair | Electric pulse | Echo icing | Shock → Bank shot → Shock | crumb_echo_eclair |
| Echo Gull | Swoop | Echo wing | Bank shot → Seeker → Bank shot | cloud_cw_echo_gull |
| Echo Trooper | Arc shot | Echo shot | Bank shot → Pierce → Bank shot | star_echo_trooper |
| Eel Dart | Snap | Shock teeth | Shock → Drive → Slash | tide_eel_dart |
| Egg Thief | Leaping strike | Egg toss | Retreat → Vault → Lob | fern_egg_thief |
| Egg Timer | Detonate | Egg crack | Brace → Flare → Retreat | crumb_egg_timer |
| Egg Trooper | Arc shot | Egg guard | Brace → Lob → Spread | crumb_egg_trooper |
| Eraser Brute | Ice slam | Erase volley | Push → Parry → Push | fold_eraser_brute |
| Falling Chandelier | Ice slam | Crystal fall | Spines → Lob → Slam | gloom_cw_falling_chandelier |
| Fan Battery | Fan barrage | Crossfire | Spread → Crosscut → Spread | watch_rack |
| Firewall | Seed volley | Fire curtain | Flare → Flare → Flare | volt_firewall |
| Fizz | Detonate | Short fuse | Retreat → Flare → Flare | enemy_bomb |
| Flip-Book Runner | Shoulder bump | Page skip | Vanish → Crosscut → Slash | fold_cw_flipbook |
| Flipshell | Shell roll | Flip counter | Lift → Parry → Drive | cw_flipshell |
| Flit | Swoop | Rotor brake | Gust lift → Push → Retreat | enemy_flyer |
| Flitter | Swoop | Spark dodge | Vanish → Retreat → Spread | cw_flitter |
| Flurry Devil | Whirlwind | Flurry wheel | Gust lift → Frost → Crosscut | frost_flurry_devil |
| Fork Lancer | Lance thrust | Fork lift | Slash → Lift → Slash | crumb_fork_lancer |
| Fortune Snapper | Pincer clap | Lucky bite | Seeker → Slash → Retreat | fold_fortune_snapper |
| Free-Kick Wall | Rebound discs | Free kick | Brace → Parry → Bank shot | champ_free_kick_wall |
| Freight Beetle | Swoop | Freight drop | Vault → Pull → Lob | gulch_cw_freight_beetle |
| Frill Sentry | Seed volley | Frill flash | Spines → Brace → Spread | fern_cw_frill_sentry |
| Frost Breather | Arc shot | Cold front | Frost → Frost → Push | frost_frost_breather |
| Frost Ram | Charge | Frost horns | Brace → Frost → Lift | frost_frost_ram |
| Frostbite Fox | Charge | Snow feint | Frost → Retreat → Drive | frost_frostbite_fox |
| Fuse Sprite | Detonate | Fuse run | Flare → Drive → Retreat | realm_cw_fuse_sprite |
| Gale Corsair | Arc shot | Gale shot | Push → Pierce → Spread | cloud_gale_corsair |
| Gallery Duck | Leaping strike | Duck spray | Retreat → Vault → Spread | carni_gallery_duck |
| Gallery Gazer | Seed volley | Portrait lock | Seeker → Pierce → Pierce | gloom_cw_gallery_gazer |
| Geyser Frog | Leaping strike | Geyser | Vault → Gust lift → Gust lift | fern_cw_geyser_frog |
| Geyser Marmot | Leaping strike | Hot spring | Gust lift → Vault → Slam | frost_geyser_marmot |
| Ghost Sailor | Blink dash | Phantom hook | Vanish → Hook → Slash | tide_ghost_sailor |
| Gingerbread Guard | Lance thrust | Biscuit bank | Brace → Bank shot → Slash | crumb_gingerbread_guard |
| Glare Bat | Swoop | Glare flash | Pierce → Spread → Push | gloom_glare_bat |
| Glimmer | Electric pulse | Coil trap | Pull → Shock | enemy_jelly |
| Glitch Sprite | Blink dash | Scramble | Vanish → Shock → Crosscut | volt_glitch |
| Glitch Swapper | Blink dash | Signal theft | Hook → Pull → Vanish | volt_cw_glitch_swapper |
| Gloom Bat | Swoop | Echo hunt | Seeker → Bind | gloom_bat |
| Glue Slug | Pull foes | Glue puddle | Bind → Bind → Pull | fold_glue_slug |
| Glyph Slab Crusher | Ice slam | Seal crush | Bind → Slam → Slam | dune_glyph_crusher |
| Glyph Slab | Ice slam | Binding glyph | Bind → Brace → Slam | dune_glyph_slab |
| Gnat Cloud | Air volley | Gnat chase | Spines → Seeker → Seeker | meadow_cw_gnat_cloud |
| Goalie Glove | Rebound discs | Goal save | Parry → Parry → Push | champ_goalie_glove |
| Gobbin | Shoulder bump | Pocket gravel | Retreat → Lob → Spread | realm_gobbin |
| Gold Golem | Ice slam | Gold shower | Brace → Spines → Bank shot | gulch_gold_golem |
| Grave Grabbers | Pincer clap | Grave pull | Pull → Pull → Lift | gloom_cw_grave_grabbers |
| Gravi-Jelly | Electric pulse | Gravity well | Pull → Gust lift → Shock | star_gravi_jelly |
| Grimoire | Arc shot | Spellbook | Crosscut → Spread → Seeker | realm_cw_grimoire |
| Grow Gnat | Swoop | Giant buzz | Vault → Pull → Slam | stomp_grow_gnat |
| Gull Bandit | Swoop | Pilfer dive | Retreat → Hook → Lob | tide_gull_bandit |
| Gulpcoin | Ambush | Coin trap | Brace → Pull → Slash | enemy_mimic |
| Gulpgantua | Pincer clap | Great gulp | Pull → Pull → Slash | stomp_gulpgantua |
| Gulpling | Pincer clap | Little gulp | Hook → Retreat → Slash | stomp_gulpling |
| Gust Goose | Swoop | Gale honk | Push → Push → Push | meadow_cw_gust_goose |
| Gust Sprite | Swoop | Updraft | Gust lift → Gust lift → Push | cloud_gust_sprite |
| Gyro Buzzard | Swoop | Rotor blades | Crosscut → Bank shot → Crosscut | gulch_cw_gyro_buzzard |
| Gyro Sentinel | Whirlwind | Gyro screen | Brace → Crosscut → Parry | star_gyro_sentinel |
| Hack Spider | Arc shot | Virus | Bind → Seeker → Shock | volt_hack_spider |
| Hail Hopper | Leaping strike | Hail skip | Vault → Frost → Spines → Frost | cloud_hail_hopper |
| Hammer Spinner | Whirlwind | Hammer circle | Lift → Slam → Slam | champ_hammer_spinner |
| Hammerhead | Ice slam | Hammer charge | Drive → Slash → Slam | tide_hammerhead |
| Headless Coachman (mini-boss) | Charge | Phantom reins | Vanish → Drive → Push | gloom_headless_coachman |
| Heckler | Arc shot | Jeer | Spread → Push → Retreat | champ_heckler |
| Hedge Witch | Arc shot | Briar frost | Seeker → Bind → Frost | realm_hedge_witch |
| Hedgeroll | Snow roll | Hedge tumble | Spines → Drive → Spines | meadow_cw_hedgeroll |
| Heli Spotter | Air volley | Searchlight | Seeker → Pierce → Seeker | stomp_heli_spotter |
| Hemcrawler | Shoulder bump | Stitch trail | Bind → Bank shot | cw_hemcrawler |
| Hex Imp | Arc shot | Hex spark | Bind → Seeker → Flare | realm_hex_imp |
| Hex Swapper | Arc shot | Hex shift | Hook → Vanish → Seeker | realm_cw_hex_swapper |
| Hole-Punch Hopper | Needle burst | Paper pierce | Slash → Crosscut → Slash | fold_hole_punch |
| Hole-Punch Line | Needle burst | Punch press | Lift → Slam → Slash | fold_cw_punch |
| Honey Glob | Arc shot | Honey spray | Bind → Lob → Spread | meadow_honey_glob |
| Hoop Lion | Charge | Flame hoop | Drive → Flare → Crosscut | carni_hoop_lion |
| Hoop Roller | Snow roll | Ring rebound | Drive → Parry → Drive | carni_cw_hoop_roller |
| Hopsync | Leaping strike | Double beat | Vault → Drive → Vault | cw_hopsync |
| Hourglass Guardian | Lance thrust | Time counter | Bind → Parry → Slash | dune_hourglass_guardian |
| Huffkin | Arc shot | Gust fan | Push → Spread | cw_huffkin |
| Hull Crawler | Shoulder bump | Hull clamp | Brace → Bind | star_hull_crawler |
| Hurdle Hopper | Leaping strike | Hurdle shield | Vault → Drive → Parry | champ_hurdle_hopper |
| Ice Lolly Bat | Swoop | Cold drip | Frost → Frost → Retreat | crumb_ice_lolly_bat |
| Ice Statue Knight | Lance thrust | Ice shield | Brace → Frost → Slash | frost_ice_statue_knight |
| Icicle Bat | Swoop | Frost rain | Vault → Frost → Spines | frost_icicle_bat |
| Icicle Hedgehog | Charge | Ice quills | Frost → Spines → Drive | frost_icicle_hog |
| Icicle Row | Needle burst | Icicle rake | Frost → Frost → Spread | frost_icicle_row |
| Ink Blot | Arc shot | Ink stain | Spread → Bind → Bind | fold_ink_blot |
| Inkwell Mortar | Seed volley | Paper shred | Lob → Crosscut → Lob | fold_cw_mortar |
| Jack Sprung | Landing quake | Encore | Vault → Crosscut → Vault | carni_cw_jack_sprung |
| Jack-in-the-Hex | Landing quake | Surprise curse | Vault → Vanish → Bind | gloom_jack_in_the_hex |
| Jackal Sentry | Seed volley | Desert watch | Seeker → Spread → Pierce | dune_jackal_sentry |
| Jelly Guard | Lance thrust | Sticky guard | Brace → Bind → Slash | crumb_jelly_guard |
| Jelly Lantern | Electric pulse | Lantern flare | Flare → Shock → Spines | tide_jelly_lantern |
| Jelly Wobbler | Leaping strike | Jelly launch | Vault → Bind → Lift | crumb_jelly_wobbler |
| Jet Wing | Swoop | Jet trail | Pierce → Pierce → Drive | stomp_jet_wing |
| Juggle Jack | Arc shot | Juggle | Bank shot → Lob → Bank shot | carni_juggle_jack |
| Kelp Strangler | Snap | Kelp knot | Hook → Bind → Bind | tide_kelp_strangler |
| Kettle Puffer | Needle burst | Kettle hiss | Flare → Push → Spines | crumb_kettle_puffer |
| Kite Sniper | Arc shot | Kite shot | Pierce → Seeker → Retreat | cloud_kite_sniper |
| Krabbadon | Pincer clap | Giant claw | Brace → Slam → Slash | stomp_krabbadon |
| Kraken Tentacle | Pincer clap | Kraken lift | Hook → Lift → Slash → Push | tide_kraken_tentacle |
| Ladder Crew | Shoulder bump | Ladder toss | Brace → Lift → Lift | realm_cw_ladder_crew |
| Lamp Moth | Swoop | Lantern lure | Flare → Pull → Push | gloom_lamp_moth |
| Lantern Bat | Swoop | Lamp spark | Flare → Seeker → Retreat | frost_lantern_bat |
| Lantern Guard | Lance thrust | Torch thrust | Brace → Flare → Slash | sneak_lantern_guard |
| Lantern Knight | Lance thrust | Ember guard | Parry → Flare → Slash | realm_lantern_knight |
| Lantern Warden | Lance thrust | Beacon blaze | Brace → Flare → Push | gloom_cw_lantern_warden |
| Lantern Yokai | Blink dash | Lantern trick | Flare → Vanish → Flare | fold_lantern_yokai |
| Lapis Bat | Swoop | Blue echo | Vanish → Frost → Bank shot | dune_lapis_bat |
| Laser Jumprope | Leaping strike | Laser rope | Vault → Shock → Crosscut | volt_cw_laser_jumprope |
| Laser Sentry | Seed volley | Beam train | Pierce → Pierce → Pierce | star_laser_sentry |
| Laser Skimmer | Air volley | Beam skim | Pierce → Drive → Crosscut → Pierce | star_laser_skimmer |
| Lasso Lad | Pull foes | Lariat lift | Hook → Lift → Slash | gulch_lasso_lad |
| Lava Newt | Arc shot | Magma splash | Flare → Lob → Spread | fern_lava_newt |
| Lava Skipper | Leaping strike | Molten skip | Vault → Flare → Drive | fern_cw_lava_skipper |
| Leafcutter Column | Lance thrust | Leaf blades | Crosscut → Slash | meadow_cw_leafcutters |
| Leapfrog | Leaping strike | Tongue leap | Vault → Hook → Drive | cw_leapfrog |
| Lighthouse Eye | Seed volley | Beacon sweep | Pierce → Seeker | cw_lighthouse |
| Linebacker Lug | Charge | Shoulder check | Brace → Drive → Slash → Lift | champ_linebacker_lug |
| Lumawing | Swoop | Sunbeam | Vault → Seeker → Flare | stomp_lumawing |
| Lungeel | Snap | Electric lunge | Drive → Shock | cw_lungeel |
| Mag Hopper | Leaping strike | Magnet hop | Vault → Pull → Lift | star_mag_hopper |
| Mag-Mine | Pull foes | Live mine | Pull → Brace → Shock | star_mag_mine |
| Magnetle | Pull foes | Reverse poles | Pull → Parry → Push | enemy_magnet |
| Manhole Mole | Tunnel rush | Lid toss | Parry → Lift → Bank shot | stomp_manhole_mole |
| Mascot Balloon | Leaping strike | Balloon rise | Gust lift → Vault → Gust lift | champ_mascot_balloon |
| Mascot Mob | Shoulder bump | Stadium clap | Push → Slam → Push | champ_mascot_mob |
| Meatball Orbit | Whirlwind | Meatball ring | Lob → Lob → Spines | crumb_meatball_orbit |
| Meatball Roller | Snow roll | Chili roll | Lob → Drive → Flare | crumb_meatball_roller |
| Messenger Page | Shoulder bump | Express delivery | Drive → Seeker | realm_cw_messenger |
| Meteor Mole | Tunnel rush | Meteor breach | Vanish → Flare → Slam | star_meteor_mole |
| Metrognome | Electric pulse | Chime | Shock → Push → Shock | cw_metrognome |
| Mimic Chest | Ambush | Chest snap | Brace → Lift → Slash | realm_mimic_chest |
| Mine Bat | Detonate | Bat spark | Seeker → Retreat → Flare | gulch_mine_bat |
| Minecart Bandit | Charge | Rail ricochet | Drive → Bank shot → Bank shot | gulch_minecart_bandit |
| Mirage Twin | Blink dash | Twin haze | Vanish → Crosscut → Seeker | dune_mirage_twin |
| Mirror Beetle | Swoop | Mirror wings | Parry → Parry → Bank shot | dune_mirror_beetle |
| Mirror Drone | Air volley | Reflector | Parry → Bank shot → Pierce | star_mirror_drone |
| Mirror Knight | Lance thrust | Mirror slash | Parry → Crosscut → Slash | realm_mirror_knight |
| Mirror Mime | Rebound discs | Decoy shot | Parry → Vanish → Bank shot | volt_cw_mirror_mime |
| Mirror Mime | Rebound discs | Glass trick | Parry → Crosscut → Spread | carni_mirror_mime |
| Mirror Twin | Rebound discs | Reflected twin | Vanish → Crosscut → Bank shot | gloom_mirror_twin |
| Mirrormite | Rebound discs | Mirror carapace | Parry → Bank shot → Parry | cw_mirrormite |
| Missile Battery | Seed volley | Missile rack | Seeker → Lob → Seeker | stomp_missile_battery |
| Missile Metronome | Arc shot | Missile beat | Pierce → Seeker → Pierce | stomp_missile_metronome |
| Moon Moths | Swoop | Moon swarm | Seeker → Spines → Seeker | gloom_moon_moths |
| Moray Gate | Snap | Gate snap | Brace → Hook → Slash | tide_moray_gate |
| Mortar Mule | Seed volley | Mule kick | Lob → Spread → Lob | gulch_cw_mortar_mule |
| Moss Sloth | Shoulder bump | Moss clutch | Pull → Brace | fern_moss_sloth |
| Mousetrap Snapper | Pincer clap | Spring teeth | Bind → Lift → Slash → Slash | crumb_mousetrap_snapper |
| Mudnose | Tunnel rush | Mud sling | Bind → Lift → Slash | meadow_cw_mudnose |
| Mummy Wrap Line | Ambush | Tomb knot | Hook → Pull → Bind | dune_mummy_wrap |
| Mummy Wrap | Ambush | Linen bite | Bind → Hook → Slash | gloom_mummy_wrap |
| Neon Centipede | Whirlwind | Coil spin | Shock → Crosscut → Drive | volt_cw_neon_centipede |
| Neon Ninja | Blink dash | Shadow cut | Vanish → Crosscut → Slash → Vanish | volt_neon_ninja |
| Night Owl | Swoop | Night hunt | Vanish → Seeker → Pierce | gloom_cw_night_owl |
| Nimbo | Rain sparks | Hail shower | Gust lift → Lob → Frost | enemy_cloud |
| Nipper | Pincer clap | Root bite | Bind → Slash | fern_nipper |
| Nutlob | Arc shot | Acorn bank | Lob → Bank shot | meadow_cw_nutlob |
| Obelisk Shadow Hand | Blink dash | Hand snare | Hook → Bind → Lift | dune_shadow_hand |
| Obsidian Golem | Ice slam | Obsidian fist | Brace → Flare → Slam | dune_obsidian_golem |
| On-Off Imp | Shoulder bump | Lights out | Vanish → Brace | cw_onoff_imp |
| Orbiter | Whirlwind | Satellite pair | Crosscut → Seeker → Seeker | star_orbiter |
| Origami Crane | Swoop | Paper fan | Gust lift → Parry → Crosscut | fold_origami_crane |
| Paddle Patroller | Rebound discs | Paddle block | Parry → Bank shot → Push | gulch_cw_paddle_patroller |
| Paper Chain Dancers | Pull foes | Chain winch | Hook → Hook → Lift | fold_cw_chain |
| Paper Plane Diver | Swoop | Dive marker | Vault → Drive → Pierce | fold_plane_diver |
| Paper Plane Shuttle | Swoop | Strafing pass | Drive → Pierce → Spread | fold_cw_plane |
| Paper Samurai | Lance thrust | Draw cut | Retreat → Crosscut → Slash | fold_paper_samurai |
| Paper Tiger | Charge | Paper claws | Crosscut → Drive → Slash | fold_paper_tiger |
| Parrot Spy | Swoop | Spyglass | Seeker → Pierce → Retreat | tide_parrot_spy |
| Patrol Drone | Air volley | Patrol spread | Pierce → Spread → Seeker | volt_patrol_drone |
| Pawn | Shoulder bump | Pawn takes | Brace → Slash | realm_cw_pawn |
| Pea Pod Popper | Arc shot | Pea salvo | Spread → Spread → Spread | crumb_pea_pod |
| Pea Stream | Seed volley | Pea burst | Spread → Pierce → Spread | crumb_pea_stream |
| Peekaboo | Ambush | Peek bite | Vanish → Slash → Retreat | cw_peekaboo |
| Pencil Lancer | Lance thrust | Graphite line | Pierce → Drive → Slash | fold_pencil_lancer |
| Penduloon | Swoop | Pendulum | Retreat → Lift → Drive | cw_penduloon |
| Pendulum Censer | Ice slam | Censer swing | Flare → Slash → Push | dune_pendulum_censer |
| Penguin Courier | Shoulder bump | Ice courier | Frost → Drive | frost_penguin_courier |
| Pepper Grinder | Arc shot | Pepper shower | Flare → Spines → Spread | crumb_pepper_grinder |
| Pepper Mortar | Seed volley | Pepper pot | Lob → Flare → Lob | crumb_pepper_mortar |
| Phase Wisp | Blink dash | Phase guard | Vanish → Parry | star_phase_wisp |
| Photo-Finish Sprinter | Charge | Photo finish | Vanish → Drive → Retreat | champ_photo_sprinter |
| Pie Flinger | Arc shot | Pie toss | Spread → Lob → Retreat | carni_pie_flinger |
| Pigeon Loop | Swoop | Loop mail | Drive → Retreat → Bank shot | stomp_pigeon_loop |
| Ping & Pong | Rebound discs | Table rally | Bank shot → Parry → Bank shot | volt_cw_ping_pong |
| Ping-Pong Paddle | Rebound discs | Fast return | Parry → Bank shot → Bank shot | champ_pingpong_paddle |
| Pinwheel Sentry | Snap | Folded fins | Push → Crosscut → Crosscut | fold_cw_pinwheel |
| Pixel Flock | Swoop | Pixel split | Crosscut → Crosscut → Crosscut | volt_cw_pixel_flock |
| Plasma Slug | Arc shot | Plasma kick | Flare → Pierce → Retreat | star_plasma_slug |
| Plough Yak | Charge | Snowplough | Frost → Push → Push | frost_plough_yak |
| Plumbob | Swoop | Plumb drop | Vault → Slam | cw_plumbob |
| Plummet Sloth | Ice slam | Slow crash | Bind → Slam → Lift | fern_cw_plummet_sloth |
| Pocket Rex | Ice slam | Tiny roar | Push → Lift → Drive | stomp_pocket_rex |
| Poffer | Spine fan | Swell guard | Brace → Spines → Push → Brace | enemy_puffer |
| Pogopod | Landing quake | Pogo double | Vault → Vault | cw_pogopod |
| Pollen Puffer | Needle burst | Pollen haze | Bind → Spines → Spread | fern_cw_pollen_puffer |
| Poltergeist | Blink dash | Haunted crockery | Pull → Lob → Lob | gloom_poltergeist |
| Popcorn Kettle | Arc shot | Popcorn | Lob → Spines → Spread | carni_popcorn_kettle |
| Popcorn Popper | Detonate | Kernel scatter | Lob → Spread → Retreat | carni_popcorn_popper |
| Popper | Detonate | Bottle pop | Retreat → Spread → Spines | cw_popper |
| Portrait Hopper | Leaping strike | Frame jump | Vanish → Vault → Slash | gloom_cw_portrait_hopper |
| Powder Monkey | Detonate | Powder pitch | Lob → Flare → Retreat | tide_powder_monkey |
| Prickle | Needle burst | Thorn coat | Brace → Spines | enemy_spiky |
| Propeller Imp | Whirlwind | Rotor launch | Gust lift → Gust lift → Drive | cloud_propeller_imp |
| Propeller Patrol | Whirlwind | Crosswind | Push → Crosscut → Pull | cloud_cw_propeller_patrol |
| Prospector Pete | Tunnel rush | Ore strike | Lob → Lift → Bank shot | gulch_prospector_pete |
| Ptero Snatcher | Swoop | Sky snatch | Hook → Pull → Lift | fern_ptero_snatcher |
| Pterodrift | Swoop | Draft glide | Gust lift → Retreat → Push | fern_cw_pterodrift |
| Puck Pup | Charge | Slap shot | Bank shot → Drive → Bank shot | champ_puck_pup |
| Puffer Buoy | Needle burst | Buoy spray | Push → Spines → Push | tide_puffer_buoy |
| Pufferbomb | Detonate | Puffer vent | Spines → Push → Retreat | tide_pufferbomb |
| Puffling | Arc shot | Puff retreat | Gust lift → Retreat → Spread | cloud_puffling |
| Pulsar Press | Ice slam | Pulsar | Shock → Slam → Shock | star_pulsar_press |
| Pulse Pylon | Seed volley | Static ring | Shock → Shock | star_pulse_pylon |
| Pumpkin Hopper | Leaping strike | Pumpkin seeds | Vault → Lob → Spines | gloom_pumpkin_hopper |
| Quicksand Maw | Pincer clap | Sand jaws | Pull → Bind → Slash | fern_quicksand_maw |
| Raider Fighter | Air volley | Strafe | Drive → Spread → Pierce | dogfight_raider |
| Rail Rattler | Rebound discs | Rail rider | Pierce → Bank shot → Drive | gulch_cw_rail_rattler |
| Railbug | Shoulder bump | Rail split | Drive → Pierce → Crosscut | cw_railbug |
| Ramrail | Charge | Rail cutter | Pierce → Drive → Crosscut | cw_ramrail |
| Ramrod | Charge | Horn brake | Brace → Lift → Slam | enemy_charger |
| Rangler | Rebound discs | Return toss | Bank shot → Retreat → Bank shot | enemy_boomerang |
| Rattle Coil | Pincer clap | Coil bite | Bind → Drive → Slash → Spread | gulch_rattle_coil |
| Rebuild Crew | Shoulder bump | Scaffold brace | Brace → Slam → Brace | stomp_rebuild_crew |
| Reef Ray | Snap | Reef current | Gust lift → Frost → Parry | tide_reef_ray |
| Referee Whistle | Electric pulse | Foul whistle | Bind → Parry → Push | champ_referee_whistle |
| Rigging Monkey | Leaping strike | Yardarm leap | Hook → Vault → Retreat | tide_rigging_monkey |
| Rigging Rat | Shoulder bump | Rigging swing | Hook → Retreat | cloud_rigging_rat |
| Riot Bot | Lance thrust | Riot shield | Brace → Parry → Shock | volt_riot_bot |
| Rival Striker | Charge | Volley kick | Pierce → Drive → Bank shot | champ_rival_striker |
| Rock Mite | Shoulder bump | Stone chin | Brace → Lift | star_rock_mite |
| Rocking Chair | Leaping strike | Rocking kick | Retreat → Vault → Lift | gloom_cw_rocking_chair |
| Role Foe | Shoulder bump | Counter jab | Slash → Lift | cb_foe |
| Rolling Pin Patrol | Snow roll | Dough press | Slash → Push → Slam | crumb_rolling_pin_patrol |
| Rollo | Snow roll | Snow spray | Frost → Spread → Bank shot | enemy_snowball |
| Rumble Rex | Ice slam | Seismic roar | Slam → Slam → Push | stomp_rumble_rex |
| Rune Sentinel | Arc shot | Rune bolt | Brace → Seeker → Pierce | realm_cw_rune_sentinel |
| Sabre Cub | Lance thrust | Twin fangs | Slash → Drive → Slash | fern_sabre_cub |
| Sand Fin | Snap | Sand skid | Spread → Bind → Drive | dune_sand_fin |
| Sand Sculptor | Shoulder bump | Sand mould | Bind → Slam | dune_sand_sculptor |
| Sand Shark | Snap | Sand ambush | Vanish → Drive → Slash | dune_sand_shark |
| Sand Spout Worm | Tunnel rush | Sand fountain | Gust lift → Spread → Lift | dune_sand_spout_worm |
| Satellite Lobber | Arc shot | Satellite drop | Lob → Crosscut → Seeker | star_satellite_lobber |
| Scarab Roller | Snow roll | Scarab shell | Brace → Crosscut → Drive | dune_scarab_roller |
| Scare Crow | Shoulder bump | Straw squall | Gust lift → Push | gloom_scare_crow |
| Scarecrow Sentry | Seed volley | Straw barrage | Bind → Spread → Pierce | meadow_scarecrow_sentry |
| Scissor Snip | Arc shot | Scissor step | Crosscut → Slash → Retreat | fold_scissor_snip |
| Scorpion Catapult | Arc shot | Sting lob | Lob → Spread → Bind | dune_scorpion_catapult |
| Scrum Pack | Charge | Scrum drive | Brace → Push → Drive | champ_scrum_pack |
| Searchlight Chopper | Leaping strike | Spotlight chase | Vault → Seeker → Pierce | stomp_searchlight_chopper |
| Seedspitter Vine | Arc shot | Seed drill | Spread → Spread → Pierce | meadow_seedspitter |
| Semaphore Cadet | Swoop | Flag call | Crosscut → Seeker → Pierce | cloud_cw_semaphore |
| Semaphore Gantry | Swoop | Signal flare | Brace → Crosscut → Pierce | stomp_semaphore_gantry |
| Sentry Turret | Seed volley | System lock | Bind → Shock → Shock | volt_hack_turret |
| Shade Djinn | Blink dash | Genie gust | Gust lift → Pull → Push | dune_shade_djinn |
| Shade | Blink dash | Shy pull | Vanish → Pull → Retreat | enemy_chaser |
| Sharpshooter | Arc shot | Quick draw | Retreat → Pierce → Pierce | gulch_sharpshooter |
| Shellby | Shell roll | Guard roll | Parry → Brace → Drive | enemy_shell |
| Shellguard Snail | Shell roll | Shell parry | Brace → Parry → Brace | meadow_cw_shellguard |
| Shield Projector | Seed volley | Screen pulse | Brace → Parry → Brace → Push | star_shield_projector |
| Shoal Wheel | Snap | Shoal bloom | Crosscut → Spines → Crosscut | tide_shoal_wheel |
| Shredder Wall | Whirlwind | Strip cutter | Crosscut → Slash → Crosscut | fold_cw_shredder |
| Shrink Sniper | Arc shot | Shrink ray | Pierce → Bind → Retreat | stomp_shrink_sniper |
| Shrink-Ray Truck | Electric pulse | Shrink shock | Bind → Shock → Retreat | stomp_shrink_truck |
| Shuriken Orbit | Whirlwind | Paper orbit | Bank shot → Crosscut → Bank shot | fold_cw_orbit |
| Shuriken Star | Rebound discs | Star cut | Crosscut → Bank shot → Crosscut → Retreat | fold_shuriken_star |
| Shuttle Birdie | Swoop | Rally return | Parry → Bank shot → Retreat | champ_shuttle_birdie |
| Shuttlebug | Air volley | Shuttle dash | Seeker → Crosscut → Drive | star_shuttlebug |
| Shylight | Blink dash | Candle lure | Retreat → Flare → Seeker | gloom_shylight |
| Sidesnap | Pincer clap | Pincer pair | Slash → Slash | enemy_crab |
| Sidler | Shoulder bump | Side scissors | Retreat → Crosscut | cw_sidler |
| Sign Spinner | Whirlwind | Sign flip | Bank shot → Crosscut → Parry | volt_cw_sign_spinner |
| Signal Arm | Seed volley | Semaphore | Pierce → Crosscut → Pierce | gulch_cw_signal_arm |
| Sir Clank | Lance thrust | Riposte | Parry → Slash | enemy_knight |
| Siren Shell | Shell roll | Siren song | Pull → Bind → Push | tide_siren_shell |
| Ski Bandit | Charge | Ski spray | Frost → Spread → Retreat | frost_ski_bandit |
| Skimdragon | Swoop | Water skim | Drive → Spread → Retreat | meadow_cw_skimdragon |
| Slalom Skier | Charge | Slalom | Retreat → Frost → Drive | frost_slalom_skier |
| Slamjack | Ice slam | Slam piston | Slam → Lift | cw_slamjack |
| Snake-Oil Seller | Arc shot | Oil flare | Bind → Flare → Lob | gulch_snake_oil_seller |
| Snapclam | Pincer clap | Clam clamp | Brace → Slash → Slash | cw_snapclam |
| Snapjaw Log | Pincer clap | Snap retreat | Slash → Drive → Retreat | fern_cw_snapjaw |
| Snapper | Snap | Darter bite | Drive → Slash | enemy_fish |
| Sniper Drone | Air volley | Focus shot | Pierce → Brace → Pierce | volt_sniper_drone |
| Sniper Nest | Hold to sight • Release to pierce | Long watch | Brace → Pierce → Retreat | watch_nest |
| Snoozecap | Needle burst | Wake up | Bind → Brace → Spines | meadow_cw_snoozecap |
| Snow Roller | Snow roll | Snow drift | Frost → Frost → Drive | frost_snow_roller |
| Snowball Imp | Shell roll | Snowball lob | Frost → Lob → Retreat | frost_snowball_imp |
| Snowman Sentry | Seed volley | Snow fort | Frost → Lob → Frost | frost_snowman_sentry |
| Snuffer | Blink dash | Snuff out | Bind → Vanish → Push | gloom_snuffer |
| Spam Popup | Arc shot | Pop ups | Spread → Seeker → Spread | volt_spam_popup |
| Spark Swarm | Electric pulse | Chain lightning | Seeker → Shock → Seeker | gulch_cw_spark_swarm |
| Sparklet Swarm | Electric pulse | Fireflies | Spines → Shock → Spines | star_sparklet_swarm |
| Speed Camera | Seed volley | Speed trap | Bind → Pierce → Pierce | volt_cw_speed_camera |
| Spitter Frill | Arc shot | Frill spray | Spread → Spines → Retreat | fern_spitter_frill |
| Spitter | Seed volley | Seed pod | Lob → Spread | enemy_turret |
| Spotter Drone | Alarm pulse | Mark quarry | Gust lift → Seeker → Bind | watch_beacon |
| Spring Jackrabbit | Leaping strike | Jack sprint | Vault → Drive → Drive | gulch_cw_spring_jackrabbit |
| Squid Inker | Snap | Ink jet | Bind → Spread → Retreat | tide_squid_inker |
| Squire Tin | Lance thrust | Tin riposte | Parry → Brace → Slash | realm_squire_tin |
| Stackaroo | Landing quake | Tower vault | Vault → Lift → Vault | cw_stackaroo |
| Stackle | Scatter | Totem rain | Lift → Lob → Spread | enemy_totem |
| Stalacto | Ice slam | Falling spikes | Brace → Spines → Slam → Spines | cw_stalacto |
| Stamp Marcher | Ice slam | Ink stamp | Slam → Bind | fold_cw_stamp |
| Stamp Mill | Ice slam | Stamp twice | Slam → Slam | gulch_cw_stamp_mill |
| Stapler Chomper | Pincer clap | Staple lift | Slash → Bind → Lift | fold_stapler_chomper |
| Static Nebulon | Electric pulse | Static cloud | Shock → Spines → Shock | star_static_nebulon |
| Statue Knight | Lance thrust | Statue stance | Brace → Brace → Lift | gloom_statue_knight |
| Steam Hog | Charge | Boiler rush | Push → Flare → Drive | gulch_steam_hog |
| Steam Kettle | Arc shot | Steam fan | Gust lift → Flare → Spread | gulch_cw_steam_kettle |
| Steam Roller | Snow roll | Steam rush | Flare → Push → Drive | stomp_steam_roller |
| Stegoshield | Shell roll | Plate guard | Parry → Spines → Lift | fern_stegoshield |
| Sticky-Note Flapper | Arc shot | Chorus | Seeker → Bank shot → Seeker | fold_cw_notes |
| Stilt Strider | Leaping strike | Stilt step | Vault → Lift → Vault → Drive | carni_stilt_strider |
| Stone Gargoyle | Swoop | Gargoyle fall | Brace → Slam → Lift | realm_stone_gargoyle |
| Storm Petrel | Air volley | Storm burst | Gust lift → Shock → Pierce | cloud_storm_petrel |
| Strongbot Press | Ice slam | Anvil press | Lift → Slam → Brace | carni_cw_strongbot_press |
| Strongbot | Ice slam | Strong toss | Brace → Lift → Drive | carni_strongbot |
| Sugar Caravan | Shoulder bump | Sweet trail | Spread → Lob → Bank shot | crumb_sugar_caravan |
| Sugar Mite | Shoulder bump | Sugar toss | Spread → Retreat | crumb_sugar_mite |
| Sumo Bumper | Charge | Ring out | Pull → Push | champ_sumo_bumper |
| Sun Disc Sentry | Seed volley | Solar sight | Flare → Pierce → Flare | dune_sun_sentry |
| Sun Wisp | Blink dash | Sun blink | Pierce → Flare → Vanish | dune_sun_wisp |
| Swabber Loop | Shoulder bump | Deck sweep | Slash → Push → Slash | cloud_cw_swabber_loop |
| Swarm Hive | Seed volley | Hive call | Seeker → Seeker → Seeker | star_swarm_hive |
| Swarmling | Air volley | Swarm call | Seeker → Spread → Seeker | star_swarmling |
| Sweepbot | Whirlwind | Broom sweep | Pull → Slash → Push | star_sweepbot |
| Swellfish | Snap | Swell up | Brace → Push → Spines | cw_swellfish |
| Synth Siren | Electric pulse | Synth charm | Pull → Bind → Shock | volt_synth_siren |
| Tape Mummy | Ambush | Tape scissors | Bind → Crosscut → Slash | fold_tape_mummy |
| Tar Blob | Arc shot | Tar flood | Lob → Bind → Bind | fern_tar_blob |
| Taser Cable | Arc shot | Cable shock | Hook → Shock | volt_taser_cable |
| Tax Collector | Charge | Toll hook | Hook → Slash → Retreat | realm_tax_collector |
| Teabag Drifter | Swoop | Tea steep | Vault → Bind → Lob | crumb_teabag_drifter |
| Telegraph Spider | Arc shot | Wire trap | Bind → Shock → Pierce | gulch_telegraph_spider |
| Tennis Turret | Seed volley | Tennis rally | Bank shot → Bank shot → Bank shot | champ_tennis_turret |
| Terror Bird | Shoulder bump | Peck sprint | Drive → Drive → Slash | fern_terror_bird |
| The Boiler Twins (mini-boss) | Shoulder bump | Steam vent | Flare → Push | gulch_boiler_twins |
| Thumbtack Turret | Seed volley | Tack carpet | Spines → Spread → Spines | fold_tack_turret |
| Thunder Eel-cloud | Snap | Storm chain | Seeker → Shock → Shock | cloud_thunder_eel |
| Thunderhead Pacer | Electric pulse | Thunderhead | Lob → Seeker → Shock | cloud_cw_thunderhead_pacer |
| Tick-Tock Marcher | Arc shot | March shot | Drive → Pierce → Bank shot | carni_cw_marcher |
| Tightrope Tabby | Leaping strike | Rope balance | Parry → Vault → Retreat | carni_tightrope_tabby |
| Tin Drummer | Electric pulse | Drum solo | Slam → Shock → Slam | carni_tin_drummer |
| Tin Top | Whirlwind | Tin deflector | Parry → Brace → Crosscut | carni_cw_tin_top |
| Tinker Target Dummy | Shoulder bump | Practice block | Parry → Brace | tinker_dummy |
| Toast Popper | Landing quake | Hot toast | Vault → Flare → Spread | crumb_toast_popper |
| Tome Biter | Pincer clap | Book snap | Vanish → Slash → Slash | gloom_tome_biter |
| Tracker Yetling | Shoulder bump | Snow trail | Seeker → Frost | frost_tracker_yetling |
| Treasure Ghoul | Blink dash | Gold rush | Pull → Hook → Retreat | tide_treasure_ghoul |
| Tribal Mask | Shoulder bump | Mask dance | Parry → Slam | fern_tribal_mask |
| Trilo-roller | Snow roll | Fossil guard | Brace → Drive → Parry | fern_trilo_roller |
| Troll Bridgekeeper | Ice slam | Bridge tax | Brace → Slash → Push | realm_troll_bridgekeeper |
| Trundle | Shoulder bump | Bumper train | Brace → Drive → Slash | cw_trundle |
| Trundle-bot | Shoulder bump | Dynamo | Drive → Brace → Shock | star_trundle_bot |
| Tumble Rustler | Whirlwind | Tumbleweed | Retreat → Spines → Slash | gulch_tumble_rustler |
| Turbo Skater | Charge | Live skid | Shock → Drive → Retreat | volt_turbo_skater |
| Urchin Roller | Snow roll | Reef ram | Spines → Drive → Slash | tide_urchin_roller |
| Urchin | Needle burst | Reef bloom | Pull → Spines → Spines | tide_urchin |
| Vault Tortoise | Shell roll | Vault lock | Brace → Brace → Bank shot | gulch_cw_vault_tortoise |
| Vine Shuttler | Shoulder bump | Vine knot | Hook → Bind | fern_cw_vine_shuttler |
| Void Angler | Snap | Deep lure | Pull → Hook → Seeker | star_void_angler |
| Volt Hound | Charge | Static bite | Seeker → Drive → Shock | volt_volt_hound |
| Vulture Glider | Air volley | Desert dive | Retreat → Seeker → Pierce | dune_vulture_glider |
| Vulture Vane | Air volley | Hook wind | Push → Hook → Retreat | gulch_vulture_vane |
| Wailing Portrait | Seed volley | Wailing chord | Push → Seeker → Shock | gloom_wailing_portrait |
| Wake Shark | Snap | White wake | Drive → Push → Retreat | tide_wake_shark |
| Wallcreep | Shoulder bump | Wall shade | Vanish → Bind | cw_wallcreep |
| Waltzing Pair | Whirlwind | Waltz | Pull → Slash → Slash | gloom_cw_waltzing_pair |
| Weathercock Spinner | Swoop | Wind vane | Push → Bank shot → Push | cloud_cw_weathercock |
| Web Dangler | Pincer clap | Silk drop | Hook → Bind → Push | gloom_web_dangler |
| Whirligig | Whirlwind | Windmill | Gust lift → Crosscut → Push | cw_whirligig |
| Whirlz | Whirlwind | Counter whirl | Parry → Slash → Push | enemy_top |
| Whisk Top | Whirlwind | Batter spray | Lift → Crosscut → Spread | crumb_whisk_top |
| Whisk Whirler | Whirlwind | Whisk lift | Pull → Lift → Gust lift | crumb_whisk_whirler |
| Wind-Up Mecha | Ice slam | Windup | Brace → Shock → Drive | stomp_windup_mecha |
| Wire Walker | Shoulder bump | Tightrope feint | Parry → Retreat → Drive | carni_cw_wire_walker |
| Witchling on Besom | Arc shot | Twin hex | Seeker → Flare → Frost | gloom_witchling |
| Wobble Cyclist | Shell roll | Wheel skid | Drive → Bank shot → Retreat | carni_wobble_cyclist |
| Wobbler | Shoulder bump | Bob and weave | Parry → Retreat | enemy_walker |
| Wrecking Pendulum | Ice slam | Pendulum smash | Retreat → Slash → Lift | stomp_wrecking_pendulum |
| Wyvern Courier | Swoop | Ember parcel | Vault → Flare → Lob | realm_cw_wyvern_courier |
| Yodel Yeti | Electric pulse | Alpine echo | Push → Frost → Push | frost_yodel_yeti |
| Zamboni Brute | Ice slam | Ice press | Frost → Drive → Slam | champ_zamboni_brute |
| Zap Trooper | Arc shot | Shock line | Shock → Pierce → Shock | star_zap_trooper |


## Build 29 • Borrowed Wings and The Last Ferry

### Play as a foe

Open the **Borrowed Wings** template. Hold Crouch and tap Interact near Flit (Shift + E with the default keyboard controls). Release Shift. Steer toward the coin trail and hold Jump to climb. Fly high enough to clear the far ledge. Tap Interact again to hop out. Try the same move with the rooted Spitter and the spring-loaded Boing.

To build your own course, enable **Level Settings → View → Enemy possession**. Select an enemy and open **Behaviour → Possession**. Use the species default, select another ability, or choose Never. The closest eligible, visible host within approximately five metres wins. Solid walls block the transfer. A gold ring marks the host and turns orange while its action recharges. Attack triggers the action named on the card. Ground walkers cannot jump. Flyers use Jump and Crouch for altitude. Aquatic forms get vertical control in water. Using Detonate sacrifices the host. Hop out before changing to a mount or using Lad's own equipment.

The host keeps its collision body. While occupied it uses player steering and the local gravity experienced by Lad, even inside a field set to affect only Lad. Its normal behaviour resumes on release. Scripted creatures may return to an authored route. There are 26 shared control profiles assigned by catalogue ID to 498 enemy entries. This is a playable selection of attacks. Complex foes still need individual animation and attack work. Bosses, non-actor devices, generators, formations and other unsuitable entries are excluded. See src/play/borrowForms.js for the assignments and docs/qa/release/build29/borrow-orbit for exceptions.

### Tell a branching story

Open **Game Board → Settings → Game settings → Story paths**. In a game without story scenes, choose **Use The last ferry**. This seven-scene example puts Nell and Bram at the pier with room for one passenger. Choose who sails, earn trust, see two possible endings and try an alternate crossing on a later journey.

1. Set one or more scenes as entry points. Turn Entry point off on follow-up scenes that should require a previous reply. Set their titles, speakers, lines of dialogue and optional location.
2. Open Requirements for a scene or a reply. Combine a saved game flag, a score threshold, a location on the scene, an RPG quest state, a recruited companion and minimum bond, or a New Game Plus requirement. These checks must all pass. Companion lookup accepts a companion key, name or archetype. Quest IDs refer to the RPG kit's quest definitions.
3. Add replies. Each can open another scene, set or clear a flag, change a named score, award bond points and start an RPG quest. A reply that rewards a companion requires their presence. Use a consistent score name such as Mercy or Bram and Nell. Scores are limited to −100 through 100. Game flags and scores use the campaign save. Level-local flag overrides in Journey settings are separate.
4. Select **Trace paths from this scene** to see linked outcomes before playing. This is a structural check. Play through conditions to verify that a route is achievable. A scene can only be chosen once. Completed dialogue can be reread without repeating its rewards.
5. Play the game and choose **Pause → Story**. The dot indicates available conversations. Selecting a reply in an ending scene records the ending, locks competing endings and makes its text available in the credits. An ending can also be watched from Story.
6. Enable New Game Plus in Story paths and allow at least two save slots. After an ending, open Story in a saved campaign with a spare slot. Confirm creation, then choose the new file from the title screen. The old file is preserved. The new file inherits ending memories, a cycle count, and optionally named story scores and the game inventory. Level progress, pet teams, RPG character sheets and furnishings do not copy. Editor previews use temporary saves.

### Gravity and Build 28 refinements

- Fixed Ser Cinder's mounted phase when a changing field tried to rotate his mount flag as a vehicle. Grounded actor motion can now follow the changing tangent of a curved surface.
- Shared point and segment hazard checks now measure along Lad's current body axis. Damage from outside the gravity simulation now applies knockback in his local frame.
- A Glass Pipe Courier patrols connected pipes. Set a speed, travel limit and sleep channel. The pipe panel reports the selected network's size, loops, conflicts and open ends. Shutters hold riders before the barrier. Dock entry, rider alignment and exit lift use local up. Pipe routes still use stationary sockets.
- Polygon Studio can fit a simple collision volume to a drawing. Layer depth offsets reduce flicker. Check extreme outlines against the size limits.
- Pet moves can copy another species’ lesson list for editing. Scoped weapons use a circular sight when aiming at high zoom. Other weapon models scale down as the view narrows.

### Checks and limits

The gravity smoke test instantiated 596 enemy, 608 contraption and 100 obstacle entries individually in each of three environments, plus one body-contact test per environment. All 3,915 cases finished without logged exceptions or invalid tested positions. Each simulation lasts 50 frames. This cannot establish correct timing, every collision, every gravity direction or every phase of a fight. The 50 boss wins are scripted with protected play and supplied hits. They do not establish balance.

Possession checks exercised 498 eligible entries in a sideways field and on a planet. Separate tests covered a solid wall, a forbidden host, the Borrowed Wings goal, the Courier, a scope, story code export, alternate endings, a two-level campaign and a second save slot. Offline Chromium verified the story editor, the reader, an ending and keyboard possession. Windows Firefox, sustained frame pacing, controller navigation inside new dialogs, complex terrain combinations, the older catalogue audit and the full collection playthrough remain open.

## Build 28 • Glassworks and Popgun Park

### Four things to try

**Build a branching ride.** Open Glassworks • The High Road, or search for Glass Pipe and place a Dock. Select an open socket in Properties to extend the run. Connect matching rings on a 4 m grid. Straights and shafts can stretch to 24 m. Try a fork with a short route through an inflating Puffer and a longer route over a treasure trail. Set a decision time, a preferred branch and a switch channel to change the route. Hold a movement direction before the junction to choose. Lad rides automatically. A shutter can either send Lad back or hold him until it opens. Jets change speed, exits can launch Lad and passage pulses can operate other parts.

The twelve pieces use fixed socket positions when play begins. Build stationary routes. Open ends let Lad out. After 45 seconds a repeated entry into the same socket more than three times can send Lad back to the dock. Moving networks, closed-loop diagnostics, roaming pipe enemies and interactions between tubes and unusual gravity fields still need work.

**Design a decoration.** Place Custom Decor and open Polygon Studio from its properties. Start with Sunwheel, Mint crystal or Mountain hut. Drag corners, click edges to insert points and right-click a point to remove it. Hold Shift for finer placement. Stack coloured outlines with different thicknesses and depths, mirror or duplicate layers and inspect the model in 3D. Each design supports up to 24 layers of 64 corners. Crossed outlines cannot be saved.

Choose no collision, a box or a cylinder. Adjust the collision volume independently. A single simple volume can cover gaps in the drawing. Check it from the side. The shelf lives in this browser. Placed copies include their drawing in level data, so export the level to share it. Use the linked update option for matching copies in the current level or save a separate design.

**Change a species’ progression.** In Game Board settings open Game settings and choose Pet moves. Search by species or type. Edit the level of a move, insert a lesson, change the order at the same level or restore the standard list. Use the preview to inspect the four suggested moves at a particular level. Keep at least one level-one move. Changes belong to the game and travel with its export. Existing pets retain their learned moves. Explicit trainer selections still take priority.

**Try the First-person range template.** In Popgun Park, collect the carbine, use the low walls for cover and reach the star behind the defenders. Click the play area to capture the mouse, then use left click to fire and right click to aim. The new gear includes thirteen weapons from a flintlock and blunderbuss to a prism repeater and rail gun. Compare pellet spread, range, projectile drop, reload time and magazine size.

For your own course choose First person in Level Settings under View, or use a view zone. Set a field of view between 55 and 100 degrees. Two-hit recovery is independent of the camera. The first hit tints the edges red and starts a countdown of 2 to 30 seconds. Another damaging hit during the countdown is fatal. A heart clears the injury early. RPG health takes priority. First person yields during mounted travel, held sequences, pipe rides and battles. This uses the existing View and Gear systems. Compatibility with the entire back catalogue of held models and special attacks remains under review.

### Gravity and verification

The surface calculation for swept terrain now follows the actual faces of its cross-sections. The previous approximation could pull Lad toward empty corners of a loop. On the reverse loop test, unsupported ticks dropped from 47 to zero. The forward run also stayed grounded. The surface audit sampled 1,736 definitions at six positions each. It found no invalid numerical results. That test cannot tell whether the shape feels good to play.

The boss checks covered 120 attack-module executions, 49 position cases and 50 scripted victories. The victory harness protects Lad and supplies hits. It checks that encounters can progress through their gates. Human difficulty, all unusual terrain combinations and natural wins remain open. Browser checks used offline Chromium. Firefox on Windows, large-level frame pacing, the complete menu sweep and a fresh collection playthrough are still pending.

## Build 27 • The Hidden Bend

### Make a detour into 3D

Open **Level Settings → View**, choose **Side-scroller** or place a side-view zone, then enable **Flip 2D / 3D**. Press **V** on foot to explore in depth. Press it again to return to your original lane. Change the binding in Controls. **Return after (s)** defaults to 0 for manual return. Set a timer for a challenge with an automatic return and a final countdown.

Try the Meadow showcase **The Hidden Bend**. Follow the gold trail behind the wall. Flip back after you pass the wall and continue toward the star.

The return projects Lad's current position onto the saved lane, including its angle and depth layer. He keeps his speed along the lane and his vertical velocity. If the point is solid, the game searches along that lane in 25 cm increments up to 3 m, then tries the original location. If the entire return is blocked, Lad stays in 3D and gets a warning. A gap is still a gap. Clear space does not guarantee a floor or protection from hazards. The move waits during climbing, riding, scripted holds and battles. Respawning clears it. A scripted view change takes priority.

The offline Chromium run used V twice and checked the view and the on-screen prompt after each press. The test suite covers the default off setting, manual and timed return, a second depth layer, a 37° lane, a blocked return and a side-view zone. The test moves Lad off the lane before returning. Test unusual combinations separately, particularly rotating gravity, moving scenery and overlapping rule-controlled zones. The blocked-return test uses an upright cylinder.

### Planetary movement

The wall ledge and overhang now include their vertical faces when calculating pull. The round ramp corner follows the curved rim instead of a zero-thickness extension. Closely spaced surfaces use a second, finer gravity sample to distinguish the local slope from the surrounding shape. Loops take that sample on the contacted segment. The changes apply to Gravity follows terrain and keep the regular terrain artwork.

- All 68 standard shapes at 3× scale completed 1,200 forward updates each at 60 Hz with zero airborne samples or deaths. This is a single starting line per shape. It does not test every angle, speed or vehicle.
- Reverse runs passed on the round ramp corner, wall ledge, overhang, spiral ramp and stepping pillars. The loop had 47 airborne samples in 1,200 reverse updates. Changing edge smoothing alone did not reliably fix this.
- Eight additional routes include mixed, drawn and sculpted terrain. The Harbour Moon test reached the goal after collecting 13 coins. The field audit sampled 1,736 terrain definitions at six positions apiece.

### Combat

Homing, marked-target and returning projectiles calculate the aim point along the target's own up direction. Reflections account for the target orientation and compensate for the shot's gravitational drop. The boss tests now wait for invulnerability to expire. They use stomps, light, support destruction, reflected projectiles, drain signals or clock alignment according to the fight.

All 25 tested bosses reached defeat on both a sphere and a cylinder without directly opening a vulnerability window. The Mascot test uses a live orb, calls combat reflection and waits for actual collision. The harness protects Lad and injects attacks. It does not test player parry timing, dodging, accessibility of every weak point or natural victories. Separate checks covered 120 module activations and the positions of 49 encounter definitions. Setup-only encounters still need authored arenas.

### Scope

See Toybox-Roadmap.md for all nine system requests. This build includes the first playable flip. The other additions and the subsequent fresh release pass are outstanding. Scripted tests and selected records are in dev/qa and docs/qa/release/gravity27. Browser checks use Chromium. Windows Firefox, performance on very large levels and the full collection remain unverified.

## Build 26 • Two Shores

### Making a planet out of terrain

Try **Harbour Moon • Two Shores**. Follow the coins straight across the join between the grassy block and cylinder. Keep going over the lip and down the curved side to find the star underneath.

1. Start with a thick stationary piece. Select **Gravity follows terrain**. If an existing planet mode such as **Walk all faces** is active, turn that mode off first. Existing courses retain their original gravity by default.
2. For a larger island, overlap the solids a little, enable the option on each one and type the same **Gravity island** name on each. A blank name keeps a piece independent. Match activation signals, priority, reach and pull across the join. Naming pieces together does not fill gaps.
3. Set **Edge smoothing (m)** to control how early Lad starts turning. Start at 1.05 m. Reduce it to preserve smaller details. Increase it for wide corners. Leave room below the underside before the level's death plane.
4. Enable **Turn enemies too** on every member where enemies should follow the surface. Check projectile curvature, launch space, attack range and the locations of any required switches. Test the route from both directions with the fastest movement available in your level.

The field follows the combined solid collision surfaces. It samples nearby slopes and blends their outward directions while carrying Lad's movement around corners. Sharp edges slow Lad slightly. The artwork keeps its original shape. A visual detail without a collider will not redirect gravity. Sculpted and drawn land are supported. Thin shells, gaps, deep inward folds, very small islands and many overlapping colliders can still give poor footing or be expensive. Use solid backing for one-way platforms. Moving scenery is outside this mode.

### Orbit Sling flights

Try **Sky Ferry • Sugar Landing**. Walk through the sling at Meadow Dock to reach the candy planet. The star is ahead and the return sling is beside the landing.

Create another area in **Areas**. Put down an **Orbit Sling**, choose **Flight destination** and select the area Start or a named Entrance. Set flight time (0.8–6 seconds) and height (2–60 m). Leave space around the landing and use a second sling for a return trip. **Local launch** keeps the original arrow and orbit behaviour.

During the arc, the outgoing sky and terrain dissolve together into the destination. Lad renders separately so there is only one traveller. The game pauses play and holds one frame of the departing world during the blend. Only one simulation needs to be live. A large area can still take time to load at the handover. Ordinary area memory and campaign routing apply.

### Combat and verification

Enemy targeting now distinguishes a local approximation of a curved floor from a planet's actual centre. Ground spell effects and their contact checks use the local surface orientation. Dune Leviathan and Sundial Sentinel waves follow the surface, and the Sentinel's plate turns with it.

- 1,736 terrain definitions returned finite results at six sample locations each. These 10,416 checks cover field calculations only. Fourteen initially considered definitions lacked suitable default solid support.
- Eight movement routes included a concave outline, sculpted land and mixed solids. The Harbour Moon run collected 13 coins and reached the star. On 68 separate 300-tick forward runs with shapes scaled to 3×, Lad survived and retained a field on all 68. Three had airborne frames, including four ticks on the rounded corner, 45 on the ledge and 68 on the stepping stones.
- A cylinder run tracked 49 boss and encounter definitions for 36 simulated seconds each. All stayed within the test bounds. Some remained in setup or trial states.
- Scripted defeats completed for 25 bosses on both a sphere and a cylinder, 50 runs total. Boss Builder exercised 20 attack modules at three settings on two arena shapes. These checks verify attack execution and position. Scripted phase tests protect Lad and inject damage. For modular bosses they also force vulnerability. The Sentinel test moves the clock to satisfy the plate puzzle. The Leviathan test activates the drains. Arena-specific objectives, player timing, fairness and natural victories still need individual playtesting.
- The editor layout check covered 971 measurements on ten property panels. Area memory, combat, battle, workshop and earlier gravity regression suites ran separately. The flight test confirmed travel in both directions and captured the sky and terrain blend. It uses an offline Chromium browser with scripted placement and animation stepping. It does not measure frame pacing on Windows or Firefox.

This is a gravity development build. The wider catalogue audit, balance pass and release sign-off remain open. Test scripts are in dev/qa and selected results are in docs/qa/release/surface26.

## Build 25 • Around the Corner

This is a development build. Keep an export of existing levels. The two new levels are editable.

### Try it

* **Mint Parcel • Around the Corner** joins two Toy Blocks. Follow the coins straight ahead, over the front wall and round to the underside to get the star.
* **Ribbon Moon • Over and Under** uses the new figure eight. Steer along the coins and follow the bend around either lobe to reach the bridge above the start. Holding forward alone can carry Lad around the underside of the tube.
* On Toy Block, Grass Block, Big Ground, Sand Block, Snow Block or Ice Block, select a single section and enable **Walk all faces**. Increase the thickness first. For a first experiment, use a block at least 4 metres thick with a 1.6 metre corner radius. Larger radii spread a turn over more steps. Radius is capped at half the shortest dimension. The rounded planet uses a simplified checker skin in the block colour.
* **Join planet** accepts a shared name. Fit entire faces together with matching rotations, cross sections, corner radii and field settings. Use separate static pieces. Joined edges close up at play time. A linked piece that is moved or switched off separately can expose a seam. Avoid partial joins, concave junctions, moving groups and repeated sections. Use ordinary scenery around these gravity surfaces to add detail.
* Search for **Ribbon Moon** for a loop or a figure eight with a raised crossing. Try changing the length, palette, pull, reach, capture pulse, projectile curvature or enemy participation. Uniform scale changes the whole tube. Keep the central hole open and leave headroom underneath the crossing.
* **Repeat selection → Orbit** uses the original selection as the first point. Choose Front or Side for vertical circuits. Start at the north pole and set the radius to the distance from the centre, including any desired clearance. Zero depth gives a closed ring. Vertical copies preserve the authored orientation. Each is an independent, editable piece. The tool does not automatically align scenery to the surface.

### Combat and feedback

* Triple jumps, pound jumps and ground pounds now leave their shock rings in the emitting gravity plane. Pooled instances reset before reuse. Dust launch and particle acceleration use the same frame.
* Boss Builder sweeping beams follow a sampled surface path. Big Grumble and Boss Builder ground waves propagate over rounded edges. On the new shapes, particles and damage use the same travelling front. Finer geometry and extreme speeds can still expose gaps.
* Captain Petrel's escorts and Admiral Cumulo's deck and engines use the encounter orientation. Ringmaster Overwind uses persistent ring destinations and a planetary jump arc. Local radius queries now bring actor positions into the caller's frame.
* Bleachers, Pool Lane and Three-Tier Cake use simpler geometry for small repeating details. Pool Lane exposes float count and spacing.

### What was tested

* Both new routes reached their goal stars via movement inputs (10 and 23 coins). Four 520-tick runs on a block, a joined pair, a loop and a figure eight retained ground contact. The figure eight check covers part of the route. Six face tests checked the rendered instance matrices of 12 triple-jump and pound rings, then tested reuse in ordinary gravity. The editor pattern test checked 48 orbit placements.
* 49 boss definitions ran on each of two offset 16 m test arenas, a sphere and a rounded block. The 36-second simulations held Lad's damage immunity timer up and changed health at 12 and 24 seconds. The 23 Boss Builder definitions reached their 49 declared phases per arena. The harness records which modules were requested. Some phases ended before all attacks ran. Other bosses use bespoke progression. The tests forced selected gates, including marking engines and envelopes defeated, and checked the resulting boarding and duel states. This is a position, progression and stability check. It does not demonstrate that all weak spots are reachable or each boss can be beaten by normal controls.
* No general mesh-to-gravity converter is included. Nearby support is approximated by a moving sphere in controller space. Long raycasts, sharp geometry, complex mounted motion, boss-specific props, unusual terrain, liquid volumes, race loops and combinations of multiple fields still need playtesting. The existing collision neighbourhood is 32 metres. Large collections of active gravity sources or independently moving characters can be expensive.
* Release sign-off remains open. In particular, full collection playthroughs, Windows Firefox, arcade frame pacing on player hardware, bespoke encounter objectives, catalogue review and balance remain open.

### Test records and outstanding work

The source archive includes logs in docs/qa/release/surface25, with separate boss CSVs for the two arenas. The CSVs incorporate the extra small-HP reruns for Big Grumble and the Golem. The scripted attack test separately called each of 20 Boss Builder modules at each of three phase settings on both arena shapes. All 120 commit callbacks completed with the boss alive and in bounds. This check does not validate each visual, counter opportunity or damage volume.

The free kart, racing kart, Trotter and Bounder ran for 420 ticks each on a rounded block and on the ring. After correcting grounded velocity and sampling the chassis position, each remained mounted and reached the underside. The maximum observed absolute separation from the analytic support surface was under 0.009 m. No authored race AI or race lap logic was exercised by these runs.

The repeatable contact matrix passed 13,232 checks with 166 skips. The pet battle suite passed 1,379 checks, with the three AI ladder win rates at 68.7%, 68.0% and 63.3%, within the existing 60–70% target. No global pet stat adjustment was made. Browser checks used offline Chromium with software graphics. Default and expanded settings checks examined seven and eight panels respectively.

The inventory still flags 1,289 of 6,429 definitions, including 150 hidden definitions. These are heuristic design questions. In particular, the audit examines individual piece settings and does not give credit for the shared Repeat selection tool. The previous 164-type resize list now has 55 flagged types across 595 builds, down from 58. The overlapping 418-type list had 52 flagged types across 1,516 builds, including a crossing-surface warning on Empress Kirigami outside the smaller list. All builds completed. The combined review queue contains 56 distinct types. See resize.csv for specific findings.

## Build 24 • Moon crossings and orbital combat

Development build for desktop browsers. Back up your levels before switching files. The HTML runs offline. This section supersedes the single-source gravity behaviour described in Build 23.

### Two new editable examples

- **Orbit Sling • The Blue Crossing** starts you facing a blue ring on a tiny green planet. Walk forward through it, release movement during the crossing, then walk toward the star on the other moon. The second world is an existing Starhopper Planetoid Rock.
- **Moon Match • Big Grumble** puts a three-hit boss on a 13 m radius moon. Jump over the orange shockwave and land on the crown. The boss drops a goal star. Hearts are on opposite sides of the moon.

The earlier Gravity Lab and Sugar Orbit examples are still available. Search the palette for gravity, or for the individual names below.

### Make a crossing

1. Start with a **Pocket Planet**, or turn on **Planetary gravity** on **Planetoid**, **Planetoid Rock**, **Half Moon** or **Peanut Moon**. The switch is off by default on those four to preserve old levels. Half Moon grows a dark lower hemisphere with the switch on. Peanut Moon has two sources. Decorative models and Planetoid Wrap's kart-specific track physics are separate.
2. For a simple first crossing, put two 3 m radius globes 11 m apart at the same height. Give them both a 14 m atmosphere, equal priority, strength 1 and **Blend nearby pulls**. On Pocket Planet the radius is 8 times uniform scale. Atmosphere is measured beyond the surface. Keep the level's fall limit well below the lowest intended flight.
3. **High altitude fade** weakens attraction above the surface. During flight, distance and strength govern the combined direction. Near a surface, its normal takes over so Lad has a stable landing. A small preference for the previous source prevents repeated captures around the midpoint. A higher priority overrides the lower group. Use **On capture** to pulse a signal when Lad changes source.
4. Put an **Orbit Sling** near the starting surface, centred around Lad's chest. Rotate its arrow toward the destination. Try tangent speed 19, lift speed 10 and steering delay 0.65 seconds. Slower launches can fall back. Turn on **Coast in flight** to preserve horizontal momentum when you release movement. Sling launches apply to Lad on foot.
5. For a guided circuit set **Orbit assist** to a duration in seconds and choose **Orbit altitude**. Try a 3 m moon, altitude 2, speed 13, and 5 seconds. Press jump to release early. Timed assist deliberately steers toward a circular path. Normal transfers use weighted gravity and player control. The forces are tuned for platforming.
6. For a custom surface use **Gravity only** and build around the centre. Use **Surface spots** and **Spot size** on a solid globe to vary the pattern. The new patches follow its curvature in two mesh batches.

### Combat and editor controls

Turn on **Turn enemies too** on each moon used by the encounter. Start by placing the boss's feet on the visible shell. Give flyers plenty of atmosphere. A boss with level-specific switches, puzzle props, colleagues or terrain still needs those parts. Big Grumble and Boss Builder shockwaves travel along surface arcs. Projectiles can curve even when the shooter stays on ordinary ground. **Shot curvature** scales their acceleration, with zero for straight shots.

**Comet Battery** exposes the game's 245 projectile definitions through a searchable list. Adjust the size, speed, lift, drop, lifetime, damage, number, spread and interval. Trigger it with an enable channel or use its volley pulse. Shot properties are per instance. The original weapons keep their own definitions. Special homing, returning and impact behaviours still belong to the chosen shot. The battery's model is a marker and muzzle, with no solid housing.

### What was tested

- Verified continuous running across the south pole on five planet types and checked six launch speeds between two moons. At the tested spacing 7 and 10 returned to the starting moon. Speeds 13, 16, 19 and 22 reached the second. Other positions and angles change the outcome. A timed circuit held a target radius of 5 m within 0.001 m in the sampled interval.
- Tested 49 boss definitions at three locations on an offset 16 m sphere for five seconds per placement. All 147 stayed active, acquired a gravity frame and passed the radial bounds check. Nine extended checks covered Emberjaw, the Head Chef and Wormcaller Azet. The sweep holds off damage to Lad. Some bosses remained in an introductory or waiting state. These are placement tests, not 147 completed fights.
- The crossing test drives movement input through to victory. The Big Grumble test repositions Lad over the boss before three simulated landings, then checks reward creation and collection. It does not play the encounter unaided.
- Checked player and enemy shot trajectories, wave clearance, 735 projectile size and body combinations, a full circuit with both kart types, Trotter and Bounder, and the previous gravity suite. The broader enemy test ran 13,232 contact checks with 166 skipped placements. It tests dispatch separately from damage and special attacks.
- The existing pet battle test passed 1,379 checks. The three ladder win rates were 68.7%, 68.0% and 63.3%, within the 60–70% design range. This did not require pet stat changes.
- The original 595 resize builds had zero build failures. 58 of 164 types retain findings, down from 64. Changes addressed the oil slick, spinner hub, two fern models, Pumpkin Patch and Glass Tube Corridor. The gravity name filter found no warnings across 35 builds of nine scalable definitions. That filter does not cover every legacy moon.
- The catalogue now has 6,428 definitions. Editing questions fell from 1,497 to 1,289. Of those, 1,139 are selectable and 150 are hidden. Most of the reduction comes from hidden projectile definitions gaining actual size and flight controls via the battery. The visible count rose by four. A flag is a design question and can be a false positive.
- Test scripts are under dev/qa. See docs/qa/release/orbit24 for results and docs/editing-review.csv for the remaining questions.

- Offline Chromium loaded both new showcases. The 12 gravity-related editor panels passed 904 layout checks, including a separate filter interaction test. The release layout script passed 48 checks. These are targeted browser checks using software graphics.
- The existing regression suite passed 18 scripts covering movement, camera, karts, contacts, hazards, stairs, guide visibility, game state, combat and battle. The final model revisions were followed by targeted repeat tests. Exit codes and script logs are included.

### Release status

This is an experimental release. Remaining work includes the individual catalogue and resize reviews, skipped enemy states, full fights and balancing on small moons, bespoke scripted attack patterns, transitions through moving terrain, water, cutscenes and race tracks, and combinations with every suit, mount, battle and fusion. Local collision queries still use a 32 m neighbourhood. Planet selection and frame conversion cost CPU and have not been profiled on large live worlds. The tests do not establish a stutter-free frame rate, full game completion, or Firefox on Windows compatibility. The complete campaign playthroughs from earlier builds have not been repeated for this build.

## Build 23 • Gravity chambers and Pocket Planets

This is a development build. In the editor's showcase levels, open **Gravity Lab • Belly First** or **Pocket Planet • Sugar Orbit**. Both are editable. Search the parts palette for **gravity** to see the six new pieces.

### Build a chamber

1. Give the room solid walls, floor and roof. Stretch a **Gravity Field** slightly past all six surfaces. Its normal dimensions are 12 × 10 × 12 metres and its placement pivot is at the bottom. The field checks the centre of the body. It has no solid walls of its own.
2. Choose a starting pull and set **Pull ×** between 0.25 and 3. Left and right use world X, front and back use +Z and −Z, and up means toward the ceiling. The direction stays fixed when you rotate the field footprint. **Turn enemies too** starts off. A mount ridden by Lad follows him either way.
3. Give a field and a **Gravity Dial** the same group name. Enter a comma-separated sequence such as `down, right, up, left`. Each step advances one position and wraps around. The dial shows the next pull. **Brake on contact** helps Lad aim for a target above him. Turn it off for running launches. A floating **Orbit Relay** can trigger in midair and from any approach.
4. Place a **Gravity Compass** to show the group's current pull. Its channel can hold a door open while the room is upside down. Give each independently controlled chamber its own group. If the group has several fields, keep the initial direction and override channel consistent for accurate previews.
5. Use **Only active while ON** to enable a field, or **Override while ON** to temporarily force a chosen direction. A dial's advance and reset channels respond to rising edges. Use Remote only for an offstage controller. One remote dial per advance signal avoids double advances. Higher priority wins in overlapping fields, with the first placed winning ties. Leaving all fields restores ordinary gravity.
6. Place a **Rivet Warden** above the dial. Its armour hurts. With gravity up, approach the red underside feet first while moving upward. A successful hit bounces Lad back and can open a route on defeat. Adjust patrol distance, period, damage and core hits. This robot deliberately holds its world orientation.

### Build a small planet

Place **Pocket Planet** and put the start slightly above its north pole. At scale 1 its radius is 8 m and its centre is 8 m above its placement pivot. Set the fall limit well below its south pole. The pull extends from the centre to the radius plus the atmosphere setting. Try orchard, candy or moon. **Gravity only** removes the ball and keeps its gravitational centre for terrain that you build yourself. Use priority to control handoffs. Fields select a single attraction source. Forces from overlapping planets do not add together.

### Checks and limits

The gravity test drives both example levels to their stars. It checks six landing directions, jumps, top-down camera direction and room clearance, gravity overrides, priority, a complete spherical circuit, a custom planet surface, combat with the Warden, Spring Leap, respawn, both kart types, Trotter, Bounder and Gustwing. It also checks wall travel on a racing kart and Trotter, and landing under six rotated and scaled terrain pieces including Cone. Enemy checks cover 11 native types including Big Grumble and seven custom movement modes on Wobbler. These are specific scenarios. They don't exercise every attack phase.

Gravity is experimental. A local collision space is built from nearby terrain within a 32 m query range. Complex tilted surfaces use the existing collision approximations. Long-range queries, independent world-space tracks, moving platforms, liquids, scripts, particle trails and encounter staging can still assume world up. Some scripted patrols snap to a new support when gravity changes. The fall limit remains in world Y. Custom camera rigs, racing loops, every boss phase, battle type, power-up and spell fusion have not been qualified together. Many simultaneously active gravity-following enemies on densely built planets can cost more CPU. Test your route before publishing.

The source includes dev/qa/gravity23.mjs, dev/qa/gravity23.browser.mjs and results under docs/qa/release/gravity23. Offline rendering was checked using headless Chromium with software graphics. Firefox on Windows and real GPU performance remain unverified.

## Build 22 • Maker permissions, placement guides and enemy contact

Development build for desktop browsers. Export levels and saves before switching files. The game and level editor are in Toybox-Builder.html. The accompanying source contains test drivers under dev/qa and the results under docs/qa/release/guides22.

### Who can see placement guides?

In **Game Board → Title screen → Saves & options → Maker note pins**, choose **Hidden** or **Player choice**. Clicking the save files card in Game Board opens the same tab directly. The choice belongs to the whole game and travels with its share code.

- **Hidden** is the default for new games and games without a saved choice. The switch disappears from the in-game Display menu and a player's saved On preference has no effect in this game.
- **Player choice** lets players use **Settings → Display → Maker note pins**. The player preference starts Off. A player's earlier choice is preserved when they leave a restricted game.
- The main menu and standalone level tests still offer the switch. A standalone level does not carry its parent game's permission. Do not include private material in editor notes in a shared project. The switch controls drawing, not access to the game data.

The firefly placement cylinder now follows the guide setting. The actual lights still obey daylight and Always out. Kart AI Hint rings and arrows, Zero-G box edges and tagged helper meshes use the same control. Notes, motion helpers and water handles stay separate from collision and event activation. The checker looks for tags on both the model root and its children before batching. It does not try to recreate editor tools or helpers that are never constructed in play. Functional cues such as the Phase Block outline remain. The Enemy contact guide and Frame meter are separate diagnostics.

The offline browser checks used a temporary game in the editor and a separate playback fixture with the game options switched in memory. They checked for clipped permission buttons, the actual Display row, visible scene nodes for pins, fireflies and kart hints, preference changes and cleanup. Additional tests covered game-code import and export, legacy settings, restarts, a lit swarm, water buoys, motion anchors and Zero-G edges. All 6,009 selectable preview models were scanned for potential helper geometry and appearance support. Unmarked art can still require human review.

### Building and resizing

- 177 additional mechanisms, logic pieces and sports props now support uniform scaling. 37 further candidates were held back after collision or traversal diagnostics. These remain in the review list. Most new controls span 0.5× to 4×. The blast doors and sauna have a higher minimum for clearance.
- Porch Steps add treads with height, with explicit count and direction options. Balustrades have adjustable upright counts. Toadstool Stairs now use spotted flat caps with matching platforms. Spiral Cloud Stair has flat landings, a reverse spiral option and a selectable step count. Automatic mode adds landings as the piece grows.
- Blast Door Row panels retract into the header. The bottom of each collider follows the actual shutter throughout a cycle. Banner Arch now uses adjacent colour bands, and the sauna walls meet without duplicate corner surfaces. The sauna's heat radius follows the building size.
- Selected decorative surfaces now use separate depth layers, matched by mesh index, geometry, material colour and model structure. No per-frame geometry scan is needed. A reduction in the surface warning count is not proof that every camera angle is clean.

### Combat and balance

- Shield rings use enemy-local dimensions. Sparklet Swarm checks the animated spark against both rider and chassis. Gloom's low and airborne damage volumes also check the chassis. A mounted player's interaction with grab and stomp mechanics retains its own rules.
- The body contact matrix covered 595 selectable enemy definitions under six combinations of motion and behaviour, sampled at four times. Only pieces supporting uniform size received alternate sizes. It passed 93,216 dispatch checks. The 2,628 other samples included 1,860 with contact disabled and 768 using custom behaviour or lacking an ordinary actor body. The friendly Snow Golem correctly ignores chassis-only enemy contact. The matrix substitutes a contact recorder, so it does not prove the correct damage or visual fit of every attack.
- A separate live encounter run recorded 33,458 probes. Mounting succeeded in 589 of 595 cases. Four visual bounds separated from their inactive body proxy. These were Sparklet Swarm, Candle Procession, Falling Chandelier and Sticky-Note Flapper. Each uses separate effects or colliders. Sparklet was corrected and tested independently. Custom damage windows and child actors still need broader checks.
- Paper Cut's power increased from 40 to 60. In 5,000 matched substitutions per setting, its result relative to a legal same-role replacement went from −2.30 percentage points at power 40 to −1.64 at 50 and −0.94 at 60. The initial 6,000 random battles flagged Stormpuff as dominant. The two larger runs did not reproduce that flag.
- The final simulation ran 30,000 random 3-on-3 battles at level 50. Median duration was nine turns and the 98th percentile was 18. No illegal moves, draws, turn-limit failures or dominant entries were reported. There were still 46 low-win and 49 low-use flags. These groups can overlap and the results depend on team selection and AI. The balance review remains open.

- In a follow-up with 2,200 pairs per move, Petal Flick trailed its replacements by 2.41 points. Buzz Lock, Overclock and Photosynth Beam did not reach the same statistical threshold. Petal Flick is a priority for the next tuning pass.

### Release checks

| Check | Result |
| --- | --- |
| Editing freedom | 1,625 to 1,497 flagged out of 6,420 definitions. 1,135 selectable and 362 hidden. The questions come from names, descriptions and available controls. Some refer to owner-controlled effects or unrelated words. |
| Original resize list | 64 of 164 still flagged, down from 137. 595 builds and zero build failures. Remaining categories include walkability, visual alignment, surface overlap, texture density and triangle budgets. |
| New resize support | 531 builds of 177 pieces with no sweep warnings. Separate tests compared collider extents at four sizes and three animation times. The stairs and doors test passed 4,335 checks. |
| Campaign runs | School, Buttonwood, Gauntlet and Unboxing reached credits and 100% collection on their scripted routes. These ran during development, before the last staircase, battle and contact changes. |
| UI | 330,709 layout checks across 6,009 default panels, 50 menu and HUD checks and 48 release layout checks passed. The latter set and the targeted permission checks were repeated on the final HTML. |
| Other checks | 1,379 battle engine checks, 1,384 vehicle checks, kart events, camera transitions, game progression and streaming regressions passed. |

The per-piece review is in review.csv. The original and expanded size results are in scales.csv. The tests cover particular cases and do not constitute manual approval of every piece, appearance, animation, attack or authored combination. Windows Firefox frame pacing and the arcade remain open. No new claim about arcade performance is made here. This build is not release certified.

## Build 21 • Camera transitions, enemy contact and appearance

Development build for desktop browsers. Export saves and authored projects before switching files. The offline HTML contains the game and editor. The source archive includes the test drivers and detailed results under docs/qa/release/appearance21.

### Things to try

- **Invisible collectible with a shadow.** Select a coin, open Appearance, check Invisible in play, and choose Always for Cast shadow. Place it above a surface that receives shadows. Use the high shadow setting. The coin remains collectible. To reveal it with a switch, put the same channel name in Invert on channel and the switch output. While the channel is on, the visibility choice reverses. The old Starts hidden option suspends the piece until it appears.
- **Colour swaps.** Select a piece and open Appearance. Each row shows a source colour and an editable replacement. Equal material colours on the same model change together. Multiple selected pieces can share a mapping. Reset appearance clears the overrides. Tinting a textured material still shows its underlying pattern. This tool cannot paint individual pixels in a texture, shader output or independent effects spawned later. A model that swaps materials while animating or builds new children in play needs individual verification. Custom placements opt out of shared runtime batching, so test performance when recolouring many copies.
- **Bleachers.** Hype fills seats stays on by default. Attendance changes in whole rows and the minimum is editable. Turn it off to keep exactly the specified number of rows. Fans per row controls the spacing. The disappearing spectators in the recording match a falling Hype threshold. No general change to camera culling was needed for this.
- **Enemy levels.** Select an enemy and expand RPG. A positive Level from 1 to 50 overrides area settings. A level, special rank or loot override activates RPG mechanics even on a blank map. Zero inherits the first applicable Level Zone, then the level-wide setting. Search for Open RPG tools, choose Settings, and use Enemy levels for a fixed default from 1 to 30 or Follow the hero. The latter rolls a spread at enemy setup, normally ±1. Set Spread to 0 for repeatability. Level Zone supports a minimum and maximum and can make enemies elite. Choose equal endpoints for a predictable room. Resetting one override does not remove other RPG settings or pieces.
- **Example.** Place two ordinary enemies with the same base health. Set one to level 1 and the other to 10. The health multiplier is 1 + 0.22 × (level − 1), then ×2.2 for an elite or ×1.5 for a boss, rounded to at least 1 HP. A 1 HP foe becomes 3 HP at 10 or 7 HP as a level 10 elite. Level 10 multiplies incoming damage by 2.35 before defence. Standard levelled enemies can turn a stomp into 2 base damage and a pound into 3. Player stats, critical hits and special enemy rules affect the final hit count. Boss rank changes scaling and rewards, without adding an attack script. Tagged direct hits now carry the actual attacker. Untagged sources still use a nearby foe or the area as an estimate. Pet battles have their own levels.
- **Contact.** The Pace a ledge preset could suppress damage because its AI could not acquire the player as a target. The contact handler now receives the player who actually touched the body. This restores touch damage and keeps patrols from chasing. It does not make every enemy a solid wall. Blob shadows use the already scaled physics dimensions once. Contact damage and an output channel are available on 415 body-contact definitions. Special attacks, projectiles and harmless states can have their own rules.
- **Cameras.** The default side or overhead camera now blends back after leaving a blended volume. Authored changes reset stale rotational spring velocity. Fixed, rail and cutscene returns orbit a blended focus, avoiding a chord through the subject and abrupt reversals across 180°. View Zones use the same focus arc and track Lad during side and overhead transitions. All 45 view checks passed, including the distance and turn per frame across the Courtyard transition. A maker's explicit zero-second cut is preserved. The test covered 42 entries and returns at 30, 60 and 144 Hz. No exact user level file was supplied with the videos. Narrow walls, intersecting limits and interrupting a shot during a loop remain manual checks.
- **Pets.** The 180 species have assigned body plans and signature features, with lineage colours, animated crests, facial and tail changes. Seven simple body families are shared. The shelf, wild models and companions use the common builder. Every model built, and the editor shelf and selection were checked in Chromium. Individual visual approval of all 180 is pending.

### Spell and mount design review

The source contains per-entry inventories for 183 spells, 76 two-part and 12 grand fusions, and 82 mount records. The audit compares cast functions with literals removed and checks movement profiles, dimensions and descriptions. These comparisons flag candidates for play review. Different code can still produce similar play.

- **Keep the two basic missiles.** Ember Fireball and Ice Bolt have matching cast structure but different results. Explosions and extra fireballs reward clusters. A piercing freeze rewards lining enemies up. Quicksand Trap and Rain Squall share a placement pattern but the first swallows trapped foes while rain also extinguishes fire. Try an arena with a narrow route past burning ground before changing either.
- **Changed Root Bridge.** It previously made almost the same arc as Rainbow Bridge. Now six slabs grow in sequence, gaining height and ending in a launch flower. Rainbow Bridge keeps the direct crossing. Check diagonal approaches and ceiling clearance when designing a course. Spell stands can now grant one to three levels, add mana and conceal the face of the card.
- **Support fusions.** A stationary heal, instant healing blast and healing shelter are useful when they create distinct decisions about where to stand. Test Spring, Dawnburst and Sundial against both a moving boss and ranged pressure. The next useful comparison is whether an enemy can escape each area before the effect becomes valuable. Frost Twin and Shade Twin need pursuit tests against enemies with and without aggro. These are design recommendations.
- **Spider Steed.** The promised gliding web was missing and four middle legs had no gait animation. The model now deploys ribbed silk fans when gliding, folds them on landing and animates all eight legs. Marsh Gondola now uses its pole for a burst on water and a small grounded hop on land. Ordinary mounts gained per-placement taming, glide, flaps, stamina drain and attack recovery controls. Vehicles driven by separate classes keep their class mechanics.
- **Further mount review.** Repeated charge and bite abilities need comparison in tight turns, on landings and against low targets. A Trotter and its wild counterpart can share the same movement identity because the second tests taming. For the Bison and War Boar, compare sustained pushing with a short turning rush. Test the two tongue mounts against moving props and ledge edges. The suggested alternatives are unimplemented. There is no full visual sign-off on mount and spell animations.

### Measurements and release status

| Check | Result |
| --- | --- |
| Editing review | 1,640 to 1,625 flagged out of 6,420 definitions. 1,263 selectable and 362 hidden. Shared controls do not automatically clear individual questions. |
| Resize sweep | 595 builds of 164 pieces, zero build failures. 137 pieces still flagged. One former finding did not repeat, so this is not a confirmed repair. |
| Contact matrix | 3,466 placements. 13,236 inside and outside dispatch checks on foot and with a simulated kart body. 157 inactive or special cases skipped. Unsupported AI presets are recorded in the behaviour column. Only the Wobbler had a specific damage assertion in this matrix. |
| Campaign automation | School 12, Buttonwood 23, Gauntlet 66, Unboxing 230 routes to credits and 100% in their scripted collection runs. Unboxing collected 170 stars. |
| Other progression | Underclock's six unlock orders, Palbound's 26 maps, 24 Grand Prix grids, four kart battles, 24 missions and 72 staff ghosts passed their targeted tests. The authoring scan found eight warnings and zero errors across nine projects including the fixture. |
| Balance | 1,379 battle checks. In sampled AI pairings rookie beat wild 68.7%, clever beat rookie 68.0% and champion beat clever 63.3%. Vehicle suite passed 1,384 checks. |
| Interface | 6,009 default selectable panels, 330,157 layout checks with no failures. 6,009 isolated preview models passed the colour and visibility checks. The separate layout run covered 366 controls at three widths and passed 48 checks. 50 menu, HUD and control checks passed. The final offline build also passed changing a giant Wobbler's colours, shadow, invisibility channel and RPG level. |
| Streaming | A 2,570-entity test passed camera turn, removal, unbatch, restart and disposal checks. The lazy loader now indexes 41 additional Voltage City identifiers after breaking a circular import. |

**Arcade performance.** An offline Chromium walk covered 4.54 m over 12 fixed steps at 800 × 600. Reusing the skinned player for silhouettes, excluding the animated marquee from the cabinet rig and grouping compact scenery reduced draw calls from 2,354 to 1,826 and texture subimage uploads from 213 to 96. Submitted triangles increased from 2,461,556 to 2,468,756. With synchronous GPU readback on a software renderer, median time went from 527 to 514 ms and mean time from 555 to 557 ms. This is a short workload comparison. It does not show a reliable frame-time improvement.

**Still open.** Verify frame pacing in hardware-accelerated Windows 11 Firefox, especially camera turns, the arcade, long sessions and streaming boundaries. Check the skipped contact cases, enemy phase changes and weapons, custom materials during all animation states, individual resize findings, small windows, text overlays and manual playthroughs. Broad suites ran during development, before some later camera, RPG, pet and mount refinements. Targeted tests were repeated. This build is not release certified.


**Giant Wobbler regression.** The separate 10× Wobbler run exercised line motion, pacing and both together for 12 simulated seconds each. All 1,440 inside and outside contact checks passed, including calls to hurt on inside contact. The test samples every tenth of a second and checks that the shadow radius matches the body. With the chosen settings, the line moved from 0 to 6. Pace moved from −3 to +3 and took precedence when both were enabled. Use one movement controller for predictable endpoints. This checks the radius used by the shadow, not the final projection on every kind of terrain.

**Editor and HUD.** All 41 editor lessons passed 1,193 checks over 255 steps, including level restoration. The HUD browser run passed 56 checks and reported zero overlaps in its sampled layouts at 1280 × 720 and 1024 × 640.

### Enemy checks for future builds

Repeat the giant Wobbler test with a line patrol, at both endpoints and through reversals. For each enemy, cross its native AI and supported movement overrides with minimum, default, giant and uneven sizes where permitted. Check idle, pursuit, wind-up, active attack, recovery, stun, defeat and respawn. Test approach from the side, above and below on foot and in a kart. Confirm expected damage, safe windows, knockback, visual alignment, ground shadow, collision after a streamed reload and behaviour at path ends. Prioritize the skipped cases and enemies with custom attacks. The current automated matrix covers only a subset of this checklist.

## Build 20 • Arcade, prompts and interactive scenery

**Development build.** Export levels and saves before switching files. The standalone HTML runs offline. Earlier levels retain their default piece settings.

### What's different in play

- Reading a sign hides the home tool and action hints until dialogue closes. Home messages and longer text share the HUD layout. In the editor, a fresh notification dismisses the old tooltip and hover text tries a clear spot around the control and notification.
- While you play a cabinet, its game draws on the live overlay. The 3D room holds its last frame behind the overlay. Simulation and controls keep running. The room redraws on dismount. In the concourse, cabinet displays facing away from the camera defer texture updates. Point lights skip lighting calculations outside their range.
- In Balloon Bash, drive squarely into a rival's side or rear with a good run-up to pop a balloon. A shield can block the hit. Matching speed, brushing another kart or meeting nose to nose won't score a ram. Both karts get a 1.5 second break from ramming after contact. Normal races, coin battles and tag keep their existing contact rules.

### Things to try in the editor

- Connect a switch to **Checkpoint → Unlock signal**. Give the flag a heart refill and a **Saved signal**. Use that signal to reveal a hidden Goal Star, then require a spin, ground pound or kart to finish. Both pieces now resize uniformly.
- Set the **Pop-out Bridge** to 1–32 planks. Scale the deck independently along each axis, set separate extension and retraction times, or make the far end appear first. Each plank's collision follows its extension.
- On 136 throwable props, choose impact strength and count, a signal and a response such as breaking or returning home. Enabling a custom threshold takes precedence over built-in impact effects.
- Set the stock and refill interval on 448 equipment and spell stands. Zero stock means unlimited refills. Leave pickup range before collecting again. Refills are scoped to the current area visit.
- Choose timing, proximity, channel control and output on 64 lamps. Set who may take each of 25 kart pickups, gate them on an input or send a pickup signal.
- Resize corrections cover fences, hedges, a burrow, a cliff, the carnival tent, catwalk and coastal pieces. The source contains the per-piece results in docs/qa/release/arcade20/scales.csv.

### Release status

The editing checklist changed for 676 definitions. Its heuristic flags fell from 1,843 to 1,640 across 6,420 definitions. Of those still flagged, 1,278 are shown and 362 hidden. A control name can affect a heuristic, so the count does not certify that a piece is finished. The resize retest covered the previous 148 flagged definitions plus four newly scalable ones. It built 559 variants of 152 definitions without errors and flagged 138. Some animated geometry varies with the sampled pose.

### What was tested

- Automated new-file runs to credits and 100% passed twice for School (12 routes), Buttonwood (23), Gauntlet (66) and Unboxing (230). The second run includes the new goal and checkpoint code. The bots check progression. Human play feel, every possible route and every other collection remain separate work.
- The isolated-piece smoke test loaded all 6,420 definitions with no dependency errors reported. Dedicated checks covered 673 equipment, lamp, prop and kart controls, plus a linked checkpoint, goal and reversing 17-plank bridge. Stand checks isolate the refill mechanism. They do not play through every spell or weapon.
- The first short Bumper Bowl run ended without any pops. After adding the ram rule, the short four-arena test passed. The longer simulation produced 16 pops in 54 seconds. Kart tests also covered five tracks, all 24 items, ghosts, Grand Prix and contact rules. The new pace needs human difficulty testing.
- Pet battles passed 1,379 checks. In the sampled AI matchups, rookie beat wild 68.7%, clever beat rookie 68.0% and champion beat clever 63.3%, within the intended 60–70% range. RPG, battle world, suit courses, audio and card checks passed.
- The browser layout sweep checked 6,009 property panels, 50 menu checks, 56 HUD checks and 48 release layout checks. The sign and editor overlap regression passed at 800×600, 1024×640 and 1280×720. These checks detect selected layout errors. They do not certify every menu visually.
- On the offline Neon Concourse in software-rendered Chromium, eight measured cabinet frames drew the live canvas eight times in both builds. The earlier build also called the 3D renderer 19 times and issued 105 texture subimage uploads. Both counts fell to zero while seated after warm-up. Dismount restored rendering. The six stationary room frames outside the cabinet still took 197 draw calls on the last main pass. Texture uploads across those frames varied from 74 before to 84 after. No general room speedup is established. Software rendering, forced GPU readbacks and concurrent tests make these timings unsuitable for estimating Windows frame rates.

A separate keyboard-driven walk covered 4.54 m over 12 frames in each build. Both recorded 2,354 main-pass calls, 204 texture subimage uploads and 2,461,556 triangles. The second run took less time, but concurrent system load varied. Stutter while walking through the arcade remains open.

The challenge suite flagged missing enemy help. Adding explanations for defeat signals, shield breaks, rebound speed and armour damage brought the rerun to zero reported problems across 126 pieces and six courses. The final HTML passed the offline overlap regression.

**Remaining release work.** Verify the arcade and large streaming levels on Windows 11 Firefox with hardware acceleration, including frame-time spikes during travel, camera turns, long sessions and repeated cabinet entry. Review the 18 remaining collider warnings on foot and in a kart. Check animated intersections and fine details at minimum and maximum scales. Continue the per-piece gameplay, appearance and editing review, particularly contraptions, gear and enemies. Playtest balance and finish the remaining collections and manual UI checks before release.

See docs/qa/release/arcade20 in the source archive. The log keeps earlier failed iterations. The initial kart.events failure is superseded by ram and race2. The two challenge failures are superseded by challenge-tips. The final code changes after campaign and layout checks added tooltip copy only.

## Build 19 • Streaming scenery and editable terrain runs

**Development build.** Export any important local saves and creations before switching files.

### Building larger maps

With nothing selected, open **Scenery loading → Streaming**. Automatic uses streaming for levels with at least 1,200 entities, 12 static regions and more than 210 m of static extent on one axis. Stream forces it for smaller maps. All at once restores eager scenery batching. The setting is stored in the level. Settings → Display → Frame meter shows resident and total regions during streaming.

- The renderer makes merged geometry and instance buffers for nearby and in-view regions. It also prepares regions just beyond the camera and around Lad, up to four per render within a soft 1 ms background budget. It retires up to four per render after 90 renders outside the guard band. This avoids repeatedly building a region when the camera hovers at its edge.
- It tests actual transformed mesh bounds, including stretched or tall pieces, and preserves whole-level bounds for fog and shadows. Abrupt turns and teleports synchronously build the newly visible regions. That prioritises a complete picture and can still cause a frame spike.
- Collision shapes, source models, actors, music, quests and logic remain loaded. The game still constructs entities at entry. Very dense levels, long sight lines, expensive materials and heavy simulation can still stall. Separate indoor areas remain useful. Browser performance on the player's hardware needs separate verification.

### Editing and play

- **872 terrain definitions** now support 1–16 linked sections. Set Sections above 1 to choose across, forward, zigzag or staggered layouts, gap and rise. Dimensions are local to the piece. Stretching and rotating affect the whole run. Each section has its own translated collision shapes. Changing the count recentres the run. The older Repeat selection command remains available for independent copies.
- **88 quest pickups and 9 arcade cabinets** gained uniform resizing. Quest reward reach and visual motion can be adjusted. A stationary reward still works. Cabinet interaction positions follow cabinet depth. **60 quest gates** gained clue modes, approach distance and opening time. Event-driven requirements still work at a distance.
- The Crosswalk Street deck fits between the kerbs. Lobby Front columns end at the lintel. Thunder Maul trim and key teeth have separated surfaces. The Ghost Sheet chest now supports its rounded top. Empress Kirigami's tail keeps its spacing during a pause or bite.
- Across 6,420 registered definitions, 1,029 changed authoring records. Using the same audit as Build 18, 2,069 flagged records fell to **1,843** (1,481 shown and 362 hidden). A keyword match is a review question, including some incidental matches. A control passing this check does not establish usability.
- Rebuilt the 150 previously flagged pieces in 555 scale cases. Three cleared, 147 remain flagged. The four exact coplanar warnings in this set cleared. Crossing, close surfaces, collision, walkability, texture and triangle warnings still require inspection. Of 97 newly scalable pieces tested at 291 sizes, one added a walkability warning at maximum scale. The Crampon Charm Shrine grants a climbing ability and does not itself need to be climbed. The reward worked from the ground in the proximity check. This leaves **148** tracked warnings across the two sets.
- The source archive contains the change list, remaining scale findings, test logs and timings under docs/qa/release/streaming. The full editor audit is docs/editing-review.csv.

### Checks and balancing

- Four automated campaign runs from fresh saves reached credits and 100% of their scripted routes. School covered 12, Buttonwood 23, Gauntlet 66 and Unboxing 230. These are 331 scripted routes across four campaigns. Other collections and manual playthroughs remain open.
- Tested 3,488 terrain layouts for section offsets, collider counts and bounds, plus 194 scaled cabinet and reward cases. The isolated placement smoke test loaded 6,420 definitions for four ticks each. These checks do not cover every gameplay state, every contact surface or every extreme combination of options.
- The battle suite passed 1,379 checks including 1,000 deterministic replays. Difficulty steps measured 68.7%, 68.0% and 63.3% wins for the stronger AI, in the intended 60–70% range. An exploratory 5,100 paired move comparisons flagged Eclipse, Tag Out, Eye of the Storm and Hat Trick for follow-up. With a fresh seed and 800 pairs each the differences were −0.38, −1.13, +0.88 and +0.75 percentage points respectively. That evidence did not warrant changing their strength. Human balance and game feel remain open.
- The 10-island test loaded 9 of 90 regions at spawn and exercised prefetch, eviction, teleport, camera turn, distant collision retention, removal, re-entry, restart and disposal. In an offline 800 × 600 Chromium WebGL comparison of 10,143 pieces, 245 of 352 regions were resident. Largest per-channel difference from individually rendered terrain was 2/255. Draw calls fell from 4,581 to 279, while submitted triangles rose from 728,572 to 900,472 because a batch can straddle the view edge. This compares batching plus streaming against individual meshes. It does not isolate streaming speed.

- Sampled all 595 visible enemy definitions twice, first on foot and then starting in a kart. Across 67,004 body probes there were no invalid bounds or simulation errors. Four definitions in each run had a visual gap over 3 cm with body contact disabled. The test cannot certify every attack, invulnerability window or projectile.
- Verified a rotated, stretched stair run 800 m from the player before and after a camera cut, including floor positions, gaps, kart grip and share-code settings in all three scenery modes.
- Chromium UI checks covered 6,009 inspector panels, 50 menu and controls cases, 48 layout cases and 56 HUD checks. Also tested guide visibility, music button spacing, area travel and the frame meter. The HUD layout run used reduced 3D resolution with normal DOM sizes. Software WebGL timings are unsuitable for predicting frame rates on a Windows gaming GPU.

### Performance measurements

Each row reports simulation and scene preparation in milliseconds per frame, excluding GPU rendering. The first four use the same five-district route with 600 measured frames apiece in alternating order. The dense festival soak covers 3,600 frames. The 150 × 150 map covers 600. Startup includes test harness loading and entity construction, and excludes the first render. A complete frame includes other costs.

| Scene | Parts | Setup ms | Median | p95 | p99 | Worst | Over 16.67 ms | Over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Districts, eager | 10661 | 1845 | 1.08 | 1.852 | 3.192 | 6.287 | 0 | 0 |
| Districts, streamed | 10661 | 1562 | 1.045 | 1.678 | 2.74 | 5.313 | 0 | 0 |
| Districts, streamed | 10661 | 1641 | 1.036 | 1.954 | 2.777 | 6.502 | 0 | 0 |
| Districts, eager | 10661 | 1373 | 1.036 | 1.812 | 4.018 | 164.431 | 1 | 1 |
| Dense festival | 10933 | 1331 | 2.392 | 3.693 | 5.413 | 155.427 | 9 | 2 |
| Large grid | 24001 | 2156 | 2.421 | 4.333 | 8.589 | 15.496 | 0 | 0 |
| Arcade | 79 | — | 0.5689 | 0.8124 | 1.1401 | 106.4779 | 2 | — |

The five-district tests retained 76 of 380 streamed regions for this route. Their 99th-percentile CPU time was 2.74–2.78 ms against 3.19–4.02 ms eager. Median times were similar. On the continuous grid, 678 of 704 regions remained resident. Streaming is most useful when substantial parts of the map are distant and out of view. It cannot hide most of a single open vista.

The first dense festival pass had nine frames over 16.67 ms including two over 50 ms. The slowest spent 143.6 ms in simulation. Three repeat passes with Node garbage collection tracing enabled peaked at 11.87, 8.83 and 12.09 ms. The long stall did not recur under tracing, so its cause remains unconfirmed. The arcade route also had an isolated 106 ms frame. Neither the browser frame rate nor a hitch-free release is established. Keep the browser build for now and profile hardware rendering, entry and sudden turns on Windows Firefox before committing to a platform change.

## Build 18 • Garden encounters, contact checks and large worlds

**Playable development build.** Export important creations before moving to another file. Browser storage may differ between paths.

### Why the sample appeared half full

The old 600,000-triangle marker was advice about rendering cost. It did not limit how many triangles you could place. It also counted original geometry that the editor had hidden after batching. I reproduced a reading of 389,446 on the standard 104-piece Sunny Summit. After the fix I measured **264,814** before and after merging. Runtime meshes differ from editor previews. A separate headless runtime count gave 248,578. The five flower patches alone contain 88,400 triangles because each patch has 25 rounded petals, five centres and five leaves.

Click the editor budget gauge. The new bar shows the approximate fraction of this area's geometry in the camera's viewing volume. A completely full green bar can simply mean that the camera sees the entire area. The estimate counts a whole piece if its bounds intersect the view, including geometry behind other objects. The panel lists expensive types by total contribution as well as the biggest individual models. Parts, movers and other limits on the panel are advisory. Browser storage still has a real quota.

**Settings → Display** has two optional tools. Both start off.

- **Frame meter** shows the actual interval between frames, including slow frames beyond the simulation time cap. Each one-second sample reports FPS, the 95th percentile and the slowest interval, along with recent WebGL draw and triangle counts. Read the time while actually playing. A 60 FPS target allows about 16.7 ms, 30 FPS about 33.3 ms. Compare an empty view, a busy view and a fast ride through the same area. Resolution and shadow quality are useful diagnostic switches. No quality reduction is forced.
- **Enemy contact guide** outlines nearby active body cylinders in orange and the player's body and kart in mint. It displays up to 96 bodies within 45 m, including the player. It omits custom attack areas, projectiles and independent moving components. A ring shows where contact is tested, not whether contact is currently harmful.

### Building a large game

Keep the browser build as the main target for now. A desktop wrapper using the same engine would still have to update actors, construct meshes and submit the same scene. Native packaging could help distribution or storage. A change of renderer or engine would be a much larger project. This build can handle large test districts. Seamless travel through a dense open world at a stable frame rate on the target PC remains unproven.

Use broad terrain pieces and put interiors, caves and separate districts behind **Areas & travel** gateways. Test long sight lines, weather, large animated crowds and high-speed traversal early. Geometry density, unique materials, transparency, shadows, device memory and active scripts all matter. The current area is still constructed as a unit. The current batching and distance controls do not stream a continuous region from disk. The next major scaling work is incremental preparation of nearby regions, with a separate persistent simulation for quest state and remote logic.

### Garden gameplay

- Garden Sprinkler now checks the same curved tube segments that draw the water. The old angle was 90 degrees off. The new check includes height, orientation and kart bodies. Raising the arc lets a player duck under it. Negative RPM reverses the sweep. Watering crops still covers the whole circle by design.
- Leafcutter Column carries riders on a one-way leaf with narrower ends and an exposed lead ant. Front contact pinches, stomping stops the march and pounding defeats the column. The halt duration is editable. Model changes include moving legs, feelers, supports and leaf veins. Automated checks rode the moving leaf, halted it, resumed and defeated it.
- Snoozecap raises cream spikes above the cap and keeps them spread out during the warning. Its upper contact boundary changes with the attack state. Hedgeroll no longer reads a cached world-scale vector as a rolling distance.
- Queen Bumblemum's summoned workers were drawn at a different size than their body and attacked using an immediate 1.6 m proximity check. They now have striped bodies and flapping wings. The lunge moves before damage is decided by contact. Guards, lancers, ground attacks and grapplers received separate contact fixes. Both kart implementations check actual vertical and radial overlap before ramming. A falling driver no longer gets an automatic foot stomp from their seated height.
- Plummet Sloth and Pterodrift had their editor preview height added twice in play. They now use the underlying animated rigs at the gameplay position. The sloth and Falling Chandelier test descending contact through the landing step. A missing bounce helper discovered during the kart test is now available to ordinary enemies too.
- Pickups support new foot, kart and pound conditions, an unlock channel, collection range, an independent float speed and signal actions. 198 clockwork enemies have a direct damage multiplier and a defeat channel. 109 of these have an extra attack restriction selector where an accepted-hit selector was absent. Native structural protections remain, and independently spawned projectiles keep their own damage.

### Test evidence and open work

The source includes docs/qa/release/garden with logs and the complete per-piece review tables. These are automated checks at several points in the development pass. They do not certify the entire game.

- **Editing** — The historical audit ran against all 6,420 definitions. Of 2,145 prior flags, 76 cleared, 240 changed controls but remain flagged, and 1,829 have unchanged registered controls. The 2,069 remaining entries include 362 hidden definitions and 212 possible substring-only matches. For example, the word “arrow” can trigger the arrangement check for “row”. They remain in the raw queue. The review table gives the evidence and suggested checks for each entry.
- **Resizing** — 587 builds covered the original 160 warnings without a build failure. Ten warnings cleared, leaving 150 flagged definitions. Cloud and Disc Platform geometry was adjusted. Small overlapping details on several gear models use separate depth layers. Four definitions still had exact coplanar warnings. Intersecting faces, high triangle counts and traversal regressions require individual review.
- **Enemies** — Two six-second sampling passes covered 595 visible enemy definitions, starting on foot and with a racing kart. Some enemies disappear or force a dismount. The second run mounted all 595 and exposed the grappler exception. A focused rerun passed. The body samples check for invalid dimensions and compare visible mesh bounds. They cannot establish that every contact is fair. The remaining bounds warnings include anchor-based Sparklet Swarm, Candle Procession, Falling Chandelier, Sticky-Note Flapper and the translucent Shade. Walking and kart tests for workers and pickup restrictions use actual world contact dispatch. Longer boss phases, every equipment interaction and custom attack geometry still need individual play review.
- **Collection and balancing** — Scripted full collections passed at 100% for School (12 routes), Buttonwood (23), Gauntlet (66) and Unboxing (230). The Unboxing driver initially hung from a ledge in the first garden. It now presses Jump when hanging below a higher destination. No completion criteria changed. Battle simulation passed 1,379 checks. Win rates between successive AI tiers were 68.7%, 68.0% and 63.3%. These results do not replace human difficulty testing.
- **Rendering** — Hidden spinning pickups are omitted from the GPU draw count while their logical IDs remain stable. Across seven positions in a 2,500-coin district, the count for pickup geometry fell from 3,570,000 to 581,604 triangles summed across those views. This 83.7% reduction applies to the pickup layer alone. The separate 10,047-piece Chromium image comparison passed. Batching cut the tested draw count from 4,581 to 197 while increasing submitted triangles from 728,572 to 975,992. That tradeoff is one reason the old single triangle threshold was a poor capacity indicator.
- **Interface** — The property inspector sweep examined 6,009 panels with no detected overflow. Automated Chromium checks passed 50 menu cases, 56 HUD cases and 48 other layout checks. On the final offline page the sample count stayed fixed across merging, the in-view estimate changed with the camera, the body outlines appeared in play and both diagnostics switched off cleanly. The frame-meter UI test deliberately manipulates its sample window and uses software rendering. Its reading is not a performance benchmark.

### Frame timing and release status

The table reports simulation and scene graph preparation in milliseconds. These headless tests exclude GPU work and the initial construction pause. The CPU profile showed work in transform updates, simulation substeps, pickup animation and moving hazards. No single cause for all the long frames was established.

| Test | Frames | Median | 95th percentile | 99th percentile | Worst | Over 16.67 ms | Over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,933 parts, run 1 | 3600 | 2.792 | 4.423 | 6.833 | 194.995 | 15 | 7 |
| 10,933 parts, run 2 | 3600 | 2.731 | 4.528 | 6.391 | 78.033 | 8 | 4 |
| 10,933 parts, run 4 | 3600 | 2.535 | 4.262 | 5.922 | 50.842 | 1 | 1 |
| 10,933 parts, run 5 | 3600 | 2.393 | 3.806 | 5.215 | 13.278 | 0 | 0 |
| 24,001 parts, run 3 | 600 | 2.111 | 3.938 | 5.567 | 10.431 | 0 | 0 |

The four 10,933-piece tests recorded 24 frames over 16.67 ms and 12 over 50 ms in 14,400 frames. Timing varied between runs and the long stalls remain a regression risk. Build 17 had six over 16.67 ms and none over 50 ms in 7,200 frames. The short 24,001-piece grid is mostly repeated blocks and coins. This is not evidence that the same number of complex, independently animated objects will run smoothly. The Arcade shelf test recorded 0.54 ms median and 4.58 ms maximum without GPU rendering.

Reproduce with node dev/qa/large_world.mjs 100 --mixed --festival --soak --pauses and node dev/qa/large_world.mjs 150 --mixed --pauses. See dev/qa/submission18.mjs for the pickup draw-count comparison, dev/qa/garden18.mjs for the gameplay regression cases and dev/qa/enemy_states.mjs for the sampled encounter audit. Pass an output filename to the latter. Set KART_FIRST=1 for the kart run.

**Open before release** — Remaining piece-level design reviews, resizing and contact fixes, sustained on-device browser performance, primary Firefox/Windows 11 checks, full human playthroughs, balance and accessibility review, longer and rarer attack states, and a final repeat of all tests against a frozen release candidate. The four scripted runs were made during development, before final decorative changes. Earlier build sections are historical.

## Build 17 • Between and within levels

**Playable development build.** The catalogue and cross-browser release review remain open. The older sections below describe earlier versions.

### Make a round trip in the editor

1. Open a level with a Start and solid ground. In **Level Settings → Areas & travel**, click **Manage areas…** or the current area name.
2. Choose **+ Interior**. Name the new area, pick a backdrop colour and leave the original area marked ★. Interior mode hides the outdoor sky and scenery. Build walls, a roof and any windows yourself.
3. Under **Quick round trip** choose the original area and press **Add linked pads** once. This places a visible Departure Pad and a named Entrance near each Start. Apply the changes. Check the ground and headroom in both places, then move the pads and entrances wherever you like. Their links survive area renaming.
4. Play tests the open area. Stand on a pad for three quarters of a second. The curtain separates two loaded scenes. Walk to the other pad to return. The game starts at ★ when you enter this level from the game map. Editing areas is undoable and leaving the playtest returns to the editor document.
5. To make your own connections, look in **Logic**. A Travel Zone fires on entry or after a delay. A Departure Pad requires standing on the ground. A Crossing Gate tests passage through its centre plane in one or both directions. A Signal Portal listens for an off-to-on transition anywhere. Pick a destination and optionally a named Entrance. Manually placed gateways are hidden by default. Enable Show in play for visible markers. The arrival guard normally requires leaving a zone before using it again.
6. Doors, Toy Box Portals, Teleporter Pads and Warp Tubes can also point to areas. Existing local teleport pairs are still supported. The travel panel lists routes and warns about missing Starts, unreachable areas and ambiguous or missing named arrivals. It cannot tell whether the player can physically reach a gate or stand safely at an exit.

### Decide what travels

In the game's title designer open **Saves & options → Travel & progress…**. Set defaults here, then use **Level memory** and **Area overrides** in the level editor for exceptions. Use a save slot for progress between sessions. Standalone editor playtests keep travel memory only during the test. Keep a backup of older levels and save files.

- **Adventure** shares player progress across the game, keeps elapsed time per level and remembers changes to each area. **Separate levels** isolates player progress by level. **Fresh starts** resets these choices on entry. **Use defaults** removes this layer of overrides. Without a game policy, new multi-area levels share the player within the level and keep local changes per area.
- Set health, pocket items, timer, gear, magic, companions, RPG progression, pets and battles, home, and story flags individually. For example, share pets and home across the game, keep keys and coins per level, and reset hearts in a practice room. The destination must read the same shared record.
- Remember switches and channel values, one-shot events and variables, collected pickups and defeated enemies per area, or reset each group. The piece inspector's **On return** setting can override local defaults. Remember state supports visibility, loose prop poses and supported devices. A shared channel can still affect a fresh piece. Use separate channels to isolate devices.
- Campaign stars, completion and explicit persistent collectible IDs keep their own rules. Travel saves selected state, not a suspended simulation. Moving platforms, shield rings, projectiles, animation phases and other transient effects can restart. A standalone trip between unrelated saved levels is not a game save slot.

### Catalogue changes

- 415 enemy definitions gained attack filters and optional shield rings. Choose attacks from above, ground pounds, spins or explosions. Accepted attacks remove one ring at a time with a short cooldown. The last ring can turn on a channel. Subsequent hits reach the normal enemy defences. Star power bypasses this extra guard. Existing levels default to the original behaviour.
- 814 registered pickups were checked for collection controls, including 190 additions. More architecture and mechanisms support resizing. Enlarged Grand Staircases and Pancake Stack Steps subdivide their rises. Disable automatic steps on pancakes to keep the authored count. Switches have an open indicator ring. Changes to warp and trampoline details, attic boards and rising lava address overlapping surfaces and contact mismatches.
- The source includes docs/editing-review.csv and docs/qa/release/journeys/ with per-piece deltas, resize results, automated routes, UI checks and timing logs.

### Verification and limits

- Automated full collection runs on this development pass reached 100% in School (12 routes), Buttonwood (23), Gauntlet (66) and Unboxing (230). These were scripted playthroughs before final detail edits. Battle tests passed 1,379 assertions. AI win rates against the preceding rank were 68.7%, 68.0% and 63.3%. This checks the ladder and determinism. Human difficulty and game feel still need review.
- Area tests covered named travel, a slot reload, health, a real starter, RPG experience, a weapon, a stored home layout, pickups, enemies, switches and event state. The offline browser test exercised linked pad creation, policy changes, undo and redo, a hidden zone, the loading transition, sky and health restoration, and editor isolation. The home test used a layout record. It did not furnish a house through the full UI.
- Chromium automation passed 50 menu checks, 56 HUD checks, 48 layout checks and a 6,009-panel inspector scan. These are geometry and behaviour checks. They cannot certify every menu state, unusual scaling, readability or flickering on hardware. Firefox on Windows 11 remains unverified.
- Of 2,482 earlier editing flags, 338 cleared, 108 changed but remain flagged and 2,036 still have the same audited controls. The new Crossing Gate also got a spacing question because the audit matches the letters “row” in “arrow”. The raw queue is 2,145, including 362 hidden definitions. Flags are design questions, not confirmed defects. Each one needs a decision about relevance and actual gameplay.
- The original 155 resize cases built 574 variants with no build failures. Five cleared and 150 retain findings. An additional 244 types built 746 variants with 10 findings by type. Inspect near and crossing surfaces, collision and walkability before sign-off. These are sampled scales and automated warnings.
- Scene updates skip redundant rigid transforms. In two 3,600-frame runs with 10,933 pieces the simulation plus scene preparation medians were 2.36 and 2.22 ms, with 6 frames over 16.67 ms and none over 50 ms. A 24,001-piece run over 600 frames peaked at 9.72 ms. Initial builds took 1.28–2.12 s. Run node dev/qa/large_world.mjs 100 --mixed --festival --soak or use 150 --mixed for the larger scenario. These measurements exclude GPU drawing. Browser frame pacing, loading pauses and large-level stutters remain release risks.
- The full catalogue still needs individual mechanical and visual play review. Remaining release work includes human collection playthroughs, more difficulty tuning, save migration and gateway combinations, Firefox and hardware rendering checks and a final repeat of the suite on a frozen build.

## Build 16 • Repeat Selection, playable surfaces and contact rules

**Playable development build.** The remaining design and release work is tracked below. Older build sections are historical.

### Try it

- Select a piece or group and choose **Repeat selection…**. Try a rising ring of floating islands, a staggered jump course or a curved row of lights. Line, grid, ring, arc, wave and zigzag layouts support 2–512 positions including the original. The preview plots centres in plan view. For selections over 128 pieces it plots the first piece only. The copies are ordinary pieces you can edit independently. Undo removes the whole addition. Piece limits still apply.
- Select **Grass Block** and set **Surface** to **moving belt**. Rotate it or reverse the speed. Switch to **spring** and tune the launch. Try it on foot, in the original Go-Kart and in the race kart. You can also change kart grip, allow landings from above or make scenery passable. The race track system continues to control authored roads. The original Go-Kart now has acceleration, steering and hop controls.
- Make Prickle a springboard or an armoured enemy. Set the rebound or contact damage. A stompable placement delivers a spin hit, so existing resistances still matter. Harmless contact leaves separate attacks and projectiles active. Use the starting distance and delay to stage waves. Tempo changes local updates, while signal, music and global clocks keep their own time.
- Put a gem above the belt and require a spin to collect it. Set its value and connect the collection signal to a door. Use display-only copies for decoration. Display-only shards are excluded from the shard goal. Pickups can also require airborne or grounded contact. Rotation and floating motion are independent.
- Try different colour washes on scenery, furniture and equipment. Adjust mass, gravity, rebound and carrying on supported props, or change mount and vehicle handling. Changes apply to individual placements. The catalogue contains 3,281 colour wash controls, 1,750 terrain surface controls, 1,153 local tempo controls, 415 body contact controls and 624 pickup rule controls. Counts overlap.
- For individual pets open **Items → World Pet → Species**. Click the species name for all 180 pets, search and filter, then place the selected pet directly in the level.

### Catalogue evidence

| Check | Result |
|---|---|
| Editing audit | All 6,416 records rescanned. Of the original 3,817 flagged records, 2,777 gained a setting or scaling change. The same rules still flag 2,482. |
| Original resize queue | 214 pieces, 806 builds, zero construction errors. 86 now clear this scan and 128 retain warnings. |
| Expanded scaling | 1,029 pieces, 3,087 builds, zero construction errors. 27 possible surface conflicts, no collider or walkability warnings in this group. |
| Actor dimensions | 595 enemy definitions built at two sizes. All uniform-scale actors with bodies doubled both dimensions after correcting Diggle's buried height. |
| Interaction checks | All 624 configurable pickups respected display-only mode and zero motion settings. Separate tests cover airborne, grounded and spin requirements, reward amounts and signals. |
| Course hazards | 48 patterns exercised across 97 worlds with 50,186 moving contact samples. |

Large automatic solid fits now cover 75 selected models above double size. Other changes include rebuilt rug bands, a recessed planting bed with separate rails, corrected salt flat elevation, solar panel seams aligned to the sloped surface, layered decals and improved pillar and spiral stair geometry. The scan looks for overlapping surfaces, heavy geometry, texture distortion, collision and walkability issues. A warning can be an intentional intersection. A clear scan does not establish visual quality during play.

The source archive contains the complete current audit in `docs/editing-review.csv`. In `docs/qa/release/workshop`, `review.csv` records each original question, what changed and what remains. `resize-review.csv` lists both scale queues. The original audit includes 362 hidden entries such as compatibility aliases. Shared controls can satisfy an automated question while a piece still needs design work. Manual signoff is separate.

### Progression and balance

School (12 routes), Buttonwood (23), Gauntlet (66) and Unboxing (230) reached credits and 100% collection from new files. These automated runs use simulated inputs and some game commands. A separate School run passed 30 simulated minutes. Isolated worlds loaded all 6,416 definitions without reported dependencies or startup errors. Each isolation run covers only the opening frames.

The battle engine passed 1,379 checks including 1,000 deterministic replays. A paired comparison of 51 moves used 400 matched lineups per move, followed by 2,000 each on four outliers. Last Laugh showed a 4.4 percentage point advantage. The AI now weighs the cost of attacking into an active Last Laugh, including during recharge and sleep. The same test still measured +4.3 points. This comparison is against a random legal replacement in the same role. It leaves long-term competitive balance open.

### Interface and browser checks

- A Chromium sweep measured 284,281 controls and text regions across 6,005 visible default property panels at 1024 × 700 with placeholder thumbnails. It found no unexpected overflow or panel errors. An additional final-file check covered the six latest item and kart panels. Intentional ellipses, including the long boss title, are allowed. Expanded menus, translations and every non-default combination have not been inspected.
- The offline ring placement, undo and redo test passed. The menu and controls sweep passed 50 checks. The HUD repeat passed 56 checks at 1280 × 720 and 1024 × 640. An earlier run failed to measure the transient move badge at 1280 × 720. Both runs are included. Software rendering at reduced resolution checks layout only.
- A WebGL comparison on 10,047 pieces recorded 4,581 draw calls without grouping and 197 with grouping. Maximum channel difference was 2 out of 255. Grouping submitted more triangles in this view (975,992 versus 728,572). This comparison covers one viewpoint.

### Large levels

The engine now skips redundant pose updates on festival obstacles, avoids unnecessary distance calculations and pickup transforms, and reuses work in collision and rendering paths. Timings below measure simulation and scene preparation without GPU drawing. A development trace recorded a 50.46 ms frame with no detected garbage collection during that frame. The cause remains open.

| Final route | Median | 95th percentile | Slowest | Frames over 16.67 ms |
|---|---:|---:|---:|---:|
| 10,933 pieces including moving hazards, 3,600 frames | 2.79 ms | 4.47 ms | 139.07 ms | 19 |
| Repeat | 2.70 ms | 4.56 ms | 66.80 ms | 7 |
| 24,001 pieces with coins, 600 frames | 2.35 ms | 3.86 ms | 10.46 ms | 0 |

Building the worlds took 1.55–2.41 seconds. There is no demonstrated overall speedup against Build 15. The worst frames in the moving-hazard runs warrant further investigation. A separate CPU profile recorded a 67.69 ms frame. Long samples occurred in several paths, including the entity grid. No single cause is confirmed.

### Before release

- Resolve or individually verify the 128 earlier scale warnings and 27 additional surface warnings, including moving viewpoints, extreme proportions, and foot, rider and kart contact.
- Review the 2,482 remaining authoring flags, then playtest the pieces whose shared settings cleared an automated question. Verify moving parts, combinations and old levels. Complete individual visual and gameplay reviews throughout the catalogue.
- Recheck battle trades, course difficulty and campaign progression with human players. Test cold starts, saving, importing and audio changes. Repeat long sessions on Windows 11 Firefox and Chromium with physical graphics hardware, including the arcade and fast camera motion. Investigate frame stalls before release.

## Build 15 • Pet catalogue, editable obstacles and Unboxing

**Playable development build.** All four collection campaigns passed automated runs. Manual gameplay, visual and device testing remain open.

### Try these in the editor

- In **Items → World Pet**, click the pet name beside **Species**. Search all 180 pets by name, number or role, or filter by type. Place one to watch Lad without starting a battle. **Legend Ring** places a specific battle encounter. **Starter Pedestals** lets you choose three candidates. Both share the new picker.
- **Three Cracks** resizes by diameter and takes 1–12 landings. Choose whether ground pounds break it instantly and whether it repairs itself. Round parts keep a circular footprint. **Secret Wall** and **Cracked Floor** can show a branching crack, a subtle hint or no crack. The floor emblem can be hidden independently.
- **Storybook Steps** supports 2–32 books with five layouts, spacing, rise, number of open pages, reverse direction and page turns on jump or departure. Unzip the Sky, Concertina Keys and Shy Lilies share the layout controls. Check your jumps after changing the spacing.
- **Beam Gate** supports a height of 1–32 m on all eight patterns. The posts, moving beams, editor bounds and kart contacts use the same height. Other changes include wind direction and gust timing, slingshot lift, rail takeoff speeds and spinner turn angles, colours and easing.
- Furniture can use automatic collision, a full box, a one-way top or no collision. Large climbs have adjustable step or tier settings. Stretched spinning discs use an elliptical footprint.

### Collection runs

| Campaign | Routes | Completion |
|---|---:|---:|
| School | 12 | 100% |
| Buttonwood | 23 | 100% |
| Gauntlet | 66 | 100% |
| Unboxing | 230 | 100% |

Unboxing reached credits with 170 stars and all 235 tracked pickups. These tests use simulated controls and some game commands, including puzzle actions. They verify progress and collection from fresh saves. They do not measure how intuitive or enjoyable each challenge feels.

Lad's spin can hit the train strongbox, Yodel Bells and Crystal Switches. The Moonlight puzzle now sends the correct signal after two mirror turns. The collection report excludes internal save markers. No reward was granted by modifying the save to satisfy the test.

### Performance and balancing

Spatial queries reuse unchanged cell memberships and fixed hazards avoid redundant work. These are CPU measurements of world simulation and scene updates with no GPU drawing.

| Test | Median | 95th percentile | Slowest | Frames over 16.67 ms |
|---|---:|---:|---:|---:|
| 10,933 pieces, 3,600 frames | 2.54 ms | 3.84 ms | 36.45 ms | 2 |
| Same route, second run | 3.01 ms | 6.33 ms | 16.08 ms | 0 |
| 24,001 pieces, 600 frames | 1.96 ms | 3.74 ms | 45.54 ms | 2 |

Initial construction took about 1.2–2.2 seconds. Dense scenes with different parts or a different renderer can behave differently. Keep GPU profiling and cold-load stalls open.

The battle engine passed 1,379 assertions including 1,000 deterministic replays. Successive AI tiers won 68.7%, 68.0% and 63.3% against the previous tier, within the 60–70% target. A 51-move comparison flagged Eclipse and Tag Out in a small sample. Neither deficit reproduced over 1,500 fresh paired trials per move, so their stats stayed unchanged.

### Release checks and remaining work

- All 6,416 definitions loaded independently with no reported missing kit dependencies. The offline Chromium layout test measured 220,563 elements in 6,005 default property panels at 1024 × 700. It ignores intentional ellipses, uses placeholder thumbnails and does not exercise every settings combination. The separate frontend test passed 48 checks across three widths.
- The editor audit covers every registered definition in docs/editing-review.csv. The 3,817 flagged rows are questions to investigate. Review each piece for dimensions, appearance, action triggers, timing, reset, resizing, riders, interactions and save compatibility. Evaluate the remaining unflagged pieces for distinctive gameplay and visual quality as well.
- The 418-piece resize retest built 1,516 variants without a construction failure. It still flagged 214 pieces. The other 204 had no warnings in these cases. The retest includes more accurate sampling of small slopes and long staircases, so the change in count combines test corrections with game improvements. See docs/qa/release/freedom/resize-review.md for every result.
- 5,352 kart contact probes checked live Beam Gate segments. Another test built 60 custom paths. Additional coverage is still needed for actual driving, moving obstacles, jumps, camera behaviour and extreme aspect ratios.
- The offline WebGL terrain comparison took 10,047 parts from 4,581 draw calls to 197. The largest channel difference was two levels in the tested frame. This single camera view is not a frame-rate measurement.
- Before release, test on Windows 11 Firefox, integrated graphics and real controllers. Inspect resizing and flicker in motion, evaluate handling and difficulty with players, compare long-session performance and test save upgrades. Review every screen with long names, keyboard focus, different window sizes and large text. Keep a separate copy of old saves.

### What the UI tests covered

The first pass missed photo mode on a quick change from arrow-key orbit to pause. A rerun waited for key release and the photo state, and all 50 keyboard, screen-layout and menu checks passed. Recheck rapid transitions on real hardware. The separate starter test passed the empty level, the sample, the lab and a vendor with no other supporting pieces. Battle command and move buttons fit at 800, 1024 and 1280 pixels wide.

A screenshot at 1024 × 640 showed a sticker notification overlapping the lower edge of a new-move card. The original overlap test ignored notifications. The layout now reserves room for the card at full size and for notification motion. The HUD suite now explicitly measures the gap. The pet picker also fits three rows of five previews at 1024 × 700.

All 56 HUD checks passed at the two test sizes combined. The screenshots use reduced WebGL resolution while retaining the full CSS viewport.

The following sections are historical records of earlier builds.

## Build 14 • Hazard surfaces and collection routes

**Status — playable development build.** School, Buttonwood and Gauntlet have complete automated collection runs. Unboxing reaches credits but still misses optional objectives. The catalogue and UI sweeps have open review items.

### What to try

- Enlarge **Zap Floor** along just one axis. Its arcs should stay narrow and spread across the plate. Its warning now pulses regularly before the damage window. The new spark animation passed four motion tests, including 64×64 and 1×48 floor footprints.
- Look along a **Checker** board at a low angle. The colours now occupy separate areas of the board. I also separated surfaces on moving platforms, mirrors, drums, lamps, stripes and other details. Maker note pins still default to off in Settings → Display.
- In **Unboxing**, return to the first world's halfpipe. A button and star previously sat inside the slope. They now sit on the lips. In the attic, jump onto the spring and steer towards the lid as it launches Lad. In Hull Breach Dash, a ground pound over an outside island can stop a low-gravity jump from carrying Lad past the pickup.
- Try holding Jump through a brief frame hitch. Releasing the key or dying should cancel stale input. When paused, the game reuses the scene image between refreshes. Photo mode keeps updating.

### Test results

| Collection run | Result |
|---|---|
| School | 100% in 12 routes |
| Buttonwood | 100% in 23 routes |
| Gauntlet | 100% in 66 routes including return trips |
| Unboxing | 86.7% in 199 routes. 141 of 170 stars and 215 of 235 tracked items |

These are automated runs from new saves. The tests use movement and game actions, including some direct puzzle commands. Unboxing still needs 29 stars and 20 tracked items. Those counts overlap. The source archive lists the missed objectives in docs/qa/release/surfaces/ub7. A miss can reflect the route chosen by the bot.

**Graphics.** The default surface scan passed 6,415 builds after corrections to models and local adjustments on 961 definitions. It checks one kind of overlap between opaque surfaces. The separate timed hazard sweep passed 250 scaled builds. The larger quick sweep built 12,114 variations of 3,197 scalable pieces. It flagged 419 pieces, including 186 for collider drift, 92 for walkability and 80 for possible surface interference. Some categories overlap, and some surface warnings already have a rendering fix. Zap Floor passed a separate retest after its repair. The other 418 entries need review. See docs/qa/release/surfaces/scale-review.md. Fixed-size hazards keep their usual editor restrictions.

**Interface.** In Chromium, 50 menu and control checks and 48 front-end layout checks passed. The editor measured 217,843 elements in 6,004 default panels at 1024 × 700 with placeholder thumbnails. After label and heading fixes it found no unintentional text overflow by its criteria. Intentional ellipses remain, including on long boss names. The first full-resolution HUD run passed 51 of 54 checks. With checks synchronized to redraws and a reduced WebGL backing resolution, 54 of 54 passed. The level-clear keys also passed six separate full-resolution checks. Repeat all HUD tests at full resolution on Windows. Conditional settings, translations, input devices and every screen combination still need review.

### Large levels

I reduced repeated transform work on rigid hazard parts and removed a full terrain scan from hazard targeting. These measurements cover CPU simulation and scene preparation. They exclude GPU rendering, audio, input latency and loading. The measurements come from the same scripted movement pattern in each pair.

| 10,933 pieces including 272 hazards, 3,600 updates | Median | 95th percentile | Worst | Over 50 ms |
|---|---:|---:|---:|---:|
| Previous build, second run | 5.32 ms | 10.75 ms | 60.45 ms | 2 |
| Build 14, first run | 3.25 ms | 5.18 ms | 110.90 ms | 4 |
| Build 14, second run | 3.41 ms | 5.57 ms | 17.23 ms | 0 |

The common case improved, but brief freezes remain possible. A separate run with CPU profiling enabled had nine updates above 50 ms and a 344 ms maximum. The slow updates did not recur at consistent positions between runs. Their cause remains open.

A separate 24,001-piece mixed scene had a 2.42 ms median and 9.93 ms maximum across 600 updates. Its initial world build took 2.49 seconds. A WebGL comparison of one view of 10,047 pieces reduced draw calls from 4,581 to 197 with a maximum pixel channel difference of 2 out of 255. Test real frame delivery, level loading and rapid camera turns on Windows 11 Firefox before release.

### Remaining release work

1. Review the scale queue in motion and test the flagged collisions with Lad and vehicles. Check readability and play feel for individual pieces. Automated checks cannot tell whether a move feels distinct or a challenge is enjoyable.
2. Complete the remaining Unboxing routes and verify each through player input. Retest the other campaigns after gameplay changes.
3. Trace the intermittent long updates on desktop hardware and check large-level loading.
4. Finish the full screen, state, keyboard, controller, language and browser checklist below. The following Build 13 notes preserve the feature guide and earlier test results. Use Build 14 results above for current status.

## Build 13 • Playhouse

### Where to start

- **Settings → Display → Maker note pins** shows the yellow editor annotations during play. The default is off. This setting leaves readable signs, dialogue and interactions alone.
- **Hazards** has 100 choices. The 48 earlier timed variations now live under six pieces with eight patterns each. Existing levels keep their old pieces. The 38 additions include balancing saucers, a zipper bridge, an owl that listens for movement and a crab that serves a volley. Try them on foot at their supplied sizes. The field guide below lists their rules.
- **Level Settings → Music Room** has a separate row for the button and space for its help text. Try recording with a count-in, importing MIDI or exporting a stereo WAV. Use the Zone map to audition changes as you cross the level. The preview uses approximate footprints for static zones. Test actual fades and moving objects in play.
- **Costumes and equipment** now include 35 movement and pose updates. Try a sliding Raptor Hide pounce, the Knight's shield vault and the Mage's air rune. Bow and slingshot draw, rhythm attacks, spell combinations and weapon effects have new feedback. See the movement and timing guides below.
- **Pebble Belt Patrol** has a repair switch during the last stretch. Use it to restore the core and shield it for eight seconds. In your own level, configure the Guard Core repair signal for a single rescue per round.
- **Collectibles** now record shrine and shard pickups correctly. A short press of Interact during a render hitch can survive up to 1.2 seconds while the same interaction remains available. Focus changes and resets still clear input.

### What the tests establish

The isolated placement check ran 6,415 definitions. The hazard tests checked the 48 saved patterns, moving colliders on 18 structures and traversal of 20 reactive courses at 30, 60 and 144 updates per second. The suit smoke test covers 56 changes of costume and actions. Those checks leave individual animation, difficulty and enjoyment for playtesting.

The School and Buttonwood routes reached 100%. The full-collection tests still fail in Unboxing and Gauntlet. The route bots reached credits with 104 of 170 stars and 78 of 235 items in Unboxing, and 60 of 60 stars and 1,295 of 2,124 items in Gauntlet. A separate test placed Lad near pickups and activated some triggers directly. All 235 and 2,124 items recorded correctly and stayed collected after re-entry. Reaching every one through normal play is still unverified.

### Interface and input

The starter picker opened with E in empty, sample and lab levels. Cancelling, reopening, choosing a pet and walking with it passed. The battle action buttons and move choices fit at 800, 1024 and 1280 pixels wide. All 48 stuck-input scenarios passed.

A full-size software WebGL menu run passed 39 of 50 checks. It exposed an offscreen sticker animation and duplicate mouse capture after a restart. Both were changed. A separate rendered offline restart check confirmed the selected mutator stayed active, the mouse was captured and Pause stayed closed. With 3D scene drawing disabled, all 50 menu and input checks passed, including resizing, photo controls, the arcade, long names and unavailable storage. Repeat the entire sweep with 3D rendering enabled. Some timed inputs were missed during very slow frames.

### Performance on the test machine

| Scene | Median CPU time before → after | 95th percentile before → after |
|---|---:|---:|
| 24,001 pieces | 3.85 → 2.54 ms | 6.92 → 4.90 ms |
| 10,933 pieces including 272 moving hazards | 8.99 → 5.40 ms | 13.72 → 7.88 ms |

These 600-step samples include simulation, transforms and scene preparation. Submitted mesh and triangle counts stayed the same. Two longer runs each had two stalls over 50 ms in 3,600 updates. GPU drawing, real browser frame pacing and Windows 11 Firefox still need testing. Keep a copy of your older saves.

## Final release checklist

Run this sweep again after the last content change. Record build, viewport, input device, page or state, result and a screenshot for each failure. Fix and rerun adjacent screens before signing off.

- [ ] Check every menu, screen, overlay, modal and tab at 800×600, 1024×640, 1280×720 and 1600×900, with browser zoom, long names and each supported language. Look for clipped text, incorrect glyphs, overlapping buttons, missing help, obscured focus and inaccessible scrolling. Check controller and keyboard navigation, pointer targets, back, cancel and reopening.
- [ ] Cover title, games, profiles, save slots, settings, controls, pause, photo, results, credits, errors, confirmation and empty states. This pass measured 48 front-end layouts, 127 front-end checks and 54 HUD checks in Chromium. The Music Room entry and pin toggle were checked separately.
- [ ] Cover every maker palette, piece property, help page, game and level setting, event editor, Music Room tab, import, export, sharing, validation and test-play transition.
- [ ] Cover inventory, shops, home, calendar, quests, NPCs, pets, all battle states, wardrobe, racing, sports, arcade, timed challenges, multiplayer and overlapping HUD elements. Test long lists, no funds, locked options and simultaneous notifications.
- [ ] Complete both remaining 100% routes using ordinary inputs. Check old saves and new saves across browsers. Play each item in context and review its controls, role, motion, silhouette and balance.
- [ ] Trace long play and rapid camera movement on a physical GPU in Windows 11 Firefox and Chromium. Include the arcade, dense hazards, simultaneous audio and large editor changes. Investigate individual long frames and repeat after fixes.

# Hazard field guide

## Six configurable pieces

Place the piece, select it and choose **Pattern**. Recheck timing and contact after switching patterns. Older levels retain their original placements.

- **Switchboard Tiles** — Checker Fever, Red Tide Tiles, Narrow Crossing, Catherine Spiral, Diagonal Slide, Plus & Corners, Popcorn Floor, Needle Threader.
- **Beam Gate** — Limbo Ladder, Clapping Gate, Sweep Scanner, Pinch Point, Pulse Toll, Knees & Nose, Split Decision, Crosshair Gate.
- **Clockwork Rotor** — Minute Hand, Three Wishes, High-Low Mixer, Windshield Wiper, Watchmaker’s Hiccup, Rewind Rotor, Carousel Swell, Clover Fan.
- **Marble Orbits** — Shuttle Marble, Figure Eight, Skipping Pearls, Halo Hoppers, Weaving Loom, Marble Junction, Ferris Twins, Petal Burst.
- **Jet Organ** — Boiler Row, Zipper Vents, Seed Fountain, Funnel Furnace, Odd & Even, Pipe Organ, Kickline, Vanishing Lane.
- **Skyfall Drums** — Falling Drums, Folding Fan, Slant Shower, Giant Footsteps, Clockfall, Lucky Gap, Hail Board, Chasing Echoes.

## Moving structures

- **Two Tons of Tea** — Stand on one saucer to raise the other. Jump across before the balance settles.
- **Unzip the Sky** — Touch a tooth to start unzipping the whole bridge. Race down the middle before the two halves pull apart.
- **Moon Ferris** — Ride a crescent over a pit. All four seats stay upright. Step off before yours drops below the rim.
- **Concertina Keys** — Landing on a key folds the next keys up into stairs. Pausing too long leaves a sheer wall ahead.
- **Toaster Panic** — Compress the spring for a high launch. Avoid landing on the toast while the light is red.
- **Runaway Bobbin** — Ride the reel across a gap. Spin on the spool to reverse it before the end stop kicks you off.
- **Shy Lilies** — Lilies hide underwater when you face them nearby. Back towards them or jump from further away.
- **Three Cracks** — An eggshell withstands two landings. On the third it cracks apart. Ground pounding breaks it immediately.
- **Storybook Steps** — Jump to turn the page. While airborne the next pair of paper steps unfolds and the previous pair folds away.
- **Dragon Parade** — Follow the bending spine from tail to head. The head sneezes fire at the end of each sway.
- **Birthday Escape** — A wax pillar melts underfoot. Spin to blow out the flame and stop the melt until the wick relights.
- **Bellows Bridge** — Pound the bellows to inflate a distant landing. Leap onto it before the air escapes.
- **Newton’s Cradle** — The end weights swing in alternation. Slip under the high weight, then wait in a pocket between arcs.
- **Magnifying Glass** — A sunlight spot follows you, then focuses into a burning patch. Lure it away from the exit.
- **Kite String** — A kite climbs on the wind. Land on it to make it dive across the gap. Jump off to let it climb back.
- **Parcel Sorter** — Watch the destination flag. Step on a parcel to be tossed up the matching chute. The wrong chute leads off course.
- **Crocodile Smile** — Use the lower jaw as a bridge. Touching a tooth starts a snap. Escape through the open sides.
- **Compass Rose** — A frozen compass points the wrong way. Spin to turn the wind a quarter turn. Jump into the gust to carry it over a gap.

## Reaction and timing challenges

- **Afterimage Alley** — A shadow replays your exact path, including jumps. Double back at a different height.
- **Looking Glass** — Your double moves across the silver seam at your height. Cross during a spin to shatter it.
- **Octopus Ink** — Each footstep leaves a puddle that turns hot. Leap to leave gaps for the return trip.
- **Billiard Shark** — A wind-up shark aims, locks, then charges in a straight line. Sidestep after the dots turn gold.
- **Snowball Derby** — A snowball swells as it chases you. Trick it into rolling into a corner to break it.
- **Volley Crab** — Spin into the pearl to return it and stun the crab. A missed shot comes back on the next serve.
- **Library Owl** — Soft steps keep the owl asleep. Running or landing hard wakes it. Stand still to calm it.
- **Stoplight Cinema** — Watch the projector. Move during green and freeze during red. Amber gives you time to brake.
- **Jump Loom** — Jumping switches the live half of the board. Weave between the two colours as you land.
- **Lighthouse Steps** — Memorise the four lit steps at the entrance. The path goes dark when you step onto it. Follow it in either direction.
- **Bass Drum** — Landing sends a shock wave out from your feet. Jump it or outrun it. Ground pound to silence the drum.
- **Porcupine Sky** — Keep a low profile under the sleeping spikes. A jump wakes the quills and lowers them for the next jump.
- **Teacup Maelstrom** — The whirlpool pulls inward. Steer wide or jump across the hot centre. Airborne travellers escape the current.
- **Rubber Slingshot** — A taut string flings you back the way you came. Jump the red cord or approach backwards for a boost.
- **Fuse Relay** — Step on the bomb pad and race to either mint socket before the fuse burns out. Leaving the board early sets it off.
- **Whistle Reeds** — A gust shakes the reeds before the wind hits. Crouch to anchor yourself or use a gust to cross the gap.
- **Pepper Pinball** — A ball rebounds from three bumpers. Spin to bat it in a new direction. The bumpers launch you too.
- **Eclipse Garden** — Shelter in the shadow of the travelling mushroom when the sun flashes. Follow the dark disc.
- **Honey Pot** — Sticky syrup slows each step and draws a swarm. Jump off to shake the bees before they surround you.
- **Diving Bell** — A bell traps you in a rising bubble. Spin to burst free before the bubble pops against its rim.

# Music Room

Open **Level Settings → Music Room → Open Music Room**. Your music travels with the level, including the offline edition and shared level codes.

## Paint a first tune

1. On Marimba, stamp C4, E4, G4 and A4 on beats 1, 2, 3 and 4 of the first bar. Click **Answer** to reverse those pitches into bar two. Press **Play** or P.
2. Add a kick on beats 1 and 3 and a snare on 2 and 4. Choose Vibraphone and drag horizontally for sustained notes. You can keep stamping while the loop plays.
3. Click a note to remove it. Right-drag to erase. Shift-click a note to select it, then change its velocity, delay or length. In the grid, arrows move focus, Space auditions, Enter stamps and Delete erases. Undo reverses one stroke.
4. Name your song. **Use in level** saves it, enables music and sets the level tempo. **Save only** keeps a new tune available for zones. Note the ID beside the title, for example `song:tune1`. Cancel discards changes. To start a second tune, reopen a saved one and choose **New tune**.

## Arrange and mix

Each letter is a two-bar pattern, initially in 4/4. **Link** repeats the same pattern, **Duplicate** copies it for independent editing, and **Blank** inserts an empty one. Select a letter to edit it. Playback loops the entire arrangement. Up to 32 clips share up to 26 patterns and 12 instrument lanes.

**Piano roll** shows semitones and sixteenth notes. Octave arrows scroll pitch, while the Octave number changes what the lane sounds like. Notes outside the visible range still play. Length is in sixteenths and delay is a percentage of one sixteenth. Tap record captures clicks on the pitch labels during playback. Select Tin drums to expose all eight percussion sounds.

Try **Remix a theme** to adapt a built-in melody with editable accompaniment. This replaces your working arrangement. Undo brings it back. Solo isolates lanes, Mute silences them, Pan moves them across stereo, and Filter softens high frequencies. **Play with** ties a layer to speed, danger, submersion or intensity. The editor auditions all unmuted layers together. Try the game to hear them respond.

## Score a place

Stretch a **Trigger Zone** around a doorway. In its Music properties enter a tune ID, a built-in ID such as `town`, or `silence`. Choose immediate, next beat or next bar, then set separate entry and return fades in seconds. A small exit margin prevents flicker. Leaving before a queued change cancels it.

For an extra drum part, assign its lane to Intensity and set Extra intensity in the zone to 1. With a running level clock, restrict the zone to dawn, day, dusk or night. In overlaps the higher priority wins, then the smaller volume. A boss or battle takes over temporarily. Afterward the live zone is evaluated again. A music rule can override the zone until another music action uses `auto`.

## Let the score run the level

Click a beat number above the notes or open **Markers & signals**. Name a marker, choose a step from 1 to 32 in 4/4 and optionally pulse one of the eight signal channels. Try a marker named `Bridge` on step 17 with channel A. Connect an A-controlled bridge or use a Music rule for the group `Bridge`. The marker fires at the start of the second bar every time its pattern plays. **Unlink** makes an independent copy of the notes, volume curves and markers for the selected repeat.

Only markers in the level theme drive gameplay. The clock keeps running when muted, and switching to a different theme in a zone leaves the level's timing alone. At the bottom of Music Room, choose whether to adopt your tune's tempo or fit it to the existing level. Adopting the new tempo also changes the timing of beat blocks.

## Sound design and responsive scoring

- In **Synth**, choose an oscillator and adjust attack, tail, vibrato and tuning. Your custom voice saves with its lane.
- In **Automation**, choose a step and set its level. A point at step 1 with 20% and another at step 17 with 100% make a crescendo. The engine interpolates the level when each note begins.
- In **Edit notes**, transpose, reverse, shift or align the current pattern to eighths. If a moved note falls outside the stamp rows, use **Find hidden notes**.
- In **Play with**, try a snare that joins on the last lap, a flute for first place or a harp when a pet travels with you. Other layers follow low health, day, night, rain, snow and the seasons. Open **Layer test** to simulate these inputs during preview.
- After saving a tune choose pet battle and boss themes in level settings. **Event music** plays the first bar of a chosen tune when a pet joins, a card duel is won, Lad finishes a race or dawn arrives.
- In a Trigger Zone, set **Layer fade distance** to 2 for a two-metre rise in the extra intensity. A **Music schedule** such as `winter friday 17-23 | rain` also checks the calendar and weather.

## Exchange music

In **Share**, export a Toybox song file and import it into another level. Import replaces the working draft and supports Undo. Save a new tune in the destination to get a local song ID. Use **Export MIDI** for other sequencers. The MIDI file includes notes, tempo, marker names and approximate instrument choices. Adaptive effects, custom waveforms and gameplay wiring need the Toybox file.

## Record a waltz

Choose **3/4** beside BPM before adding notes. One clip now holds 24 sixteenths across two bars. In **4/4** it holds 32. If an existing clip already uses steps 25–32, move those notes, markers and automation points before shortening it. Changing the meter applies to the whole arrangement. Tap **Count in** and then **Tap record** to hear a bar of clicks before recording begins. Tap the labelled keys on the left while the music plays.

**Note list** shows the entire instrument part in a selected clip, including notes outside the current octave and individual notes sharing a grid cell. Select one to hear it and edit its velocity, delay and length. **Echo** repeats the lane after three sixteenths. **Room** adds a short stereo reverberation. Each lane has its own send levels.

## Borrow a tune and line up a scene

Save a tune in one Game Board level. Open a second level and choose **Music Room → Song shelf**. Listen to a project tune, copy it, then save. The copy gets its own ID and travels with the destination when that level is shared separately. In the Game Board title designer you can choose the original project tune directly. Keep its source level in the project. The music will fall back to Meadow if that source disappears.

Saved level tunes also appear in the music rule and cutscene sound pickers. Choose **Snap to cue** on a sound event to move it to a named marker from the level theme. This calculates seconds from the beginning of the scene, assuming the music starts there too. Reapply after changing tempo or rearranging clips.

An interrupted edit can be recovered in the same browser tab when session storage is available. Reopen the same tune and choose **Recover** to make an independent draft. Explicitly cancelling or saving clears the temporary recovery data.

## Import MIDI and export audio

- Under **Share**, add the composer's credit. **Import MIDI** accepts beat-based Standard MIDI files, type 0 or 1, up to 8 MB. Review the instruments and conversion warnings. **Listen** previews the converted score before you decide whether to import a copy or replace the draft. Both choices support Undo.
- The first tempo and starting 3/4 or 4/4 meter apply throughout. Program changes can add lanes. Percussion uses channel 10. General MIDI patches are approximations. Controller changes, pitch bends and device-specific effects may sound different. Files exceeding the editor's lane, pattern, note or timing limits are rejected with an explanation. Use a shorter passage or fewer channels.
- **Export WAV** prints the whole arrangement or the selected clip in stereo, 16-bit PCM at 44.1 kHz. It uses the editor voices, effects, mute and solo choices. Enable **Layer test → Simulate gameplay** to print a specific blend. Turn off the three-second tail for an exact-length loop. The built-in game mixer, sound effects and marker signals stay out of the file.
- Use the Toybox song format for editable copies. MIDI and WAV do not retain game logic or the synthesizer settings.

## Place a sound in the level

1. Save a short melody with **Save only**. Note its ID, such as `song:tune2`. Place a **Trigger Zone** over a piano, a street musician or a shop counter.
2. Enter that ID under **Music • track ID**, enable **Local speaker** and set **Speaker volume**. The zone defines the range. The tune plays over the level music. Stretch the zone to hear it farther away. A round zone gives an even falloff. Built-in theme IDs play a simplified toy arrangement.
3. Walk past the instrument. Its sound moves from one ear to the other relative to the camera, with full level near the centre and silence at the edges. The listener must also be within the zone's height. A schedule or time setting can close the source. Combat, silence and a music override take precedence. At most four speakers play together, chosen by priority and then loudness.

## Walk the mix in Music Room

Open **Zone map** with at least one musical Trigger Zone in the level. Select a zone to centre the plan view. Nearby pieces appear as approximate footprints, theme areas in cyan and speakers in pink. Dashed lines show the layer fade band or half-volume region. Press **Listen here**, drag the yellow listener across the terrain or focus the map and use arrow keys for half-metre steps. Change **Y metres** to try a higher floor. The readout identifies the winning area, lower-priority overlaps, extra layer level, individual speaker levels and unrecognized IDs.

**Apply schedules** evaluates zones for the chosen date, time and weather, assuming unset save flags. The map previews static placements and starts transitions immediately so you can compare both sides of a boundary. Test in play for beat-queued changes, moving zones, save conditions and camera orientation. **Stop** ends the map audition without changing the level, firing rules or advancing the game clock.

# Costume movement guide

Each suit still has its Action move. The following tricks also depend on movement, timing and the terrain. Try them on a floor with a start and a suit pickup. Add a wall, a pond or soil for the surface-specific tricks. F8 in test play shows the jump and speed.

## Getting airborne

- **Mage** — Hold Jump through the apex. A rune appears under your boots and supports you for one second in total. Move sideways to line up a blink. Blinking spends your chance to hover.
- **Steamjack** — Run to build pressure on the dial. Use the air burst, then hold Jump on the way down to vent the boiler and cross a gap.
- **Nimbus** — On the way down, tap Jump again to catch yourself on a cloud. Each flight has three clouds. Land on real ground to refill.
- **Snowsmith** — Build a step, climb it and crouch until all three lights show. Jump to break the step and launch.
- **Thornvine** — Crouch on soil to root. Wait for the three buds and jump from a standstill to spring upwards.
- **Echo Bell** — Jump on the automatic chime. The three lights count down the final fraction of a second.
- **Ghost Sheet** — Stand still while the wisps grow. Jump straight up with a full charge. Hold Jump to drift down.
- **Pole-Vaulter** — After a running vault, hold Jump at the peak to tuck your knees and extend the flight.

## Managing momentum

- **Moonwalk** — Release the stick in midair to coast. Hold Jump with the stick centred for boot brakes.
- **Comet** — Run until the twin flames are full. Jump to carry extra speed into the air.
- **Skater** — Carve alternating turns without stopping to accelerate. Jump before the boost fades.
- **Circuit** — Touch a different wall in a wall run or slide to recharge a spent air dash.
- **Mainspring** — Wind and release. Jump early in the zoom for height or stay low for distance.
- **Acrobat** — Chain stomps, then jump within a quarter second of landing while moving. A longer chain adds more lift.
- **Penguin** — Jump from a fast belly slide for a low, quick skim.
- **Gullwing** — Glide within 1.8 metres of the water for extra speed and lift.
- **Pearl Diver** — Release Jump and Crouch underwater to steady your depth. Currents still move you.

## Defending and exploring

- **Marshal** — Stand still to steady the bola. After a fully prepared throw, jump within 0.44 seconds to spring backwards. The hat disappears after it absorbs a hit.
- **Knight** — Crouch to block a frontal hit. Jump while the shield glows to use a stored counter.
- **Goalkeeper** — Hold Action to set your gloves. Shuffle to aim, catch a shot, jump and release Action to throw over an opponent.
- **Lamplighter** — Crouch to brighten more dark floor, then hurry across while the light contracts.
- **Pocket** — Shrink and hold Jump on a wall slide to ease down a shaft.
- **Kaiju-ling** — Run continuously. Each six metres shakes nearby foes. Stop or leave the ground to break the rhythm.

## More movement tricks

- **Bumble** — Bank your dash into a honey wall to recharge it. Tap Jump against the wall to kick away.
- **Sproutling** — Stand still on one of your leaves to bud. Jump when the flower opens for a tall launch.
- **Raptor Hide** — Sprint then release the stick for a sliding turn. Jump during the skid to pounce forward.
- **Frond Glider** — Fold the frond by releasing Jump to dive. Reopen it at speed for a single swoop up.
- **Jelly** — Compress with Crouch. Jump at full squash to fire yourself sideways.
- **Hot Sauce** — Run to build heat. Stop and jump into your own updraft before the steam fades.
- **Crane Suit** — Let go of the stick to fold the wings into an air brake. Hold Jump to hover briefly.
- **Pop-Up Suit** — Run off the edge of a card to unfold a paper plane. Steer while you skim.
- **Sunmirror** — Stay still to align the mirror. Jump with the flash to stun nearby foes.
- **Dunecaller** — Run on sand to store a tailwind. Carry it into a long jump for extra range.
- **Gale Cape** — Glide in a tight circle to recover one tack before touching down.
- **Stormcaller** — A long fall stores thunder. Jump as you land to discharge it in a rising shock wave.

# Timing your attacks and pairing spells

## Watch the weapon

Draw the Bow or Slingshot. The two halves of the string now follow the arrow or pouch as it moves back. The hoop contracts and the tip flashes when the draw is complete. A fully stretched Slingshot grants two more wall bounces.

With a blade, tap again as the tip flashes to strengthen the next swing. The Wooden Sword sends a short shockwave if you time the final cut this way. Hold the Big Club or the Squeaky Mallet until it flashes, then release promptly. Within the first 120 milliseconds of full charge the club drives the target away and the mallet launches it high. Both can bat shots back.

With an instrument, the hoop keeps the level's beat even when the tempo changes. Play as it closes. Holding an instrument long enough to sustain a note also restores mana.

## Read a spell card

The seal on the back identifies the school. The small stamp below the art identifies the action. For example, the lightning flash is Tempest, and an arrow under it denotes a bolt. Hold Cast to see charge at the free hand. Cast while holding Attack to imbue the equipped weapon. Switching gear keeps the spell on the original weapon, and an existing elemental font resumes when those charges run out.

## Combine two schools

Cast two spells from matching schools within three seconds. Both must spend mana. A completed pair consumes the link, so the next paid cast starts a fresh one. A failed cast leaves the current link intact until it expires. When you collect a matching card the pickup message suggests an order. Try Ice Bolt followed by Gust, then reverse the order.

| First | Second | Result |
|---|---|---|
| Tide | Ember | Steam vent makes an updraft a short distance ahead for five seconds. |
| Ember | Tide | Cool spring forms a puddle and refunds up to eight mana. |
| Tempest | Rime | Sky steps forms three icy platforms in front of Lad for six seconds. |
| Rime | Tempest | Thunderclap pushes nearby light enemies out and up. |
| Clockwork | Grove | Second spring takes two seconds off Clockwork cooldowns. |
| Grove | Clockwork | Amber pause briefly stops nearby susceptible enemies. |
| Dusk | Dawn | Daybreak heals one heart and leaves a glowing patch. |
| Dawn | Dusk | Last light leaves shade and gives the next hit a two-second critical window. |

# Earlier builds

## Gameplay update • build 12

### Try a piece without rebuilding your level

Open the part information panel and choose **Try this part**. If you selected a placed copy, use **Try selected part** to carry over its settings and scale. A switch comes with a door, a warp has a destination, and a grid puzzle has a room. Press **Tab** to return to your original level. This temporary stage helps you test individual mechanics. Complex circuits, story chains and custom architecture still need testing in their own level.

During test play press **F8** to open Move Lab. Check your last three moves, speed, floor angle and jump timing. Start a spin in the air, then press Jump and watch for the twirl. Press **F8** again to hide the readout.

### Practice and competition

- At the title of any of the eight arcade games, press Up to rehearse at 40–95% speed. Practice keeps prizes and records separate. Beat Tapper adds a count-in, tap delay adjustment and early or late feedback. Challenge courses track section bests and splits.
- Race gates and shuttle relays show splits. Racket play gives contact and smash hints. Fast shots can cross a hoop between frames and still score. Planes can brake on the runway, and changing guns clears the old targeting lock.
- At narrower window sizes the deck grid now wraps and scrolls to keep the controls visible. Pin a deck in the binder and compare openings against the same ten hands. Restore the pinned deck to undo an experiment. Practice at Nan’s table without changing rewards or story progress. Collect both relevant rings to unlock paired captain rematches. Each captain brings a signature pet from the other team.
- In Pebble Ring Siege, the core has 32 HP. A steady defender can survive the final wave with four lives in the test route. Waiting still lets attackers wear the core down.

### Building connected worlds

- Vendors can close for the night and refill stock on a schedule. Eight seasonal recipes, timed offers, visits, donations and furnishing tasks give a village reasons to change over time.
- Music Room adds a custom synth, volume curves, linked clips, cue markers, signal pulses and reactive layers. Try bringing in a second part on the final lap or when a companion travels with you. See the music chapter for song exchange, MIDI export and level controls.
- Start can award a discovery star after a set distance. Buttonwood uses three metres at 22 destinations. Hubs and finales keep their existing goals.

### Timing, collisions and performance

A penguin platform could climb its own collision shape. Stampede members could slow independently when the player moved out of range. The fixes keep their paths consistent at 30, 60 and 144 FPS. A charged attack also used to lift the camera during aim. The crosshair tests now pass, though one grazing hit at 40 metres was 1.73 metres from the intended depth and within 2.7 screen pixels.

The collision sweep covered 19,038 combinations across 6,377 definitions. Of the 1,285 flagged definitions, 1,281 were explicitly marked passable. The remaining four involved a doorway, a sill, a light curtain and mist over a pit. The focused rerun passed after collision and visual tagging changes. Passable pieces still need individual gameplay checks.

A separate high-speed collision sweep found six failures in 705,152 runs. The scripted player and riding tests against 66 wall and ledge pieces passed. I added a check for curved surfaces and their supports when a push or floor snap crosses a narrow rim. The five affected pieces were Grass Hill, the right corkscrew, Tower Spiral, Rib Tunnel and the Volt loop. The correction passed all 960 original cases for those pieces and all 3,120 runs with expanded profiles. The entire 705,152-run test has not been repeated since the correction.

Spawning or removing temporary objects now preserves the static terrain index. A regression test checks 160 changes, terrain edits, ordering and restart. Arcade screens defer drawing when out of view.


Before the last collision change, the following measurements cover 600 CPU updates per route after warm-up. They include scene transforms and exclude GPU drawing. Other tests were running at the same time, so these figures describe performance under load. They cannot establish a speedup or regression against the older measurements below.

| Pieces | Typical update | 95th percentile | Worst | Over 50 ms |
|---|---:|---:|---:|---:|
| 10,661 | 3.39 ms | 7.52 ms | 50.04 ms | 1 |
| 24,001 | 6.12 ms | 12.76 ms | 77.61 ms | 2 |
| 10,933 with 272 hazards | 10.28 ms | 21.06 ms | 156.77 ms | 4 |

After the browser tests ended, I repeated the three runs. Median CPU time fell to 2.59, 4.60 and 7.76 ms respectively. The worst updates were 229, 30 and 182 ms. Across all three runs with the moving hazards the worst delay reached 347 ms during concurrent tests. In a separate diagnostic run the worst update lasted only 21 ms. These variations make a sustained frame-rate guarantee premature. Add `--pauses` to the benchmark to log slow frames and overlapping garbage collection.

The 10,047-piece browser scene took 197 draw calls with terrain grouping and 4,581 without. At 800 × 600 the largest pixel channel difference was two levels.

### Release checks

- All 6,377 definitions started in isolation for four frames each with no reported errors or missing declared dependencies. This includes 202 interaction handlers. The maker can generate test stages for 6,008 definitions. Twelve sample stages also ran in the focused test.
- All 41 editor lessons passed, covering 255 steps. The editor core passed 62 checks after a fix to restore movers immediately when preview ends.
- All 230 enemy movement traces matched across the tested frame rates. The separate activity check counted moving children and contact behaviour as well as motion of the main enemy.
- School and Buttonwood reached 100% from new files. The Gauntlet run reached credits with 60 of 60 stars and 1,295 of 2,124 persistent items. Unboxing reached credits with 103 of 170 stars and 71 of 235 persistent items. Both missed the full-collection target. These results describe the scripted routes and do not establish that the other items are inaccessible.
- In the source archive, see docs/qa/release/playhouse for build 13 logs and docs/qa/release/gameplay for earlier logs. Earlier runs are kept separately. The browser tests use Chromium with software WebGL. Firefox on Windows 11, physical GPUs and long sessions remain unverified.


---

## Three things to try

### Drive upside down

Find **Gravity Run** in Sports, place it, select it and choose **Shape road**. Start with **Ceiling run**. Drag the preview to orbit. Gold marks vertical road and violet marks the underside. Place the Racing Kart on a flat approach facing the entrance. With magnetic grip, brake on the ceiling and drive away again. Switch Gravity to speed and try the same manoeuvre below the release speed.

To make your own corkscrew, paste `line 18; roll 180 32; line 12; roll -180 32; line 12` into Road steps. The first twist takes 32 metres. Shortening it makes the twist faster. Each new turn uses the current road orientation, so a bend on a wall changes height. Turn and pitch use degrees and radius, roll uses degrees and length, and spiral uses turns, radius and length. Each piece supports up to 48 steps. Snap another section to the exit to extend it. Check clearance yourself on roads that cross.

The driving changes cover acceleration, steering, drift, reverse camera and transitions onto banked or inverted sections. A mounted driving test reached 90% speed in 2.15 seconds, down from 2.57. Holding forward and steering together now keeps full throttle.

### Teach a hazard before it hurts

Start with **Checker Fever** set to bounce. Amber edges show which tiles are about to switch. Put a safe platform after it and repeat the pattern with hurt enabled. For a timed run, put **Limbo Ladder**, **Clapping Gate** and **Minute Hand** along the next stretch. Give them a four-second period with 0%, 25% and 50% offsets. A player who keeps pace will see each warning one second apart in the cycle.

The 48 patterns cover moving barriers, tiles, jets, orbiting objects, sweeping arms and falling objects. Change contact to hurt, bump, bounce or slow. Adjust the warning duration independently. Run continuously, while a signal is on or off, or when a player approaches.

### Build a village that changes after dark

Place a floor, Start and a starter pedestal. Play, approach it and press **E**. Confirm your choice and walk away. Your lead pet follows on foot and steps aside during battles, riding and cutscenes. Add encounter grass and follow the calendar recipe below. Put a Trigger Zone at a bakery door and use a second tune to bring the village indoors.

Land includes six walk-in houses and 15 architectural pieces. Use the pieces separately for streets or change the style, layout and individual wall finishes of a house. The 240 new furniture entries include colour variants across 72 motifs. Seasonal shop stock, overnight trading, rest, pet care and piano playback connect homes to time, pets and music.

## Build 10 benchmarks

Each run used a straight walk over repeated terrain with coins. The tests measured 600 updates after 60 warm-up steps at a fixed simulation rate. Times include simulation and scene transforms on the CPU. The figures exclude drawing, browser scheduling and display time.

| Test | World setup | Median | 95th percentile | 99th percentile | Worst | Over 16.67 ms | Over 50 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Previous 10,661 pieces | 6.98 s | 16.87 ms | 20.68 ms | 22.60 ms | 78.18 ms | 345 | 2 |
| Updated 10,661 pieces | 2.07 s | 2.28 ms | 4.15 ms | 5.55 ms | 19.75 ms | 1 | 0 |
| Updated 24,001 pieces | 2.64 s | 4.17 ms | 7.31 ms | 11.37 ms | 26.35 ms | 2 | 0 |
| Updated 10,933 pieces including 272 moving hazards | 1.87 s | 6.70 ms | 9.34 ms | 12.04 ms | 65.72 ms | 1 | 1 |

The three updated rows above were measured during development. I repeated each route after the gear and costume changes in the packaged version.

| Build 10 run | World setup | Median | 95th percentile | 99th percentile | Worst | Over 16.67 ms | Over 50 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| 10,661 pieces | 1.38 s | 2.39 ms | 3.75 ms | 4.96 ms | 161.53 ms | 2 | 1 |
| 24,001 pieces | 2.62 s | 3.96 ms | 6.94 ms | 10.05 ms | 78.29 ms | 3 | 1 |
| 10,933 pieces including 272 moving hazards | 1.33 s | 6.93 ms | 11.10 ms | 17.46 ms | 61.61 ms | 7 | 1 |

The most important remaining problem is occasional long pauses. Each repeat had one update over 50 ms. The cause is unresolved. Measurements can include host scheduling pauses. A run with garbage collection tracing also showed a 73 ms update.

The last route is deliberately tougher. It cycles all 48 patterns along both sides of the route. Each obstacle previously searched through nearby scenery to find enemies. Now dense courses share a list of potential targets, and each moving assembly combines its rigid decorations once. These are short individual runs on shared hardware. Setup times vary with module loading and machine load.

Repeated blocks now share geometry. The renderer draws nearby copies in groups. Stationary scenery has a separate spatial index, and arcade cabinets spread texture updates across frames. The Arcade shelf’s median scene update went from 0.405 to 0.325 ms in one test. That measures a small part of the frame. Other scenes varied, with some slower high-percentile times.

A separate offline Chromium test compared one identical 800×600 view of 10,047 pieces with and without the terrain groups. Draw calls fell from 4,581 to 197. Grouping increased submitted triangles from 728,572 to 975,992 because some partially visible groups extend outside the view. On the final build, the largest change was two colour levels in a channel. The test used software WebGL. Real graphics cards, dense crowds, custom scripts, first visits, loading and long sessions need their own measurements.

## Revisit the original gear

- **Springtail** keeps bouncing. Steer while airborne. Hold Jump for a high hop or time a press near touchdown for more height. Hold Crouch through short skips, then release for a charged launch. Watch the shoes and charge lights.
- **Gecko** catches a pickup or a small foe with its tongue. The tongue now starts at Lad’s animated mouth. Contact happens as it reaches the target. A wall blocks the catch. The two frog mounts also aim from their heads.
- **Lilyhop** lets you steer while skipping across water. Hold Jump for higher bounds. The charged land leap has visual and sound cues.
- **Ember Orb** fires with unarmed Attack. While descending, hold Jump and fire for an upward kick. Land to reset it. Only two fireballs can be active at once.
- **Gulch Lasso** pulls small enemies toward you and briefly stuns them. It can fetch light carryable props. Fused explosives are excluded. Heavy targets and bosses resist it. You can still pull yourself across a gap using a brass hitching rail. Use the grappling hook for ordinary walls. Levels built around free grappling with the old lasso may need a hook or rail.
- **Go-Kart and Racing Kart** follow the grade when driving diagonally across ordinary ramps. The rider leans with the chassis. The automated check covers 24 combinations of kart, ramp and heading.

Swapping out a themed suit can now leave a temporary pickup even if the maker’s themed piece has a different name. Suit instructions also use the action description instead of printing the underlying function.

## Earlier testing and reproduction steps

The startup check covered 6,377 definitions, including 202 with interaction handlers. Each had four frames in a fresh level with ground and a start. The 33 suit course checks passed. Lasso tests exercised pulling, target exclusions and cancellation at several frame rates. The hazard tests included 50,186 contact samples plus a separate comparison of target selection with up to 120 moving bodies. The starter and battle checks ran on an earlier build in this pass at 800×600, 1024×768 and 1280×720. The packaged build passed the music, road authoring, costume frame and terrain comparison checks.

Use the source archive with npm ci. Run node dev/qa/large_world.mjs 100 --mixed and repeat with 150. Add --festival at size 100 to reproduce the moving course. Run node dev/qa/large_browser.mjs with the HTML beside the project directory to compare rendering. The release folder in the source archive contains raw timings and test logs.

# Calendar and wild encounters

With no part selected open **Level Settings → Calendar**. The default uses the existing level sky and day/night settings. Choose a new source to turn on dates.

- **Simulated** runs during play. Set the date, hour and number of real minutes in a day.
- **Story events** waits until a rule, dial or sleep changes the time.
- **Computer clock** follows local time whenever the level is open, including after you return. Time-changing actions are locked. Beds restore health. The player can change their own system time.

Share a simulated or story date between levels in a game by giving them the same source and save group. Use a different group for an independent world. Seasons normally last three months. Start spring in March or September to switch hemispheres, or choose any starting month. Simulated and story calendars can override season until a rule sets it back to auto. Home uses a separate reset hour, initially 06:00.

## Make a winter festival

1. Select **Story events**, start on **2026-12-04** at **17**, and leave spring in March.
2. In Rules choose **Time → When the calendar matches** and enter `winter first fri 17-22`. Choose once per date. Add actions to start music, open gates or display a message. The trigger also works when the player first enters during that window.
3. Add another rule on a switch with **advance 24 hours**. The test date changes to Saturday. Try an **only if** calendar condition to serve a different reward on weekends.
4. Use the preview cards, time slider and weather selector to check conditions without changing the level. Preview ignores story flags. It never runs actions or grants rewards.

Separate conditions with spaces for “and” or use `|` for alternatives. Prefix a term with `!` to exclude it. A date range includes both ends. An hour range stops before the end time.

| Example | Active window |
|---|---|
| `night snow` | Night while snowing |
| `summer weekend` | Summer Saturdays and Sundays |
| `last sun` | Final Sunday each month |
| `2028-02-29` | One leap day |
| `12-20..01-06` | Annual holiday across New Year |
| `08:00-16:00` | Eight in the morning to four in the afternoon |
| `18-06 !storm` | Evening through dawn unless stormy |
| `flag:fair_open dusk` | Dusk after setting the game flag fair_open |

Use hours with minutes for clarity. Two padded numbers like `08-16` mean a month and date. Time windows are sampled during play. A jump across an entire window does not replay missed events.

## Change a wild table

Place Encounter Grass. Set **Wild pets** to `Tumblet 3, Heximp 1`, choose **Change encounters during → dusk**, select **multiply**, and enter `Heximp 3` in **Visiting pets**. In **Extra schedules** enter `rain > add > Deckcrab 2; winter > close`.

At rainy dusk outside winter the weights are now 3, 3 and 2. Preview at 18:00 with rain selected to see 37.5%, 37.5% and 25%. The winter closure stops new encounters. Existing visible pets stay themselves until caught or retired away from Lad. The same schedules work on hidden and rustling grass.

Extra rows run in order after the main selector. Each row uses a condition, change and pet list separated by `>`. Choose replace, add, multiply, remove or close. Close needs no list. A pet entry can also specify levels, for example `Tumblet 3 4-7`.

## Open a night market

Add a Vendor Stall. Enter `dusk | night` in **Opening hours** and set **Stock** to `key:3x1@winter, mana:3@summer, heart:2`. Only the current season’s special appears alongside the heart. The key costs three Sparks and sells once. Turn on **Restock every day** to refill at the Home reset hour. Limited stock then persists across visits in a saved game. The counter rechecks price, availability and quantity before taking Sparks. A closed stall gives its opening condition. Check the calendar preview before publishing.

Put a gate on the path. Under **Needs**, enter `calendar:winter dusk | item:brass_key`. It opens at winter dusk or with the key. Standard gate persistence still applies. An open gate stays open as the hour changes. Include an alternate route for a computer schedule that a player could miss.

## A winter errand

In the RPG quest editor, set **Offer during** to `winter` and give the quest a name. Turn on automatic start or choose a giver. The quest stays active after its offer window closes. Add any of these steps.

1. **Timed visit** asks the player to arrive at a marker, name or group under a calendar condition. Try `dusk` at a marker called Market.
2. **Donate** checks for a named museum item by ID, or a number of different donations if the ID is blank. Existing donations count.
3. **Furnish** checks the required number of furnishings in one room or plot. Supply an optional furniture ID for a coordinated set. Placing and removing the same chair repeatedly will not count.
4. **Make** uses the recipe ID. A Satchel Bench offers one extra trap recipe and one potion recipe in each season. A quest reward flag can then open a shortcut.

| Season | Traps | Potions |
|---|---|---|
| Spring | Sprout Launchers `spring_bundle` | Petal Tonic `spring_brew` |
| Summer | Tidal Shields `summer_bundle` | Sea Breeze `summer_brew` |
| Autumn | Harvest Boom `autumn_bundle` | Orchard Cider `autumn_brew` |
| Winter | Snow Fort Kit `winter_bundle` | Frost Dash `winter_brew` |

