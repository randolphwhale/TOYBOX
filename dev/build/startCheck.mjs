// Does a built folder start? Opens it in Chrome the way a visitor does (title screen first), goes on to the editor, presses Play and
// lets it run. Throws when it does not. No packages needed: Chrome's own debugging protocol and Node's WebSocket.
//   node dev/build/startCheck.mjs DIR
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const sleep = (ms) => new Promise((d) => setTimeout(d, ms));
const chrome = () => [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p) && fs.statSync(p).isFile());

async function once(dir, limit) {
  const srv = http.createServer((q, r) => {
    const p = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0]))), f = p.endsWith(path.sep) ? p + 'index.html' : p;
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((d) => srv.listen(0, '127.0.0.1', d));
  const bin = chrome(); if (!bin) throw new Error('no Chrome found');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'toybox-start-'));
  const p = spawn(bin, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + home, '--window-size=640,400', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let ws; const errors = [];
  try {
    const port = await new Promise((done, fail) => { let t = ''; p.stderr.on('data', (d) => { t += d; const m = t.match(/ws:\/\/[^:]+:(\d+)\//); if (m) done(m[1]); }); p.on('error', fail); p.on('exit', () => fail(new Error('Chrome closed: ' + t.slice(-400)))); setTimeout(() => fail(new Error('Chrome did not open')), 30000); });
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((d, f) => { ws.onopen = d; ws.onerror = () => f(new Error('no connection to Chrome')); });
    let n = 0; const wait = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') { const x = m.params.exceptionDetails; errors.push(x.exception?.description || x.text); } };
    const send = (method, params = {}) => new Promise((d) => { wait.set(++n, d); ws.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (expression) => { const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return m.result?.result?.value; };
    const until = async (what, expression) => { for (const t = Date.now(); Date.now() - t < limit;) { if (await ev(expression)) return; if (await ev(`/Failed to start/.test(document.getElementById('boot')?.textContent||'')`)) break; await sleep(300); } throw new Error(`${what}: ${await ev(`document.getElementById('boot')?.textContent||'timed out'`)}\n${errors.join('\n').slice(0, 1200)}`); };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/?title` });
    await until('the title and the editor did not start', '!!(window.app&&window.app.editor)');
    await until('the title did not give way to the editor', `(app.frontEnd?.visible&&app.hideFront(),app.mode==='edit')`); // the title may already be showing its moving backdrop
    await ev('app.enterPlay(),0');
    await until('Play did not start', `app.mode==='play'&&app.world?.ctx.time>1`);
    if (errors.length) throw new Error('errors on the page:\n' + errors.join('\n').slice(0, 1200));
  } finally { try { ws?.close(); } catch { /* closed */ } p.kill('SIGKILL'); srv.close(); srv.closeAllConnections?.(); await sleep(200); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); }
}

export async function startCheck(dir, limit = 90000) {
  try { await once(dir, limit); } catch (e) { console.warn('[start check] first try: ' + e.message); await once(dir, limit); } // a busy build machine gets a second try
  console.log('[start check] the game starts and plays');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startCheck(path.resolve(process.argv[2] || 'dist')).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
