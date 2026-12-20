// cloud minibosses (Wave 4): Captain Petrel and the Sister Sloops (a convoy fight) and Headmaster Nimbostratus (the academy's
// final exam: three graded trials in one arena; fail one and you repeat only that trial). Both extend the franchise Foe.
//   cloud_captain_petrel      three Convoy Sloops circle her deck, each lifted by a striped envelope (cloud_petrel_envelope).
//                             While any envelope flies she hides behind her sail-shield and calls anchor shots onto marked spots;
//                             board the sloops (hop, glide, wind lanes, grapnel) and pop all three, then duel her: the sail-shield
//                             still turns frontal blows, so strike from behind, above or with ranged. Calls Kite Snipers at half.
//   cloud_headmaster_nimbostratus  storm-giant examiner. Trial 1 GLIDE SLALOM (rings in order, against the clock), Trial 2
//                             CROSSWIND (touch the beacons while a shifting gale shoves you), Trial 3 DUEL ON THE TILTING DECK.
//   cloud_exam_marker         hidden ring / beacon the Headmaster places for his trials.
import * as THREE from 'three';
import { num } from '../../parts/enemies_base.js';
import { spawnPart, despawn, Mech } from '../../parts/mech_util.js';
import { Foe, enemy, LOOT, HP, toast, spawnFx } from './enemies.js';
import {SkyFight,crosswind,flight,frontal} from './skyFight.js';
import {surfaceHeight} from '../../parts/bossPath.js';
import { humanoid, sabre } from './bosses.js';
import { CK, balloon, puff, tricorn, ball, cylC, coneC, torusC } from './models.js';
import { mech, skyState } from './common.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const TAU = Math.PI * 2;
const NUMP = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const alive = (e) => !!e && !e.dead && !e.dying && e.alive !== false;
const bar = (ctx, ...a) => { try { ctx.bossBar?.show?.(...a); } catch (e) {} };
const barHide = (ctx) => { try { ctx.bossBar?.hide?.(); } catch (e) {} };

// ============================================================ MB: Captain Petrel and the Sister Sloops
class Petrel extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.9, hp: 8, speed: 3.2, heavy: true, stompable: true, contactDamage: 1, loot: 'cloud_token' });
    this.isBoss = true; this.bossName = 'Captain Petrel'; this.gravity = 40; this.hp = this.maxHp = Math.round(num(this.props.hp, 8));
    this.armR = this.object3D.getObjectByName('armR'); this.shield = this.object3D.getObjectByName('sailShield');
    this.sloops = []; this.envs = []; this.phase = 'convoy'; this.cd = 2; this.called = false; this._boot = 0; this.slash = 0;
    this.setState('wait');
    this.noBossBar=true;this.fight=new SkyFight(this);
    this.armL=this.object3D.getObjectByName('armL');
    this.bossSubtitle='Sidestep the thrust. Hit her while the sail is down.';
  }
  get lowered(){return this.state==='lunge'&&this._l&&this.stateT>.51}
  // sail-shield: everything in the convoy phase; frontal blows (not stomps or pounds) in the duel
  immune(hit) {
    return this.phase==='convoy'||!this.lowered&&frontal(this,hit,.25);
  }
  onStomp(player, ctx) { if (this.phase === 'convoy') { this.bouncePlayer(13); this.sfx('clang'); toast(ctx, '"Cut my sisters\' envelopes first, cadet!"'); return; } this.onHit({ kind: 'stomp', damage: 1, from: player }, ctx); this.bouncePlayer(13); }
  boot(ctx) {
    const R = num(this.props.radius, 11), h = num(this.props.height, 0), sp = num(this.props.sloopSpeed, 3.5), flags = ['gold', 'teal', 'violet'];
    for (let i = 0; i < 3; i++) {
      // a sloop's circle starts at its spawn point and is centred Radius ahead of it: spawn on the south of the ring, facing north
      const s = spawnPart(ctx, 'cloud_convoy_sloop', _w.set(this.home.x, this.home.y + h, this.home.z - R), 0, { radius: R, speed: sp, slot: i / 3, flag: flags[i] });
      this.sloops.push(s); this.envs.push(s ? spawnPart(ctx, 'cloud_petrel_envelope', _w.set(s.pos.x, s.pos.y + 4.6, s.pos.z), 0, { hp: num(this.props.envelopeHp, 2) }) : null);
    }
  }
  mark(ctx,at){return this.fight.warn(at)}
  think(dt, ctx) {
    if (this.state === 'wait') { this.stopH(dt); if ((this._boot += dt) > 0.15) { this.boot(ctx); this.setState('intro'); } return; }
    // envelopes ride their sloops' masts
    for (let i = 0; i < 3; i++) { const s = this.sloops[i], e = this.envs[i]; if (!alive(e) || !s || s.alive === false) continue; e.pos.set(s.pos.x, s.pos.y + 4.6, s.pos.z); e.body?.vel.set(0, 0, 0); }
    this.fight.step(dt);
    const p = this.plr(); const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'intro') { this.stopH(dt); if (p && d < 22 && this.stateT>.5) { toast(ctx, 'CAPTAIN PETREL: "My Sister Sloops fly in perfect formation. Pop all three envelopes if you can!"'); this.sfx('whistle', { pitch: 0.8 }); this.setState('convoy'); } return; }
    if (this.phase === 'convoy') {
      const left=this.envs.filter(alive).length;
      if(p&&d<32)this.fight.report('Sister Sloop envelopes',left,3,0xf2c14e,'Burst the teal balloons above the masts. Dodge the red circles.');
      else this.fight.release();
      this.stopH(dt);if(p)this.turnToPlayer(3,dt);
      if (p && this.cd <= 0 && d < 30) { this.cd = 2.6; this.slash = 0.3; this.mark(ctx, p.pos); if (Math.random() < 0.5) this.mark(ctx, _w.set(p.pos.x + (Math.random() - 0.5) * 5, p.pos.y, p.pos.z + (Math.random() - 0.5) * 5)); }
      if (left === 0 && this.envs.length === 3) { this.phase = 'duel'; this.setState('taunt'); this.fight.release();this.noBossBar=false; toast(ctx, 'All three popped! “Fine, steel it is!” Flank Petrel, stomp or fire after her thrust.'); this.sfx('roar', { pitch: 1.3 }); this.cd = 1.5; }
      return;
    }
    const fast = this.hp <= this.maxHp / 2 ? 1.3 : 1;
    if (!this.called && this.hp <= this.maxHp / 2) { this.called = true; toast(ctx, '"Snipers! Cover your captain!"'); for (const sx of [-1, 1]) this.fight.summon('cloud_kite_sniper', _w.set(this.pos.x + sx * 5, this.pos.y, this.pos.z + 3), this.yaw, { loot: 'cloud_feather_coin' }); }
    if (this.state === 'taunt') { this.stopH(dt); this.turnToPlayer(6, dt); if (this.stateT > 1.2) this.setState('duel'); }
    else if (this.state === 'duel') {
      if (d > 2.4) this.chase(dt, this.speed * fast, 1, 6); else { this.stopH(dt); this.turnToPlayer(8, dt); }
      if (this.cd <= 0) { if (d < 3) {this.setState('lunge');this.showAlert()} else if (p) { this.setState('volley'); } }
    } else if (this.state === 'lunge') {
      if(this.stateT<.33)this.turnToPlayer(4,dt);
      if (this.stateT > 0.45 && !this._l) { this._l = true; this.slash = 0.3; this.walk(9); this.sfx('swing'); this.strike(2.6, 0.1, 1, 2); } else if (this.stateT > 0.45) this.stopH(dt, 20);
      if (this.stateT > 1.28) { this._l = false; this.setState('duel'); this.cd = 1.3 / fast; }
    } else if (this.state === 'volley') {
      this.stopH(dt); this.turnToPlayer(6, dt);
      if (this.stateT > 0.3 && !this._v && p) { this._v = true; const n = fast > 1 ? 4 : 3; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + Math.random(); this.mark(ctx, i === 0 ? p.pos : _w.set(p.pos.x + Math.cos(a) * 3, p.pos.y, p.pos.z + Math.sin(a) * 3)); } }
      if (this.stateT > 1.4) { this._v = false; this.setState('duel'); this.cd = 2.2 / fast; }
    }
  }
  onActiveChange(on){this.fight?.active(on,[...this.sloops,...this.envs])}
  onDeath(style,hit){
    this.fight.retire();super.onDeath(style,hit);
    toast(this.ctx,'Captain Petrel strikes her colours. “A fair fight, cadet. The convoy lanes are yours.”');
  }
  animate(dt){
    if(this.slash>0)this.slash-=dt;
    const poised=this.state==='lunge'&&!this._l;
    if(this.armR)this.armR.rotation.x=poised?-2.15:this.slash>0?-2.4+(.3-this.slash)*9:-.5+Math.sin(this.t*2)*.08;
    if(this.shield&&this.armL){
      const down=this.lowered;
      this.armL.rotation.set(down?-.27:-.95,0,down?-.75:0);
      this.shield.position.set(0,-.6,0).applyEuler(this.armL.rotation).add(this.armL.position);
      this.shield.rotation.set(down?-.65:0,down?-1.13:-.16,down?.36:0);
    }
  }
  dispose(){
    this.fight.retire();
    for(const x of [...this.envs,...this.sloops])if(alive(x))despawn(this.ctx,x);
    super.dispose();
  }
}
export const petrel = enemy('cloud_captain_petrel', 'Captain Petrel and the Sister Sloops', 'MINI-BOSS convoy fight. Three Convoy Sloops circle her deck, each lifted by an envelope: board them, pop all three envelopes while she calls anchor shots onto red marks, then duel her. Her sail-shield turns frontal blows. Strike from behind or above, or counter as she recovers from a lunge. Calls Kite Snipers at half health.', [1.4, 2.2, 1.4],
  { tags: ['boss', 'miniboss', 'pirate', 'convoy', 'airship', 'duel'], tier: 2, boss: true, max: 2,
    props: { hp: HP(8), radius: NUMP('Convoy radius (m)', 11, 5, 40, 1, 'How far out the three Sister Sloops circle'), height: NUMP('Convoy height (m)', 0, -6, 12, 0.5, 'Sloop deck height above her feet'), sloopSpeed: NUMP('Sloop speed (m/s)', 3.5, 1, 10, 0.25, 'How fast the convoy circles'), envelopeHp: NUMP('Envelope HP', 2, 1, 10, 1, 'Hits each sloop envelope takes'), loot: LOOT('cloud_token') } },
  (part, kit) => {
    const F = CK(kit); const r = F.rigBase(1.9); const b = humanoid(kit, F, { coat: 'teal', legs: 'canvas', eyes: 'slit', skin: 0xe8b890 }); r.inner.add(b);
    const hd = b.getObjectByName('head'); const hat = tricorn(kit, 1.15, 'navy'); hat.position.y = 0.2; hd.add(hat);
    for (let i = 0; i < 3; i++) { const pl = kit.box(0.05, 0.45, 0.12, F.m(i === 1 ? 'light' : 'stormDark')); pl.position.set(-0.2 - i * 0.07, 0.45, -0.08); pl.rotation.z = 0.5 + i * 0.15; hd.add(pl); }
    const braid = cylC(kit, 0.06, 0.04, 0.6, F.m('dark'), 6); braid.position.set(0, -0.2, -0.28); braid.rotation.x = 0.3; hd.add(braid);
    const arm = b.getObjectByName('armR'); const s = sabre(kit, F, 0.9); s.position.y = -0.62; s.rotation.x = Math.PI / 2; arm.add(s);
    const sh=kit.group();sh.name='sailShield';sh.position.set(-.48,.87,.49);b.add(sh);
    b.getObjectByName('armL').rotation.x=-.95;
    const mast=cylC(kit,.037,.049,1.24,F.m('wood'),8);sh.add(mast);
    const cap=ball(kit,.076,F.m('gold'));cap.position.y=.611;sh.add(cap);
    const cloth=kit.box(.91,.93,.056,F.m('canvas'));cloth.position.set(.29,-.395,.088);sh.add(cloth);
    for(const y of [-.388,.453]){
      const hem=kit.box(.92,.088,.06,F.m('teal'));hem.position.set(.29,y,.095);sh.add(hem);
    }
    const seal=kit.box(.295,.295,.042,F.m('navy'));seal.rotation.z=Math.PI/4;seal.position.set(.395,-.137,.121);sh.add(seal);
    const centre=ball(kit,.085,F.m('gold'));centre.position.set(.29,.071,.145);sh.add(centre);
    for(const y of [-.30,.44]){
      const tie=cylC(kit,.061,.061,.084,F.m('gold'),8);tie.position.set(0,y,.025);sh.add(tie);
    }
    return r.root;
  }, Petrel);

class Envelope extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2.2, hp: 2, stompable: true, contactDamage: 0, loot: 'cloud_feather_coin', gravity: 0 }); this.noTarget = false; }
  think(dt) { this.stopH(dt); }
  onStomp(player, ctx) { this.onHit({ kind: 'stomp', damage: 1, from: player }, ctx); this.bouncePlayer(15); }
  onTouch() {}
  onDeath(style, hit) { super.onDeath(style, hit); this.sfx('pop', { pitch: 0.6 }); this.fx('confetti', this.center(), { count: 18 }); }
  animate() { this.object3D.rotation.z = Math.sin(this.t * 1.7) * 0.06; }
}
export const petrelEnvelope = enemy('cloud_petrel_envelope', 'Sister Sloop Envelope', 'The striped gas envelope that lifts one of Captain Petrel\'s Sister Sloops (spawned by her). Pop it with any hit or a stomp.', [2.2, 2.4, 2.2],
  { tags: ['boss part', 'balloon', 'pirate'], tier: 2, hidden: true, props: { hp: HP(2), loot: LOOT('cloud_feather_coin') } },
  (part, kit) => { const g = kit.group(); const bl = balloon(kit, 1.1, 'teal', 'canvas'); g.add(bl); return g; }, Envelope);

// ============================================================ exam marker (ring / beacon)
class ExamMarker extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = this.object3D.getObjectByName('on'); this.off = this.object3D.getObjectByName('off'); this.lit = false; }
  setLit(v) { this.lit = !!v; if (this.on) this.on.visible = this.lit; if (this.off) this.off.visible = !this.lit; }
  step(dt) { this.object3D.rotation.y += dt * (this.lit ? 2 : 0.6); }
}
export const examMarker = mech('cloud_exam_marker', 'Exam Marker', 'A brass exam ring or beacon that Headmaster Nimbostratus places for his trials; it lights gold once you pass it.', [2.4, 2.4, 0.4],
  { hidden: true, tags: ['exam', 'marker'], props: { kind: { type: 'select', label: 'Kind', options: ['ring', 'beacon'], default: 'ring', tip: 'Ring to fly through, or beacon to touch' } } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); const ring = (part.props?.kind ?? 'ring') === 'ring';
    for (const [n, m] of [['off', F.m('copper')], ['on', F.g('gold', 1)]]) {
      const s = kit.group(); s.name = n; g.add(s);
      if (ring) { const t = torusC(kit, 1.2, 0.12, m, undefined, 24); t.position.y = 1.2; s.add(t); }
      else { const c = cylC(kit, 0.3, 0.45, 2.2, m, 10); c.position.y = 1.1; s.add(c); const top = ball(kit, 0.4, m); top.position.y = 2.4; s.add(top); }
    }
    g.getObjectByName('on').visible = false; return g;
  }, null, ExamMarker);

// ============================================================ MB: Headmaster Nimbostratus
const TRIALS = ['Glide Slalom', 'Crosswind', 'Duel on the Tilting Deck'];
class Nimbostratus extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 4.2, hp: 9, speed: 2.6, heavy: true, stompable: true, contactDamage: 1, loot: 'goal_star', gravity: 0 });
    this.isBoss = true; this.noBossBar = true; this.bossName = 'Headmaster Nimbostratus'; this.bossSubtitle = 'Mini-boss exam'; this.hp = this.maxHp = Math.round(num(this.props.hp, 9)); this.armR = this.object3D.getObjectByName('armR');
    this.trial = 0; this.markers = []; this.next = 0; this.clock = 0; this.wind = 0; this.windT = 0; this.cd = 2; this.slash = 0; this.grades = [];
    this.setState('wait');
  }
  immune() { return this.trial !== 2 || this.state === 'setup'; }
  onStomp(player, ctx) { if (this.immune()) { this.bouncePlayer(14); toast(ctx, '"Not yet, cadet. Finish the trial in front of you."'); return; } this.onHit({ kind: 'stomp', damage: 1, from: player }, ctx); this.bouncePlayer(14); }
  clear() { for (const m of this.markers) despawn(this.ctx, m); this.markers = []; }
  R() { return num(this.props.arena, 10); }
  // Markers stay in world space. Measure both competitors in the
  // examiner's active frame, including the heights of the raised rings.
  markerPoint(m,h){
    _w.set(0,h,0);
    if(m.towerBasis)_w.applyQuaternion(m.towerBasis);
    _w.add(m.pos);
    if(this.gravityFrame)_w.applyQuaternion(this.gravityFrame.inv);
    return _w;
  }
  setup(ctx) {
    this.clear(); this.next = 0; this.clock = num(this.props.timeLimit, 28); const R = this.R(), y = this.home.y;
    if (this.trial === 0) { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, r = i % 2 ? R * 0.55 : R * 0.9; this.markers.push(spawnPart(ctx, 'cloud_exam_marker', _w.set(this.home.x + Math.cos(a) * r, y + 1.2, this.home.z + Math.sin(a) * r), -a, { kind: 'ring' })); } }
    else if (this.trial === 1) { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; this.markers.push(spawnPart(ctx, 'cloud_exam_marker', _w.set(this.home.x + Math.cos(a) * R * 0.85, y, this.home.z + Math.sin(a) * R * 0.85), 0, { kind: 'beacon' })); } }
    this.markers = this.markers.filter(Boolean);
    toast(ctx, `HEADMASTER: "Trial ${this.trial + 1}: ${TRIALS[this.trial]}. ${['Through every ring, in order, before the bell!', 'Touch all four beacons. Mind the wind - it changes.', 'And now, cadet: cross blades with your examiner!'][this.trial]}"`);
    this.sfx('whistle', { pitch: 0.7 });
  }
  fail(ctx, why) { toast(ctx, `HEADMASTER: "${why} Trial ${this.trial + 1} again - only that one."`); this.sfx('ui_error'); if (this.trial === 2) this.hp = this.maxHp; this.setState('setup'); }
  pass(ctx) {
    const g = this.trial === 2 ? 'A' : this.clock > num(this.props.timeLimit, 28) * 0.5 ? 'A' : this.clock > num(this.props.timeLimit, 28) * 0.25 ? 'B' : 'C';
    this.grades.push(g); toast(ctx, `HEADMASTER: "${TRIALS[this.trial]}: grade ${g}."`); this.sfx('quest_done'); this.clear(); this.trial++; this.setState('setup');
  }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v); const hoverY = this.home.y + (this.trial === 2 ? 0 : 5);
    this.flyTo(dt, this.home.x + (this.trial === 2 && p ? 0 : Math.cos(this.t * 0.3) * 1.5), hoverY + Math.sin(this.t) * 0.2, this.home.z, 3);
    if (this.trial === 2 && this.state !== 'setup') this.body.vel.set(0, this.body.vel.y, 0);
    if (this.state === 'wait') { if (p && d < 18) { toast(ctx, this._met ? 'HEADMASTER: "Back again? Trial ' + (this.trial + 1) + ', from the top."' : 'HEADMASTER NIMBOSTRATUS: "So. A cadet who wishes to graduate. Three trials. Fail one and you repeat it. Begin!"'); this._met = true; this.noBossBar = false; this.sfx('thunder', { pitch: 0.8 }); this.setState('setup'); } return; }
    if (this.trial >= 3) return;
    this.bossSubtitle = `Mini-boss exam - Trial ${this.trial + 1}: ${TRIALS[this.trial]}`; // also what the auto bar shows (w4_retro)
    bar(ctx, 'Headmaster Nimbostratus', this.trial === 2 ? this.hp : 3 - this.trial, this.trial === 2 ? this.maxHp : 3, { color: 0x8e9cb2, id: 'cloud_exam', entity: this, subtitle: this.bossSubtitle });
    if (this.state === 'setup') { if (this.stateT > 1.2) { this.setup(ctx); this.setState('trial'); } return; }
    const far = p ? Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) : Infinity;
    if (far > this.R() * 2.5 && this.trial < 2) { this.clear(); barHide(ctx); this.noBossBar = true; this.setState('wait'); return; } // the cadet left the exam court: wait for them
    if (p && far < this.R() * 1.6 && p.pos.y < this.home.y - num(this.props.fallDepth, 6)) { this.fail(ctx, 'Off the deck!'); return; }
    if (this.trial < 2) { this.clock -= dt; if (this.clock <= 0) { this.fail(ctx, 'The bell! Out of time.'); return; } }
    if (this.trial === 0) {
      const m = this.markers[this.next]; if (m && p) { this.markerPoint(m,1.2); if (p.pos.distanceTo(_w) < 1.7 || (ctx.worldRef?.gravity?.aimPoint(p,.9,_u)??_u.copy(p.pos).setY(p.pos.y+.9)).distanceTo(_w) < 1.5) { m.setLit?.(true); this.next++; this.sfx('blip', { pitch: 1 + this.next * 0.1 }); } }
      if (this.next >= this.markers.length) this.pass(ctx);
    } else if (this.trial === 1) {
      this.windT -= dt; if (this.windT <= 0) { this.windT = 3; this.windN = (this.windN || 0) + 1; this.wind += ((this.windN * 7) % 3 === 1 ? -1 : 1) * Math.PI / 2; toast(ctx, 'The wind shifts!'); this.sfx('whoosh', { pitch: 0.6 }); const S = skyState(ctx); S.vanes?.set?.(this.props.vaneChannel || 'exam', ((this.wind * 180) / Math.PI) % 360); }
      if (p?.vel) { p.vel.x += Math.cos(this.wind) * 9 * dt; p.vel.z += Math.sin(this.wind) * 9 * dt; }
      for (const m of this.markers) if (!m.lit && p && (this.gravityFrame?.orbit?this.markerPoint(m,0).distanceTo(p.pos):Math.hypot(this.markerPoint(m,0).x-p.pos.x,_w.z-p.pos.z)) < 1.4) { m.setLit?.(true); this.sfx('blip'); }
      if (this.markers.length && this.markers.every((m) => m.lit)) this.pass(ctx);
    } else {
      // the deck tilts: a slow see-saw shove; he wades in with cleaves, gale fans and thunder rings
      if (p?.vel) { const tilt = Math.sin(this.t * 0.7) * 5; p.vel.x += tilt * dt; }
      const fast = this.hp <= this.maxHp / 2 ? 1.3 : 1; this.cd -= dt;
      if (this.state === 'trial') { this.turnToPlayer(4, dt); if (d > 3) this.flyTo(dt, p.pos.x, this.home.y, p.pos.z, this.speed * fast, 3); if (this.cd <= 0) this.setState(d < 3.4 ? 'cleave' : Math.random() < 0.5 ? 'gale' : 'thunder'); }
      else if (this.state === 'cleave') { this.turnToPlayer(5, dt); if (this.stateT > 0.6 && !this._c) { this._c = true; this.slash = 0.35; this.sfx('slash', { pitch: 0.6 }); this.strike(3.4, 0, 1, 3); } if (this.stateT > 1.2) { this._c = false; this.setState('trial'); this.cd = 1.5 / fast; } }
      else if (this.state === 'gale') { this.turnToPlayer(6, dt); if (this.stateT > 0.5 && !this._g) { this._g = true; this.slash = 0.3; const o = this.center().clone(); const base = this.aimAt(o).clone().setY(0).normalize(); for (const a of [-0.35, 0, 0.35]) this.shoot('cloud_gale_slash', o.clone(), base.clone().applyAxisAngle(_u.set(0, 1, 0), a)); this.sfx('whoosh', { pitch: 0.5 }); } if (this.stateT > 1.0) { this._g = false; this.setState('trial'); this.cd = 1.8 / fast; } }
      else if (this.state === 'thunder') { if (this.stateT > 0.5 && !this._t && p) { this._t = true; this.sfx('thunder'); spawnFx(ctx, p.pos.clone(), { kind: 'strike', delay: 0.9, r: 1.8, dmg: 1 }); } if (this.stateT > 1.5) { this._t = false; this.setState('trial'); this.cd = 2 / fast; } }
    }
  }
  onDeath(style, hit) { this.trial = 3; this.clear(); barHide(this.ctx); toast(this.ctx, `HEADMASTER: "Grades: ${[...this.grades, 'A'].join(', ')}. Congratulations, CAPTAIN. You have earned your wings."`); try { this.ctx.rules?.flags?.set?.('cloud:graduated', true); } catch (e) {} super.onDeath(style, hit); }
  animate(dt) { if (this.slash > 0) this.slash -= dt; if (this.armR) this.armR.rotation.x = this.slash > 0 ? -2.6 + (0.35 - this.slash) * 8 : -0.3 + Math.sin(this.t * 1.5) * 0.15; }
  dispose() { this.clear(); super.dispose?.(); }
}
export const nimbostratus = enemy('cloud_headmaster_nimbostratus', 'Headmaster Nimbostratus', 'MINI-BOSS final exam. A storm-giant examiner sets three graded trials in one arena: a GLIDE SLALOM through rings, a CROSSWIND beacon run in a shifting gale, then a DUEL ON THE TILTING DECK. Fail a trial (time out or fall) and you repeat only that one. He can only be hurt in the duel.', [3, 4.6, 3],
  { tags: ['boss', 'miniboss', 'academy', 'exam', 'storm', 'trials'], tier: 2, boss: true, max: 1,
    props: { hp: HP(9), arena: NUMP('Arena radius (m)', 10, 5, 30, 1, 'Where his rings and beacons go'), timeLimit: NUMP('Trial time (s)', 28, 10, 90, 1, 'Seconds for the slalom and crosswind trials'), fallDepth: NUMP('Fail depth (m)', 6, 2, 30, 1, 'Dropping this far below him fails the trial'), vaneChannel: { type: 'channel', label: 'Vane channel', default: 'exam', tip: 'Wind Vanes on this channel turn with his crosswind' }, loot: LOOT('goal_star') } },
  (part, kit) => {
    const F = CK(kit); const r = F.rigBase(4.4); const g = kit.group(); r.inner.add(g);
    const body = puff(kit, 2.6, 2.4, 2.2, F.m('storm')); body.position.y = 0.4; g.add(body);
    const robe = coneC(kit, 1.3, 2.4, F.m('navy'), 12); robe.position.y = 1.4; g.add(robe);
    const sash = kit.box(1.2, 0.18, 0.9, F.m('gold')); sash.position.y = 1.8; sash.rotation.z = 0.5; g.add(sash);
    const head = kit.group(); head.name = 'head'; head.position.y = 3.2; g.add(head);
    head.add(ball(kit, 0.6, F.m(0xdcc8b0))); const e = F.eyes('angry'); e.scale.setScalar(1.1); e.position.set(0, 0.1, 0.55); head.add(e);
    const beard = puff(kit, 1.1, 1.0, 0.7, F.m('cloudShade')); beard.position.set(0, -0.95, 0.2); head.add(beard);
    const cap = kit.box(1.4, 0.1, 1.4, F.m('dark')); cap.position.y = 0.62; cap.rotation.y = Math.PI / 4; head.add(cap); const capB = cylC(kit, 0.45, 0.5, 0.3, F.m('dark'), 10); capB.position.y = 0.48; head.add(capB);
    const tas = kit.box(0.05, 0.5, 0.05, F.m('gold')); tas.position.set(0.55, 0.4, 0.3); head.add(tas);
    for (const sx of [-1, 1]) { const a = kit.group(); a.name = sx > 0 ? 'armR' : 'armL'; a.position.set(sx * 1.1, 2.5, 0); g.add(a); const sl = cylC(kit, 0.22, 0.3, 1.2, F.m('navy'), 8); sl.position.y = -0.6; a.add(sl); const h = ball(kit, 0.22, F.m(0xdcc8b0)); h.position.y = -1.25; a.add(h); }
    const rod = cylC(kit, 0.05, 0.05, 2.2, F.m('copper'), 6); rod.position.set(0, -1.6, 0.4); rod.rotation.x = 1.2; g.getObjectByName('armR').add(rod);
    return r.root;
  }, Nimbostratus);

export const BOSSES2 = [petrel, petrelEnvelope, examMarker, nimbostratus];
