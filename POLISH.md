# Polish phase brief (shared). NO NEW FEATURES.

The user has frozen features after wave 7. From now on the only goal is that the game is airtight: polish, visual glitches, bugs, game feel, and common-sense checks of controls, UI and everything else. Think like a demanding first-time player and a demanding level builder. Every fix should make the game feel more finished.

Read WAVE2_COMMON.md (testing) and WAVE7.md (rules on localStorage, sandboxing, builds). The game: ~2700 parts in 16 franchises, many systems (src/systems), HUD overlays (src/ui/hud), editor (src/editor). Test tools: /home/user/tools (shot.mjs, play.mjs, many stream harnesses), dev/A/world.smoke.mjs, dev/A/specials.smoke.mjs, dev/A/movement.test.mjs, dev/A/collision.test.mjs, dev/A/movement.bot.mjs, dev/A/bosscam.test.mjs.

Rules
- STRICT file ownership (see your task). If a fix belongs in a file you do not own, list it precisely in your report instead of editing.
- Do not add features, parts, modes or systems. Small UX affordances that fix a real confusion (a missing hint, a clearer label, a close button) are fine.
- Do not change default player movement numbers unless you are the movement stream.
- Build to your own folder: `npx vite build --outDir /tmp/<stream>/dist`. Never write /home/user/toybox/dist.
- Verify with real screenshots (look at them) and headless sims. All of world.smoke, specials.smoke, movement.test, collision.test must stay green.
- Work through a written checklist of what you checked (put it in /tmp/<stream>/checked.md) so coverage is systematic, not anecdotal.
- Report under 300 words: what you checked, what you fixed (concrete), what you found but could not fix (with file and line).
