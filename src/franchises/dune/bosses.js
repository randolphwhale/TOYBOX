import {clearBossShots,floorDistance,homeLevel,impactRing,strikeGuide,surfaceHeight,surfaceLine,surfaceSite} from '../../parts/bossPath.js';
import {groundMark} from '../../play/arena.js';
// dune bosses: MB Sphinx of Riddles (answer by standing on the right glyph plate; a right answer stuns it so you can strike)
// and B Pharaoh Solstice (sun-shielded god-king: break the shield with a sunbeam - reflect his own beam with the Mirror Shield or
// route an altar's beam into him - or catch him resting; at half health he calls ECLIPSES that darken every sun altar).
import * as THREE from 'three';
import { fwd, yawOf, num } from '../../parts/enemies_base.js';
import { spawnPart, toWorld } from '../../parts/mech_util.js';
import { Foe, enemy, LOOT, toast } from './enemies.js';
import { BeamDraw, traceBeams } from './beams.js';
import { setEclipse } from './common.js';
import { D, C, glyph, GLYPHS, glyphBand, jackalHead, sunDisc, wrapBody, ball, cylC, coneC, torusC } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const bar = (hp, max) => '■'.repeat(Math.max(0, Math.ceil(hp))) + '□'.repeat(Math.max(0, Math.ceil(max - Math.max(0, hp))));

// ============================================================ MB: Sphinx of Riddles
const RIDDLES = [
  ['sun', 'I rise in the east and rest in the west; I warm every dune, yet no hand can hold me.'],
  ['moon', 'I wax and I wane, I silver the night, and all of my glow is borrowed light.'],
  ['eye', 'I watch without sleeping and weep without sorrow; two of me guard every face.'],
  ['scarab', 'Armoured in blue, on six small feet, I roll the morning sun down the street.'],
  ['wave', 'I run with no legs, I murmur with no mouth, and the great river carries me south.'],
  ['feather', 'Weighed against a heart, lighter than a sigh, I ride the desert wind on high.'],
  ['loop', 'A circle on a cross, a handle made of life: which key opens every door?'],
  ['star', 'A thousand of me glitter, yet I vanish when the sun comes home.'],
];
const PLATES = [[-4, 7], [0, 8], [4, 7]];
class Sphinx extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.6, height: 3.6, hp: 3, heavy: true, stompable: false, contactDamage: 1, loot: 'dune_token' }); this.isBoss = true; this.gravity = 40;
    this.hp = this.maxHp = Math.round(num(this.props.hp, 3)); this.setState('intro'); this.order = []; this.ans = 0; this.standT = 0; this.asked = 0;
    const o = this.object3D; this.head = o.getObjectByName('head'); this.paw = o.getObjectByName('paw'); this.plates = PLATES.map((_, i) => o.getObjectByName('plate' + i)); this.halo = o.getObjectByName('halo');
  }
  onActiveChange(on){if(!on){this.roarCue?.hide();clearBossShots(this)}}
  dispose(){clearBossShots(this);super.dispose()}
  immune() { return this.state !== 'stunned'; }
  plateWorld(i, out) { const [x, z] = PLATES[i]; toWorld(this, _u.set(x, 0, z), out);
    if(this.gravityFrame?.orbit)out.copy(groundMark(this,out).local);
    return out; }
  ask(ctx) {
    const pool = RIDDLES.map((r, i) => i).filter((i) => i !== this.lastR); const ri = pool[Math.floor(Math.random() * pool.length)]; this.lastR = ri;
    const right = RIDDLES[ri][0]; const others = GLYPHS.filter((g) => g !== right).sort(() => Math.random() - 0.5).slice(0, 2);
    this.order = [right, ...others].sort(() => Math.random() - 0.5); this.ans = this.order.indexOf(right);
    this.plates.forEach((pl, i) => pl?.children.forEach((c) => { if (c.userData.glyph) c.visible = c.userData.glyph === this.order[i]; }));
    toast(ctx, '☀ The Sphinx asks: "' + RIDDLES[ri][1] + '" Stand on the answer!'); this.sfx('roar', { pitch: 0.7 }); this.asked++;
    this.setState('ask'); this.standT = 0; this.onPlate = -1;
  }
  think(dt, ctx) {
    this.stopH(dt, 60); const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'intro') { if (d < 16 && Math.abs(this.playerDY()) < 6) { toast(ctx, 'The Sphinx of Riddles stirs: "Answer true, little runner, or be swept away!"'); this.setState('pause'); } return; }
    if (this.state === 'pause') { if (this.stateT > 2.5) this.ask(ctx); return; }
    if (this.state === 'ask') {
      let on = -1; if (p && p.grounded !== false) for (let i = 0; i < 3; i++) { const w = this.plateWorld(i, _w); if (p.pos.distanceTo(w)<1.3*this.sc) { on = i; break; } }
      if (on !== this.onPlate) { this.onPlate = on; this.standT = 0; } else if (on >= 0) this.standT += dt;
      if (on >= 0 && this.standT > 0.6) {
        if (on === this.ans) { toast(ctx, 'Correct! The Sphinx reels - strike its head!'); this.sfx('unlock'); this.fx('sparkle', this.plateWorld(on, _w).clone().addScaledVector(this.plateUp?.[on]||new THREE.Vector3(0,1,0),1), { count: 20, color: 0xffd65a }); this.setState('stunned'); }
        else { toast(ctx, 'Wrong! The Sphinx roars!'); this.setState('punish'); }
      } else if (this.stateT > num(this.props.time, 14)) { toast(ctx, 'Too slow! The sands answer for you...'); this.setState('punish'); }
      return;
    }
    if (this.state === 'punish') {
      if(!this._blasted){
        this.roarCue??=impactRing(this,0xff641e);
        this.roarCue.draw(this.pos,13*this.sc,.42+this.stateT*.85);
      }
      if (this.stateT > 0.6 && !this._blasted) { this._blasted = true; this.roarCue?.hide(); this.sfx('pound'); this.shake(0.5, 300); this.fx('ring', this.pos.clone(), { size: 12, color: 0xedcf8e }); this.fx('dust', this.pos.clone(), { count: 30, color: 0xedcf8e });
        if(p){
          const orbit=this.gravityFrame?.orbit;
          const dy=orbit?surfaceHeight(this,p.pos)-surfaceHeight(this):this.playerDY();
          if(floorDistance(this,p.pos)<13*this.sc&&Math.abs(dy)<2){
            const normal=ctx.worldRef?.gravity?.aimPoint(p,1,new THREE.Vector3()).sub(p.pos)||new THREE.Vector3(0,1,0);
            const velocity=p.pos.clone().sub(this.pos).projectOnPlane(normal).normalize().multiplyScalar(12).addScaledVector(normal,9);
            this.hurtPlayer(1,3);p.launch?.(velocity,{lockMs:300});
          }
        }
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.shoot('dune_sand_bomb', this.center().clone().setY(this.pos.y + 3), new THREE.Vector3(Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6).normalize(), 0.8); } }
      if (this.stateT > 2) { this._blasted = false; this.ask(ctx); }
      return;
    }
    if (this.state === 'stunned') { if (this.stateT > num(this.props.stun, 4.5)) { toast(ctx, 'The Sphinx recovers...'); this.setState('pause'); } return; }
  }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'stunned' || this.dying || this.dead || this.invuln > 0) { if (!this.dying && !this.dead) { this.sfx('clang', { pitch: 0.8 }); this.fx('sparkle', this.center(), { count: 4, color: 0xffffff }); } return false; }
    this.hp -= 1; this.hurtFlash(); this.invuln = 0.6; this.sfx('roar', { pitch: 1.2 }); this.shake(0.3, 200);
    toast(ctx, 'Sphinx of Riddles ' + bar(this.hp, this.maxHp));
    if (this.hp <= 0) { this.die('poof', hit); return true; }
    this.setState('pause'); return true;
  }
  onDeath(style, hit) { this.onActiveChange(false); super.onDeath(style, hit); toast(this.ctx, 'The Sphinx bows: "Wise runner, the way is open."'); const ch = this.props.channel; if (ch) try { this.ctx.signals?.set(ch, true); } catch (e) {} this.fx('sparkle', this.center(), { count: 40, color: 0xffd65a }); }
  animate(dt) {
    const st = this.state === 'stunned'; if (this.head) { this.head.rotation.x += ((st ? 0.6 : 0) - this.head.rotation.x) * Math.min(1, dt * 5); this.head.position.y += ((st ? 2.4 : 2.9) - this.head.position.y) * Math.min(1, dt * 5); this.head.rotation.z = st ? Math.sin(this.t * 6) * 0.08 : 0; }
    if (this.paw) this.paw.rotation.x = this.state === 'punish' && this.stateT < 0.8 ? -Math.sin(Math.min(1, this.stateT / 0.6) * Math.PI) * 1.2 : 0;
    this.plateUp??=[];
    this.plates.forEach((pl,i)=>{
      if(!pl)return;
      const charge=this.state==='ask'&&this.onPlate===i?Math.min(1,this.standT/.6):0;
      for(const cell of pl.children)if(cell.userData.tick!=null)cell.visible=cell.userData.tick<charge;
      const [x,z]=PLATES[i],lift=this.state==='ask'&&i===this.onPlate?-.015:.035;
      if(!this.gravityFrame?.orbit){pl.position.set(x,lift,z);pl.quaternion.identity();return}
      const mark=groundMark(this,toWorld(this,_u.set(x,0,z),_w));
      this.plateUp[i]=mark.up;
      const y=new THREE.Vector3(0,1,0);
      pl.position.copy(mark.local).addScaledVector(mark.up,lift).sub(this.pos).applyAxisAngle(y,-this.yaw).divide(this.scale);
      pl.quaternion.setFromUnitVectors(y,mark.up.clone().applyAxisAngle(y,-this.yaw));
    });
    if (this.halo) { this.halo.visible = this.state === 'ask'; this.halo.rotation.z += dt; }
  }
}
export const sphinx = enemy('dune_sphinx_of_riddles', 'Sphinx of Riddles', 'MINI-BOSS: a colossal lapis-maned sphinx asks riddles; answer by standing on the matching glyph plate in front of it. Right = it reels (strike!), wrong = sand blast. Leave 8 m ahead for the plates. They follow curved ground on planets.', [4, 4.5, 6],
  { tier: 2, boss: true, tags: ['boss', 'miniboss', 'sphinx', 'riddle', 'puzzle'], props: { hp: { type: 'number', label: 'Riddles to win', default: 3, min: 1, max: 8, step: 1 }, time: { type: 'number', label: 'Answer time (s)', default: 14, min: 4, max: 60, step: 1 }, stun: { type: 'number', label: 'Stun time (s)', default: 4.5, min: 1, max: 15, step: 0.5 }, channel: { type: 'channel', label: 'Channel on when defeated', default: '' }, loot: LOOT('dune_token') } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(3.6); const g = r.inner;
    g.add(F.panel(4.2, 0.4, 6.4, 'stoneDark', 0.08)); const b = glyphBand(kit, 4, 0.25); b.position.set(0, 0.08, 3.21); g.add(b);
    const body = kit.roundedBox(2.6, 1.6, 4.4, 0.6, F.m('sand')); body.position.set(0, 0.4, -0.6); g.add(body);
    for (const sx of [-1, 1]) { const leg = kit.roundedBox(0.8, 0.6, 2.2, 0.25, F.m('sand')); leg.position.set(sx * 0.9, 0.4, 2.0); g.add(leg); for (let i = 0; i < 3; i++) { const c = coneC(kit, 0.08, 0.22, F.m('gold'), 5); c.rotation.x = Math.PI / 2; c.position.set(sx * 0.9 + (i - 1) * 0.22, 0.55, 3.15); g.add(c); } }
    const paw = named(kit.group(), 'paw'); paw.position.set(0.9, 0.7, 1.0); g.add(paw);
    const tail = kit.cyl(0.1, 0.14, 1.8, F.m('sand'), 8); tail.rotation.z = 1.3; tail.position.set(1.0, 0.9, -2.8); g.add(tail);
    const head = named(kit.group(), 'head'); head.position.set(0, 2.9, 1.3); g.add(head);
    const mane = kit.roundedBox(2.2, 2.2, 0.8, 0.3, F.m('lapis')); mane.position.set(0, -1.0, -0.4); head.add(mane); for (let i = 0; i < 6; i++) { const s = kit.box(2.24, 0.1, 0.82, F.m('gold')); s.position.set(0, -0.8 + i * 0.32, -0.4); head.add(s); }
    const face = kit.roundedBox(1.2, 1.3, 0.8, 0.3, F.m('sand')); face.position.set(0, -0.6, 0.1); head.add(face); const nose = kit.box(0.2, 0.35, 0.2, F.m('sandDark')); nose.position.set(0, -0.3, 0.55); head.add(nose);
    const beard = kit.cyl(0.12, 0.2, 0.7, F.m('lapis'), 6); beard.position.set(0, -1.25, 0.4); head.add(beard); const crown = kit.cyl(0.4, 0.55, 0.6, F.m('gold'), 12); crown.position.set(0, 0.6, 0); head.add(crown); const cb = kit.cyl(0.42, 0.42, 0.12, F.m('lapis'), 12); cb.position.y = 0.8; head.add(cb);
    const e = F.eyes('slit'); e.position.set(0, 0.2, 0.52); head.add(e); for (const sx of [-1, 1]) { const ln = kit.box(0.35, 0.05, 0.04, F.m('obsidian')); ln.position.set(sx * 0.28, 0.07, 0.53); head.add(ln); }
    const halo = named(kit.group(), 'halo'); halo.position.set(0, 1.5, -0.2); halo.visible = false; head.add(halo); for (let i = 0; i < 12; i++) { const ray = kit.box(0.08, 0.5, 0.05, F.g('glow', 1)); ray.geometry.translate(0, 1.3, 0); ray.rotation.z = (i / 12) * Math.PI * 2; halo.add(ray); }
    // answer plates (in front, on the ground; children of the root so they don't squash with the rig)
    PLATES.forEach(([x, z], i) => { const pl = named(kit.group(), 'plate' + i); pl.position.set(x, 0.02, z); r.root.add(pl); pl.add(F.panel(2.4, 0.12, 2.4, 'stoneDark', 0.04)); const ring = kit.torus(1.05, 0.06, F.g('turq', 0.6)); ring.geometry.translate(0, -1.11, 0); ring.rotation.x = Math.PI / 2; ring.position.y = 0.13; pl.add(ring);
      // Fill a collar around the selected answer during the required hold.
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6,tick=kit.box(.32,.052,.12,F.g('glow',1));
        tick.position.set(.96*Math.sin(a),.198,.96*Math.cos(a));
        tick.rotation.y=a;tick.visible=false;tick.userData.tick=j/12;
        pl.add(tick);
      }
      GLYPHS.forEach((gname, k) => { const gl = glyph(kit, gname, 1.5, 'gold'); gl.rotation.x = -Math.PI / 2; gl.position.set(0, 0.14, 0.7); gl.userData.glyph = gname; gl.visible = k === i; pl.add(gl); }); });
    return r.root; }, Sphinx);

// ============================================================ B: Pharaoh Solstice
class Pharaoh extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 2.6, hp: 12, gravity: 0, heavy: true, stompable: true, contactDamage: 1, loot: 'goal_star' }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 12); this.setState('intro'); this.shield = true; this.cycle = 0; this.draw = null; this.sweepA = 0; this.adds = [];
    const o = this.object3D; this.aura = o.getObjectByName('aura'); this.disc = o.getObjectByName('disc'); this.armL = o.getObjectByName('armL'); this.armR = o.getObjectByName('armR'); this.alt = num(this.props.altitude, 3.5);
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  onBeam(b, ctx) { if (this.shield && this.state !== 'intro' && this.state !== 'dead') { this.breakShield(ctx, 'Your sunbeam shatters his solar shield!'); } }
  breakShield(ctx, msg) { this.shield = false; this.setState('stunned'); this.cancelCast(); toast(ctx, msg); this.sfx('break', { pitch: 0.6 }); this.fx('sparkle', this.center(), { count: 30, color: 0xffd65a }); this.shake(0.4, 300); }
  endBeam() { this.draw?.hide();this.rayCue?.hide(); }
  cancelCast(){
    this.endBeam();
    if(this._ecl||this.ctx._duneEclipse?.src.has(this))setEclipse(this.ctx,this,false);
    this._ecl=this._fired=false;
  }
  dismiss(){
    this.cancelCast();clearBossShots(this);
    if(!this.ctx.worldRef?._disposed)for(const e of this.adds)if(e&&e.alive!==false&&!e.dead)this.ctx.despawn?.(e);
    this.adds.length=0;
  }
  onActiveChange(on){
    if(on)return;
    this.dismiss();
    if(this.shield&&this.state!=='intro')this.setState('choose');
  }
  hover(dt, speed = 3) { const p = this.plr(); const a = this.t * 0.4; const R = 5; const cx = this.home.x + Math.cos(a) * R, cz = this.home.z + Math.sin(a) * R; this.flyTo(dt, cx, homeLevel(this) + this.alt + Math.sin(this.t * 1.5) * 0.4, cz, speed, 2); if (p) this.turnToPlayer(4, dt); }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v); const s = this.state, st = this.stateT;
    if (s === 'intro') { this.body.vel.set(0, 0, 0); if (d < 18 && Math.abs(this.playerDY()) < 8) { toast(ctx, 'PHARAOH SOLSTICE: "Kneel before the longest day!" (Turn his sunlight against him)'); this.sfx('roar', { pitch: 0.6 }); this.setState('choose'); } return; }
    if (s === 'choose') { this.hover(dt); if (st > (this.phase2 ? 1.0 : 1.6)) { this.cycle++; const c = this.cycle;
        const next = c % 4 === 0 ? 'rest' : this.phase2 && c % 4 === 2 ? (c % 8 === 2 ? 'eclipse' : 'summon') : c % 2 ? 'sweep' : 'flares'; this.setState(next); if (next === 'sweep') { this.sweepA = -1.0; this.sfx('magic', { pitch: 0.5 }); } } return; }
    if (s === 'sweep') {
      this.body.vel.multiplyScalar(Math.pow(.9,60*dt));
      if(st<.8){
        this.turnToPlayer(4,dt);
        this.rayCue??=strikeGuide(this,0xf39631,0xffea62);
        const yaw=this.yaw+this.sweepA;
        this.rayCue.draw(surfaceLine(this,yaw,Math.min(18,Math.max(5,d+1)),this.gravityFrame?.orbit ? .1 : homeLevel(this)-this.pos.y+.1),yaw,.42,.33+st*.65);
        return;
      }
      this.rayCue?.hide();
      if (!this.draw) this.draw = new BeamDraw(ctx);
      this.sweepA += dt * (this.phase2 ? 0.9 : 0.65); const yaw = this.yaw + this.sweepA; const o = this.center().clone().setY(this.pos.y + 2.0); const tgtY = p ? ctx.worldRef?.gravity?.aimPoint(p,.85,_u).y ?? p.pos.y+.85 : this.pos.y-2;
      const dist = Math.max(3, d); const dir = _w.set(Math.sin(yaw) * dist, tgtY - o.y, Math.cos(yaw) * dist).normalize();
      this.draw.begin(); traceBeams(ctx, this, o, dir, 'gold', 1, this.draw, { scorch: true }); this.draw.end(); if(this.state!==s)this.endBeam(); if (this._scorchCd > 0) this._scorchCd -= dt;
      if (this.state===s&&this.sweepA > 1.0) { this.endBeam(); this.setState('choose'); }
      return;
    }
    if (s === 'flares') { this.hover(dt, 2); if (st > 0.5 && !this._fired) { this._fired = true; const n = this.phase2 ? 10 : 7; const o = this.center().clone().setY(this.pos.y + 1.6); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + this.t; this.shoot('dune_sun_spark', o, new THREE.Vector3(Math.sin(a), -0.25, Math.cos(a)).normalize(), 0.9); } if (p) this.shoot('dune_solar_orb', o, this.aimAt(o).clone()); this.sfx('zap', { pitch: 0.7 }); } if (st > 1.6) { this._fired = false; this.setState('choose'); } return; }
    if (s === 'summon') { this.hover(dt, 1.5); if (st > 0.6 && !this._fired) { this._fired = true; this.adds = this.adds.filter((e) => e && !e.dead); for (let i = this.adds.length; i < 3; i++) { const a = Math.random() * Math.PI * 2; const e = spawnPart(ctx, 'dune_bandage_dancer', surfaceSite(this,_u.set(this.home.x + Math.sin(a) * 6, this.home.y, this.home.z + Math.cos(a) * 6),.5), a, { loot: 'none' }); if (e) this.adds.push(e); } toast(ctx, 'Pharaoh Solstice summons his tomb dancers!'); this.sfx('magic', { pitch: 0.4 }); } if (st > 1.5) { this._fired = false; this.setState('choose'); } return; }
    if (s === 'eclipse') { this.hover(dt, 2.5); if (!this._ecl) { this._ecl = true; setEclipse(ctx, this, true); this.sfx('whoosh', { pitch: 0.3 }); } if (st > 1 && Math.floor(st * 1.5) !== Math.floor((st - dt) * 1.5)) { const o = this.center().clone().setY(this.pos.y + 1.6); if (p) this.shoot('dune_solar_orb', o, this.aimAt(o).clone(), 1.2); } if (st > 6) { this._ecl = false; setEclipse(ctx, this, false); this.setState('choose'); } return; }
    if (s === 'rest' || s === 'stunned') {
      if (s === 'rest' && this.shield) { this.shield = false; toast(ctx, 'The Pharaoh lands to drink the sun - his shield is down!'); }
      const gy = homeLevel(this) + 0.05; this.flyTo(dt, this.pos.x, gy, this.pos.z, 6, 4); if (this.pos.y < gy + 0.1) this.body.vel.y = 0;
      if (Math.random() < dt * 4) this.fx('sparkle', this.center(), { count: 2, color: 0xffd65a });
      if (st > (s === 'rest' ? 3.5 : 5)) { this.shield = true; this.sfx('magic', { pitch: 1.2 }); this.setState('choose'); }
      return;
    }
  }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    if (this.shield) { if (hit?.element === 'light' && this.state !== 'intro') { this.breakShield(ctx, 'Sunfire breaks his shield!'); return true; } this.sfx('clang', { pitch: 1.6 }); this.fx('sparkle', this.center(), { count: 6, color: 0xffd65a }); return false; }
    if (this.invuln > 0) return false; let dmg = hit?.damage ?? 1; if (hit?.kind === 'stomp' || hit?.kind === 'pound') dmg = Math.max(2, dmg); if (hit?.kind === 'explosion') dmg = Math.max(2, dmg); if (hit?.kind === 'star' || hit?.kind === 'crush') dmg = 3;
    const was2 = this.phase2; this.hp -= dmg; this.hurtFlash(); this.poke(-0.4); this.invuln = 0.4; this.sfx('roar', { pitch: 1.3 });
    toast(ctx, 'Pharaoh Solstice ' + bar(this.hp, this.maxHp));
    if (this.hp <= 0) { setEclipse(ctx, this, false); this.endBeam(); this.die('poof', hit); return true; }
    if (!was2 && this.phase2) { toast(ctx, 'PHARAOH SOLSTICE: "Then let the sun be swallowed!" (Eclipses & summons)'); this.shield = true; this.setState('choose'); this.cycle = 1; }
    return true;
  }
  onStomp(player, ctx) { this.bouncePlayer(14); if (!this.shield) this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); else this.sfx('clang', { pitch: 1.6 }); }
  onTouch(player) { if (this.shield) this.hurtPlayer(1, 2); }
  onDeath(style, hit) { super.onDeath(style, hit); toast(this.ctx, 'Pharaoh Solstice fades into a gentle sunset. The dunes are free!'); this.dismiss(); this.fx('sparkle', this.center(), { count: 50, color: 0xffd65a }); }
  animate(dt) {
    if (this.aura) { this.aura.visible = this.shield; this.aura.rotation.y += dt; this.aura.scale.setScalar(1 + Math.sin(this.t * 4) * 0.04); }
    if (this.disc) this.disc.rotation.z += dt * (this.shield ? 1.5 : 0.2);
    const cast = this.state === 'sweep' || this.state === 'flares' || this.state === 'eclipse'; const k = cast ? -2.4 : -0.3 + Math.sin(this.t * 2) * 0.15;
    if (this.armL) this.armL.rotation.x = k; if (this.armR) this.armR.rotation.x = this.state === 'summon' ? -2.8 : k;
    this.rig.spin.rotation.x = this.state === 'stunned' ? 0.35 : 0;
  }
  dispose() { this.dismiss();this.draw?.dispose();super.dispose(); }
}
export const pharaoh = enemy('dune_pharaoh_solstice', 'Pharaoh Solstice', 'BOSS: the sun-crowned god-king floats behind a solar shield. Shatter it with a sunbeam (reflect his sweeping beam with the Mirror Shield, or aim an altar beam at him) or strike while he rests; at half health he summons dancers and ECLIPSES the altars', [2, 3.4, 2],
  { tier: 3, boss: true, tags: ['boss', 'pharaoh', 'king', 'sun', 'flying'], props: { hp: { type: 'number', label: 'HP', default: 12, min: 3, max: 60, step: 1 }, altitude: { type: 'number', label: 'Hover height', default: 3.5, min: 1, max: 12, step: 0.5 }, loot: LOOT('goal_star') } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(2.6); const g = r.inner;
    const robe = kit.cyl(0.55, 0.85, 1.5, F.m('linen'), 14); g.add(robe); const kilt = kit.cyl(0.6, 0.75, 0.5, F.m('gold'), 14); kilt.position.y = 0.6; g.add(kilt); for (let i = 0; i < 7; i++) { const st = kit.box(0.06, 0.5, 0.02, F.m('lapis')); const a = (i / 7) * Math.PI - Math.PI / 2; st.position.set(Math.sin(a) * 0.66, 0.6, Math.cos(a) * 0.66); st.rotation.y = a; g.add(st); }
    const chest = kit.roundedBox(0.9, 0.7, 0.55, 0.2, F.m('sand')); chest.position.y = 1.45; g.add(chest); const coll = kit.cyl(0.62, 0.55, 0.22, F.m('lapis'), 16); coll.position.y = 1.95; g.add(coll); for (let i = 0; i < 3; i++) { const cb = kit.cyl(0.6 - i * 0.04, 0.6 - i * 0.04, 0.04, F.m('gold'), 16); cb.position.y = 1.97 + i * 0.07; g.add(cb); }
    const hd = kit.sphere(0.3, F.m('sand')); hd.position.y = 2.1; g.add(hd); const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 2.42, 0.27); g.add(e); const beard = kit.cyl(0.05, 0.08, 0.35, F.m('gold'), 6); beard.position.set(0, 1.92, 0.24); g.add(beard);
    const nem = kit.roundedBox(0.75, 0.55, 0.6, 0.15, F.m('gold')); nem.position.set(0, 2.25, -0.05); g.add(nem); for (let i = 0; i < 4; i++) { const st = kit.box(0.77, 0.05, 0.62, F.m('lapis')); st.position.set(0, 2.32 + i * 0.11, -0.05); g.add(st); } for (const sx of [-1, 1]) { const lap = kit.box(0.2, 0.6, 0.12, F.m('gold')); lap.position.set(sx * 0.32, 1.65, 0.12); g.add(lap); }
    const disc = named(sunDisc(kit, 0.6, 1), 'disc'); disc.position.set(0, 3.1, -0.2); g.add(disc); 
    for (const sx of [-1, 1]) { const a = named(kit.group(), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.6, 1.75, 0); g.add(a); const arm = kit.capsule(0.12, 0.6, F.m('sand')); arm.rotation.x = Math.PI; arm.position.y = 0.0; a.add(arm); const cuff = kit.cyl(0.15, 0.15, 0.12, F.m('gold'), 10); cuff.position.y = -0.55; a.add(cuff);
      if (sx > 0) { const staff = kit.cyl(0.04, 0.04, 1.8, F.m('gold'), 6); staff.position.set(0, -1.3, 0.2); a.add(staff); const tip = ball(kit, 0.12, F.g('turq', 1)); tip.position.set(0, 0.5, 0.2); a.add(tip); } }
    const aura = named(kit.group(), 'aura'); aura.position.y = 1.4; g.add(aura); const sh = ball(kit, 1.5, kit.mat(0xffd65a, { transparent: true, opacity: 0.18, emissive: 0xffb020, emissiveIntensity: 0.5 }), undefined, 24); sh.castShadow = false; aura.add(sh);
    for (let i = 0; i < 3; i++) { const t = torusC(kit, 1.55, 0.03, F.g('glow', 1)); t.rotation.set(Math.PI / 2 + i * 0.6, i * 1.1, 0); aura.add(t); } return r.root; }, Pharaoh);

export const BOSSES = [sphinx, pharaoh];
