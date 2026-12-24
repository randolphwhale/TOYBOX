# Playing, racing and winning in Toybox

Design proposals for the existing play systems. These are plans and test criteria, not a list of shipped features. Start by making the result of each player action easy to predict. Then let makers combine those actions into courses, fights and games.

## 1. Get the fundamentals right

**Every standalone piece gets a three-piece test.** Place it on a slab with a start. Approach from either side, use keyboard and controller, cancel, retry, die, restart, duplicate the piece, and delete one copy. Compare the result with Sunny Summit. For a piece that needs a deliberate partner, such as a split gate, name that partner in the inspector and offer to place the smallest working example. A prerequisite should follow the level through export, travel and reload. Test a newly opened browser too, since entering a showcase first can leave a kit loaded.

**Show what Lad actually did.** Add an optional playtest strip showing the last three moves, input timing and contact normals. In Spin and Twirl the current move code checks a buffered jump during the active spin window. Teach that window with a highlighted segment under the spin icon. A missed attempt should say “Jump came before the spin” or “Spin ended before the jump” when the recorded inputs support it. Draw a small landing shadow on the next platform and show the expected landing area in the editor using the actual movement tuning. Flag a spawn whose standing footprint overlaps a ledge.

**Test tight spaces as a course.** Put two adjustable walls, a moving pole, a swinging rope and a net above safe ground. Allow immediate kick from the opposite wall while preserving the same-wall lockout. Preserve pole angle when vertical input resumes. Show a switch's accepted strikes as distinct symbols on its cap and in its inspector. A cone pressing a stationary wall into Lad is a separate case from Lad brushing a resized stationary cone. Log both contacts, the remaining gap and their relative motion when applying crush damage.

**Pass when** a recorded sequence alternates six wall kicks, turns fully around a pole, climbs vertically, and reaches the net at 30, 60 and 120 rendered frames per second. Verify ordinary landing and pound-only switches independently. A motionless cone causes no crush damage. Focus loss during movement, death, respawn, dialogue and a controller disconnect leave no stuck direction.

Implementation references include `src/play/player/moves.js`, `climb.js`, `tuning.js`, `src/play/World.js` and the school levels.

## 2. Give the maker control over difficulty and feedback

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

## 3. Make speed readable

**Track seams and curbs.** Bake a long straight, a bank, a loop, a corkscrew and a split into one regression level. Inspect shared edge positions, normals, widths and stripe spacing at each socket. Continue stripe distance across connected pieces. Give adjacent surfaces one shared boundary and exclude hidden duplicate faces, including on scaled pieces. For distant stripes, use filtered coverage so a row of tiny tiles converges smoothly to its average color. Keep the close-up stripes sharp. Compare slow pans and full-speed video, including grazing views and the transition back onto terrain.

**The next bend should stay in frame.** Use the kart's forward and up vectors and a point farther along the selected ribbon. Smooth the camera orientation through vertical tangents. Give the player a track-relative view and a gentler roll option, with a preview during editing. On a branch, aim down the chosen exit. During a jump, track the predicted landing. Reset camera history on crane recovery. A camera volume can frame a dramatic spectator shot for replay without taking away steering visibility during play.

**Teach the course.** Let players restart a single sector with a rolling start, compare their best ghost, and see where drift release, boost or landing lost time. Keep practice ghosts separate from ranked runs. Let the editor trace the slowest standard kart and flag unreachable jumps or an AI line that clips a railing. Save route, class, weather and assistance settings with each record.

**Pass when** both directions of the test track work at slow, ordinary and boosted speeds. Verify no one-frame orientation reversal, no disappearing road ahead, no flickering edge seam and no checkpoint skip after a recovery. Test the camera reset button in free play, during an authored shot and immediately after leaving one. Show a lock indicator if the author has intentionally restricted camera motion.

Start with `stripedEdge` in `src/parts/kit_kart_track.js`, ribbon coordinates in `src/kits/kart/track`, kart orientation in `src/kits/kart/physics` and `src/play/camera`. Existing code already suppresses some faces and protects camera heading. Verify the remaining defects with recordings before changing those safeguards.

## 4. Connect records, practice and rewards

- **Challenges.** Extend course splits with labeled actions such as “clear the gap without taking damage” and “land a charged drift.” After failure, show the last successful split and offer a practice retry. Only a full run can replace a full-run ghost. Offer a creator's demonstration with optional button cues derived from the recording.
- **Arcade.** Allow Beat Tapper to use a marked rhythm track from the music editor. Offer a latency calibration tap and a visual metronome. Use the same notes at slower rehearsal speed, with separate scores. Give each cabinet an optional local tournament date, a target, and a display shelf for medals. A home cabinet and a public cabinet can share a named leaderboard by choice. Use the existing best-medal ticket calculation to avoid duplicate payouts.
- **Sports.** Attach a short drill to each table tennis opponent. Replay the exact serve that beat Lad and highlight the contact window. Use athletics medals in a school festival with relay splits and a final podium. Separate practice, assists and normal records. A calendar rollover cannot erase an active match.
- **Camera and story.** Let the player skip a victory pan while still granting the medal, opening the gate and recording the result exactly once. Return to the previous camera volume and clear held controls before handing back movement.

Start with `src/kits/challenge/course.js`, `src/ui/arcade/engine.js` and `prizes.js`, `src/systems/athletics.js`, `volley.js` and `director.js`.

## 5. Prove the improvements together

Build **Lantern Pier** as a small editable example using existing pieces. A practice board teaches the pole jump, the guard offers a stealth shortcut, and the regular route crosses the water by boat. A melody made from three easy notes becomes the signal for the boss's opening and a playable Beat Tapper chart. A timed lap around the pier earns a model boat for a shelf at home. In winter the scenery changes and the timed race keeps its recorded conditions. A maker can remove the cabinet, score board or home connection independently without breaking the route.

Measure the empty test, Sunny Summit, the busiest arcade room, the looping race and the pier on the same machine before and after changes. Record median, 95th and 99th percentile frame times, worst input delay, GPU draw calls, texture uploads and memory after ten restarts. In the arcade, test reusing identical attract-mode frames and avoiding texture uploads for unchanged or invisible screens while preserving each cabinet's own state. Compare fixed-camera screenshots, music timing, scores and simulated movement. Keep a performance change only if it preserves those results and improves measured cost. Include Firefox on Windows and Chromium in release testing.
