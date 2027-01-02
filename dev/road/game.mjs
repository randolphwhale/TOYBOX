// Looks at levels with roads in the real editor and in play: node dev/road/game.mjs out.png level.json '[{ from, to, play }, ...]' [columns]
import { createRequire } from 'module'; import { createServer } from 'vite'; import fs from 'fs';
const [out, file, spec, cols = 2] = process.argv.slice(2), read = (s) => JSON.parse(fs.existsSync(s) ? fs.readFileSync(s) : s), level = read(file), shots = read(spec), pw = createRequire('/home/user/')('playwright');
const sv = await createServer({ root: new URL('../..', import.meta.url).pathname, server: { port: 0, hmr: false }, logLevel: 'error' }); await sv.listen(); const port = sv.httpServer.address().port;
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 600 } }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|404/i.test(m.text()) && console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => console.log(e.stack));
await p.goto(`http://localhost:${port}/`); await p.waitForFunction('!!window.app', null, { timeout: 180000 }); await p.waitForTimeout(1500); await p.keyboard.press('Escape');
const pics = []; let was = null;
for (const s of shots) {
  if (s.level || was !== !!s.play) { await p.evaluate(([l, play]) => { const a = window.app; if (a.mode === 'play') a.exitPlay(); if (!play || l.fresh) { a.store.load(JSON.parse(JSON.stringify(l.level))); a.editor.clearSelection(); } if (play) a.enterPlay(); }, [{ level: s.level || level, fresh: !!s.level || was === null }, !!s.play]); await p.waitForTimeout(3000); if (s.play) await p.waitForFunction(() => app.mode === 'play' && !!app.world, null, { timeout: 60000 }); await p.waitForTimeout(s.play ? 3000 : 500); was = !!s.play; }
  if (s.run) console.log(JSON.stringify(await p.evaluate(s.run))); if (s.wait) await p.waitForTimeout(s.wait);
  if (s.from) await p.evaluate(([f, t]) => { const a = window.app, c = a.camera || a.renderer3d?.camera; window.__look = [f, t]; if (!window.__hook) { window.__hook = 1; const r = a.renderer, d = r.render.bind(r); r.render = (sc, cam) => { if (window.__look && cam.isPerspectiveCamera) { cam.position.set(...window.__look[0]); cam.up.set(0, 1, 0); cam.lookAt(...window.__look[1]); cam.updateMatrixWorld(); } d(sc, cam); }; } }, [s.from, s.to || [0, 0, 0]]);
  await p.waitForTimeout(700); pics.push(await p.screenshot());
}
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},max-content);gap:4px;width:max-content">${pics.map((q) => `<img src="data:image/png;base64,${q.toString('base64')}">`).join('')}`); await p.locator('body').screenshot({ path: out }); await b.close(); await sv.close(); process.exit(0);
