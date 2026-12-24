# Music Room

Open **Level Settings → Music Room → Open Music Room**. Your music travels with the level, including the offline edition and shared level codes.

Instruments are on the left, the note grid is in the middle, and the settings of the selected note and instrument are on the right. The clips of the arrangement run along the top. The tools under the grid open in a panel that you can drag taller or shorter.

## Paint a first tune

1. On Toy marimba, stamp C4, E4, G4 and A4 on beats 1, 2, 3 and 4 of the first bar. Click **Answer** to reverse those pitches into bar two. Press **Play** or P.
2. Add a kick on beats 1 and 3 and a snare on 2 and 4. Choose Humming lantern and drag horizontally for sustained notes. You can keep stamping while the loop plays.
3. Click a note to remove it. Right-drag to erase. Drag a note's right end to resize it. Shift-click a note to select it, then change its velocity, delay or length on the right. Shift-drag to move it to another step or pitch. To strike a pitch again under a note that is still held, move there with the arrows and press Enter. In the grid, arrows move focus, Space auditions, Enter stamps and Delete erases. Undo reverses one stroke.
4. Name your song. **Use in level** saves it, enables music and sets the level tempo. **Save only** keeps a new tune available for zones. Note the ID beside the title, for example `song:tune1`. Cancel discards changes, after asking if you made any. To start a second tune, reopen a saved one and choose **New tune**.

## Arrange and mix

Each letter is a two-bar pattern, initially in 4/4. **Link** repeats the same pattern, **Duplicate** copies it for independent editing, and **Blank** inserts an empty one. Select a letter to edit it. Playback loops the entire arrangement. Up to 32 clips share up to 26 patterns and 12 instrument lanes.

**Piano roll** shows semitones and sixteenth notes. Octave arrows and the mouse wheel scroll pitch, while the Octave number changes what the lane sounds like. Notes outside the visible range still play. Length is in sixteenths and delay is a percentage of one sixteenth. Tap record captures clicks on the pitch labels during playback. Select Tin drums to expose all eight percussion sounds.

Try **Remix a theme** to adapt a built-in melody with editable accompaniment. This replaces your working arrangement. Undo brings it back. M mutes and S solos any instrument from the list, and the slider under its name sets its level. **Remove lane** removes the selected instrument from every pattern. You can hear changes to levels, effects and tempo while the loop keeps playing. Solo isolates lanes, Mute silences them, Pan moves them across stereo, and Filter softens high frequencies. **Play with** ties a layer to speed, danger, submersion or intensity. The editor auditions all unmuted layers together. Try the game to hear them respond.

## Score a place

Stretch a **Trigger Zone** around a doorway. In its Music properties enter a tune ID, a built-in ID such as `town`, or `silence`. Choose immediate, next beat or next bar, then set separate entry and return fades in seconds. A small exit margin prevents flicker. Leaving before a queued change cancels it.

For an extra drum part, assign its lane to Intensity and set Extra intensity in the zone to 1. With a running level clock, restrict the zone to dawn, day, dusk or night. In overlaps the higher priority wins, then the smaller volume. A boss or battle takes over temporarily. Afterward the live zone is evaluated again. A music rule can override the zone until another music action uses `auto`.

## Let the score run the level

Click a beat number above the notes or open **Markers & signals**. Name a marker, choose a step from 1 to 32 in 4/4 and optionally pulse one of the eight signal channels. Try a marker named `Bridge` on step 17 with channel A. Connect an A-controlled bridge or use a Music rule for the group `Bridge`. The marker fires at the start of the second bar every time its pattern plays. **Unlink** makes an independent copy of the notes, volume curves and markers for the selected repeat.

Only markers in the level theme drive gameplay. The clock keeps running when muted, and switching to a different theme in a zone leaves the level's timing alone. Under **Tempo when used**, choose whether to adopt your tune's tempo or fit it to the existing level. Adopting the new tempo also changes the timing of beat blocks.

## Sound design and responsive scoring

- In **Synth**, choose an oscillator and adjust attack, tail, vibrato and tuning. Your custom voice saves with its lane.
- In **Automation**, choose a step and set its level. A point at step 1 with 20% and another at step 17 with 100% make a crescendo. You can also draw the shape straight across the graph. The engine interpolates the level when each note begins.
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
