// Run only on a disposable Linux runner. Use the mixer file emitted by the production build.
import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer';
const need = createRequire(import.meta.url);
const esbuild = createRequire(need.resolve('vite'))('esbuild');
const moduleCode = esbuild.buildSync({
  stdin: {
    contents: `
      import { S, ensure } from './src/audio/core.js';
      import { sfx } from './src/audio/Sfx.js';
      document.querySelector('button').onclick = async () => {
        S.gestured = true;
        const ctx = ensure();
        await ctx.resume();
        const meter = ctx.createAnalyser();
        S.sfxBus.connect(meter);
        window.peak = 0;
        const data = new Float32Array(2048);
        setInterval(() => sfx.play('jump', { volume: 0.1 }), 160);
        setInterval(() => {
          if (__tbAudio.player.played < 2) return;
          meter.getFloatTimeDomainData(data);
          for (const x of data) window.peak = Math.max(peak, Math.abs(x));
        }, 20);
      };
    `, resolveDir: process.cwd()
  }, bundle: true, write: false, format: 'esm'
}).outputFiles[0].text;
const mixer = fs.readFileSync('/tmp/mixer-dist/assets/sound-mixer.js');
let hits = 0;
const server = http.createServer((req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; worker-src 'self'");
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end('<!doctype html><button>Check</button><script type="module" src="/assets-df4991080d/app.js"></script>');
  }
  res.setHeader('Content-Type', 'text/javascript');
  if (req.url === '/assets-df4991080d/app.js') return res.end(moduleCode);
  if (req.url === '/assets-df4991080d/sound-mixer.js') { hits++; return res.end(mixer); }
  res.writeHead(404); res.end();
}).listen(0, '127.0.0.1');
let browser;
try {
  browser = await puppeteer.launch({ browser:'firefox', executablePath:process.env.FIREFOX, headless:true });
  const p = await browser.newPage();
  p.on('pageerror', e => console.error(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/');
  await p.click('button');
  for (let i = 0; i < 50 && !(await p.evaluate(() => globalThis.peak > 0)); i++) await new Promise(r => setTimeout(r, 200));
  const result = await p.evaluate(() => ({ ...__tbAudio.player, peak:window.peak, state:__tbAudio.S.ctx?.state }));
  console.log('Firefox mixer', JSON.stringify({hits,...result}));
  assert.ok(hits > 0);
  assert.equal(result.mixer, 'on');
  assert.ok(result.played >= 2 && result.peak > 0);
} finally {
  await browser?.close();
  server.close();
}
