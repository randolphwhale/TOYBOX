// Stream 0D. Runs every QA harness (each in its own node process with --json) plus the dev/A guard tests, prints a table.
//   node dev/qa/run-all.mjs [--only a,b] [--skip a,b] [--no-build] [--baseline [docs/qa/baseline.md]] [--quick]
//   --baseline  also writes a markdown report (default docs/qa/baseline.md) with the table and top offenders per harness
//   --quick     skips the browser harnesses (perf.budget, bundle.budget)
// run-all is a report: it exits 0 unless a harness crashed (no QA_RESULT line / timeout). Gate decisions read the table.
// Each harness also runs alone: node dev/qa/<name>.mjs [filter] (human output) or with --json (one QA_RESULT line).
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { ROOT, QA_DIR, ARGS, flag, opt, log, table, mdTable, ensureDist } from './lib.mjs';

const H = [
  { name: 'menu.nav', file: 'dev/qa/menu.nav.mjs', min: 2 },
  { name: 'gallery.scale', file: 'dev/qa/gallery.scale.mjs', min: 5 },
  { name: 'level.compat', file: 'dev/qa/level.compat.mjs', min: 10 },
  { name: 'replay', file: 'dev/qa/replay.mjs', min: 10 },
  { name: 'camera.metrics', file: 'dev/qa/camera.metrics.mjs', min: 10 },
  { name: 'text.lint', file: 'dev/qa/text.lint.mjs', min: 2 },
  { name: 'originality.lint', file: 'dev/qa/originality.lint.mjs', min: 2 },
  { name: 'bundle.budget', file: 'dev/qa/bundle.budget.mjs', min: 5, browser: true },
  { name: 'perf.budget', file: 'dev/qa/perf.budget.mjs', min: 30, browser: true },
  // dev/A guards (PLAN3 6: dev/A/* stay green); parsed from their plain output
  { name: 'A:movement.test', file: 'dev/A/movement.test.mjs', min: 5, plain: (out, code) => { const m = out.match(/(\d+) passed, (\d+) failed/); return { status: code === 0 && m && +m[2] === 0 ? 'PASS' : 'FAIL', summary: m ? `${m[1]} passed, ${m[2]} failed` : 'no summary line' }; } },
  { name: 'A:world.smoke', file: 'dev/A/world.smoke.mjs', min: 5, plain: (out) => { const c = out.match(/construct errors (\d+)/), u = out.match(/update errors (\d+)/); const n = (+(c?.[1] ?? 1)) + (+(u?.[1] ?? 1)); return { status: n ? 'FAIL' : 'PASS', summary: `construct errors ${c?.[1] ?? '?'}, update errors ${u?.[1] ?? '?'}` }; } },
  { name: 'format.test (0B)', file: 'dev/qa/format.test.mjs', min: 5, plain: (out, code) => { const m = out.match(/(\d+) passed, (\d+) failed/); return { status: code === 0 && (!m || +m[2] === 0) ? 'PASS' : 'FAIL', summary: m ? `${m[1]} passed, ${m[2]} failed` : `exit ${code}` }; } },
  { name: 'A:specials.smoke', file: 'dev/A/specials.smoke.mjs', min: 5, plain: (out) => { const m = out.match(/^bad (\d+)/m); const fails = out.split('\n').filter((l) => l.startsWith('FAIL')).map((l) => l.slice(0, 160)); return { status: m && +m[1] === 0 ? 'PASS' : 'FAIL', summary: m ? `${m[1]} showcases with errors` : 'no summary line', offenders: fails }; } },
  // Wave 3 kits (docs/HOOKS3.md "Wave 3 requests"; each prints QA_RESULT with --json unless marked plain)
  { name: 'w3_chunks', file: 'dev/qa/w3_chunks.mjs', min: 1 },
  { name: 'w3_vehicles', file: 'dev/qa/w3_vehicles.mjs', min: 3 },
  { name: 'w3_kart_track.test', file: 'dev/qa/w3_kart_track.test.mjs', min: 5 },
  { name: 'w3_kart_track.pieces', file: 'dev/qa/w3_kart_track.pieces.mjs', min: 5 },
  { name: 'w3_kart_race', file: 'dev/qa/w3_kart_race.mjs', min: 5 },
  { name: 'w3_battle_engine.test', file: 'dev/qa/w3_battle_engine.test.mjs', min: 1 },
  { name: 'w3_battle_engine.sim', file: 'dev/qa/w3_battle_engine.sim.mjs', min: 1 },
  { name: 'w3_battle_world', file: 'dev/qa/w3_w3_battle_world.mjs', min: 3 },
  { name: 'w3_battle_world.showcase', file: 'dev/qa/w3_w3_battle_world.showcase.mjs', min: 3, plain: (out, code) => ({ status: code === 0 ? 'PASS' : 'FAIL', summary: (out.trim().split('\n').filter(Boolean).slice(-1)[0] || 'exit ' + code).slice(0, 200) }) },
  { name: 'w3_cards', file: 'dev/qa/w3_cards.test.mjs', min: 3 },
  { name: 'w3_cards.browser', file: 'dev/qa/w3_cards.browser.mjs', min: 5, browser: true },
  { name: 'w3_home', file: 'dev/qa/w3_home.test.mjs', min: 5 },
  { name: 'w3_rpg', file: 'dev/qa/w3_rpg.mjs', min: 3 },
  { name: 'w3_challenge.test', file: 'dev/qa/w3_challenge.test.mjs', min: 3 },
  { name: 'w3_suits', file: 'dev/qa/w3_suits.course.mjs', min: 3, plain: (out, code) => ({ status: code === 0 ? 'PASS' : 'FAIL', summary: (out.trim().split('\n').filter(Boolean).slice(-1)[0] || 'exit ' + code).slice(0, 200) }) },
  { name: 'w3_audio', file: 'dev/qa/w3_audio.test.mjs', min: 1 },
  { name: 'w3_combat', file: 'dev/qa/w3_combat.mjs', min: 3 },
  // Wave 5 built-in games (V3_WAVE5 1.5, W5a-INFRA)
  { name: 'g_builder', file: 'dev/qa/g_builder.mjs', min: 3 },
  { name: 'g_layer', file: 'dev/qa/g_layer.test.mjs', min: 1 },
  { name: 'g_authoring', file: 'dev/qa/g_authoring.mjs', min: 5 },
  { name: 'g_replay', file: 'dev/qa/g_replay.mjs', min: 15 },
  { name: 'determinism.lint', file: 'dev/qa/determinism.lint.mjs', min: 1, plain: (out, code) => ({ status: code === 0 && /^PASS$/m.test(out) ? 'PASS' : 'FAIL', summary: out.trim().split('\n')[0] }) },
];
const only = opt('only', ''), skip = opt('skip', '');
const sel = H.filter((h) => (!only || only.split(',').some((o) => h.name.includes(o))) && !(skip && skip.split(',').some((o) => h.name.includes(o))) && !(flag('quick') && h.browser));

function runOne(h) {
  return new Promise((res) => {
    const t0 = Date.now();
    const args = [path.join(ROOT, h.file), ...(h.plain ? [] : ['--json'])];
    const ch = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, QA_RUN_ALL: '1' } });
    let out = '';
    ch.stdout.on('data', (d) => (out += d)); ch.stderr.on('data', (d) => (out += d));
    const to = setTimeout(() => { ch.kill('SIGKILL'); out += '\nTIMEOUT'; }, h.min * 60000);
    ch.on('close', (code) => {
      clearTimeout(to); const secs = Math.round((Date.now() - t0) / 1000);
      let r = null;
      if (h.plain) r = { name: h.name, ...h.plain(out, code) };
      else { const line = out.split('\n').reverse().find((l) => l.startsWith('QA_RESULT ')); try { r = line ? JSON.parse(line.slice(10)) : null; } catch (e) { r = null; } }
      if (!r) r = { name: h.name, status: 'CRASH', summary: (out.trim().split('\n').slice(-3).join(' / ') || 'no output').slice(0, 220) };
      r.secs = secs; r.name = h.name; res(r);
    });
  });
}

if (!flag('no-build') && sel.some((h) => h.browser)) { log('building /tmp/qa/dist ...'); try { ensureDist({ rebuild: true }); } catch (e) { log('BUILD FAILED: ' + e.message.slice(0, 200)); } }
const results = [];
for (const h of sel) { process.stdout.write(`running ${h.name} ... `); const r = await runOne(h); results.push(r); log(`${r.status} (${r.secs}s)`); }
const rows = results.map((r) => ({ harness: r.name, status: r.status, secs: r.secs, summary: r.summary }));
log('\n' + table(rows));

const bi = ARGS.indexOf('--baseline');
if (bi >= 0) {
  const file = path.resolve(ROOT, ARGS[bi + 1] && !ARGS[bi + 1].startsWith('--') ? ARGS[bi + 1] : 'docs/qa/baseline.md');
  const top = (name, n) => { const r = results.find((x) => x.name === name); return r?.offenders?.length ? r.offenders.slice(0, n).map((o) => '- ' + o).join('\n') : '_none_'; };
  const md = [
    '# QA baseline (dev/qa, stream 0D)', '',
    `Generated ${new Date().toISOString()} by \`node dev/qa/run-all.mjs --baseline\` on the shared tree (other wave 0 streams were editing it at the same time).`,
    'Browser harnesses run headless Chrome with SwiftShader on the container: draw calls / triangles / bundle sizes are exact, times are indicative only.', '',
    '## Summary', '', mdTable(rows), '',
    '## menu.nav: top offenders (panel @ fps: moves for a 70 ms tap / a 1 s hold)', '',
    (results.find((x) => x.name === 'menu.nav')?.rows ? mdTable(results.find((x) => x.name === 'menu.nav').rows) + '\n' : ''), top('menu.nav', 12), '', ...(results.find((x) => x.name === 'menu.nav')?.notes || []).map((n) => '> ' + n), '',
    '## gallery.scale: top offenders (UV density ratio at scale 6 vs 1; 1.0 = world-scale UVs, 0.167 = fixed UVs stretched 6x)', '',
    `By franchise: ${Object.entries(results.find((x) => x.name === 'gallery.scale')?.metrics?.byFranchise || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-'}`, '',
    top('gallery.scale', 40), '', ...(results.find((x) => x.name === 'gallery.scale')?.notes || []).map((n) => '> ' + n), '',
    ...results.filter((r) => !['menu.nav', 'gallery.scale'].includes(r.name)).flatMap((r) => [`## ${r.name}: ${r.status}`, '', r.summary, '', top(r.name, 10), ...(r.notes?.length ? ['', ...r.notes.map((n) => '> ' + n)] : []), '']),
  ].join('\n');
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, md); log('wrote ' + path.relative(ROOT, file));
}
process.exitCode = results.some((r) => r.status === 'CRASH') ? 1 : 0;
