// V1-03 Feel and moves: climb parts (build, budgets, climb colliders at min / max length), move toggles, tuning presets,
// and the replay metrics table (dev/A/movement.metrics.mjs) must report 0 warnings.
// Run: node dev/qa/v1_feel.test.mjs [--json] [filter]
import { execFileSync } from 'child_process';
import path from 'path';
import { finish, FILTER, silence, log, ROOT } from './lib.mjs';
const s0 = silence();
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { T0, derive } = await import('../../src/play/PlayerController.js');
const { FEEL_PRESETS } = await import('../../src/play/player/tuning.js');
const { mkWorld, P, flat } = await import('../A/movement.lib.mjs');
s0.restore();

let pass = 0, fail = 0; const offenders = []; const metrics = {};
async function T(name, fn) {
  if (FILTER && !name.toLowerCase().includes(FILTER.toLowerCase())) return;
  const s = silence(); let r;
  try { r = await fn(); } catch (e) { r = { ok: false, msg: 'THROW ' + String(e.stack || e).split('\n').slice(0, 3).join(' | ') }; }
  s.restore();
  const ok = r === true || (r && r.ok); const msg = r && r.msg ? '  (' + r.msg + ')' : '';
  if (ok) { pass++; log('  PASS ' + name + msg); } else { fail++; offenders.push(name + msg); log('  FAIL ' + name + msg); }
}
const ok = (cond, msg) => ({ ok: !!cond, msg });

const CLIMB_PARTS = { ladder: 'ladder', climb_net: 'net', climb_vines: 'net', climb_wall: 'net', climb_pole: 'pole', monkey_bars: 'bars', ceiling_grate: 'bars', climb_rope: 'rope', wallkick_shaft: null };
const TRI_BUDGET = 60000;
const part = (type, props = {}) => ({ id: 'q', type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props });
const tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return n | 0; };

log('climb parts');
for (const [type, kind] of Object.entries(CLIMB_PARTS)) {
  await T(`${type}: builds at min / default / max size within budget, carries climb '${kind ?? 'wall flags'}'`, () => {
    const d = registry.getDef(type); if (!d) return ok(false, 'not registered');
    const sizes = [{ length: 0.5, height: 0.5, width: 0.5 }, {}, { length: 64, height: 64, width: 32 }];
    let worst = 0, info = [];
    for (const props of sizes) {
      const p = part(type, props); const m = d.buildMesh(p, kit); const n = tris(m); worst = Math.max(worst, n);
      const cols = d.colliders(p) || [];
      if (!cols.length) return ok(false, 'no colliders for ' + JSON.stringify(props));
      if (kind && !cols.some((c) => (c.climb || c.flags?.climb) === kind)) return ok(false, `no climb '${kind}' collider for ${JSON.stringify(props)}`);
      if (!kind && !cols.some((c) => c.solid !== false)) return ok(false, 'shaft has no solid walls');
      info.push(n);
    }
    metrics[type + '_maxTris'] = worst;
    return ok(worst <= TRI_BUDGET, `tris ${info.join(' / ')}`);
  });
}
await T('climb parts scale by length props (scaleMode none, longer ladder -> taller climb sensor)', () => {
  const d = registry.getDef('ladder'); const a = d.colliders(part('ladder', { length: 2 })), b = d.colliders(part('ladder', { length: 12 }));
  const h = (cs) => Math.max(...cs.filter((c) => (c.climb || c.flags?.climb) === 'ladder').map((c) => c.size?.[1] ?? c.h ?? c.height ?? 0));
  return ok(d.scaleMode === 'none' && h(b) > h(a) * 4, `scaleMode ${d.scaleMode}, sensor h ${h(a)} -> ${h(b)}`);
});

log('tuning / toggles');
await T('feel presets derive sane jump heights (floaty > default > weighty)', () => {
  const H = (fn) => { const t = { ...T0 }; fn?.(t); return derive(t).jump.apex; };
  const base = H(null), fl = H(FEEL_PRESETS.floaty), we = H(FEEL_PRESETS.weighty);
  return ok(Number.isFinite(base) && fl > base && we < base && Math.abs(base - 2.67) < 0.15, `floaty ${fl} default ${base} weighty ${we}`);
});
await T('level ext.player.moves turns moves off (no spin, no climb)', () => {
  const s = mkWorld([...flat(), P('ladder', [0, 0, 3], { props: { length: 4 } })], [0, 0.05, 0], 0, { ext: { player: { moves: { spin: false, climb: false } } }, silent: true });
  s.settle(10); let spun = false, climbed = false;
  s.run(120, (f, p, i) => { if (f === 2) i.press('attack'); if (f === 4) i.release('attack'); i.move.z = f > 10 ? 1 : 0; if (p.isSpinning) spun = true; if (p.isClimbing) climbed = true; });
  return ok(!spun && !climbed, `spun ${spun}, climbed ${climbed}`);
});
await T('setMove() toggles at runtime and emits playerKnack', () => {
  const s = mkWorld(flat(), [0, 0.05, 0], 0, { silent: true }); s.settle(5); const ev = [];
  const bus = s.w.ctx.events; const off = bus?.on?.('playerKnack', (e) => ev.push(e));
  s.p.setMove('spin', false); const offNow = !s.p.moveEnabled('spin'); s.p.setMove('spin', true);
  off?.();
  return ok(offNow && s.p.moveEnabled('spin') && (bus?.on ? ev.length === 2 : true), `events ${ev.length}`);
});

log('replay metrics');
await T('movement.metrics.mjs: every row passes', () => {
  let out = '';
  try { out = execFileSync(process.execPath, [path.join(ROOT, 'dev/A/movement.metrics.mjs')], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 300000 }); } catch (e) { out = String(e.stdout || e); }
  const m = out.match(/(\d+) pass, (\d+) warn/); if (!m) return ok(false, 'no summary line');
  metrics.metricsPass = +m[1]; metrics.metricsWarn = +m[2];
  const warns = out.split('\n').filter((l) => /\bWARN\b/.test(l)).map((l) => l.trim()).slice(0, 3);
  return ok(+m[2] === 0, `${m[1]} pass, ${m[2]} warn${warns.length ? ' | ' + warns.join(' | ') : ''}`);
});

finish({ name: 'v1_feel', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics, offenders });
