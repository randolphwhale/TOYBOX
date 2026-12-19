// w4_meadow: Wobble Meadows Wave 4 checks (headless).
//   showcases  the four v4 showcases: every part type registered, World builds, 30 s of play, no error, hero never NaN
//   roster     clockwork roster rule (V3_WAVE4 directive 1): >= 9 roles, every size, no two share (pattern, role); structural ones
//              set def.structural, all others are defeatable (s2_play enemies checks the kill)
//   determinism  no Math.random / performance.now / Date.now in src/franchises/meadow/v4/**
//   kart       the eight kt_meadow_* pieces bake geometry; kart_track.gen.js is fresh; Windmill Whirl builds with karts stepping
//   data       loot tables, legend cards, townsfolk dialogues + quest chain wiring
//   parity     counts against the PLAN3 section 5 checklist (printed)
// Usage: node dev/qa/w4_meadow.mjs [--only=showcases,roster,determinism,kart,data,parity]
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { engine, makeWorld, silence, finish, log, opt, showcases, ROOT } from './lib.mjs';

const E = await engine();
const { registry } = E;
await registry.ensureAll?.();
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const fails = []; const notes = [];
const V4 = path.join(ROOT, 'src/franchises/meadow/v4');
const v4mod = await import(path.join(V4, 'index.js'));
const v4ids = new Set(v4mod.V4_DEFS.map((d) => d.id));
const v4 = registry.allDefs().filter((d) => v4ids.has(d.id));
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const V4_NAMES = ['Clockwork Clover', "Tilly's Acres", 'Sproutling Trail', 'Windmill Whirl'];

if (want('showcases')) {
  const list = (await showcases('meadow:')).filter((s) => V4_NAMES.some((n) => (s.level?.name || '').includes(n)));
  if (list.length !== 4) fails.push(`showcases: expected 4 v4 showcases, found ${list.length}`);
  for (const s of list) {
    const missing = [...new Set((s.level.parts || []).map((p) => p.type).filter((t) => !registry.getDef(t)))];
    if (missing.length) { fails.push(`${s.key}: unknown part types ${missing.join(', ')}`); continue; }
    const sil = silence(); let w = null, err = null, nan = false;
    try { w = await makeWorld(s.level, { noBatch: true }); step(w, 60 * 30); const p = w.ctx.player?.pos; nan = !p || !Number.isFinite(p.x + p.y + p.z); } catch (e) { err = e; }
    const errs = sil.errs || [];
    sil.restore(); try { w?.dispose?.(); } catch (e) { /* ignore */ }
    if (err) fails.push(`${s.key}: ${err.message}`); else if (nan) fails.push(`${s.key}: hero position NaN`);
    else if (errs.length) fails.push(`${s.key}: console errors: ${String(errs[0]).slice(0, 200)}`);
    notes.push(`showcase ${s.key}: ${s.level.parts.length} parts${err ? ' ERROR' : ''}`);
  }
}

if (want('roster')) {
  const cw = v4.filter((d) => d.clockwork && !d.hidden);
  const roles = new Set(cw.map((d) => d.courseRole).filter(Boolean)); const sizes = new Set(cw.map((d) => d.sizeClass).filter(Boolean));
  const pairs = new Map(); for (const d of cw) { if (!d.coursePattern || !d.courseRole) fails.push(`roster: ${d.id} missing from the roster table`); const k = d.coursePattern + '|' + d.courseRole; if (pairs.has(k)) fails.push(`roster: ${d.id} and ${pairs.get(k)} share pattern + role`); pairs.set(k, d.id); }
  if (roles.size < 9) fails.push(`roster: only ${roles.size} roles`);
  for (const s of ['tiny', 'normal', 'large', 'giant']) if (!sizes.has(s)) fails.push(`roster: no ${s} clockwork enemy`);
  const src = fs.readFileSync(path.join(V4, 'clockwork.js'), 'utf8').slice(0, 4000);
  if (!/\| id\s+\| movement pattern/.test(src)) fails.push('roster: the enemy table is not at the top of clockwork.js');
  const structural = cw.filter((d) => d.structural).map((d) => d.id);
  notes.push(`roster: ${cw.length} clockwork, ${roles.size} roles, sizes ${[...sizes].join('/')}, structural ${structural.join(', ')}`);
}

if (want('determinism')) {
  for (const f of fs.readdirSync(V4).filter((f) => f.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(V4, f), 'utf8').replace(/\/\/.*$/gm, '');
    for (const bad of ['Math.random', 'performance.now', 'Date.now']) if (s.includes(bad)) fails.push(`determinism: ${f} uses ${bad}`);
  }
}

if (want('kart')) {
  const pieces = v4.filter((d) => /^kt_meadow_/.test(d.id));
  if (pieces.length !== 8) fails.push(`kart: ${pieces.length} kt_meadow_ pieces (want 8)`);
  const K = (await import(path.join(ROOT, 'src/packs/ns.js'))).packNS('kit_kart_track');
  for (const d of pieces) { try { const g = K.pieceGeom({ id: 'x', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); if (!g?.segs?.length || g.segs.some((s) => !(s.n > 1))) fails.push(`kart: ${d.id} bakes no road`); } catch (e) { fails.push(`kart: ${d.id}: ${e.message}`); } }
  const r = spawnSync(process.execPath, [path.join(ROOT, 'dev/qa/w4_meadow_kart_bake.mjs'), '--check'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) fails.push('kart: ' + ((r.stderr || r.stdout || '').trim().split('\n').pop()));
  notes.push(`kart: ${pieces.length} pieces`);
}

if (want('data')) {
  const kd = await import(path.join(ROOT, 'src/systems/kitdata.js'));
  for (const t of ['meadow_picnic', 'meadow_hive']) if (!kd.LOOT_TABLES[t]) fails.push(`data: loot table ${t} missing`);
  const legends = kd.LEGEND_CARDS.filter((c) => c.fr === 'meadow'); if (legends.length < 6) fails.push(`data: ${legends.length} meadow legend cards`);
  for (const c of legends) if (!registry.getDef(c.art)) fails.push(`data: legend ${c.id} art ${c.art} is not a part`);
  const town = await import(path.join(V4, 'town.js'));
  const names = new Set(['Farmer Tilly', 'Baker Bun', 'Pip the Kid', 'Miller Oswin', 'Beekeeper Honora', 'Old Grubb']);
  for (const q of town.CHAIN) { if (!names.has(q.giver)) fails.push(`data: quest ${q.id} giver ${q.giver} unknown`); for (const s of q.steps) if (s.type === 'talk' && !names.has(s.who)) fails.push(`data: quest ${q.id} talks to unknown ${s.who}`); if (q.requires && !town.CHAIN.some((x) => x.id === q.requires)) fails.push(`data: quest ${q.id} requires unknown ${q.requires}`); }
  for (const [k, d] of Object.entries(town.DIALOGUES)) { const ids = new Set(d.nodes.map((n) => n.id)); for (const n of d.nodes) for (const g of [n.goto, n.else, ...(n.choices || []).map((c) => c.goto)]) if (g && g !== '$end' && !ids.has(g)) fails.push(`data: dialogue ${k} node ${n.id} -> missing ${g}`); for (const n of d.nodes) for (const a of [...(n.choices || []).flatMap((c) => c.do || [])]) if (a.do === 'rpgQuest' && !town.CHAIN.some((q) => q.id === a.value)) fails.push(`data: dialogue ${k} offers unknown quest ${a.value}`); }
  notes.push(`data: ${legends.length} legends, ${town.CHAIN.length} quests, ${Object.keys(town.DIALOGUES).length} dialogues`);
}

if (want('parity')) {
  const by = (f) => v4.filter((d) => !d.hidden && f(d)).length; const tag = (d, t) => (d.tags || []).includes(t);
  const c = {
    enemies: by((d) => d.category === 'enemies' && !tag(d, 'boss')), clockwork: by((d) => d.clockwork), minibosses: by((d) => tag(d, 'miniboss')), bosses: by((d) => tag(d, 'boss') && !tag(d, 'miniboss')),
    mechanisms: by((d) => d.category === 'contraptions' || d.category === 'obstacles'), signature: by((d) => tag(d, 'signature')), items: by((d) => d.category === 'items'),
    land: by((d) => d.category === 'land' || d.category === 'decor' || d.category === 'nature'), rides: by((d) => d.category === 'vehicles' || /_vh_/.test(d.id)), kart: by((d) => /^kt_meadow_/.test(d.id)),
    townsfolk: by((d) => /^npc_meadow_/.test(d.id)), suits: by((d) => /^suit_meadow_/.test(d.id)),
  };
  notes.push('parity (new in v4): ' + Object.entries(c).map(([k, v]) => `${k} ${v}`).join(', '));
}

for (const n of notes) log('  ' + n);
finish({ name: 'w4_meadow', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? `${fails.length} problems` : `meadow v4: ${v4.length} defs, ${notes.length} checks clean`, offenders: fails, notes });
