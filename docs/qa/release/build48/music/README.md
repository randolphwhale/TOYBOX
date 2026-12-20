# The Music Room

[Play Clockwork Garden](clockwork-garden.level.toybox) · [Open its score](clockwork-garden.toybox-song.json) · [Test record](verification.md)

Use **Import** in Toybox for the level. Choose **Play now** to try it or open an editable copy. The smaller JSON file opens from **Share → Import Toybox song** in the Music Room. Both files contain the notes and sounds needed for this lesson.

## A walk through Clockwork Garden

Run straight up the piano. Keep a steady pace through C, D, E, G and A. The lock listens for a short rhythm as well as pitches. Its signal is G. A mistake leaves room to practise, and you can still finish the course.

Cross the garden gate and listen to the hand drums come forward. A two-metre band controls their level. On the next full bar in the glasshouse, the wooden melody gives way to bells an octave higher. The walking bass continues. Step out again before that bar and the change cancels.

Follow the coin arcs. Jump across the alternating beat blocks, over the spikes and onto the final raised lawn. A high bell warns of the next spike cycle. There are 20 coins and one goal star. Take the side route to the arcade cabinet near the piano to tap along with the drums.

Open **Level Settings → Music Room** to inspect the 112 BPM arrangement. The footpath and glass bells use opposite settings for the named layer `Glasshouse`. Try changing the layer level under **Layer test**. The night lane adds a soft synth. The **Song shelf** example has six instruments and 215 pattern notes. The downloadable lesson adds six warning notes on a seventh instrument. It uses three original patterns in the order A, B, A, C.

## A first loop in an empty level

1. Place a start and a floor. Open **Music Room** in Level Settings. Press **Play** to enable sound.
2. Stamp a rising line with **Toy marimba**. The sixteen columns cover two bars of 4/4. A darker line marks the second bar. Use **Humming lantern** for a held note by dragging sideways. Add a kick near the bottom of each bar.
3. Try **Make an answer**. Choose the source bar. **Listen** previews a suggestion and **Keep** writes the answer into the other bar. Add individual bass or chord suggestions below it.
4. Choose **Use in level** and try walking. **Save only** stores the song without selecting a new theme. Editing the current theme changes its saved arrangement. To keep an earlier version, start from **Song shelf → Copy**.
5. A song previews at its own tempo. **Fit level** keeps the level clock and any existing conductor. **Adopt** changes the level BPM and meter, including the conductor's BPM. Review the listed timed pieces and rules first. The theme, song data and affected clock changes undo together.

The **Cancel** button discards this edit. A draft interrupted by a reload can be recovered in the same tab, provided session storage is available. Recovery opens a copy. For work you need to keep, save a level file or export a song.

## Playing and editing

| Goal | Actions |
| --- | --- |
| Work entirely from the keyboard | Tab to the grid. Arrow keys move, Space auditions, Enter stamps or selects a note, Delete erases. P toggles playback and M opens the marker at this step. |
| Build a phrase | Paint a stroke, then undo it in one move. Shift with arrows or a drag extends a selection. Use **Edit notes** for chords, triplets, pitch changes, inversion and timing. |
| Find a hidden pitch | Choose **Find hidden notes**, **Piano roll** or **Note list**. A number on a stamp counts simultaneous or grouped notes. A split dot indicates an offset. Switching views preserves the detailed timing. |
| Enter a performance | Turn on **Count in**, then **Tap record**. Tap the pitch keys along the left edge. The playhead supplies the step. Use the detailed roll for finer timing. |
| Shape one note | Select a note and set velocity, delay and duration. One sixteenth is 120 ticks. Three divisions of a beat are 160 ticks each. Extend the duration to carry through a loop boundary. A synth note can slide in pitch. |
| Build a sound | Open **Synth** for waveform, noise, attack, tail, vibrato and tuning. Drum lanes have eight remappable pads. Browser presets stay local. Songs embed the settings they actually use. |
| Mix | Use **Mixer** for solo, mute, volume, pan, filter, echo and room sends. **Automation** interpolates gain between points at note onsets. **Layer test** simulates game conditions without touching saves. |
| Reduce motion | Turn off **Beat bounce**. The cursor, bar, beat and text list remain available. On a small screen the grid scrolls horizontally and the rest of the drawer vertically. |

### Clips and the playback range

**Link** reuses a pattern, including its notes, cues and automation. Check the number of linked clips before changing a pattern. **Unlink** keeps the sound and gives the selected clip its own notes. **Duplicate** begins as a separate variation.

Open **Clips & loop** to trim, repeat, transpose, split or move an occurrence. Repeating A twice in one clip and placing two separate A clips both reuse A. A split requires one repeat. Set **Loop from** and **Through** for the repeating section. **Play song** plays the intro once and loops the chosen range. **Play once** includes the ending. A narrower playback range lets you work on one phrase.

### Cues, areas and events

- **Markers & signals** adds a named cue and, optionally, an A–H signal. Only the level theme's cues can fire gameplay events. Auditions, zone-only scores and ordinary notes leave gameplay alone. Rules can count occurrences, request a temporary score or **Release** the override. The cutscene controls **End on cue** and **Snap to cue** copy a cue time into a camera shot or sound event.
- Select a **Trigger Zone** and expand **Music**. Choose **Inside music** or leave the theme playing and change intensity, a named layer or a filter. A fresh zone waits for the next bar and fades over a bar. Existing zones keep their timing. Click **One-bar change** to use the current meter for both entry and exit. Use **Enter and leave** for boundaries, markers, durations, restart and resume. **Edge and schedule** adds direction, dwell time, margin, priority and calendar conditions. Placement height limits the zone vertically.
- **Walk the mix** opens the **Zone map**. The selected zone opens first. Press **Listen here** and drag the listener or use arrows. Hold Shift to move 10 cm at a time. Use **Zoom out** for a wider view and Home to return to the selected zone. Adjust **Y metres** to test upstairs and downstairs. Faded labels show which zones are above or below the listener. Test entry, a quick retreat and the exit. Gold outlines show the exit margin. A green dashed line shows full layer strength. Pink areas are speakers, with a dashed contour at half their peak volume. **Apply schedules** uses the preview date and weather with save flags off. The map previews built-ins as editable arrangements. Test event jingles and exact built-in playback in the level.
- Victory and scripted requests take precedence over battles. Battles take precedence over ordinary rule overrides. An area theme comes next, followed by the level theme. Higher priority wins an overlap. Ties prefer a smaller area, then the part ID. Spatial sources can play alongside the music, up to four at once.
- **Event music** in Level Settings selects battle, boss and victory themes, plus short first-bar jingles. With **Pet calls** on, a starter can introduce a four-note motif. Its latest call appears on **Song shelf** for the current session. **Play with** assigns a lane to conditions such as weather, season, kart speed, slipstream, low health or combo. Music volume and mute remain player settings.

## Tuning the mix

In **Level Settings → Layer response**, choose when a speed lane fades up for a walk, a run or a kart. Set the last heart, one third, half health or **Off** for the low-health part. Choose how many actions bring a combo lane to full gain and how much music to keep during dialogue. These values control sound. They leave damage, timers, rewards, movement and combo scoring alone.

**Always layers → Prerender locally** lets a dense score reuse repeated pitched attacks and chords. The tune starts live while the browser prepares sounds. Watch for **Rendering…** and a count of ready sounds beside the transport. The player keeps up to 12 MiB of these sounds in memory for the active arrangement. The rendered audio never enters a save file. Drum and noise sounds, changing layers, pan, timing and effects stay live. If the browser lacks offline audio, the live synth continues. A missed-note counter indicates that the device fell behind. Try spreading simultaneous notes across a few steps.

## A playable chart

Choose **Beat blocks** to see active and ghost steps for a selected timed piece. **Copy rhythm to drums** and **Add warning bells** write ordinary notes into the current pattern. The guide follows the first pass of this clip. A repeated clip may meet another beat of the obstacle's pattern later. Check the whole loop before publishing. Editing these notes leaves the obstacle pattern intact. To trigger a level action, assign a cue signal.

Red and blue blocks alternate every two beats. Yellow and green alternate each beat. Both cycles run across bar lines, even in 3/4. Lit pips count down the remaining beats. Amber pips shrink before a tile goes away. Mint pips grow on the outline before it becomes solid.

Beat Spikes and Beat Flame glow turquoise while resting. Set **Warning lead (beats)** to ¼, ½, ¾ or 1. The rim turns amber and the tips or pilot flame peek up before an attack. Red means hazardous. Turn on **Warning chime** for a built-in alert or use **Add warning bells** for an editable one. Changing the warning lead later does not move copied notes. New spike floors allow up to 16 m on each side. Older spike floors retain their original 12 m limit. Switch on **Allow up to 16 m** to increase the floor, pins and damage area together.

To play along, mark a **Beat Tapper lane**. The first three drum pads map to Left, Jump and Right. Melodic lanes repeat the same mapping chromatically from C. **Rehearse at 75%** uses the actual chart. Mute the lane if it should only appear in the cabinet.

Choose an authored song or **Marked level theme** in the cabinet's inspector. **House tunes** restores the original game. On its title, Up toggles rehearsal and Down opens the medal shelf. Press Jump there to calibrate. Tap along with the pulses, then Jump to keep the measured offset. The device stores calibration separately from scores. Leave with Action or Escape.

A matching scoreboard name lets cabinets share a local board. Set a tournament date as `YYYY-MM-DD` for a separate board on that date. Practice speed has its own records and awards no tickets or goal signal. Ranked rewards use the existing best-medal calculation. The Clockwork Garden cabinet uses board **Glasshouse**, a goal of 1,600 and channel H.

## Sharing and limits

- **Export Toybox song** preserves the authored arrangement, reusable patterns, credits, cue IDs, patches and controls. **Import as copy** keeps the previous asset. **Replace draft** remains undoable until publishing. Earlier classic songs keep their original player. Editing one starts a separate copy.
- Choosing another level’s song creates an independent local copy when needed. A standalone level carries its referenced score. Shared games store repeated copies once and restore them on import. For an older builder, select **Full song copies** before copying the game code or downloading a file. This preserves each level and room’s own data. Newer playback features still need a current player.
- **MIDI** is for exchanging notes. It approximates instruments and flattens enabled layers. The starting pan of each instrument transfers. Percussion shares channel 10, so drum lanes panned differently combine at the centre. A partial final sixteenth rounds up and long holds may extend the file. Read the import preview before accepting an approximation. **Export WAV** renders the full song, a clip or the loop as 44.1 kHz stereo audio. Use solo, mute and **Layer test** to print an individual layer or a particular mix. Disable effect tails for an exact loop length.
- A score can hold 12 lanes, 4,096 notes per lane, 26 two-bar patterns, 32 clips and 64 arranged bars. Meter is 3/4 or 4/4 and tempo is 60–200 BPM. Spread out chords above 128 note starts per step. Beat Tapper supports up to 2,048 taps. Separate repeated taps on the same button by at least 75 ms, and Left from Right by at least 40 ms.
