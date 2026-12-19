# Wave 2 brief (shared by all 12 streams)

Project /home/user/toybox (Vite + three@0.170, plain JS). READ FIRST: PLAN.md (original contracts), PLAN2.md (expansion architecture), CONTRACTS2.md (exact import paths/signatures/examples for the new systems — the source of truth when it differs from PLAN2), and IDEAS.md (the idea engine's list: section 2 has your franchise's expansion pack + signature mechanic; section 4 "Wave 2 extras" lists what to add now on top of PLAN2).

Rules:
- Ownership is strict. Edit ONLY files your stream owns (listed in your task). 11 other engineers edit other files right now. Contract gaps go in your report.
- Originality: all names/designs original; no real IP or look-alikes. Use "Grumblejaw the Thunder Monarch" (not Rexxar) and "Shylight" (not Boo-let).
- Ambition: the user wants the game ENORMOUSLY feature-rich. Ship as much as you can with quality; quantity matters a lot, but everything must run without throwing and look good (toon, chunky, readable). Data-driven define* calls make gear/spells/props/mounts/craft cheap: make lots.
- Do not change movement feel (TUNING and core ground/air steps).
- Performance: cached materials (kit.mat / fkit.m), shared geometries (geometry.userData.shared = true), no per-frame allocations, no work at module import time.
- Test in the real build: `npx vite build --outDir /tmp/build-$STREAM --emptyOutDir`; puppeteer helpers in /home/user/tools (play.mjs is a simple example; other streams left richer step-driven harnesses there, e.g. AB-run.mjs, D2-run.mjs + D2-helpers.js, C2*.mjs — copy, don't edit). In the page `window.app` gives app.store/app.enterPlay()/app.world.ctx. Load your own small test level with app.store.load({...}). Screenshot with the Read tool to check looks. Fix every runtime error in your files.
- Time box: aim to finish within ~25 minutes of work. Final report < 300 words: what you shipped (counts + ids), cross-stream issues with exact repro, known issues.
