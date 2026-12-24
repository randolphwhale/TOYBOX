# The Music Room

Directed design proposal for Toybox Builder. Features below are planned unless identified as existing.

## Make a track while the level is still on screen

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

## Score places and events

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

## Make the score playable

- **Carnival and challenge.** Draw notes above the existing solid and ghost intervals of selected beat blocks. Copy a spike pattern into an editable percussion lane. A warning chime and visible cue precede a hazard. Moving an ordinary note cannot change physics. Only an explicitly linked gameplay lane can drive a signal.
- **Pets and expeditions.** Capture a starter's four-note call as a motif. Use it quietly when the follower finds an item and as a counter-melody in the trainer battle. Offer different night and rain arrangements on the same encounter table. A rare encounter can play a custom pickup after the encounter has been chosen.
- **Home and calendar.** Place a gramophone as a standalone village prop or a furnishing. Its sound diminishes through a doorway. A winter arrangement replaces plucks with bells. A birthday rule plays a one-shot once per saved in-game date. Manual date previews must not consume the event.
- **Karts.** Map speed to percussion density and drafting to a sustained chord. Schedule a last-lap variation on the next bar. Crossing the finish cancels the pending change and plays a short result cue. The race timer stays independent.
- **Cards, arcade and combat.** Let combo count bring in harmony, reserve a one-shot for a winning hand, and expose separate controls for low-health tension and action sounds so the score does not mask attacks.
- **Stories and puzzles.** Cutscene authors can snap camera cuts to cue markers. A village bell puzzle can accept a short rhythm with adjustable tolerance and show the matching pattern visually. Expose cue names and occurrences in the existing rules panel. Prevent same-tick recursion when a cue changes its own track.

## Delivery order and technical fit

1. **Prove the loop.** Build the drawer, transport, pitch and drum stamps, instrument previews, undo, save, reload and offline playback. Reuse the synth and mixer in `src/audio/core.js` and `musicEngine.js`. Keep the built-in A/B melodies in `tracks.js` supported. Their eighth-note token format cannot represent the full piano roll. Compile authored patterns directly into time-ordered note events. Offer **Remix a copy** for built-ins with generated accompaniment rendered into editable lanes.
2. **Prove the level.** Extend `src/editor/LevelSettings.js`, the existing zone inspector, `panels/rulesPanel.js` and `src/logic/actions.js`. Route style changes, temporary overrides, silence, intensity and release through `src/audio/director.js`. Fold the existing boss return timer into cancellable transitions. Reuse the two-deck bar changes and adaptive stems already in `musicEngine.js`. A music-only zone must work in a new level with just a start and floor.
3. **Prove an arrangement.** Ship linked patterns, clips, mixer, automation, recording with count-in, custom synth patches and section cues. Add a test bench with speed, danger, water and time sliders. Scrubbing the preview cannot fire live rules or touch save data. Unlinking a repeated clip must preserve its current sound. Show how many copies will change before editing a linked pattern.
4. **Prove portability.** Add a project song shelf to title, cutscene, level and rule pickers. Support standalone song exchange with credits, project bundling, MIDI import and export with a preview of unsupported events, and offline WAV rendering of a chosen arrangement. Keep score sharing independent of rendering audio.

**Storage.** Use versioned `level.ext.music` data with stable song, clip, patch and cue IDs. Preserve the existing track field. Store note start and length as integers at 480 ticks per quarter note, velocity, pitch and optional expression. Hold one copy of each pattern. A clip references it with start, length, repeat count and transpose. Store adaptive mappings separately. Use `SetExt` and `Batch` in `src/editor/History.js` for publishing and updating references together. Keep granular undo in the drawer to avoid cloning an entire score per pointer move. Autosave drafts separately and offer recovery after interruption.

**Sharing.** A single level export includes the transitive closure of referenced music, even if the music came from a larger game. Project export deduplicates identical assets. Import remaps conflicting IDs, rewrites references, validates lengths, finite values and event counts before allocation, and reports missing patches with an audible fallback. Keep imports data-only. Offer portable files when a score is too large for a share link. Never silently discard tracks to fit a limit.

**Timing and performance.** The existing `src/audio/beat.js` clock follows simulation time at 60–200 BPM in three or four beats per bar. Keep that clock authoritative for gameplay, including muted and headless runs. A song previews at its own tempo. On assignment, offer to fit it to the level or explicitly adopt its tempo with a warning listing affected mechanisms. A zone must never retime a jump. Schedule synth voices on Web Audio time using the existing 50 ms poll and 200 ms look-ahead. Cancel future voices on seek or replacement, clear stale work on suspension, and realign on resume without replaying a backlog. Decode only active patterns, share effect buses, draw visible bars only and lazy-load the editor. Profile before introducing tighter voice limits. Show overloads and offer to prerender stable layers locally.

## Release checks

Extend `dev/qa/w3_audio.test.mjs` for clock and scheduling assertions. Pair those with browser playtests in Firefox on Windows and Chromium. These are acceptance targets.

- A new maker creates an audible two-bar loop, puts it in an empty level and reopens it offline. No NPC, sign or other audio piece is required. Cancel restores the prior track, volume and play state.
- Draw a chord, triplet, tied note across a loop and late snare. Switch views, undo, redo and exchange the file. Compare decoded note events and cue IDs before and after.
- Cross the greenhouse boundary repeatedly, teleport during a fade, win a battle after leaving and restart. Verify active sources, deallocated decks and cue counts. No obsolete theme returns.
- Replay a beat-block course with music muted, sound unavailable, a busy render frame and a background-tab interruption. The same simulation ticks produce the same platform and hazard states.
- Test the busiest arcade scene with the original soundtrack and again with a dense authored arrangement. Record median and 95th-percentile frame time, audio scheduling misses, active voices and retained memory after ten restarts. Keep visual settings identical. Investigate any audible gap, growing node count or material slowdown before release.
