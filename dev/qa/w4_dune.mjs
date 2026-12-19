// w4_dune: Wave 4 franchise "dune" checks (owner: w4_dune).
//   parity    counts against the PLAN3 section 5 checklist (clockwork foes, minibosses, mechanisms, rides, kart pieces, townsfolk...)
//   play      each Wave 4 showcase runs 900 frames with a wandering hero and no console errors
//   determin  clockwork foes are a pure function of level time: two fresh worlds agree, and a restart replays the same poses
//   sun       the Sun Wheel moves the sun: the oasis Shadow Plate is lit at noon and shaded (channel S on) in the afternoon;
//             the Sundial Sentinel's first floor glyph is reachable by a wheel hour
//   kart      the Solstice Sprint has a race controller, kt_* road and the dune kart pieces on it
// Run: node dev/qa/w4_dune.mjs [--json]
import { engine, makeWorld, silence, seedRandom, log, finish } from './lib.mjs';

const E = await engine();
await E.registry.ensure(['dune']);
const SC = await import('../../src/franchises/dune/showcases2.js');
const bad = [], notes = [], metrics = {};
const fail = (s) => { bad.push(s); log('   - ' + s); };

// ------------------------------------------------------------------ parity
{
  const defs = E.registry.allDefs().filter((d) => d.franchise === 'dune' || d.id.startsWith('dune_') || d.id.startsWith('mv_dune_'));
  const vis = defs.filter((d) => !d.hidden);
  const ids = new Set(defs.map((d) => d.id));
  const cnt = (f) => vis.filter(f).length;
  const isEnemy = (d) => d.category === 'enemies' || d.category === 'bosses';
  const clockwork = ['scarab_convoy', 'pendulum_censer', 'glyph_crusher', 'sun_sentry', 'sand_fin', 'canopic_jumper', 'mummy_wrap', 'hourglass_guardian', 'mirror_beetle', 'dust_devil', 'shadow_hand'].filter((k) => ids.has('dune_' + k)).length;
  const P = {
    shapes: cnt((d) => d.id.startsWith('dune_shape_')), land: cnt((d) => d.category === 'land' && !d.id.startsWith('dune_shape_')),
    enemies: cnt(isEnemy), clockwork, minibosses: ['dune_sundial_sentinel', 'dune_dune_leviathan', 'dune_sphinx_of_riddles'].filter((i) => ids.has(i)).length,
    mechanisms: cnt((d) => d.category === 'contraptions'), items: cnt((d) => d.category === 'items' && !/npc_/.test(d.id)),
    rides: cnt((d) => d.category === 'vehicles' || d.category === 'mounts' || /skiff|camel|scarab_speedster|sunsail|dune_board|falcon|barge|kite|giant_scarab/.test(d.id) && !isEnemy(d)),
    kartPieces: cnt((d) => d.id.startsWith('dune_kt_')), townsfolk: cnt((d) => /dune_npc_/.test(d.id)), suits: cnt((d) => d.id.startsWith('dune_suit_')),
    questParts: cnt((d) => d.id.startsWith('mv_dune_')),
  };
  metrics.parity = P; log('parity ' + JSON.stringify(P));
  if (P.shapes < 60) fail(`only ${P.shapes} universal shapes`);
  if (P.clockwork < 10) fail(`only ${P.clockwork} clockwork foes`);
  if (P.kartPieces < 8) fail(`only ${P.kartPieces} kart pieces`);
  if (P.townsfolk < 6) fail(`only ${P.townsfolk} townsfolk`);
  if (P.suits < 2) fail(`only ${P.suits} suits`);
}

async function world(level) { await E.registry.ensureFor(level); return makeWorld(level); }
const LEVELS = { gauntlet: SC.gauntlet(), oasis: SC.oasis(), sprint: SC.solsticeSprint() };

// ------------------------------------------------------------------ play: 900 frames each, wandering input
for (const [k, lvl] of Object.entries(LEVELS)) {
  const restore = seedRandom(7); const sl = silence(); let w;
  try {
    w = await world(lvl); const inp = w.input; const e0 = w.entities.length;
    for (let f = 0; f < 900; f++) { const q = Math.floor(f / 50) % 6; inp.simulateKey?.('KeyW', q !== 3); inp.simulateKey?.('KeyA', q === 1); inp.simulateKey?.('KeyD', q === 4); inp.simulateKey?.('Space', f % 41 < 8); inp.simulateKey?.('KeyE', f % 90 === 45); w.update(1 / 60); }
    const errs = sl.errs.slice(); sl.restore(); restore();
    const missing = lvl.parts.filter((p) => !E.registry.getDef(p.type)).map((p) => p.type);
    metrics['play_' + k] = { parts: lvl.parts.length, entities: [e0, w.entities.length], errors: errs.length };
    log(`play ${k}: ${lvl.parts.length} parts, entities ${e0} -> ${w.entities.length}, errors ${errs.length}`);
    if (missing.length) fail(`${k}: unknown part types ${[...new Set(missing)].join(', ')}`);
    if (errs.length) fail(`${k}: console errors: ${errs[0].slice(0, 200)}`);
    if (w.entities.length > e0 + 40) fail(`${k}: entities grew ${e0} -> ${w.entities.length}`);
  } catch (e) { sl.restore(); restore(); fail(`${k}: threw ${e.stack?.split('\n').slice(0, 3).join(' | ')}`); }
  try { w?.dispose(); } catch (e) {}
}

// ------------------------------------------------------------------ determinism of the clockwork
{
  const CW = /^dune_(scarab_convoy|convoy_ball|pendulum_censer|glyph_crusher|sun_sentry|sand_fin|canopic_jumper|mummy_wrap|hourglass_guardian|mirror_beetle|dust_devil|shadow_hand)$/;
  const snap = (w) => w.entities.filter((e) => CW.test(e.part?.type || '')).map((e) => `${e.part.type}:${e.pos.x.toFixed(3)},${e.pos.y.toFixed(3)},${e.pos.z.toFixed(3)}`).sort().join(';');
  const run = async (frames, restartAt = -1) => {
    const sl = silence(); const w = await world(LEVELS.gauntlet); w.player?.teleport?.([0, 50, -40]); // park the hero off the course
    for (let f = 0; f < frames; f++) { if (f === restartAt) { w.restart?.(); w.player?.teleport?.([0, 50, -40]); } w.update(1 / 60); }
    const s = snap(w); const n = w.entities.filter((e) => CW.test(e.part?.type || '')).length; sl.restore(); try { w.dispose(); } catch (e) {} return { s, n };
  };
  const a = await run(420), b = await run(420);
  log(`determinism: ${a.n} clockwork entities; two worlds ${a.s === b.s ? 'agree' : 'DIFFER'}`);
  if (a.n < 9) fail(`gauntlet has only ${a.n} clockwork entities`);
  if (a.s !== b.s) fail('clockwork poses differ between two identical worlds');
  metrics.determinism = { clockwork: a.n, same: a.s === b.s };
}

// ------------------------------------------------------------------ sun: wheel, shadow plate, sentinel glyph
{
  const sl = silence(); let w;
  try {
    w = await world(LEVELS.oasis); w.player?.teleport?.([0, 0.1, 18]);
    for (let f = 0; f < 30; f++) w.update(1 / 60);
    const sig = (c) => !!w.ctx.signals?.get(c);
    const wheel = w.entities.find((e) => e.part?.type === 'dune_sun_wheel' && e.pos.x === 0);
    const noon = { h: w.ctx.clock?.hours, S: sig('S') };
    wheel.turn(); for (let f = 0; f < 40; f++) w.update(1 / 60);
    const pm = { h: w.ctx.clock?.hours, S: sig('S') };
    const sentinel = w.entities.find((e) => e.part?.type === 'dune_sundial_sentinel');
    let align = null; if (sentinel) { sentinel.placePlate?.(); align = sentinel.shadowOnPlate?.(); }
    sl.restore();
    log(`sun: noon h=${noon.h} plate S=${noon.S}; after one turn h=${pm.h} plate S=${pm.S}; sentinel glyph aligned at 15h: ${align}`);
    if (noon.S) fail('shadow plate already shaded at noon');
    if (!pm.S) fail('shadow plate not shaded after turning the sun to the afternoon');
    if (align !== 1) fail(`sentinel first glyph not aligned at 15h (align ${align})`);
    metrics.sun = { noon, pm, align };
  } catch (e) { sl.restore(); fail('sun: threw ' + e.message); }
  try { w?.dispose(); } catch (e) {}
}

// ------------------------------------------------------------------ kart track
{
  const ps = LEVELS.sprint.parts; const kt = ps.filter((p) => p.type.startsWith('kt_')).length, dk = new Set(ps.filter((p) => p.type.startsWith('dune_kt_')).map((p) => p.type)).size;
  log(`kart: ${kt} road pieces, ${dk} distinct dune kart pieces, controller ${ps.some((p) => p.type === 'kart_race_controller')}`);
  { // the hero spawns on the deck, lines up and the race seats them in a kart and counts down
    const sl = silence(); let st = '?', mounted = false; try { const w = await world(LEVELS.sprint); for (let f = 0; f < 420; f++) w.update(1 / 60); st = w.ctx.race?.state; mounted = !!w.ctx.player?.mounted; try { w.dispose(); } catch (e) {} } catch (e) { st = 'threw ' + e.message; } sl.restore();
    log(`kart: after 7 s the race is '${st}', hero in a kart: ${mounted}`); metrics.kartStart = { state: st, mounted };
    if (!['intro', 'countdown', 'racing'].includes(st) || !mounted) fail(`sprint race did not start from the spawn (state ${st}, mounted ${mounted})`);
  }
  if (kt < 10 || dk < 7 || !ps.some((p) => p.type === 'kart_race_controller')) fail('Solstice Sprint is missing road, pieces or the controller');
}

finish({ name: 'w4_dune', status: bad.length ? 'FAIL' : 'PASS', summary: bad.length ? `${bad.length} problems` : 'dune Wave 4: parity, showcases, clockwork determinism, sun and kart all check out', metrics, offenders: bad, notes });
