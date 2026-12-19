# v3 Polish round brief (shared by all polish streams)

The user's standard (verbatim excerpts, 2026-12-17/18):
- "Every piece should not seem like it is from an incomplete or glitched game no matter how big or small you make it ... and every piece should similarly feel right in interacting with others ... it's about ensuring quality in every respect."
- "Always address the underlying problem rather than applying bandage fixes to individual pieces or aspects of a system or of the physics."
- "the tops of Tunnel Shells also don't have collision… it seems we have a widespread problem that will require a widespread check on our hands" / "there are some parts where they're permeable on purpose, of course ... e.g., the green parts of trees" / "the polishing agents should use their brains to think generally about what's meant to be passable and what isn't." / "Such thoughtlessness should exist nowhere in the game."
- Crusher Tunnel / Crusher Gate don't crush when walked under, and the tunnel ceiling has no collision. "All this is the kind of thing that should be caught in the polish loops."
- Resized "inner corner" piece: "the texture does not go all across the piece but is rather stretched with an ugly line pattern to fill the rest ... No instance of something like this should remain in the game."
- "Merely by walking into terrain at an angle, I can reliably create not only this janky, unpleasant camera, but also an effect in which the peephole transparency thing appears on terrain that isn't even between Pip and the camera."
- A stair piece completely outside a tunnel casts its stepped shadow onto the tunnel's INNER wall (light passes through the shell wall). "The fix should be for shadows and so on generally, not just for any particular piece."
- Minigames must work in the game-design sense (balance by common sense), and no stuck/janky states.
Evidence: /tmp/userbugs/*.png, /tmp/vid/cam_terrain_angle.mp4 (stills /tmp/vid/cam2/f001..f048.jpg at 4 fps).

Method for every polish stream
1. Enumerate EVERYTHING in your scope programmatically (all ~5000 defs across core, kits, packs, 16 franchises; all showcases). Nothing is skipped by sampling.
2. Think like a careful game designer about INTENT for each item (what a player expects from its look and description), then test against that, not against the code's current behaviour.
3. Group failures by root cause and fix the cause in shared code (builders, collider generators, material/UV helpers, shadow setup, camera); fix per-part data only where the data itself is wrong, and then fix the pattern everywhere it appears.
4. Write a checker in dev/qa/p1_<stream>.mjs that would have caught every user-reported instance and every class you found; prove it fails before the fix; leave it passing.
5. Look at real-build screenshots (build only to /tmp/<stream>/dist). Use dev/qa/lib.mjs heavySlot() for heavy runs and --only shards; never more than 2 heavy processes.
6. Other polish streams run at the same time and may touch the same part files: re-read a file right before editing it, keep edits minimal, never reformat files.
Must stay green: dev/A world.smoke, specials.smoke, movement, collision; dev/qa format, level.compat (refresh only intended entries, say so), s2_play and s3_parts shards for what you touched, f4_walls, fx_overlap, camera tests.
Report under 300 words: classes of defects found (counts), root causes fixed, checker before/after, what's left.

# Polish round 2 (2026-12-18) — user reports, verbatim excerpts
- "the Pendulum Saw hurts you even when it's swung away from you"
- "Walls don't have collision (they go right through you) when the 'hinge' movement option is applied to them; I assume this is symptomatic of much broader collision problems"
- "the best thing for the walls to do would be to push Pip back, not for him to either clip through the floor or through the walls" — APPROVED DESIGN: every moving/animated solid pushes the hero (and enemies/vehicles); if pinned between it and another solid with no escape, that is a crush (shared crushPlayer in src/systems/hazards.js: damage, then respawn with normal blink/i-frames). Clipping through walls or floor must never happen. Video: /mnt/user-data/uploads/766207c2-walls.mp4
- "through wall jumps and the default spin action, you can climb infinitely ... should be off by default (e.g. have to land once to spin again) but w option to turn it on"
- "timing for triple jumps should be a little more strict (don't go overboard ...) and whether or not you can triple jump in more than one direction—i.e., turn around and continue the sequence should be a by-default-turned-off movement option"
- Tab: "merely pressing tab resets the level (Pip back to start), while holding tab returns to editor ... Pip doesn't have the blinking animation / i-frames ... needs to be fixed" — every camera style.
- "I can't select a placed piece of encounter grass in the editor" (bt_zone; likely every volume/zone/trigger-style part)
- Coherence checks: "do things *look* and *play* as intended? ... e.g., the 'Cocoa Heart Mug' item does not have the appearance of a mug. If this was intentional stylization, then fine ... if inattention, improve."
- Prompts/hints/descriptions must match behaviour (left over from p1_function).
Same method as round 1. Checker files: dev/qa/p2_<stream>.mjs.
