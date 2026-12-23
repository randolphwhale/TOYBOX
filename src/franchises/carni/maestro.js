import { strikeBtn } from '../../input/strike.js';
import {groundMark,arenaPath,pathHit,stroke} from '../../play/arena.js';
import {beginWave,wavePose} from '../../play/orbits.js';
// carni minibosses (Wave 4). Both are rhythm / memory fights, not damage races, so they test the two skills this world teaches:
// keeping time and reading a telegraph.
// MAESTRO METRONOME: a giant conductor-metronome in a ring of four gongs. His baton sweeps the floor every bar (jump it). Each bar
//   one gong lights: strike it (Attack or Interact next to it) ON THE DOWNBEAT. Four on-beat gongs in a row stun him: stomp or hit
//   him while he sways. Every phase he changes the LEVEL TEMPO (the whole course on the beat speeds up with him); a mistimed gong
//   resets the count.
// MADAME AUGURI, THE FORTUNE MACHINE: a fortune-teller booth automaton that deals her next attacks face-up as cards (left slam,
//   right slam, crystal orbs, brass hands, falling stars), then plays them in that order. After the hand her crystal ball opens:
//   hit it or stomp the booth roof. Later hands are longer and, at the end, shuffled while you watch.
import * as THREE from 'three';
import { Foe, enemy, HP } from './enemies.js';
import { num } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { K, C, ball, cylC, coneC, torusC, bulb, bulbRow, stripeCyl, stripeCone, circusDrum, windKey, awning, clownHead } from './models.js';
import { toast } from './windup.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const mod = (a, n) => ((a % n) + n) % n;
const smooth = (t) => t * t * (3 - 2 * t);
const bpmOf = (ctx) => ctx.beat?.bpm ?? ctx.music?.bpm ?? 120;
const setBpm = (ctx, b) => { try { if (ctx.beat?.setBpm) ctx.beat.setBpm(b); else ctx.music?.setBpm?.(b); } catch (e) {} };
const barShow = (ctx, e) => { try { ctx.bossBar?.show?.(e.bossName, e.hp, e.maxHp, { entity: e, color: '#c8283c', subtitle: e.bossSubtitle, phases: e.bossPhases }); } catch (er) {} };
const barUpd = (ctx, e) => { try { ctx.bossBar?.update?.(Math.max(0, e.hp), e.maxHp); } catch (er) {} };
const barHide = (ctx) => { try { ctx.bossBar?.hide?.(); } catch (e) {} };

// ================================================================ MAESTRO METRONOME
const TEMPI = [{ bpm: 96, name: 'Andante' }, { bpm: 132, name: 'Allegro' }, { bpm: 168, name: 'Presto' }];
class Maestro extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 4.4, hp: 6, speed: 0, stompable: false, heavy: true, contactDamage: 1, loot: 'carni_golden_ticket', gravity: 0 });
    this.isBoss = true; this.tough = true; this.alwaysActive = true; this.noPhysics = true;
    this.arena = Math.max(6, num(this.props.arena, 10)); this.need = Math.max(2, Math.round(num(this.props.gongs, 4)));
    this.bossName = 'Maestro Metronome'; this.bossSubtitle = 'Strike the lit gong on the downbeat'; this.bossPhases = [0.66, 0.33];
    this.setState('dormant'); this.rung = 0; this.stunT = 0; this.phase = 0; this.gongs = []; this.batonA = 0; this.lastBar = -1; this.ringR = -1;
  }
  get beatPos() { const b = this.ctx.beat; return b?.beatsAt ? b.beatsAt() : ((this.ctx.time || 0) * bpmOf(this.ctx)) / 60; }
  get sig() { return this.ctx.beat?.sig ?? 4; }
  build() {
    const kit = this.ctx.kit; if (!kit) return; const F = K(kit);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4, g = kit.group(); g.position.set(this.pos.x + Math.sin(a) * this.arena * 0.78, this.pos.y, this.pos.z + Math.cos(a) * this.arena * 0.78); g.rotation.y = a + Math.PI;
      for (const sx of [-1, 1]) { const p = kit.cyl(0.07, 0.07, 2.4, F.m('brass'), 8); p.position.x = sx * 0.8; g.add(p); }
      const bar = cylC(kit, 0.06, 0.06, 1.7, F.m('brass'), 8); bar.rotation.z = Math.PI / 2; bar.position.y = 2.35; g.add(bar);
      const disc = named(cylC(kit, 0.7, 0.7, 0.08, F.m('gold'), 28), 'disc'); disc.rotation.x = Math.PI / 2; disc.position.y = 1.5; g.add(disc);
      const boss = cylC(kit, 0.22, 0.22, 0.12, F.m('brassDark'), 16); boss.rotation.x = Math.PI / 2; boss.position.y = 1.5; g.add(boss);
      const lamp = named(bulb(kit, 0.16, 'crimson'), 'lamp'); lamp.position.y = 2.6; g.add(lamp);
      const mat = disc.material.clone(); disc.material = mat;
      this.gongs.push({ angle:a, obj: this.addFx(g), disc, mat, lamp, pos: g.position.clone(), shake: 0 });
    }
    const baton = kit.group(); baton.position.copy(this.pos).setY(this.pos.y + 0.45);
    const stick = kit.box(this.arena - 1.2, 0.14, 0.14, F.m('white')); stick.geometry.translate((this.arena - 1.2) / 2 + 1.2, -0.07, 0); baton.add(stick);
    const tip = ball(kit, 0.2, F.m('crimson'), undefined, 10); tip.position.set(this.arena, 0, 0); baton.add(tip);
    for (let i = 2; i < this.arena; i += 1.5) { const b = bulb(kit, 0.06, 'bulb'); b.position.set(i, 0.1, 0); baton.add(b); }
    this.baton = this.addFx(baton);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 48), kit.mat(C.bulb, { emissive: C.bulb, emissiveIntensity: 1.3, transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.visible = false; this.ring = this.addFx(ring);
  }
  immune() { return this.state !== 'stunned'; }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'stunned') { this.sfx('clang', { pitch: 0.9 }); this.fx('sparkle', this.center(), { count: 6, color: C.bulb }); return false; }
    const ok = super.onHit({ ...hit, damage: Math.min(2, hit?.damage ?? 1) }, ctx); if (ok) { barUpd(ctx, this); this.checkPhase(); } return ok;
  }
  onStomp(player, ctx) { if (this.state === 'stunned') { this.bouncePlayer(13); this.onHit({ kind: 'pound', damage: 2, from: player }, ctx); } else { this.hurtPlayer(1, 1.4); } }
  checkPhase() { const f = this.hp / this.maxHp, ph = f <= 0.34 ? 2 : f <= 0.67 ? 1 : 0; if (ph !== this.phase && this.hp > 0) { this.phase = ph; this.setTempo(); this.setState('fight'); this.rung = 0; this.stunT = 0; } }
  setTempo() { const t = TEMPI[this.phase]; setBpm(this.ctx, t.bpm); toast(this.ctx, `Maestro Metronome: "${t.name}!" (${t.bpm} beats a minute: the whole carnival follows)`); this.sfx('whistle', { pitch: 0.7 + this.phase * 0.2 }); this.shake(0.3, 300); try { this.ctx.events?.emit?.('bossPhase', { entity: this, phase: this.phase + 1 }); this.ctx.rules?.fire?.('onBossPhase', { n: this.phase + 1, entity: this, group: this.bossName }); } catch (e) {} }
  think(dt, ctx) {
    if (!this._built) { this._built = true; this.build(); this.bpm0 = bpmOf(ctx); }
    const frame=this.gravityFrame;
    for(const g of this.gongs){
      const a=g.angle+this.homeYaw,r=this.arena*.78;
      const mark=groundMark(this,_w.set(this.pos.x+r*Math.sin(a),this.pos.y,this.pos.z+r*Math.cos(a)));
      g.pos.copy(mark.local);g.obj.position.copy(mark.pos);
      g.obj.quaternion.copy(mark.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),a+Math.PI));
      if(frame)g.obj.quaternion.premultiply(frame.q);
    }
    const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : Infinity;
    if (this.state === 'dormant') { if (d < this.arena + 2) { this.setState('fight'); barShow(ctx, this); this.setTempo(); this.entryBeat=this.beatPos+this.sig; toast(ctx, `Jump the baton. Follow the blue lights. Use Interact or Attack on gold! Ring ${this.need} gongs to stun him.`); } this.batonA += dt * 0.3; this.pose(); return; }
    const B = this.beatPos, sig = this.sig, bar = Math.floor(B / sig), inBar = B - bar * sig;
    if (this.state === 'stunned') { this.stunT -= dt; this.contactDamage = 0; this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.12; if (this.stunT <= 0) { this.setState('fight'); this.rung = 0; this.rig.spin.rotation.z = 0; toast(ctx, 'The Maestro picks up his baton again!'); } this.pose(); this.lightGongs(-1, 0); return; }
    this.contactDamage = 1;
    // baton: one sweep per bar (half a bar in the last phase), back and forth across 300 degrees
    const sweepBars = this.phase === 2 ? 0.5 : 1, u = (B / (sig * sweepBars)), k = mod(u, 2), s = k < 1 ? smooth(k) : 1 - smooth(k - 1);
    this.batonA = -2.6 + s * 5.2 + this.homeYaw; this.countingIn=B<this.entryBeat; if(!this.countingIn)this.batonCheck(p);
    // note rings on beat 3 from phase 2
    if (this.phase >= 1) { const nb = Math.floor(B); if (nb !== this._nb) { this._nb = nb; if (mod(nb, sig) === 2) { this.ringR = 0; this.pulse={r:1};beginWave(this,this.pulse);this._ringHit = false; this.sfx('ui', { pitch: 1.5, volume: 0.6 }); } } }
    if(this.pulse?.orbit&&this.ringR>=0){
      this.ringR+=dt*9;this.pulse.r=1+this.ringR;
      const front=wavePose(this,this.pulse,p);
      if(front.hits&&!this._ringHit){this._ringHit=true;this.hurtPlayer(1,1.2)}
      if(front.points){
        const points=front.points;points.push(points[0]);
        stroke(this,'pulseMesh',points,this.ring.material,.075);
        this.ring.visible=false;
      }else{
        this.ring.visible=true;
        this.ring.position.copy(front.pos);this.ring.scale.setScalar(front.radius);
        this.ring.quaternion.copy(front.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2));
      }
      this.ring.material.opacity=.85*(1-.6*this.ringR/this.arena);
      if(front.done||this.ringR>this.arena){this.ringR=-1;this.ring.visible=false;if(this.pulseMesh)this.pulseMesh.visible=false}
    }else{
    if (this.ringR >= 0) { this.ringR += dt * 9; if (p && !this._ringHit && Math.abs(d - this.ringR - 1) < 0.45 && p.pos.y - this.pos.y < 0.7) { this._ringHit = true; this.hurtPlayer(1, 1.2); } if (this.ringR > this.arena) this.ringR = -1; }
    if (this.ring) { this.ring.visible = this.ringR >= 0; if (this.ringR >= 0) { this.ring.scale.setScalar(this.ringR + 1); this.ring.position.copy(this.pos).setY(this.pos.y + 0.3); this.ring.material.opacity = 0.8 * (1 - this.ringR / this.arena); } }
    if(this.ring?.visible){
      this.ring.rotation.set(Math.PI/2,0,0);
      if(frame){this.ring.position.applyQuaternion(frame.q);this.ring.quaternion.premultiply(frame.q)}
    }
    }
    // the lit gong and the downbeat window
    const cueBar = inBar > sig - 0.2 ? bar + 1 : bar;
    const lit = mod(cueBar, 4), win = inBar < 0.4 || inBar > sig - 0.2;
    if (cueBar !== this.lastBar) { this.lastBar = cueBar; this._struck = false; this.sfx('ui', { pitch: 0.75, volume: 0.5 }); }
    const next=(lit+1)%4;
    this.lightGongs(lit,win&&!this._struck?1:.25);
    const guide=this.gongs[next];
    if(guide&&(!win||this._struck)){
      guide.mat.emissive.setHex(0x32baff);
      guide.mat.emissiveIntensity=.4+.8*(inBar/sig);
      guide.lamp.visible=true;
      guide.lamp.scale.setScalar(1+inBar/sig*.65);
    }
    if (p) for (let i = 0; i < 4; i++) {
      const g = this.gongs[i]; if (!g) continue; const gd = p.pos.distanceTo(g.pos);
      const press = strikeBtn(ctx.input)?.pressed || ctx.input?.action?.pressed;
      if (gd < 2.0 && press && (this._pressCd || 0) <= ctx.time) { this._pressCd = ctx.time + 0.25; this.strike(i, i === lit && win && !this._struck); }
    }
    this.pose();
  }
  strike(i, good) {
    const g = this.gongs[i]; g.shake = 1;
    if (good) { this._struck = true; this.rung++; this.sfx('bell', { pitch: 0.8 + this.rung * 0.12 }); this.fx('ring', _v.copy(g.pos).setY(g.pos.y + 1.5), { size: 2, color: C.bulb }); toast(this.ctx, `Gong ${this.rung} of ${this.need}!`);
      if (this.rung >= this.need) { this.ringR=-1;if(this.ring)this.ring.visible=false;if(this.pulseMesh)this.pulseMesh.visible=false;this.setState('stunned'); this.stunT = 6; this.rung = 0; this.sfx('cheer'); this.fx('star', this.center(), { count: 14 }); toast(this.ctx, 'The Maestro is dizzy: stomp him or hit him now!'); try { this.ctx.combat?.defenceOf?.(this) && (this.ctx.combat.defenceOf(this).stunT = 6); } catch (e) {} } }
    else { this.rung = 0; this.sfx('clang', { pitch: 0.5 }); this.fx('smoke', _v.copy(g.pos).setY(g.pos.y + 1.5), { count: 4 }); toast(this.ctx, 'Off the beat! The count starts again.'); }
  }
  lightGongs(lit, k) { for (let i = 0; i < this.gongs.length; i++) { const g = this.gongs[i]; const on = i === lit; g.mat.emissive?.setHex(on ? C.bulb : 0x000000); if (g.mat.emissiveIntensity !== undefined) g.mat.emissiveIntensity = on ? 0.4 + 0.9 * k : 0; g.lamp.visible = on;g.lamp.scale.setScalar(1); g.shake = Math.max(0, g.shake - 0.05); g.disc.rotation.z = Math.sin(this.t * 40) * 0.15 * g.shake; } }
  batonCheck(p) {
    if(this.gravityFrame?.orbit){
      this.sweepPath=arenaPath(this,this.batonA+Math.PI/2,.4,this.arena);
      if(p?.pos&&pathHit(this.sweepPath,p.pos,.62,1)&&(this._batCd||0)<=this.ctx.time){
        this._batCd=this.ctx.time+.9;this.hurtPlayer(1,1.3)
      }
      return;
    }
    if (!p?.pos) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, a = this.batonA; const ux = Math.cos(a), uz = -Math.sin(a);
    const along = dx * ux + dz * uz, perp = Math.abs(-dx * uz + dz * ux);
    if (along > 1.0 && along < this.arena + 0.3 && perp < 0.5 && p.pos.y - this.pos.y < 0.8 && (this._batCd || 0) <= this.ctx.time) { this._batCd = this.ctx.time + 0.9; this.hurtPlayer(1, 1.3); }
  }
  pose(){
    if(!this.baton)return;
    const f=this.gravityFrame,live=this.state==='fight'&&!this.countingIn;
    this.baton.visible=live;
    if(this.rodMesh)this.rodMesh.visible=false;
    if(!live)return;
    const [rod,tip,...bulbs]=this.baton.children;
    rod.visible=!f?.orbit;
    if(f?.orbit&&this.sweepPath){
      this.baton.position.set(0,0,0);this.baton.quaternion.identity();
      const path=this.sweepPath;
      stroke(this,'rodMesh',path,rod.material,.085,f,1.15);
      tip.position.copy(path.at(-1)).applyQuaternion(f.q);
      for(const [j,b]of bulbs.entries()){
        const t=(2+1.5*j)/this.arena*(path.length-1),k=Math.floor(t);
        b.position.copy(path[k]).lerp(path[k+1]||path[k],t-k).applyQuaternion(f.q);
      }
    }else{
      tip.position.set(this.arena,0,0);bulbs.forEach((b,j)=>b.position.set(2+1.5*j,.1,0));
      this.baton.rotation.set(0,this.batonA,0);this.baton.position.copy(this.pos);this.baton.position.y+=.45;
      if(f){this.baton.position.applyQuaternion(f.q);this.baton.quaternion.premultiply(f.q)}
    }
  }
  animate() { const r = this.rig; if (!this._pend) this._pend = r.root.getObjectByName('pendulum'); if (this._pend) { const B = this.beatPos; this._pend.rotation.z = this.state === 'stunned' ? Math.sin(this.t * 2) * 0.1 : Math.sin(B * Math.PI) * 0.5; } }
  dispose(){this.rodMesh?.dispose();this.pulseMesh?.dispose();super.dispose()}
  onDeath(style, hit) { setBpm(this.ctx, this.bpm0 || 120); barHide(this.ctx); toast(this.ctx, 'Maestro Metronome takes a bow! The tempo returns to normal.'); super.onDeath(style, hit); try { spawnPart(this.ctx, 'goal_star', _v.set(this.pos.x, this.pos.y + 1.5, this.pos.z), 0, {}); } catch (e) {} }
}
function maestroMesh(kit) {
  const F = K(kit); const r = F.rigBase(4.4), I = r.inner;
  const base = circusDrum(kit, 1.3, 0.4, 'teal', 'bulb'); I.add(base);
  const body = kit.mesh(new THREE.CylinderGeometry(0.45, 1.05, 3.2, 4, 1).rotateY(Math.PI / 4).translate(0, 1.6 + 0.37, 0), F.m('wood')); I.add(body);
  const face = kit.mesh(new THREE.PlaneGeometry(1.0, 2.2).translate(0, 1.6, 0), F.m('cream')); face.position.set(0, 0.25, 0.6); face.rotation.x = -0.132; I.add(face);
  const pend = named(kit.group(), 'pendulum'); pend.position.set(0, 0.9, 0.62); I.add(pend);
  const rod = cylC(kit, 0.04, 0.04, 2.2, F.m('brass'), 8); rod.position.y = 1.1; pend.add(rod);
  const wt = kit.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 6).rotateX(Math.PI / 2), F.m('gold')); wt.position.y = 1.5; pend.add(wt);
  const top = coneC(kit, 0.5, 0.7, F.m('brass'), 4); top.rotation.y = Math.PI / 4; top.position.y = 3.95; I.add(top);
  const head = clownHead(kit, 0.42, { hat: 'top', hair: 'ink', face: 'cream' }); head.position.set(0, 3.55, 0.15); I.add(head);
  for (const sx of [-1, 1]) { const tache = ball(kit, 0.14, F.m('ink'), undefined, 10); tache.scale.set(1.6, 0.5, 0.6); tache.position.set(sx * 0.18, 3.78, 0.55); I.add(tache); }
  for (const sx of [-1, 1]) { const arm = cylC(kit, 0.1, 0.1, 1.2, F.m('ink'), 8); arm.position.set(sx * 0.85, 2.7, 0.2); arm.rotation.z = sx * 0.9; I.add(arm); const glove = ball(kit, 0.18, F.m('white'), undefined, 10); glove.position.set(sx * 1.35, 2.35, 0.25); I.add(glove); }
  const key = windKey(kit, 1.4); key.rotation.y = Math.PI; key.position.set(0, 2.2, -0.75); I.add(key);
  const bulbs = bulbRow(kit, 1.6, 7, 'bulb', 'crimson', 0.07); bulbs.position.set(0, 0.45, 1.36); I.add(bulbs);
  return r.root;
}
export const maestroMetronome = enemy('carni_maestro_metronome', 'Maestro Metronome', 'MINI-BOSS: a giant conductor-metronome in a ring of four gongs. Jump his floor baton; strike the LIT gong exactly on the downbeat, four in a row, to stun him, then stomp. Each phase he changes the WHOLE LEVEL tempo (Andante, Allegro, Presto): every beat-timed hazard follows.', [3, 4.6, 3],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'rhythm', 'metronome', 'gong', 'tempo', 'conductor'],
    props: { hp: HP(6), arena: { type: 'number', label: 'Arena radius (m)', default: 10, min: 6, max: 24, step: 0.5, tip: 'Gongs stand at 3/4 of it; the baton reaches the edge' }, gongs: { type: 'number', label: 'Gongs to stun', default: 4, min: 2, max: 8, step: 1 } } },
  (part, kit) => maestroMesh(kit), Maestro);

// ================================================================ MADAME AUGURI, THE FORTUNE MACHINE
const CARDS = { left: { c: 'crimson', label: 'Left slam' }, right: { c: 'teal', label: 'Right slam' }, orbs: { c: 'purple', label: 'Crystal orbs' }, hands: { c: 'brass', label: 'Brass hands' }, stars: { c: 'bulb', label: 'Falling stars' } };
const CARD_IDS = Object.keys(CARDS);
class Auguri extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 3.2, hp: 6, speed: 0, stompable: false, heavy: true, contactDamage: 0, loot: 'carni_golden_ticket', gravity: 0 });
    this.isBoss = true; this.tough = true; this.alwaysActive = true; this.noPhysics = true;
    this.arena = Math.max(6, num(this.props.arena, 11)); this.bossName = 'Madame Auguri'; this.bossSubtitle = 'The Fortune Machine shows her hand: read it'; this.bossPhases = [0.5];
    this.setState('dormant'); this.hand = []; this.cardObjs = []; this.orbs = []; this.marks = []; this.round = 0; this.seed = 7;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; } // deterministic per fight
  build() {
    const kit = this.ctx.kit; if (!kit) return; const F = K(kit);
    for (let i = 0; i < 5; i++) {
      const card = kit.group(); const back = F.panel(0.9, 1.3, 0.06, 'cream', 0.05); back.position.y = -0.65; card.add(back);
      const face = named(kit.box(0.74, 1.1, 0.02, F.m('crimson')), 'face'); face.position.set(0, -0.55, 0.035); card.add(face);
      const icons = named(kit.group(), 'icons'); icons.position.set(0, 0, 0.06); card.add(icons);
      for (const id of CARD_IDS) { const ic = named(this.icon(kit, id), id); ic.visible = false; icons.add(ic); }
      const backside = named(kit.box(0.74, 1.1, 0.02, F.m('midnight')), 'back'); backside.position.set(0, -0.55, -0.035); card.add(backside);
      card.visible = false; this.cardObjs.push(this.addFx(card));
    }
    for (let i = 0; i < 6; i++) { const o = ball(kit, 0.32, F.g('purple', 1.1), undefined, 12); o.visible = false; this.orbs.push({ obj: this.addFx(o), on: false }); }
    for (let i = 0; i < 2; i++) { const h = kit.group(); const palm = F.panel(1.4, 0.4, 1.6, 'brass', 0.15); h.add(palm); for (let f = 0; f < 4; f++) { const fg = F.panel(0.26, 0.3, 0.9, 'brass', 0.08); fg.position.set(-0.5 + f * 0.33, 0.05, 1.1); h.add(fg); } const cuff = cylC(kit, 0.5, 0.5, 0.5, F.m('crimson'), 14); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0.2, -1); h.add(cuff); h.visible = false; this.hands = this.hands || []; this.hands.push(this.addFx(h)); }
    const half = new THREE.Mesh(new THREE.CircleGeometry(this.arena, 32, 0, Math.PI).rotateX(-Math.PI / 2), kit.mat(C.crimson, { transparent: true, opacity: 0.3, depthWrite: false, emissive: C.crimson, emissiveIntensity: 0.5 })); half.visible = false; half.renderOrder = 2; this.half = this.addFx(half);
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24).rotateX(-Math.PI / 2), kit.mat(C.bulb, { transparent: true, opacity: 0.6, depthWrite: false, emissive: C.bulb, emissiveIntensity: 0.6 })); m.visible = false; m.renderOrder = 2; this.marks.push(this.addFx(m)); }
    for (let i = 0; i < 10; i++) { const s = kit.star(0.45, 0.2, F.g('bulb', 1)); s.visible = false; (this.starObjs = this.starObjs || []).push(this.addFx(s)); }
  }
  icon(kit, id) {
    const F = K(kit); const g = kit.group(); g.position.y = -0.6;
    if (id === 'left' || id === 'right') { const s = id === 'left' ? -1 : 1; const shaft = kit.box(0.4, 0.12, 0.02, F.m('white')); shaft.position.x = -s * 0.05; g.add(shaft); const head = coneC(kit, 0.18, 0.25, F.m('white'), 3); head.rotation.z = -s * Math.PI / 2; head.position.x = s * 0.22; g.add(head); }
    else if (id === 'orbs') { for (const [x, y] of [[-0.18, -0.1], [0.18, -0.1], [0, 0.18]]) { const b = ball(kit, 0.11, F.m('white'), undefined, 8); b.position.set(x, y, 0); g.add(b); } }
    else if (id === 'hands') { for (const sx of [-1, 1]) { const h = kit.box(0.18, 0.3, 0.02, F.m('white')); h.position.set(sx * 0.14, -0.05, 0); g.add(h); } }
    else { const s = kit.star(0.22, 0.03, F.m('white')); s.position.y = -0.2; g.add(s); }
    return g;
  }
  immune() { return this.state !== 'open'; }
  onHit(hit, ctx = this.ctx) { if (this.state !== 'open') { this.sfx('clang', { pitch: 1.4 }); return false; } if ((this._openDmg || 0) >= 3) return false; const dmg = Math.min(2, hit?.damage ?? 1, 3 - (this._openDmg || 0)); const ok = super.onHit({ ...hit, damage: dmg }, ctx); if (ok) { this._openDmg = (this._openDmg || 0) + dmg; barUpd(ctx, this); this.sfx('bell', { pitch: 1.6 }); if (this._openDmg >= 3 && this.hp > 0) { this.glass(0); this.setState('recover'); } } return ok; }
  onStomp(player, ctx) { this.bouncePlayer(12); if (this.state === 'open') this.onHit({ kind: 'pound', damage: 2, from: player }, ctx); }
  deal() {
    this.round++; const n = this.hp / this.maxHp <= 0.5 ? 4 : 3; this.hand = [];
    let prev = ''; for (let i = 0; i < n; i++) { let id; do id = CARD_IDS[Math.floor(this.rnd() * CARD_IDS.length)]; while (id === prev); prev = id; this.hand.push(id); }
    this.shuffle = this.hp / this.maxHp <= 0.34; this.setState('deal'); this.sfx('ui', { pitch: 1.2 });
  }
  cardPos(i, n, out) { const a = this.homeYaw, w = 1.15, x = (i - (n - 1) / 2) * w; return out.set(this.pos.x + Math.cos(a) * x + Math.sin(a) * 0.6, this.pos.y + 4.6, this.pos.z - Math.sin(a) * x + Math.cos(a) * 0.6); }
  showCards(t) {
    const n = this.hand.length;
    for (let i = 0; i < this.cardObjs.length; i++) {
      const c = this.cardObjs[i]; if (i >= n || this.hand[i] == null) { c.visible = false; continue; }
      c.visible = true; let slot = i;
      if (this.state === 'deal' && this.shuffle && t > 1.6) { const k = Math.min(1, (t - 1.6) / 0.8); if (i === 0) slot = smooth(k) * (n - 1); else if (i === n - 1) slot = (n - 1) * (1 - smooth(k)); }
      this.cardPos(slot, n, c.position); c.position.y += Math.sin(this.t * 2 + i) * 0.05 + (this.state === 'deal' && t < i * 0.35 ? 3 : 0); c.rotation.y = this.homeYaw;
      const faceUp = !(this.state === 'deal' && this.shuffle && t > 1.4 && t < 2.6);
      c.rotation.y += faceUp ? 0 : Math.PI;
      const icons = c.getObjectByName('icons'); for (const ic of icons.children) ic.visible = ic.name === this.hand[i];
      const face = c.getObjectByName('face'); const col = K(this.ctx.kit).m(CARDS[this.hand[i]].c); if (face.material !== col) face.material = col;
      const play = this.state === 'play' && i === this.cur; c.scale.setScalar(play ? 1.25 + Math.sin(this.t * 10) * 0.05 : 1);
    }
  }
  think(dt, ctx) {
    if (!this._built) { this._built = true; this.build(); }
    const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : Infinity;
    if (this.state === 'dormant') { if (d < this.arena) { barShow(ctx, this); toast(ctx, 'Madame Auguri deals her fortune: the cards show her next attacks, in order. Watch the hand!'); this.deal(); } return; }
    if (this.state === 'deal') { const t = this.stateT; this.showCards(t); if (t > (this.shuffle ? 3.2 : 0.4 + this.hand.length * 0.6)) { if (this.shuffle && this.hand.length > 1) { const n = this.hand.length; [this.hand[0], this.hand[n - 1]] = [this.hand[n - 1], this.hand[0]]; } this.cur = 0; this.setState('play'); this.act = null; } }
    else if (this.state === 'play') {
      this.showCards(0);
      if (!this.act) { const id = this.hand[this.cur]; if (id == null) { this.setState('open'); this._openDmg = 0; this.sfx('spring', { pitch: 1.2 }); toast(ctx, 'Her crystal ball is open: hit it, or stomp the booth roof!'); for (const c of this.cardObjs) c.visible = false; } else this.act = this.start(id, p); }
      else if (this.stepAct(this.act, dt, p)) { this.hand[this.cur] = null; this.cur++; this.act = null; }
    } else if (this.state === 'open') { this.glass(1); if (this.stateT > 4) { this.glass(0); this.deal(); } }
    else if (this.state === 'recover') { if (this.stateT > 1.2) this.deal(); }
    this.updOrbs(dt, p);
  }
  glass(k) { const g = this._gl || (this._gl = this.rig.root.getObjectByName('glass')); if (g) g.position.y = 2.3 + k * 1.0; const b = this._ball || (this._ball = this.rig.root.getObjectByName('ball')); if (b) b.scale.setScalar(1 + k * 0.25 * (1 + Math.sin(this.t * 8) * 0.2)); }
  start(id, p) {
    const a = { id, t: 0 }; this.sfx('whoosh', { pitch: 1.4 });
    if (id === 'left' || id === 'right') { const s = id === 'left' ? 1 : -1; a.yaw = this.homeYaw + (s * Math.PI) / 2; if (this.half) { this.half.visible = true; this.half.position.copy(this.pos).setY(this.pos.y + 0.05); this.half.rotation.y = a.yaw - Math.PI / 2; } }
    if (id === 'hands' && p) { a.targets = [p.pos.clone(), p.pos.clone().add(_v.set(Math.sin(p.yaw || 0) * 3, 0, Math.cos(p.yaw || 0) * 3))]; a.targets.forEach((tp, i) => { const m = this.marks[i]; if (m) { m.visible = true; m.position.copy(tp).setY(tp.y + 0.05); m.scale.setScalar(1.4); } }); }
    if (id === 'stars') { a.targets = []; const off = this.rnd() * TAU; for (let i = 0; i < 8; i++) { const ang = off + (i / 8) * TAU, rr = this.arena * (0.35 + 0.45 * ((i * 0.618) % 1)); a.targets.push(new THREE.Vector3(this.pos.x + Math.sin(ang) * rr, this.pos.y, this.pos.z + Math.cos(ang) * rr)); } a.targets.forEach((tp, i) => { const m = this.marks[i]; if (m) { m.visible = true; m.position.copy(tp).setY(tp.y + 0.05); m.scale.setScalar(1); } }); }
    return a;
  }
  stepAct(a, dt, p) {
    a.t += dt; const ctx = this.ctx;
    if (a.id === 'left' || a.id === 'right') {
      if (this.half) this.half.material.opacity = 0.2 + 0.25 * Math.abs(Math.sin(a.t * 12));
      if (a.t > 1.1 && !a.done) { a.done = true; this.shake(0.4, 300); this.sfx('pound', { pitch: 0.7 }); this.fx('dust', _v.copy(this.pos).add(_w.set(Math.sin(a.yaw) * 5, 0.2, Math.cos(a.yaw) * 5)), { count: 30, speed: 6 });
        if (p?.pos) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const side = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw); if (side > 0 && Math.hypot(dx, dz) < this.arena && p.pos.y - this.pos.y < 0.8) this.hurtPlayer(1, 1.3); } }
      if (a.t > 1.4) { if (this.half) this.half.visible = false; return true; } return false;
    }
    if (a.id === 'orbs') {
      if (a.t > 0.5 && !a.done && p?.pos) { a.done = true; const base = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); for (let i = 0; i < 5; i++) { const o = this.orbs[i]; if (!o) continue; const y = base + (i - 2) * 0.28; o.on = true; o.t = 0; o.dir = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)); o.obj.visible = true; o.obj.position.copy(this.pos).setY(this.pos.y + 1.6).addScaledVector(o.dir, 1.6); } this.sfx('magic', { pitch: 1.2 }); }
      return a.t > 2.2;
    }
    if (a.id === 'hands') {
      const tgts = a.targets || []; const k = Math.max(0, Math.min(1, (a.t - 0.9) / 0.15));
      tgts.forEach((tp, i) => { const h = this.hands?.[i]; if (!h) return; h.visible = a.t < 1.6; h.position.set(tp.x, tp.y + 4 - 3.8 * k + (a.t < 0.9 ? Math.sin(a.t * 10) * 0.1 : 0), tp.z); h.rotation.y = this.homeYaw; });
      if (k >= 1 && !a.done) { a.done = true; this.shake(0.35, 250); this.sfx('pound', { pitch: 1.0 }); for (const tp of tgts) { this.fx('dust', tp, { count: 14 }); if (p?.pos && Math.hypot(p.pos.x - tp.x, p.pos.z - tp.z) < 1.3 && p.pos.y - tp.y < 1.2) this.hurtPlayer(1, 1.2); } }
      if (a.t > 1.6) { this.marks.forEach((m) => (m.visible = false)); return true; } return false;
    }
    // stars: fall onto the marked spots in two waves
    const tg = a.targets || [];
    tg.forEach((tp, i) => { const t0 = 0.8 + (i % 2) * 0.6, k = (a.t - t0) / 0.5, s = this.starObjs?.[i]; if (s) { s.visible = k > -1 && k < 1; s.position.set(tp.x, tp.y + Math.max(0, 8 * (1 - k)), tp.z); s.rotation.y = a.t * 6; }
      if (k >= 1 && !a['h' + i]) { a['h' + i] = true; if (this.marks[i]) this.marks[i].visible = false; this.fx('sparkle', tp, { count: 10, color: C.bulb }); if (p?.pos && Math.hypot(p.pos.x - tp.x, p.pos.z - tp.z) < 1.1 && p.pos.y - tp.y < 1.2) this.hurtPlayer(1, 1); } });
    void ctx; if (a.t > 2.0) { this.starObjs?.forEach((s) => (s.visible = false)); return true; } return false;
  }
  updOrbs(dt, p) {
    for (const o of this.orbs) { if (!o.on) continue; o.t += dt; o.obj.position.addScaledVector(o.dir, 7 * dt); if (p?.pos && o.obj.position.distanceTo(_v.copy(p.pos).setY(p.pos.y + 0.9)) < 0.75) { o.on = false; o.obj.visible = false; this.hurtPlayer(1, 1); } if (o.t > 3) { o.on = false; o.obj.visible = false; } }
  }
  animate() { const r = this.rig; const arm = this._arm || (this._arm = r.root.getObjectByName('arm')); if (arm) arm.rotation.x = this.state === 'deal' ? -0.6 + Math.sin(this.t * 8) * 0.3 : this.state === 'play' ? -1.2 : -0.2; }
  onDeath(style, hit) { barHide(this.ctx); for (const c of this.cardObjs) c.visible = false; toast(this.ctx, 'Madame Auguri: "I foresaw this..." The booth winds down.'); super.onDeath(style, hit); try { spawnPart(this.ctx, 'goal_star', _v.set(this.pos.x, this.pos.y + 1.5, this.pos.z + 3), 0, {}); } catch (e) {} }
}
function auguriMesh(kit) {
  const F = K(kit); const r = F.rigBase(3.2), I = r.inner;
  const cab = F.panel(2.4, 2.3, 1.6, 'crimson', 0.1); I.add(cab);
  for (const sx of [-1, 1]) { const p = cylC(kit, 0.1, 0.1, 3.6, F.m('brass'), 10); p.position.set(sx * 1.15, 1.8, 0.75); I.add(p); }
  const panel = F.panel(1.8, 1.2, 0.05, 'midnight', 0.03); panel.position.set(0, 0.5, 0.8); I.add(panel);
  const st = kit.star(0.35, 0.05, F.m('bulb')); st.position.set(0, 0.85, 0.84); I.add(st);
  const table = cylC(kit, 0.9, 0.9, 0.1, F.m('purple'), 20); table.position.y = 2.35; I.add(table);
  const ball2 = named(ball(kit, 0.32, F.g('purple', 0.9), undefined, 16), 'ball'); ball2.position.set(0, 2.72, 0.35); I.add(ball2);
  const bust = ball(kit, 0.5, F.m('teal'), undefined, 14); bust.scale.set(1, 0.9, 0.8); bust.position.set(0, 2.8, -0.25); I.add(bust);
  const head = clownHead(kit, 0.36, { hair: 'purple', nose: 'pink', face: 'cream' }); head.position.set(0, 3.15, -0.2); I.add(head);
  const scarf = stripeCone(kit, 0.5, 0.6, 8, 'purple', 'bulb'); scarf.position.set(0, 3.75, -0.25); I.add(scarf);
  const arm = named(kit.group(), 'arm'); arm.position.set(0.45, 2.95, 0); const am = cylC(kit, 0.08, 0.08, 0.7, F.m('teal'), 8); am.position.set(0, -0.1, 0.3); am.rotation.x = Math.PI / 2; arm.add(am); I.add(arm);
  const glass = named(kit.group(), 'glass'); glass.position.y = 2.3; I.add(glass);
  const gb = kit.mesh(new THREE.BoxGeometry(2.3, 1.6, 1.5).translate(0, 0.8, 0), kit.mat(0xbfe8ff, { transparent: true, opacity: 0.25, depthWrite: false })); glass.add(gb);
  const roofG = kit.group(); roofG.position.y = 4.0; I.add(roofG); const aw = awning(kit, 2.6, 1.0, 'purple', 'bulb'); aw.position.z = 0.0; roofG.add(aw);
  const roof = F.panel(2.6, 0.2, 1.8, 'brass', 0.05); roofG.add(roof);
  const sign = bulbRow(kit, 2.2, 9, 'bulb', 'crimson', 0.07); sign.position.set(0, 0.35, 0.9); roofG.add(sign);
  return r.root;
}
export const madameAuguri = enemy('carni_madame_auguri', 'Madame Auguri', 'MINI-BOSS: the Fortune Machine. She deals her next attacks face-up as cards (left slam, right slam, crystal orbs, brass hands, falling stars) and plays them in that order. Read the hand, survive it, then hit her opened crystal ball (or stomp the booth roof). Late hands are longer and shuffled while you watch.', [2.6, 4.4, 1.8],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'fortune', 'cards', 'memory', 'telegraph', 'booth'],
    props: { hp: HP(6), arena: { type: 'number', label: 'Arena radius (m)', default: 11, min: 6, max: 24, step: 0.5, tip: 'She wakes when you step inside; slams cover this radius' } } },
  (part, kit) => auguriMesh(kit), Auguri);

export const MINIBOSSES = [maestroMetronome, madameAuguri];
