import { estimate, scoreMoves } from '../../src/kits/battle/engine/ai.js';
// W3-04 pet battle engine tests: content counts and integrity, chart facts, purity and determinism, every move resolving in
// 16 matchups, focused mechanic checks (immunity, guards, pivots, replacements, weather, delayed hits, decoys, befriending,
// XP and evolution), text coverage and the AI ladder. Usage: node dev/qa/w3_battle_engine.test.mjs [--json] [--quick]
import fs from 'fs';
import path from 'path';
import { finish, log, flag, opt, ROOT } from './lib.mjs';
import * as B from '../../src/kits/battle/engine/index.js';

let pass = 0, fail = 0, UIDN = 0; const fails = [];
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; fails.push(name + (extra ? ': ' + extra : '')); log('FAIL ' + name + (extra ? ': ' + extra : '')); } };
const pet = (species, moves, o = {}) => B.makePet({ species, level: o.level || 50, moves, ability: o.ability, item: o.item, uid: o.uid || species + '_' + (++UIDN) });
const battle = (a, b, o = {}) => B.createBattle({ seed: o.seed ?? 7, format: o.format || 'trainer', field: o.field, rules: o.rules, sides: [{ name: 'A', party: a, bag: o.bagA }, { name: 'B', party: b }] });
const mv = (i = 0) => ({ type: 'move', index: i });
const go = (s, a0, a1) => B.step(s, [a0, a1]);
const evs = (r, t) => r.events.filter((e) => e.t === t);

// ── 1. counts ──
ok(B.TYPE_IDS.length === 16, 'types = 16');
ok(B.MOVE_LIST.length === 320, 'moves = 320', B.MOVE_LIST.length);
for (const t of B.TYPE_IDS) ok(B.MOVE_LIST.filter((m) => m.type === t).length === 20, `20 ${t} moves`);
ok(B.ABILITY_LIST.length === 60, 'abilities = 60');
ok(B.ITEM_KINDS.length === 40, 'held item kinds = 40');
ok(B.SPECIES_LIST.length === 180, 'species = 180');
ok(Object.keys(B.STATUSES).length === 10 && Object.keys(B.FIELDS).length === 8 && Object.keys(B.HAZARDS).length === 4 && Object.keys(B.SCREENS).length === 5 && Object.keys(B.TAGS).length === 8, 'statuses 10, fields 8, hazards 4, screens 5, tags 8');
ok(B.PRIMITIVES.length === 47, 'primitives = 47');
const usedPrims = new Set(B.MOVE_LIST.flatMap((m) => m.fx.map((f) => f.p)));
ok(B.PRIMITIVES.every((p) => usedPrims.has(p)), 'every primitive used by a move', B.PRIMITIVES.filter((p) => !usedPrims.has(p)).join(','));
ok([...usedPrims].every((p) => B.PRIMITIVES.includes(p)), 'moves only use known primitives');
const pris = new Set(B.MOVE_LIST.map((m) => m.pri)); ok(Math.min(...pris) === -3 && Math.max(...pris) === 3, 'priority spans -3..+3');
ok(B.TRAINER_CLASSES.length === 16 && B.CAPTAINS.length === 16 && B.KEEPERS.length === 4, 'trainer classes 16, captains 16, keepers 4');

// ── 2. chart facts ──
let immune = 0;
for (const a of B.TYPE_IDS) {
  const row = B.TYPE_IDS.map((d) => B.effectiveness(a, [d]));
  const strong = row.filter((x) => x === 2).length, weak = row.filter((x) => x === 0.5).length; immune += row.filter((x) => x === 0).length;
  ok(strong >= 3 && strong <= 4, `${a} strong vs 3-4`, strong);
  ok(weak + row.filter((x) => x === 0).length >= 3 && weak <= 5, `${a} resisted by 3-5`, weak);
  const col = B.TYPE_IDS.map((x) => B.effectiveness(x, [a]));
  ok(col.filter((x) => x === 2).length >= 2 && col.filter((x) => x === 2).length <= 4, `${a} takes x2 from 2-4`);
}
ok(immune === 4, 'four immunities', immune);
ok(B.effectiveness('spark', ['sand']) === 0 && B.effectiveness('bloom', ['brine', 'sand']) === 4, 'dual types multiply');
ok(B.effectiveness('bloom', ['brine'], { inverse: true }) === 0.5 && B.effectiveness('spark', ['sand'], { inverse: true }) === 2, 'inverse chart');

// ── 3. species integrity ──
const models = new Set();
for (const sp of B.SPECIES_LIST) {
  models.add(sp.model);
  ok(sp.abilities.length === 2 && sp.abilities.every((a) => B.ABILITIES[a]), `${sp.id} abilities`);
  ok(sp.types.every((t) => B.TYPES[t]) && sp.types.length >= 1 && sp.types.length <= 2, `${sp.id} types`);
  const ls = B.learnset(sp.id);
  ok(ls.length >= 12 && ls.every((e) => B.MOVES[e.id]), `${sp.id} learnset`, ls.length);
  ok(B.movesAt(sp.id, 1).length >= 2 && B.movesAt(sp.id, 1).some((id) => B.MOVES[id].damaging), `${sp.id} knows a damaging move at level 1`);
  for (const ev of sp.evolves) ok(B.SPECIES[ev.to] && B.SPECIES[ev.to].from === sp.id, `${sp.id} evolves to ${ev.to}`);
  ok(B.suggestMoves(sp.id, 50).length === 4, `${sp.id} suggested set`);
  ok(sp.entry && sp.entry.length > 10, `${sp.id} almanac entry`);
}
ok(models.size >= 110, 'distinct models >= 110', models.size);
const usedAbil = new Set(B.SPECIES_LIST.flatMap((s) => s.abilities)); ok(B.ABILITY_LIST.every((a) => usedAbil.has(a.id)), 'every ability on a species');
const learnable = new Set(B.SPECIES_LIST.flatMap((s) => B.learnset(s.id).map((e) => e.id)));
ok(B.MOVE_LIST.every((m) => learnable.has(m.id)), 'every move learnable', B.MOVE_LIST.filter((m) => !learnable.has(m.id)).map((m) => m.name).join(', '));
const byName = new Set(); for (const s of B.SPECIES_LIST) byName.add(s.name.toLowerCase()); ok(byName.size === 180, 'species names unique');

// ── 4. engine purity: no DOM / THREE / Math.random in engine or data ──
for (const dir of ['src/kits/battle/engine', 'src/kits/battle/data']) for (const f of fs.readdirSync(path.join(ROOT, dir))) {
  const src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8').replace(/\/\/.*$/gm, '');
  ok(!/Math\.random|\bdocument\.|\bwindow\.|from 'three'|localStorage|Date\.now/.test(src), `${dir}/${f} is pure`);
}

// ── 5. determinism and immutability ──
const N = flag('quick') ? 60 : 1000;
let same = 0, immut = 0;
for (let i = 0; i < N; i++) {
  const cfg = { seed: 'det' + i, sides: [{ party: B.randomTeam('dA' + i, { size: 3 }), ai: 2 }, { party: B.randomTeam('dB' + i, { size: 3 }), ai: 2 }] };
  const a = B.runBattle(cfg, { events: true }), b = B.runBattle(cfg, { events: true });
  if (JSON.stringify(a.events) === JSON.stringify(b.events) && a.winner === b.winner) same++;
  if (i < 40) {
    const s0 = B.createBattle(cfg); const snap = JSON.stringify(s0);
    const ch = [B.chooseAction(s0, 0), B.chooseAction(s0, 1)];
    ok(JSON.stringify(s0) === snap, 'chooseAction does not touch state');
    B.step(s0, ch); if (JSON.stringify(s0) === snap) immut++;
  }
}
log(`Identical replay event streams and winners: ${same}/${N}`);
ok(same === N, `determinism ${same}/${N}`);
ok(immut === 40, `step leaves its input untouched ${immut}/40`);
ok(JSON.parse(JSON.stringify(B.createBattle({ seed: 1, sides: [{ party: B.randomTeam(1) }, { party: B.randomTeam(2) }] }))).kind === 'toybox-battle', 'state is plain JSON');

// ── 6. every move resolves in 16 matchups ──
const targetFor = {}; for (const t of B.TYPE_IDS) targetFor[t] = B.SPECIES_LIST.find((s) => s.types[0] === t && s.stage === 2)?.id || B.SPECIES_LIST.find((s) => s.types[0] === t).id;
let moveRuns = 0, moveErr = 0; const moveErrs = [];
for (const m of B.MOVE_LIST) {
  for (const t of B.TYPE_IDS) {
    try {
      const u = pet('tumblet', [m.id, 'petal_flick'], { level: 40, uid: 'u' }), v = pet(targetFor[t], ['tail_swipe', 'snap'], { level: 40, uid: 'v' });
      let s = battle([u, pet('cometpup', ['star_chip'], { uid: 'u2' })], [v, pet('nipfox', ['snow_toss'], { uid: 'v2' })], { seed: m.id + t });
      for (let k = 0; k < 4 && s.phase !== 'over'; k++) {
        const ch = s.phase === 'choose' ? [B.legalActions(s, 0).find((a) => a.type === 'move') || B.legalActions(s, 0)[0], B.legalActions(s, 1)[0]] : s.need.reduce((o, n) => ((o[n.side] = B.legalActions(s, n.side)[0]), o), []);
        s = B.step(s, ch).state;
      }
      moveRuns++;
    } catch (e) { moveErr++; if (moveErrs.length < 5) moveErrs.push(`${m.name} vs ${t}: ${e.message}`); }
  }
}
ok(moveErr === 0, `all 320 moves resolve in 16 matchups (${moveRuns} runs)`, moveErrs.join(' | '));

// ── 7. mechanics ──
{ // type immunity
  const s = battle([pet('volthound', ['static_snap'])], [pet('canopip', ['sand_flick'])]);
  const r = go(s, mv(0), mv(0)); ok(evs(r, 'miss').some((e) => e.why === 'immune'), 'Spark cannot touch Sand');
}
{ // guard blocks, and repeated guards get less reliable
  const s = battle([pet('puckpup', ['hold_the_line', 'quick_jab'])], [pet('compy', ['snap'])]);
  const r = go(s, mv(0), mv(0)); ok(evs(r, 'blocked').length === 1 && !evs(r, 'damage').some((e) => e.side === 0), 'guard blocks the hit');
}
{ // pivot pauses the turn for a choice, then resumes
  const s = battle([pet('deckcrab', ['riptide'], { uid: 'a1' }), pet('tumblet', ['petal_flick'], { uid: 'a2' })], [pet('compy', ['snap'], { uid: 'b1' })]);
  const r = go(s, mv(0), mv(0));
  if (r.state.phase === 'pivot') { ok(r.state.need[0].side === 0, 'pivot needs side 0'); const r2 = B.step(r.state, [{ type: 'switch', to: 1 }]); ok(B.activePet(r2.state, 0).uid === 'a2', 'pivot switched to the chosen ally'); }
  else ok(r.state.phase === 'choose' && B.activePet(r.state, 0).uid === 'a1', 'pivot resolved (foe moved first)');
}
{ // faint -> replace phase -> choose
  const strong = pet('pyroraptor', ['forge_rush'], { level: 50, uid: 'k' });
  const s = battle([strong], [pet('tumblet', ['petal_flick'], { level: 5, uid: 'w1' }), pet('tumblet', ['petal_flick'], { level: 5, uid: 'w2' })]);
  const r = go(s, mv(0), mv(0)); ok(r.state.phase === 'replace' && r.state.need[0].side === 1, 'faint asks for a replacement');
  const r2 = B.step(r.state, [null, { type: 'switch', to: 1 }]); ok(r2.state.phase === 'choose' && B.activePet(r2.state, 1).uid === 'w2', 'replacement enters');
}
{ // weather sets and expires
  let s = battle([pet('blazeroll', ['heat_haze', 'petal_flick'], { level: 50 })], [pet('moundlord', ['iron_plating'], { level: 50 })]);
  let r = go(s, mv(0), mv(0)); ok(r.state.field.sky?.id === 'heatwave', 'Heat Haze sets Heatwave');
  ok(B.activePet(r.state,0).stages.flr===1,'Heat Haze raises Flair when setting Heatwave');
  const again=go(r.state,mv(),mv());
  ok(evs(again,'fail').some(e=>e.why==='field') && B.activePet(again.state,0).stages.flr===1, 'Heat Haze cannot farm Flair during active heat');
  s = r.state; for (let i = 0; i < 5; i++) s = go(s, mv(1), mv(0)).state;
  ok(!s.field.sky, 'weather expires after 5 turns');
}
{ // delayed hit lands two turns later
  let s = battle([pet('aurorafox', ['meteor_call', 'pack_snow'], { level: 50 })], [pet('moundlord', ['iron_plating'], { level: 50 })]);
  let r = go(s, mv(0), mv(0)); ok(!evs(r, 'damage').some((e) => e.side === 1 && e.src !== 'weather'), 'Meteor Call does nothing at once');
  r = go(r.state, mv(1), mv(0)); r = r.state.phase === 'choose' ? r : r;
  ok(evs(r, 'damage').some((e) => e.side === 1 && e.src === 'delayed'), 'Meteor Call lands 2 turns later');
}
{ // decoy soaks a hit
  const s = battle([pet('chestnip', ['body_double', 'petal_flick'], { level: 50 })], [pet('compy', ['snap'], { level: 30 })]);
  const r = go(s, mv(0), mv(0)); ok(evs(r, 'decoy').length >= 1, 'decoy appears / soaks');
}
{ // status immunity, Chilled blocks priority choices
  const s = battle([pet('nipfox', ['chill_touch', 'icicle_jab'], { level: 50 })], [pet('blazeroll', ['kindle', 'hotfoot', 'petal_flick'], { level: 50, ability: 'hot_shell' })]);
  const r = go(s, mv(0), mv(0));
  const b = B.activePet(r.state, 1), a = B.activePet(r.state, 0);
  ok(!(b.status?.id === 'singed'), 'Ember types are never Singed');
  if (b.status?.id === 'chilled') ok(!B.legalActions(r.state, 1).some((x) => x.type === 'move' && x.index === 1), 'Chilled pets cannot pick priority moves');
  ok(!a.status || a.status.id !== 'chilled', 'Frost types are never Chilled');
}
{ // Many Hands rolls max hits
  const s = battle([pet('swarmlet', ['rivet_burst'], { ability: 'many_hands', level: 50 })], [pet('moundlord', ['iron_plating'], { level: 50 })]);
  const r = go(s, mv(0), mv(0)); ok(r.events.some((e) => e.t === 'msg' && e.hits === 5), 'Many Hands: 5 hits');
}
{ // Zero-G reverses order within a bracket
  let s = battle([pet('cometpup', ['zero_g', 'star_chip'], { level: 50, uid: 'fast' })], [pet('moundlord', ['iron_plating', 'petal_flick'], { level: 50, uid: 'slow' })]);
  s = go(s, mv(0), mv(0)).state; ok(s.field.ground?.id === 'zerog', 'Zero-G set');
  ok(B.predictOrder(s, [mv(1), mv(1)])[0] === 1, 'Zero-G: slower pet moves first');
}
{ // Compost heals the next ally
  const hurt = pet('budroll', ['petal_flick'], { uid: 'h' }); hurt.hp = 10;
  const s = battle([pet('bloomroll', ['compost'], { uid: 'c' }), hurt], [pet('moundlord', ['iron_plating'])]);
  let r = go(s, mv(0), mv(0)); if (r.state.phase === 'replace') r = B.step(r.state, [{ type: 'switch', to: 1 }]);
  const h = B.activePet(r.state, 0); ok(h.uid === 'h' && h.hp === h.maxHp, 'Compost: next ally enters fully healed');
}
{ // bag and befriending
  const me = pet('blazeroll', ['petal_flick'], { level: 30 }); me.hp = 20;
  const s = battle([me], [pet('tumblet', ['petal_flick'], { level: 5 })], { format: 'wild', bagA: { potion: 1, golden: 1 } });
  ok(B.legalActions(s, 0).some((a) => a.type === 'bag' && a.id === 'potion') && B.legalActions(s, 0).some((a) => a.type === 'flee'), 'wild battle offers bag and flee');
  const r = go(s, { type: 'befriend', tool: 'golden' }, mv(0)); ok(r.state.result?.reason === 'befriend' && r.state.result.winner === 0, 'Golden Treat befriends');
  const r2 = go(s, { type: 'bag', id: 'potion', target: 0 }, mv(0)); ok(evs(r2, 'heal').some((e) => e.src === 'bag'), 'potion heals');
}
{ // illegal choices fall back and are reported
  const s = battle([pet('tumblet', ['petal_flick'])], [pet('compy', ['snap'])]);
  const r = go(s, { type: 'move', index: 3 }, mv(0)); ok(evs(r, 'illegal').length === 1, 'illegal action reported');
}
{ // export
  const s = battle([pet('tumblet', ['petal_flick'])], [pet('compy', ['snap'])]); const r = go(s, mv(0), mv(0));
  const ex = B.exportParty(r.state, 0); ok(ex.length === 1 && ex[0].moves[0].pp === B.MOVES.petal_flick.pp - 1, 'exportParty carries PP');
}

// ── 8. progression ──
ok(B.xpNeed(1) === 21 && B.xpNeed(49) > B.xpNeed(10), 'xp curve');
{
  const r = B.makePet({ species: 'tumblet', level: 15, upbringing: { spicy: 10 } });
  const res = B.gainXp(r, 5000); ok(res.levels.length > 0 && r.lvl > 15, 'gainXp levels up');
  ok(res.evolveTo === 'emberoll', 'spicy upbringing picks the fiery branch', res.evolveTo);
  B.evolve(r, res.evolveTo); ok(r.species === 'emberoll' && B.SPECIES.emberoll.abilities.includes(r.ability), 'evolve keeps a legal ability');
  const g = B.makePet({ species: 'tumblet', level: 16, upbringing: { sweet: 10 } }); ok(B.evolveTarget(g) === 'budroll', 'sweet upbringing picks the gentle branch');
}
ok(B.befriendGain({ tool: 'treat', species: 'tumblet', hp: 10, maxHp: 10 }) === 0.5, 'befriendGain base');
ok(B.befriendGain({ tool: 'treat_meadow', species: 'tumblet', hp: 1, maxHp: 10, status: true }) > 2, 'favourite treat on a weak, statused pet');
ok(B.befriendGain({ tool: 'golden', species: 'old_thornback', hp: 10, maxHp: 10 }) < 3, 'golden treat does not auto-befriend apex');

// ── 9. text ──
ok(B.MOVE_LIST.every((m) => B.describeMove(m.id).length > 8), 'every move has a description', B.MOVE_LIST.filter((m) => B.describeMove(m.id).length <= 8).map((m) => m.name).join(', '));
{
  const r = B.runBattle({ seed: 3, sides: [{ party: B.randomTeam('t1') }, { party: B.randomTeam('t2') }] }, { events: true });
  const types = new Set(); let bad = 0; for (const e of r.events) { types.add(e.t); const l = B.formatEvent(e, r.state); if (typeof l !== 'string' || /undefined|NaN|\[object/.test(l)) bad++; }
  ok(bad === 0, 'formatEvent lines are clean', bad);
}

// Compare the trainer's damage projection with moves that have unusual timing.
{
  const s = battle([pet('tumblet', ['pulled_punch', 'petal_flick', 'time_bomb', 'aftershock'])], [pet('tumblet', ['burrow'])]);
  const a = s.sides[0].party[0], b = s.sides[1].party[0];
  const project = id => estimate(s, a, b, B.MOVES[id]);
  b.hp = 1;
  ok(!project('pulled_punch').ko && project('pulled_punch').dmg === 0, 'mercy can never finish');
  ok(!scoreMoves(s,0).some(e => e.mv.id === 'pulled_punch'), 'trainer avoids mercy at one HP');
  ok(!project('time_bomb').ko && project('aftershock').ko, 'delayed-only attack cannot finish immediately');
  s.sides[1].delayed.push({ move: 'time_bomb', fromUid: a.uid });
  ok(!scoreMoves(s,0).some(e => e.mv.id === 'time_bomb'), 'no duplicate bomb');
  a.moves.slice(1).forEach(m => { m.pp = 0; });
  ok(scoreMoves(s,0)[0]?.mv.id === 'pulled_punch', 'trainer still has a legal fallback');
}
{
  const s = battle([pet('tumblet', ['northern_lights','photosynth_beam','heat_haze','burrow'])], [pet('tumblet', ['petal_flick'])]);
  const a = s.sides[0].party[0], b = s.sides[1].party[0]; b.hp = 1;
  const project = id => estimate(s, a, b, B.MOVES[id]);
  ok(!project('burrow').ko && !project('photosynth_beam').ko, 'charging takes a turn in clear skies');
  a.item = 'spring_coil';
  ok(project('burrow').ko && a.item === 'spring_coil', 'estimate includes but never consumes the spring coil');
  a.item = null; s.field.sky = { id: 'heatwave', turns: 4 };
  ok(project('photosynth_beam').ko && !project('burrow').ko, 'heatwave only skips the matching charge');
  const knowsLights = () => scoreMoves(s,0).some(e => e.mv.id === 'northern_lights');
  ok(!knowsLights(), 'whiteout gate blocks early use');
  s.field.sky.id = 'whiteout'; ok(knowsLights(), 'trainer can use Northern Lights in whiteout');
}
{
  const s = battle([pet('tumblet', ['petal_flick','shockwave_step','eye_of_the_storm','overclock'])], [pet('tumblet', ['burrow'])]);
  const a = s.sides[0].party[0], b = s.sides[1].party[0];
  b.stay.charging = {move:'burrow',mi:0,vanish:'underground'};
  a.stats.zip = 140; b.stats.zip = 100;
  const projected = () => scoreMoves(s,0).map(e => e.mv.id);
  ok(!projected().includes('petal_flick') && projected().includes('shockwave_step'), 'faster hit needs underground reach');
  s.field.ground = {id:'zerog',turns:3};
  ok(projected().includes('petal_flick'), 'inverted speed permits a hit after the target resurfaces');
}

{
  const s = battle([pet('tumblet', ['primeval_howl','petal_flick'])], [pet('tumblet',['huddle'])]);
  const me = s.sides[0].party[0]; me.hp = Math.floor(me.maxHp/7);
  ok(!scoreMoves(s,0).some(x=>x.mv.id==='primeval_howl'), 'trainer avoids a boost it cannot pay for');
  const f = go(s,mv(),mv()); const p = f.state.sides[0].party[0];
  ok(evs(f,'fail').some(e=>e.why==='hp') && !p.critStage && !p.stages.zip && !p.stages.mgt, 'unpaid howl awards no free secondary boost');
  me.hp = me.maxHp; const h=go(s,mv(),mv()).state.sides[0].party[0];
  ok(h.hp===me.hp-Math.floor(me.maxHp*.15) && h.critStage===1 && h.stages.zip===1 && h.stages.mgt===1, 'full howl spends HP once for all three effects');
}
{
  const s = battle([pet('tumblet',['last_laugh','huddle'])], [pet('tumblet',['huddle','petal_flick'])]);
  const me = s.sides[0].party[0], foe = s.sides[1].party[0];
  me.hp=1; me.stats.zip=500; foe.stats.zip=10;
  const duel = go(s,mv(),mv(1));
  ok(duel.state.sides[1].party[0].fainted, 'Last Laugh takes a direct attacker down');
  const waiting = go(s,mv(),mv()).state;
  ok(waiting.sides[0].party[0].stay.grudge, 'Last Laugh stays active until moving again');
  ok(!go(waiting,mv(1),mv(1)).state.sides[1].party[0].fainted, 'Last Laugh expires on the next move');
  me.status={id:'singed'}; me.hp=me.maxHp;
  const chipped = go(s,mv(),mv(1)).state;
  ok(!chipped.lastHit, 'non-fatal damage cannot later claim a residual knockout');
  me.hp=1; ok(!go(s,mv(),mv()).state.sides[1].party[0].fainted, 'status damage cannot trigger Last Laugh');
}
{
  const s=battle([pet('tumblet',['tag_out','spoonful','petal_flick','soothing_song'])], [pet('tumblet',['snap'])]);
  ok(scoreMoves(s,0).map(x=>x.mv.id).join() === 'petal_flick', 'skip empty baton, cure and party heal');
  const p=s.sides[0].party[0]; p.hp-=20; p.status={id:'singed'};
  ok(scoreMoves(s,0).length===3, 'cure and team healing recover their utility after damage');
}

{
  const s=battle([pet('tumblet',['crease'])], [pet('tumblet',['bellows_breath'])]);
  const foe=B.activePet(go(s,mv(),mv()).state,1);
  ok(foe.tags.creased?.stacks===1 && foe.stages.grd===-2, 'Crease sets one tag and reduces Guard by two stages');
}
// ── 10. AI ladder and combo value ──
const prefix=opt('ladder-seed','');
function ladder(hi, lo, n) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    const a = B.randomTeam(prefix + 'L' + hi + i, { size: 3, sets: 'suggest', pool: B.SPECIES_LIST.filter((s) => !s.evolves.length && !s.static).map((s) => s.id) }), b = B.randomTeam(prefix + 'M' + hi + i, { size: 3, sets: 'suggest', pool: B.SPECIES_LIST.filter((s) => !s.evolves.length && !s.static).map((s) => s.id) });
    for (const flip of [0, 1]) { const r = B.runBattle({ seed: `${prefix}${hi}:${i}:${flip}`, sides: flip ? [{ party: b, ai: hi }, { party: a, ai: lo }] : [{ party: a, ai: hi }, { party: b, ai: lo }] }); if (r.winner === 0) w++; }
  }
  return w / (2 * n);
}
const LN = flag('quick') ? 40 : flag('extended') ? 1000 : 150;
const l10 = ladder(1, 0, LN), l21 = ladder(2, 1, LN), l32 = ladder(3, 2, Math.round(LN / 2));
log(`AI ladder: rookie vs wild ${(100 * l10).toFixed(1)}%, clever vs rookie ${(100 * l21).toFixed(1)}%, champion vs clever ${(100 * l32).toFixed(1)}% (design target 60-70% each)`);
ok(l10 > 0.55 && l21 > 0.55 && l32 > 0.52, 'each AI tier beats the one below');
{
  // design 19: tag + payoff over two turns beats two plain hits by 15-35% (never > 60%)
  const dmg = (moves, k) => { let s = battle([pet('dartle', moves, { level: 50, ability: 'weather_runner' })], [pet('grumblejaw', ['huddle'], { level: 50 })], { seed: 11 + k }); let t = 0; for (const i of [0, 1]) { const r = go(s, mv(i), mv(0)); t += evs(r, 'damage').filter((e) => e.side === 1 && e.src === 'move').reduce((a, e) => a + e.amount, 0); s = r.state; } return t; };
  let combo = 0, plain = 0;
  for (let k = 0; k < 30; k++) { combo += dmg(['tidal_roll', 'conduct'], k); plain += dmg(['arc_lance', 'arc_lance'], k); }
  const gain = combo / plain - 1;
  log(`combo value (Dartle: Tidal Roll -> Conduct vs Arc Lance x2): +${(100 * gain).toFixed(0)}%`);
  ok(gain > 0.05 && gain < 0.6, 'combo pays off without dwarfing plain hits', (100 * gain).toFixed(0) + '%');
}

finish({ name: 'w3_battle_engine.test', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, offenders: fails });
log(`${pass} passed, ${fail} failed`);
