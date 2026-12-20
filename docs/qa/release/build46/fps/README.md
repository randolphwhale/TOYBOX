# Build 46 • first-person play

The [maker guide](Maker-guide.md) covers controls, tuning, supply rules and the three connected ranges in [Three Bell Run](three-bell-run.level.toybox). This report records what I exercised and what each result means.

## Game worlds

The [integration run](checks/integration.txt) used the Build 45 game with the Build 46 equipment, view, controls and hand changes through `374a8b3`. All 22 scripts exited successfully. The initial letters H, I and J below identify separate offline packages. J corresponds to this game-world run. The Vite build produced 52 offline modules, 19,535,030 bytes. The chunk test found no static lazy import or cycle among 1,068 files.

| Check | Observed result | Coverage limit |
| --- | --- | --- |
| [Contact and damage](checks/combat.txt) | 87/87. Fired every gallery weapon at a dummy. Checked line penetration, bank shots, explosive splash, seeking, knockback, range, wall stops, ordinary and timed reloads, tuning, caches and lookout damage. [Stock measurements](checks/combat.csv) | Direct hits and scripted interactions. The first hit column excludes later splash. |
| [Launch direction](checks/rays.csv) | 565/565. All 113 ranged items fired in five worlds covering a floor, wall, sphere side, sphere south and cylinder. | Measures initial origin, direction, projectile count and resource use. A correct launch alone does not establish a good effective range. |
| [Camera and cover](checks/models.csv) | 2,943 visible poses on 256 handhelds. Another 45 scoped poses intentionally hide the weapon. Open ground, a wall, a slanted wall and a door jamb. | Projects geometry into the camera, with narrow, standard and wide lenses in the open case. No judgement of art quality is inferred from passing projection. |
| [Grips](checks/grips.txt) | 274 palms on 256 idle models and 12 further contacts through draw, release and reset. Seven paired poses. Longbow and Flame Bow nocks checked in first and free views. | Mesh contacts and string endpoints. Hands can still intersect an ornament. |
| [Assemblies](checks/assembly.csv) | All 256 passed after [75 failures before repair](checks/assembly-before.csv). Five independent pairs, two paired implements joined by their geometry and one deliberately linked flail. | Tests actual triangles between visible mesh nodes with a 0.002 m tolerance at rest. It cannot detect disconnected shells inside one geometry, hidden ornaments or clipping through the wielder. |
| [Input](checks/input.txt) | 11/11. Arrow and IJKL schemes, mouse taps and hold, remap, old input bits, focus loss, swap of profile and both trigger directions in first and third person. | Controller input is simulated. |
| [Gravity](checks/gravity.txt) | 36/36. Six directions each for an open relay, covered relay, supplies, Sniper Nest, Fan Battery and changing zones. | Deliberate local-gravity fixtures. Moving or overlapping fields need further play. |
| [View changes](checks/zones.txt) | 20/20. Inspector properties, saved lens, clip and zoom cleanup, free, side and overhead transitions, malformed values, teleport facing, retry, recovery and travel through GameRunner. | Includes crossing into a destination without the first-person kit. Quest and party state are separate checks. |
| [Particle visibility](checks/particles.txt) | 84/84. Seven pooled shapes, four lenses and three camera rolls. | Checks projected size and visibility of instances near the eye. This cannot measure GPU time. |
| [Three Bell Run](checks/travel.txt) | 8/8 routes. The authored file and its generator agree on all 296 parts. Both keyboard profiles finished at simulated 20, 30, 60 and 120 Hz, collecting 27 central coins. | Ordinary movement and attack inputs. Six higher coins remain optional. |
| [Pressure and recovery](checks/pressure.txt) | 7/7. The first shot injured at 3.45 s and the next at 9.23 s, after recovery. Dodging, breaking sight, running dry and refilling worked. A missed sequence in each later range killed the player and returned them to the checkpoint. Aurora cleared with a normal reload. | A scripted route can demonstrate difficulty spikes and softlocks, but does not establish a first-time player’s success rate. |

## Iterations

Early builds placed several staves above the camera or over the centre ray. A near door frame could hide the whole hand. The final pose uses the actual weapon bounds, follows the eye rotation and retracts at close cover. Repositioning the ammo card left space for the grip. A first-person draw now travels with the bow’s string. The two heavy Realm swords use both hands.

Palm contact alone missed loose hardware. The assembly pass found collars suspended above a shoulder, disconnected spouts, handles, shafts, crossbow strings, fork tips and detached decorations. Examples include the tape launcher, twin tonfas, scythe, watering can and folded-paper cannon. The repair uses the actual origin of each primitive. The Sky Anchor Flail has six interlocking links through its eye. The linked-chain test checks both tube clearances.

Launch tests exposed custom weapons bypassing the first-person ray. Aimed attacks now keep their own projectile, drawing time and charge cost while sharing sight origin and tuning. The tuning tests also caught cache capacity double-counting the magazine. The relay cooldown keeps pellets from one volley from completing a chain. Earlier browser passes exposed a pointer-lock recenter delta and a disappearing ammo prompt after a remap. The packaged game was exercised again after those corrections.

## Offline browser runs

Each browser opened the single HTML file from disk in an offline Playwright context. Keyboard, mouse and editor actions use browser events. The driver stops the automatic animation loop, advances the game in fixed 1/60-second steps and renders chosen frames with shadows disabled. It loads a range with a known stand for measurements and uses the actual import file chooser for Three Bell Run.

The [Chromium H run](checks/browser-H.txt) used Chromium 151 and SwiftShader. The [Firefox H run](checks/browser-FFH.txt) used Firefox 153 and llvmpipe on a private X display. Both passed seven groups, with no page errors or external requests. These earlier packages include first-person gameplay, reload remapping, timed carbine reloads, the historical and futuristic gallery, seventeen earlier handhelds, six charge actions, cover, tuning in the editor and the import route. They precede the custom zone lens, HUD move and final assembly pass.

The [Chromium I run](checks/browser-I.txt) covered the keyboard controls, 30 handhelds in the gallery, a real inspector lens change to 58° through a serialized zone, first → free → first and the import route. It passed 4/4. Screenshots confirmed the restored right-side weapon card in free view, left-side card in first person, visible string pull and centre timing cue. The temporary Tab hint in an editor test can still overlap a wrist. That hint is absent from a shipped game.

The [Chromium J run](checks/browser-J.txt) passed 8/8 groups on the assembly revision. The [Firefox J run](checks/browser-FFJ.txt) passed those same eight and a ninth that rendered all 256 handhelds in first-person WebGL. Both runs crossed the lens and HUD boundaries and completed the imported course with six timed shots, nine distinct signals and 27 coins. Each reported zero browser errors and zero external requests. Package J has SHA-256 `75fd63cad516de79fd3a9bc2758deb6bdad1d19319ff67a85b41ac263a68eac9`.

Both browsers locked the pointer and exercised click and hold. Chromium J reported a 0.0128 rad drag. Firefox’s automated locked movement delta was zero. A physical mouse on Firefox, controller hardware, Safari, native macOS layouts, high-DPI scaling and frame pacing on a hardware GPU remain unverified by this report.

## Visual review

![Cinderstring Bow drawn in the offline editor test with charge ring and the left-side equipment card](checks/Cinderstring.png)

The drawn arrow and its string follow the right hand. The ammo card stays clear of the bow, but the temporary editor key hint crosses the right wrist. The Period key under the weapon name is hard to see at this size. Both need attention in the older equipment review.

I inspected all 16 Firefox J contact sheets. The sheets capture the right 320 × 320 pixels of a 600 × 376 game view at rest, including 20 pixels left of centre. They omit the DOM interface. An off-hand implement can fall outside that crop. The visual inspection adds these findings to the geometry tests.

| Sheets | What the rendered pose showed | Follow-up |
| --- | --- | --- |
| 01–04 | The Sky Anchor Flail chain reads clearly. The Golf Club and Hockey Stick place the hand by the striking end. Several Crumb launchers hide most of the fist. | Reverse club grips and move the hand below the launchers. |
| 05–08 | The Dune Bow appears to rest against the string. A thumb breaks through the Cocoa Flask and the fan and star have flickering overlaps. The ukulele and keytar are edge-on. | Check the bow socket, grip solid handles and present instrument faces. |
| 09–12 | The Lantern, Trap Kit and Prospector’s Pan have handles away from the grasp. Several larger guns rest on a single hand. The two-handed greatswords read as heavy. | Check handle placement, hand clipping and support arms. |
| 13–16 | The Putter repeats the golf grip issue. The camera and smoke pellets have visible finger intrusions. Two Stomp launchers appear identical. The Boom Box shows a blank back. | Distinguish the silhouettes, expose the instrument face and check the intended launch axis. |

These are open findings at the Build 46 checkpoint. See [rendering contact sheets](Maker-guide.md#rendering-contact-sheets) for the exact capture command.

## Reproduce

From the source directory, use the project’s documented dependency setup. For full projection, launch and assembly tables, add `--csv path.csv` to the corresponding command. The browser script accepts `--only gallery,zones` to isolate groups. Add `--all-grips` to capture all handhelds from the rendered WebGL buffer. Use a WebGL-capable desktop or virtual display for Firefox.

```sh
for test in assembly grips zones gravity input combat models rays pressure travel particles
do
  node "dev/qa/fps46_$test.mjs" --all || exit 1
done
node dev/qa/fps46_browser.mjs --browser chromium --file ../Toybox-Builder.html --out ../chromium-range
node dev/qa/fps46_browser.mjs --browser firefox --file ../Toybox-Builder.html --out ../firefox-range --all-grips
```
