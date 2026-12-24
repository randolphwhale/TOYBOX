# Toybox Builder • Overhaul roadmap

## Build 42 • 20 December 2026 • Borrowed Wings and Melt and Set

**Stages 1 and 2 remain active.** This is the latest packaged checkpoint. See the [status by requirement](ROADMAP-STATUS.md), [Build 42 evidence](qa/release/build42/README.md) and [Wednesday handoff](CLAUDE-HANDOFF.md).

- Tested possession on spawn and after native behaviour starts. Added Borrowed Wings, first-person host control, species actions, safe exits and distinct recovery. Continue compound gravity tests, individual visual and mechanical reviews, and the exceptions review.
- Fixed water overdraw on ice. Updated ledge contacts and obstruction checks, portal hints, restart mouse capture, and sign framing. Retest across other browsers, physical inputs, steep camera pitches and at different screen scales.
- Resume the separate story candidate first, then moving transparent pipes and the boss/gravity combinations. Preserve the other branches for equipment, spells, pets, music, home, weather and sports. Their working numbers are provisional.
- **Open decision** — the maker has not authorized a merger of Level Goals, Exploration and RPG Quests. [Pros and cons](Mission-Tools.md) distinguish available gameplay rules, editor layout and implementation. Keep the tools distinct pending the maker’s decision.
- Stages 3–5 still require the full mechanical, art and editing audit, balancing, optimization, a reviewed freeze and independent release tests. Historical coverage is evidence for the cases recorded.

## Build 41 • 20 December 2026 • Mothlight Lane and Polygon Studio

Stage 1 and the gravity pass continue. The [Build 41 record](qa/release/build41/README.md) links the drawing guide, terrain stress cases, browser routes and results.

- Updated Polygon Studio, the design shelf, collision preview, layered art, placement brushes, pivots and portable designs. Verified the shared drawing and two-jump route in Mothlight Lane.
- Resolved the repeated terrain cost failures carried from Builds 39 and 40. Preserved per-pillar support, textured sides and actual-size picks. The 130-definition terrain pass and the separate 69-type section sweep now meet the limit. Large-scene frame pacing, stacked moving collisions and a broader graphics review remain open.
- Isolated decorative randomness on six trap types, including gust streaks created outside the simulation tick. Restored the determinism lint without increasing its baseline. Older hits remain.
- Continue possession and control transfer, narrative authoring, travel, gravity interactions, equipment and spells, creatures, music, homes and calendar systems. The later catalogue, overhaul, balance and release stages remain open.

## Build 40 • 20 December 2026 • Climbing, gravity, view changes and game rules

Updated the [replay controls](qa/release/build40/world1/README.md#mouse-and-keyboard-ownership) in 40u. Keep the real pointer-capture reruns separate from the seven deterministic menu cases.

Stages 1 and 2 continue. The [checkpoint record](qa/release/build40/README.md) distinguishes simulator, transfer, browser and visual evidence. The Build 39 archive remains the reference for earlier levels and defaults.

- Reworked grip controls, entry, pull-ups, pole caps, reversals, ledge catches and vaults. [Signal Hill and the climbing record](qa/release/build40/climbing/README.md) cover four update rates, remapped buttons, both sides of a net and changes in gravity. The white jump ribbon and weapon trails now use the final posed attachment in world space. A Harbour Moon triple jump reproduced the gap with identical jumps and coin pickups before and after. Continue checking animated extremities, mobile supports and camera clearance.
- [Sunny Side Up](qa/release/build40/world1/README.md) now restores input on campaign replay and separates boss tracking from reading. Recheck transitions with commands from multiple owners, especially pauses, focus changes, editor play, host transfers and moving supports. Preserve long holds on keyboards that stop repeating when another key is pressed.
- Reworked NPC stepping, sign framing, terrain bevel materials and the hang clearance in [Clover Common](qa/release/build40/topiary/README.md). Check more poses at oblique viewing angles and around moving geometry.
- The original terrain test reports 17 over-budget meshes on both Build 39 and Build 40. Prioritise the actual geometry, scale fidelity and picks alongside Polygon Studio. Do not raise the ceiling or drop landable components.
- Made the 2D return marker use the destination gravity frame and check the rider, mount and cargo together. Added opt-in heading and mount settings, moving-door checks, area and forced-camera tests, Orchard Post and a revised Hidden Bend. Continue with complex moving joins, pipe exits and large possessed actors.
- Reworked transport on turning supports and probes at seams, patrols, field entries, held props and sight lines. [Tumbling Ferry and the motion tests](qa/release/build40/gravity/README.md) cover rigid assemblies. Separate moving joints, shape changes and arbitrary routes remain open.
- Ran [directed contact and ride tests](qa/release/build40/special/README.md) for the 27 entries from Build 38 and checked the three early dismounts. Keep testing attack windows, visibility, timing and scale across the catalogue. Registry names and four-second approaches cannot establish safety.
- Addressed the Ringmaster glancing landing and Power Spiral atmosphere, node placement and climb. Check all boss phases, assists, summons and intended counterplay with ordinary inputs. A short winning route can still bypass entire attack patterns.
- Made the move picker, coaching and rule events agree across all 20 hero moves. Preserved existing wildcard counts. Fixed circuit start routing and selectable kart grids. Continue the remaining game rules audit across starting equipment, spells, RPG, companions, economy, damage and difficulty.
- Next system passes cover Polygon Studio, possession, story, transparent pipes, equipment, calendar, village, music and Home. Keep the Build 35 mission-editor decision open. Continue original content, feedback, keyboard-only and remapped controls throughout. The Stage 3 overhaul, inventory freeze, full validation, balance and performance work below remain active requirements.

## Build 39 • Ribbon Moon visual regression

Keep the new mesh and model measurements in gravity regression. Previous tests of grounded state alone missed the visual error on the figure eight. Include actor placement, mounted seats and idle recovery when modifying rendering, along with the earlier movement and attack checks. See docs/qa/release/build39. The Stage 2 and special-piece priorities below remain open.

## Build 38 • Gravity checkpoint and next priorities

All 134 tracked encounter and surface pairs now have automated completion evidence. Twin Tugs requires both partners to fall. The remaining 132 end with an actual pickup. See docs/qa/release/build38 for the matrix, attack tests and opening screenshots. Keep this as the baseline. Short wins can bypass later attacks, especially against the Kraken and Admiral Quasar.

1. Move into Stage 2 alongside targeted gravity regression work. First test flip return with moving supports, riders, carried objects and overlapping rule zones. Cover death, forced camera changes and area exits during excursions. Continue with the creation, possession, story, rules and transparent pipe checks in the contract below. The mission-editor decision remains pending.
2. Use follow-up.txt as the starting list for special pieces. The four-second approaches recorded no direct hurt, new child or contact-active parent for 27 entries. Eight of those had separate successful deck landings in both arenas. For territory use actual assigned enemies, for steam and hobs use live heat, for marks and timed traps cross their actual path at the correct phase. Review the three immediate kart dismounts separately. Check every expected safe interval as well as damage.
3. Keep the boss matrix and attack-window tests in regression. For deeper coverage, exercise each phase without early kills. Check moving and tilting supports during hits, orientation changes after switching fields, multi-piece joins, variable sizes and custom routes. Retest real vehicles on all sides of attacks. Include transfers between planets and deliberate escape launches. Keep track of visual cues, damage and recovery as distinct checks.
4. The catalogue overhaul, editing freedom and resize checks, game feel and balance, very large levels, Arcade frame times, full UI inspection, Firefox on Windows and fresh collection playthroughs remain open. Automated victories alone cannot close those items.

## Build 37 • What still needs proof

The 94 original encounter and surface pairs now pass through pickup. Keep the earlier failures and component tests for regression history. The live enemy scan added 20 bosses and mini-bosses outside the old table. The working set now has 134 pairs, with 102 confirmed pickups. See docs/qa/release/build37/boss-matrix.md and ordinary.csv.

1. For the 15 additional defeats without a Goal Star, check each actual win condition, linked enemies, quest signals and alternative rewards. For the 17 unresolved fights, construct the intended arena around the boss. Check vulnerable phases, native counters and survival without the generic prism setup. Record phase coverage and player-readable cues separately. Keep the current 20 editable Orbit Trials playable through future changes.
2. For the 116 ordinary entries without an initial contact check, trigger their attacks, spawn their children or enter their intended state. Identify the actual damage source and record positive and negative overlap tests per window. Repeat for enlarged and patrolling enemies on foot and in vehicles. Cover underside hits, attack extensions, possession, projectiles, alternate movement and transfer across moving supports. A valid body radius alone cannot prove damage timing.
3. Extend the ten-second tests over complete long cycles. Check the courier swarm reset, burrowing transitions, Pterodrift, Glitch and Steamroller with visible effects and colliders. Inspect route headings across thin concave joins, far-apart group members, long tracks and rotating supports. Recheck restoration on field changes, hit reactions and drops. Keep the moving platform and seam work below open.
4. Stage 2 continues with flip return safety on moving supports, mounts, carried items and overlapping areas. Then complete the creation, possession, story, rules and pipe checks in the system completion contract below. Preserve the Exploration and RPG decision for discussion. A full catalogue pass, player balance, large-level frame times, UI, Firefox and release playthroughs remain open.

## Build 36 • Gravity and progression

The original 98 rows include four component tests. The younger Boiler Twin and the Power Node belong in their parent fights. Keep their historical rows for comparison. The current target is 94 encounter and surface combinations. 78 passed through reward collection, including both brothers in the Boiler Twins encounter. See docs/qa/release/build36/boss-matrix.md for evidence and the specific equipment and inputs used.

1. Investigate the two cylinder-only gaps first, Admiral Cumulo and the Drowned Dreadnought. Compare the successful sphere encounters, especially deck motion, summoning and vertical reach.
2. Test both surfaces for Unbeaten Mascot, Headmaster Nimbostratus, Head Chef, Pharaoh Solstice, Iron Baron, Titan Bot Five and Overlord MAINFRAME. Include their required supports and check phase recovery and pickups. Keep a failed input run separate from an arena that cannot support a mechanic.
3. Extend moving support tests to continuous rotation and tilt during the warning, impact and landing, plus linked terrain seams, differently sized bosses, custom routes, riders and gravity transfers. Check launched pickups on moving supports after settling. Replay with a human for difficulty, contrast and warning visibility. Check existing authored games that use Boss Builder encounters before the intended final objective, since the star setting now works.
4. Continue the catalogue, performance, system integration and release work below. The mission editor decision remains pending.

## Build 35 • Pending design decision

Keep Exploration (formerly Quest) focused on gates, abilities, rooms and reachability. Keep RPG → Quests and the grouped level objectives separate for now. Before any consolidation, present the user with the pros and possible cons of a shared mission editor, a shared runtime, and keeping both tools separate with clearer links. Discuss discoverability, duplicate work, dialogue targeting, optional RPG combat, level completion, save compatibility and migration. Show how a small level checklist and a branching campaign would each work. Ask the user to decide before merging anything.

## Build 35 • Gravity review

Keep the existing gravity model. Prioritize reproducible differences in contact, hit position, effects, progression or rewards over adding more field types. The cumulative record now covers 72 of 98 boss and surface pairs. The 26 open pairs need triage by actual arena requirements. Of the 72 wins, 12 have passed the stronger Goal Star check. The other 60 need replay under that criterion.

Next test sliding or spinning platforms under water, routes between differently oriented pools, moving groups under persistent boss effects, terrain seams and transitions with riders. Review whether the boss and player can read and reach each other before designing a custom arena. Document genuine incompatibilities. Keep human playtesting distinct from simulation.

## Build 33 progress

Stages 1 and 2 remain open. Build 32 added move restrictions, false terrain, obstruction policies and held-direction continuity. Build 33 adds Orbit Trials. Consult docs/qa/release/build33/boss-matrix.md for the current cumulative record. Of 98 boss and surface pairs, 70 have a recorded win. The ten new tests also collect the star. Recheck the earlier 60 under the same reward criterion. Start the remaining 28 with bespoke setups, verify each phase and reward, then vary size, movement and arena shape. Check human readability, fairness and recovery from mistakes separately from scripted play. Continue the mixed gravity, kit, catalogue and release checks below.

## Build 31 progress

**Stages 1 and 2 remain open.** Read the contract below as acceptance criteria. The source archive includes the individual results in docs/qa/release/build31/boss-matrix.md.

- Gravity now follows moving anchors and curved scripted routes. Rotated belts, rebound direction, wind rounding and target-relative weak spots received fixes. The focused runs passed 432 size and movement cases and 120 directional defence checks. The 3,930 short placements screen for immediate simulation faults only.
- Lad beat 60 of 98 boss and surface combinations through simulated controls. Start the next pass with the 38 open rows. Build suitable arenas and give each fight the required switches, objectives and attacks. Trace phase transitions, damage sources, vulnerability and rewards. Recheck successful fights too. Record exclusions individually.
- Extend gravity trials to moving groups, concave seams, changing fields, mixed vehicle and mount transitions, spells, camera changes, saves and recovery. Compare attacks on screen with actual collision volumes throughout.
- Stage 2 gained game-wide tuning, deeper story conditions and inheritance, portable polygon designs, moving pipe updates, flip return feedback, equipment models and three host attacks. Remaining work includes species-specific movement and animation review, extreme model and collision cases, moving and tilted junctions, blocked flip returns, remapping, older saves and complete campaign playthroughs.

## System completion contract • agreed after Build 30

A maker must be able to build each feature from an empty project, configure it, save, transfer and play it without unrelated pieces. Record tested combinations, unsupported cases and intentional exceptions. An implementation, an automated smoke test and a successful playthrough are separate milestones.

### Stage 1 • Gravity

- Walk and traverse spheres, boxes, irregular grouped surfaces, seams, rotating and moving supports. Change overlapping fields during jumps and attacks. Measure contact, launch direction, slip, camera continuity and recovery.
- Combine scaled enemies, custom AI and behaviour changes, native attacks, different field targeting rules and moving terrain. Inspect collisions, shadows and projectiles at the poles, equator, underside and joins.
- Win every meaningful boss phase through ordinary controls, including summoned actors, vulnerable zones, moving arenas, curved shots and rewards. Document genuinely unsuitable combinations. Forced health changes alone do not count.
- Compare hazard geometry with damage and knockback. Exercise suits, weapons, mobility spells, grapples, possession, karts, mounts and boarding. Verify every camera including top-down and first person through transfers.
- Include pipes, companions, sub-areas, checkpoints, death, cutscenes and event changes. Build adversarial playable courses. A giant possessed foe on a rotating world in first person is a useful combined test. Require repeatable clean results before closing gravity.

### Stage 2 • Feature depth

- Polygon Studio needs reusable named assets, independent copies and shared updates, editable pivots, collision previews, graceful extreme scales, portability and invalid input handling.
- First-person play needs historical, modern and futuristic equipment, weapon tuning, readable feedback and recovery, legacy equipment compatibility, close cover, remapping, gravity and camera transitions.
- Possession needs species-appropriate movement, native abilities, individual animation and meaningful limitations. Review each inclusion and exclusion. Test interrupted moves, collisions, death, rewards and restoring host behaviour.
- 2D flip needs predictable return points across slanted or blocked lanes, other cameras, mounts, moving doors, held states and overlapping rules.
- Story tools need integrated quest branching, explicit companion-pair friendships, morality, recurring and evolving conversations, compound conditions, mutually exclusive outcomes, visible consequences, unreachable path diagnostics and ordinary event integration. Preserve old saves and completed runs. Offer independent New Game Plus inheritance of inventory, scores, pets, character progression and homes.
- Game rules audit covers enemy and boss scaling, RPG XP and attributes, pet evolution and moves, weapon parameters and restrictions, spell costs, cooldowns and fusions, shops and currency, movement, starting abilities, difficulty and damage. Use grouped optional settings with defaults and reset. Keep overrides local to the game.
- Transparent pipes need moving networks, readable branching, hazards, enemies, exceptional routes and gravity-aware entry and exit. Confirm camera and control recovery.
- Apply consistent controls and accessible prompts throughout development. Keep the full UI and distinctiveness audits open into Stage 3.

### Stages 3–5 • Overhaul, freeze and fresh validation

3. Review every weapon, suit, spell and fusion, mount, vehicle, enemy, hazard, pet, furnishing, architectural element, decoration, terrain and event piece. Record a reason to choose it, visual feedback, useful interactions and maker controls. Address shared mechanics before freezing. Inspect resizing, rotation, animation, hitboxes and editing freedom individually.
4. Freeze only after rebuilding the feature inventory and catalogue baseline, resolving shared design gaps and recording exclusions. Treat historical warning totals as historical.
5. Start fresh independent placement, configuration, collision, gravity, visual, balance and UI passes. Include every screen, multiple resolutions and zoom levels, campaign and collection playthroughs, arcade and very large level frame times, saves, upgrades, sharing and offline exports on Windows Firefox and Chromium. Retain results and disclose skipped cases.

## Build 30 progress

Crossfire Courtyard introduces three possessible enemies, a supply cache and a relay. All 501 hosts have distinct sequences. See Toybox-Update.md for the complete guide. The following work remains open.

- Review signatures against native moves in actual fights, including close cover, abrupt interruptions and scripted routes after release. Refine individual rigs beyond the shared procedural poses. Check accessibility and controller prompts.
- Extend the passing moving-platform, spherical patrol and boss placement tests to irregular joined terrain, rotating platforms, gravity transfers, changed enemy size and behaviour combined with active attacks, karts and mounts. Record actual hit points and natural wins across every meaningful boss phase.
- Check first-person course balance, supply economy and custom channels on larger maps in desktop Firefox and Chromium.
- Test story conditions with real parties across long campaigns, branch merges, quest activation and older save files. Add controller support and stronger checks for impossible conditions. Preserve completed files when testing New Game Plus.
- Compare hazard hit locations and launch directions against visible geometry under local gravity. The short three-environment sweep catches crashes and invalid positions. Continue with attack-specific checks, enlarged parts and natural boss wins.
- Exercise moving pipe networks, branch signage, unusual camera angles, scaled custom art, evolving pets, older first-person weapons and special actions.
- Finish the UI consistency and older-piece audits. Rerun the full collection, performance, balance and release passes before declaring system completion.

## System completion plan • 19 December 2026

This list sets the scope for the remaining major additions. The earlier design notebook follows for reference. Start a fresh full-game test cycle after all nine have landed. Keep regression tests running during development. “Implemented” means a maker can build, save, share and play the idea from an empty level without an unrelated piece installed.

### Movement and courses

**4. Flip between lane and space — first playable version in Build 27.** In Level Settings, enable Flip 2D / 3D. Use the remappable V action and choose manual or timed return. Remember the original axis and depth layer while in 3D. Preserve progress along the lane on return, with a nearby clear landing if the precise point is obstructed. Test The Hidden Bend, then try slanted lanes, view zones, moving doors, mounts, death, held states and overlapping rule changes. Check whether the player can read the return point before committing.

**9. Transparent route pipes — playable scope in Build 28.** Snap straight tubes, bends, climbs, crossings, splitters, merges and exits together using explicit sockets. Show broken links, ambiguous joins and closed loops in the editor. Keep speed automatic, buffer a direction before a fork and show the valid exits relative to the camera. Give junctions a maker-selected default. Test timed shutters, circulating hazards, travelling enemies, passing pockets and coin trails. Restore control and camera on every exit, including death or a disabled destination.

**3. Enemy possession — playable in Build 29.** Give each eligible species a compact control card, authentic movement limits and one or more signature actions, including a way out. Start with a walker that cannot jump, a flier and a tunneller. Audit the whole enemy roster for suitable hosts, documenting deliberate exceptions. Suspend host AI, prevent duplicate drops and restore it on release. Test damage, holding a switch, escaping under a ceiling, water, gravity changes and despawn. Leave weapons, spells and racing out of the host controls.

### Creation and combat

**1. Polygon decor workshop — playable scope in Build 28.** Draw and edit outlines, set thickness, arrange coloured parts, choose a pivot and preview at level scale. Save reusable named pieces with thumbnails. Offer no collision by default plus box and cylinder proxies with visible bounds. Include update-all and independent-copy choices. Preserve the geometry, materials and collision settings in exported levels, even on another computer. Test invalid polygons, extreme scales and missing assets.

**2. First-person kit — playable scope in Build 28.** Add a forced first-person camera for levels and zones. Build on existing aim and weapon systems with historical, modern and futuristic classes. Let makers tune spread, ammunition, reload, damage and pickups. Offer a separate injury mode where a hit reddens the border and a second hit before recovery is fatal. Healing clears the injury. Include a non-colour warning, adjustable overlay strength, clear reticle and reload feedback. Check close walls, local gravity, camera returns and input remapping.

**8. Distinct uses for older pieces — ongoing.** For each weapon, power, mount and older piece, record a reason to choose it, a visible cue, an interesting interaction and an editor example. Start with a timed bat return against different enemy shots. The current combat code already has a reflection path. Verify timing, aiming, readable feedback and exceptions before adding another. Compare overlap across entire families, including spell fusions.

### Stories and game-wide rules

**6. Branching RPG tools — playable in Build 29.** Give quests named branches, conditions, consequences and a preview of reachable outcomes. Use the same conditions for morality, pairwise friendship, party conversations from the play menu, location and story flags. Let makers register endings and choose what resets or carries into New Game Plus. Preserve completed saves separately. Check contradictory choices, returning to earlier areas, missing party members and save migration.

**7. Game-specific data — playable scope in Build 28.** Begin with pet learnsets by species and level. Support additions, replacement, reordering, reset to defaults and previews of affected party members. Define what happens to existing pets and imported games. Keep overrides scoped to one game. Audit other hard-coded progression tables for useful editing options.

### Presentation and release

**5. UI consistency — ongoing.** Reuse shared controls for all new panels. Inventory buttons, dropdowns, keyboard focus, help text, scroll behaviour and confirmation flows. Include the quest editor, battle actions and every level and game maker panel. Check long names, shortcuts, simultaneous prompts, zoom, narrow desktop windows and both mouse and keyboard.

After system completion, rebuild the catalogue baseline, then repeat independent placement, resize, collision, movement, camera, gravity and combat checks. Run ordinary-input campaign and collection playthroughs alongside targeted simulations. Include branching saves, offline exports, upgrades, large-level frame times and the arcade in Windows Firefox and Chromium. Keep evidence for each pass and list skipped combinations and unresolved defects explicitly.

---

## Earlier roadmap • 18 December 2026

## What to build first

A maker opens a blank level, draws a floor, places a starter pedestal and adds a patch of encounter grass. They pick **After sunset** on one species, paint four bars of music, and set the grass to bring in a soft drum track. They press Play, choose a pet with E and watch it follow Lad. As dusk falls they hear the drums, meet the night species, and bring it back to a house they built from the same pieces as the street outside.

This is the first complete example I would build. It exercises the ambitious parts of the overhaul in a level small enough to debug. Each step should also work by itself. Someone building a platformer should be able to borrow the drum track, the clock, or a single front door.

## Implementation order

| Order | Deliverable | Evidence needed before moving on |
|---|---|---|
| 0 | Standalone parts, companion visibility, readable battle controls | Recreate in a new file, a sample and a saved game. Repeat after reloading the offline build. |
| 1 | A two-bar music drawer and a shared clock preview | A first-time maker can save a loop, hear it in one zone, and scrub from day to dusk without altering a save. Existing music continues to play. |
| 2 | Conditions on existing content | Assign a night visitor to a meadow, a shop schedule and a seasonal recipe using the same condition controls. Inspect the active choice and its reason. |
| 3 | House and village construction, progression and collections | A furnished home and a standalone facade can share wall, window and roof parts. Furniture and visitors survive a season change and a round trip through another level. |
| 4 | Deeper composition, movement, combat, racing, cards, arcade and authoring tools | Test a complete route with alternate endings, an accessible practice option, a remix and a saved return visit. Each chapter below supplies smaller tests. |
| 5 | Browser performance and release verification | Compare identical routes on the same machines, including Windows Firefox. Retain every feature and compare matching camera frames for visual regressions. |

The music editor is the one new major tool. Time choices belong in the existing world settings. Encounter conditions belong on the rows they affect. A player should never have to learn a second scripting language to connect them.

## Shared decisions

- **Keep old worlds predictable.** Unconditional encounters retain their weights. Existing music and clocks retain their behavior. Offer computer time explicitly per project. An author preview must never grant a daily reward or rewrite a saved date.
- **Make the result inspectable.** At any position, the maker should be able to see which score, encounter table, weather and shop inventory won, which condition excluded a candidate, and when it becomes eligible again.
- **Give a useful default.** Every new part gets a test with a start and floor. If it needs a real partner, such as a gate destination or puzzle boundary, show that relationship and offer to place the missing piece. Loading a demo first must never be a prerequisite.
- **Measure before expanding.** Capture the Arcade Shelf route and the small meadow now, then repeat after each milestone. Treat a higher frame rate obtained by hiding details as a failed comparison.

## Status of this pass

The accompanying build addresses dependency loading, introduces a walking battle-party lead, and revises the battle menu. The chapters that follow are proposals and acceptance tests. The full music editor, calendar, housing catalogue and game-wide optimization remain future implementation work.

---

## The Music Room

Directed design proposal for Toybox Builder. Features below are planned unless identified as existing.

### Make a track while the level is still on screen

**First minute.** Open Music in Level Settings. Press Play to unlock sound and start a two-bar loop. The bottom drawer shows sixteen columns grouped in fours, five pitch rows and a drum strip. A toy marimba, a humming lantern and a tin drum each play one example sound when selected. Paint a rising line with the marimba. Drag the lantern sideways to sustain its last note. Tap the drum on the four large beat marks. The notes bounce as Lad passes them on the ruler. Choose **Use in level**, then walk across the scene while the loop continues. No naming dialog or instrument setup interrupts this first take.

**Second minute.** Select the last bar and choose **Make an answer**. The editor offers three audible variations, preserving the rhythm while changing the pitches, ending on the home note, or leaving gaps for a drum fill. The maker keeps one as a new, editable bar. A guide can suggest bass and chords as ghost notes. Audition them, then accept individual suggestions. Turning off assistance leaves every accepted note intact.

**Going deeper.** Expand the same drawer into a full sequencer. The simple and expanded views edit one score. A chord, a triplet or a slightly late snare never disappears on returning to stamps. Show off-grid notes with a small offset mark. A collapsed chord shows the number of voices. Quantization always requires an explicit action with undo.

| Task | Quick interaction | Detailed controls |
| --- | --- | --- |
| Add notes | Stamp, drag a tail, erase or tap along | Piano roll, chromatic rows, multi-select, transpose, invert, scale highlight, velocity, gate, microtiming, ties and slides |
| Find a sound | Tap a labelled toy to hear it | Waveform and noise mix, envelope, filter, vibrato, tuning, drum pad mapping and saved patches |
| Build a song | Repeat a bar, add an ending | Reusable patterns on a timeline, linked copies or independent variations, trim, split, pickup, loop boundaries, intro, fill and outro |
| Mix | Drag each toy nearer or farther | Solo, mute, gain, pan, filter, delay and reverb sends, meters and automation with breakpoints |
| Score a moment | Tap a star to drop a marker | Named cues, transitions, stingers, bar count-in, loop-safe cue events and a rule preview |

Keep Play, Stop, Undo and the current bar visible on small screens. One painted stroke is one undo operation. Arrow keys move the cursor, Space auditions the cell, Enter places a note, Delete erases, and Shift plus arrows extends a selection. A visible transport key starts playback without stealing Space from the grid. Provide labelled targets, pitch and duration readouts, an optional steady beat flash, reduced motion and a screen-reader list view. Pause editor movement shortcuts while composing. Stop must release auditioned notes even after focus loss.

### Score places and events

Add a **Music** tab to existing trigger volumes. Show entrance and exit bands on the terrain. Drag a ghost Lad across the boundary to hear both directions without entering play. A small inspector shows the current cue, active source, pending transition, next boundary and why a lower-priority source is quiet.

| Choice | Default | Other choices |
| --- | --- | --- |
| Inside | Play the selected piece | Change section, add a layer, filter the current song, silence, or place a positional source |
| Enter | Next bar, one-bar fade | Now, next beat, named marker, seconds or beats, optional pickup or one-shot |
| Leave | Restore underlying mix over one bar | Continue until replaced, finish phrase, restart outside theme, independent exit cue and duration |
| Position | Keep the shared beat | Restart section, resume remembered position, align two named markers |
| Edge | Small exit margin | Feather by distance, minimum stay, direction filter, altitude limits and explicit priority |

**The greenhouse test.** The village theme plays at 112 BPM. At the garden gate, hand drums fade in over two metres. Inside the greenhouse, a music box replaces the melody on the next bar while the bass continues. Going underwater adds the existing low-pass filter. A wild encounter temporarily owns the arrangement. If the encounter ends outside, the village mix returns directly. Leaving before the queued bar cancels the music box. Sprinting back and forth never starts a stack of copies.

Resolve requests in one director. Account for the player's mute and volume preferences at the output. Suggested musical precedence is victory or scripted override, battle or boss, explicit rule override, highest-priority containing zone, then level theme. Break zone ties by smaller volume and stable ID. Layer changes can coexist. Dialogue ducking affects the resolved mix. Recompute from live conditions on release, teleport, death, respawn and save load. Give persistent rule overrides a visible **Release** action. A cancelled request cannot reclaim playback from a newer request. Use equal-power fades between unrelated sources and linear gain interpolation for correlated stems. Crossfading a song with itself should preserve phase and avoid a gain bump.

### Make the score playable

- **Carnival and challenge.** Draw notes above the existing solid and ghost intervals of selected beat blocks. Copy a spike pattern into an editable percussion lane. A warning chime and visible cue precede a hazard. Moving an ordinary note cannot change physics. Only an explicitly linked gameplay lane can drive a signal.
- **Pets and expeditions.** Capture a starter's four-note call as a motif. Use it quietly when the follower finds an item and as a counter-melody in the trainer battle. Offer different night and rain arrangements on the same encounter table. A rare encounter can play a custom pickup after the encounter has been chosen.
- **Home and calendar.** Place a gramophone as a standalone village prop or a furnishing. Its sound diminishes through a doorway. A winter arrangement replaces plucks with bells. A birthday rule plays a one-shot once per saved in-game date. Manual date previews must not consume the event.
- **Karts.** Map speed to percussion density and drafting to a sustained chord. Schedule a last-lap variation on the next bar. Crossing the finish cancels the pending change and plays a short result cue. The race timer stays independent.
- **Cards, arcade and combat.** Let combo count bring in harmony, reserve a one-shot for a winning hand, and expose separate controls for low-health tension and action sounds so the score does not mask attacks.
- **Stories and puzzles.** Cutscene authors can snap camera cuts to cue markers. A village bell puzzle can accept a short rhythm with adjustable tolerance and show the matching pattern visually. Expose cue names and occurrences in the existing rules panel. Prevent same-tick recursion when a cue changes its own track.

### Delivery order and technical fit

1. **Prove the loop.** Build the drawer, transport, pitch and drum stamps, instrument previews, undo, save, reload and offline playback. Reuse the synth and mixer in `src/audio/core.js` and `musicEngine.js`. Keep the built-in A/B melodies in `tracks.js` supported. Their eighth-note token format cannot represent the full piano roll. Compile authored patterns directly into time-ordered note events. Offer **Remix a copy** for built-ins with generated accompaniment rendered into editable lanes.
2. **Prove the level.** Extend `src/editor/LevelSettings.js`, the existing zone inspector, `panels/rulesPanel.js` and `src/logic/actions.js`. Route style changes, temporary overrides, silence, intensity and release through `src/audio/director.js`. Fold the existing boss return timer into cancellable transitions. Reuse the two-deck bar changes and adaptive stems already in `musicEngine.js`. A music-only zone must work in a new level with just a start and floor.
3. **Prove an arrangement.** Ship linked patterns, clips, mixer, automation, recording with count-in, custom synth patches and section cues. Add a test bench with speed, danger, water and time sliders. Scrubbing the preview cannot fire live rules or touch save data. Unlinking a repeated clip must preserve its current sound. Show how many copies will change before editing a linked pattern.
4. **Prove portability.** Add a project song shelf to title, cutscene, level and rule pickers. Support standalone song exchange with credits, project bundling, MIDI import and export with a preview of unsupported events, and offline WAV rendering of a chosen arrangement. Keep score sharing independent of rendering audio.

**Storage.** Use versioned `level.ext.music` data with stable song, clip, patch and cue IDs. Preserve the existing track field. Store note start and length as integers at 480 ticks per quarter note, velocity, pitch and optional expression. Hold one copy of each pattern. A clip references it with start, length, repeat count and transpose. Store adaptive mappings separately. Use `SetExt` and `Batch` in `src/editor/History.js` for publishing and updating references together. Keep granular undo in the drawer to avoid cloning an entire score per pointer move. Autosave drafts separately and offer recovery after interruption.

**Sharing.** A single level export includes the transitive closure of referenced music, even if the music came from a larger game. Project export deduplicates identical assets. Import remaps conflicting IDs, rewrites references, validates lengths, finite values and event counts before allocation, and reports missing patches with an audible fallback. Keep imports data-only. Offer portable files when a score is too large for a share link. Never silently discard tracks to fit a limit.

**Timing and performance.** The existing `src/audio/beat.js` clock follows simulation time at 60–200 BPM in three or four beats per bar. Keep that clock authoritative for gameplay, including muted and headless runs. A song previews at its own tempo. On assignment, offer to fit it to the level or explicitly adopt its tempo with a warning listing affected mechanisms. A zone must never retime a jump. Schedule synth voices on Web Audio time using the existing 50 ms poll and 200 ms look-ahead. Cancel future voices on seek or replacement, clear stale work on suspension, and realign on resume without replaying a backlog. Decode only active patterns, share effect buses, draw visible bars only and lazy-load the editor. Profile before introducing tighter voice limits. Show overloads and offer to prerender stable layers locally.

### Release checks

Extend `dev/qa/w3_audio.test.mjs` for clock and scheduling assertions. Pair those with browser playtests in Firefox on Windows and Chromium. These are acceptance targets.

- A new maker creates an audible two-bar loop, puts it in an empty level and reopens it offline. No NPC, sign or other audio piece is required. Cancel restores the prior track, volume and play state.
- Draw a chord, triplet, tied note across a loop and late snare. Switch views, undo, redo and exchange the file. Compare decoded note events and cue IDs before and after.
- Cross the greenhouse boundary repeatedly, teleport during a fade, win a battle after leaving and restart. Verify active sources, deallocated decks and cue counts. No obsolete theme returns.
- Replay a beat-block course with music muted, sound unavailable, a busy render frame and a background-tab interruption. The same simulation ticks produce the same platform and hazard states.
- Test the busiest arcade scene with the original soundtrack and again with a dense authored arrangement. Record median and 95th-percentile frame time, audio scheduling misses, active voices and retained memory after ten restarts. Keep visual settings identical. Investigate any audible gap, growing node count or material slowdown before release.

---

## A year in one village

Directed design proposal for the existing level maker. The examples and quantities below are proposed work. They describe how to test each improvement.

### First playable example

Build a lane with one meadow, a pond, a bakery and two houses. Set the clock to the computer's local time. At 17:00 on the first Friday of autumn, the baker closes the shop and carries a pie to the square. Rain moves the gathering beneath the arcade. In nearby grass, Heximp becomes more common at dusk. A player can follow an individual that appeared before dusk and still encounter that same pet. Donate a dusk catch and the curator mounts it in the window. A music box plays the maker's fair theme, with the same melody audible through the bakery door. The following morning the square clears, the mount remains and the baker mails a recipe.

The maker can jump to each moment on a preview timeline without waiting for Friday. Deleting the baker, pond, music or houses leaves the encounter rule working. A completely separate three-piece level can use that same meadow.

### 1 · Give the world one calendar

**Current behavior.** `src/systems/clock.js` wraps hours at 24 and emits four phases. Dawn starts at 05:00, day at 07:30, dusk at 17:00 and night at 19:30. Home has its own phase calculation, a 06:00 rollover, sleep and daily work in `src/kits/home/index.js`. Plots and town boards can configure the clock. `src/systems/weather.js` already supports temporary zones over ambient weather. Preserve those capabilities.

**Maker controls.** Add a Calendar tab to world settings. Show the next seven days as draggable cards. Clicking a card previews sky, weather, visitors, stock, wild chances and active rules. Include a searchable “What changes next?” list. A level inherits its game calendar unless explicitly assigned a local one. Keep existing levels on their old settings until the maker opts in.

| Source | What advances it | Example |
| --- | --- | --- |
| Computer | Local civil time, including while the game is closed. Optional fixed time zone for a shared festival. | Visit the night market after dinner. |
| Simulated | Saved date plus active play time, adjustable day length, beds and skips. | One 20-minute day across several levels. |
| Story | Maker actions set date, advance days, set season or freeze the current moment. | Bring spring back by clearing the ice tower. |

Offer real months with editable season boundaries, including southern hemisphere presets, or custom seasons with names and lengths in simulated and story mode. A manual season override changes season conditions without falsifying the date. Show its source and an explicit release action. In computer mode, a bed restores health without changing time. Disable time-changing controls with a plain explanation. Display the next opening in local time. Never silently advance the calendar to satisfy a quest.

**Rules.** Expose conditions for date, weekday, first or last weekday of a month, inclusive date range crossing New Year, hour range crossing midnight, phase, season, festival, weather and named story flags. Distinguish “while true” for lighting or available stock, “when this starts” for a bell, and “first visit during this window” for a gift. Provide repeat settings per occurrence, per day, once per save or each entry. Show the next three matching times and flag impossible dates. Support the same conditions on existing rule actions, including music, spawns, dialogue, doors and signals.

**Clock contract.** Read time once for the world and derive the displayed date, season, phase and separate service day. Midnight updates the date. A configurable reset hour, initially 06:00 for Home, advances crops, deliveries, stock and requests. Keep one saved record per calendar and occurrence for rewards. On resume, recompute continuous conditions, aggregate eligible growth and pending mail, and show a summary. Skip missed transient effects. A repeated hour or clock rollback must not duplicate purchases, gifts or harvests. A skipped hour uses a maker choice of skip or deliver at next visit. Preview and replay inject their own time and never write player saves. Computer time is local and editable by the player, so avoid promising tamper resistance.

**Release checks.** Test 05:59 to 06:01, a nap across dawn, a bed followed by a level transfer, February 29, year rollover, clock rollback, both daylight saving transitions, and reopening after 400 days. Confirm one growth update per eligible service day, bounded processing on resume and no duplicate claims. Verify an empty calendar level works without a plot, dial, noticeboard or weather vane.

### 2 · Let the same conditions change encounters and village life

**Encounter grass.** The current `src/kits/battle/world/overworld.js` parses a weighted table when creating a zone. Add an optional “When” drawer below each base table. Give each row an action of add species, change weight, remove species or replace table. Apply rows in displayed order. Show the resulting percentages and the matching reasons beside the preview clock.

For example, start with Tumblet weight 3 and Heximp weight 1. At dusk, multiply Heximp by 3. When raining, add Deckcrab weight 2. A rainy dusk yields 37.5%, 37.5% and 25%. Let makers explicitly choose “no encounters” for a closed habitat. Warn on an accidentally empty table. Preserve the existing fallback for old zones. Refresh on relevant condition changes only. Visible roamers keep their identity until caught or naturally despawned. Hidden encounters sample at the encounter step. A battle keeps its starting conditions until it ends.

**Nature and weather.** Extend existing time and weather filters in Home fishing and bug data with seasons, tide and calendar events. Show sightings in the museum log by habitat, with hints from residents. Let makers keep rare species secret. Add season-specific weather probabilities, a seeded weekly forecast and date exceptions. A covered room suppresses falling rain and wind inside without changing the forecast outdoors. A pond can freeze with a marked safe fishing hole. Warn before a scheduled change would strand a player on ice. Allow gardeners to turn on rain barrels and greenhouse beds. Keep ordinary crops safe when the player is away.

**Pets and companions.** After starter confirmation, show the new friend walking out beside Lad. Expose a party pin to choose a follower or hide it. Preserve this across doors, restarts and travel. Give followers safe catch-up points after ledges and teleports. During kart races, use a passenger pose where supported and restore walking after dismount. A follower can sniff out a dig field or curl up in its own basket. Neither behavior grants items without a configured reward. Verify the same flow in an empty level and with a separate RPG companion.

**Residents and shops.** Extend named village spots with alternate locations for rain, holidays and blocked routes. Let any NPC reuse a schedule independently of Home. Show opening hours and a route hint on closed stalls. Stock rows can be daily, seasonal, quest-bound or always available, with visible quantity and restock dates. Keep persistent Home money and per-level vendor sparks separate unless explicitly linked. Validate stock prerequisites before publication. A sale interrupted by closing time must complete once at the displayed price or cancel without charging.

**Stories and exploration.** Extend the RPG quest sentence cards with a scheduled visit, a named donation and a decorated room objective. Use ordinary saved flags for consequences in the exploration map, such as an innkeeper unlocking a shortcut after the fair. Extend the quest doctor to identify a required event that expires before its prerequisite, a permanently closed return route and impossible weather combinations. Offer an alternate objective, recurrence or deliberate expiry. A rare reward may require returning next winter. Main-story gating should show that wait to the maker before publication.

### 3 · Build houses from ordinary terrain pieces

The existing `home_room` supplies an indoor shell, door gap, cutaway, wallpaper, flooring and furniture adoption. Keep it useful. Add a house preset that places an editable group of ordinary walls, floors, corners, roofs, foundations, windows, doors, steps, railings, porches, chimneys, shutters, trim and signs. Every module also appears individually in the terrain palette. A facade can be scenery, a walk-in building or a door to a linked room.

Start with a half-timbered bakery, tiled courtyard house, seaside stilt cottage, brick townhouse, glass conservatory and mushroom lodge. Swapping style preserves openings, footprint, chosen interior finishes and furniture. Expose each wall face separately. Let players choose plaster inside and brick outside, then paint only the north wall. A whole-street brush changes matching trim without touching interiors. Save a furnished building as a reusable group and allow ungrouping without geometry changes.

Give every new room a persistent ID. Existing rooms with shared names must keep their old shared layout unless explicitly separated. Duplicating a house creates independent storage and furnishings by default. Offer an intentional shared layout option. Doors reserve swing and landing space. A resize previews any displaced objects and moves them into storage only on confirmation. Roofs and near walls fade for the camera while preserving collision. Rain, sound and light follow the doorway. A visitor entering the shop hears its music fade in without restarting the lane's beat.

**Release checks.** Place one window wall and one staircase with no Home components. Verify rotated openings, player and follower clearance, climbing, roof collision and camera return. Duplicate a decorated house, change one wallpaper and reload. Confirm distinct interiors, working undo, unchanged old saves and a usable exit after a style swap. Build a street of 30 homes, compare frame times and memory with identical camera paths, and batch repeated static materials while preserving independent doors, lamps and edits.

### 4 · Make furnishings worth finding

The catalogue in `src/parts/kit_home.js` describes 400 existing pieces. Target 240 additional distinct objects in staged collections. Count a new silhouette or function once. Finishes and recolours are variants. Each piece needs a palette entry, size, placement surface, interaction description, shop or crafting source, and a preview in daylight and lamplight.

| Collection | Target | Examples and uses |
| --- | ---: | --- |
| Spring | 24 | Rain-chain basin fills a watering can, blossom trellis, seed library, hatchling lamp |
| Summer | 24 | Hammock, folding beach counter, firefly screen, shaved-ice cart using harvested fruit |
| Autumn | 24 | Cider press, leaf-print curtains, squash lantern, quilt rack displaying a player's pattern |
| Winter | 24 | Boot warmer, frosted picture window, midnight countdown clock, tabletop snow village |
| Everyday | 48 | Modular counters, dish racks, shelving, children's desks, laundry lines, pet beds, coat hooks |
| Luxury | 32 | Grand piano playing a saved composition, marble bath, silk canopy, stained-glass skylight, mechanical chandelier |
| Oddities | 32 | Upside-down aquarium, moon-phase mirror, migrating bookshelf, teapot elevator, singing staircase |
| Village and work | 32 | Bakery displays, awnings, bus shelters, benches, produce stalls, museum cases, maker's workshop |

Launch the first set with one complete furnished bakery, including unglamorous filler such as flour bins and drying racks. Add filters for footprint, wall height, surface, verb, season, price and owned quantity. Let players try a whole room arrangement and buy only missing items. Protect the door path, support layered rugs and shelf slots, and undo a group move in one step. Keep earned seasonal objects usable all year. Let the town fair provide exclusive finishes and the ordinary shop offer alternate versions.

**Acceptance scene.** Put a playable piano, a pet bed and a pie counter on a plain slab. Their basic verbs work without a plot, another actor or a nearby sign. If a custom song, recipe or pet is unavailable, show a specific fallback. Then import the same three objects into a home and verify ownership, placement, music and inventory survive a seasonal rollover and save reload.

### Order of work

1. Stabilize standalone interactions, follower visibility and readable battle controls. Test keyboard-only use, remapped inputs and long move labels at 800 × 600 and browser zoom.
2. Ship one calendar preview and one conditional meadow. Use the same clock for the pond, baker, quest and forecast. Validate both a bare level and a multi-level save.
3. Build the bakery from reusable terrain modules, furnish it and connect a music cue. Establish save migration and rendering measurements before multiplying the content.
4. Expand styles, festivals, furniture, museum collections and quest templates in playable groups. Test every group independently and in the full village. Record frame-time percentiles, input latency and retained memory alongside visual comparisons.

---

## A companion on the road

Design proposals for Palbound, custom levels and Shelf Scuffle. Priority 0 describes the minimum acceptable play experience. Items are design targets and test cases, independent of what has shipped.

### Priority 0 · From the pedestal to the first encounter

**The first walk.** After a player confirms Heximp, the pedestal goes dark and Heximp hops to Lad’s side. A brief prompt explains “Change who walks with you in Party.” The existing Lead the party button in `src/ui/battle/screens.js` already reorders the six saved records. Start by using the first able member, retaining its nickname, species and shimmer. Later allow a walking companion pinned by record UID without changing the battle lead. Show a footprint next to that pet. If it moves to storage, explain why the lead takes over.

Reuse the model and animation helpers in `src/kits/battle/world/overworld.js`. Follow a short, bounded trail of Lad’s safe footprints, interpolate turns and pause at a small stopping distance. Rejoin with a tiny puff after warps or missed jumps. Ground pets hop, winged pets bank, floating pets bob. Never press switches, block doors, activate encounters or need a physics body. Hide the follower during battle, mounts and death. Restore it once on return. Offer a visibility switch for precision courses.

**The first battle.** Let the field show the two pets. Show the current decision clearly in the lower panel. Keep species, current HP, status and the active decision visible. At narrow widths collapse older log entries behind History, put the most recent result above the menu and let descriptions wrap. The wild menu in `src/ui/battle/battleHud.js` has five commands. Budget for all five including Run away, the title, shortcut badges and footer. Do not size the entire panel to a single fixed height. Separate commands from details so focusing a long move description cannot move the target under the cursor. Give keyboard, controller and hover the same move preview. Keep disabled actions readable with a reason.

For the first turn, make the wild pet's current hearts and mood legible next to Befriend. Preview the heart gain or range based on the actual tool, affinity and status calculation. Show how many treats remain before spending one. A full party should explicitly name the destination box. Full storage should warn before any consumable is spent. After battle, summarize one cause and one consequence, e.g. “The spicy treat was a favourite. Heximp joined your party.” Include written labels for type advantage and status so colour and sound are optional.

**Release tests**

- Start with terrain, a spawn and a pedestal. Cancel, reopen, confirm and walk. Repeat in Button Lane Lab. Turn sharply, ride a moving platform, die, retry, change the lead, deposit it, reload and visit a map without a battle prop. Count visible companions and live models after twenty swaps.
- At 800×600, 1280×720 and 1920×1080, including 125% browser zoom in Firefox and Chromium, exercise wild, trainer and forced switch menus. Use a six-pet party, long names, a disabled move, two statuses, an empty bag and a full box. Check button text bounds, reachable focus, shortcut collisions and log readability. Escape must return to the prior choice without spending a turn.
- Confirm that battle presentation, animation speed, history and companion visibility leave the same seeded battle result and rewards.

### Priority 1 · A grove worth revisiting

The existing `bt_zone` controller parses its table at creation and uses weighted rolls for roaming, rustling and hidden encounters. Keep the current simple list as the default. Add an optional **When** section with condition rows built from the same clock, weather and rule flags used elsewhere in the maker. Each row names an action, a priority and a condition. A preview shows the active rows, effective odds and level ranges at a chosen moment.

| Maker action | Condition | Effect in a teaching grove |
| --- | --- | --- |
| Default table | Always | Tumblet 60, Digby 40 |
| Replace | Dusk or night | Heximp 75, Digby 25 |
| Add | Autumn rain | Deckcrab weight 25 |
| Adjust | Restored the bridge | Double Digby’s weight |
| Pause new encounters | Festival parade active | Keep visible creatures until they leave |

Apply the highest-priority replacement first, then additions and multipliers in displayed order. Warn on tied replacements. Normalize once. Autumn rain at dusk before the bridge repair gives 60% Heximp, 20% Digby and 20% Deckcrab. Empty eligible lists can deliberately mean quiet grass. Distinguish a deliberate pause from a misspelled species. A preview should highlight the latter and suggest a valid match.

Invalidate cached weights at a condition boundary. Let creatures already visible keep their identities until they leave. Lock a rustling patch's contents when the patch appears. Hidden rolls use the time of the step. Snapshot the arena, weather, time and music when the battle begins. A clock crossing midnight must never change an opponent mid-turn. Avoid checking the computer clock separately in every patch on every frame.

**How the player learns.** Add habitat sightings to the existing almanac. First sight records the place, weather and broad time window. A second sight adds a behavioural clue. A local guide can disclose one missing condition. Players can place a reminder in the game calendar. Let makers provide alternate access through an event or shelter when real-world availability is restrictive. In the maker, scrub midnight and leap day on a preview clock without granting rewards or changing a save.

**More interesting rematches.** Give each captain an optional second team keyed to a badge, paired captain victory, weather or story flag. Show the tactical premise before accepting. A rematch can change one rule at a time, such as a rainy surface with a specialist opener. Separate one-time prizes and repeat practice awards. Preserve the two valid captain orders. Test every team against early, middle and late player rosters, including parties without a specific starter. Track turns to first useful decision, faint chains, stalling and low-use moves by matchup.

### Priority 2 · Give the binder a place in the world

**Try a change.** The binder already offers a curve, legality checks, automatic completion, crafting, filters and export codes. Add a comparison drawer beside the current 20-card deck. Swap one card and show the changed opening hand options, early Battery costs and missing copies. Run both versions through the same small set of seeded draws. Explain the observed difference in counts, e.g. “You could play a Toy on turn one in 7 of 10 hands.” Label this as a sample. Let the player keep, discard or save a new version without consuming Lint.

**Learn at a table.** Use the card engine's existing clone, legal actions and turn simulation to stage a short puzzle from a rival duel. Nan Thimble asks the player to protect an edge Toy with one Nudge. Preview the threatened lane, allow one rewind in practice, then replay the result with lane-by-lane explanations. Practice runs receive no collectible rewards and never consume inventory. Save puzzles as initial state plus engine version, seed and actions. Validate them when imported.

**A reason to visit home.** A completed habitat page can unlock a display stand recipe. Show the player's chosen foil card, an encounter date and a tiny matching pet silhouette. A placed binder or table should work in a house, village square or blank course. A theme chosen in the music editor can play at the table, transition into the rival’s arrangement at the next bar and return to the room on exit. The duel clock must remain independent of the audio context.

**One calendar.** The card kiosk and swap board currently use a day derived from UTC milliseconds in `src/ui/cards/shop.js`. Route both through the same calendar as the grove. Preserve the old rotation for existing saves unless the maker opts in. Show when stock changes. Store claims per vendor and calendar period, keep an open offer stable through confirmation and do not grant repeat first-win rewards when a maker rewinds time.

### A playable integration test

Begin in Button Lane Lab. Choose a starter, meet the nearby card rival, then visit a grove at dusk. A guide hints that rain brings a shoreline visitor. The player befriends Deckcrab and unlocks a display for a village house. The same house doubles as the rival’s practice venue. Clearing the puzzle unlocks an arrangement of the grove melody. Returning at dawn changes the population and arrangement while preserving the display, collection and companion.

Build the route using existing rule events such as `petBefriended`, `duelWon`, `setComplete` and `cardGot`. Add explicit species, location and first-win filters where needed. Test each section on its own first. A missing optional music, calendar, house or card feature must leave a playable ordinary pet route. Full saves, cancelled menus and repeated visits must never duplicate prizes.

---

## Playing, racing and winning in Toybox

Design proposals for the existing play systems. These are plans and test criteria, not a list of shipped features. Start by making the result of each player action easy to predict. Then let makers combine those actions into courses, fights and games.

### 1. Get the fundamentals right

**Every standalone piece gets a three-piece test.** Place it on a slab with a start. Approach from either side, use keyboard and controller, cancel, retry, die, restart, duplicate the piece, and delete one copy. Compare the result with Sunny Summit. For a piece that needs a deliberate partner, such as a split gate, name that partner in the inspector and offer to place the smallest working example. A prerequisite should follow the level through export, travel and reload. Test a newly opened browser too, since entering a showcase first can leave a kit loaded.

**Show what Lad actually did.** Add an optional playtest strip showing the last three moves, input timing and contact normals. In Spin and Twirl the current move code checks a buffered jump during the active spin window. Teach that window with a highlighted segment under the spin icon. A missed attempt should say “Jump came before the spin” or “Spin ended before the jump” when the recorded inputs support it. Draw a small landing shadow on the next platform and show the expected landing area in the editor using the actual movement tuning. Flag a spawn whose standing footprint overlaps a ledge.

**Test tight spaces as a course.** Put two adjustable walls, a moving pole, a swinging rope and a net above safe ground. Allow immediate kick from the opposite wall while preserving the same-wall lockout. Preserve pole angle when vertical input resumes. Show a switch's accepted strikes as distinct symbols on its cap and in its inspector. A cone pressing a stationary wall into Lad is a separate case from Lad brushing a resized stationary cone. Log both contacts, the remaining gap and their relative motion when applying crush damage.

**Pass when** a recorded sequence alternates six wall kicks, turns fully around a pole, climbs vertically, and reaches the net at 30, 60 and 120 rendered frames per second. Verify ordinary landing and pound-only switches independently. A motionless cone causes no crush damage. Focus loss during movement, death, respawn, dialogue and a controller disconnect leave no stuck direction.

Implementation references include `src/play/player/moves.js`, `climb.js`, `tuning.js`, `src/play/World.js` and the school levels.

### 2. Give the maker control over difficulty and feedback

| Existing feature | Maker improvement | Concrete combination and check |
|---|---|---|
| Power suits and tagged surfaces | Select a suit to highlight compatible parts in the scene. Preview the available moves and show exactly when hits, time or a stripper will remove it. | Echo Bell opens a phase path. A missed jump returns Lad to a renewable capsule. Warn if losing the suit strands the player. Test a respawn halfway through. |
| Temporary spell terrain and elements | Give grown shapes a visible last-second warning, an editable expiry action and an option to wait until unoccupied. Show expected lifetime after modifiers. | Grow a pole to evade a flood or freeze an alternate crossing. Scale the climbing warning with Grove resonance. Expiry while climbing must release Lad safely once. |
| Enemy patrols and stealth | Let makers scrub a patrol and see which sounds reach each guard, where suspicion starts and what the guard remembers. Expose a condition for completing a room without reaching alert. | A tossed object attracts the guard while a quiet route earns a challenge medal. A decoy must preserve a curious guard's last known location after it vanishes. |
| Weapons, projectiles and style | Preview attack windup, hit area, recovery and the resulting style bonus. Let makers score a specific sequence while leaving ordinary damage untouched. | Deflect a projectile, vault the defender, finish with a dive. A lingering hitbox touching three times counts once per target for that attack. |
| Boss Builder and waves | Turn the existing patterns, modules, phase signals and weak rules into a draggable phase timeline. Preview the warning, impact, recovery, counter and safe floor. | A boss marks the floor, strikes on the next musical accent, then exposes a weak point. Disabling audio preserves timing and visual cues. End pending attacks on phase exit and death. |
| Mounts, stable and vehicles | Let makers preview a route with each mount's current bond, estimate stamina or fuel, and place recovery pads at failed segments. Offer standard stats for fair timed runs. | Ride to a dock, transfer to a boat, use a thermal to glide home. The checkpoint restores the last valid mode. Losing the boat never forces a full restart. |
| Weather, wind and water | Show effective wind direction, sailing reach and tide height at the selected time. Define a fallback route for a blocked crossing. | The low-tide beach shortcut becomes a boat lane at high tide. Freeze conditions at timed race start, keep free exploration live, and test both extremes. |

The relevant code lives in `src/parts/kit_suits.js`, `kit_combat.js` and `kit_vehicles.js`, alongside the style, stealth, stable, waves and elements modules in `src/systems`. Use the existing style, stealth, climb and boss phase events wherever possible. Adding a rule should never be required for basic movement or attacks.

### 3. Make speed readable

**Track seams and curbs.** Bake a long straight, a bank, a loop, a corkscrew and a split into one regression level. Inspect shared edge positions, normals, widths and stripe spacing at each socket. Continue stripe distance across connected pieces. Give adjacent surfaces one shared boundary and exclude hidden duplicate faces, including on scaled pieces. For distant stripes, use filtered coverage so a row of tiny tiles converges smoothly to its average color. Keep the close-up stripes sharp. Compare slow pans and full-speed video, including grazing views and the transition back onto terrain.

**The next bend should stay in frame.** Use the kart's forward and up vectors and a point farther along the selected ribbon. Smooth the camera orientation through vertical tangents. Give the player a track-relative view and a gentler roll option, with a preview during editing. On a branch, aim down the chosen exit. During a jump, track the predicted landing. Reset camera history on crane recovery. A camera volume can frame a dramatic spectator shot for replay without taking away steering visibility during play.

**Teach the course.** Let players restart a single sector with a rolling start, compare their best ghost, and see where drift release, boost or landing lost time. Keep practice ghosts separate from ranked runs. Let the editor trace the slowest standard kart and flag unreachable jumps or an AI line that clips a railing. Save route, class, weather and assistance settings with each record.

**Pass when** both directions of the test track work at slow, ordinary and boosted speeds. Verify no one-frame orientation reversal, no disappearing road ahead, no flickering edge seam and no checkpoint skip after a recovery. Test the camera reset button in free play, during an authored shot and immediately after leaving one. Show a lock indicator if the author has intentionally restricted camera motion.

Start with `stripedEdge` in `src/parts/kit_kart_track.js`, ribbon coordinates in `src/kits/kart/track`, kart orientation in `src/kits/kart/physics` and `src/play/camera`. Existing code already suppresses some faces and protects camera heading. Verify the remaining defects with recordings before changing those safeguards.

### 4. Connect records, practice and rewards

- **Challenges.** Extend course splits with labeled actions such as “clear the gap without taking damage” and “land a charged drift.” After failure, show the last successful split and offer a practice retry. Only a full run can replace a full-run ghost. Offer a creator's demonstration with optional button cues derived from the recording.
- **Arcade.** Allow Beat Tapper to use a marked rhythm track from the music editor. Offer a latency calibration tap and a visual metronome. Use the same notes at slower rehearsal speed, with separate scores. Give each cabinet an optional local tournament date, a target, and a display shelf for medals. A home cabinet and a public cabinet can share a named leaderboard by choice. Use the existing best-medal ticket calculation to avoid duplicate payouts.
- **Sports.** Attach a short drill to each table tennis opponent. Replay the exact serve that beat Lad and highlight the contact window. Use athletics medals in a school festival with relay splits and a final podium. Separate practice, assists and normal records. A calendar rollover cannot erase an active match.
- **Camera and story.** Let the player skip a victory pan while still granting the medal, opening the gate and recording the result exactly once. Return to the previous camera volume and clear held controls before handing back movement.

Start with `src/kits/challenge/course.js`, `src/ui/arcade/engine.js` and `prizes.js`, `src/systems/athletics.js`, `volley.js` and `director.js`.

### 5. Prove the improvements together

Build **Lantern Pier** as a small editable example using existing pieces. A practice board teaches the pole jump, the guard offers a stealth shortcut, and the regular route crosses the water by boat. A melody made from three easy notes becomes the signal for the boss's opening and a playable Beat Tapper chart. A timed lap around the pier earns a model boat for a shelf at home. In winter the scenery changes and the timed race keeps its recorded conditions. A maker can remove the cabinet, score board or home connection independently without breaking the route.

Measure the empty test, Sunny Summit, the busiest arcade room, the looping race and the pier on the same machine before and after changes. Record median, 95th and 99th percentile frame times, worst input delay, GPU draw calls, texture uploads and memory after ten restarts. In the arcade, test reusing identical attract-mode frames and avoiding texture uploads for unchanged or invisible screens while preserving each cabinet's own state. Compare fixed-camera screenshots, music timing, scores and simulated movement. Keep a performance change only if it preserves those results and improves measured cost. Include Firefox on Windows and Chromium in release testing.

---

## Make a village that survives a remix

Design proposals for the existing maker. The running example is a village with a ferry, a workshop and a winter light puzzle. Each feature below should be useful in a tiny level on its own. The village tests how well they work together.

### First pass • Make failures legible

#### A tiny stage for every part

Start with the Studio palette. A **Try this piece** action drops Lad on a safe slab with the selected piece, using the creator's current scale and properties. Show the action binding, the expected result and a reset button. For pieces with meaningful prerequisites, show exactly what is missing. A teleport needs a destination. A starter pedestal needs no other piece. A beam receiver can show an incoming ray from a temporary test lamp. Label any temporary additions and omit them from saves.

Use this same stage for automated checks. In a fresh browser context, load just that level, then compare with a copy containing a distant sign, a villager and a previously loaded showcase. Check module loading, visible state, prompt, action, rule emitted, collision, exit, restart and teardown. Repeat with reversed insertion order. A piece that works only after opening a particular palette page has failed. Keep test fixtures specific to each interaction rather than counting successful construction as success.

**Pass when** choosing a starter requires the same action in the blank room and the full sample. Opening a menu, changing a binding and returning to play immediately updates the prompt. Duplicating or removing an unrelated sign never causes a missed or double action.

#### Why did the ferry stay put?

Extend the Wire tool, F9 Log and Watch views and the editor's last-run log. Clicking the ferry highlights a short chain from the nearest bell through its rule to the ferry motor. A failing predicate shows actual and required values, such as “You rang at 17:59. The ferry runs from 18:00.” Distinguish a missing target, an event that never arrived, a failed condition, an exhausted once-only rule and an action superseded by another rule. Let the maker jump directly to the right field. Record the sampled decision for chance conditions once. Inspecting a rule must never reroll it.

Offer **Rehearse** with a temporary date, weather, inventory, checkpoint and song position. Preview time in a sandbox save. Event history, purchases and rewards stay there. For a duplicate of the whole pier, let the maker keep the shared festival flag while assigning new internal groups, destinations and wires. Show a list of external references before committing. Use a single History batch for placement and reference changes.

**Pass when** a designer can see the failed closing-time condition, rehearse a successful crossing, undo a cloned pier in one action and recover the exact original serialized level. The live save stays unchanged.

### Second pass • Give places more physical character

#### Sculpt the shore, then test it

Use the existing sculpt, ribbon, polygon, motion and water tools together. A maker selects a road and brushes a shoulder onto the adjacent height patch. Sample the actual ribbon edges, including bank and width. Preview cut and fill with hatched bands, feather distance, drainage direction and a lock for protected vertices. Where paths cross vertically, ask which deck touches the terrain. Preserve the lower tunnel. Expose the same edge anchors on modular steps, doors, house foundations and docks. Let a creator snap a facade onto a block without enabling home ownership.

Add **Walk the seam**. Display the runtime contact surface on a narrow strip beneath the cursor and show uphill, downhill, overhead and crouched clearances. Drag a player or kart silhouette across it and inspect the first failed contact. Preview low and high water, ice and currents only where the maker has enabled those variations. Let a submerged waterwheel drive a lift through existing rules. Keep decoration independent of whether a place is traversable.

**Pass when** a tilted roadway meets the sculpted shore without a hidden step, a low ferry clears the bridge at the selected tide, a doorway cut through the facade is usable from both sides, and undo restores both meshes and contacts. Round-trip the same scene through the share codec and repeat.

#### Explain dangerous motion

Add a short contact recording around damage or respawn. Draw the previous and current positions of each touching surface, the contact normals, the remaining escape space and the actual damage source. A static cone touching a floor must never count as two closing surfaces. Distinguish a lift carrying Lad, a retracting ceiling, two approaching walls and a player already intersecting geometry at spawn. Provide **Move start to safe ground** as a preview with undo. Do not silently relocate intentional challenge starts.

Expose optional material responses through the existing motion and rule panels. A bell rings harder after a longer fall. A weighted awning sags under a heavy crate. A slide gate yields under a defined force and resets at a named checkpoint. Let the inspector show the actual measurement alongside the threshold.

**Pass when** walking into a resized stationary cone causes no crush damage, a true closing pair injures once per crush episode, opening a gap releases Lad, and replay gives the same result across frame rates.

#### Workshop windows as puzzles

The puzzle runtime already shares a grid model with the solver. Extend it with author-defined starting variants. A stained-glass wall acts as a beam filter. A seasonal shutter starts open in summer and closed in winter. A clockwork mirror has an adjustable initial angle. Freeze external choices on room entry by default. A maker can explicitly choose to restart on a changed condition, with a warning before progress is discarded. Keep free-running changes outside claims of proven solvability.

Run the existing solver once per distinct initial state and show the shortest solution, search limit or blocking issue for each. Cache by normalized room and initial state. Highlight the first divergence between two solutions. Let makers convert a step into a hint given by an NPC, visible as floor markings or played as a short musical phrase with a visual equivalent. A solved window can light the real village, open a ferry stop and unlock the same window as a home decoration. Separate the reversible local room state from the once-only reward.

**Pass when** a blocked winter variant is identified by name. A capped search reads “Unverified.” Undo and reset cannot duplicate the window reward. Changing the computer clock midway through solving never silently changes the room.

### Third pass • Carry discoveries through a whole game

| Existing surface | Proposed improvement | Acceptance scene |
| --- | --- | --- |
| Game Board, Unlock Rules and Game Doctor | Inspect a route as a first-time visitor, returning player or visitor who missed an event. Show the earliest reachable save and a route back from one-way travel. Explain permanent locks separately from scheduled waits. | The last ferry has gone. Doctor identifies the island that would strand Lad and highlights a proposed overnight path. |
| Dialogue and cutscene editors | Put speakers, doors, camera framing, sound cues and text on a common preview timeline. Show persistent effects separately. Skipping applies the same final world changes exactly once. | Skip during a gift exchange. One pet joins, one gate opens and the correct music resumes. Reloading gives no second gift. |
| Title designer, maps and HUD | Let a creator reuse a small set of readable theme tokens. Preview a rainy title, seasonal map pins, long place names, controller prompts and the densest battle screen on one sheet. | At 800 × 600 and 1280 × 720, with enlarged text, every action name and cost remains reachable without overlapping the confirmation area. |
| Particles, lights, weather and photo mode | Bind the existing pooled effects to a named emitter, surface or moving anchor. Preview indoors, in rain and against both bright and dark skies. Separate optional flourish from a persistent gameplay cue. | Steam follows the ferry. The departure signal remains readable with effects reduced, the camera looking into the sun or the particle pool saturated. |
| Share, import and remix | Preview the dependency list for a selection, including groups, local switches, dialogue, linked entrances, song references and reusable furniture. Offer a portable copy or a link to an existing project asset. Show missing references and estimated size before export. | Import two copies of a workshop into an empty project. Each switch drives its own shutter. Their shared song appears once. Old share codes still open. |

### Teach through use

Extend the School engine's observed-state lessons with a short task that starts inside a copy of the maker's level. **Give the bell a job** asks the player to wire a bell to a gate, add a night condition, rehearse both outcomes and follow the trace back to the rule. Demonstrations use temporary changes that are undone. Let the maker keep a working variation as a stamp. A lesson should also accept an equivalent solution using a group or a signal.

Give each movement lesson a compact sequence of recorded input edges and required movement events. Render the current binding on signs from that same data. Test the claimed move with and without the final input. Check that Lad can stand still at spawn, complete the demonstration and return after a missed jump. A ground-pound lesson should refuse an ordinary landing if it teaches the stronger impact. An instructional error is a failed test even if a skilled player reaches the goal another way.

Provide keyboard routes for every drag operation, focus restoration after popups, shape and label alternatives for colour puzzles, captions for beat cues, independent camera shake and flash controls, and a predictable way to replay spoken or timed instructions. Test changing bindings while the lesson is open. Check that a held key at focus loss does not leak into play after returning.

### Performance work throughout, full comparison at release

The existing release notes report Hero Camp timing differences with and without rendering. Those runs do not establish the cause of Arcade lag. Record an Arcade baseline before changing it. Keep the browser, content, resolution, shadows, effects, draw distance and input path fixed for comparisons.

1. **Measure the player's route.** Start cold, enter Arcade Shelf, turn across the cabinets, start a game, return, visit the prize desk and repeat ten times. Use a second route through the busy yard, a kart loop, a particle-heavy battle and a large editor selection. Record load-to-control time separately from frame intervals, 50th, 95th and 99th percentiles, stalls above 50 ms, input-to-visible response, draw calls, triangles, live textures and memory after teardown. Separate simulation, script, layout, shader compilation and rendering. Record the browser, GPU and hardware acceleration status.
2. **Work on the measured bottleneck.** If identical geometry dominates, inspect the existing 48 m static batches and actor instances before adding another batching layer. If editing a small prop rebuilds a large chunk, isolate the changed range. If inactive cabinet displays dominate, reuse an identical rendered frame only while its visual inputs are unchanged. If HUD layout dominates, update changed values together and avoid measuring after each write. If transitions stall, prepare the next known assets during idle time while preserving cold loading for unused systems.
3. **Protect correctness.** Verify matching camera frames, sign legibility, occlusion, contact traces, encounter outcomes, animation timing and music transitions. Repeat on hardware-accelerated Windows Firefox and Chromium, recording software-rendered runs separately. Report regressions alongside gains, including memory growth and extra startup cost. Never treat skipping effects, reducing geometry or lowering resolution as a successful optimization under this brief.

A useful first target is a 20% reduction in Arcade's measured 95th-percentile frame interval on the same machine if it misses the 60 Hz frame budget. Publish the before and after measurements even when the target is missed. No speedup is claimed here.

#### Implementation references

Begin with `src/editor/tools/wireTool.js`, `src/editor/History.js`, `src/logic/Rules.js`, `src/ui/hud/rulesDebug.js`, `src/terrain/ribbon.js`, `src/terrain/heightfield.js`, `src/collision/CollisionWorld.js`, `src/kits/puzzle/model.js`, `src/kits/puzzle/solver.js`, `src/editor/game/GameDoctorPanel.js`, `src/core/share`, `src/school/engine.js`, `src/gfx/particles.js`, `src/play/staticBatch.js` and `docs/PROGRESS.md`.
