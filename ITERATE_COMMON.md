# Iteration round brief (shared)

The game is now integrated and playable: /home/user/toybox (read PLAN.md and AGENTS_COMMON.md first; same file-ownership rules apply). App boots into the editor with the sample level (src/sampleLevel.js, integrator-owned) when localStorage has no autosave. In the page, `window.app` is the App: `app.store` (LevelStore), `app.editor`, `app.enterPlay()`, `app.exitPlay()`, `app.world` (World; `app.world.ctx` is the runtime ctx with player, game, entities, world queries).

Testing in a real headless browser:
- Build to your own folder: `npx vite build --outDir /tmp/build-$STREAM --emptyOutDir`.
- /home/user/tools/play.mjs is an example puppeteer script (serves a dist folder, dismisses the coach card, enters play, holds W, jumps, screenshots, prints console errors). Copy it to /home/user/tools/$STREAM-*.mjs and adapt it (e.g. `app.store.load({...custom test level...})` before `app.enterPlay()`, teleport the player with `app.world.ctx.player.teleport(new THREE.Vector3(...))` — THREE is not global, use `p.pos.clone().set(...)` — drive keys with page.keyboard, read state with page.evaluate). Software rendering is slow (maybe 10-20 fps), so prefer reading state over judging by eye, and keep test levels small. View screenshots with the Read tool.
- Fix every runtime error you find in files you own. If the bug is in another stream's file, describe it precisely (file, line, repro, suggested fix) in your report instead of editing it.
- Keep `npx vite build` passing. Final report under 350 words: what you changed/added, cross-stream bugs found, remaining issues.
