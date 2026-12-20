import {groundMark,arenaPath,pathHit,stroke} from '../../play/arena.js';
import {beginWave,wavePose} from '../../play/orbits.js';
import {arenaPoint,floorDistance,floorMark,hitsLine,impactRing,surfaceHeight,surfaceLine} from '../../parts/bossPath.js';
// carni minibosses (Wave 4). Both are rhythm / memory fights, not damage races, so they test the two skills this world teaches:
// keeping time and reading a telegraph.
// MAESTRO METRONOME: a giant conductor-metronome in a ring of four gongs. His baton sweeps the floor every bar (jump it). Each bar
//   one gong lights: strike it (Attack or Interact next to it) ON THE DOWNBEAT. Four on-beat gongs without a wrong strike stun him: stomp or hit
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
// The tempo belongs to the level. A second performance, rule change or
// interrupted fight must not leave the wrong tempo running after teardown.
const conductors=new WeakMap();
function claimTempo(e){
  const {ctx}=e,previous=bpmOf(ctx);
  let rec=conductors.get(ctx);
  if(!rec||previous!==rec.bpm){
    rec={before:previous,players:[]};
    conductors.set(ctx,rec);
  }
  rec.players=rec.players.filter(x=>x!==e);
  rec.players.push(e);
  rec.bpm=TEMPI[e.phase].bpm;
  setBpm(ctx,rec.bpm);
  // Count in for one bar at the new tempo. The player can strike
  // the first lit gong before the baton and pulses resume.
  // A stun can end halfway through a bar. Wait for a complete
  // count before an attack, so the downbeat itself stays readable.
  e.entryBeat=(Math.ceil((e.beatPos-.025)/e.sig)+1)*e.sig;
}
function releaseTempo(e){
  const {ctx}=e,rec=conductors.get(ctx);
  if(!rec?.players.includes(e))return;
  const active=rec.players.at(-1)===e;
  rec.players=rec.players.filter(x=>x!==e);
  if(!active)return;
  if(bpmOf(ctx)!==rec.bpm){conductors.delete(ctx);return}
  const next=rec.players.at(-1);
  rec.bpm=next?TEMPI[next.phase].bpm:rec.before;
  if(!next)conductors.delete(ctx);
  setBpm(ctx,rec.bpm);
}
class Maestro extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 4.4, hp: 6, speed: 0, stompable: false, heavy: true, contactDamage: 1, loot: 'carni_golden_ticket', gravity: 0 });
    this.isBoss = true; this.tough = true; this.alwaysActive = true; this.noPhysics = true;
    this.arena = Math.max(6, num(this.props.arena, 10)); this.need = Math.max(2, Math.round(num(this.props.gongs, 4)));
    this.bossName = 'Maestro Metronome'; this.bossSubtitle = 'Follow blue. Strike gold on the downbeat. Green gives cover.'; this.bossPhases = [0.66, 0.33];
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
      const mat = disc.material.clone(); disc.material = mat; disc.userData.ownMat=true;
      this.gongs.push({ angle:a, obj: this.addFx(g), disc, mat, lamp, pos: g.position.clone(), shake: 0 });
    }
    const baton = kit.group(); baton.position.copy(this.pos).setY(this.pos.y + 0.45);
    const stick = kit.box(this.arena - 1.2, 0.14, 0.14, F.m('white')); stick.position.set((this.arena-1.2)/2+1.2,-.07,0); baton.add(stick);
    const tip = ball(kit, 0.2, F.m('crimson'), undefined, 10); tip.position.set(this.arena, 0, 0); baton.add(tip);
    for (let i = 2; i < this.arena; i += 1.5) { const b = bulb(kit, 0.06, 'bulb'); b.position.set(i, 0.1, 0); baton.add(b); }
    this.baton = this.addFx(baton);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 48), kit.mat(C.bulb, { emissive: C.bulb, emissiveIntensity: 1.3, transparent: true, opacity: 0.8, depthWrite: false })); ring.material=ring.material.clone();ring.userData.ownMat=true;
    ring.rotation.x = Math.PI / 2; ring.visible = false; this.ring = this.addFx(ring);
  }
  limitDamage(d){return Math.min(2,d)}
  immune() { return this.state !== 'stunned'; }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'stunned') { this.sfx('clang', { pitch: 0.9 }); this.fx('sparkle', this.center(), { count: 6, color: C.bulb }); return false; }
    const ok = super.onHit(hit, ctx); if (ok) { barUpd(ctx, this); this.checkPhase(); } return ok;
  }
  onStomp(player, ctx) { if (this.state === 'stunned') { this.bouncePlayer(13); this.onHit({ kind: 'pound', damage: 2, from: player }, ctx); } else { this.hurtPlayer(1, 1.4); } }
  checkPhase() { const f = this.hp / this.maxHp, ph = f <= 0.34 ? 2 : f <= 0.67 ? 1 : 0; if (ph !== this.phase && this.hp > 0) { this.phase = ph; this.setTempo(); this.setState('fight'); this.rung = 0; this.stunT = 0; this.rig.spin.rotation.z=0; } }
  setTempo() { const t = TEMPI[this.phase]; claimTempo(this); toast(this.ctx, `Maestro Metronome: "${t.name}!" (${t.bpm} beats a minute: the whole carnival follows)`); this.sfx('whistle', { pitch: 0.7 + this.phase * 0.2 }); this.shake(0.3, 300); try { this.ctx.events?.emit?.('bossPhase', { entity: this, phase: this.phase + 1 }); this.ctx.rules?.fire?.('onBossPhase', { n: this.phase + 1, entity: this, group: this.bossName }); } catch (e) {} }
  think(dt, ctx) {
    if (!this._built) { this._built = true; this.build(); }
    const frame=this.gravityFrame;
    for(const g of this.gongs){
      const a=g.angle+this.homeYaw,r=this.arena*.78;
      const mark=groundMark(this,_w.set(this.pos.x+r*Math.sin(a),this.pos.y,this.pos.z+r*Math.cos(a)));
      g.pos.copy(mark.local);g.obj.position.copy(mark.pos);
      g.obj.quaternion.copy(mark.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),a+Math.PI));
      if(frame)g.obj.quaternion.premultiply(frame.q);
    }
    const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : Infinity;
    if (this.state === 'dormant') { if (d < this.arena + 2) { this.setState('fight'); barShow(ctx, this); this.setTempo(); toast(ctx, `Jump the baton. Follow the blue lights. Use Interact or Attack on gold! Ring ${this.need} gongs to stun him.`); } this.batonA += dt * 0.3; this.pose(); return; }
    const B = this.beatPos, sig = this.sig, bar = Math.floor(B / sig), inBar = B - bar * sig;
    if (this.state === 'stunned') { this.stunT -= dt; this.contactDamage = 0; this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.12; if (this.stunT <= 0) { this.setState('fight'); this.rung = 0; this.rig.spin.rotation.z = 0; toast(ctx, 'The Maestro picks up his baton again!'); } this.pose(); this.lightGongs(-1, 0); return; }
    this.contactDamage = 1;
    this.updateGuard();
    // baton: one sweep per bar (half a bar in the last phase), back and forth across 300 degrees
    const sweepBars = this.phase === 2 ? 0.5 : 1, u = (B / (sig * sweepBars)), k = mod(u, 2), s = k < 1 ? smooth(k) : 1 - smooth(k - 1);
    this.batonA = -2.6 + s * 5.2 + this.homeYaw; this.countingIn=B<this.entryBeat; if(!this.countingIn)this.batonCheck(p);
    // note rings on beat 3 from phase 2
    if (this.phase >= 1) { const nb = Math.floor(B); if (nb !== this._nb) { this._nb = nb; if (mod(nb, sig) === 2) { this.ringR = 0; this._ringSafe=this.countingIn;this.pulse={r:1};beginWave(this,this.pulse);this._ringHit = false; this.sfx('ui', { pitch: 1.5, volume: 0.6 }); } } }
    if(this.pulse?.orbit&&this.ringR>=0){
      this.ringR+=dt*9;this.pulse.r=1+this.ringR;
      const front=wavePose(this,this.pulse,p);
      if(front.hits&&!this._ringHit&&!this._ringSafe&&!this.guarded(p)){this._ringHit=true;this.hurtPlayer(1,1.2)}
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
    if (this.ringR >= 0) { this.ringR += dt * 9; if (p && !this._ringHit && !this._ringSafe && !this.guarded(p) && Math.abs(d - this.ringR - 1) < 0.45 && p.pos.y - this.pos.y < 0.7) { this._ringHit = true; this.hurtPlayer(1, 1.2); } if (this.ringR > this.arena) this.ringR = -1; }
    if (this.ring) { this.ring.visible = this.ringR >= 0; if (this.ringR >= 0) { this.ring.scale.setScalar(this.ringR + 1); this.ring.position.copy(this.pos).setY(this.pos.y + 0.3); this.ring.material.opacity = 0.8 * (1 - this.ringR / this.arena); } }
    if(this.ring?.visible){
      this.ring.rotation.set(Math.PI/2,0,0);
      if(frame){this.ring.position.applyQuaternion(frame.q);this.ring.quaternion.premultiply(frame.q)}
    }
    }
    if(this.ringR>=0&&this._ringSafe)this.ring.material.opacity=.26;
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
      const press = ctx.input?.attack?.pressed || ctx.input?.action?.pressed;
      if(gd<2&&press){
        // One downbeat is one interaction. Leaving the same edge for
        // PlayerController launched a running conductor into a dive.
        if(ctx.input.action)ctx.input.action.pressed=false;
        if(ctx.input.attack)ctx.input.attack.pressed=false;
        if(this._pressCd>ctx.time)continue;
        this._pressCd=ctx.time+.25;
        this.strike(i,i===lit&&win&&!this._struck);
      }
    }
    this.pose();
  }
  guarded(p){
    return !!(this.guard&&this.guard.until>this.beatPos&&p?.pos&&p.pos.distanceTo(this.guard.gong.pos)<this.guard.radius);
  }
  updateGuard(){
    const stamp=this.guard,beat=this.beatPos;
    if(stamp&&beat<stamp.until){
      this.cover??=impactRing(this,0x42ecae);
      // Presto doubles the sweep rate. Let a successful downbeat
      // carry someone running toward the next gong through the
      // outward sweep. The returning baton still needs a jump.
      const progress=Math.max(0,Math.min(1,(beat-stamp.start)/stamp.duration));
      stamp.radius=2.3+stamp.expansion*progress;
      this.cover.draw(stamp.gong.pos,stamp.radius,Math.min(.92,2*(stamp.until-beat)));
    }else{
      this.guard=null;this.cover?.hide();
    }
  }
  strike(i, good) {
    const g = this.gongs[i]; g.shake = 1;
    const start=this.beatPos,presto=this.phase===2,duration=presto?this.sig/2:1;
    this.guard=good?{gong:g,start,until:start+duration,duration,expansion:presto?4:0}:null;
    this.updateGuard();
    if (good) { this._struck = true; this.rung++; this.sfx('bell', { pitch: 0.8 + this.rung * 0.12 }); this.fx('ring', _v.copy(g.pos).setY(g.pos.y + 1.5), { size: 2, color: C.bulb }); toast(this.ctx, `Gong ${this.rung} of ${this.need}!`);
      if (this.rung >= this.need) { this.guard=null;this.cover?.hide();this.ringR=-1;if(this.ring)this.ring.visible=false;if(this.pulseMesh)this.pulseMesh.visible=false;this.setState('stunned'); this.stunT = 6; this.rung = 0; this.sfx('cheer'); this.fx('star', this.center(), { count: 14 }); toast(this.ctx, 'The Maestro is dizzy: stomp him or hit him now!'); try { this.ctx.combat?.defenceOf?.(this) && (this.ctx.combat.defenceOf(this).stunT = 6); } catch (e) {} } }
    else { this.rung = 0; this.sfx('clang', { pitch: 0.5 }); this.fx('smoke', _v.copy(g.pos).setY(g.pos.y + 1.5), { count: 4 }); toast(this.ctx, 'Off the beat! The count starts again.'); }
  }
  lightGongs(lit, k) { for (let i = 0; i < this.gongs.length; i++) { const g = this.gongs[i]; const on = i === lit; g.mat.emissive?.setHex(on ? C.bulb : 0x000000); if (g.mat.emissiveIntensity !== undefined) g.mat.emissiveIntensity = on ? 0.4 + 0.9 * k : 0; g.lamp.visible = on;g.lamp.scale.setScalar(1); g.shake = Math.max(0, g.shake - 0.05); g.disc.rotation.z = Math.sin(this.t * 40) * 0.15 * g.shake; } }
  batonCheck(p) {
    if(this.gravityFrame?.orbit){
      this.sweepPath=arenaPath(this,this.batonA+Math.PI/2,.4,this.arena);
      if(p?.pos&&!this.guarded(p)&&pathHit(this.sweepPath,p.pos,.62,1)&&(this._batCd||0)<=this.ctx.time){
        this._batCd=this.ctx.time+.9;this.hurtPlayer(1,1.3)
      }
      return;
    }
    if (!p?.pos||this.guarded(p)) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, a = this.batonA; const ux = Math.cos(a), uz = -Math.sin(a);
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
  animate(){
    this._pend??=this.rig.root.getObjectByName('pendulum');
    this._cue??=this.rig.root.getObjectByName('cueBaton');
    const beat=this.beatPos,idle=this.state==='stunned';
    if(this._pend)this._pend.rotation.z=idle?Math.sin(this.t*2)*.1:Math.sin(beat*Math.PI)*.5;
    if(this._cue)this._cue.rotation.z=idle?2.73:.791+.49*Math.cos(beat*TAU);
  }
  hide(){
    this.guard=null;this.cover?.hide();
    for(const g of this.gongs)g.obj.visible=false;
    for(const m of [this.rodMesh,this.pulseMesh,this.ring,this.baton])if(m)m.visible=false;
    this.ringR=-1;
  }
  onActiveChange(on){
    if(!on){this.hide();releaseTempo(this);return}
    for(const g of this.gongs)g.obj.visible=true;
    if(this.state!=='dormant'&&!this.dead&&!this.dying)claimTempo(this);
  }
  dispose(){
    releaseTempo(this);
    this.rodMesh?.dispose();this.pulseMesh?.dispose();super.dispose();
  }
  onDeath(style, hit) { this.hide();releaseTempo(this); barHide(this.ctx); toast(this.ctx, 'Maestro Metronome takes a bow! The tempo returns to normal.'); super.onDeath(style, hit); if((this.props.loot??this.loot)==='goal_star')return; try { spawnPart(this.ctx, 'goal_star', _v.set(this.pos.x, this.pos.y + 1.5, this.pos.z), 0, {}); } catch (e) {} }
}
function maestroMesh(kit) {
  const F = K(kit); const r = F.rigBase(4.4), I = r.inner;
  const base = circusDrum(kit, 1.3, 0.4, 'teal', 'bulb'); I.add(base);
  const body = kit.mesh(new THREE.CylinderGeometry(0.45, 1.05, 3.2, 4, 1).rotateY(Math.PI / 4).translate(0, 1.6 + 0.37, 0), F.m('wood')); I.add(body);
  const plate=named(kit.group(),'tempoScale');plate.position.set(0,1.856,.573);plate.rotation.x=-.132;I.add(plate);
  const face=kit.mesh(new THREE.PlaneGeometry(.788,2.225),F.m('cream'));plate.add(face);
  for(const side of [-1,1]){
    const edge=kit.box(.046,2.258,.056,F.m('brass'));
    edge.position.set(.415*side,-1.126,0);plate.add(edge);
    for(let j=-4;j<=4;j++){
      const tick=kit.box(j%2===0?.19:.099,.029,.022,F.m(j===0?'crimson':'ink'));
      tick.position.set(side*(.388-(j%2===0?.095:.049)),j*.212,.012);
      plate.add(tick);
    }
  }
  const pend=named(kit.group(),'pendulum');pend.position.set(0,.9,.794);I.add(pend);
  const rod = cylC(kit, 0.04, 0.04, 2.2, F.m('brass'), 8); rod.position.y = 1.1; pend.add(rod);
  const wt = kit.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 6).rotateX(Math.PI / 2), F.m('gold')); wt.position.y = 1.5; pend.add(wt);
  const top = coneC(kit, 0.5, 0.7, F.m('brass'), 4); top.rotation.y = Math.PI / 4; top.position.y = 3.95; I.add(top);
  const head = clownHead(kit, 0.42, { hat: 'top', hair: 'ink', face: 'cream' }); head.position.set(0, 3.55, 0.15); I.add(head);
  for (const sx of [-1, 1]) { const tache = ball(kit, 0.14, F.m('ink'), undefined, 10); tache.scale.set(1.6, 0.5, 0.6); tache.position.set(sx * 0.18, 3.78, 0.55); I.add(tache); }
  for (const sx of [-1, 1]) { const arm = cylC(kit, 0.1, 0.1, 1.2, F.m('ink'), 8); arm.position.set(sx * 0.85, 2.7, 0.2); arm.rotation.z = sx * 0.9; I.add(arm); const glove = ball(kit, 0.18, F.m('white'), undefined, 10); glove.position.set(sx * 1.35, 2.35, 0.25); I.add(glove); }
  const baton=named(kit.group(),'cueBaton');baton.position.set(-1.35,2.35,.3);I.add(baton);
  const wand=kit.cyl(.022,.048,1.022,F.m('cream'),8);baton.add(wand);
  const tip=bulb(kit,.063,'bulb');tip.position.y=1.024;baton.add(tip);baton.rotation.z=.79;
  const key = windKey(kit, 1.4); key.rotation.y = Math.PI; key.position.set(0, 2.2, -0.75); I.add(key);
  const bulbs = bulbRow(kit, 1.6, 7, 'bulb', 'crimson', 0.07); bulbs.position.set(0, 0.45, 1.36); I.add(bulbs);
  return r.root;
}
export const maestroMetronome = enemy('carni_maestro_metronome', 'Maestro Metronome', 'MINI-BOSS: a giant conductor-metronome in a ring of four gongs. Jump his floor baton; strike the LIT gong exactly on the downbeat, to earn cover. A wrong strike resets your count. Stomp or hit him while stunned. Each phase he changes the WHOLE LEVEL tempo (Andante, Allegro, Presto): every beat-timed hazard follows.', [3, 4.6, 3],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'rhythm', 'metronome', 'gong', 'tempo', 'conductor'],
    props: { hp: HP(6), arena: { type: 'number', label: 'Arena radius (m)', default: 10, min: 6, max: 24, step: 0.5, tip: 'Gongs stand at 3/4 of it; the baton reaches the edge' }, gongs: { type: 'number', label: 'Gongs to stun', default: 4, min: 2, max: 8, step: 1 } } },
  (part, kit) => maestroMesh(kit), Maestro);

// ================================================================ MADAME AUGURI, THE FORTUNE MACHINE
const CARDS = { left: { c: 'crimson', label: 'Left slam' }, right: { c: 'teal', label: 'Right slam' }, orbs: { c: 'purple', label: 'Crystal orbs' }, hands: { c: 'brass', label: 'Brass hands' }, stars: { c: 'bulb', label: 'Falling stars' } };
const CARD_IDS = Object.keys(CARDS);
const up=new THREE.Vector3(0,1,0);
function toScene(e,obj){
  if(e.gravityFrame){
    obj.position.applyQuaternion(e.gravityFrame.q);
    obj.quaternion.premultiply(e.gravityFrame.q);
  }
}
function halfField(e,side){
  const g=new THREE.BufferGeometry(),verts=[],triangles=[],colors=[];
  const yaw=e.homeYaw+side*Math.PI/2,segments=32;
  for(let i=0;i<=segments;i++){
    const ray=surfaceLine(e,yaw+Math.PI*(i/segments-.5),e.arena,.075);
    const stride=ray.length;
    for(let j=0;j<stride;j++){
      const n=verts.length/3;
      if(i&&j)triangles.push(n-1,n,n-stride,n-1,n-stride,n-stride-1);
      verts.push(...ray[j].sub(e.pos).toArray());
      const line=j===stride-1||i===0||i===segments;
      colors.push(...(line?[1,.82,.49]:side===-1?[1,.028,.136]:[.012,.788,.803]));
    }
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(triangles);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false
  }));
  m.userData.ownMat=true;m.material.forceSinglePass=true;m.renderOrder=2;
  m.visible=false;m.name='fortuneHalf';
  return e.addFx(m);
}
function atMark(e,obj,mark,h=0,yaw=0){
  const point=arenaPoint(e,mark,h);
  obj.position.copy(point);
  if(e.gravityFrame)obj.position.applyQuaternion(e.gravityFrame.q);
  obj.quaternion.copy(mark.rotation);obj.rotateY(yaw);
}
function onMark(e,p,mark,r){
  if(!p?.pos)return false;
  const d=(p.mounted?.pos||p.pos).clone().sub(arenaPoint(e,mark));
  const axis=up.clone().applyQuaternion(mark.rotation);
  if(e.gravityFrame)axis.applyQuaternion(e.gravityFrame.inv);
  const height=d.dot(axis);
  return height<1.2&&height>-.8&&d.addScaledVector(axis,-height).lengthSq()<r*r;
}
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
    this.cardMats=Object.fromEntries(CARD_IDS.map(id=>[id,F.m(CARDS[id].c)]));
    for (let i = 0; i < 4; i++) {
      const card = kit.group(); const back = F.panel(0.9, 1.3, 0.06, 'cream', 0.05); back.position.y = -0.65; card.add(back);
      const face = named(kit.box(0.74, 1.1, 0.02, F.m('crimson')), 'face'); face.position.set(0, -0.55, 0.035); card.add(face);
      const icons = named(kit.group(), 'icons'); icons.position.set(0, 0, 0.06); card.add(icons);
      for (const id of CARD_IDS) { const ic = named(this.icon(kit, id), id); ic.visible = false; icons.add(ic); }
      const backside = named(kit.box(0.74, 1.1, 0.02, F.m('midnight')), 'back'); backside.position.set(0, -0.55, -0.035); card.add(backside);
      card.visible = false; this.cardObjs.push(this.addFx(card));
    }
    for (let i = 0; i < 5; i++) { const o = ball(kit, 0.32, F.g('purple', 1.1), undefined, 12); o.visible = false; this.orbs.push({ obj: this.addFx(o), on: false }); }
    for (let i = 0; i < 2; i++) { const h = kit.group(); const palm = F.panel(1.4, 0.4, 1.6, 'brass', 0.15); h.add(palm); for (let f = 0; f < 4; f++) { const fg = F.panel(0.26, 0.3, 0.9, 'brass', 0.08); fg.position.set(-0.5 + f * 0.33, 0.05, 1.1); h.add(fg); } const cuff = cylC(kit, 0.5, 0.5, 0.5, F.m('crimson'), 14); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0.2, -1); h.add(cuff); h.visible = false; this.hands = this.hands || []; this.hands.push(this.addFx(h)); }
    this.halves={};
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24).rotateX(-Math.PI / 2), kit.mat(C.bulb, { transparent: true, opacity: 0.6, depthWrite: false, emissive: C.bulb, emissiveIntensity: 0.6 })); m.visible = false; m.renderOrder = 2; this.marks.push(this.addFx(m)); }
    for (let i = 0; i < 8; i++) { const s = kit.star(0.45, 0.2, F.g('bulb', 1)); s.visible = false; (this.starObjs = this.starObjs || []).push(this.addFx(s)); }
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
  limitDamage(d){return Math.min(2,d,3-(this._openDmg||0))}
  onHit(hit,ctx=this.ctx){
    const before=this.hp;
    if(!super.onHit(hit,ctx))return false;
    this._openDmg=(this._openDmg||0)+before-this.hp;
    barUpd(ctx,this);this.sfx('bell',{pitch:1.6});
    if(this._openDmg>=3&&this.hp>0){
      this.glass(0);this.setState('recover');
    }
    return true;
  }
  onStomp(player, ctx) { this.bouncePlayer(12); if (this.state === 'open') this.onHit({ kind: 'pound', damage: 2, from: player }, ctx); }
  deal() {
    this.round++; const n = this.hp / this.maxHp <= 0.5 ? 4 : 3; this.hand = [];
    let prev = ''; for (let i = 0; i < n; i++) { let id; do id = CARD_IDS[Math.floor(this.rnd() * CARD_IDS.length)]; while (id === prev); prev = id; this.hand.push(id); }
    this.shuffle = this.hp / this.maxHp <= 0.34; this.setState('deal'); this.sfx('ui', { pitch: 1.2 });
  }
  cardPos(i,n,out){
    const a=this.homeYaw,x=(i-(n-1)/2)*1.269;
    return out.set(this.pos.x+Math.cos(a)*x+Math.sin(a)*1.12,
      this.pos.y+4.972,this.pos.z-Math.sin(a)*x+Math.cos(a)*1.12);
  }
  showCards(t){
    const n=this.hand.length;
    for(let i=0;i<this.cardObjs.length;i++){
      const c=this.cardObjs[i],id=this.hand[i];
      if(i>=n||id==null){c.visible=false;continue}
      c.visible=true;
      const deal=this.state==='deal',shuffle=deal&&this.shuffle;
      let slot=i,arc=0;
      if(shuffle&&(i===0||i===n-1)){
        const k=Math.min(1,Math.max(0,(t-1.6)/.8));
        slot=(i===0?smooth(k):1-smooth(k))*(n-1);
        arc=(i===0?1:-1)*Math.sin(k*Math.PI);
      }
      const lift=deal?1-smooth(Math.min(1,Math.max(0,(t-i*.35)/.33))):0;
      const play=this.state==='play'&&i===this.cur;
      this.cardPos(slot,n,c.position);
      c.position.y+=.046*Math.sin(this.t*2+i)+lift*2.72+.446*arc+(play?.212:0);
      c.position.addScaledVector(_v.set(Math.sin(this.homeYaw),0,Math.cos(this.homeYaw)),.298*arc);
      c.rotation.set(0,this.homeYaw,0);
      if(shuffle)c.rotateY(Math.PI*smooth(Math.min(1,Math.max(0,(t-1.31)/.24),Math.max(0,(2.791-t)/.24))));
      c.rotateX(-.14);
      toScene(this,c);
      for(const ic of c.getObjectByName('icons').children)ic.visible=ic.name===id;
      c.getObjectByName('face').material=this.cardMats[id];
      c.scale.setScalar(play?1.246+Math.sin(this.t*10)*.042:1);
    }
  }
  think(dt, ctx) {
    if (!this._built) { this._built = true; this.build(); }
    const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : Infinity;
    if (this.state === 'dormant') { if (d < this.arena) { barShow(ctx, this); toast(ctx, 'Madame Auguri deals her fortune: the cards show her next attacks, in order. Watch the hand!'); this.deal(); } return; }
    if (this.state === 'deal') { const t = this.stateT; this.showCards(t); if (t > (this.shuffle ? 3.2 : 0.4 + this.hand.length * 0.6)) { if (this.shuffle && this.hand.length > 1) { const n = this.hand.length; [this.hand[0], this.hand[n - 1]] = [this.hand[n - 1], this.hand[0]]; } this.cur = 0; this.setState('play'); this.act = null; } }
    else if (this.state === 'play') {
      this.showCards(0);
      if (!this.act) { const id = this.hand[this.cur]; if (id == null) { this.clearMoves();this.setState('open'); this._openDmg = 0; this.sfx('spring', { pitch: 1.2 }); toast(ctx, 'Her crystal ball is open: hit it, or stomp the booth roof!'); for (const c of this.cardObjs) c.visible = false; } else this.act = this.start(id, p); }
      else if (this.stepAct(this.act, dt, p)) { this.hand[this.cur] = null; this.cur++; this.act = null; }
    } else if (this.state === 'open') { this.glass(1); if (this.stateT > 4) { this.glass(0); this.deal(); } }
    else if (this.state === 'recover') { if (this.stateT > 1.2) this.deal(); }
    this.updOrbs(dt, p);
  }
  glass(k) { const g = this._gl || (this._gl = this.rig.root.getObjectByName('glass')); if (g) g.position.y = 2.3 + k * 1.0; const b = this._ball || (this._ball = this.rig.root.getObjectByName('ball')); if (b) b.scale.setScalar(1 + k * 0.25 * (1 + Math.sin(this.t * 8) * 0.2)); }
  start(id,p){
    const a={id,t:0};
    this.sfx('whoosh',{pitch:1.4});
    if(id==='left'||id==='right'){
      // From the player's side of the booth, the arrow on the left
      // card points down the same axis as the highlighted half.
      const side=id==='left'?-1:1;
      a.yaw=this.homeYaw+side*Math.PI/2;
      this.half=this.halves[id]??=halfField(this,side);this.half.visible=true;
      this.drawHalf(a);
    }
    if(id==='hands'&&p){
      const forward=_v.set(Math.sin(p.yaw||0),0,Math.cos(p.yaw||0));
      if(p.gravityFrame)forward.applyQuaternion(p.gravityFrame.q);
      if(this.gravityFrame)forward.applyQuaternion(this.gravityFrame.inv);
      a.targets=[p.pos.clone(),p.pos.clone().addScaledVector(forward,3)];
    }
    if(id==='stars'){
      a.targets=[];
      const off=this.rnd()*TAU;
      for(let i=0;i<8;i++){
        const ang=off+i*TAU/8,rr=this.arena*(.35+.45*((i*.618)%1));
        a.targets.push(surfaceLine(this,ang,rr).at(-1));
      }
    }
    if(a.targets){
      a.marks=a.targets.map((tp,i)=>{
        const mark=floorMark(this,tp);
        const m=this.marks[i];m.visible=true;m.scale.setScalar(id==='hands'?1.16:.965);
        atMark(this,m,mark,.065);return mark;
      });
    }
    return a;
  }
  drawHalf(a){
    this.half.position.copy(this.pos);this.half.quaternion.identity();toScene(this,this.half);
    this.half.material.opacity=a.done?.22:.338+.287*Math.abs(Math.sin(a.t*10.1));
  }
  stepAct(a,dt,p){
    a.t+=dt;
    if(a.id==='left'||a.id==='right'){
      this.drawHalf(a);
      if(a.t>1.1&&!a.done){
        a.done=true;this.shake(.4,300);this.sfx('pound',{pitch:.7});
        this.fx('dust',surfaceLine(this,a.yaw,5,.2).at(-1),{count:30,speed:6});
        const feet=p?.mounted?.pos||p?.pos;
        if(feet){
          const side=(feet.x-this.pos.x)*Math.sin(a.yaw)+(feet.z-this.pos.z)*Math.cos(a.yaw);
          const h=this.gravityFrame?.orbit?surfaceHeight(this,feet):feet.y-this.pos.y;
          if(side>0&&floorDistance(this,feet)<this.arena&&h<.8&&h>-.8)this.hurtPlayer(1,1.3);
        }
      }
      if(a.t>1.4){this.half.visible=false;return true}
      return false;
    }
    if(a.id==='orbs'){
      if(a.t>.5&&!a.done&&p?.pos){
        a.done=true;
        const base=Math.atan2(p.pos.x-this.pos.x,p.pos.z-this.pos.z);
        for(let i=0;i<5;i++){
          const o=this.orbs[i];o.on=true;o.t=0;o.obj.visible=true;
          // Follow a 3 s, 7 m/s fan at chest height around the same shell.
          // Mark the route at launch so it turns with its support.
          const orbit=this.gravityFrame?.orbit;
          o.length=orbit&&!orbit.field._surface?Math.min(22.6,Math.PI*orbit.r*.997):22.6;
          o.route=surfaceLine(this,base+(i-2)*.28,o.length).map(pt=>floorMark(this,pt));
          o.prev=this.orbPoint(o);
        }
        this.sfx('magic',{pitch:1.2});
      }
      return a.t>2.2;
    }
    const hands=a.id==='hands';
    for(const [i,mark] of (a.marks||[]).entries()){
      const t0=hands?.9:.8+(i%2)*.6,k=(a.t-t0)/(hands?.15:.5);
      const obj=hands?this.hands[i]:this.starObjs[i];
      obj.visible=hands?a.t<1.6:k>-1&&k<1;
      if(obj.visible){
        const lift=hands?4-3.8*Math.max(0,Math.min(1,k))+(k<0?Math.sin(a.t*10)*.1:0):8*(1-k);
        atMark(this,obj,mark,lift,hands?this.homeYaw:a.t*6);
      }
      if(!this.marks[i].visible)continue;
      atMark(this,this.marks[i],mark,.065);
      if(k<1)continue;
      this.marks[i].visible=false;
      if(hands&&!i){this.shake(.35,250);this.sfx('pound',{pitch:1})}
      this.fx(hands?'dust':'sparkle',arenaPoint(this,mark),{count:hands?14:10,color:C.bulb});
      if(onMark(this,p,mark,hands?1.3:1.1))this.hurtPlayer(1,hands?1.2:1);
    }
    return a.t>(hands?1.6:2);
  }
  orbPoint(o){
    const n=o.route.length-1,k=Math.min(n,(1.6+o.t*7)*n/o.length),j=Math.min(n-1,Math.floor(k));
    return arenaPoint(this,o.route[j],1.48).lerp(arenaPoint(this,o.route[j+1],1.48),k-j);
  }
  updOrbs(dt,p){
    for(const o of this.orbs){
      if(!o.on)continue;
      o.t+=dt;
      const point=this.orbPoint(o);
      o.obj.position.copy(point);
      if(this.gravityFrame)o.obj.position.applyQuaternion(this.gravityFrame.q);
      if(p&&hitsLine(this,[o.prev,point],.321,p)){
        this.hurtPlayer(1,1);o.on=false;
      }
      if(1.6+o.t*7>=o.length)o.on=false;
      o.obj.visible=o.on;o.prev=point;
    }
  }
  clearMoves(){
    this.act=null;
    for(const list of [this.cardObjs,this.hands,this.starObjs,this.marks])for(const m of list||[])m.visible=false;
    for(const o of this.orbs)o.on=o.obj.visible=false;
    if(this.half)this.half.visible=false;
  }
  onActiveChange(on){if(!on)this.clearMoves()}
  animate() { const r = this.rig; const arm = this._arm || (this._arm = r.root.getObjectByName('arm')); if (arm) arm.rotation.x = this.state === 'deal' ? -0.6 + Math.sin(this.t * 8) * 0.3 : this.state === 'play' ? -1.2 : -0.2; }
  onDeath(style, hit) { barHide(this.ctx); this.clearMoves(); toast(this.ctx, 'Madame Auguri: "I foresaw this..." The booth winds down.'); super.onDeath(style, hit); if((this.props.loot??this.loot)==='goal_star')return; try { spawnPart(this.ctx, 'goal_star', _v.set(this.pos.x, this.pos.y + 1.5, this.pos.z + 3), 0, {}); } catch (e) {} }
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
  const head = clownHead(kit, 0.36, { hair: 'purple', nose: 'pink', face: 'cream' }); head.position.set(0, 2.93, .096); I.add(head);
  const scarf = stripeCone(kit, 0.5, 0.6, 8, 'purple', 'bulb'); scarf.position.set(0, 3.55, .076); I.add(scarf);
  const arm = named(kit.group(), 'arm'); arm.position.set(0.45, 2.95, 0); const am = cylC(kit, 0.08, 0.08, 0.7, F.m('teal'), 8); am.position.set(0, -0.1, 0.3); am.rotation.x = Math.PI / 2; arm.add(am); I.add(arm);
  const glass = named(kit.group(), 'glass'); glass.position.y = 2.3; I.add(glass);
  const gb = kit.mesh(new THREE.BoxGeometry(2.3, 1.6, 1.5).translate(0, 0.8, 0), kit.mat(0xbfe8ff, { transparent: true, opacity: 0.25, depthWrite: false })); glass.add(gb);
  const roofG = kit.group(); roofG.position.y = 4.0; I.add(roofG); const aw = awning(kit, 2.6, .693, 'purple', 'bulb'); aw.position.set(0,.155,.194); roofG.add(aw);
  const roof = F.panel(2.6, 0.2, 1.8, 'brass', 0.05); roofG.add(roof);
  const sign = bulbRow(kit, 2.2, 9, 'bulb', 'crimson', 0.07); sign.position.set(0, 0.35, 0.9); roofG.add(sign);
  return r.root;
}
export const madameAuguri = enemy('carni_madame_auguri', 'Madame Auguri', 'MINI-BOSS: the Fortune Machine. She deals her next attacks face-up as cards (left slam, right slam, crystal orbs, brass hands, falling stars) and plays them in that order. Read the hand, survive it, then hit her opened crystal ball (or stomp the booth roof). Late hands are longer and shuffled while you watch.', [2.6, 4.4, 1.8],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'fortune', 'cards', 'memory', 'telegraph', 'booth'],
    props: { hp: HP(6), arena: { type: 'number', label: 'Arena radius (m)', default: 11, min: 6, max: 24, step: 0.5, tip: 'She wakes when you step inside; slams cover this radius' } } },
  (part, kit) => auguriMesh(kit), Auguri);

export const MINIBOSSES = [maestroMetronome, madameAuguri];
