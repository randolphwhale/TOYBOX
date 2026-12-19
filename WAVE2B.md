# Wave 2b: finish what wave 2 started

Wave 2 engineers were cut off mid-task by a usage limit (no reports). Their files are on disk and partially complete. The integrator wired every franchise's existing export arrays into src/franchises/<id>/index.js (you now own the index.js of your franchise(s): keep it importing everything) and published a build: all ~1000 parts construct and run 300 frames in a test World with 0 errors (`node dev/A/world.smoke.mjs` — run it after your changes; it must stay at 0 construct/update errors).

Your job: first AUDIT your owned files against your original brief (WAVE2_COMMON.md + PLAN2.md + CONTRACTS2.md + IDEAS.md), list what is missing or broken, then FINISH it, then playtest in the real build (puppeteer, see WAVE2_COMMON.md) and fix bugs. Same ownership rules. Prioritise: (1) things that throw or are broken in play, (2) missing headline features, (3) polish and more content. Report < 300 words.
