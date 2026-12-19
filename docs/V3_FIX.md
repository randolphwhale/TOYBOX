# v3 Fix round F brief (shared)

Read, in order: docs/USER_REQUEST_3.md (the user's words: this is the bar), PLAN3.md (architecture; your section), CONTRACTS3.md (the APIs and stubs Wave 0 laid down: implement behind those signatures; if a signature must change, change it in your module and document the change at the top of your report), the design doc(s) named in your task under docs/design/, docs/HOOKS3.md (lazy franchise chunks), docs/qa/baseline.md (current harness results).

Rules
- STRICT file ownership: create/edit only the files listed in your task. Need a one-line hook elsewhere? Append it to docs/HOOKS3.md (section "Fix round requests", with file, exact line, why) and work around it at runtime meanwhile. Never edit another stream's files.
- Part lists: new parts go in the pre-wired file named in your task (already imported by src/franchises/meadow/index.js). Use the conventions in CONTRACTS2.md/CONTRACTS3.md (bottom-centre origin, +Z front, props schema {type, default, label, tip}).
- Everything original. Sandboxed iframe: no network, no alert/confirm/prompt, localStorage in try/catch.
- Build only to /tmp/<stream>/dist (never dist/). Other streams edit the tree concurrently; if the build breaks in a file you do not own, work on a copy under /tmp and mention it.
- Tests that must stay green: dev/A/world.smoke.mjs, dev/A/specials.smoke.mjs, dev/A/movement.test.mjs, dev/A/collision.test.mjs, dev/qa/format.test.mjs. Add tests for your module under dev/qa/ (new files named after your stream). Use the dev/qa harnesses (dev/qa/run-all.mjs, lib.mjs) where relevant and report the before/after numbers for your metric.
- The user's directive: never token or undercooked. Your core must be complete, robust, juicy and pleasant to use, with sensible defaults, not a minimal proof.
- Verify in the real build with puppeteer screenshots you actually look at (1280x720), plus headless sims.
- Report under 300 words: what shipped, API changes, hooks requested, test numbers, known issues.

Wave 2 specifics
- Wave 1 is integrated: read CONTRACTS3.md sections 2–15 for what now exists (motion, rules, water, terrain, collision volumes, game layer, behaviours, player, engine services, editor hooks) and docs/HOOKS3.md DEFERRED items: the deferred editor/UI items are now yours where they fall in your files.
- Editor tools and panels MUST register through src/editor/tools/registry.js and src/editor/panels/registry.js (only the Shell stream edits EditorUI.js). The top bar is nearly full at 1280 px: the Shell stream provides overflow/command palette; others just register.
- Primary design doc for all editor streams: docs/design/editor_ux.md (follow its flows and click budgets) and docs/design/rules_vocab.md.
- Quality standard from the user (PLAN3.md section 8): nothing may look or behave like an incomplete or glitched game, at any size or in any combination.

Fix round specifics
- These fixes answer the user's own bug reports. The user insists: "always address the *underlying problem* rather than applying bandage fixes to individual pieces or aspects of a system or of the physics." Find the root cause, fix it at the system level, prove it with a test that would have caught it, then check related cases the same root cause could affect.
- Wave 2 is integrated (CONTRACTS3.md section 16). Build only to /tmp/<stream>/dist.
