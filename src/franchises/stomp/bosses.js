// stomp BOSS: TITAN-BOT FIVE. Five Defence Corps vehicles (two leg-tanks, a torso truck, an arm-jet and a head-copter)
// fly in and COMBINE into a giant robot. Attacks: rocket fist, chest beam sweep, shoulder missile salvo, quake stomp.
// After every attack the chest core vents (glowing): that is the window for regular heroes. Monster-suit hits (crush /
// explosion / fire / pound) always land. At half HP it SEPARATES into its vehicles for a while (two of them fight you),
// then re-combines angrier.
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { Unit, enemy, LOOT, fwd, yawOf, num } from './unit.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, S, ball, cylC, coneC, hazardStripes, treads, at } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const MONSTER_HITS = new Set(['crush', 'explosion', 'fire', 'pound', 'star']);
const PARTS = ['ttLegL', 'ttLegR', 'ttTorso', 'ttArms', 'ttHead'];
const SCATTER = [[-6, 0, 4], [6, 0, 4], [0, 0, -7], [-5, 6, -3], [5, 7, -2]];

class TitanBotFive extends Unit {
  constructor(part, ctx) {
    super(part, ctx, { radius: 2.3, height: 8, hp: 40, speed: 2.4, points: 300, team: 'robot', stompable: false, heavy: true, stepHeight: 1, contactDamage: 1 });
    this.isBoss = true; this.tough = true; this.hp = this.maxHp = num(this.props.hp, 40); this.isBigMonster = true; this.noSeparate = true;
    const o = this.object3D; this.parts = PARTS.map((k) => o.getObjectByName(k)); this.home0 = this.parts.map((p) => (p ? p.position.clone() : new THREE.Vector3()));
    this.core = o.getObjectByName('ttCore'); this.rotor = o.getObjectByName('ttRotor'); this.fistL = o.getObjectByName('ttFistL'); this.fistR = o.getObjectByName('ttFistR');
    this.legL = o.getObjectByName('ttLegL'); this.legR = o.getObjectByName('ttLegR');
    this.comb = 0; this.setState('dormant'); this.n = 0; this.split = false; this.minions = []; this.loot = 'goal_star';
  }
  get phase2() { return this.split; }
  immune(hit) {
    const s = this.state; if (s === 'dormant' || s === 'combine' || s === 'separated') return true;
    if (s === 'vent') return false;
    return !MONSTER_HITS.has(hit?.kind);
  }
  onHit(hit, ctx) {
    const r = super.onHit(hit, ctx);
    if (r && !this.split && this.hp > 0 && this.hp <= this.maxHp / 2) { this.split = true; this.setState('separate'); }
    return r;
  }
  think(dt, ctx) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'dormant') { this.stopH(dt); this.comb = 0; if (d < num(this.props.wake, 30)) { this.setState('combine'); toast(ctx, 'Five Corps vehicles incoming... TITAN-BOT FIVE, COMBINE!'); this.sfx('thrust'); } return; }
    if (s === 'combine') { this.stopH(dt); this.comb = Math.min(1, st / 2.6); if (st > 2.6) { this.sfx('clang', { pitch: 0.5 }); this.shake(0.6, 500); this.fx('ring', this.pos.clone(), { size: 8, color: C.hazard }); toast(ctx, 'TITAN-BOT FIVE! Hit its glowing core when it vents (monster attacks always hurt)'); this.setState('walk'); } return; }
    if (s === 'separate') { this.stopH(dt); this.comb = Math.max(0, 1 - st / 1.2); if (st > 1.2) {
        toast(ctx, 'TITAN-BOT FIVE splits apart! Beat its vehicles!'); this.minions = [];
        const a = spawnPart(ctx, 'stomp_corps_tank', _w.set(this.pos.x - 5, this.pos.y + 0.5, this.pos.z + 3), this.yaw, { team: this.team ?? 'default' }); const b = spawnPart(ctx, 'stomp_jet_wing', _w.set(this.pos.x + 4, this.pos.y + 1, this.pos.z), this.yaw, { team: this.team ?? 'default', height: 5 });
        if (a) this.minions.push(a); if (b) this.minions.push(b); this.setState('separated'); }
      return; }
    if (s === 'separated') { this.stopH(dt); this.comb = 0; const alive = this.minions.filter((m) => m && !m.dead && m.alive !== false); if (!alive.length || st > 14) { this.setState('combine'); this.speed *= 1.35; toast(ctx, 'RE-COMBINE! Titan-Bot Five is furious!'); } return; }
    this.comb = 1;
    if (s === 'walk') { this.chase(dt, this.speed, 1, 1.6); if (st > (this.split ? 1.8 : 2.6)) { const opts = ['fist', 'beam', 'missiles', 'quake']; this.setState(opts[this.n++ % 4]); } return; }
    if (s === 'fist') { this.stopH(dt); this.turnToPlayer(2.5, dt); const k = Math.floor((st - 0.6) / 0.6); if (st > 0.6 && k !== this._k && k < 2) { this._k = k; const fist = k ? this.fistR : this.fistL; const from = _w; if (fist) fist.getWorldPosition(from); else from.copy(this.center()); const dir = this.aimFrom(from, _u, 0.8); if (dir) this.shoot('stomp_rocket_fist', from.clone(), dir); this.sfx('thrust'); } if (st > 2.0) { this._k = -1; this.setState('vent'); } return; }
    if (s === 'beam') { this.stopH(dt); if (st < 0.8) { this.turnToPlayer(3, dt); this.glow = st; return; } const sweep = Math.sin((st - 0.8) * 1.6) * 0.8; if ((this._bt = (this._bt ?? 0) - dt) <= 0) { this._bt = 0.1; const from = _w.copy(this.pos).setY(this.pos.y + 4.6); from.x += Math.sin(this.yaw) * 1.6; from.z += Math.cos(this.yaw) * 1.6; const a = this.yaw + sweep; const p = this.plr(); const dy = p ? Math.max(-0.7, Math.min(0.1, (p.pos.y + 0.8 - from.y) / Math.max(4, Math.hypot(p.pos.x - from.x, p.pos.z - from.z)))) : -0.3; this.shoot('stomp_titan_beam', from.clone(), _u.set(Math.sin(a), dy, Math.cos(a)).normalize()); if (rand() < 0.3) this.sfx('laser', { pitch: 0.5 }); } if (st > 2.8) { this.glow = 0; this.setState('vent'); } return; }
    if (s === 'missiles') { this.stopH(dt); const k = Math.floor(st / 0.25); const N = this.split ? 8 : 6; if (k !== this._k && k < N) { this._k = k; const side = k % 2 ? 1 : -1; const from = _w.copy(this.pos).setY(this.pos.y + 6.4); from.x += Math.cos(this.yaw) * side * 2.2; from.z -= Math.sin(this.yaw) * side * 2.2; this.shoot('stomp_titan_missile', from.clone(), _u.set(side * 0.4 * Math.cos(this.yaw), 1, -side * 0.4 * Math.sin(this.yaw)).normalize()); this.sfx('whoosh', { pitch: 0.8 }); } if (st > N * 0.25 + 0.6) { this._k = -1; this.setState('vent'); } return; }
    if (s === 'quake') { this.stopH(dt); if (st > 0.9 && !this._q) { this._q = true; this.sfx('pound', { pitch: 0.4 }); this.shake(0.7, 500); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { size: 9, color: C.hazard }); this.fx('dust', this.pos.clone(), { count: 30, speed: 4 }); const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 9 && Math.abs(p.pos.y - this.pos.y) < 1.5) this.hurtPlayer(1, 3); } if (st > 1.6) { this._q = false; this.setState('vent'); } return; }
    if (s === 'vent') { this.stopH(dt); this.glow = 0.4 + Math.sin(st * 14) * 0.3; if (rand() < dt * 12) this.fx('smoke', _w.copy(this.pos).setY(this.pos.y + 5.5), { count: 1 }); if (st > (this.split ? 2.2 : 3)) { this.glow = 0; this.setState('walk'); } }
  }
  onDefeat() { toast(this.ctx, 'TITAN-BOT FIVE is scrap! The city is yours!'); for (let i = 0; i < 5; i++) this.fx('fire', _w.set(this.pos.x + (rand() - 0.5) * 4, this.pos.y + rand() * 6, this.pos.z + (rand() - 0.5) * 4).clone(), { count: 12, speed: 4 }); this.fx('confetti', this.center(), { count: 50 }); this.shake(0.8, 700); }
  animate(dt) {
    const e = this.comb * this.comb * (3 - 2 * this.comb);
    for (let i = 0; i < 5; i++) { const p = this.parts[i]; if (!p) continue; const h = this.home0[i], sc = SCATTER[i]; p.position.set(h.x + sc[0] * (1 - e), h.y + sc[1] * (1 - e), h.z + sc[2] * (1 - e)); p.rotation.y = (1 - e) * (i % 2 ? 1 : -1) * 2.5; p.visible = this.state !== 'separated' && this.state !== 'dormant'; } // dormant: the vehicles are not here yet (no floating half-combined parts); they fly in on 'combine'
    if (this.rotor) this.rotor.rotation.y += dt * (this.comb < 1 ? 25 : 3);
    if (this.core) this.core.scale.setScalar(this.state === 'vent' ? 1.4 + Math.sin(this.t * 14) * 0.2 : 1);
    const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    if (this.comb >= 1) { const a = Math.sin(this.t * 3) * Math.min(0.35, sp * 0.15); if (this.legL) this.legL.rotation.x = a; if (this.legR) this.legR.rotation.x = -a; }
    if (this.fistL) this.fistL.visible = !(this.state === 'fist' && this.stateT > 0.6 && this.stateT < 2.0);
    if (this.fistR) this.fistR.visible = !(this.state === 'fist' && this.stateT > 1.2 && this.stateT < 2.0);
  }
}

function titanMesh(kit) {
  const F = S(kit); const g = kit.group();
  // legs = tanks standing on end
  for (const [name, sx] of [['ttLegL', -1], ['ttLegR', 1]]) {
    const L = kit.group(); L.name = name; L.position.set(sx * 0.55, 1.5, 0); g.add(L);
    const up = kit.roundedBox(0.62, 1.5, 0.8, 0.1, C.corps); up.position.y = -1.5; L.add(up);
    for (const z of [-1, 1]) { const tr = kit.roundedBox(0.12, 1.4, 0.24, 0.05, C.ink); tr.position.set(sx * 0.36, -1.45, z * 0.22); L.add(tr); }
    const foot = kit.roundedBox(0.8, 0.25, 1.1, 0.06, C.hazard); foot.position.set(0, -1.5, 0.12); L.add(foot);
    const barrel = cylC(kit, 0.08, 0.08, 0.6, C.steelDark, 8); barrel.position.set(sx * 0.2, -0.6, 0.45); barrel.rotation.x = 0.2; L.add(barrel);
  }
  // torso = truck
  const T = kit.group(); T.name = 'ttTorso'; T.position.y = 1.45; g.add(T);
  const chest = kit.roundedBox(1.7, 1.2, 1.0, 0.14, C.white); T.add(chest);
  const grille = kit.box(1.1, 0.4, 0.05, C.steelDark); grille.position.set(0, 0.2, 0.52); T.add(grille);
  for (let i = 0; i < 4; i++) { const sl = kit.box(1.0, 0.04, 0.06, C.steel); sl.position.set(0, 0.25 + i * 0.09, 0.54); T.add(sl); }
  const core = ball(kit, 0.2, 0xffe066, { emissive: 0xffe066, emissiveIntensity: 1 }); core.name = 'ttCore'; core.castShadow = false; core.position.set(0, 0.85, 0.52); T.add(core);
  const st = hazardStripes(kit, 1.72, 0.12, 1.02); st.position.y = 0.0; T.add(st);
  for (const sx of [-1, 1]) { const hl = ball(kit, 0.1, C.lemon, { emissive: C.lemon }); hl.position.set(sx * 0.65, 0.15, 0.5); T.add(hl); }
  // arms = jet (wings across the shoulders)
  const A = kit.group(); A.name = 'ttArms'; A.position.y = 2.55; g.add(A);
  const wing = kit.roundedBox(2.9, 0.18, 0.8, 0.06, C.corps); A.add(wing);
  const fus = kit.capsule(0.28, 0.6, C.corps); fus.rotation.x = Math.PI / 2; fus.position.set(0, 0.1, -0.6); A.add(fus);
  const tailf = kit.roundedBox(0.08, 0.5, 0.4, 0.03, C.corps); tailf.position.set(0, 0.2, -0.8); A.add(tailf);
  for (const [name, sx] of [['ttFistL', -1], ['ttFistR', 1]]) { const arm = kit.roundedBox(0.36, 1.0, 0.4, 0.08, C.white); arm.position.set(sx * 1.25, -1.05, 0); A.add(arm); const fist = kit.group(); fist.name = name; fist.position.set(sx * 1.25, -1.35, 0.05); const fm = kit.roundedBox(0.5, 0.45, 0.5, 0.12, C.red); fm.position.y = -0.2; fist.add(fm); A.add(fist);
    for (let i = 0; i < 2; i++) { const m = cylC(kit, 0.08, 0.08, 0.3, C.red, 8); m.position.set(sx * (1.0 + i * 0.25), 0.25, -0.05); A.add(m); } }
  // head = copter
  const H = kit.group(); H.name = 'ttHead'; H.position.y = 2.75; g.add(H);
  const hm = kit.roundedBox(0.65, 0.55, 0.6, 0.15, C.white); H.add(hm);
  const vis = kit.box(0.55, 0.12, 0.05, 0xffe066, { emissive: 0xffe066 }); vis.position.set(0, 0.28, 0.31); vis.castShadow = false; H.add(vis);
  const mouth = hazardStripes(kit, 0.4, 0.08, 0.04, 5); mouth.position.set(0, 0.08, 0.31); H.add(mouth);
  for (const sx of [-1, 1]) { const ear = coneC(kit, 0.08, 0.4, C.hazard, 4); ear.position.set(sx * 0.4, 0.55, 0); ear.rotation.z = -sx * 0.6; H.add(ear); }
  const rot = kit.group(); rot.name = 'ttRotor'; rot.position.y = 0.7; H.add(rot); const mast = kit.cyl(0.05, 0.05, 0.15, C.ink, 6); mast.position.y = -0.15; rot.add(mast);
  for (let i = 0; i < 3; i++) { const bl = kit.box(1.6, 0.04, 0.14, C.ink); bl.rotation.y = (i * Math.PI) / 3; rot.add(bl); }
  return g;
}
export const titanBotFive = enemy('stomp_titan_bot_five', 'Titan-Bot Five', 'BOSS: five Defence Corps vehicles combine into a giant robot. Rocket fists, beam sweep, missile salvo, quake stomp. Strike the venting core, or fight it as a full-size monster', [5, 8.5, 4],
  { tier: 3, boss: true, tags: ['boss', 'robot', 'combine', 'corps', 'giant'], props: { hp: { type: 'number', label: 'HP', default: 40, min: 10, max: 200, step: 5 }, wake: { type: 'number', label: 'Wake distance', default: 30, min: 8, max: 80, step: 1 }, loot: LOOT('goal_star') } },
  (part, kit) => { const r = S(kit).rigBase(8.5); const t = titanMesh(kit); t.scale.setScalar(2.6); r.inner.add(t); return r.root; }, TitanBotFive);

export const BOSSES = [titanBotFive];
