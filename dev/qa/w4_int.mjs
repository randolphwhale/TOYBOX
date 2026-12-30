// W4-INT: the Wave 4 integration hooks (CONTRACTS3 19). Headless, a few seconds.
//   1. import order: a franchise that imports parts/kit_quest.js FIRST loads in a fresh process (no kit_quest <-> meadow TDZ cycle);
//      dev/build/manifest.mjs --api <fr> returns ids for every quest-kit franchise
//   2. kitdata registries: defineLegendCard -> cards kit set, defineLootTable -> rpg lootTable, defineFurniture -> kit_home catalogue,
//      defineFish / defineBug -> home nature lists; franchise loot tables registered
//   3. quest kit: own-def defaults for omitted props, 'Also needs' on non-door gates, {ability} rule condition, onBeat trigger,
//      Bindings 'map' action, questShowcase listed in the special showcases
//   4. suits: registerSuitLook / tint fallback, suitPickupDef for late suits, Suit Up Park = built-in suits only
// node dev/qa/w4_int.mjs [--json] [--verbose]
import { execFileSync } from 'child_process';
import path from 'path';
import { ROOT, engine, makeWorld, finish, flag, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose');
const fails = []; let checks = 0;
const ok = (cond, what, extra = '') => { checks++; if (!cond) fails.push(what + (extra ? ' (' + extra + ')' : '')); if (VERBOSE) log((cond ? '  ok   ' : '  FAIL ') + what + (extra ? '  ' + extra : '')); };
const QUEST_FR = ['carni', 'cloud', 'crumb', 'dune', 'fern', 'fold', 'frost', 'star'];

// ------------------------------------------------------------------ 1. import order (fresh processes)
for (const fr of ['fern', 'dune']) {
  let out = '';
  try { out = execFileSync(process.execPath, ['--input-type=module', '-e', `await import('./src/franchises/${fr}/index.js'); await import('./src/registry.js'); console.log('OK')`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stderr || e.message).slice(0, 200); }
  ok(/OK/.test(out), `importing franchises/${fr} before the registry works`, out.trim().slice(-160));
}
for (const fr of QUEST_FR) {
  let ids = [];
  try { ids = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'dev/build/manifest.mjs'), '--api', fr], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })); } catch (e) { ids = []; }
  ok(ids.length > 0 && ids.every((x) => x.startsWith(fr + '_') || x.includes('_')), `manifest --api ${fr} lists its API ids`, String(ids.length));
}

await engine();
const { registry } = await import('../../src/registry.js');
await registry.ensureAll?.();

// ------------------------------------------------------------------ 2. kitdata registries
const KD = await import('../../src/systems/kitdata.js');
{
  const gen = await import('../../src/kits/cards/gen.js');
  const n0 = gen.cardsOfSet('fold').length;
  KD.defineLegendCard('fold', { id: 'qa_legend_crane', name: 'QA Golden Crane', cost: 6, power: 5, keyword: 'Wish', text: 'Draw a card.', art: 'fold_origami_crane' });
  const set = gen.cardsOfSet('fold'); const c = gen.getCard('qa_legend_crane');
  ok(set.length === n0 + 1 && c && c.rarity === 'L' && c.type === 'toy' && c.cost === 6 && c.pow === 5 && c.hp >= 1, 'defineLegendCard adds a Legendary toy to the set', `${n0} -> ${set.length}`);
  ok(c && /Wish: Draw a card/.test(c.text) && c.art === 'fold_origami_crane', 'legend card text + art', c?.text);
  KD.LEGEND_CARDS.splice(KD.LEGEND_CARDS.findIndex((x) => x.id === 'qa_legend_crane'), 1); gen.rebuildCards();
  ok(gen.cardsOfSet('fold').length === n0, 'legend removed again (test hygiene)');
}
{
  const loot = await import('../../src/systems/items/tables.js');
  for (const name of ['cw_wreck', 'dune_relics', 'frost_cache', 'fern_cache', 'crumb_pantry', 'fold_desk_drawer', 'sw_prize']) ok(!!loot.lootTable(name, {}), 'franchise loot table usable anywhere: ' + name);
  ok(loot.lootTable('frost_cache', { loot: { frost_cache: { entries: [], rolls: 0, label: 'mine' } } }).label === 'mine', 'level table still wins');
  ok(loot.listTables({}).includes('dune_tomb'), 'listTables shows franchise tables');
}
{
  const home = await import('../../src/parts/kit_home.js');
  const def = KD.defineFurniture('frost', { id: 'qa_frost_stool', label: 'QA Ice Stool', size: [0.6, 0.5, 0.6], layer: 'floor', verb: 'sit', price: 40 });
  ok(def?.id === 'home_f_qa_frost_stool' && def.kit === 'home' && typeof def.create === 'function', 'defineFurniture returns a home_f_ part def');
  ok(!!home.furn('qa_frost_stool') && home.FURNITURE.some((f) => f.id === 'qa_frost_stool'), 'franchise furniture joins the kit catalogue');
  ok(def.colliders({ props: {} }).length === 1, 'furniture colliders from kit_home');
  const nat = await import('../../src/kits/home/data/nature.js');
  const n0 = nat.FISH.length;
  KD.defineFish('frost', { name: 'QA Glacier Char', hab: 'ice', value: 150 });
  ok(nat.FISH.length === n0 + 1 && nat.itemInfo('fish_qa_glacier_char')?.rarity === 'rare', 'defineFish joins FISH + itemInfo');
  KD.defineBug('dune', { name: 'QA Sand Skipper', host: 'sand', value: 10 });
  ok(!!nat.itemInfo('bug_qa_sand_skipper'), 'defineBug joins BUGS');
}

// ------------------------------------------------------------------ 3. quest kit
const Q = await import('../../src/parts/kit_quest.js');
{
  const FI = await import('../../src/franchises/index.js');
  const sp = FI.getSpecialShowcases().filter((s) => s.mode === 'questShowcase');
  ok(sp.length === 1 && /Lanternroot/.test(sp[0].level.name || ''), 'questShowcase is listed (Metroidvania)', sp.map((s) => s.level.name).join());
  ok(FI.SPECIAL_SHOWCASE_KEYS.some((k) => k[0] === 'questShowcase'), 'SPECIAL_SHOWCASE_KEYS has questShowcase');
}
{
  const B = await import('../../src/input/Bindings.js');
  ok(B.ACTIONS.foot.includes('map'), 'Bindings has a foot action map');
  for (const p of ['arrows', 'ijkl']) { const b = B.createBindings({ thPreset: p }); ok((b.codesFor('map', 'foot') || []).length > 0 && b.conflicts('foot').length === 0, 'map key bound, no conflicts: ' + p); }
}
{
  // a franchise gate placed bare (no props) reads its own def's need; an extra need on a cracked floor holds it shut
  const fGate = registry.allDefs().find((d) => d.questBase === 'mv_gate' && d.franchise && d.franchise !== 'meadow' && d.props?.need?.default && d.props.need.default !== 'ability:double_jump');
  ok(!!fGate, 'a franchise mv gate with its own need exists', fGate?.id);
  const level = { version: 1, name: 'qa', settings: {}, ext: { quest: { start: 'basic' } }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, 8], props: {} },
    { id: 'fg', type: fGate.id, pos: [0, 1, 0], props: {} },
    { id: 'cf', type: 'mv_crack_floor', pos: [8, 1, 0], props: { need: 'item:brass_key' } },
  ] };
  const q = silence(); let w;
  try {
    w = await makeWorld(level, { scene: false }); for (let i = 0; i < 10; i++) w.update(1 / 60);
    const g = w.entities.find((e) => e.part?.id === 'fg'); const cf = w.entities.find((e) => e.part?.id === 'cf');
    ok(g && g.need === fGate.props.need.default, 'bare franchise gate uses its own def need', `${g?.need} vs ${fGate.props.need.default}`);
    ok(cf && cf.extra === 'item:brass_key' && cf.hitBy('pound') === false && !cf.open, 'cracked floor with Also needs stays shut without it');
    w.ctx.kits.quest.giveItem('brass_key'); ok(cf.hitBy('pound') === true && cf.open, 'cracked floor breaks once the extra need is met');
    // {ability} condition + onBeat trigger through the real Rules engine
    const R = w.ctx.rules; const vocab = await import('../../src/logic/vocab.js');
    ok(!!vocab.TRIGGERS.onBeat, 'onBeat trigger registered');
    ok(/has the ability dash/.test(vocab.describeCondition({ ability: 'dash' })), 'describeCondition {ability}');
  } catch (e) { ok(false, 'quest world', String(e?.stack || e).slice(0, 200)); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); }
  // rules: a level with an onBeat rule and an {ability} condition
  const RULES = [{ id: 'beat', when: { on: 'onBeat', n: 2 }, then: [{ do: 'addVar', var: 'beats', value: 1 }], once: false },
    { id: 'ab', when: { on: 'every', every: 0.5 }, if: [{ ability: 'dash' }], then: [{ do: 'setVar', var: 'dash', value: 1 }], once: false }];
  const lv2 = { version: 1, name: 'qa2', settings: {}, ext: { quest: { start: 'basic' }, vars: { beats: 0, dash: 0 }, rules: RULES }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [4, 1, 4], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], props: {} }, { id: 'r', type: 'mv_room', pos: [0, 1, 0], props: {} }],
  };
  const q2 = silence(); let w2;
  try {
    w2 = await makeWorld(lv2, { scene: false });
    // headless worlds have no Beat Clock (audio attaches it in the app): drive 'beat' events as the clock does at 120 bpm
    let nb = 0; for (let i = 0; i < 60 * 4; i++) { w2.update(1 / 60); if (i % 30 === 29) { w2.ctx.events.emit('beat', { n: nb, beat: nb % 4, bar: Math.floor(nb / 4) }); nb++; } }
    for (let i = 0; i < 5; i++) w2.update(1 / 60);
    const vars = w2.ctx.rules?.vars; const get = (k) => (vars?.get ? vars.get(k) : w2.ctx.rules?.getVar?.(k));
    const beats = +get('beats') || 0;
    ok(beats === 4, 'onBeat every 2 beats: 8 beats -> 4 firings', String(beats));
    ok(!(+get('dash')), '{ability:dash} false before the ability');
    w2.ctx.kits.quest.grant('dash'); for (let i = 0; i < 60; i++) w2.update(1 / 60);
    ok(+get('dash') === 1, '{ability:dash} true after grant', String(get('dash')));
  } catch (e) { ok(false, 'rules world', String(e?.stack || e).slice(0, 200)); }
  finally { try { w2?.dispose(); } catch (e) {} q2.restore(); }
}

// ------------------------------------------------------------------ 4. suits
{
  const S = await import('../../src/play/player/suits.js'); const L = await import('../../src/play/player/suitlook.js'); const K = await import('../../src/parts/kit_suits.js');
  const fr = S.SUIT_IDS.find((id) => S.SUITS[id].franchise && S.SUITS[id].franchise !== 'meadow');
  ok(!!fr, 'a franchise suit is defined', fr);
  const lay = L.suitLayer(fr); ok(!!lay?.colors?.shirt || !S.SUITS[fr].color, 'franchise suit without a look gets a tint layer', fr);
  L.registerSuitLook('qa_suit_look', { colors: { shirt: 0x123456 } }); ok(L.suitLayer('qa_suit_look')?.colors.shirt === 0x123456, 'registerSuitLook');
  const pd = K.suitPickupDef(fr); ok(pd?.id === 'suit_' + fr && typeof pd.create === 'function', 'suitPickupDef for a franchise suit');
  const park = K.suitsShowcase(); const st = park.parts.filter((p) => p.props?.respawn === 4 && /^suit_/.test(p.type));
  ok(st.length === 24 && st.every((p) => registry.getDef(p.type)), 'Suit Up Park: one station per built-in suit, all registered', String(st.length));
}

// ------------------------------------------------------------------ 5. Boss Builder for franchises + boss bar names + CWD export
{
  const CB = await import('../../src/parts/kit_combat.js'); const EM = await import('../../src/parts/enemies_more.js');
  ok(typeof EM.CWD === 'function' && typeof EM.cwProps === 'function', 'enemies_more exports CWD / cwProps');
  const def = CB.bossCoreDef({ id: 'qa_frost_boss', label: 'QA Cornice King', franchise: 'frost', pattern: 'chase', hp: 30, phases: 2, subtitle: 'Lord of the Ledge' });
  registry.addDefs([def], 'frost');
  const lv = { version: 1, name: 'qa3', settings: {}, ext: {}, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, 6], props: {} }, { id: 'b', type: 'qa_frost_boss', pos: [0, 1, -4], props: {} }] };
  const q = silence(); let w;
  try {
    w = await makeWorld(lv, { scene: false }); for (let i = 0; i < 60; i++) w.update(1 / 60);
    const b = w.entities.find((e) => e.part?.id === 'b');
    ok(b && b.isBoss && b.maxHp === 30 && b.pattern === 'chase' && b.bossName === 'QA Cornice King' && b.bossSubtitle === 'Lord of the Ledge' && b.bossPhases?.length === 1, 'bossCoreDef boss reads its own defaults', `${b?.maxHp} ${b?.pattern} ${b?.bossName}`);
  } catch (e) { ok(false, 'boss world', String(e?.stack || e).slice(0, 200)); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); registry.removeDefs(['qa_frost_boss']); }
}

log(`w4_int: ${checks} checks, ${fails.length} failed`);
fails.forEach((f) => log('  FAIL ' + f));
finish({ name: 'w4_int', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? `${fails.length}/${checks} checks failed` : `${checks} checks`, metrics: { checks, fails: fails.length }, offenders: fails });
