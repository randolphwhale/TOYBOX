# v3 Wave 1 brief (shared by all Wave 1 streams)

Read, in order: docs/USER_REQUEST_3.md (the user's words: this is the bar), PLAN3.md (architecture; your section), CONTRACTS3.md (the APIs and stubs Wave 0 laid down: implement behind those signatures; if a signature must change, change it in your module and document the change at the top of your report), the design doc(s) named in your task under docs/design/, docs/HOOKS3.md (lazy franchise chunks), docs/qa/baseline.md (current harness results).

Rules
- STRICT file ownership: create/edit only the files listed in your task. Need a one-line hook elsewhere? Append it to docs/HOOKS3.md (section "Wave 1 requests", with file, exact line, why) and work around it at runtime meanwhile. Never edit another stream's files.
- Part lists: new parts go in the pre-wired file named in your task (already imported by src/franchises/meadow/index.js). Use the conventions in CONTRACTS2.md/CONTRACTS3.md (bottom-centre origin, +Z front, props schema {type, default, label, tip}).
- Everything original. Sandboxed iframe: no network, no alert/confirm/prompt, localStorage in try/catch.
- Build only to /tmp/<stream>/dist (never dist/). Other streams edit the tree concurrently; if the build breaks in a file you do not own, work on a copy under /tmp and mention it.
- Tests that must stay green: dev/A/world.smoke.mjs, dev/A/specials.smoke.mjs, dev/A/movement.test.mjs, dev/A/collision.test.mjs, dev/qa/format.test.mjs. Add tests for your module under dev/qa/ (new files named after your stream). Use the dev/qa harnesses (dev/qa/run-all.mjs, lib.mjs) where relevant and report the before/after numbers for your metric.
- The user's directive: never token or undercooked. Your core must be complete, robust, juicy and pleasant to use, with sensible defaults, not a minimal proof.
- Verify in the real build with puppeteer screenshots you actually look at (1280x720), plus headless sims.
- Report under 300 words: what shipped, API changes, hooks requested, test numbers, known issues.
