> **Successor: read docs/successor/HEROES.md.** Lad and Lass are abstract cartoon people, not children, and looks w has approved (Lass's base layer to begin with) stay as approved unless w says otherwise.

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

# Toybox Builder • 19 December 2026

Open the standalone Toybox-Builder.html in a desktop browser. Keep the old build until you have checked your saved work. Browsers can isolate local saves by file path. Export your projects before moving the file. The source tree uses npm ci and npm run build. Run node dev/build/offline.mjs dist ../Toybox-Builder.html for the single-file edition.

In Palbound, approach a pedestal and press E in Button Lane Lab. Press 1, 2 or 3 twice to confirm your starter. After cancelling, press E again to reopen the picker. The optional “Offer on approach” setting enables automatic opening in custom levels. Run node dev/qa/starter_browser.mjs from the project directory to test the packaged HTML.

## Gameplay and release checks

The newest results are under docs/qa/release/gameplay. See Toybox-Update.md for the campaign limits and repeat timings. Use Try this part in the maker and F8 in test play. The playtest_browser.mjs script covers the temporary stage, return to the editor, the move history and the deck comparison at 800 × 600.

## Music, calendar, houses, racing and the gameplay review

Read Toybox-Update.md in this directory for play instructions, remaining work and measured performance. See docs/qa/release/dec18 for raw timings, offline frames and focused checks. The original collision report below predates this expansion. Startup tests do not replace the complete collision scan.

## Standalone parts and pet companionship

The lead member of a battle party walks with Lad in levels with the battle system. It retraces recent player positions and has no collision body. It hides during battles, cutscenes, mounts and death. It reappears alongside Lad when normal play resumes. The party order determines which pet follows.

The loader checks named kits, themed track and puzzle IDs, vendor stock, RPG reward settings, and scripted actions in level rules and dialogues. For example, a stall with stock `rpg:fish_pie:8, gear_star_pip_blaster:52` loads RPG inventory and the Star weapon even when there is no other RPG or Star piece. A puzzle still needs a room to define its grid. A paired gate still needs a destination.

Run these checks in the project directory with dependencies installed.

- `node --expose-gc dev/qa/isolated_parts.mjs` creates one fresh world per definition with a start, ground and the test part, then advances four frames. The run covered 6,377 definitions, including 202 that registered interactions. No missing declared kits, stalled interaction hubs or logged errors remained. This checks initialization with default properties. It does not exercise all configurations, goals or input paths. See `docs/qa/release/isolated-parts.json`.
- `node dev/qa/kit_dependencies.mjs` tests each vendor, a dungeon loot roll, a scripted pet gift, action routing and all 125 themed kart pieces. Each themed piece must supply track segments.
- `node dev/qa/starter_browser.mjs ../Toybox-Builder.html` uses offline Chromium. It checks E, cancellation, selection, the companion, a wild battle with four moves, the lab exit and a standalone counter. The tested menu sizes are 800×600, 1024×768 and 1280×720.
- `node dev/qa/g_palbound.mjs` and `node dev/qa/w3_w3_battle_world.mjs` check Palbound data and the battle world.

See `docs/OVERHAUL.md` and the five matching design chapters for proposed work. The browser tests do not certify Firefox on Windows, the complete equipment catalogue, or all custom levels.

## Release candidate

The combined scan completed 18,083 configurations across 6,066 definitions. It found one additional mismatch on the Swing Platform. The corrected swing and the 390 previously flagged parts passed a focused follow-up across 1,155 configurations. The full sweep preceded the swing correction. The two remaining placement warnings concern the non-solid supports on a one-way ledge and the canopy on a willow. The player contact tests confirm the intended behavior of both.

All 62 keyboard navigation, menu and pause checks passed after input handling was moved to the key events. The 41 maker lessons passed 1,193 checks. The offline build opened eight games with 245 board entries. Production boot took 1.06 s normally and 3.48 s at fourfold CPU slowdown. These measurements were made on a software renderer.

### Performance still to verify

The browser performance test missed the 4 ms simulation target in six of twelve Hero Camp scenes with software rendering active. The busiest result was Camp Yard at 8.9 ms at the 95th percentile. All twelve met the draw and triangle limits. With rendering suspended at a fixed 60 Hz simulation step, the worst 95th percentile was 0.6 ms. See docs/qa/release/perf-camp.log and sim-isolated.log. Hardware-accelerated performance, controller feel, loop comfort and human playthroughs remain unverified.

### Changes and verification

- The previous 390 known collision mismatches now pass across 1,153 configurations. The original list is in docs/qa/release/start.json. The live inventory is empty. Three deliberately broken shapes still fail the audit.
- Fitted collision follows rigid meshes in local coordinates. Doors and bridges preserve moving handles. One-way decks, soft leaves and trigger volumes retain their special behavior. The separate contact tests cover rising through a ledge, walking behind posts, passing through leaves, stopping at a tree trunk and bouncing on rain clouds.
- The title backdrop hides door labels that require a live save. The game shelf adapts to viewport width and removes duplicate genre labels. During play the controls card fades sooner once Lad starts moving.
- Grand Prix adjustments keep rivals moving through the moguls and reduce jungle jump recoveries. All seven rivals finished the two-lap tests on both courses. The jungle test needed one tow. The three boarders at the convoy dock remain on their island at 30, 60 and 144 Hz.
- The trainer ladder reached its 60–70% target at each step in two runs. See docs/qa/balance/REVIEW.md for paired move trials, flagged move lists and limits of simulation.
- Fresh saves reached the credits in Hero Camp, Gauntlet and the Great Unboxing. There are 164 recorded routes across four games. All 60 staff ghosts were compared against their recordings. The world soak ran 1,881 simulated seconds over 22 sessions.
- Current evidence and limitations are in docs/qa/release/README.md. The following earlier pass is preserved for comparison.

## Previous polish pass

- The collision inventory started with 504 flagged parts. The initial recheck reproduced 501. After updates, 390 remained across those same 504 parts. The detector uses the original thresholds. The scan is limited to that inventory, plus targeted checks of surrounding pieces. See qa/polish/scenery.json and qa/track.
- Lad can run through the Hollow Log and Root Arch, over the Footbridge and across a lowered Drawbridge at 30, 60 and 144 Hz. The drawbridge initializes its opening state immediately. Rigid scenery including boulders uses local compound shapes. Non-solid wind streaks and running water are explicitly marked as effects.
- All 132 core track definitions and 15 terrain loop variants passed their geometry checks. A tight tilted-loop exit now eases the camera back into place. On-foot traversal, 18 loop drives, two maximum-radius camera paths and a simulated race passed.
- All 57 conditional clauses now have World scenarios. The 81 checks include the quarter-pipe launch, falling weights, moving crushers, switches and elemental effects. Some tests use injected signals or positioned actors. See qa/effects for the exact scope.
- Two sets of 100,000 simulated battles and 1,366 engine checks passed their safety checks. Counting only moves whose owners entered a battle still flags 41 low-win moves and 51 low-use moves in the mixed pool. Counting the entire roster removes the statistically significant win-rate outliers. Champion beat Clever 58.2% of the time, below the design target. See qa/balance.
- A fresh route cleared Wobble Hill without deaths and collected the Eight Petals star. The previous recording diverged at frame 499. After recording the successful route, all 69 campaign recordings replayed. The fresh Hero Camp file reached 100% again.

## Hero Camp

- The look sign shows one mouse. Tap C to place the view behind Lad. Held Retry survives a render hitch and still requires a full hold. Key releases, focus changes and respawns clear stale movement.
- Spin and Twirl starts farther from the edge. Spin on the ground and press Jump during the spin to twirl. Keep Jump held to descend more slowly. Attacking after a regular jump gives a separate midair boost. The test measured feet at 3.68 m with Jump held and 3.32 m after release at the same instant.
- Select a switch in the maker and edit its Trigger. Step accepts feet. Pound requires a ground pound. The three lesson switches use Pound, count once each and reveal the star together.
- Left and right rotate Lad around the whole pole. Up and down climb straight along it. Narrow wall jumps retain contact on the opposite face during ascent and allow a new kick there. The net landing extends to the next block.
- Four fenced rewards stay hidden until the lesson condition is met. The glider has a landing lawn and the graduation switch releases its reward. Other changes include extra spawn clearance, clearer instructions and updated recordings.

## Other changes

- The title plays short recorded routes after 45 seconds of inactivity. Input returns to the menu. Reduced motion skips the demonstration.
- A World 1 edit copy no longer points to an absent attic. In-memory saves work when browser storage is denied. These saves expire at page close. Completion counts authored pickups and limits stars per map. Challenge medals no longer award additional stars.
- Tilted moving surfaces keep contact more reliably. A steep castle edge no longer acts like a floor. Resized cones and stationary contacts have crush regressions. The texture test now reports zero flagged definitions across 34,519 builds.
- Grand Prix includes Pit Lane, 20 presets, 16 additional driver models, six cups, 24 missions, four battle arenas, staff ghosts and results podiums. Other classes use retimed Clockwork runs. Podiums are on the results card. Kerb geometry and the follow camera through loops were revised.
- Arcade has a prize desk, editable examples and guided maker notes. Table tennis has a three-opponent ladder. The 60 Gauntlet courses have staff traces. The battle AI skips Second Helping when it has nothing to recover and can use another move.

## Evidence and limits

Results in qa/hero-camp cover successive builds. Earlier reports in qa/dec18 are historical. The authoring check includes a fixture in addition to eight games. Its 30 advisories include maps without standard goal markers.

| Game | Evidence | Open checks |
| --- | --- | --- |
| Hero Camp | Fresh save through credits with 100% completion, 12 replays, 53 focused checks | Both control schemes with new players |
| Lad and the Great Unboxing | Fresh save to credits via 61 routes, 103 stars. All 69 individual recordings replayed. The route uses unlocked travel and a puzzle API. | All 170 stars on one file, late camera review, full manual play |
| Grand Prix | Paddock travel, 24 missions, four arenas and 72 ghost entries | Every class and vehicle pairing, human pace and loop comfort |
| Palbound | 26 maps checked. 100,000 simulated battles with zero broken moves, illegal actions or loops | The mixed set flagged 38 low-win and 48 low-use moves. Roster-wide counting found zero significant low-win outliers. Move selection correlates with losing positions. Full team playthroughs remain open. |
| Underclock | 111 rooms, eight abilities and seven bosses. All six district orders checked by graph, plus live warps and save continuity | Combat routes, sequence breaks and late difficulty |
| Gauntlet Shelf | All 60 courses cleared on a fresh file with 60 stars after the scoring correction. The all-collectibles test obtained 1,295 of 2,124 pickups. | Full collection and input jitter trials |
| Buttonwood | 23 map replays | Long-term progression, daily variety and economy |
| Arcade Shelf | Eight cabinet goals, prize purchases and shelf customisation. Some tests move directly between cabinets. | Every mission by hand and difficulty calibration |

A world simulation ran 1,881 seconds over 22 sessions. It does not measure sustained GPU performance. With rendering suspended, sharing flows and 66 tab, pause and retry checks passed. These cover UI actions only. Three moving-surface failures were rerun across 91 cases after repair. A full moving sweep on this revision is still due. The remaining scenery collisions, comprehensive visual review, three full polish cycles and the complete serial release suite remain open. This build has not been certified for public release.

## Standalone checks

The offline browser opened 245 board entries across eight games. In the keyboard test, C recentered the view at 30, 60 and 144 Hz. A held R retried once across two separate 350 ms stalls. The pole test places the start by the actual Hero Camp pole, sends keyboard events in each control scheme and advances the world at 60 Hz. Each direction covered 7.875 radians and a subsequent climb of 1.8 m had zero horizontal drift. The three small screenshots in qa/hero-camp show the starting views for Spin and Twirl, Dive, Roll, Pound and Walls and Ledges.

The part behavior sweep checked 167 advertised effects across 113 definitions. All passed. The separate conditional scenarios are documented above.

The kart geometry test probed 475 edges and drove six loops at each of 30, 60 and 144 Hz. These checks measure track coverage and the camera path. Visual flicker on individual graphics drivers still needs observation. Sharing round trips covered the bundled examples and 400 fuzz inputs. The storage-denied test started each game and checked a session-only save.

To reproduce the focused checks from the source root with a current Node installation, run the following after installing dependencies. The browser checks need Puppeteer and a compatible Chromium executable. Adjust the path to the standalone game as needed.

~~~sh
node dev/qa/p4_camp.mjs
node dev/qa/p3_wall_kicks.mjs
node dev/qa/p3_crush.mjs
node dev/qa/g_complete.mjs --game tb-school --full
node dev/qa/g_replay.mjs --game tb-school
node dev/qa/p4_release.mjs
node dev/qa/p3_key.browser.mjs ../Toybox-Builder.html
node dev/qa/p4_pole.browser.mjs ../Toybox-Builder.html
~~~
