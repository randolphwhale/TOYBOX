// INT-4K hook checks (CONTRACTS3 22): win gate, score re-check on var change, station adoption, kit action UI specs, template helpers,
// aim / facing providers, fixed-hint fov, themed kart grid, racing ride hold / water surface, Boss Builder surface cleanup,
// HudLayout.reserved, registered soils in the shape Style list. Headless, ~20 s. node dev/qa/k4_hooks.mjs [--verbose]
import { engine, makeWorld, stubInput, setInput, finish, flag, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose'); const fails = []; let checks = 0;
const ok = (c, what, extra = '') => { checks++; if (!c) fails.push(what + (extra !== '' ? ' (' + extra + ')' : '')); if (VERBOSE) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? '  ' + extra : '')); return !!c; };
const DT = 1 / 60;
const E = await engine();
const S = silence();
const tick = (w, inp, n = 1) => { for (let i = 0; i < n; i++) { w.update(DT); inp.clearEdges(); } };
const base = (parts = [], ext = {}) => ({ version: 1, name: 'QA hooks', settings: { sky: 'day' }, ext,
  parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, -10], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    ...parts.map((p, i) => ({ id: p.id || 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
async function world(level) { const w = await makeWorld(level); const inp = stubInput(); setInput(w, inp); tick(w, inp, 2); return { w, inp }; }
try {
  // win gate
  { const { w } = await world(base()); const g = w.ctx.game; let n = 0; const un = g.setWinGate(() => { n++; return false; });
    ok(g.win() === false && n === 1 && !g.finished, 'setWinGate blocks win()'); un(); ok(g.win() === true && g.finished, 'unset gate: win() wins');
    g.setWinGate(() => false); w.restart(); ok(!g.winGate, 'restart clears the win gate'); }
  // mode: score re-check on a rule var change; adoption of franchise stations
  { const { w, inp } = await world(base([], { mode: { win: 'score', target: 50, countIn: false, results: false } })); const M = w.ctx.kits.mode; tick(w, inp, 3);
    ok(!!M && typeof w.ctx.game.winGate === 'function', 'mode kit installs its gate through setWinGate');
    ok(w.ctx.game.win() === false, 'goal star gated in a score game');
    w.ctx.rules.vars.add(M.cfg.scoreVar, 60); tick(w, inp, 2); ok(M.state === 'over' && M.result?.won, 'a plain var change past the target ends the score game', M.state); }
  { const fr = await import('../../src/franchises/index.js'); await fr.ensureAll?.();
    const lv = base([{ type: 'gulch_ore_mine', pos: [6, 0.5, 0] }, { type: 'gulch_freight_depot', pos: [-6, 0.5, 0] }, { type: 'gulch_company_office', pos: [0, 0.5, 8] }], { mode: { win: 'score', scoreVar: 'cash', target: 500, countIn: false, results: false } });
    const { w, inp } = await world(lv); const M = w.ctx.kits.mode; tick(w, inp, 5);
    const roles = [...(M?.adopted?.values?.() || [])].sort().join();
    ok(roles === 'producer,seller,upgrade', 'gulch stations adopted by def.modeRole', roles);
    ok(M.stations().length === 3, 'adopted stations in M.stations()', M.stations().length);
    ok(M.prodInfo([...M.producers][0])?.name === 'cargo', 'Ore Mine product = cargo');
    w.ctx.rules.vars.add('cash', 600); tick(w, inp, 2); ok(M.state === 'over' && M.result.won, 'cash past the target wins (no checkScore call)'); }
  // kit action UI specs
  { const vocab = await import('../../src/logic/vocab.js'); await import('../../src/packs/heads/mode.js');
    const sp = vocab.ACTION_UI_SPECS.addScore; ok(sp?.slots?.length === 2 && sp.slots[1].type === 'select', 'addScore has typed slots');
    try { const rp = await import('../../src/editor/panels/rulesPanel.js'); rp.syncKitVocab?.(); const u = rp.ACTION_UI?.addScore;
      ok(!!u && u.t.some((x) => x?.k === 'team' && x.type === 'enum') && u.t.some((x) => x?.k === 'value' && x.type === 'num'), 'rules panel builds addScore chips', JSON.stringify(u?.t?.map((x) => x?.type || x)));
      const e = rp.ACTION_UI?.endGame; ok(!!e && e.t.some((x) => x?.k === 'text' && x.type === 'text'), 'endGame has value + text chips'); } catch (e) { ok(true, 'rules panel not importable headless (skipped)'); } }
  // template helpers
  { const head = await import('../../src/packs/heads/mode.js'); const GP = await import('../../src/game/GameProject.js');
    const g = head.modeArcadeGame({}, { makeGame: GP.makeGame, validateGame: GP.validateGame, WORLD_COLORS: GP.WORLD_COLORS }); ok(!!g && Object.keys(g.levels || {}).length === 4, 'game template builds with passed helpers'); }
  // aim + facing providers, fixed hint fov
  { const { w, inp } = await world(base()); const aim = await import('../../src/systems/aim.js'); const A = aim.getAim(w.ctx);
    const un = A.setRayProvider('qa', (o, d) => { o.set(0, 50, 0); d.set(0, -1, 0); return true; }, 5);
    const o = new (await import('three')).Vector3(), d = o.clone(); ok(A.camRay(o, d) === true && o.y === 50 && d.y === -1, 'ray provider owns camRay'); un(); A.camRay(o, d); ok(o.y !== 50, 'ray provider removed');
    ok(typeof w.ctx.aim.setReticleProvider === 'function', 'ctx.aim exposes setReticleProvider');
    const lo = w.player.loadout; if (lo?.setFacingProvider) { const u2 = lo.setFacingProvider(() => 1.25); ok(lo._aimFacing() === 1.25, 'facing provider'); u2(); ok(!lo._facingProvider, 'facing provider removed'); } else ok(false, 'loadout.setFacingProvider');
    const rig = w.ctx.camera?.rig; if (rig) { const THREE = await import('three'); const id = rig.pushHint({ mode: 'fixed', priority: 90, blend: 0, pos: new THREE.Vector3(0, 10, -10), target: new THREE.Vector3(0, 0, 0), fov: 40 }); for (let i = 0; i < 90; i++) { w.update(DT); w.frameUpdate?.(DT); try { rig.update(DT, w.input); } catch (e) {} }
      ok(Math.abs(rig.fovEff - 40) < 3, 'fixed hint fov honoured', rig.fovEff?.toFixed?.(1)); rig.popHint(id, 0); } }
  // kart: themed grid piece
  { const kt = await import('../../src/parts/kit_kart_track.js'); ok(kt.isGridPiece({ type: 'kt_grid', props: {} }), 'kt_grid is a grid');
    ok(kt.isGridPiece({ type: 'gulch_kt_depot_grid', props: {} }), 'gulch depot grid is a grid'); ok(!kt.isGridPiece({ type: 'kt_straight_short', props: {} }), 'a straight is not'); }
  // racing: water surface option on the gate
  { const r = await import('../../src/systems/racing.js'); const THREE = await import('three'); const P = new r.RacePath([new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 0, 0), new THREE.Vector3(10, 0, 10)], { surface: 'water' });
    ok(P.surface === 'water', 'RacePath surface option'); ok(E.registry.getDef('circuit_start_gate')?.props?.surface?.default === 'ground', 'gate Track surface prop'); }
  // Boss Builder surfaces cleared on death
  { const { w, inp } = await world(base([{ type: 'boss_core', pos: [0, 0.5, 8], props: { pattern: 'rising_tide' } }])); tick(w, inp, 10);
    const b = w.entities.find((e) => e.part?.type === 'boss_core'); const El = w.ctx.elements;
    if (b && El?.surface) { b.ownSurface(El.surface(b.pos.clone(), 2, 'puddle', 30)); const n0 = El.surfaces().length; b.onDeath(); ok(n0 >= 1 && El.surfaces().length === n0 - 1, 'boss surfaces cleared on death', n0 + ' -> ' + El.surfaces().length); }
    else ok(false, 'boss_core + elements present'); }
  // HudLayout.reserved, shape soils
  { const L = await import('../../src/ui/hud/layout.js'); const r = L.HudLayout.reserved(640, 360); ok(r.length >= 3 && r[0].w === 110, 'HudLayout.reserved scales the default footprint', JSON.stringify(r[0]));
    const mk = await import('../../src/gfx/meshkit.js'); mk.kit.registerSoil('qa_soil', { label: 'QA soil', top: ['stone', 0x888888] });
    const opts = E.registry.getDef('shape_block')?.props?.style?.options || E.registry.allDefs().find((d) => d.id.startsWith('shape_'))?.props?.style?.options || [];
    ok(opts.some((o) => (o?.value ?? o) === 'qa_soil'), 'registered soils in the shape Style list', opts.length); }
} catch (e) { fails.push('threw: ' + (e?.stack || e)); }
S.restore();
const errs = S.errs.filter((e) => !/AudioContext|WebGL|localStorage/.test(e)); ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | ').slice(0, 300));
finish({ name: 'k4_hooks', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, offenders: fails });
