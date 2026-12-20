// frost Wave 4 bosses.
//   MB Cornice King: a crowned snowdrift that rules a ridge. Sends AVALANCHE WAVES down the slope (rolling snow walls with one gap:
//      run to the gap or jump the low ones), tosses his icicle crown like a boomerang, then slumps: stomp the crown gem on his head.
//      Heat (fire hits, a lit Hearth Ring under him) makes him slump early.
//   B  Aurora Stag: a stag of northern light. Charges in straight lines leaving a burning aurora trail; when it rams a wall or ends a
//      charge its antlers dim (stunned): hit it. Phase 2: a sweeping aurora beam from its antlers you jump over, and star-fall.
import * as THREE from 'three';
import { Foe, enemy, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { T, C, ball, glowM, iceM, snowPile, iceCrystal, crystalCluster } from './models.js';
import {arenaPoint,drawSweep,floorMark,hitsLine,strikeGuide,surfaceHeight,surfaceLine,sweepTube} from '../../parts/bossPath.js';
import {Snowstorm,moveWave,prepareWave} from './bossWeather.js';
import { heatAt } from './snowcraft.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const LEGACY = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explosion']);
const soften = (hit) => (hit && LEGACY.has(hit.kind) ? { ...hit, kind: 'blunt', damage: hit.kind === 'explosion' ? 3 : 2 } : hit || { kind: 'blunt', damage: 1 });
const HP = (d) => ({ type: 'number', label: 'HP', default: d, min: 3, max: 60, step: 1 });

// ============================================================ MB: Cornice King
class CorniceKing extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 2.6, hp: 9, speed: 1.6, heavy: true, weak: { fire: 2 }, freezable: false, stompable: true, loot: 'frost_aurora_shard' }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 9); this.setState('intro'); this.n = 0; this.waves = []; this.crown = this.object3D.getObjectByName('crown'); this.gem = this.object3D.getObjectByName('gem');
    this.bossPhases=[.5];this.bossSubtitle='Follow the green gap, then hit his crown when he slumps';
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  wave(gap,low,delay=.5){return prepareWave(this,gap,low,delay)}
  stepWaves(dt){for(const w of this.waves)if(w.alive)moveWave(this,w,dt)}
  hide(){
    for(const w of this.waves)w.g.visible=false;
    if(this._cm)this._cm.visible=false;
    this.aim?.hide();
  }
  onActiveChange(on){if(!on)this.hide()}
  setState(next){
    if(this.state==='crown'&&next!=='crown'){
      this._cr=null;
      this.aim?.hide();
      if(this.crown)this.crown.visible=true;
      if(this._cm)this._cm.visible=false;
    }
    if(next==='avalanche')this._k=-1;
    super.setState(next);
  }
  think(dt, ctx) {
    this.stepWaves(dt);
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (this.gem) this.gem.material.emissiveIntensity = s === 'slump' ? 1.2 + Math.sin(this.t * 12) * 0.5 : 0.3;
    if (s !== 'slump' && heatAt(ctx, this.pos)) { toast(ctx, 'The heat softens the Cornice King!'); this.setState('slump'); return; }
    if (s === 'intro') { this.stopH(dt); if (d < 20) { toast(ctx, 'The Cornice King! Find the gap in his avalanches, stomp his crown gem when he slumps'); this.sfx('roar', { pitch: 0.6 }); this.shake(0.4, 400); this.setState('stalk'); } return; }
    if (s === 'stalk') { this.chase(dt, this.speed, 1, 3); if (d < 2.4) this.strike(2.6, 0.1, 1, 2); if (st > (this.phase2 ? 1.6 : 2.4)) this.setState(this.n++ % 2 ? 'crown' : 'avalanche'); return; }
    if (s === 'avalanche') {
      this.stopH(dt);this.turnToPlayer(4,dt);
      const count=this.phase2?4:3,k=Math.floor((st-.2)/.9);
      if(st>.2&&k!==this._k&&k<count){
        this._k=k;this.wave((k*2+this.n)%5,k%2===1);
        this.sfx('pound',{pitch:.6});this.shake(.3,200);this.fx('snowpuff',this.pos.clone(),{count:14});
      }
      if (st > 0.7 + count * 0.9 + 0.4) { this._k = -1; this.setState('slump'); }
      return;
    }
    if (s === 'crown') {
      this.stopH(dt);
      if(st<.57){
        if(st<.36)this.turnToPlayer(6,dt);
        this.aim??=strikeGuide(this,0x1972da,C.gold);
        this.aim.draw(surfaceLine(this,this.yaw,10,.11),this.yaw,.61,.62);
        return;
      }
      if(!this._cr){
        this.aim?.hide();
        this._cr={t:0,yaw:this.yaw};
        this.sfx('whoosh',{pitch:.8});
        if(this.crown)this.crown.visible=false;
        this._cm??=this.addFx(this.crownFx());
      }
      const c=this._cr;c.t+=dt;
      const out=Math.sin(Math.min(1,c.t/2.2)*Math.PI)*10;
      const yaw=c.yaw+Math.sin(c.t*2)*.4;
      const site=floorMark(this,surfaceLine(this,yaw,out).at(-1));
      const point=arenaPoint(this,site,1.4);
      this._cm.visible=true;
      this._cm.position.copy(point);
      if(this.gravityFrame)this._cm.position.applyQuaternion(this.gravityFrame.q);
      this._cm.quaternion.copy(site.rotation);this._cm.rotateY(c.t*14);
      if(!c.hit&&hitsLine(this,[point,point],.72)){
        c.hit=true;this.hurtPlayer(1,1.6,point);
      }
      if (c.t >= 2.2) { this._cr = null; this._cm.visible = false; if (this.crown) this.crown.visible = true; this.setState(this.phase2 ? 'avalanche' : 'stalk'); }
      return;
    }
    if (s === 'slump') { this.stopH(dt); if (st > (this.phase2 ? 2.2 : 3)) this.setState('stalk'); }
  }
  crownFx(){
    const g=new THREE.Group();
    const gold=new THREE.MeshStandardMaterial({color:C.gold,emissive:C.gold,emissiveIntensity:.38});
    const blue=new THREE.MeshStandardMaterial({color:0xbfe6ff,emissive:0x3a7ab0,emissiveIntensity:.57});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.51,.089,6,24),gold);
    ring.userData.ownMat=true;
    ring.rotation.x=Math.PI/2;g.add(ring);
    const spike=new THREE.ConeGeometry(.14,.56,6);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,c=new THREE.Mesh(spike,blue);
      c.userData.ownMat=true;
      c.position.set(Math.sin(a)*.49,.254,Math.cos(a)*.49);g.add(c);
    }
    return g;
  }
  onStomp(p, ctx) { if (this.state === 'slump') { this.bouncePlayer(14); this.applyDamage({ kind: 'blunt', damage: 3 }, ctx); if (this.hp > 0) this.setState('stalk'); return; } this.bouncePlayer(10); this.sfx('pop', { pitch: 0.6 }); }
  onHit(hit, ctx) {
    if (this.state === 'intro') this.setState('stalk');
    if (isHeat(hit) && this.state !== 'slump') { this.setState('slump'); }
    hit = soften(hit); if (this.state !== 'slump') hit = { ...hit, damage: (hit.damage ?? 1) * 0.34 };
    return this.applyDamage(hit, ctx);
  }
  onDeath(style, hit) { this.hide();super.onDeath(style, hit); toast(this.ctx, 'The Cornice King crumbles into a harmless drift!'); this.fx('snowpuff', this.pos.clone(), { count: 40 }); }
  animate() { const s = this.state; const r = this.rig?.inner; if (r) { r.scale.y = s === 'slump' ? 0.72 + Math.sin(this.t * 3) * 0.03 : s === 'avalanche' ? 1 + Math.sin(this.stateT * 7) * 0.06 : 1; } }
}
export const corniceKing = enemy('frost_cornice_king', 'Cornice King', 'MINI-BOSS: a crowned snowdrift. Avalanche waves with one gap (some low enough to jump), a boomerang icicle crown; stomp his glowing crown gem while he slumps. Heat makes him slump', [3, 3, 3],
  { tags: ['boss', 'miniboss', 'snow', 'avalanche'], tier: 2, boss: true, max: 2, props: { hp: HP(9), loot: LOOT('frost_aurora_shard') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2.8);
    const body = kit.blob(1.5, C.snow, undefined, 1.1, 0.75, 1); body.position.y = 1.1; r.inner.add(body);
    const lip = kit.blob(1.2, C.snow, undefined, 1.2, 0.35, 0.8); lip.position.set(0, 1.9, 0.5); r.inner.add(lip); // overhanging cornice brow
    const under = kit.blob(1.45, 0xd6e6f5, undefined, 1.1, 0.3, 1); under.position.y = 0.25; r.inner.add(under);
    r.inner.add(eyesAt(F, 'angry', 0, 1.65, 1.25, 1.3));
    const crown = kit.group(); crown.name = 'crown'; crown.position.y = 2.35; r.inner.add(crown);
    const band = kit.torus(0.55, 0.1, iceM(kit, 0xbfe6ff, 0.9)); band.rotation.x = Math.PI / 2; crown.add(band);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const sp = iceCrystal(kit, 0.45, C.ice); sp.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); crown.add(sp); }
    const gem = ball(kit, 0.22, kit.mat(0xff9a3d, { emissive: 0xff7a1a, emissiveIntensity: 0.3 })); gem.name = 'gem'; gem.position.y = 0.2; crown.add(gem);
    for (const sx of [-1, 1]) { const arm = kit.blob(0.5, C.snow, undefined, 1, 0.8, 1.4); arm.position.set(sx * 1.45, 0.9, 0.5); r.inner.add(arm); const rock = snowPile(kit, 0.3, 0.6); rock.position.set(sx * 1.6, 0.2, 0.9); r.inner.add(rock); }
    return r.root; }, CorniceKing);

// ============================================================ B: Aurora Stag
class AuroraStag extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 3.2, hp: 14, speed: 3, heavy: true, freezable: false, stompable: false, loot: null }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 14); this.setState('intro'); this.n = 0; this.trail = []; this.antlers = this.object3D.getObjectByName('antlers');
    this.sky=new Snowstorm(this);this.bossPhases=[.5];
    this.bossSubtitle='Sidestep the charge and hit while the antlers are dark';
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  trailAt(x, y, z) {
    let t = this.trail.find((q) => !q.alive);
    if (!t) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 12),
        new THREE.MeshBasicMaterial({ color: 0x8ff0d8, transparent: true, opacity: 0.7, depthWrite: false }));
      m.userData.ownMat=true;
      t = { m: this.addFx(m) }; this.trail.push(t);
    }
    Object.assign(t,{alive:true,life:this.phase2?3.5:2.5,mark:floorMark(this,_w.set(x,y,z)),x,y,z});
    t.m.visible=false;
  }
  stepTrail(dt) {
    const p=this.plr();
    for(const t of this.trail){
      if(!t.alive)continue;
      t.life-=dt;
      if(t.life<=0){t.alive=false;t.m.visible=false;continue}
      const point=arenaPoint(this,t.mark,.081);
      t.m.visible=true;t.m.position.copy(point);
      if(this.gravityFrame)t.m.position.applyQuaternion(this.gravityFrame.q);
      t.m.quaternion.copy(t.mark.rotation);
      t.m.material.opacity=Math.min(.71,t.life);
      t.m.material.color.setHSL(.45+Math.sin(this.t*2+t.x)*.1,.8,.6);
      if(p&&(p.mounted?.body?.grounded??p.grounded)&&point.distanceToSquared(p.mounted?.pos||p.pos)<.82*.82){
        this.hurtPlayer(1,1.4,point);
      }
    }
  }
  beam(dt,st) {
    if(!this._beam){
      const mat=new THREE.MeshBasicMaterial({color:0xc8a8ff,transparent:true,opacity:.87,depthWrite:false,toneMapped:false});
      this._beam=sweepTube(mat);this._beam.userData.ownMat=true;
      this.object3D.add(this._beam);
    }
    const yaw=this.yaw+Math.max(0,st-.8)*2.2;
    const path=surfaceLine(this,yaw,14,.55);
    const live=st>=.8;
    this._beam.material.opacity=live ? .9:.31+.14*Math.cos(14*st);
    drawSweep(this,this._beam,path,live ? .205:.086,yaw);
    if(live&&hitsLine(this,path,.215))this.hurtPlayer(1,1.8);
  }
  hide(){
    this.sky.hide();
    for(const t of this.trail)t.m.visible=false;
    if(this._beam)this._beam.visible=false;
    this.guide?.hide();
  }
  onActiveChange(on){if(!on)this.hide()}
  dispose(){this.sky.clear();super.dispose()}
  think(dt, ctx) {
    this.stepTrail(dt);this.sky.step(dt); const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (this.antlers) this.antlers.traverse((o) => { if (o.material?.emissive) o.material.emissiveIntensity = s === 'dazed' ? 0.05 : 0.8 + Math.sin(this.t * 6) * 0.3; });
    if (this._beam && s !== 'beam') this._beam.visible = false;
    if (s === 'intro') { this.stopH(dt); if (d < 24) { toast(ctx, 'The Aurora Stag! Dodge its charges; strike while its antlers are dark'); this.sfx('horn', { pitch: 0.7 }); this.setState('circle'); } return; }
    if (s === 'circle') { this.chase(dt, this.speed, -1, 2); this.turnToPlayer(2, dt); if (st > (this.phase2 ? 1.2 : 1.8)) { const k = this.n++ % (this.phase2 ? 3 : 2); this.setState(k === 0 ? 'aim' : k === 1 ? (this.phase2 ? 'beam' : 'aim') : 'stars'); } return; }
    if(s==='aim'){
      this.stopH(dt);
      if(st<.45)this.turnToPlayer(7,dt);
      this.guide??=strikeGuide(this,0x337ccc,0x66ffc7);
      const reach=(this.phase2?15:12)*1.6;
      this.guide.draw(surfaceLine(this,this.yaw,reach,surfaceHeight(this)+.086),this.yaw,1.08,st<.45?.42:.85);
      this.poke(-.2);
      if(st>.7){
        this._wall=false;this.guide.hide();this.sfx('whoosh',{pitch:.6});
        this._ch=0;this.setState('charge');
      }
      return;
    }
    if (s === 'charge') {
      this.walk(this.phase2 ? 15 : 12); this._ch += dt; if ((this._tr = (this._tr || 0) - dt) <= 0) { this._tr = 0.09; this.trailAt(this.pos.x, this.pos.y, this.pos.z); }
      if (d < 2) this.strike(2.2, -1, 1, 2.6);
      if (this._wall || this._ch > 1.6) { const rammed = this._wall; this._wall = false; this.body.vel.x = this.body.vel.z = 0; if (rammed) { this.shake(0.4, 250); this.sfx('clang', { pitch: 0.5 }); } this.setState('dazed'); }
      return;
    }
    if (s === 'beam') { this.stopH(dt); this.beam(dt, st); if (st > 3.2) { this._beam.visible = false; this.setState('dazed'); } return; }
    if (s === 'stars') {
      this.stopH(dt); const p = this.plr();
      const k=Math.floor((st-.1)/.43);
      if(p&&k>=0&&k<6&&k!==this._sk){
        this._sk=k;
        this.sky.icicle(_w.set(p.pos.x+Math.sin(st*9)*1.5,p.pos.y,p.pos.z+Math.cos(st*7)*1.5),.61);
      }
      if (st > 3) this.setState('circle'); return;
    }
    if (s === 'dazed') { this.stopH(dt); if (st > (this.phase2 ? 1.8 : 2.4)) this.setState('circle'); }
  }
  afterPhysics(dt) { if (this.state==='charge'&&this.wallHit(dt)) this._wall=true; }
  onHit(hit, ctx) {
    if (this.state === 'intro') this.setState('circle');
    if (this.state !== 'dazed') { this.sfx('chime', { pitch: 1.6, volume: 0.5 }); this.fx('sparkle', this.center?.() || this.pos.clone(), { count: 6 }); return true; } // deflected
    hit = soften(hit); const r = this.applyDamage({ ...hit, damage: (hit.damage ?? 1) * (isHeat(hit) ? 1.5 : 1) }, ctx);
    if (this.hp > 0 && this.hp <= this.maxHp / 2 && !this._p2) { this._p2 = true; toast(ctx, 'The Aurora Stag blazes brighter!'); this.setState('circle'); }
    return r;
  }
  onDeath() { this.hide();toast(this.ctx, 'The Aurora Stag bows and fades into the night sky. First Light returns!'); spawnPart(this.ctx, 'goal_star', _w.set(this.pos.x, this.pos.y + 1, this.pos.z), 0, { pop: true }); this.fx('confetti', this.center?.() || this.pos.clone(), { count: 40 }); }
  animate() { const s = this.state; const r = this.rig?.inner; if (r) r.rotation.x = s === 'aim' ? -0.15 : s === 'dazed' ? Math.sin(this.t * 8) * 0.05 : s === 'charge' ? 0.12 : 0; }
}
export const auroraStag = enemy('frost_aurora_stag', 'Aurora Stag', 'BOSS: a stag woven of northern light. Charges leave a burning aurora trail; while its antlers are dark (after a charge or a wall ram) it can be hurt. Phase 2: a sweeping antler beam to jump and falling stars', [2.4, 4.2, 3.4],
  { tags: ['boss', 'aurora', 'stag', 'light'], tier: 3, boss: true, max: 1, props: { hp: HP(14) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(4); const fur = kit.mat(0x6a7fd0, { emissive: 0x24306a, emissiveIntensity: 0.4 }), pale = kit.mat(0xd8e6ff, { emissive: 0x5a6ab0, emissiveIntensity: 0.3 });
    const body = kit.roundedBox(1.2, 1.1, 2.4, 0.45, fur); body.position.y = 1.9; r.inner.add(body);
    const chest = kit.blob(0.62, pale, undefined, 1, 1.1, 0.9); chest.position.set(0, 2.0, 1.05); r.inner.add(chest);
    const neck = kit.roundedBox(0.55, 1.1, 0.6, 0.2, fur); neck.position.set(0, 2.75, 1.25); neck.rotation.x = 0.5; r.inner.add(neck);
    const head = kit.roundedBox(0.6, 0.6, 1.0, 0.22, fur); head.position.set(0, 3.35, 1.6); r.inner.add(head);
    const nose = kit.roundedBox(0.36, 0.3, 0.3, 0.1, pale); nose.position.set(0, 3.25, 2.12); r.inner.add(nose);
    r.inner.add(eyesAt(F, 'glow', 0, 3.5, 2.05, 0.9));
    for (const [x, z] of [[-0.42, 0.85], [0.42, 0.85], [-0.42, -0.85], [0.42, -0.85]]) { const leg = kit.roundedBox(0.26, 1.5, 0.26, 0.1, fur); leg.position.set(x, 0, z); r.inner.add(leg); const hoof = kit.box(0.3, 0.18, 0.32, 0x2a2f55); hoof.position.set(x, 0, z + 0.02); r.inner.add(hoof); }
    const tail = kit.blob(0.25, pale); tail.position.set(0, 2.25, -1.3); r.inner.add(tail);
    const ant = kit.group(); ant.name = 'antlers'; ant.position.set(0, 3.65, 1.45); r.inner.add(ant);
    const cols = [0x8ff0d8, 0xc8a8ff, 0x7fd6ff];
    for (const sx of [-1, 1]) { for (let i = 0; i < 4; i++) { const m = glowM(kit, cols[i % 3], 0.8); const tine = kit.cyl(0.05, 0.09, 0.7 - i * 0.08, m, 6); tine.position.set(sx * (0.25 + i * 0.22), 0.3 + i * 0.25, -i * 0.12); tine.rotation.z = -sx * (0.6 - i * 0.12); ant.add(tine); const tip = ball(kit, 0.07, m); tip.position.set(sx * (0.36 + i * 0.26), 0.62 + i * 0.25, -i * 0.12); tip.castShadow = false; ant.add(tip); } }
    const cl = crystalCluster(kit, 0.4, 0x9fe8ff); cl.position.set(0, 2.5, -0.5); r.inner.add(cl);
    return r.root; }, AuroraStag);

export const BOSSES2 = [corniceKing, auroraStag];
