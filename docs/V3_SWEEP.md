# v3 Sweep round S: "does it work" (shared brief)

The user: "When you add everything, you need to go through the entire game and systematically test for *if it works*, because these things really should all be caught on this big update, so that the game is not only in shippable but great condition." And: "always address the *underlying problem* rather than applying bandage fixes."

Read first: docs/USER_REQUEST_3.md, docs/V3_FIX.md (rules: they all apply here, except ownership below), CONTRACTS3.md, docs/HOOKS3.md, docs/qa/baseline.md.

Method
1. Build your own copy: `npx vite build --outDir /tmp/<stream>/dist` (never dist/). Drive it with puppeteer (dev/qa/lib.mjs helpers; headless 'shell', swiftshader) at 1280x720 and with headless Node sims. Use BOTH control modes (two hands on keyboard; keyboard + mouse) where input matters.
2. Enumerate EVERYTHING in your area programmatically (registries, defs, panels, tools, showcases) so nothing is skipped. For each item: does it open/spawn, respond to input, look finished, close/clean up, survive save -> load, and not throw? Look at screenshots yourself.
3. Log every defect in /tmp/<stream>/defects.md (what, where, repro, root cause, fix, test). Fix root causes in your owned area. Group defects that share a cause and fix the cause once.
4. Write a reusable checker dev/qa/s<N>_<name>.mjs that would have caught each class of defect, and leave it passing.
5. Must stay green: dev/A/world.smoke, dev/A/specials.smoke, dev/A/movement.test, dev/A/collision.test, dev/qa/format.test, dev/qa/level.compat (update the snapshot only for intended changes, and say so), dev/qa/f1_camera.test, dev/qa/f2_modals, dev/qa/f3_aim, dev/qa/f4_water_turns.

Ownership: you own the directories named in your task. A defect outside them: append to docs/HOOKS3.md "Sweep requests" with file, exact change, why (a one-line fix you are sure of may be made directly if no other sweep stream owns that file; say so in the report).

Report under 350 words: defects found (count by kind), root causes fixed, hooks requested, checker results before/after, remaining known issues.
