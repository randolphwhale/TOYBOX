// INT-P1 hook checks (HOOKS3 w4_realm / w4_champ rows marked DONE by INT-P1): Machine Tender `support` def + minions cleared with the
// boss, multi-boss bar follows the engaged boss, defineBagItem in the RPG bag, structural clockwork yields to a blast, kart tow rule
// for racers driving under the road, f4 pinch guard for round colliders. Headless, ~15 s. node dev/qa/p1_hooks.mjs [--verbose] [--json]
import { engine, makeWorld, stubInput, setInput, finish, flag, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose'); const fails = []; let checks = 0;
const ok = (c, what, extra = '') => { checks++; if (!c) fails.push(what + (extra !== '' ? ' (' + extra + ')' : '')); if (VERBOSE) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? '  ' + extra : '')); };
const DT = 1 / 60;
const E = await engine();
const S = silence();
const tick = (w, inp, n = 1) => { for (let i = 0; i < n; i++) { w.update(DT); inp.clearEdges(); } };
const base = (parts = [], ext = {}) => ({ version: 1, name: 'QA hooks', settings: { sky: 'day' }, ext,
  parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} }, { id: 's', type: 'start', pos: [0, 1, -10], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    ...parts.map((p, i) => ({ id: p.id || 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
async function world(level) { const w = await makeWorld(level); const inp = stubInput(); setInput(w, inp); tick(w, inp, 2); return { w, inp }; }
try {
  // Boss Builder: Machine Tender support def, minions go with the boss
  { const SUP = E.registry.getDef('slime') ? 'slime' : E.registry.allDefs().find((d) => d.category === 'enemies' && !d.boss && !d.clockwork && d.id !== 'cb_foe' && !/boss/.test(d.id))?.id;
    const { w, inp } = await world(base([{ type: 'boss_core', pos: [0, 0.5, 4], props: { pattern: 'machine_tender', support: SUP, arena: 40 } }]));
    const b = w.entities.find((e) => e.part?.type === 'boss_core'); tick(w, inp, 240);
    ok(!!b && b.supportDef() === SUP, 'support prop names the generator part', b?.supportDef?.());
    ok(b.gens.length > 0 && b.gens.every((e) => e.part?.type === SUP && e.bossSupport === b), 'generators are the support part', b.gens.map((e) => e.part?.type).join());
    const gens = b.gens.slice(); b.die('poof'); tick(w, inp, 120);
    ok(gens.every((e) => e.dead || e.alive === false || e._removed), 'generators do not outlive the boss');
    ok(E.registry.getDef('boss_core')?.props?.support?.default === 'cb_foe', 'boss_core support prop default'); }
  { const kc = await import('../../src/parts/kit_combat.js'); const d = kc.bossCoreDef({ id: 'qa_tender', label: 'QA Tender', pattern: 'machine_tender', support: 'goomba' });
    ok(d.props.support.default === 'goomba', 'bossCoreDef spec.support becomes the prop default'); }
  // boss bar: two bosses, the engaged one wins
  { const { w, inp } = await world(base([{ id: 'b1', type: 'boss_core', pos: [0, 0.5, -4], props: { name: 'Near One', arena: 4 } }, { id: 'b2', type: 'boss_core', pos: [0, 0.5, 6], props: { name: 'Far One', arena: 4 } }]));
    const p = w.ctx.player; p.iframes = 1e9; p.pos.set(0, 0.05, -10); tick(w, inp, 40);
    const bar = w.ctx.bossBar; ok(bar.state.visible && bar.state.name === 'Near One', 'bar shows the nearest boss first', bar.state.name);
    const far = w.entities.find((e) => e.part?.id === 'b2'); far.hp -= 2; tick(w, inp, 40);
    ok(bar.state.name === 'Far One', 'bar switches to the boss being fought', bar.state.name); }
  // RPG bag: franchise items
  { const kd = await import('../../src/systems/kitdata.js'); const it = await import('../../src/kits/rpg/data/items.js');
    kd.defineBagItem('champ', { id: 'qa_rosette', label: 'QA Rosette', icon: 'key' }); kd.defineBagItem('champ', { id: 'qa_gel', label: 'QA Gel', use: { heal: 10 } });
    ok(it.itemInfo('qa_rosette')?.group === 'key' && it.itemInfo('qa_gel')?.group === 'tool', 'defineBagItem -> itemInfo (key / usable)');
    ok(it.franchiseBagItems().some((x) => x.id === 'qa_rosette'), 'franchiseBagItems lists them');
    const { w, inp } = await world(base([{ type: 'rpg_shop', pos: [6, 0.5, 6] }])); const R = w.ctx.kits.rpg;
    if (R?.addItem) { ok(R.addItem('qa_rosette', 2, true) === 2 && R.count('qa_rosette') === 2, 'rpg addItem takes a franchise item'); }
    else ok(false, 'rpg kit present in a level with an rpg part'); tick(w, inp, 2); }
  // structural clockwork yields to a blast
  { let tested = 0;
    for (const cw of E.registry.allDefs().filter((d) => d.structural && d.clockwork)) {
      const { w, inp } = await world(base([{ type: cw.id, pos: [0, 0.5, 6] }])); const e = w.entities.find((x) => x.part?.type === cw.id);
      if (e?.unkillable && typeof e.springStomp === 'function') { tested++; e.onHit({ kind: 'slash', damage: 3, from: w.ctx.player }, w.ctx); ok(!e.dead && !e.dying, 'structural clockwork shrugs off a slash', cw.id);
        e.onHit({ kind: 'explosion', damage: 3, from: w.ctx.player }, w.ctx); tick(w, inp, 2); ok(!!(e.dead || e.dying || e._removed), 'a blast breaks structural clockwork', cw.id); }
      w.dispose(); if (tested >= 2) break;
    }
    ok(tested > 0, 'found unkillable structural clockwork to test'); }
  // kart tow: a rival driving under the deck is towed (source-level check: the rule is in race._recover)
  { const fs = await import('fs'); const src = fs.readFileSync(new URL('../../src/kits/kart/race/race.js', import.meta.url), 'utf8');
    ok(/r\.underT = under \?/.test(src) && /r\.underT > 2\) this\._tow\(r\)/.test(src), 'race._recover has the under-the-road tow rule'); }
  // f4 pinch guard: a body swimming into the cusp of two overlapping spheres stops outside both
  { const THREE = E.THREE; const { CollisionWorld } = await import('../../src/collision/CollisionWorld.js'); const cwld = new CollisionWorld();
    const A = cwld.add({ shape: 'sphere', r: 4.5, offset: [-3.3, 0, 1.2], flags: { solid: true } }), B = cwld.add({ shape: 'sphere', r: 3.75, offset: [3.76, 0.75, -1.37], flags: { solid: true } });
    const b = { pos: new THREE.Vector3(0.6, 1.45, -9), vel: new THREE.Vector3(), radius: 0.4, height: 1.6, stepHeight: 0.35, snap: 0.35, maxSlopeDeg: 50, grounded: false };
    let inside = 0; for (let f = 0; f < 240; f++) { b.vel.set(-0.05 * 6, 0, 6); cwld.moveBody(b, DT); for (const c of [A, B]) if (c.containsPoint(b.pos.x, b.pos.y + 1.54, b.pos.z) || c.containsPoint(b.pos.x, b.pos.y + 0.42, b.pos.z)) inside++; }
    ok(inside === 0, 'no embedding in a two-sphere cusp', inside + ' frames'); }
} catch (e) { fails.push('threw: ' + (e?.stack || e)); }
S.restore();
const errs = S.errs.filter((e) => !/AudioContext|WebGL|localStorage/.test(e)); ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | ').slice(0, 300));
finish({ name: 'p1_hooks', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, offenders: fails });
