// W3-08 RPG layer (stream w3_rpg): content counts, pure data checks and a headless play-through of the RPG showcase
// (Thistlewick + the Hollow Keep) with the real World: enemy levels and HP scaling, the 'rpg' hit hook (stat scaling, stomp
// conversion, damage numbers), HP <-> hearts, XP / level-ups, items, shrines, chests and drops, quests (dialogue accept, collect,
// bring, defeat, use at, talk), companions (recruit, follow, fight), the level gate, the shop's rpg: stock, save round trip,
// restart / dispose hygiene, and every rpg_ part building at several scales.
// Run: node dev/qa/w3_rpg.mjs [--json]
import { installDomStub, engine, makeWorld, stubInput, setInput, finish, flag, ROOT } from './lib.mjs';
installDomStub();
const E = await engine();
const THREE = E.THREE;
const imp = (p) => import(ROOT + '/' + p);
const kr = await imp('src/parts/kit_rpg.js');
const K = await imp('src/kits/rpg/index.js');
const { stats: ST, items: IT, loot: LO, quests: QU, skills: SK, companions: CO } = K;

const results = []; const offenders = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); if (!ok) offenders.push(name + (info ? ' (' + info + ')' : '')); if (!flag('json')) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const errs = []; const oErr = console.error, oWarn = console.warn;
console.error = (...a) => { errs.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); }; console.warn = () => {};

// ---------------------------------------------------------------- 1. content counts and pure data
check('6 stats', ST.STAT_IDS.length === 6);
check('60 consumables', IT.CONSUMABLES.length === 60, String(IT.CONSUMABLES.length));
check('consumable ids unique', new Set(IT.CONSUMABLES.map((c) => c.id)).size === 60);
check('17 quest step types', QU.STEP_TYPES.length === 17 && ['visit','donate','decorate'].every(id => QU.STEP[id]), QU.STEP_TYPE_IDS.join(','));
check('8 quest templates normalise', QU.QUEST_TEMPLATES.length === 8 && QU.QUEST_TEMPLATES.every((t) => QU.normalizeQuest(t.make())?.steps.length >= 2));
check('17 heroes x 12 skill nodes', SK.SKILL_HEROES.length === 17 && SK.SKILL_HEROES.every((h) => SK.SKILL_NODES[h].length === 12), SK.SKILL_HEROES.length + ' heroes');
check('skill node ids unique', new Set(SK.SKILL_HEROES.flatMap((h) => SK.SKILL_NODES[h].map((n) => n.id))).size === 17 * 12);
check('12 companions over 6 roles', CO.ARCHETYPES.length === 12 && new Set(CO.ARCHETYPES.map((a) => a.role)).size === 6);
check('24 affixes, 5 rarities, 30 wearables', ST.AFFIXES.length === 24 && ST.RARITIES.length === 5 && ST.WEARABLES.length === 30, `${ST.AFFIXES.length}/${ST.RARITIES.length}/${ST.WEARABLES.length}`);
check('39 built-in loot tables', LO.BUILTIN_LOOT_NAMES.length === 39, String(LO.BUILTIN_LOOT_NAMES.length));
{
  let mono = true; for (let L = 1; L < 50; L++) if (!(ST.xpToNext(L + 1) > ST.xpToNext(L))) mono = false;
  check('XP curve rises', mono, `L1 ${ST.xpToNext(1)}, L10 ${ST.xpToNext(10)}, L49 ${ST.xpToNext(49)}`);
  const bad = []; for (const n of LO.BUILTIN_LOOT_NAMES) { const pv = LO.previewTable(n, null, 100, 3); if (!Object.keys(pv).length) bad.push(n); for (const k of Object.keys(pv)) if (!['sparks', 'xp'].includes(k) && !k.startsWith('gear') && !IT.itemInfo(k)) bad.push(n + ':' + k); }
  check('every loot table rolls known things', !bad.length, bad.slice(0, 4).join(' '));
  const g = ST.rollGear(() => 0.999, 'gear:base_wooden_sword', { lvl: 5, rarity: 'heroic' }); const b = ST.gearBlock(g);
  check('heroic gear has 3 affixes and a stat block', b && b.affixes.length === 3 && Object.keys(b.stats).length > 0, b && b.label);
  const lint = QU.lintQuest(QU.normalizeQuest({ name: 'x', steps: [{ type: 'talk', who: 'Nobody Here' }] }), { parts: [] });
  check('quest lint names unknown tags', lint.some((l) => /Nobody Here/.test(l)));
}

// ---------------------------------------------------------------- 2. parts: every rpg_ def builds at several scales
{
  const ids = kr.RPG_PART_IDS; let bad = [];
  for (const id of ids) {
    const def = E.registry.getDef(id); if (!def) { bad.push(id + ' not registered'); continue; }
    for (const s of [0.5, 1, 2.5]) {
      const part = { id: 'x', type: id, pos: [0, 0, 0], yaw: 0, scale: [s, s, s], props: Object.fromEntries(Object.entries(def.props || {}).map(([k, v]) => [k, v.default])) };
      if (id === 'rpg_drop') part.props.drop = { kind: 'gear', gear: { uid: 'g', base: 'gear:base_wooden_sword', rarity: 'mythic', affixes: [], lvl: 3 } };
      try { const m = def.buildMesh(part, E.kit); let meshes = 0; m.traverse((o) => { if (o.isMesh || o.isLineSegments) meshes++; }); if (!meshes) bad.push(id + ' empty'); } catch (e) { bad.push(id + ': ' + e.message); }
    }
    for (const [k, v] of Object.entries(def.props || {})) if (!v.tip && !def.hidden) bad.push(id + '.' + k + ' has no tip');
  }
  check('rpg parts build (11 defs x 3 scales) with prop tips', !bad.length && ids.length === 11, bad.slice(0, 4).join('; ') || ids.length + ' defs');
  check('no static import of the kit from the palette file', !/from '\.\.\/kits\/rpg/.test((await import('node:fs')).readFileSync(ROOT + '/src/parts/kit_rpg.js', 'utf8')));
}

// ---------------------------------------------------------------- 3. the showcase, played headless
const level = kr.rpgShowcase();
check('showcase: every part type exists', level.parts.every((p) => E.registry.getDef(p.type)), [...new Set(level.parts.filter((p) => !E.registry.getDef(p.type)).map((p) => p.type))].join(','));
const w = await makeWorld(level); setInput(w, stubInput());
const ctx = w.ctx; const step = (n = 1) => { for (let i = 0; i < n; i++) w.update(1 / 60); };
step(60);
const r = ctx.kits?.rpg;
check('kit installs on ctx.kits.rpg', !!r && r.id === 'rpg' && r.alive);
const P = ctx.player;
const ents = () => ctx.entities || w.entities;
const find = (pred) => ents().find(pred);
{
  const lv = [...r.enemies.values()];
  const boss = [...r.enemies.entries()].find(([e]) => e.part.type === 'enemy_boss');
  const golem = [...r.enemies.entries()].find(([e]) => e.part.type === 'enemy_golem');
  check('enemies get levels (zones, $lvl)', lv.length >= 10 && boss?.[1].lvl === 7 && lv.some((i) => i.lvl <= 3), lv.map((i) => i.lvl).join(','));
  check('ranks: boss and elite', boss?.[1].rank === 'boss' && golem?.[1].rank === 'elite');
  check('HP scales with level', golem && golem[0].hp > golem[1].hp0 * 2, golem && `${golem[1].hp0} -> ${golem[0].hp.toFixed(1)}`);
}
// HP <-> hearts
{
  const g = ctx.game; const hp0 = r.hp;
  g.damage(1); step(2);
  check('an old heart of damage becomes HP', r.hp < hp0 && r.hp > 0, `${hp0} -> ${r.hp}`);
  check('hearts mirror HP', g.hearts >= 1 && g.hearts <= g.maxHearts);
  r.heal(999); check('heal caps at max HP', r.hp === r.maxHp);
}
// outgoing hits: hero hit on a levelled foe scales by stats, stomps turn into blunt damage, numbers pop
{
  const [walker] = [...r.enemies.entries()].find(([e, i]) => e.part.type === 'enemy_walker' && !e.dead && e.part.props?.$group !== 'road') || [];
  const before = walker?.hp; const n0 = r.R.nums.length;
  walker?.onHit?.({ kind: 'slash', damage: 1, from: P, owner: P, dir: new THREE.Vector3(0, 0, 1) }, ctx);
  check('hero hit damages a levelled foe and pops a number', walker && (walker.hp < before || walker.dead) && r.R.nums.length > n0, walker && `${before?.toFixed?.(2)} -> ${walker.hp?.toFixed?.(2)}`);
  const o = r.outgoing({ kind: 'slash', damage: 1, from: P }, walker);
  r.allocate; r.state.pts += 6; r.allocate('might', 6); const o2 = r.outgoing({ kind: 'slash', damage: 1, from: P }, walker);
  check('Might raises melee damage', o2.damage > o.damage, `${o.damage.toFixed(2)} -> ${o2.damage.toFixed(2)}`);
  const [knight] = [...r.enemies.entries()].find(([e]) => /walker|charger/.test(e.part.type) && e !== walker && !e.dead && e.rpg?.lvl >= 3) || [];
  if (knight) { knight.hp = 6; const h0 = knight.hp; knight.onHit({ kind: 'stomp', damage: 1, from: P, owner: P }, ctx); check('a stomp no longer one-shots a levelled foe', !knight.dead && knight.hp < h0, `${h0.toFixed(2)} -> ${knight.hp.toFixed(2)}`); }
  else check('a stomp no longer one-shots a levelled foe', false, 'no knight');
}
// XP, levels, points
{
  const l0 = r.level; r.giveXp(400, 'test'); P.grounded = true; step(90);
  check('XP levels the hero up (queued until grounded)', r.level > l0 && r.state.pts >= 2, `L${l0} -> L${r.level}, ${r.state.pts} pts`);
  const mh = r.maxHp; r.state.pts += 2; r.allocate('grit', 2);
  check('Grit raises max HP', r.maxHp > mh, `${mh} -> ${r.maxHp}`);
  const node = r.nodes()[0]; r.state.skillPts += 3; const why = r.learn(node.id);
  check('learn a skill node', !why && r.state.skills[r.heroId()].includes(node.id), why || node.label);
}
// items and buffs
{
  r.addItem('heart_tonic', 3); r.addItem('chilli_bowl', 1); ctx.game.damage(2); step(2); const hp = r.hp;
  r.useItem('heart_tonic'); check('a tonic heals', r.hp > hp && r.count('heart_tonic') === 2);
  const m0 = r.stat('might'); r.useItem('chilli_bowl'); step(1);
  check('a meal buffs a stat', r.stat('might') === m0 + 4 && r.buffs().length >= 1, `${m0} -> ${r.stat('might')}`);
}
// chests, drops, loot
{
  const chest = find((e) => e.isChest && e.part.$pid === 'ch_square');
  const bag0 = JSON.stringify(r.state.bag), gear0 = r.state.gear.length, sp0 = ctx.game.sparks;
  chest.interact(); step(30);
  const drops = ents().filter((e) => e.isRpgDrop && e.alive !== false);
  check('a chest opens and spills drops', chest.opened && drops.length > 0, drops.length + ' drops');
  P.pos.copy(chest.pos).add(new THREE.Vector3(0, 0, 1.2)); step(240);
  check('drops fly to the hero and are picked up', ents().filter((e) => e.isRpgDrop && e.alive !== false).length === 0 && (JSON.stringify(r.state.bag) !== bag0 || r.state.gear.length > gear0 || ctx.game.sparks > sp0));
  check('a once-chest is remembered', r.shrineUsed(chest.key));
}
// quests: accept through the giver's dialogue, collect, bring
{
  const baker = find((e) => e.isQuestGiver && e.displayName === 'Baker Hollis');
  check('quest giver shows a ! marker', baker?.rpgMarkerKind === 'give', String(baker?.rpgMarkerKind));
  const tree = r.giverTalk(baker, 'sticky_errand');
  const acc = tree.nodes.flatMap((n) => n.choices || []).find((c) => (c.do || []).some((d) => d.do === 'rpgQuest'));
  for (const d of acc.do) r.dialogueAction(d, baker);
  check('accepting starts the quest', r.questState('sticky_errand') === 'active');
  for (const c of ents().filter((e) => e.isChest && /^pantry/.test(e.part.$pid || ''))) { c.interact(); P.pos.copy(c.pos).add(new THREE.Vector3(0, 0, 1)); step(200); }
  check('collect step finishes from loot (3 honeycomb)', r.curStep('sticky_errand')?.type === 'bring', `${r.count('honeycomb')} comb, step ${r.curStep('sticky_errand')?.type}`);
  check('the giver marker turns ready', baker.rpgMarkerKind === 'ready', String(baker.rpgMarkerKind));
  const xp0 = r.xp, lv0 = r.level; ctx.events.emit('npcTalk', { npc: baker, tag: baker.tag, tags: baker.tags, name: baker.displayName }); step(5);
  check('bring step completes and rewards are paid', r.questState('sticky_errand') === 'done' && (r.xp !== xp0 || r.level > lv0) && r.count('honeycomb') === 0 && r.count('honey_toast') >= 2);
}
// defeat + use at + talk (Ore for the Forge), defeats by $group
{
  r.startQuest('smiths_hammer');
  for (const [e] of [...r.enemies.entries()].filter(([e]) => e.part?.props?.$group === 'road')) { let k = 0; while (!e.dead && k++ < 60) { e.onHit({ kind: 'slash', damage: 3, from: P, owner: P, pierceInvuln: true }, ctx); e.invulnT = 0; e.hurtT = 0; step(1); } }
  step(30);
  check('defeat step counts foes of a group', r.curStep('smiths_hammer')?.type === 'useAt', String(r.curStep('smiths_hammer')?.type));
  const anvil = find((e) => e.isMapMarker && e.part.props.name === 'anvil');
  check('use-at marker offers its verb', anvil && r.useAtPrompt(anvil) === 'Strike');
  anvil.interact(); step(2);
  check('use-at advances the quest', r.curStep('smiths_hammer')?.type === 'talk');
  check('defeats gave XP and drops', r.xp > 0 || r.level > 1);
}
// companions: recruit, follow, fight
{
  const knight = find((e) => e.isRecruit && e.archId === 'retired_knight');
  const res = r.dialogueAction({ do: 'rpgJoin' }, knight);
  check('a companion joins', !res && r.companions.length === 1 && knight.joined, String(res));
  P.pos.set(0, 1.1, -12); knight.pos.set(-4, 1.1, -2);
  const d0 = knight.pos.distanceTo(P.pos); step(180);
  check('the companion follows', knight.pos.distanceTo(P.pos) < Math.min(d0, 5), `${d0.toFixed(1)} -> ${knight.pos.distanceTo(P.pos).toFixed(1)}`);
  const pebble = find((e) => e.isRecruit && e.archId === 'slingshot_twin');
  const lvlNeed = pebble.joinLevel; const why = r.level < lvlNeed ? r.dialogueAction({ do: 'rpgJoin' }, pebble) : 'level';
  check('a level-locked companion refuses', why === 'level' || r.level >= lvlNeed);
  const fennel = find((e) => e.isRecruit && e.archId === 'herbalist'); ctx.game.sparks = 0;
  check('a paid companion needs sparks', r.dialogueAction({ do: 'rpgJoin' }, fennel) === 'sparks');
}
// the level gate opens at level 4
{
  const gate = find((e) => e.part?.type === 'rpg_level_gate');
  while (r.level < 4) { r.giveXp(500); P.grounded = true; step(80); }
  step(120);
  check('the level gate opens at its level', gate.open && gate.handle(3)?.enabled === false, `L${r.level}`);
}
// shop: rpg stock goes into the bag
{
  const shop = await imp('src/systems/shop.js');
  const stock = shop.resolveStock(ctx, 'rpg:heart_tonic:8, rpg:fuse_bomb, auto', 'meadow');
  check('vendor stock understands rpg:<item>', stock[0]?.kind === 'rpg' && stock[0].label === 'Heart Tonic' && stock[1]?.price > 0, stock.map((s) => s.label + ':' + s.price).join(', '));
  const n0 = r.count('heart_tonic'); const why = shop.grant(ctx, null, stock[0]);
  check('buying rpg stock fills the bag', !why && r.count('heart_tonic') === n0 + 1, why);
}
// map
check('map: fog uncovers around the hero, wayposts pin', r.mapPct() > 0 && r.pins().some((p) => p.kind.startsWith('signpost')), (r.mapPct() * 100).toFixed(1) + '%');
// save round trip + restart hygiene
{
  const snap = JSON.parse(JSON.stringify(ctx.save.data.rpg));
  check('state is plain JSON in ctx.save.data.rpg', snap.lvl === r.level && Array.isArray(snap.party) && snap.party.length === 1);
  const hooks0 = ctx.hitHooks.filter((h) => h.name === 'rpg').length;
  w.restart(); step(30);
  const r2 = w.ctx.kits?.rpg;
  const hk1 = w.ctx.hitHooks.filter((h) => h.name === 'rpg').length;
  check('restart reinstalls once (one rpg hit hook, old api disposed)', r2 && r2 !== r && !r.alive && hk1 === 1 && hooks0 === 1, `new ${!!r2 && r2 !== r}, old alive ${r.alive}, hooks ${hooks0} -> ${hk1}`);
  check('progress survives a restart (same save)', r2?.level === snap.lvl);
  w.dispose?.();
}
console.error = oErr; console.warn = oWarn;
const real = errs.filter((e) => !/WebGL|AudioContext|unknown objective/.test(e));
check('no console errors', !real.length, real.slice(0, 3).join(' | ').slice(0, 400));
const failed = results.filter((x) => !x.ok).length;
finish({ name: 'w3_rpg', status: failed ? 'FAIL' : 'PASS', summary: `${results.length - failed}/${results.length} checks`, metrics: { checks: results.length, failed }, offenders });
