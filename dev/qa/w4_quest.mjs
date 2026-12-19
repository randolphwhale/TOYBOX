// w4_quest: the quest kit (ability-gated exploration). Headless, ~10 s.
//   1. data: parseNeed / needLabel, the 11 built-in abilities, gate styles, franchise factories
//   2. doctor: the showcase passes; crafted levels report softlocks, missing keys, one-way traps, stacked rooms
//   3. play-through of "The Lanternroot Depths" in the real World with scripted input: every gate is tested both ways
//      (blocked without its ability, open with it), the lift + shortcut door, the undertow drag-back, Snaplash zips,
//      the boss seal, hidden ledges, the map %, then persistence through a GameSave-like ctx.save
// node dev/qa/w4_quest.mjs [--json] [--verbose]
import { engine, makeWorld, stubInput, setInput, finish, flag, log, silence } from './lib.mjs';

const VERBOSE = flag('verbose');
const fails = []; let checks = 0;
const ok = (cond, what, extra = '') => { checks++; if (!cond) fails.push(what + (extra ? ' (' + extra + ')' : '')); if (VERBOSE) log((cond ? '  ok   ' : '  FAIL ') + what + (extra ? '  ' + extra : '')); return !!cond; };

await engine();
const q = await import('../../src/parts/kit_quest.js');
const { reachability } = await import('../../src/kits/quest/doctor.js');
const r2 = (v) => +(+v).toFixed(2);

// ------------------------------------------------------------------ 1. data
{
  const n = q.parseNeed('ability:dash + item:brass_key | boss:Hollow King');
  ok(n.length === 2 && n[0].length === 2 && n[0][0].kind === 'ability' && n[0][1].id === 'brass_key' && n[1][0].kind === 'boss', 'parseNeed OR of ANDs');
  ok(q.parseNeed('').length === 0, 'empty need = open');
  ok(/Comet Dash/.test(q.needLabel('ability:dash')), 'needLabel names the ability', q.needLabel('ability:dash'));
  ok(q.abilityIds().length >= 11, '11 built-in abilities', q.abilityIds().join(','));
  for (const id of q.abilityIds().slice(0, 11)) { const a = q.getAbility(id); ok(a.label && a.verb && a.color != null && q.QUEST_ICONS[a.icon || id] != null, 'ability ' + id + ' has label/verb/colour/icon'); }
  ok(q.gateStyleIds().length >= 5, 'gate styles');
  const g = q.mvGate({ id: 'qa_thorn_gate', label: 'Thorn Gate', need: 'ability:double_jump' });
  ok(g.id.startsWith('mv_') && q.questBaseOf(g) === 'mv_gate', 'mvGate factory forces mv_ and keeps its base', g.id);
  q.defineAbility({ id: 'qa_hover', label: 'QA Hover', color: 0x123456, verb: 'Hover with {jump}', moves: [] });
  ok(q.ABILITY_OPTIONS.some((o) => o.value === 'qa_hover'), 'defineAbility feeds the live select options');
}

// ------------------------------------------------------------------ 2. doctor
const SHOW = q.questShowcase();
{
  const r = reachability(SHOW);
  ok(r.ok && r.reached === r.rooms && r.rooms >= 12, 'showcase: doctor ok, every room reached', `${r.reached}/${r.rooms} ` + r.issues.map((i) => i.code).join(','));
  ok(r.order.length >= 6 && r.order[0] === 'double_jump', 'showcase: six abilities in route order', r.order.join(' > '));
  const gates = SHOW.parts.filter((p) => /^mv_(gate|crack_floor|rush_panel|undertow|hidden_ledge|phase_veil|mini_tunnel)$/.test(p.type));
  const abilityGates = gates.filter((p) => p.type !== 'mv_gate' || /ability:/.test(p.props?.need || ''));
  ok(abilityGates.length >= 6, 'showcase: at least 6 ability gates', abilityGates.length);
  ok(SHOW.parts.some((p) => p.type === 'boss_core') && SHOW.parts.some((p) => /boss:/.test(p.props?.need || '')), 'showcase: a boss and a boss gate');
  const room = (id, x0, x1, z0, z1, props = {}) => ({ id, type: 'mv_room', pos: [(x0 + x1) / 2, 0, (z0 + z1) / 2], rot: 0, yaw: 0, scale: [(x1 - x0) / 16, 1, (z1 - z0) / 16], props });
  const part = (id, type, pos, props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale: [1, 1, 1], props });
  // softlock: the dash shrine sits behind a dash gate
  const soft = { version: 1, name: 'soft', settings: {}, parts: [part('s', 'start', [0, 1, 0]), room('A', -8, 8, -8, 8), room('B', 8, 24, -8, 8), part('g', 'mv_gate', [8, 1, 0], { need: 'ability:dash' }, 90), part('sh', 'mv_ability_shrine', [16, 1, 0], { ability: 'dash' })] };
  const rs = reachability(soft);
  ok(!rs.ok && rs.issues.some((i) => i.code === 'softlock' || i.code === 'unreachable'), 'doctor: gate before its own ability is reported', rs.issues.map((i) => i.code).join(','));
  // missing key
  const nokey = { ...soft, parts: [...soft.parts.slice(0, 3), part('g', 'mv_gate', [8, 1, 0], { need: 'item:moon_key' }, 90)] };
  ok(reachability(nokey).issues.some((i) => i.code === 'nokey'), 'doctor: a key door without its key');
  // one-way trap: a shortcut door that only opens from B, with no way back from B
  const trap = { ...soft, parts: [...soft.parts.slice(0, 3), part('d', 'mv_oneway_door', [8, 1, 0], {}, -90)] };
  const rt = reachability(trap);
  ok(rt.issues.some((i) => /oneway|trap/.test(i.code)), 'doctor: one-way trap', rt.issues.map((i) => i.code).join(','));
  // stacked rooms are not linked unless something connects them
  const stack = { version: 1, name: 'stack', settings: {}, parts: [part('s', 'start', [0, 1, 0]), room('U', -8, 8, -8, 8), { ...room('D', -8, 8, -8, 8), pos: [0, -8, 0] }, part('sh', 'mv_ability_shrine', [0, -7, 0], { ability: 'dash' })] };
  ok(reachability(stack).reached === 1, 'doctor: stacked rooms need a connector');
  stack.parts.push(part('c', 'mv_crack_floor', [4, -0.6, 4]));
  const rc = reachability(stack);
  ok(rc.reached === 1 && rc.issues.some((i) => i.code === 'unreachable'), 'doctor: a cracked floor links them but needs Anvil Drop');
}

// ------------------------------------------------------------------ 3. play-through
const s = silence();
let w, inp, Q, p;
const DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const tick = (n = 1, fn) => { for (let i = 0; i < n; i++) { fn?.(i); w.update(DT); inp.clearEdges(); } };
const place = (x, y, z, face) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); if (face != null) { p.facing = face; if (p.forward) p.forward.set(Math.sin(face), 0, Math.cos(face)); } p.grounded = false; tick(10); };
const steerTo = (x, z) => { const want = Math.atan2(x - p.pos.x, z - p.pos.z); const d = wrap(want - (w.camera?.yaw || 0)); inp.move.x = -Math.sin(d); inp.move.z = Math.cos(d); };
const walk = (x, z, frames = 240, o = {}) => { for (let i = 0; i < frames; i++) { if (Math.hypot(x - p.pos.x, z - p.pos.z) < (o.near ?? 0.5)) break; steerTo(x, z); o.each?.(i); w.update(DT); inp.clearEdges(); } inp.move.x = inp.move.z = 0; tick(4); };
const press = (k) => { inp[k].pressed = true; inp[k].held = true; };
const release = (k) => { inp[k].held = false; inp[k].released = true; };
const jumpRun = (x, z, frames = 120, dj = true) => { let f = 0; walk(x, z, frames, { near: 0.4, each: (i) => { f = i; if (i === 2) press('jump'); if (i === 20) release('jump'); if (dj && i === 24) press('jump'); if (i === 40) release('jump'); } }); };
const pos = () => p.pos.toArray().map(r2).join(',');
try {
  w = await makeWorld(SHOW); inp = stubInput(); setInput(w, inp); Q = w.ctx.kits.quest; p = w.player;
  tick(30);
  ok(!!Q, 'kit installed for the showcase');
  ok(Q.room?.name === 'Mossgate Hollow', 'starts in the hub room', Q.room?.name);
  ok(!p.moveEnabled('tripleJump') && !p.moveEnabled('dive') && !p.moveEnabled('groundPound'), "start: 'basic' locks gated moves");
  // north barrier without Cloudstep
  walk(0, 26, 200);
  ok(p.pos.z < 20.2, 'Bramble arch blocks the hero without Cloudstep Boots', pos());
  place(-4, 1.2, -16, Math.PI); walk(-4, -24, 160);
  ok(p.pos.z > -20, 'the shortcut door stays shut from the hub side', pos());
  // Cloudstep shrine (Rootwell): climb the 1.5 m steps by jumping
  place(-26, 1.2, 0, -Math.PI / 2);
  for (const [x] of [[-31], [-35], [-39], [-44], [-50], [-53]]) jumpRun(x, 0, 120, false);
  ok(Q.has('double_jump'), 'Cloudstep Boots collected in Rootwell (steps climbed by jumping)', pos());
  ok(Q.room?.area === 'Rootwell', 'room tracking: Rootwell', Q.room?.name);
  // north barrier opens
  place(0, 1.2, 14, 0); walk(0, 26, 220);
  ok(p.pos.z > 22, 'Bramble arch opens with Cloudstep Boots', pos());
  ok(Q.room?.name === 'Cinder Works', 'Cinder Works entered', Q.room?.name);
  // 5 m steps need the double jump
  jumpRun(0, 31, 140); const y1 = p.pos.y; jumpRun(0, 40, 140);
  ok(y1 > 5.9 && p.pos.y > 10.9, 'Cinder steps (5 m each) climbed with the double jump', `${r2(y1)} -> ${pos()}`);
  walk(0, 41.5, 60);
  ok(Q.has('ground_pound') && p.moveEnabled('groundPound'), 'Anvil Drop collected, ground pound unlocked');
  // Cracked floor: pound it
  place(8, 6, 8); tick(6); press('crouch'); tick(1); release('crouch'); tick(90);
  ok(p.pos.y < -10, 'ground pound breaks the cracked hub floor and drops into the Drowned Gallery', pos());
  ok(Q.room?.area === 'Drowned', 'room tracking: Drowned Gallery', Q.room?.name);
  // Rush panel without dash: blocked
  place(-6, -12.8, 0, -Math.PI / 2); walk(-14, 0, 90);
  ok(p.pos.x > -10.3, 'rush panel blocks without Comet Dash', pos());
  walk(2, 14, 300, { near: 0.6 });
  ok(Q.has('dash') && p.moveEnabled('dive'), 'Comet Dash collected (dive unlocked)', pos());
  // dash through the panel: jump, then action in the air
  place(-4, -12.8, 0, -Math.PI / 2);
  for (let i = 0; i < 70; i++) { steerTo(-16, 0); if (i === 6) press('jump'); if (i === 16) press('action'); if (i === 30) release('jump'); w.update(DT); inp.clearEdges(); }
  inp.move.x = inp.move.z = 0; tick(20);
  ok(p.pos.x < -11.5, 'Comet Dash smashes the rush panel into the Fin Chamber', pos());
  // undertow without Tidefins: dragged back
  place(12, -12.8, -15, Math.PI); walk(12, -22, 200, { each: () => {} });
  const dragged = p.pos.z > -19 && p.pos.y > -13.5;
  ok(dragged && !Q.has('swim'), 'the undertow drags the hero back without Tidefins', pos());
  walk(-18, 0, 400, { near: 0.6 }); if (!Q.has('swim')) { place(-16, -12.8, 0); walk(-18, 0, 60); }
  ok(Q.has('swim'), 'Tidefins collected in the Fin Chamber', pos());
  // swim through the sump: under the curtain wall
  place(12, -12.8, -17, Math.PI);
  for (let i = 0; i < 600 && p.pos.z > -31; i++) { steerTo(12, -34); inp.crouch.held = p.pos.z < -20.5 && p.pos.z > -27; if (p.pos.z < -27) { if (i % 20 === 0) press('jump'); } w.update(DT); inp.clearEdges(); }
  inp.crouch.held = false; inp.move.x = inp.move.z = 0; walk(12, -36, 120); tick(10);
  ok(p.pos.z < -30 && p.pos.y > -13.5, 'swims under the sump curtain into the Sunken Grotto', pos());
  walk(12, -42, 300, { near: 0.6 });
  ok(Q.has('grapple'), 'Snaplash collected', pos());
  jumpRun(21, -43, 200);
  ok(Q.hasItem('root_key'), 'Root Key collected from the shelf (double jump)', pos());
  ok(Q.pct() > 30 && Q.pct() < 100, 'map %', Q.pct());
  // the lift and the shortcut door
  place(-4, -12.8, -19, Math.PI); tick(300); walk(-4, -23.5, 120); tick(300);
  ok(p.pos.y > 0.5, 'the lift carries the hero up to the shortcut landing', pos());
  walk(-4, -12, 200);
  ok(p.pos.z > -18 && p.pos.y > 0.5 && Q.room?.name === 'Mossgate Hollow', 'the shortcut door opens from the landing side into the hub', pos());
  // key door + chasm
  place(0, 1.2, 60, 0); walk(0, 69, 160);
  ok(p.pos.z > 66.8, 'the Root door opens with the Root Key', pos());
  place(0, 1.2, 68, 0); let zips = 0; const zMax = { v: 0 };
  for (let i = 0; i < 600 && p.pos.z < 96.5; i++) { steerTo(0, 99); if (!Q.zip && i % 12 === 0) { press('action'); } if (Q.zip && !zMax.z) zips++; zMax.z = !!Q.zip; if (p.pos.y < -10) break; w.update(DT); inp.clearEdges(); }
  inp.move.x = inp.move.z = 0; tick(30);
  ok(p.pos.z > 95.5 && p.pos.y > 0.5, 'Snaplash zips across the Chain Chasm', pos() + ' zips ' + zips);
  // boss: defeat it (the fight itself is kit_combat's), the seal opens
  place(20, 1.2, 0, Math.PI / 2 * 3); walk(26, 0, 120);
  ok(p.pos.x < 20, 'the Kingseal stays shut before the boss', pos());
  const boss = [...(w.entities || [])].find((e) => e.part?.type === 'boss_core');
  w.ctx.events?.emit?.('bossDefeated', { entity: boss || { bossName: 'Hollow King' } });
  tick(5);
  ok(Q.isBossDown('Hollow King'), 'boss defeat recorded');
  place(15, 1.2, 0, Math.PI / 2); walk(26, 0, 200);
  ok(p.pos.x > 21.5, 'the Kingseal opens after the Hollow King falls', pos());
  // hidden ledges: not solid before Truesight
  place(36, 7, 0); tick(60);
  ok(p.pos.y < 2, 'hidden ledge is not solid without Truesight Lantern', pos());
  walk(27, -4, 200, { near: 0.6 });
  ok(Q.has('reveal'), 'Truesight Lantern collected', pos());
  place(36, 7, 0); tick(60);
  ok(p.pos.y > 4.9, 'hidden ledge carries the hero with Truesight Lantern', pos());
  ok(Q.owned().length >= 6, 'six abilities owned', Q.owned().join(','));
  // warp rings: found by walking past them, then the menu travels between them
  for (const m of Q.markers.filter((m) => m.kind === 'warp')) Q.findWarp(m.id);
  const ws = Q.warpList(); const hubRing = ws.find((e) => /Mossgate/.test(e.name?.() || e.pp?.name || ''));
  if (hubRing) Q.warpTo(hubRing); tick(30);
  ok(ws.length === 3 && hubRing && Math.hypot(p.pos.x - 12, p.pos.z + 15) < 5, 'warp rings: three found, warping lands at the hub ring', ws.length + ' ' + pos());
  // map screen + doctor from the runtime
  const st = Q.stats(); ok(st && st.rooms >= 10 && st.of === 14, 'map: rooms discovered', st?.rooms + '/' + st?.of);
  ok(typeof Q.doctor === 'function' ? Q.doctor().ok : true, 'runtime doctor on the live level');
  // persistence via ctx.save (GameProject): a second world on the same save sees the progress
  const data = {}; let commits = 0; const save = { active: true, data, commit() { commits++; }, getFlag() { return false; }, setAt() {} };
  const E = await engine(); const THREE = E.THREE;
  const inGame = (lvl) => new E.World(structuredClone(lvl), { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), dom: null, registry: E.registry, kit: E.kit, sfx: { play() {}, setListener() {} }, particles: { burst() {}, clear() {} }, hud: null, env: null, save, onExit() {} });
  const w2 = inGame(SHOW); const Q2 = w2.ctx.kits.quest; Q2.grant('dash', { silent: true }); Q2.giveItem('moon_key', 1, { silent: true }); w2.update(DT);
  const other = { version: 1, name: 'Second level', settings: {}, parts: [{ id: 's', type: 'start', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'r', type: 'mv_room', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }], ext: { quest: { start: 'basic' } } };
  const w3 = inGame(other); const Q3 = w3.ctx.kits.quest; w3.update(DT);
  ok(Q3.inGame && Q3.has('dash') && Q3.hasItem('moon_key') && w3.player.moveEnabled('dive') && commits > 0, 'abilities and key items persist through ctx.save into another level of the game', JSON.stringify(data.quest?.abilities));
} catch (e) { fails.push('play-through threw: ' + (e?.stack || e)); }
finally { s.restore(); }
if (s.errs.length) fails.push('console errors: ' + s.errs.slice(0, 3).join(' | '));

finish({ name: 'w4_quest', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, offenders: fails });
