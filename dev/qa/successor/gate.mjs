// The check every branch passes before it is merged into `successor`.
//   node dev/qa/successor/gate.mjs            build, then the standard checks (30 to 40 minutes on 4 cores without a graphics card)
//   node dev/qa/successor/gate.mjs --quick    without the slow ones
//   node dev/qa/successor/gate.mjs --only=terrain,music   just the checks whose name contains one of these
//   node dev/qa/successor/gate.mjs --part=2/6   one of six equal shares of the checks, for running them on several machines (.github/workflows/gate.yml)
//   node dev/qa/successor/gate.mjs --timing=skip   leave out the TIMING checks: real browser play that GitHub's machines are too slow for
//   node dev/qa/successor/gate.mjs --timing=only --jobs=1 --retry   just those, one at a time, on a computer. A merge needs both halves clean.
//   node dev/qa/successor/gate.mjs --jobs=2     how many checks at once (4 unless you say)
//   node dev/qa/successor/gate.mjs --retry      run each new failure again by itself, up to twice, when the rest is done; one that then passes was only the load
//   node dev/qa/successor/gate.mjs --update   record today's failures as known (only the merging thread does this)
// It fails on a NEW failure only: failures already recorded in gate.known.json are listed but do not fail it. Logs: /tmp/toybox-gate.
// Browser checks need puppeteer: mkdir -p /home/user/tools && cd /home/user/tools && npm init -y && PUPPETEER_SKIP_DOWNLOAD=1 npm i puppeteer@24
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { serve } from '../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..');
const OUT = '/tmp/toybox-gate', DIST = path.join(OUT, 'dist'), KNOWN = path.join(HERE, 'gate.known.json');
const args = process.argv.slice(2), has = (f) => args.includes('--' + f);
const num = (f, d) => +(args.find((x) => x.startsWith(`--${f}=`)) || '').slice(f.length + 3) || d;
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const LIMIT = 900; // seconds for one check: the slowest takes about 300 alone, and more than 500 when the machine is slow

const QA = (names) => names.split(/\s+/).filter(Boolean).map((n) => `dev/qa/${n}.mjs`);
const ALL = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.test.mjs')).map((f) => `${dir}/${f}`);
const SLOW = new Set(QA('v1_ai.test replay replay36 level.compat menu.nav f3_aim'));
let checks = [
  ...QA('v1_ai.test replay menu.nav level.compat replay36 f3_aim'), // longest first
  ...ALL('dev/qa'), ...ALL('dev/qa/successor'), ...ALL('dev/A'),
  ...QA('determinism.lint originality.lint ribbon39 mesh39 actors39 gravity23 surface25 riders25 spin31 flip37 p2_movement k1_view k2_mode windows38 press38 uiLock40'),
  `dev/qa/w3_chunks.mjs --dist ${DIST}`, 'dev/qa/sizes43.browser.mjs', 'dev/qa/rewind.sweep.mjs --slice', `dev/qa/skySettingsBrowser.mjs --dist ${DIST}`, `dev/qa/skyboxBrowser.mjs --dist ${DIST}`,
  ...['1/3', '2/3', '3/3'].map((s) => `dev/qa/sizes43.mjs --shard=${s}`),
];
const SPLIT = { footing: [4, ' --coarse'], stillCamera: [4, ''], tunnelDrive: [4, ''] }; // every piece in the game: in parts, side by side
checks = [...new Set(checks)].flatMap((c) => { const s = SPLIT[path.basename(c, '.test.mjs')]; return s ? Array.from({ length: s[0] }, (_, i) => `${c} ${i + 1}/${s[0]}${s[1]}`) : [c]; }).filter((c) => (!has('quick') || !SLOW.has(c)) && (!only.length || only.some((o) => c.includes(o))));

const TIMING = /\/(coveredLad|handheldUi|insideEditor|insideLootEditor|shift_crouch|deathZonesBrowser|livesBrowser|settingsBrowser)\.test\.mjs/;
const PLAYED = /\/(insideEditor|insideLootEditor|shift_crouch|deathZonesBrowser|livesBrowser|settingsBrowser)\.test\.mjs/; // timed by the clock and not about pixels: drawn small, so a slow machine keeps up
const run = (cmd, argv, log) => new Promise((done) => {
  const t0 = Date.now(); let text = '';
  const p = spawn(cmd, argv, { cwd: ROOT, detached: true, env: { ...process.env, QA_DIST: DIST, ...(PLAYED.test(argv[0]) ? { QA_DPR: '0.5' } : {}) } });
  const kill = setTimeout(() => { text += `\nFAIL: no result after ${LIMIT} s\n`; try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ } }, LIMIT * 1000);
  p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
  p.on('close', (code) => { clearTimeout(kill); fs.writeFileSync(log, text); done({ code: code ?? 1, text, secs: Math.round((Date.now() - t0) / 1000) }); });
});
// what failed, with measured numbers taken out so a small drift in a reading is not a "new" failure
const failures = (r) => {
  const lines = r.text.split('\n').map((l) => l.trim()).filter((l) => /^(\[[\w. ]+\] )?(FAIL|✗|not ok)\b/.test(l) || /^- /.test(l) && r.code)
    .map((l) => l.replace(/\([^()]*\d[^()]*\)\s*$/, '').replace(/-?\d+(\.\d+)?/g, '#').trim().slice(0, 160));
  return r.code ? [...new Set(lines.length ? lines : ['exit code ' + r.code])] : [];
};

fs.mkdirSync(OUT, { recursive: true });
const { srv, url } = serve(DIST); // for the checks that take --url
checks.push(...['arrow,pointer,selected', 'slice', 'group,view', 'unchanged', 'walls,landing', 'face out,dragging'].map((o) => `dev/qa/placing.browser.mjs --url=${url} --only=${o}`).filter((c) => !only.length || only.some((o) => c.includes(o))));
const known = fs.existsSync(KNOWN) ? JSON.parse(fs.readFileSync(KNOWN, 'utf8')) : {};
const b = await run('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir'], path.join(OUT, 'build.log'));
if (b.code) { console.error(b.text.slice(-3000)); console.error('\nThe build fails.'); process.exit(1); }
if (args.includes('--timing=skip')) checks = checks.filter((c) => !TIMING.test(c));
if (args.includes('--timing=only')) checks = checks.filter((c) => TIMING.test(c));
const part = (args.find((x) => x.startsWith('--part=')) || '').slice(7).split('/').map(Number);
if (part.length === 2) checks = checks.filter((_, i) => i % part[1] === part[0] - 1);
console.log(`build ok (${b.secs}s), ${checks.length} checks`);

const results = {}; const queue = [...checks], again = []; let bad = 0;
const check = async (c, alone = 0) => {
  const name = c.replace(/ .*/, ''), log = path.join(OUT, (/ \d+\/\d+/.test(c) ? c.replace(/ --.*/, '') : name).replace(/\W+/g, '_') + (alone ? '_alone' + alone : '') + '.log');
  const r = await run(process.execPath, c.match(/--only=.*|\S+/g), log), f = failures(r), fresh = f.filter((x) => !(known[name] || []).includes(x));
  results[name] = f;
  console.log(`${!f.length ? 'ok   ' : fresh.length ? 'NEW  ' : 'known'} ${String(r.secs).padStart(3)}s ${name}${alone ? ` (alone, try ${alone})` : ''}`);
  for (const x of fresh) console.log('        ' + x);
  if (fresh.length) console.log('        log: ' + log);
  return !fresh.length;
};
await Promise.all(Array.from({ length: Math.max(1, Math.min(num('jobs', 4), os.cpus().length)) }, async () => { while (queue.length) { const c = queue.shift(); if (!await check(c)) again.push(c); } }));
if (again.length && has('retry')) console.log(`\n${again.length} new failure(s): again, one at a time`);
for (const c of again) if (!has('retry') || !(await check(c, 1) || await check(c, 2))) bad++;
if (has('update')) {
  const out = { ...known }; for (const [k, v] of Object.entries(results)) if (v.length) out[k] = v; else delete out[k];
  fs.writeFileSync(KNOWN, JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1) + '\n'); console.log('recorded known failures'); process.exit(0);
}
console.log(bad ? `\n${bad} check(s) with new failures` : '\nNo new failures.');
srv.close(); process.exit(bad ? 1 : 0);
