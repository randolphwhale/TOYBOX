# Wave 7 brief (shared)

Read WAVE2_COMMON.md (rules, testing), CONTRACTS2.md, WAVE6.md (engine hooks list) and IDEAS2.md sections 2-3 and 5.2 (the wave 7 funnel). The game now has about 2260 parts in 16 franchises plus wave 6 systems (party, volley, scorecards, mods, fusion, style, stable, stickers, Build Buddy, Daily Box). Study a finished system (e.g. src/systems/stable.js + src/franchises/_base/w6_stable.js + src/ui/hud/stable.js) for structure and quality bar.

Rules
- STRICT file ownership: create/edit only the files listed for your stream. If you truly need a one-line hook in a file you do not own, do NOT edit it: describe the exact line in your report and work around it at runtime (events, ctx.registerSystem, entitySpawned, monkey-patch at runtime from your own file if safe and reversible).
- Your parts go in `src/franchises/_base/w7_<name>.js` (already wired into the registry and into getSpecialShowcases). Export `default [defs]` and a `<name>Showcase` level (or lazy function) if playable; it is already listed in the Showcase menu.
- HUD overlays mount themselves under `document.getElementById('ui')` and clean up on world dispose (see src/ui/hud/cutscene.js, stable.js).
- localStorage may throw (sandboxed iframe): always try/catch. No alert/confirm/prompt, no network fetches, no downloads.
- Originality: no real IP, no look-alikes of existing games or characters.
- Do NOT write into /home/user/toybox/dist. Build to your own folder: `npx vite build --outDir /tmp/<stream>/dist` and test with puppeteer (see /home/user/tools/shot.mjs, play.mjs). Other streams edit the tree at the same time; if the build breaks in a file you do not own, stub it in a copy of the tree under /tmp as wave 6 did, and mention it.
- `node dev/A/world.smoke.mjs` and `node dev/A/specials.smoke.mjs` must stay at 0 errors for your parts/showcase.
- Make it polished and fun: juice (particles, sounds via ctx.audio/sfx names in core/constants.js SFX_NAMES), clear feedback, sensible defaults in the editor props panel, good labels and descriptions.
- Report under 250 words: what shipped, files, anything the integrator must do, known issues.
