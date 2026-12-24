# Make a village that survives a remix

Design proposals for the existing maker. The running example is a village with a ferry, a workshop and a winter light puzzle. Each feature below should be useful in a tiny level on its own. The village tests how well they work together.

## First pass • Make failures legible

### A tiny stage for every part

Start with the Studio palette. A **Try this piece** action drops Lad on a safe slab with the selected piece, using the creator's current scale and properties. Show the action binding, the expected result and a reset button. For pieces with meaningful prerequisites, show exactly what is missing. A teleport needs a destination. A starter pedestal needs no other piece. A beam receiver can show an incoming ray from a temporary test lamp. Label any temporary additions and omit them from saves.

Use this same stage for automated checks. In a fresh browser context, load just that level, then compare with a copy containing a distant sign, a villager and a previously loaded showcase. Check module loading, visible state, prompt, action, rule emitted, collision, exit, restart and teardown. Repeat with reversed insertion order. A piece that works only after opening a particular palette page has failed. Keep test fixtures specific to each interaction rather than counting successful construction as success.

**Pass when** choosing a starter requires the same action in the blank room and the full sample. Opening a menu, changing a binding and returning to play immediately updates the prompt. Duplicating or removing an unrelated sign never causes a missed or double action.

### Why did the ferry stay put?

Extend the Wire tool, F9 Log and Watch views and the editor's last-run log. Clicking the ferry highlights a short chain from the nearest bell through its rule to the ferry motor. A failing predicate shows actual and required values, such as “You rang at 17:59. The ferry runs from 18:00.” Distinguish a missing target, an event that never arrived, a failed condition, an exhausted once-only rule and an action superseded by another rule. Let the maker jump directly to the right field. Record the sampled decision for chance conditions once. Inspecting a rule must never reroll it.

Offer **Rehearse** with a temporary date, weather, inventory, checkpoint and song position. Preview time in a sandbox save. Event history, purchases and rewards stay there. For a duplicate of the whole pier, let the maker keep the shared festival flag while assigning new internal groups, destinations and wires. Show a list of external references before committing. Use a single History batch for placement and reference changes.

**Pass when** a designer can see the failed closing-time condition, rehearse a successful crossing, undo a cloned pier in one action and recover the exact original serialized level. The live save stays unchanged.

## Second pass • Give places more physical character

### Sculpt the shore, then test it

Use the existing sculpt, ribbon, polygon, motion and water tools together. A maker selects a road and brushes a shoulder onto the adjacent height patch. Sample the actual ribbon edges, including bank and width. Preview cut and fill with hatched bands, feather distance, drainage direction and a lock for protected vertices. Where paths cross vertically, ask which deck touches the terrain. Preserve the lower tunnel. Expose the same edge anchors on modular steps, doors, house foundations and docks. Let a creator snap a facade onto a block without enabling home ownership.

Add **Walk the seam**. Display the runtime contact surface on a narrow strip beneath the cursor and show uphill, downhill, overhead and crouched clearances. Drag a player or kart silhouette across it and inspect the first failed contact. Preview low and high water, ice and currents only where the maker has enabled those variations. Let a submerged waterwheel drive a lift through existing rules. Keep decoration independent of whether a place is traversable.

**Pass when** a tilted roadway meets the sculpted shore without a hidden step, a low ferry clears the bridge at the selected tide, a doorway cut through the facade is usable from both sides, and undo restores both meshes and contacts. Round-trip the same scene through the share codec and repeat.

### Explain dangerous motion

Add a short contact recording around damage or respawn. Draw the previous and current positions of each touching surface, the contact normals, the remaining escape space and the actual damage source. A static cone touching a floor must never count as two closing surfaces. Distinguish a lift carrying Lad, a retracting ceiling, two approaching walls and a player already intersecting geometry at spawn. Provide **Move start to safe ground** as a preview with undo. Do not silently relocate intentional challenge starts.

Expose optional material responses through the existing motion and rule panels. A bell rings harder after a longer fall. A weighted awning sags under a heavy crate. A slide gate yields under a defined force and resets at a named checkpoint. Let the inspector show the actual measurement alongside the threshold.

**Pass when** walking into a resized stationary cone causes no crush damage, a true closing pair injures once per crush episode, opening a gap releases Lad, and replay gives the same result across frame rates.

### Workshop windows as puzzles

The puzzle runtime already shares a grid model with the solver. Extend it with author-defined starting variants. A stained-glass wall acts as a beam filter. A seasonal shutter starts open in summer and closed in winter. A clockwork mirror has an adjustable initial angle. Freeze external choices on room entry by default. A maker can explicitly choose to restart on a changed condition, with a warning before progress is discarded. Keep free-running changes outside claims of proven solvability.

Run the existing solver once per distinct initial state and show the shortest solution, search limit or blocking issue for each. Cache by normalized room and initial state. Highlight the first divergence between two solutions. Let makers convert a step into a hint given by an NPC, visible as floor markings or played as a short musical phrase with a visual equivalent. A solved window can light the real village, open a ferry stop and unlock the same window as a home decoration. Separate the reversible local room state from the once-only reward.

**Pass when** a blocked winter variant is identified by name. A capped search reads “Unverified.” Undo and reset cannot duplicate the window reward. Changing the computer clock midway through solving never silently changes the room.

## Third pass • Carry discoveries through a whole game

| Existing surface | Proposed improvement | Acceptance scene |
| --- | --- | --- |
| Game Board, Unlock Rules and Game Doctor | Inspect a route as a first-time visitor, returning player or visitor who missed an event. Show the earliest reachable save and a route back from one-way travel. Explain permanent locks separately from scheduled waits. | The last ferry has gone. Doctor identifies the island that would strand Lad and highlights a proposed overnight path. |
| Dialogue and cutscene editors | Put speakers, doors, camera framing, sound cues and text on a common preview timeline. Show persistent effects separately. Skipping applies the same final world changes exactly once. | Skip during a gift exchange. One pet joins, one gate opens and the correct music resumes. Reloading gives no second gift. |
| Title designer, maps and HUD | Let a creator reuse a small set of readable theme tokens. Preview a rainy title, seasonal map pins, long place names, controller prompts and the densest battle screen on one sheet. | At 800 × 600 and 1280 × 720, with enlarged text, every action name and cost remains reachable without overlapping the confirmation area. |
| Particles, lights, weather and photo mode | Bind the existing pooled effects to a named emitter, surface or moving anchor. Preview indoors, in rain and against both bright and dark skies. Separate optional flourish from a persistent gameplay cue. | Steam follows the ferry. The departure signal remains readable with effects reduced, the camera looking into the sun or the particle pool saturated. |
| Share, import and remix | Preview the dependency list for a selection, including groups, local switches, dialogue, linked entrances, song references and reusable furniture. Offer a portable copy or a link to an existing project asset. Show missing references and estimated size before export. | Import two copies of a workshop into an empty project. Each switch drives its own shutter. Their shared song appears once. Old share codes still open. |

## Teach through use

Extend the School engine's observed-state lessons with a short task that starts inside a copy of the maker's level. **Give the bell a job** asks the player to wire a bell to a gate, add a night condition, rehearse both outcomes and follow the trace back to the rule. Demonstrations use temporary changes that are undone. Let the maker keep a working variation as a stamp. A lesson should also accept an equivalent solution using a group or a signal.

Give each movement lesson a compact sequence of recorded input edges and required movement events. Render the current binding on signs from that same data. Test the claimed move with and without the final input. Check that Lad can stand still at spawn, complete the demonstration and return after a missed jump. A ground-pound lesson should refuse an ordinary landing if it teaches the stronger impact. An instructional error is a failed test even if a skilled player reaches the goal another way.

Provide keyboard routes for every drag operation, focus restoration after popups, shape and label alternatives for colour puzzles, captions for beat cues, independent camera shake and flash controls, and a predictable way to replay spoken or timed instructions. Test changing bindings while the lesson is open. Check that a held key at focus loss does not leak into play after returning.

## Performance work throughout, full comparison at release

The existing release notes report Hero Camp timing differences with and without rendering. Those runs do not establish the cause of Arcade lag. Record an Arcade baseline before changing it. Keep the browser, content, resolution, shadows, effects, draw distance and input path fixed for comparisons.

1. **Measure the player's route.** Start cold, enter Arcade Shelf, turn across the cabinets, start a game, return, visit the prize desk and repeat ten times. Use a second route through the busy yard, a kart loop, a particle-heavy battle and a large editor selection. Record load-to-control time separately from frame intervals, 50th, 95th and 99th percentiles, stalls above 50 ms, input-to-visible response, draw calls, triangles, live textures and memory after teardown. Separate simulation, script, layout, shader compilation and rendering. Record the browser, GPU and hardware acceleration status.
2. **Work on the measured bottleneck.** If identical geometry dominates, inspect the existing 48 m static batches and actor instances before adding another batching layer. If editing a small prop rebuilds a large chunk, isolate the changed range. If inactive cabinet displays dominate, reuse an identical rendered frame only while its visual inputs are unchanged. If HUD layout dominates, update changed values together and avoid measuring after each write. If transitions stall, prepare the next known assets during idle time while preserving cold loading for unused systems.
3. **Protect correctness.** Verify matching camera frames, sign legibility, occlusion, contact traces, encounter outcomes, animation timing and music transitions. Repeat on hardware-accelerated Windows Firefox and Chromium, recording software-rendered runs separately. Report regressions alongside gains, including memory growth and extra startup cost. Never treat skipping effects, reducing geometry or lowering resolution as a successful optimization under this brief.

A useful first target is a 20% reduction in Arcade's measured 95th-percentile frame interval on the same machine if it misses the 60 Hz frame budget. Publish the before and after measurements even when the target is missed. No speedup is claimed here.

### Implementation references

Begin with `src/editor/tools/wireTool.js`, `src/editor/History.js`, `src/logic/Rules.js`, `src/ui/hud/rulesDebug.js`, `src/terrain/ribbon.js`, `src/terrain/heightfield.js`, `src/collision/CollisionWorld.js`, `src/kits/puzzle/model.js`, `src/kits/puzzle/solver.js`, `src/editor/game/GameDoctorPanel.js`, `src/core/share`, `src/school/engine.js`, `src/gfx/particles.js`, `src/play/staticBatch.js` and `docs/PROGRESS.md`.
