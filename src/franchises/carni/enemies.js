// carni enemies: Juggle Jack, Stilt Strider, Cannon Clown, Pie Flinger, Mirror Mime, Tightrope Tabby, Popcorn Popper (+ the
// Popcorn Kettle that pops them out), Strongbot, Balloon Hound, Tin Drummer (wind-up: wind it while it is run down and it
// marches FOR you), Hoop Lion, Gallery Duck, Wobble Cyclist. Enemy projectiles live here too.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { defineProjectile } from '../../systems/api.js';
import { batContact } from '../../systems/batting.js';
import { K, C, FR, ball, cylC, coneC, torusC, clownHead, jugglePin, pie, dumbbell, stripeCone, stripeCyl, bulbRow, windKey, windPips, bulb } from './models.js';
import { Winder, toast, tellOnce } from './windup.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const LETHAL = new Set(['star', 'crush', 'shell']);
const named = (o, n) => { o.name = n; return o; };

// ---------------------------------------------------------------- shared foe base
export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = o.weak || {};
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? 'carni_ticket'; this.speed = num(this.props.speed, o.speed ?? 2);
    if (o.gravity === 0) this.gravity = 0;
  }
  immune(hit) { return false; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    const k = hit?.kind;
    if (this.immune(hit)) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff }); this.poke(-0.3); return false; }
    if (LETHAL.has(k) && !this.isBoss && !this.tough) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0) return false;
    let d = (hit?.damage ?? 1) * (this.weak[k] ?? 1) * (this.resist[k] ?? 1); const el = hit?.element; if (el && el !== k) d *= (this.weak[el] ?? 1) * (this.resist[el] ?? 1);
    if (k === 'stomp' || k === 'dive' || k === 'head') d = Math.max(d, 1); if (k === 'pound' || k === 'explosion') d = Math.max(d, 2);
    if (LETHAL.has(k)) d = Math.max(d, 3);
    if (d <= 0) { this.sfx('clang'); this.poke(-0.2); return false; }
    this.hp -= d; this.hurtFlash(); this.poke(-0.6); this.invuln = this.isBoss ? 0.5 : 0.22;
    if (!this.heavy && hit?.dir && this.body && !this.noPhysics && this.hp > 0) { const kb = hit.knock ?? 3; this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; if (this.gravity > 0) { this.body.vel.y = Math.max(this.body.vel.y, 4); this.body.grounded = false; } }
    if (this.hp <= 0) this.die(styleFor(k), hit); else this.onHurt?.(hit);
    return true;
  }
  onDeath(style, hit) { const l = this.props.loot ?? this.loot; if (l && l !== 'none') spawnPart(this.ctx, l, _v.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0, { pop: true, popHeight: 1.2 }); this.onDefeat?.(style, hit); }
  chase(dt, speed, sign = 1, rate = 6) {
    const d = this.toPlayer(_v); if (d === Infinity) { this.stopH(dt); return d; }
    this.turnToward(yawOf(_v.x * sign, _v.z * sign), rate, dt);
    if (this.gravity > 0 && this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt, 40); else this.walk(speed);
    return d;
  }
  goTo(dt, x, z, speed, rate = 6) { const dx = x - this.pos.x, dz = z - this.pos.z; const d = Math.hypot(dx, dz); if (d < 0.3) { this.stopH(dt); return d; } this.turnToward(yawOf(dx, dz), rate, dt); this.walk(speed); return d; }
  patrol(dt, speed = this.speed) {
    if (this._turn > 0) { this._turn -= dt; this.stopH(dt, 40); this.turnToward(this._tgt, 8, dt); return; }
    this.walk(speed);
    const dist = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z), R = num(this.props.patrol, 4);
    const out = (this.pos.x - this.home.x) * Math.sin(this.yaw) + (this.pos.z - this.home.z) * Math.cos(this.yaw) > 0;
    if ((this.body.grounded && this.ledgeAhead(0.4)) || (dist > R && out) || this._wall) { this._wall = false; this._turn = 0.35; this._tgt = this.yaw + Math.PI; this.poke(-0.4); }
  }
  afterPhysics(dt) { if (this.gravity > 0 && this.wallHit(dt)) this._wall = true; }
  strike(r = 2, arcCos = 0.2, n = 1, kb = 1.2) {
    const p = this.plr(); if (!p) return false; const d = this.toPlayer(_v);
    if (d > r || Math.abs(p.pos.y - this.pos.y) > 1.8 + this.body.height * 0.3) return false;
    if (d > 0.4 && (fwd(this.yaw).x * _v.x + fwd(this.yaw).z * _v.z) < arcCos) return false;
    return this.hurtPlayer(n, kb);
  }
  aimAt(from, out = _u, lead = 0.9) { const p = this.plr(); if (!p) return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); return out.set(p.pos.x - from.x, p.pos.y + lead - from.y, p.pos.z - from.z).normalize(); }
  shoot(id, from, dir, mul = 1) { try { return this.ctx.combat?.fire?.(id, { from, dir, owner: this, speedMul: mul }); } catch (e) { return null; } }
  flyTo(dt, x, y, z, speed, rate = 4) { _w.set(x - this.pos.x, y - this.pos.y, z - this.pos.z); const d = _w.length(); if (d > 0.05) { _w.multiplyScalar(speed / d); const v = this.body.vel; const k = Math.min(1, dt * rate); v.x += (_w.x - v.x) * k; v.y += (_w.y - v.y) * k; v.z += (_w.z - v.z) * k; if (Math.hypot(_w.x, _w.z) > 0.1) this.turnToward(yawOf(_w.x, _w.z), 6, dt); } return d; }
}
// lob direction for speed v under gravity g from `from` to `to`
export function lobDir(from, to, v, g, out = new THREE.Vector3()) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y; const d = Math.hypot(dx, dz) || 1; const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2); const th = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  return out.set((dx / d) * Math.cos(th), Math.sin(th), (dz / d) * Math.cos(th));
}
export const LOOT = (d = 'carni_ticket') => ({ type: 'select', label: 'Drops', options: ['none', 'carni_ticket', 'carni_golden_ticket', 'carni_cotton_candy', 'carni_spare_spring', 'carni_brass_key', 'carni_prize_plush', 'carni_token', 'goal_star'], default: d });
export const HP = (d) => ({ type: 'number', label: 'HP', default: d, min: 1, max: 60, step: 1 });
export const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 14, step: 0.5 });
const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: ['carnival', ...(extra.tags || [])], hidden: !!extra.hidden, boss: !!extra.boss,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max,
});

// ---------------------------------------------------------------- pie splat on the HUD edge (DOM under #ui, self-removing)
export function pieSplat(ctx) {
  try {
    if (typeof document === 'undefined') return; const root = document.getElementById('ui'); if (!root) return;
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div'); const side = Math.floor(Math.random() * 4); const sz = 160 + Math.random() * 140;
      const pos = side === 0 ? `left:${-sz * 0.35}px;top:${10 + Math.random() * 70}%` : side === 1 ? `right:${-sz * 0.35}px;top:${10 + Math.random() * 70}%` : side === 2 ? `top:${-sz * 0.35}px;left:${10 + Math.random() * 70}%` : `bottom:${-sz * 0.35}px;left:${10 + Math.random() * 70}%`;
      el.style.cssText = `position:absolute;${pos};width:${sz}px;height:${sz * 0.85}px;pointer-events:none;z-index:4;border-radius:46% 54% 40% 60% / 55% 45% 55% 45%;background:radial-gradient(circle at 40% 40%,#fffdf4 0 40%,#f6ecd2 60%,#e8d6a8 100%);box-shadow:0 0 0 10px rgba(255,250,235,.85),${sz * 0.3}px ${sz * 0.1}px 0 -${sz * 0.25}px #fff8e6,-${sz * 0.25}px ${sz * 0.3}px 0 -${sz * 0.28}px #fff8e6;opacity:.95;transition:opacity 1.4s ease, transform 3s ease-in;transform:rotate(${Math.random() * 360}deg)`;
      const cherry = document.createElement('div'); cherry.style.cssText = 'position:absolute;left:44%;top:40%;width:18%;height:18%;border-radius:50%;background:#e0303a;box-shadow:inset -4px -4px 0 #9a1020'; el.appendChild(cherry);
      root.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; el.style.transform += ' translateY(40px)'; }, 2200 + i * 200);
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 3800 + i * 200);
    }
    tellOnce(ctx, 'pie', 'SPLAT! Cream pie in the face!');
  } catch (e) {}
}

// ---------------------------------------------------------------- enemy projectiles
const PJ = (spec) => defineProjectile({ franchise: FR, ...spec });
const centered = (kit, o, y) => { o.position.y = y; return kit.group(o); };
export const pinProj = PJ({ id: 'carni_juggle_pin', speed: 13, gravity: 16, radius: 0.28, life: 3, spin: 12, pitch: false, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: C.white,
  buildMesh: (kit) => { const p = jugglePin(kit, 0.6); p.position.y = -0.1; p.rotation.z = 0.6; return kit.group(p); } });
export const pieProj = PJ({ id: 'carni_cream_pie', speed: 12, gravity: 16, radius: 0.3, life: 3, spin: 0, hit: { kind: 'water', damage: 1, knock: 2 }, color: C.cream,
  onImpact: (proj, info, ctx) => { if (info?.entity && info.entity === ctx.player) pieSplat(ctx); try { ctx.particles?.burst('splash', info.point, { count: 10, color: 0xfff6e6 }); } catch (e) {} },
  buildMesh: (kit) => { const p = pie(kit, 0.26); return kit.group(p); } });
export const dumbbellProj = PJ({ id: 'carni_thrown_dumbbell', speed: 14, gravity: 18, radius: 0.5, life: 3, spin: 6, hit: { kind: 'blunt', damage: 1, knock: 8 }, splash: 1.6, color: C.ink,
  buildMesh: (kit) => centered(kit, dumbbell(kit, 1.0, 0.24), 0) });
export const duckSquirt = PJ({ id: 'carni_duck_squirt', speed: 16, gravity: 6, radius: 0.18, life: 1.5, hit: { kind: 'water', damage: 1, element: 'water', knock: 3 }, trail: 'bubble', color: C.water,
  buildMesh: (kit) => centered(kit, ball(kit, 0.16, C.water, { transparent: true, opacity: 0.75 }), 0.16) });
export const hatProj = PJ({ id: 'carni_top_hat', speed: 15, radius: 0.45, life: 2.4, returns: true, spin: 14, pitch: false, hit: { kind: 'slash', damage: 1, knock: 5 }, color: C.ink,
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); g.add(kit.cyl(0.45, 0.45, 0.04, F.m('ink'), 16)); const c = kit.cyl(0.26, 0.28, 0.42, F.m('ink'), 16); g.add(c); const b = kit.cyl(0.29, 0.29, 0.1, F.m('crimson'), 16); b.position.y = 0.04; g.add(b); return g; } });
export const confettiBomb = PJ({ id: 'carni_confetti_bomb', speed: 13, gravity: 16, radius: 0.3, life: 3, hit: { kind: 'explosion', damage: 1 }, splash: 2.2, color: C.crimson,
  onImpact: (proj, info, ctx) => { try { ctx.particles?.burst('confetti', info.point, { count: 24 }); } catch (e) {} },
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); g.add(ball(kit, 0.28, F.m('crimson'))); const f = kit.cyl(0.03, 0.03, 0.25, F.m('cream'), 5); f.position.y = 0.25; g.add(f); const sp = bulb(kit, 0.06, 'bulb'); sp.position.y = 0.52; g.add(sp); g.children[0].position.y = 0; return centered(kit, g, 0); } });
export const ENEMY_PROJECTILES = [pinProj, pieProj, dumbbellProj, duckSquirt, hatProj, confettiBomb];

// ============================================================ 1. Juggle Jack
class JuggleJack extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 3, speed: 2 }); this.pins = this.object3D.getObjectByName('pins'); this.cd = 2; this.thrown = []; this.n = 0; this.setState('juggle'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt;
    // Juggle Jack's pins have a forgiving close parry even without gear.
    // Keep that exception limited to this juggler's incoming pins.
    const p=this.plr();
    if(p&&ctx.input?.attack?.pressed&&this.thrown.length){
      const club=p.loadout?._cueFam==='bats'?p.loadout.activeRec:null;
      batContact(p,ctx,club?.kind==='melee'?club:null,{range:2.4,arcDeg:360,
        only:pin=>pin.owner===this&&this.thrown.includes(pin)&&!pin._batted});
    }
    this.thrown = this.thrown.filter((x) => x && x.alive !== false);
    if (this.state === 'juggle') {
      if (d < 5) this.chase(dt, this.speed, -1, 4); else if (d > 12 && d < 22) this.chase(dt, this.speed, 1, 4); else { this.stopH(dt); this.turnToPlayer(4, dt); }
      if (d < 16 && this.cd <= 0) { this.setState('throw'); this.n = 0; }
    } else if (this.state === 'throw') {
      this.stopH(dt); this.turnToPlayer(6, dt);
      if(this.stateT>.35*(this.n+1)&&this.n<3&&p){
        this.n++;
        const from=_w.set(this.pos.x,this.pos.y+1.9,this.pos.z).clone();
        const target=_u.copy(p.pos);target.x+=(this.n-2)*.9;
        const pin=this.shoot('carni_juggle_pin',from,lobDir(from,target,13,16,new THREE.Vector3()));
        if(pin){
          this.thrown.push(pin);
          pin.onReflected=()=>{
            if(pin._batted)return;
            pin._batted=true;pin.damageMul=(pin.damageMul??1)*2;
            tellOnce(ctx,'bat','Batted it back! Juggle Jack hates that.');
          };
        }
        this.sfx('swing',{pitch:1.4});
      }
      if (this.stateT > 1.6) { this.setState('juggle'); this.cd = num(this.props.interval, 3); }
    }
  }
  animate(dt) { if (this.pins) { const k = this.state === 'throw' ? Math.max(0, 3 - this.n) : 3; this.pins.children.forEach((c, i) => { c.visible = i < k; const a = this.t * 6 + (i * Math.PI * 2) / 3; c.position.set(Math.cos(a) * 0.35, 0.3 + Math.abs(Math.sin(a)) * 0.6, 0); c.rotation.z = this.t * 10 + i; }); } this.rig.spin.rotation.z = Math.sin(this.t * 4) * 0.05; }
}
export const juggleJack = enemy('carni_juggle_jack', 'Juggle Jack', 'Clockwork juggler: lobs his three pins at you in a row. Attack a pin as it arrives to BAT it back at him (double damage)', [1, 2.2, 1],
  { tags: ['clown', 'juggler', 'thrower', 'lob'], props: { hp: HP(3), speed: SPEED(2), interval: { type: 'number', label: 'Throw interval', default: 3, min: 1, max: 10, step: 0.5 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.6); const g = r.inner; const legs = kit.cyl(0.2, 0.25, 0.6, F.m('teal'), 10); g.add(legs); for (const sx of [-1, 1]) { const sh = kit.blob(0.13, F.m('crimson'), undefined, 1, 0.6, 1.6); sh.position.set(sx * 0.13, 0, 0.08); g.add(sh); }
    const body = kit.blob(0.38, F.m('crimson'), undefined, 1, 1.1, 0.9); body.position.y = 0.5; g.add(body); const ruff = torusC(kit, 0.3, 0.09, F.m('cream'), undefined, 14); ruff.rotation.x = Math.PI / 2; ruff.position.y = 1.28; g.add(ruff);
    for (let i = 0; i < 3; i++) { const b = ball(kit, 0.06, F.m('bulb')); b.position.set(0, 0.7 + i * 0.18, 0.36); g.add(b); }
    for (const sx of [-1, 1]) { const a = kit.cyl(0.07, 0.07, 0.5, F.m('cream'), 8); a.rotation.z = -sx * 2.4; a.position.set(sx * 0.35, 1.05, 0.05); g.add(a); }
    const h = clownHead(kit, 0.3, { hat: 'cone', hair: 'orange' }); h.position.y = 1.3; g.add(h);
    const pins = named(kit.group(), 'pins'); pins.position.set(0, 1.9, 0.2); g.add(pins); for (let i = 0; i < 3; i++) pins.add(jugglePin(kit, 0.45));
    return r.root; }, JuggleJack);

// ============================================================ 2. Stilt Strider
class StiltStrider extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 3.4, hp: 2, speed: 1.6, stompable: false, heavy: true }); this.stilts = 2; this.legs = [this.object3D.getObjectByName('stiltL'), this.object3D.getObjectByName('stiltR')]; this.topO = this.object3D.getObjectByName('top'); this.cd = 1; this.drop = 0; this.setState('stride'); }
  immune(hit) { return false; }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return false;
    if (this.stilts > 0 && !LETHAL.has(hit?.kind) && hit?.kind !== 'explosion') {
      if (this.invuln > 0) return false; this.invuln = 0.35; this.stilts--; const leg = this.legs[this.stilts]; if (leg) { leg.visible = false; leg.getWorldPosition(_v); this.fx('debris', _v.clone(), { count: 8, color: C.wood }); }
      this.sfx('break'); this.poke(-0.5); this.hurtFlash(0.2);
      if (this.stilts === 0) { this.body.height = 1.4; this.stompable = true; this.heavy = false; this.setState('fall'); this.sfx('stomp', { pitch: 0.7 }); toast(ctx || this.ctx, 'Timber! The Stilt Strider topples!'); }
      else tellOnce(ctx || this.ctx, 'stilt', 'Knock out its other stilt!');
      return true;
    }
    return super.onHit(hit, ctx);
  }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'stride') { if (d < 16) this.chase(dt, this.speed, 1, 2.5); else this.patrol(dt, 1.2); if (d < 2.6 && this.cd <= 0) { this.setState('kick'); this.cd = 1.8; } }
    else if (this.state === 'kick') { this.stopH(dt); if (this.stateT > 0.35 && !this._k) { this._k = true; this.sfx('stomp'); this.fx('ring', this.pos.clone(), { size: 2.4, color: C.sawdust }); const p = this.plr(); if (p && d < 2.8 && Math.abs(p.pos.y - this.pos.y) < 1) this.hurtPlayer(1, 1.6); } if (this.stateT > 0.8) { this._k = false; this.setState('stride'); } }
    else if (this.state === 'fall') { this.stopH(dt, 40); this.drop = Math.min(1, this.drop + dt * 3); if (this.stateT > 1.6) this.setState('scurry'); }
    else if (this.state === 'scurry') { this.chase(dt, 3, -1, 4); if (this.stateT > 3) this.setState('scurry2'); }
    else if (this.state === 'scurry2') { this.chase(dt, 2.5, 1, 4); this.strike(1.3, 0.3, 1, 1); if (this.stateT > 4) this.setState('scurry'); }
  }
  animate(dt) {
    const sw = Math.sin(this.t * 3) * 0.35 * (this.stilts > 0 && this.state === 'stride' ? 1 : 0); this.legs.forEach((l, i) => { if (l) l.rotation.x = i ? sw : -sw; });
    if (this.topO) this.topO.position.y = 2.0 * (1 - this.drop); if (this.stilts > 0) this.rig.spin.rotation.z = Math.sin(this.t * 1.5) * 0.06; else this.rig.spin.rotation.z = 0;
  }
}
export const stiltStrider = enemy('carni_stilt_strider', 'Stilt Strider', 'Towering stilt-walker clown that kicks shockwaves. Too tall to stomp: knock out BOTH stilts first (any two hits), then it topples and scurries', [1.2, 3.6, 1.2],
  { tier: 1, tags: ['clown', 'tall', 'stilts', 'tough'], props: { hp: HP(2), speed: SPEED(1.6), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(3.4); const g = r.inner;
    for (const [n, x] of [['stiltL', -0.18], ['stiltR', 0.18]]) { const L = named(kit.group(), n); L.position.set(x, 2.1, 0); const s = stripeCyl(kit, 0.07, 0.07, 2.1, 6, 'crimson', 'cream', 2); s.position.y = -2.1; L.add(s); const ft = kit.cyl(0.12, 0.14, 0.1, F.m('brass'), 8); ft.position.y = -2.1; L.add(ft); g.add(L); }
    const top = named(kit.group(), 'top'); top.position.y = 2.0; g.add(top);
    const pants = kit.blob(0.38, F.m('teal'), undefined, 1, 0.8, 0.8); top.add(pants); const body = kit.blob(0.36, F.m('bulb'), undefined, 1, 1.1, 0.85); body.position.y = 0.4; top.add(body);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.73, 0.06, 0.62, F.m('crimson')); s.position.y = 0.48 + i * 0.16; top.add(s); }
    for (const sx of [-1, 1]) { const a = kit.cyl(0.06, 0.06, 0.6, F.m('bulb'), 8); a.rotation.z = sx * 2.6; a.position.set(sx * 0.32, 1.05, 0); top.add(a); }
    const h = clownHead(kit, 0.28, { hat: 'top', hair: 'mint' }); h.position.y = 1.15; top.add(h); return r.root; }, StiltStrider);

// ============================================================ 3. Cannon Clown (fires itself)
class CannonClown extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.2, hp: 2, speed: 2.5, contactDamage: 1 }); this.cannon = this.object3D.getObjectByName('cc'); this.barrel = this.object3D.getObjectByName('ccb'); this.setState('aim'); this.inside = true;
    if (this.cannon) { this.cannon.parent.remove(this.cannon); this.cannon.position.copy(this.pos); this.cannon.rotation.y = this.yaw; this.addFx(this.cannon); } }
  think(dt, ctx) {
    const d = this.toPlayer(_v); const p = this.plr(); const s = this.state;
    if (s === 'aim') { this.inside = true; this.stopH(dt, 40); this.pos.x += (this.home.x - this.pos.x) * Math.min(1, dt * 8); this.pos.z += (this.home.z - this.pos.z) * Math.min(1, dt * 8); this.turnToPlayer(3, dt); if (this.cannon) this.cannon.rotation.y = this.yaw;
      if (p && d < num(this.props.range, 18) && this.stateT > 1.4) { this.setState('fly'); this.inside = false; const tgt = p.pos.clone(); const dir = lobDir(this.pos, tgt, 15, this.gravity || 30, _w); this.body.vel.set(dir.x * 15, Math.max(8, dir.y * 15), dir.z * 15); this.body.grounded = false; this.sfx('cannon'); this.fx('smoke', this.center(), { count: 10 }); this.fx('confetti', this.center(), { count: 12 }); this.shake(0.15, 120); } }
    else if (s === 'fly') { this.stompable = false; if (this.stateT > 0.2 && this.body.grounded) { this.setState('dizzy'); this.sfx('stomp'); this.fx('dust', this.pos.clone(), { count: 10 }); this.stompable = true; } else if (this.stateT > 3) this.setState('dizzy'); }
    else if (s === 'dizzy') { this.stopH(dt, 30); this.contactDamage = 0; if (this.stateT > num(this.props.dizzy, 2.2)) { this.contactDamage = 1; this.setState('back'); } }
    else if (s === 'back') { const dd = this.goTo(dt, this.home.x, this.home.z, this.speed, 6); if (dd < 0.6 || this.stateT > 6) { if (dd >= 0.6) { this.pos.set(this.home.x, this.home.y + 0.1, this.home.z); } this.setState('aim'); this.sfx('pound', { pitch: 1.5 }); } }
  }
  onStomp(player, ctx) { if (this.state === 'aim') { this.hurtPlayer(1); return; } super.onStomp(player, ctx); }
  animate(dt) { this.rig.spin.rotation.x = this.state === 'fly' ? -1.2 + this.stateT * 2 : 0; this.rig.spin.rotation.y = this.state === 'dizzy' ? this.t * 6 : 0; this.rig.base.position.y = this.state === 'aim' ? -0.55 : 0; if (this.barrel) this.barrel.rotation.x = -0.6; }
}
export const cannonClown = enemy('carni_cannon_clown', 'Cannon Clown', 'Sits in a little cannon and FIRES HIMSELF at you! Dodge, then stomp him while he is dizzy before he walks back to reload', [1, 1.4, 1],
  { tags: ['clown', 'cannon', 'charger', 'launcher'], props: { hp: HP(2), speed: SPEED(2.5), range: { type: 'number', label: 'Range', default: 18, min: 4, max: 40, step: 1 }, dizzy: { type: 'number', label: 'Dizzy time', default: 2.2, min: 0.5, max: 6, step: 0.1 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.2); const g = r.inner; const body = kit.blob(0.36, F.m('teal'), undefined, 1, 1, 0.9); g.add(body); for (let i = 0; i < 3; i++) { const dot = ball(kit, 0.07, F.m('bulb')); dot.position.set(Math.sin(i * 2.1) * 0.2, 0.3 + i * 0.12, 0.3); g.add(dot); }
    const helm = kit.sphere(0.27, F.m('crimson')); helm.scale.y = 0.6; helm.position.y = 1.05; g.add(helm); const h = clownHead(kit, 0.26, { hair: 'bulb' }); h.position.y = 0.62; g.add(h);
    const cc = named(kit.group(), 'cc'); r.root.add(cc); for (const sx of [-1, 1]) { const w = cylC(kit, 0.4, 0.4, 0.14, F.m('crimson'), 14); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.6, 0.4, 0); cc.add(w); }
    const b = named(kit.group(), 'ccb'); b.position.y = 0.45; cc.add(b); const br = stripeCyl(kit, 0.48, 0.55, 1.1, 8, 'brass', 'crimson', 2); br.position.y = -0.3; b.add(br); const mz = kit.cyl(0.55, 0.55, 0.12, F.m('brass'), 14); mz.position.y = 0.75; b.add(mz);
    return r.root; }, CannonClown);

// ============================================================ 4. Pie Flinger
class PieFlinger extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.5, hp: 2, speed: 1.8 }); this.cd = 1.5; this.arm = this.object3D.getObjectByName('arm'); this.fling = 0; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt; const p = this.plr();
    if (d < 4) this.chase(dt, this.speed, -1, 4); else if (d < 18) { this.stopH(dt); this.turnToPlayer(4, dt); } else this.patrol(dt, 1.2);
    if (p && d < 18 && this.cd <= 0) { this.cd = num(this.props.interval, 2.2); this.fling = 0.4; const from = _w.set(this.pos.x, this.pos.y + 1.6, this.pos.z).clone(); const tgt = _u.copy(p.pos); tgt.x += (p.vel?.x ?? 0) * 0.5; tgt.z += (p.vel?.z ?? 0) * 0.5; this.shoot('carni_cream_pie', from, lobDir(from, tgt, 12, 16, new THREE.Vector3())); this.sfx('swing'); }
  }
  animate(dt) { if (this.fling > 0) this.fling -= dt; if (this.arm) this.arm.rotation.x = this.fling > 0 ? -2.6 + (0.4 - this.fling) * 6 : -0.4 + Math.sin(this.t * 2) * 0.1; }
}
export const pieFlinger = enemy('carni_pie_flinger', 'Pie Flinger', 'Baker clown who lobs cream pies (leading your run). A hit SPLATS cream across the edges of your screen for a few seconds', [1.1, 1.8, 1.1],
  { tags: ['clown', 'thrower', 'pie', 'blind'], props: { hp: HP(2), speed: SPEED(1.8), interval: { type: 'number', label: 'Throw interval', default: 2.2, min: 0.8, max: 8, step: 0.2 }, patrol: PATROL, loot: LOOT('carni_cotton_candy') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.5); const g = r.inner; const body = kit.blob(0.45, F.m('white'), undefined, 1, 1, 0.9); g.add(body); const apron = kit.box(0.6, 0.5, 0.05, F.m('pink')); apron.position.set(0, 0.2, 0.4); g.add(apron);
    const h = clownHead(kit, 0.3, { hair: 'pink' }); h.position.y = 0.8; g.add(h); const chef = kit.cyl(0.25, 0.22, 0.25, F.m('white'), 12); chef.position.y = 1.4; g.add(chef); const puff = kit.blob(0.3, F.m('white'), undefined, 1, 0.7, 1); puff.position.y = 1.58; g.add(puff);
    const arm = named(kit.group(), 'arm'); arm.position.set(0.45, 1.0, 0); g.add(arm); const a = kit.cyl(0.07, 0.07, 0.55, F.m('white'), 8); a.position.y = 0; arm.add(a); const pp = pie(kit, 0.18); pp.position.y = 0.55; arm.add(pp);
    const stack = kit.group(); stack.position.set(-0.45, 0.6, 0.1); g.add(stack); for (let i = 0; i < 3; i++) { const p2 = pie(kit, 0.17); p2.position.y = i * 0.12; stack.add(p2); } return r.root; }, PieFlinger);

// ============================================================ 5. Mirror Mime (copies your last move one second late, mirrored)
class MirrorMime extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.6, hp: 2, speed: 8 }); this.buf = []; this.armL = this.object3D.getObjectByName('mArmL'); this.armR = this.object3D.getObjectByName('mArmR'); this.punch = 0; this.lag = num(this.props.delay, 1); }
  think(dt, ctx) {
    const p = this.plr(); const now = this.t;
    if (p) { this.buf.push({ t: now, x: p.pos.x, z: p.pos.z, vy: p.vel?.y ?? 0, atk: !!ctx.input?.attack?.pressed }); while (this.buf.length > 2 && this.buf[1].t < now - this.lag - 0.05) this.buf.shift(); }
    const b0 = this.buf[0], b1 = this.buf[1];
    const near = p && this.toPlayer(_v) < num(this.props.range, 16);
    if (!near || !b0 || !b1 || b0.t > now - this.lag) { this.stopH(dt); this.turnToPlayer(3, dt); return; }
    // mirrored along the line between us: flip the player's motion across the mime's facing axis
    const dx = (b1.x - b0.x) / Math.max(1e-3, b1.t - b0.t), dz = (b1.z - b0.z) / Math.max(1e-3, b1.t - b0.t);
    const lim = 9; const sx = Math.max(-lim, Math.min(lim, -dx)), sz = Math.max(-lim, Math.min(lim, dz));
    const hx = this.pos.x - this.home.x, hz = this.pos.z - this.home.z; const leash = num(this.props.leash, 9);
    let vx = sx, vz = sz; if (Math.hypot(hx, hz) > leash && hx * vx + hz * vz > 0) { vx = -hx; vz = -hz; }
    this.body.vel.x = vx; this.body.vel.z = vz; if (Math.hypot(vx, vz) > 0.5) this.turnToward(yawOf(vx, vz), 10, dt); else this.turnToPlayer(4, dt);
    if (b0.vy > 6 && this.body.grounded) { this.body.vel.y = 12; this.body.grounded = false; this.sfx('jump', { pitch: 1.4 }); }
    if (b0.atk) { this.punch = 0.3; this.strike(1.8, 0, 1, 1.4); this.sfx('swing', { pitch: 1.5 }); }
  }
  animate(dt) { if (this.punch > 0) this.punch -= dt; const box_ = Math.sin(this.t * 2) * 0.2; if (this.armR) this.armR.rotation.x = this.punch > 0 ? -1.6 : -0.9 + box_; if (this.armL) this.armL.rotation.x = -0.9 - box_; }
}
export const mirrorMime = enemy('carni_mirror_mime', 'Mirror Mime', 'Silent mime that copies your moves one second late, mirrored left-right: your jumps, your runs, even your punches. Outsmart it, then stomp it', [0.9, 1.8, 0.9],
  { tier: 1, tags: ['mime', 'copy', 'trick', 'clown'], props: { hp: HP(2), delay: { type: 'number', label: 'Copy delay (s)', default: 1, min: 0.3, max: 3, step: 0.1 }, leash: { type: 'number', label: 'Leash (m)', default: 9, min: 2, max: 30, step: 1 }, range: { type: 'number', label: 'Notices you within', default: 16, min: 4, max: 40, step: 1 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.6); const g = r.inner; for (const sx of [-1, 1]) { const l = kit.cyl(0.08, 0.09, 0.6, F.m('ink'), 8); l.position.x = sx * 0.12; g.add(l); }
    const body = kit.roundedBox(0.5, 0.65, 0.35, 0.12, F.m('ink')); body.position.y = 0.55; g.add(body); for (let i = 0; i < 4; i++) { const s = kit.box(0.52, 0.06, 0.37, F.m('white')); s.position.y = 0.62 + i * 0.13; g.add(s); }
    const sus = kit.box(0.05, 0.6, 0.37, F.m('crimson')); sus.position.set(0.14, 0.6, 0); g.add(sus); const sus2 = sus.clone(); sus2.position.x = -0.14; g.add(sus2);
    const head = ball(kit, 0.27, F.m('white')); head.position.y = 1.45; g.add(head); const e = F.eyes('slit'); e.scale.setScalar(0.6); e.position.set(0, 1.5, 0.23); g.add(e); const lip = kit.box(0.12, 0.03, 0.02, F.m('crimson')); lip.position.set(0, 1.33, 0.26); g.add(lip);
    const beret = kit.blob(0.22, F.m('ink'), undefined, 1.2, 0.35, 1.2); beret.position.set(0.04, 1.66, 0); beret.rotation.z = -0.25; g.add(beret);
    for (const [n, sx] of [['mArmL', -1], ['mArmR', 1]]) { const a = named(kit.group(), n); a.position.set(sx * 0.32, 1.1, 0); const m = kit.cyl(0.06, 0.06, 0.55, F.m('ink'), 8); m.rotation.x = Math.PI; a.add(m); const gl = ball(kit, 0.1, F.m('white')); gl.position.y = -0.58; a.add(gl); g.add(a); }
    return r.root; }, MirrorMime);

// ============================================================ 6. Tightrope Tabby
class TightropeTabby extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, hp: 1, speed: 2, gravity: 0 }); this.span = num(this.props.span, 4); this.u = 0; this.dir = 1; this.setState('rope'); this.tail = this.object3D.getObjectByName('tail'); this.pole = this.object3D.getObjectByName('pole'); this.ropeY = this.home.y; }
  think(dt, ctx) {
    const p = this.plr(); const ax = Math.cos(this.homeYaw), az = -Math.sin(this.homeYaw);
    if (this.state === 'rope') { this.gravity = 0; this.u += this.dir * this.speed * dt; if (Math.abs(this.u) > this.span) { this.u = Math.sign(this.u) * this.span; this.dir *= -1; }
      const tx = this.home.x + ax * this.u, tz = this.home.z + az * this.u; this.body.vel.set((tx - this.pos.x) * 10, (this.ropeY - this.pos.y) * 10, (tz - this.pos.z) * 10); this.turnToward(yawOf(ax * this.dir, az * this.dir), 8, dt);
      if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.8 && p.pos.y < this.pos.y - 0.8 && p.pos.y > this.pos.y - 8) { this.setState('pounce'); this.showAlert(); this.gravity = 32; this.sfx('roar', { pitch: 2 }); this.body.vel.set(0, 2, 0); } }
    else if (this.state === 'pounce') { if (p) { this.body.vel.x = (p.pos.x - this.pos.x) * 2; this.body.vel.z = (p.pos.z - this.pos.z) * 2; } if (this.body.grounded && this.stateT > 0.15) { this.setState('landed'); this.sfx('stomp', { pitch: 1.5 }); this.fx('ring', this.pos.clone(), { size: 1.6, color: C.pink }); if (p && this.toPlayer(_v) < 1.6) this.hurtPlayer(1, 1); } if (this.stateT > 3) this.setState('landed'); }
    else if (this.state === 'landed') { this.stopH(dt, 30); if (this.stateT > 1.8) { this.setState('climb'); } }
    else if (this.state === 'climb') { this.gravity = 0; const tx = this.home.x + ax * this.u, tz = this.home.z + az * this.u; const d = this.flyTo(dt, tx, this.ropeY, tz, 5, 6); if (d < 0.3) this.setState('rope'); }
  }
  animate(dt) { if (this.tail) this.tail.rotation.z = Math.sin(this.t * 4) * 0.5; if (this.pole) this.pole.rotation.z = this.state === 'rope' ? Math.sin(this.t * 2.2) * 0.15 : 0; this.rig.spin.rotation.z = this.state === 'rope' ? Math.sin(this.t * 2.2) * 0.12 : 0; }
}
export const tightropeTabby = enemy('carni_tightrope_tabby', 'Tightrope Tabby', 'Clockwork cat balancing on a high wire (place it at rope height). Walk under it and it POUNCES; stomp it before it climbs back up', [1, 0.9, 1.4],
  { tags: ['cat', 'tightrope', 'pounce', 'acrobat'], props: { hp: HP(1), speed: SPEED(2), span: { type: 'number', label: 'Walks +/- (m) along its X', default: 4, min: 0, max: 20, step: 0.5 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.8); const g = r.inner; const body = kit.blob(0.3, F.m('orange'), undefined, 0.9, 0.8, 1.5); body.position.y = 0.2; g.add(body); for (let i = 0; i < 3; i++) { const s = kit.box(0.5, 0.04, 0.08, F.m('cream')); s.position.set(0, 0.62, -0.2 + i * 0.2); g.add(s); }
    const head = ball(kit, 0.22, F.m('orange')); head.position.set(0, 0.6, 0.42); g.add(head); for (const sx of [-1, 1]) { const ear = coneC(kit, 0.08, 0.16, F.m('orange'), 4); ear.position.set(sx * 0.12, 0.84, 0.4); g.add(ear); } const e = F.eyes('slit'); e.scale.setScalar(0.5); e.position.set(0, 0.64, 0.6); g.add(e);
    const bow = kit.blob(0.07, F.m('pink'), undefined, 2, 1, 0.6); bow.position.set(0, 0.4, 0.55); g.add(bow);
    for (let i = 0; i < 4; i++) { const l = kit.cyl(0.04, 0.04, 0.25, F.m('cream'), 6); l.position.set(i % 2 ? 0.12 : -0.12, 0, i < 2 ? 0.2 : -0.2); g.add(l); }
    const tail = named(kit.group(), 'tail'); tail.position.set(0, 0.4, -0.4); g.add(tail); const t = kit.cyl(0.04, 0.03, 0.5, F.m('orange'), 6); t.rotation.x = -0.6; tail.add(t);
    const pole = named(kit.group(), 'pole'); pole.position.set(0, 0.5, 0.1); g.add(pole); const pm = cylC(kit, 0.025, 0.025, 2.2, F.m('brass'), 6); pm.rotation.z = Math.PI / 2; pole.add(pm); for (const sx of [-1, 1]) { const b = ball(kit, 0.08, F.m('crimson')); b.position.x = sx * 1.1; pole.add(b); }
    const key = windKey(kit, 0.4); key.rotation.y = Math.PI; key.position.set(0, 0.45, -0.35); g.add(key); return r.root; }, TightropeTabby);

// ============================================================ 7. Popcorn Popper (+ kettle)
class PopcornPopper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5, hp: 1, speed: 3.5, loot: Math.random() < 0.3 ? 'carni_ticket' : 'none', weak: { fire: 5 } }); this.hopT = Math.random(); this.flee = 0; this.kern = this.object3D.getObjectByName('kern'); this.puff = this.object3D.getObjectByName('puff'); }
  heat() { if (this.dying || this.dead) return; this.popped = true; this.sfx('explode', { pitch: 2.4, volume: 0.4 }); this.fx('confetti', this.center(), { count: 6 }); this.fx('poof', this.center(), { count: 8, color: C.popcorn }); for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 3.5, (x) => x instanceof PopcornPopper && x !== this && !x.dead) || []) e.flee = 2; this.die('poof'); }
  onHit(hit, ctx) { if (hit?.kind === 'fire' || hit?.element === 'fire') { this.heat(); return true; } return super.onHit(hit, ctx); }
  think(dt, ctx) {
    if (this.flee > 0) this.flee -= dt; const d = this.toPlayer(_v);
    if (this.body.grounded) { this.hopT -= dt; this.stopH(dt, 20); if (this.hopT <= 0) { this.hopT = 0.35 + Math.random() * 0.4; if (d < 14) this.turnToward(yawOf(_v.x * (this.flee > 0 ? -1 : 1), _v.z * (this.flee > 0 ? -1 : 1)) + (Math.random() - 0.5) * 0.8, 50, 1); else this.yaw += (Math.random() - 0.5) * 2; this.walk(this.flee > 0 ? 6 : this.speed); this.body.vel.y = 5 + Math.random() * 3; this.body.grounded = false; this.sfx('bounce', { pitch: 2 + Math.random() * 0.4, volume: 0.25 }); } }
    // heat sources nearby (fire projectiles, fire hazards) pop us
    if ((this._ht = (this._ht ?? Math.random() * 0.3) - dt) <= 0) { this._ht = 0.25; const hot = ctx.world?.entitiesInRadius?.(this.pos, 1.6, (x) => x.isProjectile && (x.rec?.hit?.kind === 'fire' || x.rec?.hit?.element === 'fire')) || []; if (hot.length) this.heat(); }
  }
  animate(dt) { this.rig.spin.rotation.y += dt * 3; this.rig.spin.rotation.x = Math.sin(this.t * 9) * 0.2; }
}
export const popcornPopper = enemy('carni_popcorn_popper', 'Popcorn Popper', 'Hopping kernel in a little swarm. Nibbles your toes; HEAT pops it (fire weapons, fire spells), and its friends scatter in panic', [0.6, 0.6, 0.6],
  { tags: ['swarm', 'popcorn', 'hopper', 'small', 'fire-weak'], props: { hp: HP(1), speed: SPEED(3.5), loot: LOOT('none') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.5); const g = r.inner; const k = named(kit.blob(0.22, F.m('bulb'), undefined, 1, 1.2, 0.9), 'kern'); k.position.y = 0.02; g.add(k); const tip = coneC(kit, 0.12, 0.18, F.m('cream'), 8); tip.position.y = 0.5; g.add(tip);
    const e = F.eyes('angry'); e.scale.setScalar(0.4); e.position.set(0, 0.3, 0.18); g.add(e); for (let i = 0; i < 3; i++) { const p = ball(kit, 0.07, F.m('popcorn')); p.position.set(Math.sin(i * 2) * 0.18, 0.38, Math.cos(i * 2) * 0.12 - 0.05); g.add(p); } return r.root; }, PopcornPopper);

class PopcornKettle extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.8, hp: 4, speed: 0, heavy: true, stompable: false, contactDamage: 0, resist: { slash: 0.5 }, weak: { water: 2 } }); this.kids = []; this.cd = 0.5; this.lid = this.object3D.getObjectByName('lid'); this.loot = 'carni_golden_ticket'; }
  think(dt, ctx) {
    this.stopH(dt, 60); this.cd -= dt; this.kids = this.kids.filter((k) => k && !k.dead && k.alive !== false);
    const max = num(this.props.count, 6); const d = this.toPlayer(_v);
    if (this.cd <= 0 && this.kids.length < max && d < 20) { this.cd = this.kids.length < 2 ? 0.6 : num(this.props.interval, 3); const a = Math.random() * Math.PI * 2; const k = spawnPart(ctx, 'carni_popcorn_popper', _w.set(this.pos.x + Math.cos(a) * 0.4, this.pos.y + 1.6, this.pos.z + Math.sin(a) * 0.4), a, {}, new THREE.Vector3(Math.cos(a) * 3, 7, Math.sin(a) * 3)); if (k) this.kids.push(k); this.sfx('explode', { pitch: 2.5, volume: 0.3 }); this.fx('poof', _w.clone(), { count: 4, color: C.popcorn }); }
  }
  onDefeat() { for (const k of this.kids) k?.heat?.(); toast(this.ctx, 'The popcorn kettle bursts! Pop pop pop!'); this.fx('confetti', this.center(), { count: 30 }); }
  animate(dt) { if (this.lid) this.lid.position.y = 1.55 + Math.max(0, Math.sin(this.t * 9)) * 0.12; }
}
export const popcornKettle = enemy('carni_popcorn_kettle', 'Popcorn Kettle', 'Rattling popcorn cart that keeps popping out Popcorn Poppers (up to Count). Wreck the kettle (water helps) and every kernel pops at once', [1.8, 2.2, 1.4],
  { tags: ['spawner', 'popcorn', 'cart', 'swarm'], props: { hp: HP(4), count: { type: 'number', label: 'Max poppers', default: 6, min: 1, max: 16, step: 1 }, interval: { type: 'number', label: 'Spawn interval', default: 3, min: 0.5, max: 12, step: 0.5 }, loot: LOOT('carni_golden_ticket') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.8); const g = r.inner; const cart = F.panel(1.6, 0.8, 1.1, 'crimson', 0.08); cart.position.y = 0.3; g.add(cart); for (const sx of [-1, 1]) { const w = cylC(kit, 0.32, 0.32, 0.1, F.m('brass'), 14); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.82, 0.32, 0); g.add(w); }
    const glass = kit.box(1.2, 0.7, 0.8, kit.mat(0xfff6e6, { transparent: true, opacity: 0.35 })); glass.position.y = 1.1; g.add(glass); const corn = kit.box(1.1, 0.35, 0.7, F.m('popcorn')); corn.position.y = 1.1; g.add(corn);
    const roof = F.panel(1.4, 0.15, 1.0, 'brass', 0.05); roof.position.y = 1.8; g.add(roof); const lid = named(kit.group(), 'lid'); lid.position.y = 1.55; g.add(lid); const kt = kit.cyl(0.3, 0.25, 0.3, F.m('iron'), 12); lid.add(kt);
    const sign = F.panel(1.0, 0.3, 0.05, 'cream', 0.04); sign.position.set(0, 0.45, 0.57); g.add(sign); const br = bulbRow(kit, 1.2, 6, 'bulb', null, 0.05); br.position.set(0, 1.97, 0.4); g.add(br);
    const e = F.eyes('angry'); e.scale.setScalar(0.8); e.position.set(0, 0.85, 0.57); g.add(e); return r.root; }, PopcornKettle);

// ============================================================ 8. Strongbot (throws its dumbbell, then is unarmed)
class Strongbot extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 2.1, hp: 4, speed: 1.6, stompable: false, heavy: true, resist: { slash: 0.5, shot: 0.5 } }); this.armed = true; this.bell = this.object3D.getObjectByName('bell'); this.arms = this.object3D.getObjectByName('sArms'); this.cd = 2; this.land = new THREE.Vector3(); this.setState('stomp'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); const p = this.plr(); this.cd -= dt;
    if (this.state === 'stomp') { if (d < 16) this.chase(dt, this.speed, 1, 2.5); else this.patrol(dt, 1); if (d < 2.4) this.strike(2.4, 0.3, 1, 2);
      if (this.armed && p && d > 4 && d < 15 && this.cd <= 0) { this.setState('windup'); } }
    else if (this.state === 'windup') { this.stopH(dt); this.turnToPlayer(4, dt); if (this.stateT > 0.8 && p) { const from = _w.set(this.pos.x, this.pos.y + 2.6, this.pos.z).clone(); this.land.copy(p.pos); this.shoot('carni_thrown_dumbbell', from, lobDir(from, p.pos, 14, 18, new THREE.Vector3())); this.armed = false; this.stompable = true; this.heavy = false; this.weak = { blunt: 2, slash: 2, shot: 2 }; this.resist = {}; this.sfx('swing', { pitch: 0.5 }); this.setState('fetch'); tellOnce(ctx, 'strong', 'Strongbot threw its dumbbell: it\'s unarmed! Get it now!'); } }
    else if (this.state === 'fetch') { if (this.stateT < 1.2) { this.stopH(dt); this.turnToward(yawOf(this.land.x - this.pos.x, this.land.z - this.pos.z), 4, dt); } else { const dd = this.goTo(dt, this.land.x, this.land.z, this.speed * 0.8); if (dd < 0.8 || this.stateT > 7) { this.armed = true; this.stompable = false; this.heavy = true; this.weak = {}; this.resist = { slash: 0.5, shot: 0.5 }; this.cd = num(this.props.interval, 3.5); this.sfx('clang', { pitch: 0.6 }); this.setState('stomp'); } } }
  }
  onStomp(player, ctx) { if (this.armed) { this.bouncePlayer(10); this.sfx('clang', { pitch: 0.8 }); tellOnce(ctx || this.ctx, 'strong2', 'Bonk! Its dumbbell shields it. Wait for the throw.'); return; } super.onStomp(player, ctx); }
  animate(dt) { if (this.bell) this.bell.visible = this.armed; if (this.arms) this.arms.rotation.x = this.state === 'windup' ? -0.8 - this.stateT : this.armed ? 0 : 1.2 + Math.sin(this.t * 6) * 0.2; }
}
export const strongbot = enemy('carni_strongbot', 'Strongbot', 'Moustached clockwork strongman. While it holds its dumbbell overhead it shrugs off stomps and slashes; it THROWS the dumbbell, then has to walk over and fetch it: that is your chance', [1.6, 2.6, 1.4],
  { tier: 1, tags: ['robot', 'strongman', 'heavy', 'thrower'], props: { hp: HP(4), speed: SPEED(1.6), interval: { type: 'number', label: 'Throw cooldown', default: 3.5, min: 1, max: 12, step: 0.5 }, patrol: PATROL, loot: LOOT('carni_golden_ticket') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(2.1); const g = r.inner; for (const sx of [-1, 1]) { const l = kit.cyl(0.16, 0.2, 0.7, F.m('brass'), 10); l.position.x = sx * 0.25; g.add(l); }
    const pants = kit.blob(0.42, F.m('crimson'), undefined, 1.1, 0.6, 0.9); pants.position.y = 0.6; g.add(pants); const torso = kit.blob(0.6, F.m('cream'), undefined, 1.15, 0.9, 0.8); torso.position.y = 0.95; g.add(torso);
    const strap = kit.box(0.14, 1.0, 0.95, F.m('crimson')); strap.position.set(0.25, 1.0, 0); strap.rotation.z = 0.3; g.add(strap); const belt = kit.cyl(0.55, 0.55, 0.14, F.m('brass'), 16); belt.position.y = 0.95; g.add(belt);
    const head = kit.cyl(0.25, 0.28, 0.4, F.m('brass'), 12); head.position.y = 1.95; g.add(head); const e = F.eyes('angry'); e.scale.setScalar(0.7); e.position.set(0, 2.15, 0.25); g.add(e);
    const mus = torusC(kit, 0.14, 0.04, F.m('ink'), undefined, 10, Math.PI); mus.position.set(0, 2.02, 0.28); g.add(mus);
    const arms = named(kit.group(), 'sArms'); arms.position.y = 1.65; g.add(arms); for (const sx of [-1, 1]) { const a = kit.cyl(0.13, 0.13, 0.75, F.m('cream'), 8); a.position.set(sx * 0.62, 0, 0); arms.add(a); }
    const bell = named(dumbbell(kit, 1.4, 0.3), 'bell'); bell.position.y = 0.85; arms.add(bell);
    const key = windKey(kit, 0.8); key.rotation.y = Math.PI; key.position.set(0, 1.3, -0.5); g.add(key); return r.root; }, Strongbot);

// ============================================================ 9. Balloon Hound
class BalloonHound extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, hp: 1, speed: 2.5, gravity: 0, contactDamage: 1 }); this.bob = Math.random() * 6; this.deflate = 0; }
  onHit(hit, ctx) { const k = hit?.kind; if (['pierce', 'slash', 'shot', 'fire', 'magic'].includes(k) && !this.deflate) { this.deflate = 1.4; this.contactDamage = 0; this.sfx('whoosh', { pitch: 2.2 }); this.fx('poof', this.center(), { count: 6, color: C.pink }); return true; } return super.onHit(hit, ctx); }
  onStomp(player, ctx) { this.bouncePlayer(19); this.sfx('bounce', { pitch: 0.7 }); this.fx('poof', this.center(), { count: 12, color: C.pink }); this.die('poof'); }
  think(dt) {
    if (this.deflate > 0) { this.deflate -= dt; const a = this.t * 13; this.body.vel.set(Math.cos(a) * 9, Math.sin(this.t * 7) * 4, Math.sin(a) * 9); this.object3D.scale.setScalar(Math.max(0.2, this.deflate / 1.4)); if (this.deflate <= 0) { this.fx('confetti', this.center(), { count: 10 }); this.die('poof'); } return; }
    const p = this.plr(); const d = this.toPlayer(_v); this.bob += dt;
    if (p && d < 14) this.flyTo(dt, p.pos.x, p.pos.y + 1.2 + Math.sin(this.bob * 2) * 0.5, p.pos.z, this.speed, 2); else this.flyTo(dt, this.home.x + Math.cos(this.bob * 0.5) * 2, this.home.y + 1.5 + Math.sin(this.bob) * 0.4, this.home.z + Math.sin(this.bob * 0.5) * 2, 1.5, 2);
  }
  animate(dt) { this.rig.spin.rotation.z = Math.sin(this.t * 2) * 0.15; }
}
export const balloonHound = enemy('carni_balloon_hound', 'Balloon Hound', 'Floating balloon-animal pup that bumps into you. Stomp it for a HUGE bounce; poke it with something sharp and it whizzes around deflating', [1.2, 1.4, 1.4],
  { tags: ['balloon', 'flying', 'dog', 'bouncy'], props: { hp: HP(1), speed: SPEED(2.5), loot: LOOT('none') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.0); const g = r.inner; const c = 'pink'; const seg = (x, y, z, sx, sy, sz) => { const b = kit.blob(0.2, F.m(c, { emissive: 0x401020, emissiveIntensity: 0.2 }), undefined, sx, sy, sz); b.position.set(x, y, z); g.add(b); return b; };
    seg(0, 0.3, 0, 1, 1, 2.2); seg(0, 0.55, 0.45, 1, 1, 1.2); seg(0, 0.82, 0.55, 1.2, 1.1, 1.2); seg(0, 0.82, 0.85, 0.7, 0.6, 1.2); for (const sx of [-1, 1]) seg(sx * 0.15, 1.1, 0.5, 0.5, 1.4, 0.5); for (const [x, z] of [[0.15, 0.3], [-0.15, 0.3], [0.15, -0.3], [-0.15, -0.3]]) seg(x, -0.05, z, 0.5, 1.4, 0.5); seg(0, 0.45, -0.5, 0.5, 1.6, 0.5);
    const e = F.eyes('round'); e.scale.setScalar(0.6); e.position.set(0, 0.98, 0.8); g.add(e); const str = kit.cyl(0.01, 0.01, 0.8, F.m('white'), 4); str.position.set(0, -0.6, -0.5); g.add(str); return r.root; }, BalloonHound);

// ============================================================ 10. Tin Drummer (wind-up; wind it while run down and it marches FOR you)
class TinDrummer extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.6, hp: 2, speed: 2 });
    this.w = new Winder(this, { per: num(this.props.per, 8), start: 2, label: 'Wind the drummer', hand: true, bonk: false, onBurst: () => this.kaboom(), onWind: (src) => this.wound(src) });
    this.sticks = this.object3D.getObjectByName('sticks'); this.legs = [this.object3D.getObjectByName('tL'), this.object3D.getObjectByName('tR')]; this.cd = 1.5; this.selfWind = 0; this.friendly = false; this.setState('march');
  }
  wound(src) { if (!this.friendly && (src === 'hand' || src === 'hit' || src === 'spell')) { this.friendly = true; this.team = 'player'; this.contactDamage = 0; this.stompable = false; this.selfWind = 0; this.fx('sparkle', this.center(), { count: 12, color: C.bulb }); toast(this.ctx, 'You wound the Tin Drummer: it marches for YOU now!'); this.sfx('cheer', { pitch: 1.4 }); } }
  kaboom() { const ctx = this.ctx; for (const e of ctx.world?.entitiesInRadius?.(this.pos, 3.5, (x) => x.isEnemy && x !== this && !x.dead) || []) { _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize(); try { e.onHit?.({ kind: 'explosion', damage: 3, knock: 10, from: ctx.player, dir: _v.clone() }, ctx); } catch (err) {} } this.die('poof'); }
  onStomp(player, ctx) { if (this.friendly) { this.bouncePlayer(10); return; } super.onStomp(player, ctx); }
  onHit(hit, ctx) { if (this.friendly) { this.w.tryHit(hit); return false; } return super.onHit(hit, ctx); }
  getTarget() { if (!this.friendly) return super.getTarget?.() ?? this.ctx.player; return null; }
  think(dt, ctx) {
    this.w.step(dt); const r = this.w.rate; this.cd -= dt;
    if (r <= 0) { this.stopH(dt, 30); this.contactDamage = 0; this.w.hand = true; if (!this.friendly) { this.stompable = true; this.selfWind += dt; if (this.selfWind > num(this.props.rest, 3.5)) { this.selfWind = 0; this.w.wind('self', true); this.w.wind('self', true); } } else { this.w.hand = true; } return; }
    if (this.friendly) {
      // hunt the nearest enemy
      let best = null, bd = 14; for (const e of ctx.world?.entitiesInRadius?.(this.pos, 14, (x) => x.isEnemy && x !== this && !x.dead && !x.dying && x.team !== 'player') || []) { const dd = e.pos.distanceTo(this.pos); if (dd < bd) { bd = dd; best = e; } }
      const sp = this.speed * r * 1.2;
      if (best) { this.goTo(dt, best.pos.x, best.pos.z, sp, 6); if (bd < 1.6 && this.cd <= 0) { this.cd = 0.7 / r; this.sfx('pound', { pitch: 1.6 }); this.fx('ring', this.center(), { size: 1.2, color: C.bulb }); try { best.onHit?.({ kind: 'blunt', damage: 1, knock: 6, from: ctx.player, dir: _v.set(best.pos.x - this.pos.x, 0, best.pos.z - this.pos.z).normalize().clone() }, ctx); } catch (e) {} } }
      else { const p = ctx.player; if (p && p.pos.distanceTo(this.pos) > 3) this.goTo(dt, p.pos.x, p.pos.z, sp, 6); else this.stopH(dt); }
      return;
    }
    this.contactDamage = 1; this.stompable = true; this.w.hand = false; const d = this.toPlayer(_v);
    if (d < 12) this.chase(dt, this.speed * r, 1, 4); else this.patrol(dt, this.speed * r);
    if (d < 2.6 && this.cd <= 0) { this.cd = 2.5; this.sfx('pound', { pitch: 1.2 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { size: 2.6, color: C.crimson }); const p = this.plr(); if (p && Math.abs(p.pos.y - this.pos.y) < 0.8 && p.grounded !== false) this.hurtPlayer(1, 1); }
  }
  animate(dt) { const r = this.w.rate; const sw = Math.sin(this.t * 8 * Math.max(0.2, r)) * (r > 0 ? 0.5 : 0); this.legs.forEach((l, i) => { if (l) l.rotation.x = i ? sw : -sw; }); if (this.sticks) this.sticks.children.forEach((s, i) => { s.rotation.x = -0.5 + Math.abs(Math.sin(this.t * 10 * r + i * 1.6)) * (r > 0 ? 1 : 0.1); }); this.rig.spin.rotation.x = r > 0 ? 0 : 0.25; }
  dispose() { this.w?.dispose(); super.dispose?.(); }
}
export const tinDrummer = enemy('carni_tin_drummer', 'Tin Drummer', 'WIND-UP foe: marches at you drumming shockwaves, but runs down every few seconds. While it is slumped, WIND its key (Action) and it switches sides and drums on your enemies! Overwind it and it marches double-time, then goes BOOM', [1, 1.9, 1],
  { tags: ['windup', 'soldier', 'tin', 'convert', 'signature'], props: { hp: HP(2), speed: SPEED(2), per: { type: 'number', label: 'Seconds per wind', default: 8, min: 2, max: 30, step: 1 }, rest: { type: 'number', label: 'Self-winds after (s)', default: 3.5, min: 1, max: 20, step: 0.5 }, patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.6); const g = r.inner; for (const [n, x] of [['tL', -0.13], ['tR', 0.13]]) { const L = named(kit.group(), n); L.position.set(x, 0.55, 0); const lm = kit.cyl(0.08, 0.09, 0.55, F.m('ink'), 8); lm.position.y = -0.55; L.add(lm); g.add(L); }
    const body = kit.cyl(0.26, 0.28, 0.6, F.m('crimson'), 12); body.position.y = 0.55; g.add(body); for (let i = 0; i < 3; i++) { const b = kit.box(0.5, 0.04, 0.04, F.m('bulb')); b.position.set(0, 0.7 + i * 0.12, 0.25); g.add(b); }
    const head = ball(kit, 0.2, F.m('cream')); head.position.y = 1.3; g.add(head); const e = F.eyes('button'); e.scale.setScalar(0.45); e.position.set(0, 1.33, 0.17); g.add(e); const ch = ball(kit, 0.04, F.m('pink')); ch.position.set(0.11, 1.25, 0.16); g.add(ch);
    const hat = kit.cyl(0.18, 0.2, 0.45, F.m('ink'), 12); hat.position.y = 1.42; g.add(hat); const plume = ball(kit, 0.08, F.m('crimson')); plume.position.set(0, 1.92, 0.05); g.add(plume);
    const drum = kit.cyl(0.25, 0.25, 0.25, F.m('cream'), 14); drum.position.set(0, 0.45, 0.35); g.add(drum); for (const y of [0.45, 0.68]) { const b = kit.cyl(0.26, 0.26, 0.03, F.m('crimson'), 14); b.position.set(0, y, 0.35); g.add(b); }
    const sticks = named(kit.group(), 'sticks'); sticks.position.set(0, 0.95, 0.3); g.add(sticks); for (const sx of [-1, 1]) { const s = kit.cyl(0.02, 0.02, 0.4, F.m('wood'), 5); s.position.x = sx * 0.12; sticks.add(s); }
    const key = windKey(kit, 0.7); key.rotation.y = Math.PI; key.position.set(0, 0.8, -0.27); g.add(key); const pips = windPips(kit, 0.7); pips.position.set(0, 1.85, -0.05); g.add(pips); return r.root; }, TinDrummer);

// ============================================================ 11. Hoop Lion
class HoopLion extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.3, hp: 3, speed: 2.4, weak: { water: 2 } }); this.cd = 2; this.ring = this.object3D.getObjectByName('ring'); this.mane = this.object3D.getObjectByName('mane'); this.setState('prowl'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt; const p = this.plr();
    if (this.state === 'prowl') { if (d < 14) this.chase(dt, this.speed, 1, 3); else this.patrol(dt, 1.4); if (d < 2) this.strike(2, 0.3, 1, 1.5); if (p && d > 3.5 && d < 11 && this.cd <= 0) { this.setState('crouch'); this.sfx('roar', { pitch: 0.9 }); this.showAlert(); } }
    else if (this.state === 'crouch') { this.stopH(dt); this.turnToPlayer(6, dt); if (this.stateT > 0.7 && p) { this.setState('leap'); const dir = lobDir(this.pos, p.pos, 14, this.gravity || 30, _w); this.body.vel.set(dir.x * 14, Math.max(9, dir.y * 14), dir.z * 14); this.body.grounded = false; this.fx('fire', this.center(), { count: 10 }); this.sfx('whoosh'); } }
    else if (this.state === 'leap') { this.strike(1.5, -1, 1, 1.8); if (this.stateT > 0.25 && this.body.grounded) { this.setState('land'); this.sfx('stomp'); this.fx('dust', this.pos.clone(), { count: 10, color: C.sawdust }); this.cd = num(this.props.interval, 3); } }
    else if (this.state === 'land') { this.stopH(dt, 30); if (this.stateT > 0.9) this.setState('prowl'); }
  }
  animate(dt) { const leap = this.state === 'leap'; if (this.ring) { this.ring.visible = leap; this.ring.rotation.z += dt * 4; } this.rig.base.scale.y = this.state === 'crouch' ? 0.8 : 1; if (this.mane) this.mane.rotation.z = Math.sin(this.t * 3) * 0.1; }
}
export const hoopLion = enemy('carni_hoop_lion', 'Hoop Lion', 'Clockwork circus lion that crouches, roars, then LEAPS at you through a ring of fire. Sidestep the pounce and hit it while it recovers. A soggy mane (water) hurts it double', [1.4, 1.5, 2.2],
  { tier: 1, tags: ['lion', 'pounce', 'circus', 'animal'], props: { hp: HP(3), speed: SPEED(2.4), interval: { type: 'number', label: 'Leap cooldown', default: 3, min: 1, max: 10, step: 0.5 }, patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.3); const g = r.inner; const body = kit.blob(0.45, F.m('gold'), undefined, 1, 0.85, 1.9); body.position.y = 0.45; g.add(body);
    for (const [x, z] of [[0.25, 0.5], [-0.25, 0.5], [0.25, -0.5], [-0.25, -0.5]]) { const l = kit.cyl(0.1, 0.12, 0.5, F.m('gold'), 8); l.position.set(x, 0, z); g.add(l); const paw = ball(kit, 0.12, F.m('cream')); paw.position.set(x, 0.05, z + 0.05); g.add(paw); }
    const mane = named(kit.group(), 'mane'); mane.position.set(0, 1.0, 0.75); g.add(mane); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const m = coneC(kit, 0.14, 0.4, F.m(i % 2 ? 'crimson' : 'orange'), 5); m.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, -0.05); m.rotation.z = a - Math.PI / 2; mane.add(m); }
    const head = ball(kit, 0.3, F.m('gold')); head.position.set(0, 1.0, 0.85); g.add(head); const muz = kit.blob(0.14, F.m('cream'), undefined, 1.4, 0.8, 1); muz.position.set(0, 0.82, 1.1); g.add(muz); const nose = ball(kit, 0.06, F.m('ink')); nose.position.set(0, 0.98, 1.22); g.add(nose);
    const e = F.eyes('angry'); e.scale.setScalar(0.55); e.position.set(0, 1.12, 1.08); g.add(e); const tail = kit.cyl(0.04, 0.04, 0.7, F.m('gold'), 6); tail.rotation.x = -0.9; tail.position.set(0, 0.7, -0.9); g.add(tail); const tuft = ball(kit, 0.1, F.m('crimson')); tuft.position.set(0, 1.2, -1.35); g.add(tuft);
    const ring = named(torusC(kit, 1.0, 0.07, F.g('orange', 1)), 'ring'); ring.position.set(0, 0.8, 0.3); ring.visible = false; g.add(ring); for (let i = 0; i < 8; i++) { const fl = coneC(kit, 0.1, 0.3, F.g('bulb', 1), 5); const a = (i / 8) * Math.PI * 2; fl.position.set(Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0); fl.rotation.z = a - Math.PI / 2; ring.add(fl); }
    const key = windKey(kit, 0.6); key.rotation.y = Math.PI; key.position.set(0, 0.9, -0.85); g.add(key); return r.root; }, HoopLion);

// ============================================================ 12. Gallery Duck
class GalleryDuck extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9, hp: 1, speed: 2, gravity: 0, stompable: true, loot: 'carni_ticket' }); this.u = 0; this.dir = 1; this.cd = 1 + Math.random(); this.span = num(this.props.span, 3); }
  think(dt) {
    const ax = Math.cos(this.homeYaw), az = -Math.sin(this.homeYaw); this.u += this.dir * this.speed * dt; if (Math.abs(this.u) > this.span) { this.u = Math.sign(this.u) * this.span; this.dir *= -1; }
    this.body.vel.set((this.home.x + ax * this.u - this.pos.x) * 10, (this.home.y - this.pos.y) * 10, (this.home.z + az * this.u - this.pos.z) * 10);
    this.turnToPlayer(3, dt); this.cd -= dt; const d = this.toPlayer(_v);
    if (d < 14 && this.cd <= 0) { this.cd = num(this.props.interval, 1.8); const from = _w.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 0.65, this.pos.z + Math.cos(this.yaw) * 0.5).clone(); this.shoot('carni_duck_squirt', from, this.aimAt(from).clone()); this.sfx('splash', { pitch: 1.8, volume: 0.5 }); }
  }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 6) * 0.08; }
}
export const galleryDuck = enemy('carni_gallery_duck', 'Gallery Duck', 'Tin shooting-gallery duck that slides along its rail (its X axis) squirting water. Turnabout is fair play: one hit flips it', [1, 1, 0.8],
  { tags: ['duck', 'tin', 'shooter', 'water', 'gallery'], props: { hp: HP(1), speed: SPEED(2), span: { type: 'number', label: 'Slides +/- (m)', default: 3, min: 0, max: 20, step: 0.5 }, interval: { type: 'number', label: 'Squirt interval', default: 1.8, min: 0.5, max: 8, step: 0.1 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.9); const g = r.inner; const base = F.panel(0.7, 0.12, 0.4, 'teal', 0.04); g.add(base); const b = kit.blob(0.32, F.m('bulb'), undefined, 1.4, 0.8, 0.45); b.position.y = 0.1; g.add(b);
    const h = ball(kit, 0.2, F.m('bulb')); h.position.set(0.05, 0.68, 0.05); g.add(h); const bk = coneC(kit, 0.07, 0.22, F.m('orange'), 6); bk.rotation.x = Math.PI / 2; bk.position.set(0.05, 0.65, 0.28); g.add(bk); const e = F.eyes('angry'); e.scale.setScalar(0.45); e.position.set(0.05, 0.75, 0.2); g.add(e);
    const tgt = cylC(kit, 0.14, 0.14, 0.03, F.m('crimson'), 14); tgt.rotation.x = Math.PI / 2; tgt.position.set(-0.1, 0.32, 0.16); g.add(tgt); const tgt2 = cylC(kit, 0.07, 0.07, 0.04, F.m('cream'), 12); tgt2.rotation.x = Math.PI / 2; tgt2.position.set(-0.1, 0.32, 0.17); g.add(tgt2); return r.root; }, GalleryDuck);

// ============================================================ 13. Wobble Cyclist
class WobbleCyclist extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.8, hp: 2, speed: 6 }); this.ang = Math.random() * 6; this.v = 0; this.wheel = this.object3D.getObjectByName('uwheel'); this.setState('circle'); this.cd = 3; }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'topple') { this.stopH(dt, 12); if (this.stateT > num(this.props.dizzy, 2)) this.setState('circle'); return; }
    let tx, tz;
    if (this.state === 'circle') { if (!p || d > 18) { tx = this.home.x + Math.cos(this.t) * 3; tz = this.home.z + Math.sin(this.t) * 3; } else { this.ang += dt * 0.9; tx = p.pos.x + Math.cos(this.ang) * 5; tz = p.pos.z + Math.sin(this.ang) * 5; } if (p && d < 12 && this.cd <= 0) { this.setState('charge'); this.cd = 4; this.sfx('whistle', { pitch: 1.5 }); } }
    else { tx = p ? p.pos.x : this.pos.x; tz = p ? p.pos.z : this.pos.z; if (this.stateT > 2) this.setState('circle'); this.strike(1.2, 0.3, 1, 1.5); }
    // poor brakes: velocity eases toward the desired heading slowly
    const want = this.state === 'charge' ? this.speed * 1.4 : this.speed; _w.set(tx - this.pos.x, 0, tz - this.pos.z); const dd = _w.length() || 1; _w.multiplyScalar(want / dd);
    const k = Math.min(1, dt * 1.4); this.body.vel.x += (_w.x - this.body.vel.x) * k; this.body.vel.z += (_w.z - this.body.vel.z) * k; const hs = Math.hypot(this.body.vel.x, this.body.vel.z); if (hs > 0.3) this.turnToward(yawOf(this.body.vel.x, this.body.vel.z), 10, dt);
    if (this._wall) { this._wall = false; this.setState('topple'); this.sfx('clang'); this.fx('star', this.center(), { count: 6 }); }
  }
  animate(dt) { const hs = Math.hypot(this.body.vel.x, this.body.vel.z); if (this.wheel) this.wheel.rotation.x += hs * dt / 0.35; this.rig.spin.rotation.z = this.state === 'topple' ? Math.min(1.3, this.stateT * 4) : Math.sin(this.t * 5) * 0.12; }
}
export const wobbleCyclist = enemy('carni_wobble_cyclist', 'Wobble Cyclist', 'Unicycling clown that circles you at speed, then charges. Terrible brakes: lure it into a wall and it topples over (then stomp it)', [1, 2, 1],
  { tags: ['clown', 'unicycle', 'fast', 'charger'], props: { hp: HP(2), speed: SPEED(6), dizzy: { type: 'number', label: 'Topple time', default: 2, min: 0.5, max: 6, step: 0.1 }, loot: LOOT() } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.8); const g = r.inner; const wheel = named(kit.group(), 'uwheel'); wheel.position.y = 0.35; g.add(wheel); const wm = cylC(kit, 0.35, 0.35, 0.1, F.m('ink'), 16); wm.rotation.z = Math.PI / 2; wheel.add(wm); const hub = cylC(kit, 0.12, 0.12, 0.12, F.m('brass'), 10); hub.rotation.z = Math.PI / 2; wheel.add(hub); for (let i = 0; i < 4; i++) { const s = kit.box(0.04, 0.6, 0.04, F.m('bulb')); s.geometry.translate(0, -0.3, 0); s.rotation.x = (i / 4) * Math.PI; wheel.add(s); }
    const post = kit.cyl(0.04, 0.04, 0.5, F.m('brass'), 6); post.position.y = 0.35; g.add(post); const seat = F.panel(0.3, 0.08, 0.2, 'crimson', 0.03); seat.position.y = 0.85; g.add(seat);
    const body = kit.blob(0.3, F.m('mint'), undefined, 1, 1.2, 0.85); body.position.y = 0.9; g.add(body); for (let i = 0; i < 3; i++) { const dot = ball(kit, 0.06, F.m('crimson')); dot.position.set(0, 1.05 + i * 0.12, 0.25); g.add(dot); }
    const h = clownHead(kit, 0.24, { hat: 'cone', hair: 'purple' }); h.position.y = 1.55; g.add(h); return r.root; }, WobbleCyclist);

export const ENEMIES = [juggleJack, stiltStrider, cannonClown, pieFlinger, mirrorMime, tightropeTabby, popcornPopper, popcornKettle, strongbot, balloonHound, tinDrummer, hoopLion, galleryDuck, wobbleCyclist];
