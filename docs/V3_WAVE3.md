# v3 Wave 3 brief (shared by all Wave 3 streams): game-maker kits

Read, in order: docs/USER_REQUEST_3.md (the user's words: this is the bar), PLAN3.md sections 3–4 and 7–8, CONTRACTS3.md (esp. section 17: the kit scaffold), your design doc(s) under docs/design/, docs/HOOKS3.md, docs/qa/baseline.md.

Rules (same as earlier waves)
- STRICT file ownership: create/edit only the files and folders listed in your task. Need a hook elsewhere? Append it to docs/HOOKS3.md section "Wave 3 requests" (file, exact change, why) and work around it at runtime meanwhile. Never edit another stream's files.
- Everything ORIGINAL: no real game names, characters, creatures, items, card names, track names or art that recreate existing games. Pet species, moves, cards, karts, furniture etc. are invented.
- Sandboxed iframe: no network, no alert/confirm/prompt, localStorage in try/catch. Laptop only (keyboard; keyboard + mouse); both control modes must work everywhere, through src/input/Bindings (no hard-coded keys in hints: use the glyph helpers).
- Build only to /tmp/<stream>/dist (never dist/). Others edit the tree concurrently; if the build breaks in a file you do not own, build from a copy under /tmp and mention it.
- Must stay green: dev/A/world.smoke, dev/A/specials.smoke, dev/A/movement.test, dev/A/collision.test, dev/qa/format.test, dev/qa/level.compat (snapshot changes only when intended and stated), dev/qa/f2_modals, dev/qa/s2_play, dev/qa/s3_parts. Add your tests under dev/qa/w3_<stream>*.mjs.
- The user's directive: "filling mechanics with content rather than leaving them token, rote inclusions or undercooked." Ship the full content counts in PLAN3 section 4 and your design doc, not a sample. Every part must look finished at any size (PLAN3 section 8; run dev/qa/s3_parts.mjs and scale.sweep on your parts).
- Makers first: every kit must be usable to BUILD games in the editor (sensible part defaults, props with tips, a showcase level, and ideally a one-click starter template), and playable in play mode end to end.
- Verify in the real build with puppeteer screenshots you actually look at (1280x720), plus headless sims. Fix root causes, never bandage.
- Report under 300 words: what shipped (with counts), API changes, hooks requested, test numbers, known issues.

Showcase: add one showcase level per kit through your part file's `showcase` export or a `src/kits/<name>/showcase.js` that your index registers; ask the integrator (HOOKS3) to list it in getSpecialShowcases.
