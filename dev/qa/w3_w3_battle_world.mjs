// W3-05 pet battle world + UI (stream w3_battle_world): headless checks of the battle service (src/kits/battle/world/**)
// against the real engine, with a fake ctx (no World), plus the 180 procedural pet models and the bt_ part defs.
// Run: node dev/qa/w3_w3_battle_world.mjs [--json]
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const THREE = await import('three');
const { kit } = await import(ROOT + '/src/gfx/meshkit.js');
const K = await import(ROOT + '/src/kits/battle/index.js');
const E = await import(ROOT + '/src/kits/battle/engine/index.js');
const PM = await import(ROOT + '/src/kits/battle/world/petModel.js');
const OW = await import(ROOT + '/src/kits/battle/world/overworld.js');
const JSON_OUT = process.argv.includes('--json');

const results = []; let failed = 0;
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); if (!ok) failed++; if (!JSON_OUT) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const quiet = async (fn) => { const o = console.error, w = console.warn; const errs = []; console.error = (...a) => errs.push(a.join(' ')); console.warn = () => {}; try { return [await fn(), errs]; } finally { console.error = o; console.warn = w; } };

let lvN = 0;
function makeCtx(o = {}) {
  const ev = { h: {}, on(n, f) { (this.h[n] ||= []).push(f); return () => { this.h[n] = this.h[n].filter((x) => x !== f); }; }, emit(n, p) { (this.h[n] || []).forEach((f) => f(p)); } };
  const fired = [];
  const ctx = {
    THREE, kit, scene: new THREE.Scene(), camera: { camera: new THREE.PerspectiveCamera() }, events: ev, level: { name: 'Unit ' + (++lvN), settings: {}, ext: o.ext || {} },
    player: { pos: new THREE.Vector3(0, 0, 0), yaw: 0, object3D: new THREE.Group() }, world: { groundAt: () => 0, raycast: () => null, entities: [] }, entities: [],
    registerSystem() {}, rules: { fire: (t, p) => fired.push([t, p.group]) }, game: { coins: 50, addCoins(n) { this.coins += n; } }, kits: {}, save: o.save || null,
  };
  const B = K.install(ctx, ctx.world);
  return { ctx, B, fired };
}

// ---------------------------------------------------------------- 1. procedural pet models: all species build, look distinct
{
  const sigs = new Map(); let built = 0, bad = [];
  for (const sp of E.SPECIES_LIST) {
    let g = null; try { g = PM.buildPet(kit, sp); } catch (e) { bad.push(sp.id + ': ' + e.message); continue; }
    const P = g.userData.pet; let meshes = 0; g.traverse((m) => { if (m.isMesh) meshes++; });
    if (!P || !(P.height > 0.2) || meshes < 4) { bad.push(sp.id + ' tiny/empty'); continue; }
    built++;
    const sig = [P.plan, P.stage, P.types.join('+'), meshes, P.colors.base, P.colors.accent].join('|');
    sigs.set(sig, (sigs.get(sig) || 0) + 1);
    PM.disposePet(g);
  }
  check('pet models: every species builds', built === E.SPECIES_LIST.length && !bad.length, `${built}/${E.SPECIES_LIST.length}${bad.length ? ' ' + bad.slice(0, 3).join('; ') : ''}`);
  check('pet models: distinct looks', sigs.size >= E.SPECIES_LIST.length * 0.97, `${sigs.size} distinct signatures`);
  const plans = new Set(E.SPECIES_LIST.map((sp) => PM.planOf(sp)));
  check('pet models: body plans used', plans.size >= 6, [...plans].join(','));
}

// ---------------------------------------------------------------- 2. starter, wild battles, XP
{
  const { B, fired } = makeCtx();
  check('kit installs headless (autopilot, skip speed)', B.auto && B.speed === 8);
  const [rec] = await quiet(() => B.pickStarter(['tumblet', 'heximp', 'deckcrab'], 5));
  check('starter picker gives a pet', rec && B.store.party.length === 1 && B.store.starter, rec && `${rec.species} L${rec.lvl}`);
  const xp0 = B.store.party[0].xp, lv0 = B.store.party[0].lvl;
  const out = {};
  for (let i = 0; i < 5; i++) { const [r] = await quiet(() => B.start({ wild: { species: 'Digby', level: 3 } })); out[r?.outcome] = (out[r?.outcome] || 0) + 1; B.healParty(); }
  const p = B.store.party[0];
  check('wild battles resolve', (out.win || 0) >= 4, JSON.stringify(out));
  check('XP and levels gained', p.lvl > lv0 || p.xp > xp0, `L${lv0}->L${p.lvl} xp ${p.xp}`);
  check('rule triggers fire (battleStart / battleWon)', fired.some((f) => f[0] === 'battleStart') && fired.some((f) => f[0] === 'battleWon' && f[1] === 'Digby'));
  check('almanac records seen species', !!B.store.almanac.seen.digby);
}

// ---------------------------------------------------------------- 3. befriending (scripted Befriend choices)
{
  const { B, fired } = makeCtx();
  B.givePet('Heximp', 20, { toast: false });
  const t0 = B.store.tools.treat;
  B.autoPick = (st, legal) => legal.find((a) => a.type === 'befriend' && a.tool === 'golden') || legal.find((a) => a.type === 'befriend' && a.tool === 'treat') || null;
  B.store.tools.golden = 1;
  const [r] = await quiet(() => B.start({ wild: { species: 'Tumblet', level: 4 }, befriend: 'normal' }));
  check('befriend ends the battle', r?.outcome === 'befriend', r?.outcome);
  check('befriended pet joins the party', B.store.party.length === 2 && B.store.party[1].species === 'tumblet', B.store.party.map((x) => x.species).join(','));
  check('befriend tool consumed', (B.store.tools.golden || 0) === 0 && B.store.tools.treat === t0);
  check('petBefriended rule fires', fired.some((f) => f[0] === 'petBefriended'));
  // zone with befriending off: no befriend actions offered
  B.autoPick = (st, legal) => { if (legal.some((a) => a.type === 'befriend')) B._sawBefriend = true; return null; };
  await quiet(() => B.start({ wild: { species: 'Digby', level: 3 }, befriend: 'off' }));
  check('befriend "off" zones offer no tools', !B._sawBefriend);
  B.autoPick = null;
}

// ---------------------------------------------------------------- 4. learn moves + evolution after battle
{
  const { B } = makeCtx();
  const sp = E.SPECIES_LIST.find((s) => s.evolves?.length && s.evolves[0].lv && !s.static && s.evolves[0].lv <= 20);
  const lv = sp.evolves[0].lv - 1;
  const rec = B.givePet(sp.id, lv, { toast: false });
  rec.xp = E.xpNeed(lv) - 1;
  const [r] = await quiet(() => B.start({ wild: { species: 'Digby', level: 2 } }));
  const now = B.store.party[0];
  check('level-up then evolution', r?.outcome === 'win' && now.lvl >= lv + 1 && now.species !== sp.id, `${sp.id} L${lv} -> ${now.species} L${now.lvl}`);
  check('moves stay at <= 4 from the learnset', now.moves.length <= 4 && now.moves.every((m) => E.MOVES[m.id]), now.moves.map((m) => m.id).join('/'));
}

// ---------------------------------------------------------------- 5. trainer battle (party list), losing, whiteout, flee
{
  const { ctx, B, fired } = makeCtx();
  B.givePet('Tumblet', 5, { toast: false });
  const coins0 = ctx.game.coins;
  const [r] = await quiet(() => B.start({ party: [{ species: 'Heximp', level: 40 }, { species: 'Deckcrab', level: 40 }], name: 'Big Kid', ai: 3 }));
  check('losing a trainer battle', r?.outcome === 'lose', r?.outcome);
  check('whiteout heals the party and costs coins', B.store.party.every((x) => x.hp > 0) && ctx.game.coins === coins0 - 10, `coins ${coins0}->${ctx.game.coins}`);
  check('battleLost rule fires', fired.some((f) => f[0] === 'battleLost'));
  B.autoPick = (st, legal) => legal.find((a) => a.type === 'flee') || null;
  B.store.party[0].lvl = 30; B.healParty();
  const [r2] = await quiet(() => B.start({ wild: { species: 'Digby', level: 2 } }));
  check('fleeing a wild battle', r2?.outcome === 'flee', r2?.outcome);
  B.autoPick = null;
  B.store.party.forEach((x) => { x.hp = 0; });
  const [r3] = await quiet(() => B.start({ wild: { species: 'Digby', level: 2 } }));
  check('no battle when every pet is resting', r3 === null);
}

// ---------------------------------------------------------------- 6. save round trip (game save) + storage overflow
{
  const save = { active: true, data: {}, n: 0, commit() { this.n++; } };
  const { B } = makeCtx({ save });
  for (let i = 0; i < 8; i++) B.givePet(i % 2 ? 'Tumblet' : 'Digby', 5 + i, { toast: false });
  check('party caps at 6, overflow goes to storage', B.store.party.length === 6 && B.store.boxes[0].length === 2);
  check('save writes party + battle data', save.n > 0 && save.data.party?.length === 6 && save.data.battle?.boxes?.[0]?.length === 2);
  const again = makeCtx({ save });
  check('a fresh install loads the saved party', again.B.store.party.length === 6 && again.B.store.party[5].lvl === 10);
}

// ---------------------------------------------------------------- 6b. overworld pals (tamed / hatched) join the battle party
{
  const { ctx, B } = makeCtx();
  const model = E.SPECIES_LIST.find((s) => s.model && !s.static).model;
  ctx.events.emit('palTamed', { rec: { uid: 'pal1', src: model, lvl: 6, name: 'Buddy', franchise: 'meadow' }, how: 'hatch' });
  ctx.events.emit('palTamed', { rec: { uid: 'pal1', src: model, lvl: 6, name: 'Buddy', franchise: 'meadow' }, how: 'hatch' });
  const r = B.store.party[0];
  check('tamed/hatched pal bridges into the party once', B.store.party.length === 1 && r.palUid === 'pal1' && r.nickname === 'Buddy' && r.met?.zone === 'egg', r && `${r.species} L${r.lvl}`);
}

// ---------------------------------------------------------------- 7. level ext: bag, starter give, text parsers
{
  const { B } = makeCtx({ ext: { battle: { bag: { potion: 9 }, starter: { mode: 'give', species: ['Deckcrab'], level: 7 } } } });
  check('level ext bag + starter "give"', B.store.bag.potion === 9 && B.store.party[0]?.species === 'deckcrab' && B.store.party[0].lvl === 7);
  const tbl = OW.parseTable(B, 'Tumblet 40 3-5, Digby 20 4, Nopeymon 10');
  check('encounter table parser', tbl.length >= 2 && tbl.length === 2 && tbl[0].lvMin === 3 && tbl[0].lvMax === 5 && tbl[1].weight === 20 && tbl[1].lvMin === 4, JSON.stringify(tbl.slice(0, 2)));
  const pty = OW.parseParty(B, 'Tumblet 6, Digby 7');
  check('trainer party parser', pty.length === 2 && pty[1].level === 7, JSON.stringify(pty));
}

// ---------------------------------------------------------------- 8. bt_ part defs
{
  const parts = (await import(ROOT + '/src/parts/kit_battle.js')).default;
  const ids = parts.map((p) => p.id);
  check('bt_ parts registered', ids.length >= 8 && ids.every((id) => id.startsWith('bt_')), ids.join(','));
  let meshOk = 0;
  for (const p of parts) { try { const part = { type: p.id, props: Object.fromEntries(Object.entries(p.props || {}).map(([k, v]) => [k, v?.default])) }; const g = p.buildMesh(part, kit); let n = 0; g?.traverse?.((m) => { if (m.isMesh) n++; }); if (n >= 2) meshOk++; else console.log('  thin mesh', p.id, n); } catch (e) { /* reported below */ } }
  check('bt_ parts build a mesh', meshOk === parts.length, `${meshOk}/${parts.length}`);
}

const summary = `${results.length - failed}/${results.length} checks passed`;
if (JSON_OUT) console.log('QA_RESULT ' + JSON.stringify({ name: 'w3_battle_world', status: failed ? 'FAIL' : 'PASS', summary, results }));
else console.log(`\n[w3_battle_world] ${failed ? 'FAIL' : 'PASS'}: ${summary}`);
process.exitCode = failed ? 1 : 0;
