import {markOnPlanet} from '../play/orbits.js';
import {startPulse,drawPulse,pulseMesh} from '../play/pulseMesh.js';
import {orbitRebound,arcVelocity,arenaPoint,floorMark,clearBossShots,lobVelocity,surfaceSite,surfaceLine,hitsLine,strikeGuide,impactRing,sweepTube,drawSweep} from './bossPath.js';
import {arenaMark,updateMark} from '../play/materialMark.js';
import {weaponTouches,floorRing} from '../play/contactShape.js';
import {remember,returnTo} from '../play/rewind.js';
import {cardTerrain,spellLifetime,orientTerrain,followTerrain,shapeAxis,shapePoint,canRaise,expireTerrain,tradePlaces,orientEffect,scenePoint,localPoint,shotPoint} from '../play/spellSpace.js';
// Wave 3 stream W3-12 (Combat depth). Owner: w3_combat. docs/design/mech_combat.md B0-B7, B9-B10 (B8 suits and C clockwork
// enemies belong to other streams). Runtime systems: src/systems/{combat,weapons,loadout,spells,fusion,mods,style,elements,
// director,projectileKit}.js. This file holds every maker-facing part of the stream (always loaded, wired in
// src/franchises/meadow/index.js):
//   cb_temp_shape   temporary terrain made by spells, fusions and weapons (disc, pillar, pole, peg, rope, flower, boulder, tree,
//                   device) with a lifetime ring; Grove resonance makes grown shapes last x2
//   cb_decoy        a copy of the hero that enemies chase (Mirage Step, Frost Twin, Shade Twin)
//   cb_candy        speed candy (Sugarcoat mod)
//   cb_fan_blade, cb_shard, cb_foe_bolt, cb_foe_lob, cb_boss_orb   projectiles
//   mod_<id> x34    pickups for the W3 verb mods (slots Core / Payload / Trigger)
//   cb_gear_case    Gear Display Case (B1.5): a weapon with tier, traits, lock, respawn
//   cb_rank_bench   Tinker upgrade bench (B2.2): rank perks, trigger slot, tiers; cb_deck_table (B3.7): deck, twists, opening hand
//   cb_mana_font    mana refill zone; cb_shrine_<wind|earth|light|shadow> element shrines (the other four exist in _base/creatures.js)
//   cb_surface      surface patch (B7.2 painter): flame / puddle / ice / charged / oil / mud / bramble / glow / shade / updraft / paint
//   cb_combat_profile  zone that gives every enemy inside it a defence profile (guard / armour / poise / weak point / role)
//   cb_foe          role enemy (B9.1, 12 roles) using the telegraph standard and the squad director's attack tokens
//   boss_core       light Boss Builder (B10.4): 12 patterns x 20 attack modules, 1-3 phases, weak rule
//   48 new spells (B3.6: 6 per school) through defineSpell (pickups spell_<id>)
//   combatShowcase  showcase levels (ask: SPECIAL_SHOWCASE_KEYS in src/franchises/index.js, see docs/HOOKS3.md)
// Conventions: bottom-centre origin, +Z front, props {type, label, default, tip}. Hints use glyph helpers, never raw keys.
import * as THREE from 'three';
import { box, cyl, sensor, sensorCyl, climbVolume } from '../collision/shapes.js';
import { EnemyBase, fwd, yawOf } from './enemies_base.js';
import { makeRig, ball, cylC, coneC, at, sc, bigEyes, cheeks, alertMark } from './enemies_models.js';
import { Mech, num, str, bool } from './mech_util.js';
import { Collectible } from '../gfx/partkit.js';
import { defineProjectile, defineSpell, getWeapon, allWeapons, getSpell, getProjectile } from '../systems/api.js';
import { getMod, attachMod, triggerOpen, unlockTrigger, slotsOf, W3_MODS, MOD_SETS, SLOT_INFO } from '../systems/mods.js';
import { FAMILIES, ARCHETYPES, TRAITS, TIERS, RANK_PERKS, weaponInfo, GEAR_PROPS, REHOME } from '../systems/weapons.js';
import { SCHOOLS, CARD_TYPES, spellMeta, spellTeleport } from '../systems/spells.js';
import { SURFACES, SURFACE_KINDS, EL_COLOR } from '../systems/elements.js';
import { ROLES } from '../systems/combat.js';
import { domNav, hintHTML } from '../ui/hud/menunav.js';
import { glyphText } from '../input/glyphs.js';
import { MASK } from '../core/constants.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos.clone ? pos.clone() : V(pos.x, pos.y, pos.z), o || {}); } catch (e) {} };
const toast = (ctx, t) => { try { if (ctx.game?.toast) ctx.game.toast(t); else ctx.events?.emit('toast', t); } catch (e) {} };
const hex = (c, d) => { if (typeof c === 'number') return c; if (typeof c === 'string' && /^#?[0-9a-f]{6}$/i.test(c)) return parseInt(c.replace('#', ''), 16); return d; };
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const CH = (label = 'Signal channel', tip = 'Channel to pulse (leave empty for none)') => ({ type: 'channel', label, default: '', tip });
const foesNear = (ctx, pos, r, skip) => ctx.world?.entitiesInRadius?.(pos, r, (x) => x.isActor && x !== ctx.player && x !== skip && !x.dead && !x.dying && !x.isPal && !x.friendly && !x.isProjectile && !x.isProp) || [];
const ringGeo = (() => { let g = null; return () => (g ||= (() => { const r = new THREE.RingGeometry(0.9, 1, 40); r.rotateX(-Math.PI / 2); r.userData.shared = true; return r; })()); })();

// =====================================================================================================================
// cb_temp_shape: temporary terrain
// =====================================================================================================================
const SHAPES = ['disc', 'pillar', 'pole', 'peg', 'rope', 'flower', 'boulder', 'tree', 'device'];
function shapeMesh(part, kit) {
  const p = part.props || {}, sh = SHAPES.includes(p.shape) ? p.shape : 'disc';
  const w = Math.max(0.2, +p.w || 1), h = Math.max(0.08, +p.h || 0.3), d = Math.max(0.2, +p.d || w), c = hex(p.color, 0xc9a46a);
  const g = kit.group();
  if (sh === 'disc') { g.add(kit.roundedBox(w, h, d, Math.min(0.08, h * 0.4), c)); const rim = kit.box(w * 0.86, 0.02, d * 0.86, 0xffffff, { transparent: true, opacity: 0.35 }); rim.position.y = h + 0.005; g.add(rim); }
  else if (sh === 'pillar') { g.add(kit.roundedBox(w, h, d, Math.min(0.12, w * 0.15), c)); const cap = kit.roundedBox(w * 1.08, Math.min(0.18, h * 0.2), d * 1.08, 0.05, 0xffffff, { transparent: true, opacity: 0.35 }); cap.position.y = h - Math.min(0.18, h * 0.2) * 0.5; g.add(cap); }
  else if (sh === 'pole') { g.add(kit.cyl(Math.max(0.06, w * 0.12), Math.max(0.06, w * 0.12), h, c, 10)); }
  else if (sh === 'peg') { g.add(kit.roundedBox(w, h, d, 0.04, c)); const pin = kit.cyl(0.05, 0.05, 0.4, 0x8a6a4a, 8); pin.rotation.x = Math.PI / 2; pin.position.set(0, h * 0.5, -d * 0.5); g.add(pin); }
  else if (sh === 'rope') { const n = Math.max(2, Math.round(d / 0.35)); for (let i = 0; i < n; i++) { const k = kit.roundedBox(w, h, d / n * 0.82, 0.03, i % 2 ? c : 0xb08a58); k.position.z = -d / 2 + (i + 0.5) * (d / n); g.add(k); } }
  else if (sh === 'flower') { const stem = kit.cyl(0.08, 0.1, h * 0.6, 0x3fa046, 8); g.add(stem); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const pet = kit.sphere(w * 0.22, c); pet.scale.set(1, 0.35, 1); pet.position.set(Math.cos(a) * w * 0.28, h * 0.55, Math.sin(a) * w * 0.28); g.add(pet); } const mid = kit.sphere(w * 0.18, 0xffe14a); mid.scale.set(1, 0.5, 1); mid.position.y = h * 0.6; g.add(mid); }
  else if (sh === 'boulder') { const geo = new THREE.IcosahedronGeometry(0.5, 1); geo.translate(0, 0.5, 0); const m = kit.mesh(geo, c); m.scale.set(w, h, d); g.add(m); }
  else if (sh === 'tree') { g.add(kit.cyl(w * 0.14, w * 0.2, h * 0.55, 0x8a5a32, 10)); const top = kit.sphere(w * 0.55, c); top.position.y = h * 0.45; top.scale.set(1, 0.85, 1); g.add(top); }
  else if (sh === 'device') { g.add(kit.cyl(w * 0.35, w * 0.4, h, 0x3a3f4a, 14)); const l = kit.sphere(w * 0.12, c, { emissive: kit.col(c) }); l.position.y = h; g.add(l); }
  const ring = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
  ring.name = 'life'; ring.position.y = h+.045; ring.scale.setScalar(sh==='pole'?w*.12+.22:Math.max(w,d)*.58+.1);
  ring.renderOrder = 5; g.add(ring);
  return g;
}
class TempShape extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    const p = part.props || {};
    this.shape = SHAPES.includes(p.shape) ? p.shape : 'disc';
    const {life,warning}=spellLifetime(this.shape,p.life,p.arena?1:ctx.spells?.growMul?.());
    this.life0=this.life=life;this.warning=warning;
    this.ring = this.object3D.getObjectByName('life'); this.ringR = this.ring ? this.ring.scale.x : 1;
    this.once = !!p.once; this.rise = +p.rise || 0; this.isTempShape = true; this.heavy = !!p.heavy;
    if (Number.isFinite(+p.yaw) && p.yaw !== '') this.yaw = +p.yaw;
    this.risen=0;
    if(!p.arena)orientTerrain(this);
    if (this.shape === 'boulder' || this.shape === 'pillar') this.material = 'stone';
    fx(ctx, 'sparkle', shapePoint(this,.4), { count: 6, color: hex(p.color, 0xffffff) });
  }
  step(dt, ctx) {
    if(this.arenaMark)placeArenaShape(this);else followTerrain(this);
    if(this.stalk){
      // The cap and the climb sensor share one clock and one expiry signal.
      if(!this.stalk.alive){this.destroy();return}
      this.life=this.stalk.life;
    }else this.life=Math.max(0,this.life-dt);
    if(this.rise){
      if(canRaise(this,this.rise*dt))this.risen+=this.rise*dt;
      this.pos.copy(this._spellMark?.pos||this.home).addScaledVector(shapeAxis(this),this.risen);
    }
    if(this.life<=0&&!this.stalk){
      if(this.part.props.arena||this.shape==='device'||this._spent)this.destroy();
      else expireTerrain(this);
      if(!this.alive){fx(ctx,'poof',shapePoint(this,.3),{count:8});return}
    }
    if(this.ring){
      // Keep a last-second cue outside the solid. A tiny disappearing ring
      // under a platform can't be seen from a rider's camera.
      const r=this.ring,f=this.life/this.life0,warn=this.life<=this.warning;
      const pulse=warn?.5+.5*Math.sin(this.t*11):0;
      r.scale.setScalar(this.ringR*(warn?1+.09*pulse:.86+.14*f));
      r.material.opacity=warn?.64+.33*pulse:.57;
      r.material.color.setHex(this.life<=0?0x2dfbea:warn?0xff8338:0xffffff);
      if(this.shape==='pole'){
        const p=ctx.player,h=Math.max(.08,+this.part.props.h||.3);
        const grip=warn&&(p?.climb?.collider?.original||p?.climb?.collider)?.owner===this;
        r.position.y=grip?Math.min(h,p.pos.clone().sub(this.pos).dot(shapeAxis(this))+p.height*.75):.12+(h-.12)*f;
      }
    }
  }
  onContact(p, c, ctx) {
    if (this.shape !== 'flower' || !c || (c.kind !== 'ground' && c.kind !== 'stomp' && c.kind !== 'overlap')) return;
    const up=V(0,1,0);if(p.gravityFrame)up.applyQuaternion(p.gravityFrame.q);
    if (p.mounted || p.vel?.dot(up)>2 || (this._bT || 0)>this.t) return;
    this._bT=this.t+.3;
    p.bounce?.(16);
    sfx(ctx,'bounce',this.pos,{pitch:1.3});fx(ctx,'confetti',shapePoint(this,.5),{count:8});
    if(this.once){this._spent=true;this.life=Math.min(this.life,.05)}
  }
  onHit(hit) { if (this.shape === 'device' && hit) { this.life = 0.01; } }
}
function shapeColliders(part) {
  const p = part.props || {}, sh = SHAPES.includes(p.shape) ? p.shape : 'disc';
  const w = Math.max(0.2, +p.w || 1), h = Math.max(0.08, +p.h || 0.3), d = Math.max(0.2, +p.d || w);
  if (sh === 'flower') return [sensorCyl(w * 0.5, h + 0.3)];
  if (sh === 'device') return [];
  if (sh === 'pole') return [climbVolume('pole', 0.3, h, 0.3)];
  if (sh === 'tree') return [cyl(w * 0.2, h * 0.55), box(w * 0.9, 0.3, w * 0.9, [0, h * 0.55, 0])];
  if (p.solid === false) return [];
  return [box(w, h, d)];
}
const tempShapeDef = {
  id: 'cb_temp_shape', category: 'magic', label: 'Spell Shape', hidden: true, tier: 2, size: [1, 0.3, 1], scaleMode: 'none', tags: ['temporary', 'spell', 'terrain'],
  description: 'Temporary terrain made by spells, fusions and weapons: disappears when its ring runs out.',
  props: { shape: S('Shape', SHAPES, 'disc', 'What it is'), w: N('Width (m)', 1.6, 0.2, 12, 0.1, 'Size across'), h: N('Height (m)', 0.3, 0.08, 12, 0.05, 'Height'), d: N('Depth (m)', 1.6, 0.2, 14, 0.1, 'Size front to back'),
    color: { type: 'color', label: 'Colour', default: '#c9a46a', tip: 'Tint' }, life: N('Lasts (s)', 8, 0.5, 120, 0.5, 'Seconds before it fades'), solid: B('Solid', true, 'Stand on it'), once: B('One bounce', false, 'Flowers: pops after one bounce'), rise: N('Rise speed', 0, 0, 4, 0.1, 'Floats upward while you stand on it') },
  buildMesh: (part, kit) => shapeMesh(part, kit), colliders: shapeColliders, create: (part, ctx) => new TempShape(part, ctx),
};

// =====================================================================================================================
// cb_decoy: enemies chase it (wraps ctx.targetProvider while alive)
// =====================================================================================================================
// Cloaks and decoys can end in any order. A finished layer must delegate
// even under a newer lure and must not be restored when that lure ends.
function targetLayer(ctx,choose){
  const resolve=e=>{
    const result=choose?.(e);
    return result===undefined?resolve.previousTarget?.(e):result;
  };
  resolve.previousTarget=ctx.targetProvider;
  ctx.targetProvider=resolve;
  return ()=>{
    choose=null;
    resolve.spentLayer=true;
    if(ctx.targetProvider!==resolve)return;
    let prev=resolve.previousTarget;
    while(prev?.spentLayer)prev=prev.previousTarget;
    ctx.targetProvider=ctx.worldRef?._disposed?null:prev;
  };
}
const DECOY_TINT = { hero: 0xff8ad8, ice: 0xbfeaff, shade: 0x4a2a6a, light: 0xfff2a8 };
class Decoy extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.life = Math.max(0.5, num(part, 'life', 5)); this.isDecoy = true; this.radius = 0.4; this.height = 1.6; this.vel = V(); this.hp = 3;
    this.dead=false;
    orientTerrain(this);
    (ctx._decoys??=new Set()).add(this);
    this._unmask=targetLayer(ctx,e=>{
      if(this.alive!==false&&e?.isEnemy&&!e.isPal&&e.pos.distanceTo(this.pos)<14)return this;
    });
  }
  hurt() { this.hp--; if (this.hp <= 0) this.life = 0; fx(this.ctx,'sparkle',shapePoint(this,1),{count:4}); return true; }
  bounce() {}
  step(dt,ctx){
    followTerrain(this);
    this.life-=dt;this.yaw+=dt*.5;
    this.object3D.visible=this.life>=1||Math.sin(this.t*30)>0;
    if(this.life<=0){fx(ctx,'poof',shapePoint(this,.8),{count:10});this.destroy()}
  }
  onHit(hit) { this.hurt(); }
  dispose(){this.ctx._decoys.delete(this);this._unmask()}
}
const decoyDef = {
  id: 'cb_decoy', category: 'magic', label: 'Decoy', hidden: true, tier: 2, size: [0.8, 1.6, 0.8], scaleMode: 'none', tags: ['decoy', 'spell'],
  description: 'A copy of the hero that nearby enemies chase until it fades (or takes 3 hits).',
  props: { life: N('Lasts (s)', 5, 0.5, 30, 0.5, 'Seconds before it fades'), tint: S('Look', Object.keys(DECOY_TINT), 'hero', 'Colour of the copy') },
  buildMesh: (part, kit) => { const c = DECOY_TINT[part.props?.tint] ?? DECOY_TINT.hero; const m = { transparent: true, opacity: 0.6 }; const g = kit.group(); const body = kit.cyl(0.32, 0.38, 0.9, c, 14, m); body.position.y = 0.1; g.add(body); const head = kit.sphere(0.3, c, m); head.position.y = 1.0; g.add(head); for (const sx of [-1, 1]) { const e = kit.sphere(0.06, 0xffffff, { emissive: kit.col(0xffffff) }); e.position.set(sx * 0.11, 1.28, 0.24); g.add(e); } return g; },
  colliders: () => [], create: (part, ctx) => new Decoy(part, ctx),
};

// =====================================================================================================================
// cb_candy: speed candy (Sugarcoat mod)
// =====================================================================================================================
class Candy extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2, bobAmp: 0.08, radius: 0.55, centerY: 0.4 }); }
  onCollect(ctx) { const p = ctx.player; if (!p) return; p._cbSpeedN = Math.min(3, (p._cbSpeedN || 0) + 1); p._cbSpeedT = Math.max(p._cbSpeedT || 0, (ctx.time || 0) + 4); sfx(ctx, 'powerup', this.pos, { pitch: 1.6 }); fx(ctx, 'confetti', this.pos.clone().setY(this.pos.y + 0.5), { count: 10 }); toast(ctx, 'Sugar rush! Faster for 4 s'); }
}
const candyDef = {
  id: 'cb_candy', category: 'items', label: 'Speed Candy', tier: 1, size: [0.6, 0.6, 0.6], scaleMode: 'none', tags: ['pickup', 'speed'],
  description: 'Touch it: run faster for 4 s (stacks 3 times). Dropped by foes hit with the Sugarcoat mod.', props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const s = kit.sphere(0.2, 0xff6ab0); s.position.y = 0.2; g.add(s); for (const sx of [-1, 1]) { const w = kit.cone(0.14, 0.2, 0xffd0e8, 8); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.3, 0.4, 0); g.add(w); } const spin = kit.group(g); spin.name = 'spin'; return kit.group(spin); },
  create: (part, ctx) => new Candy(part, ctx),
};

// =====================================================================================================================
// projectiles
// =====================================================================================================================
const fanBlade = defineProjectile({ id: 'cb_fan_blade', label: 'Fan Blade', speed: 18, radius: 0.22, life: 0.6, hit: { kind: 'slash', damage: 0.8, knock: 3 }, trail: 'sparkle', color: 0xdff4ff, spin: 18,
  buildMesh: (kit) => { const g = new THREE.TorusGeometry(0.2, 0.05, 4, 12, Math.PI * 1.3); const m = new THREE.Mesh(g, kit.mat(0xdff4ff, { emissive: kit.col(0x9fd8ff) })); m.rotation.x = Math.PI / 2; m.position.y = 0.12; return kit.group(m); } });
const shard = defineProjectile({ id: 'cb_shard', label: 'Split Shard', speed: 16, radius: 0.12, life: 0.5, hit: { kind: 'shot', damage: 0.5, knock: 1 }, trail: 'sparkle', color: 0xffd27a, spin: 20,
  buildMesh: (kit) => { const g = new THREE.OctahedronGeometry(0.14, 0); g.translate(0, 0.12, 0); return kit.group(new THREE.Mesh(g, kit.mat(0xffd27a, { emissive: kit.col(0xff9a3a) }))); } });
const foeBolt = defineProjectile({ id: 'cb_foe_bolt', label: 'Foe Bolt', speed: 13, radius: 0.2, life: 2.6, hit: { kind: 'shot', damage: 1, knock: 6 }, trail: 'magic', color: 0xff5a5a,
  buildMesh: (kit) => { const s = kit.sphere(0.2, 0xff5a5a, { emissive: kit.col(0xff2a2a) }); return kit.group(s); } });
const foeLob = defineProjectile({ id: 'cb_foe_lob', label: 'Foe Lob', speed: 11, gravity: 20, radius: 0.3, life: 3, splash: 1.8, hit: { kind: 'explode', damage: 1, knock: 8 }, trail: 'smoke', color: 0x8a6a4a,
  buildMesh: (kit) => { const s = kit.sphere(0.3, 0x6a5040); const f = kit.cyl(0.04, 0.04, 0.2, 0xffd23f, 6); f.position.y = 0.55; return kit.group(s, f); } });
const bossOrb = defineProjectile({ id: 'cb_boss_orb', label: 'Boss Orb', speed: 9, radius: 0.38, life: 4, hit: { kind: 'shot', damage: 1, knock: 9 }, trail: 'magic', color: 0xc58cff, homing: 1.2,
  buildMesh: (kit) => { const s = kit.sphere(0.38, 0xc58cff, { emissive: kit.col(0x8a4aff) }); return kit.group(s); } });

// =====================================================================================================================
// W3 mod pickups (34)
// =====================================================================================================================
class ModPickup extends Collectible {
  constructor(part, ctx, mod) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.1, radius: 0.6, centerY: 0.6 }); this.mod = mod; }
  collect(ctx) {
    const wid = ctx.equipment?.active; const t = ctx.time || 0;
    const why = !wid ? 'Hold a weapon to fit a mod' : (this.mod.slot === 'trigger' && !triggerOpen(ctx, wid)) ? `${this.mod.label}: this weapon has no Trigger slot yet (Fabled tier, or unlock it at an Upgrade Bench)` : null;
    if (why) { if (!(this._warnT > t)) { this._warnT = t + 2.5; toast(ctx, why); } return; }
    super.collect(ctx);
  }
  onCollect(ctx) {
    const r = attachMod(ctx, this.mod.id);
    const p = this.pos.clone().setY(this.pos.y + 0.6);
    if (!r.ok) { toast(ctx, r.reason === 'trigger' ? `${this.mod.label}: this weapon has no Trigger slot (Fabled tier or a Tinker upgrade opens it)` : r.reason === 'noweapon' ? 'Hold a weapon to fit a mod' : `${this.mod.label}: does not fit`); return; }
    sfx(ctx, 'equip', p, { pitch: 1.3 }); fx(ctx, 'ring', p, { color: this.mod.color, size: 1.2 });
    toast(ctx, `${SLOT_INFO[this.mod.slot]?.label}: ${this.mod.label} fitted${r.ejected ? ' (' + (getMod(r.ejected)?.label || r.ejected) + ' popped off)' : ''}`);
  }
}
function modChipMesh(mod, kit) {
  const g = kit.group(); const slotC = { core: 0x4d8dff, payload: 0xff9a2e, trigger: 0xff4dc4 }[mod.slot] ?? 0xffffff;
  const chip = kit.roundedBox(0.7, 0.14, 0.7, 0.05, slotC); chip.position.y = -0.07; g.add(chip);
  const gem = kit.sphere(0.2, mod.color, { emissive: kit.col(mod.color) }); gem.position.y = 0.02; g.add(gem);
  for (let i = 0; i < 4; i++) { const pin = kit.box(0.08, 0.04, 0.16, 0xd8c070); const a = (i / 4) * TAU; pin.position.set(Math.cos(a) * 0.38, -0.05, Math.sin(a) * 0.38); pin.rotation.y = -a; g.add(pin); }
  const spin = kit.group(g); spin.name = 'spin'; spin.position.y = 0.55; return kit.group(spin);
}
const modPickups = W3_MODS.filter(Boolean).map((m) => ({
  id: 'mod_' + m.id, category: 'gear', label: 'Mod: ' + m.label, tier: 2, size: [1, 1.4, 1], scaleMode: 'none', tags: ['mod', m.slot, 'tinker', m.set || ''].filter(Boolean),
  description: `${SLOT_INFO[m.slot]?.label} mod. ${m.desc}. Touch it with a weapon in hand: it replaces the mod in the same slot.${m.set ? ' Set: ' + (MOD_SETS.find((x) => x.id === m.set)?.label || m.set) + '.' : ''}`,
  props: {}, buildMesh: (part, kit) => modChipMesh(m, kit), create: (part, ctx) => new ModPickup(part, ctx, m),
}));

// =====================================================================================================================
// shared modal panel (uiStack modal through domNav: pauses the world, frees the pointer, Esc / back closes)
// =====================================================================================================================
const PANEL_CSS = `.cb-panel{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,12,30,.55);z-index:60;font-family:inherit}
.cb-panel .card{background:#fffaf0;color:#2a2340;border-radius:18px;padding:16px 18px;min-width:min(560px,92vw);max-width:94vw;max-height:86vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.35);border:3px solid #ffd23f}
.cb-panel h2{margin:0 0 4px;font-size:22px}.cb-panel .sub{margin:0 0 10px;font-size:13px;opacity:.8}
.cb-panel .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}.cb-panel .lbl{flex:1 1 160px;font-size:14px}
.cb-panel button{font:inherit;font-size:13px;border-radius:10px;border:2px solid #c9b88a;background:#fff;padding:5px 10px;cursor:pointer;color:#2a2340}
.cb-panel button.on{background:#ffd23f;border-color:#c99a00;font-weight:700}.cb-panel button:disabled{opacity:.45;cursor:default}
.cb-panel .chip{display:inline-block;font-size:12px;padding:2px 7px;border-radius:9px;background:#efe6ff;margin:1px}
.cb-panel .sec{border-top:1px dashed #d8c8a0;margin-top:8px;padding-top:6px}.cb-panel .x{float:right}`;
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (k === 'on') { for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); } else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
let openPanelEl = null;
export function openCombatPanel(ctx, o) {
  if (typeof document === 'undefined') return null;
  closeCombatPanel();
  if (!document.getElementById('cb-panel-css')) document.head.append(el('style', { id: 'cb-panel-css', text: PANEL_CSS }));
  const body = el('div', {});
  const card = el('div', { class: 'card' }, el('button', { class: 'x', title: 'Close', on: { click: () => close() } }, '✕'), el('h2', { text: o.title }), el('p', { class: 'sub', text: o.sub || '' }), body, el('div', { class: 'sub cb-hint', style: 'margin:8px 0 0;text-align:right' }));
  card.querySelector('.cb-hint').innerHTML = hintHTML([['#↑ ↓ ← →', 'move'], ['confirm', 'pick'], ['back', 'close']]);
  const root = el('div', { class: 'cb-panel', on: { pointerdown: (e) => { e.stopPropagation(); if (e.target === root) close(); } } }, card);
  let nav = null;
  const keys = (e) => { if (!openPanelEl) return; if (nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); return; } e.stopImmediatePropagation(); };
  function close() { if (openPanelEl !== root) return; openPanelEl = null; try { nav?.stop(); } catch (e) {} removeEventListener('keydown', keys, true); removeEventListener('keyup', keys, true); root.remove(); try { o.onClose?.(); } catch (e) {} }
  const render = () => { body.replaceChildren(...(o.build(render, close) || [])); };
  root._close = close; openPanelEl = root;
  (document.getElementById('ui') || document.body).append(root);
  render();
  addEventListener('keydown', keys, true); addEventListener('keyup', keys, true);
  nav = domNav(card, { id: o.id || 'cbpanel', el: root, pause: true, selector: 'button', onBack: () => close() });
  return root;
}
export function closeCombatPanel() { try { openPanelEl?._close?.(); } catch (e) { openPanelEl?.remove(); openPanelEl = null; } }

// =====================================================================================================================
// cb_gear_case: Gear Display Case (B1.5)
// =====================================================================================================================
const combatWeaponIds = () => { try { return allWeapons().filter((r) => weaponInfo(r)?.combat).map((r) => r.id).sort(); } catch (e) { return []; } };
class GearCase extends Mech {
  constructor(part, ctx) { super(part, ctx); this.wid = str(part, 'weapon', ''); this.taken = false; this.backT = 0; this.cd = 0; this.item = this.object3D.getObjectByName('item'); this._buildItem(); }
  _buildItem() {
    const rec = getWeapon(this.wid); if (!this.item || !rec || this.item.children.length) return;
    try { const m = rec.buildMesh ? rec.buildMesh(this.ctx.kit, this.part) : null; if (m) { const b = new THREE.Box3().setFromObject(m); const s = Math.max(0.01, b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); m.scale.multiplyScalar(0.9 / s); this.item.add(m); } } catch (e) { if (!this._warned) { this._warned = true; console.warn('[cb_gear_case] ' + this.wid + ': ' + (e?.message || e)); } }
  }
  step(dt, ctx) {
    if (this.item) { this.item.rotation.y += dt * 1.2; this.item.visible = !this.taken; if (!this.item.children.length && (this._retryT = (this._retryT || 0) - dt) <= 0) { this._retryT = 1; this._buildItem(); } } // lazy franchise weapons arrive later
    if (this.cd > 0) this.cd -= dt;
    if (this.taken && this.backT > 0) { this.backT -= dt; if (this.backT <= 0) { this.taken = false; fx(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 1.2), { count: 10 }); } }
  }
  onContact(p, c, ctx) {
    if (c?.kind !== 'overlap' || this.taken || this.cd > 0) return;
    const eq = ctx.equipment, rec = getWeapon(this.wid); if (!eq || !rec) { if (this.cd <= 0) { this.cd = 3; toast(ctx, 'This case is empty (pick a weapon in its props)'); } return; }
    this.cd = 1;
    if (!eq.give(this.wid)) return;
    const pp = this.part.props || {};
    if (pp.tier) eq.setTier?.(this.wid, pp.tier);
    if (pp.traits) eq.setTraits?.(this.wid, pp.traits);
    if (pp.locked) eq.lock?.(this.wid, true);
    for (const m of String(pp.mods || '').split(/[ ,]+/).filter(Boolean)) attachMod(ctx, m, this.wid);
    const inf = weaponInfo(rec);
    toast(ctx, `${rec.label}: ${FAMILIES[inf?.family]?.label || ''} ${ARCHETYPES[inf?.archetype]?.label ? '(' + ARCHETYPES[inf.archetype].label + ')' : ''} ${(TIERS.find((t) => t.id === eq.tierOf?.(this.wid))?.label) || ''}`.trim());
    sfx(ctx, 'equip', this.pos); fx(ctx, 'ring', this.pos.clone().setY(this.pos.y + 1.2), { color: 0xffd23f, size: 1.4 });
    this.taken = true; this.backT = Math.max(0, +pp.respawn || 0) || 0; if (!this.backT) this.backT = -1;
  }
}
const gearCaseDef = {
  id: 'cb_gear_case', category: 'gear', label: 'Gear Display Case', tier: 2, size: [1.4, 2, 1.4], scaleMode: 'none', tags: ['weapon', 'gear', 'tier', 'combat'],
  description: 'A glass case holding one weapon with a tier, traits, pre-fitted mods and an optional lock. Walk into it to take the weapon.',
  props: { weapon: { type: 'select', label: 'Weapon', get options() { const l = combatWeaponIds(); return l.length ? l : ['realm_scimitar']; }, default: 'realm_scimitar', tip: 'The weapon the case holds' }, ...GEAR_PROPS },
  buildMesh: (part, kit) => {
    const g = kit.group(); const base = kit.roundedBox(1.4, 0.5, 1.4, 0.08, 0x6a4a8a); g.add(base);
    const trim = kit.roundedBox(1.5, 0.12, 1.5, 0.05, 0xffd23f); trim.position.y = 0.44; g.add(trim);
    const glass = kit.box(1.2, 1.3, 1.2, 0xcff4ff, { transparent: true, opacity: 0.25 }); glass.position.y = 0.5; g.add(glass);
    const lid = kit.roundedBox(1.3, 0.1, 1.3, 0.04, 0xffd23f); lid.position.y = 1.8; g.add(lid);
    const tierC = { stock: 0xffffff, tuned: 0x6be36b, prime: 0x4d8dff, fabled: 0xffd23f }[part.props?.tier] ?? 0xffffff;
    const gem = kit.sphere(0.1, tierC, { emissive: kit.col(tierC) }); gem.position.set(0, 0.26, 0.71); g.add(gem);
    const item = kit.group(); item.name = 'item'; item.position.y = 1.15; g.add(item);
    return g;
  },
  colliders: () => [box(1.4, 0.5, 1.4), sensorCyl(0.9, 2)], create: (part, ctx) => new GearCase(part, ctx),
};

// =====================================================================================================================
// cb_rank_bench: Upgrade Bench (B2.2) - rank perks (sparks), tier upgrades, trigger slot, mod list
// =====================================================================================================================
const RANK_COST = [5, 10, 20], TIER_COST = { tuned: 15, prime: 30, fabled: 60 }, TRIGGER_COST = 20;
function spend(ctx, n) { const g = ctx.game; if (!g) return true; if (typeof g.spendSparks === 'function') return !!g.spendSparks(n, 'bench'); return true; }
function benchPanel(ctx, free) {
  const eq = ctx.equipment;
  openCombatPanel(ctx, {
    id: 'cb-bench', title: 'Upgrade Bench', sub: free ? 'Free upgrades on this bench (maker setting).' : 'Spend sparks: each rank picks one of two perks; tiers add traits and slots.',
    build(render) {
      const out = []; const ids = (eq?.list || []).filter((id) => weaponInfo(getWeapon(id))?.combat);
      if (!ids.length) return [el('p', { text: 'Hold or carry a combat weapon to upgrade it.' })];
      for (const id of ids) {
        const rec = getWeapon(id), inf = weaponInfo(rec), tierId = eq.tierOf?.(id) || 'stock', tier = TIERS.find((t) => t.id === tierId) || TIERS[0];
        const ranks = eq.ranksOf?.(id) || [-1, -1, -1], tree = RANK_PERKS[inf.family] || [];
        const sec = el('div', { class: 'sec' }, el('div', { class: 'row' }, el('b', { class: 'lbl', text: `${rec.label} - ${FAMILIES[inf.family]?.label} / ${ARCHETYPES[inf.archetype]?.label || ''}` }), el('span', { class: 'chip', text: tier.label }), ...(eq.traitsOf?.(id) || []).map((t) => el('span', { class: 'chip', text: TRAITS[t]?.label || t }))));
        tree.forEach((pair, r) => {
          const locked = r >= tier.ranks;
          sec.append(el('div', { class: 'row' }, el('span', { class: 'lbl', text: `Rank ${r + 1}${locked ? ' (needs a higher tier)' : ''}` }), ...pair.map((pk, c) => el('button', { class: ranks[r] === c ? 'on' : '', disabled: locked || undefined, title: pk.desc, on: { click: () => { if (ranks[r] === c) return; if (!free && ranks[r] < 0 && !spend(ctx, RANK_COST[r])) { toast(ctx, `Needs ${RANK_COST[r]} sparks`); return; } eq.setRank(id, r, c); sfx(ctx, 'unlock', ctx.player?.pos); render(); } } }, `${pk.label}${ranks[r] < 0 && !free ? ' (' + RANK_COST[r] + ')' : ''}`))));
        });
        const next = TIERS[TIERS.indexOf(tier) + 1];
        const row = el('div', { class: 'row' });
        if (next) row.append(el('button', { on: { click: () => { if (!free && !spend(ctx, TIER_COST[next.id])) { toast(ctx, `Needs ${TIER_COST[next.id]} sparks`); return; } eq.setTier(id, next.id); sfx(ctx, 'powerup', ctx.player?.pos); render(); } } }, `Upgrade to ${next.label}${free ? '' : ' (' + TIER_COST[next.id] + ')'}`));
        if (!triggerOpen(ctx, id)) row.append(el('button', { on: { click: () => { if (!free && !spend(ctx, TRIGGER_COST)) { toast(ctx, `Needs ${TRIGGER_COST} sparks`); return; } unlockTrigger(ctx, id); render(); } } }, `Open Trigger slot${free ? '' : ' (' + TRIGGER_COST + ')'}`));
        const sl = slotsOf(ctx, id); row.append(...['core', 'payload', 'trigger'].map((k) => el('span', { class: 'chip', text: `${SLOT_INFO[k].label}: ${sl[k] ? getMod(sl[k])?.label : '-'}` })));
        sec.append(row); out.push(sec);
      }
      return out;
    },
  });
}
class RankBench extends Mech {
  constructor(part, ctx) { super(part, ctx); this.near = false; this.cd = 0; this.hint = this.object3D.getObjectByName('hint'); }
  step(dt, ctx) {
    const p = ctx.player; if (!p) return; if (this.cd > 0) this.cd -= dt;
    this.near = p.pos.distanceTo(this.pos) < 2.2;
    if (this.hint) { this.hint.visible = this.near; this.hint.rotation.y += dt * 2; }
    if (this.near && ctx.input?.action?.pressed && this.cd <= 0) { this.cd = 0.5; ctx.input.action.pressed = false; benchPanel(ctx, bool(this.part, 'free', false)); }
    if (this.near && !this._told) { this._told = true; toast(ctx, glyphText('{action} Upgrade your weapons', { html: false })); }
    if (!this.near) this._told = false;
  }
}
const rankBenchDef = {
  id: 'cb_rank_bench', category: 'gear', label: 'Upgrade Bench', tier: 2, size: [2.2, 1.4, 1.2], scaleMode: 'none', tags: ['tinker', 'upgrade', 'rank', 'tier', 'mods'],
  description: 'Stand close and press Action: pick rank perks, raise tiers and open the Trigger mod slot for the weapons you carry.',
  props: { free: B('Free upgrades', false, 'No sparks needed (tutorials, sandbox levels)') },
  buildMesh: (part, kit) => {
    const g = kit.group(); const top = kit.roundedBox(2.2, 0.16, 1.2, 0.05, 0xb07a48); top.position.y = 0.95; g.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = kit.box(0.14, 0.95, 0.14, 0x6a4a2a); leg.position.set(sx * 0.95, 0, sz * 0.45); g.add(leg); }
    const vice = kit.roundedBox(0.4, 0.3, 0.3, 0.04, 0x8a96a8); vice.position.set(-0.6, 1.1, 0); g.add(vice);
    const anvil = kit.roundedBox(0.5, 0.22, 0.28, 0.05, 0x4a5060); anvil.position.set(0.5, 1.11, 0); g.add(anvil);
    const gem = kit.sphere(0.12, 0xffd23f, { emissive: kit.col(0xffd23f) }); gem.position.set(0, 1.12, 0.3); g.add(gem);
    const hint = kit.star(0.25, 0.1, 0xffd23f); hint.name = 'hint'; hint.position.y = 1.9; hint.visible = false; g.add(hint);
    return g;
  },
  colliders: () => [box(2.2, 1.1, 1.2)], create: (part, ctx) => new RankBench(part, ctx),
};

// =====================================================================================================================
// cb_deck_table (B3.7): deck building (Deck mode), Lv3 twists, opening hand, school list
// =====================================================================================================================
function deckPanel(ctx) {
  const S = ctx.spells; if (!S) return;
  openCombatPanel(ctx, {
    id: 'cb-deck', title: 'Deck Table', sub: S.mode === 'deck' ? `Deck mode: ${S.library.length}/${S.deckSize} cards, hand of ${S.handSize}. Pick the card always drawn first, keep cards, choose twists.` : 'Bar mode: your spell slots. Choose a twist for each card at level 3.',
    build(render) {
      const out = []; const src = S.mode === 'deck' ? S.library : S.deck;
      const res = S.resonances?.() || [];
      out.push(el('div', { class: 'row' }, el('span', { class: 'lbl', text: 'Resonance (3+ cards of a school):' }), ...(res.length ? res.map((k) => el('span', { class: 'chip', text: `${SCHOOLS[k].label}: ${SCHOOLS[k].resonance}` })) : [el('span', { class: 'chip', text: 'none yet' })])));
      const seen = new Set();
      src.forEach((c, i) => {
        const rec = getSpell(c.id), m = spellMeta(rec); if (!rec) return;
        const dup = seen.has(c.id); seen.add(c.id);
        const row = el('div', { class: 'row sec' }, el('span', { class: 'lbl', text: `${rec.label} Lv${c.level}  -  ${SCHOOLS[m.school]?.label} ${CARD_TYPES[m.type]?.label}` }));
        if (c.level >= 3 && !dup) for (const v of ['A', 'B']) row.append(el('button', { class: S.twistOf(c.id) === v ? 'on' : '', title: v === 'A' ? 'Thrifty: costs 25% less' : 'Echo: leaves the school aftershock', on: { click: () => { S.setTwist(c.id, S.twistOf(c.id) === v ? null : v); render(); } } }, `Twist ${v}`));
        if (S.mode === 'deck' && !dup) row.append(el('button', { class: S.opening === c.id ? 'on' : '', on: { click: () => { S.setOpening(S.opening === c.id ? null : c.id); render(); } } }, 'Opening card'));
        if (S.mode === 'deck') row.append(el('button', { on: { click: () => { S.removeCard(i); render(); } } }, 'Remove'));
        out.push(row);
      });
      if (S.mode === 'deck') out.push(el('div', { class: 'row sec' }, el('button', { on: { click: () => { S.newRun(); toast(ctx, 'Deck shuffled, new hand drawn'); render(); } } }, 'Shuffle and draw')));
      if (!src.length) out.push(el('p', { text: 'No cards yet: collect spell cards first.' }));
      return out;
    },
  });
}
class DeckTable extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.cards = this.object3D.getObjectByName('cards'); }
  step(dt, ctx) {
    const p = ctx.player; if (!p) return; if (this.cd > 0) this.cd -= dt; if (this.cards) this.cards.rotation.y += dt * 0.6;
    const near = p.pos.distanceTo(this.pos) < 2.2;
    if (near && ctx.input?.action?.pressed && this.cd <= 0) { this.cd = 0.5; ctx.input.action.pressed = false; deckPanel(ctx); }
    if (near && !this._told) { this._told = true; toast(ctx, glyphText('{action} Edit your spell deck', { html: false })); } if (!near) this._told = false;
  }
}
const deckTableDef = {
  id: 'cb_deck_table', category: 'magic', label: 'Deck Table', tier: 2, size: [1.8, 1.3, 1.2], scaleMode: 'none', tags: ['spells', 'deck', 'cards', 'twist'],
  description: 'Stand close and press Action: build your spell deck (Deck mode), choose level-3 twists and the opening card.', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); const top = kit.roundedBox(1.8, 0.12, 1.2, 0.05, 0x3a7a5a); top.position.y = 0.85; g.add(top);
    const felt = kit.box(1.6, 0.02, 1.0, 0x2f9a6a); felt.position.y = 0.97; g.add(felt);
    const stem = kit.cyl(0.18, 0.3, 0.85, 0x6a4a2a, 12); g.add(stem);
    const cards = kit.group(); cards.name = 'cards'; cards.position.y = 1.0;
    [0xff7a2a, 0x9fe8ff, 0xfff06a, 0x4fc3ff, 0x7dbb4a, 0xfff2a8, 0x9a6ad8, 0xe0c070].forEach((c, i) => { const a = (i / 8) * TAU; const cd = kit.roundedBox(0.22, 0.02, 0.32, 0.02, c); cd.position.set(Math.cos(a) * 0.42, i * 0.005, Math.sin(a) * 0.32); cd.rotation.y = -a; cards.add(cd); });
    g.add(cards); return g;
  },
  colliders: () => [box(1.8, 0.97, 1.2)], create: (part, ctx) => new DeckTable(part, ctx),
};

// =====================================================================================================================
// cb_mana_font: refill zone
// =====================================================================================================================
class ManaFont extends Mech {
  step(dt, ctx) {
    const p = ctx.player; const S = ctx.spells; if (!p || !S) return;
    const r = num(this.part, 'radius', 2), rate = num(this.part, 'rate', 30);
    const ins = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < r && Math.abs(p.pos.y - this.pos.y) < 2;
    if (ins && S.mana < S.maxMana) { S.addMana(rate * dt); if (Math.random() < dt * 12) fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 0.4 + Math.random()), { count: 1, color: 0x9a7cff }); }
    const orb = this.refs.orb || (this.refs.orb = this.object3D.getObjectByName('orb')); if (orb) orb.position.y = 0.9 + Math.sin(this.t * 2) * 0.1;
  }
}
const manaFontDef = {
  id: 'cb_mana_font', category: 'magic', label: 'Mana Font', tier: 1, size: [2, 1.2, 2], scaleMode: 'none', tags: ['mana', 'spells', 'refill'],
  description: 'Stand in its glow to refill mana.', props: { radius: N('Radius (m)', 2, 0.5, 8, 0.5, 'How far the glow reaches'), rate: N('Mana / s', 30, 1, 200, 1, 'Refill speed') },
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.cyl(0.6, 0.8, 0.5, 0x8a96c8, 16); g.add(b); const bowl = kit.cyl(0.75, 0.55, 0.2, 0xb8c0e8, 20); bowl.position.y = 0.5; g.add(bowl); const orb = kit.sphere(0.25, 0x9a7cff, { emissive: kit.col(0x7a5cff) }); orb.name = 'orb'; orb.position.y = 0.9; g.add(orb); const R = Math.max(0.5, +(part.props?.radius ?? 2)); const ring = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: 0x9a7cff, transparent: true, opacity: 0.5, depthWrite: false })); ring.scale.setScalar(R); ring.position.y = 0.03; g.add(ring); return g; },
  colliders: () => [cyl(0.7, 0.7)], create: (part, ctx) => new ManaFont(part, ctx),
};

// =====================================================================================================================
// element shrines for the four new elements (fire / ice / shock / water shrines live in _base/creatures.js)
// =====================================================================================================================
const NEW_SHRINES = { wind: 'Gale Shrine', earth: 'Stone Shrine', light: 'Dawn Shrine', shadow: 'Dusk Shrine' };
class Shrine8 extends Mech {
  constructor(part, ctx, el) { super(part, ctx); this.el = el; this.cd = 0; this.litT = 0; this.gem = this.object3D.getObjectByName('gem'); }
  onContact(p, c, ctx) { if (c?.kind !== 'overlap' || this.cd > 0) return; this.cd = 1.5; const E = ctx.elements; if (!E) return; if (E.infused?.el === this.el) { E.infused.t = Math.max(E.infused.t, 20); return; } E.infuse(this.el, 20); sfx(ctx, 'cast', this.pos, { pitch: 1.2 }); }
  onElement(el, info, ctx) { if (el !== this.el) return; const fresh = this.litT <= 0; this.litT = num(this.part, 'hold', 0) > 0 ? num(this.part, 'hold', 0) : Infinity; if (fresh) { sfx(ctx, 'unlock', this.pos); const ch = str(this.part, 'channel', ''); if (ch) ctx.signals?.set?.(ch, true); } }
  onHit(hit, ctx = this.ctx) { const el = ctx.elements?.elementOf?.(hit) || (hit?.from === ctx.player && ctx.elements?.infused?.el); if (el) this.onElement(el, {}, ctx); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.litT > 0 && this.litT !== Infinity) { this.litT -= dt; if (this.litT <= 0) { const ch = str(this.part, 'channel', ''); if (ch) ctx.signals?.set?.(ch, false); } }
    if (this.gem) { this.gem.rotation.y += dt * (this.litT > 0 ? 3 : 1); this.gem.position.y = 1.55 + Math.sin(this.t * 2) * 0.08; }
    if ((this._fx = (this._fx || 0) - dt) <= 0) { this._fx = this.litT > 0 ? 0.1 : 0.35; fx(ctx, 'sparkle', this.pos.clone().add(V((Math.random() - 0.5) * 0.4, 1.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4)), { count: 1, size: 0.5, color: EL_COLOR[this.el] }); }
  }
}
const shrineDefs = Object.entries(NEW_SHRINES).map(([elId, label]) => ({
  id: 'cb_shrine_' + elId, category: 'contraptions', label, tier: 1, size: [1.6, 2.2, 1.6], scaleMode: 'none', tags: ['element', elId, 'shrine', 'infuse', 'magic'],
  description: `Touch it: your attacks carry ${elId} for 20 s. Hit it with ${elId} to light it and switch its channel.`,
  props: { channel: CH('Channel when lit', 'Switched on when it is hit with its element'), hold: N('Stay lit (s, 0 = forever)', 0, 0, 60, 1, 'How long it stays lit') },
  buildMesh: (part, kit) => {
    const c = EL_COLOR[elId]; const g = kit.group(); const base = kit.cyl(0.55, 0.7, 0.4, 0x9aa3ad, 8); g.add(base);
    const col = kit.cyl(0.3, 0.4, 0.8, 0xc4cbd6, 8); col.position.y = 0.4; g.add(col); const bowl = kit.cyl(0.5, 0.3, 0.18, 0xb0b8c4, 8); bowl.position.y = 1.2; g.add(bowl);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), kit.mat(c, { emissive: kit.col(c) })); gem.name = 'gem'; gem.position.y = 1.55; g.add(gem);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; const r = kit.box(0.12, 0.12, 0.12, c, { emissive: kit.col(c) }); r.position.set(Math.cos(a) * 0.6, 0.15, Math.sin(a) * 0.6); g.add(r); }
    return g;
  },
  colliders: () => [cyl(0.38, 1.38), sensorCyl(1.0, 2.2), cyl(0.64, 0.4), cyl(0.48,0.18,[0,1.2,0])], create: (part, ctx) => new Shrine8(part, ctx, elId),
}));

// =====================================================================================================================
// cb_surface: surface patch (the B7.2 surface painter)
// =====================================================================================================================
class SurfacePatch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.made = null; this.object3D.visible = false; this._gravityDevice=true; }
  step(dt, ctx) {
    if (this.made && ctx.elements?.surfaces?.().includes(this.made)) return;
    if(this.made){
      if(!bool(this.part,'regrow',true))return;
      this.made=null;this.wait=num(this.part,'regrowAfter',4);
    }
    if((this.wait=(this.wait??0)-dt)>0)return;
    const kind = str(this.part, 'kind', 'puddle', SURFACE_KINDS), r = num(this.part, 'radius', 2);
    this.made = ctx.elements?.surface?.(this.pos.clone(), r, kind, 9999, { source:this, permanent: true, variant: str(this.part, 'variant', 'bouncy') }) || null;
  }
  dispose() { if (this.made) { try { this.ctx.elements?._removeSurface?.(this.made); } catch (e) {} this.made = null; } }
}
const surfaceDef = {
  id: 'cb_surface', category: 'contraptions', label: 'Surface Patch', tier: 1, size: [4, 0.1, 4], scaleMode: 'none', tags: ['element', 'surface', 'hazard', 'oil', 'ice', 'mud', 'paint'],
  description: 'Paints a lasting surface on the floor: flame, puddle, ice sheet, charged puddle, oil, mud, bramble, glow, shade, updraft or paint. Elements react with it (fire on oil, ice on puddles...).',
  props: { kind: S('Surface', SURFACE_KINDS, 'puddle', 'Which surface (see the Field Notes combos)'), radius: N('Radius (m)', 2, 0.5, 8, 0.25, 'Size of the patch'), variant: S('Paint type', ['slick', 'sticky', 'bouncy'], 'bouncy', 'Only for Paint'),
    regrow: B('Comes back', true, 'If an element removes it, it comes back'), regrowAfter: N('Comes back after (s)', 4, 0.5, 60, 0.5, 'Delay before it comes back') },
  buildMesh: (part, kit) => { const c = SURFACES[part.props?.kind]?.color ?? 0x4fb4ff; const R = Math.max(0.5, +(part.props?.radius ?? 2)); const g = kit.group(); const d = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false })); d.position.y = 0.03; g.add(d); return g; },
  colliders: () => [], create: (part, ctx) => new SurfacePatch(part, ctx),
};

// =====================================================================================================================
// cb_combat_profile: give enemies inside the zone a defence profile (B0.4) and a role (B9.1)
// =====================================================================================================================
class CombatProfile extends Mech {
  constructor(part, ctx) { super(part, ctx); this.object3D.visible = false; this.applied = new WeakSet(); this.scanT = 0; }
  step(dt, ctx) {
    if ((this.scanT -= dt) > 0) return; this.scanT = 0.5;
    const s = this.scale, hw = (num(this.part, 'width', 8) * (s.x || 1)) / 2, hd = (num(this.part, 'depth', 8) * (s.z || 1)) / 2;
    const list = ctx.world?.entitiesInRadius?.(this.pos, Math.hypot(hw, hd) + 1, (e) => e.isEnemy && !e.dead) || [];
    const prof = { guard: num(this.part, 'guard', 0), armor: num(this.part, 'armor', 0), poise: num(this.part, 'poise', 0), weak: str(this.part, 'weak', '') ? [str(this.part, 'weak', '')] : [], role: str(this.part, 'role', '') || undefined };
    for (const e of list) { if (this.applied.has(e)) continue; const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z; const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw); const lx = dx * c - dz * sn, lz = dx * sn + dz * c; if (Math.abs(lx) > hw || Math.abs(lz) > hd) continue; this.applied.add(e); try { ctx.combat?.setDefence?.(e, prof); } catch (err) {} }
  }
}
const profileDef = {
  id: 'cb_combat_profile', category: 'logic', label: 'Combat Profile Zone', tier: 2, size: [8, 3, 8], scaleMode: 'xyz', tags: ['combat', 'defence', 'guard', 'armour', 'role', 'zone'],
  description: 'Every enemy standing inside this zone gets these defences: a front guard, armour plates, poise, a weak point and a combat role. Lets any enemy ask the player a different question.',
  props: { width: N('Width (m)', 8, 1, 80, 1, 'Zone width'), depth: N('Depth (m)', 8, 1, 80, 1, 'Zone depth'),
    guard: N('Guard (0-3)', 0, 0, 3, 1, 'Blocks hits from the front; heavier weapons, blasts, stomps and hits from behind get through'), armor: N('Armour plates', 0, 0, 6, 1, 'Each plate absorbs a hit (blunt hits pop two); piercing ignores them'),
    poise: N('Poise (0-10)', 0, 0, 10, 1, 'Stagger meter: when it breaks the foe is stunned and takes x1.5'), weak: S('Weak point', ['', 'back', 'top', 'head', 'front', 'any'], '', 'Hits there do x3 and pop armour'),
    role: S('Role', ['', ...Object.keys(ROLES)], '', 'Combat role preset (B9.1): fills any defence left at 0') },
  buildMesh: (part, kit) => { const w = +(part.props?.width ?? 8), d = +(part.props?.depth ?? 8); const g = kit.group(); const m = kit.box(w, 3, d, 0xff6a4a, { transparent: true, opacity: 0.12 }); g.add(m); return g; },
  colliders: () => [], create: (part, ctx) => new CombatProfile(part, ctx),
};

// =====================================================================================================================
// cb_foe: role enemy (B9.1). Every attack runs the telegraph standard (combat.telegraph: white flash + counter-colour rim ->
// commit -> recover window) and asks the squad director for an attack token first (others circle and feint).
// =====================================================================================================================
const ROLE_IDS = Object.keys(ROLES);
const ROLE_LOOK = {
  fodder: { c: 0xb05cff, s: 1, hp: 2 }, guard: { c: 0x5a8ad8, s: 1.1, hp: 4 }, lancer: { c: 0xd85a5a, s: 1.05, hp: 3 }, lobber: { c: 0x8a9a3a, s: 1, hp: 3 },
  sniper: { c: 0x4a4a6a, s: 1, hp: 2 }, leaper: { c: 0x3ac88a, s: 0.95, hp: 3 }, swarm: { c: 0xffa04a, s: 0.55, hp: 1 }, support: { c: 0x7ae0ff, s: 0.95, hp: 3 },
  summoner: { c: 0x9a5ad8, s: 1.05, hp: 4 }, tank: { c: 0x7a6a5a, s: 1.5, hp: 10 }, trickster: { c: 0xff5ab0, s: 0.95, hp: 3 }, hazard: { c: 0xff8a2a, s: 1, hp: 3 },
};
function foeMesh(part, kit) {
  const role = ROLE_IDS.includes(part.props?.role) ? part.props.role : 'fodder', L = ROLE_LOOK[role];
  const elc = part.props?.element ? EL_COLOR[part.props.element] : null; const c = elc ?? L.c;
  const r = makeRig(kit, 1.1); const I = r.inner;
  const body = sc(at(ball(kit, 0.48, c), 0, 0.52, 0), 1, role === 'tank' ? 1.05 : 0.95, 1); I.add(body);
  const belly = sc(at(ball(kit, 0.3, 0xfff2e0), 0, 0.44, 0.24), 1, 0.9, 0.5); I.add(belly);
  for (const sx of [-1, 1]) I.add(sc(at(ball(kit, 0.16, 0x3a2a40), sx * 0.24, 0.07, 0.08), 1, 0.6, 1.3));
  const eyes = at(bigEyes(kit, 0.14, 0.16), 0, 0.68, 0.38); I.add(eyes); I.add(at(cheeks(kit, 0.3), 0, 0.54, 0.42));
  const add = (o) => { I.add(o); return o; };
  if (role === 'guard') { const sh = add(at(kit.roundedBox(0.7, 0.8, 0.1, 0.06, 0xc8d0da), 0, 0.2, 0.55)); const boss = add(at(ball(kit, 0.1, 0xffd23f), 0, 0.6, 0.62)); void sh; void boss; add(at(kit.cyl(0.36, 0.4, 0.22, 0x8a96a8, 12), 0, 0.92, 0)); }
  else if (role === 'lancer') { const lance = add(at(coneC(kit, 0.12, 1.4, 0xd8d8e0, 10), 0.35, 0.55, 0.7, Math.PI / 2, 0, 0)); void lance; add(at(coneC(kit, 0.1, 0.3, 0xffd23f, 8), 0, 1.02, 0)); }
  else if (role === 'lobber') { add(at(kit.cyl(0.24, 0.3, 0.3, 0x5a4a3a, 12), 0, 0.92, 0)); add(at(ball(kit, 0.16, 0x2a2a2a), 0, 1.28, 0)); }
  else if (role === 'sniper') { add(at(cylC(kit, 0.05, 0.05, 0.9, 0x2a2a3a, 8), 0.3, 0.6, 0.45, Math.PI / 2, 0, 0)); add(at(ball(kit, 0.1, 0xff3a3a, { emissive: kit.col(0xff2020) }), 0.3, 0.6, 0.92)); }
  else if (role === 'leaper') { for (const sx of [-1, 1]) add(at(kit.cyl(0.06, 0.06, 0.3, 0xd8d8e0, 8), sx * 0.24, -0.15, 0.08)); add(at(coneC(kit, 0.18, 0.3, 0x2a9a6a, 8), 0, 1.02, 0)); }
  else if(role==='swarm'){
    r.wings=[];
    for(const side of [-1,1]){
      const wing=kit.group();wing.position.set(side*.27,.8,-.09);r.wings.push(wing);I.add(wing);
      wing.add(sc(at(ball(kit,.26,0xc0f8ff,undefined,10),side*.2,.04,0),1.32,.55,.26));
      add(at(ball(kit,.047,0x523045,undefined,8),side*.16,1,.15));
    }
    for(const z of [-.28,-.055]){
      const stripe=kit.mesh(new THREE.TorusGeometry(Math.sqrt(.48**2-z**2)-.025,.041,6,18),0x4e2c35);
      stripe.scale.y=.95;stripe.position.set(0,.52,z);I.add(stripe);
    }
    add(at(coneC(kit,.09,.23,0x452b31,8),0,.49,-.51,-Math.PI/2,0,0));
  }
  else if (role === 'support') { add(at(cylC(kit, 0.04, 0.04, 0.9, 0xb08a58, 6), 0.42, 0.6, 0.1)); add(at(ball(kit, 0.12, 0x7ae0ff, { emissive: kit.col(0x7ae0ff) }), 0.42, 1.08, 0.1)); add(at(kit.torus(0.22, 0.03, 0xffd23f), 0, 1.05, 0)); }
  else if (role === 'summoner') { add(at(coneC(kit, 0.4, 0.6, 0x4a2a7a, 12), 0, 1.15, 0)); add(at(ball(kit, 0.1, 0xffd23f), 0, 1.5, 0)); }
  else if (role === 'tank') { for (const sx of [-1, 1]) add(at(kit.roundedBox(0.3, 0.4, 0.5, 0.05, 0x8a96a8), sx * 0.5, 0.45, 0)); add(at(kit.roundedBox(0.6, 0.2, 0.5, 0.05, 0x8a96a8), 0, 0.95, 0)); }
  else if (role === 'trickster') { add(at(kit.roundedBox(0.5, 0.2, 0.06, 0.05, 0xffffff), 0, 0.7, 0.44)); add(at(coneC(kit, 0.25, 0.5, 0xff5ab0, 3), 0, 1.15, 0)); }
  else if (role === 'hazard') { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; add(at(coneC(kit, 0.1, 0.3, 0x3a2a20, 6), Math.cos(a) * 0.4, 0.65, Math.sin(a) * 0.4, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)); } }
  else { add(at(coneC(kit, 0.08, 0.25, 0x3fbf4f, 6), 0, 1.02, 0)); }
  Object.assign(r, { body, eyes }); r.alert = alertMark(kit, 1.45); r.root.add(r.alert);
  if(L.s!==1){
    const sized=kit.group();sized.scale.setScalar(L.s);
    sized.add(r.base,r.alert);r.root.add(sized);
  }
  return r.root;
}
// Keep the animation with the artist's actual joints. BossCore and a
// trickster copy both consume the same clocks. Named state alone would
// miss interrupted warnings and the end of a committed charge.
function poseBoss(e,dt){
  const pose=e.object3D.userData.poseBoss;
  if(!pose)return;
  const p=e._pose||={step:0,speed:0,open:0,strike:0};
  const T=e.T;
  const speed=e.body.grounded?Math.hypot(e.body.vel.x,e.body.vel.z):0;
  p.speed+=(Math.min(1,speed/2.4)-p.speed)*Math.min(1,dt*15);
  p.step+=speed*dt*2.4/(e.size||1.6);
  p.open+=((e.openT>0?1:0)-p.open)*Math.min(1,dt*12);
  p.strike=Math.max(0,p.strike-3*dt);
  p.wind=T?.phase==='windup'?Math.min(1,T.t/T.wind):0;
  if(T?.phase==='commit'&&T!==e._lastStrike){e._lastStrike=T;p.strike=1}
  p.t=e.t;p.id=T?.s?.id;p.charge=!!e.charge;p.guard=!!e.orbitT;
  p.clock=e.ctx.time||0;p.tick=Math.pow(1-(p.clock*2)%1,4);
  p.copy=!!e._echo;p.phase=e.phase||1;
  pose(p,e);
}
function echoBody(part,ctx,role){
  if(!part.spawned)return;
  const src=part.props?._bossModel;
  if(!src)return;
  const def=ctx.registry.getDef(src.type);
  if(!def?.boss)return;
  if(role!=='trickster'){
    const object3D=def.buildMinion?.(ctx.kit,role,src.color);
    return object3D?{object3D}:undefined;
  }
  const object3D=def.buildMesh({...part,type:src.type,props:{size:src.size,color:src.color}},ctx.kit);
  return {object3D,radius:src.radius,height:src.height};
}
class RoleFoe extends EnemyBase {
  constructor(part, ctx) {
    const role = ROLE_IDS.includes(part.props?.role) ? part.props.role : 'fodder', L = ROLE_LOOK[role];
    const appearance=echoBody(part,ctx,role);
    super(part, ctx, { radius: 0.48 * L.s, height: 1.05 * L.s, ...appearance });
    this._echo=!!appearance&&role==='trickster';
    if(this._echo){
      this.noBlobShadow=true;
      this.object3D.traverse(m=>{if(m.isMesh)m.castShadow=false});
    }
    this.role = role; this.cbRole = role; this.L = L;
    this.hp = this.maxHp = Math.max(1, num(part, 'hp', 0) || L.hp); this.speed = num(part, 'speed', role === 'swarm' ? 4.5 : role === 'tank' ? 1.6 : 2.6) ;
    this.sight = num(part, 'sight', role === 'sniper' ? 18 : 12); this.el = str(part, 'element', '') || null; if (this.el) this.material = { fire: 'fire', ice: 'ice', water: 'water', shock: 'metal', wind: 'flesh', earth: 'stone', light: 'glass', shadow: 'shade' }[this.el] || null;
    this.cd = 1 + this.rng() * 1.5; this.T = null; this.hasToken = false; this.contactDamage = role === 'swarm' || role === 'hazard' ? 1 : 0; this.stompable = role !== 'hazard';
    if (role === 'tank') this.heavy = true; this.trailT = 0; this.summoned = []; this.blinkT = 2 + this.rng() * 2;
    this.marker = null;
  }
  onTouch(player,ctx){
    if(this.lungeUntil>ctx.time){
      if(this.role==='guard'&&!this.playerInFront())return;
      this.lungeUntil=0;this.hurtP(1,this.role==='guard'?1.5:1.2);return;
    }
    super.onTouch(player,ctx);
  }
  get combat() { return this.ctx.combat; }
  get squad() { return this.ctx.combat?.squad; }
  releaseToken() { if (this.hasToken) { this.squad?.release?.(this); this.hasToken = false; } }
  hurtP(n = 1, kb = 1.2) { const p = this.plr(); if (!p || p !== this.ctx.player) return this.hurtPlayer(n, kb); try { return !!p.hurt?.(n, { from: this.pos.clone(), source: this, knockback: 8 * kb }); } catch (e) { return false; } }
  aimYaw(base) { return this.dazzled ? base + (this.rng() < 0.5 ? -1 : 1) * 0.52 : base; }
  shoot(id, speed, yaw, pitch = 0) { const c = this.center(); const d = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); try { return this.ctx.combat?.fire?.(id, { from: c.addScaledVector(d, 0.6), dir: d, owner: this, speed }); } catch (e) { return null; } }
  tele(o) { this.T = this.combat?.telegraph?.(this, o) || null; if (!this.T) { o.onCommit?.(); o.onDone?.(); } return this.T; }
  busy() { return this.T && this.T.phase !== 'done'; }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_a); const role = this.role;
    if (this.busy()) { if (this.T.phase === 'windup') { this.stopH(dt, 20); if (role !== 'lancer') this.turnToPlayer(role === 'guard' ? 2.1 : 5, dt); } return; }
    if (this.T) { this.T = null; this.releaseToken(); }
    if (!p || d > this.sight * 1.5) { this.stopH(dt, 10); this.releaseToken(); return; }
    if (this.combat?.isAirborne?.(this)) return;
    this.cd -= dt;
    // role movement
    const want = role === 'lobber' ? 8 : role === 'sniper' ? 13 : role === 'support' ? 9 : role === 'summoner' ? 9 : role === 'hazard' ? 0 : 1.6;
    if (role === 'support') { this.turnToPlayer(4, dt); if (d < want) { this.yaw = yawOf(-_a.x, -_a.z); this.walk(this.speed * 1.2); } else this.stopH(dt); }
    else if (role === 'hazard') { this.turnToPlayer(2, dt); this.walk(this.speed * 0.6); if ((this.trailT -= dt) <= 0) { this.trailT = 0.6; const k = { fire: 'flame', ice: 'ice', water: 'puddle', shock: 'charged', earth: 'mud', wind: 'updraft', light: 'glow', shadow: 'shade' }[this.el] || 'oil'; ctx.elements?.surface?.(this.pos.clone(), 1.1, k, 6); } }
    else if (d > want + 1) { this.turnToPlayer(role === 'guard' ? 2.1 : 6, dt); if (this.ledgeAhead(0.3)) this.stopH(dt, 40); else this.walk(this.speed); }
    else if (d < want - 2 && (role === 'lobber' || role === 'sniper' || role === 'summoner')) { this.yaw = yawOf(-_a.x, -_a.z); this.walk(this.speed); }
    else { this.turnToPlayer(role === 'guard' ? 2.1 : 6, dt); this.stopH(dt, 20); }
    if(role==='trickster'&&(this.blinkT-=dt)<=0){
      this.blinkT=2.5+this.rng()*1.5;
      const a=this.rng()*TAU;
      const to=p.pos.clone().add(V(Math.cos(a)*4,0,Math.sin(a)*4));
      this.fx('magic',this.center(),{count:10,color:0xff5ab0});
      const projected=this._echo&&this.gravityFrame?.orbit;
      const g=!projected&&ctx.world?.groundAt?.(to.x,to.z,to.y+2,4);
      if(g||projected){
        if(g)to.y=g.y;
        this.setPose(projected?surfaceSite(this,to):to);
        this.fx('magic',this.center(),{count:10,color:0xff5ab0});
      }
    }
    if (this.cd > 0 || d > (role === 'sniper' ? 18 : role === 'lobber' || role === 'summoner' || role === 'support' ? 12 : role === 'leaper' ? 9 : role === 'lancer' ? 10 : 2.6)) { if (this.hasToken && this.cd > 0.5) this.releaseToken(); if (d < 8 && role !== 'support' && !this.hasToken) this.squad?.circle?.(this, dt, { radius: 3.5, speed: this.speed * 0.7 }); return; }
    // token (support / summoner / swarm / hazard act without one)
    if (!['support', 'summoner', 'swarm', 'hazard'].includes(role)) { if (!this.hasToken) { this.hasToken = !!this.squad?.request?.(this, { range: 16 }); if (!this.hasToken) { this.squad?.circle?.(this, dt, { radius: 3.5, speed: this.speed * 0.7 }); return; } } }
    this.attack(p, d, ctx);
  }
  attack(p, d, ctx) {
    const role = this.role, k = ctx.combat?.pace?.() ?? 1; this.cd = (role === 'swarm' ? 1.2 : role === 'support' ? 4 : role === 'summoner' ? 6 : 2.2) * k;
    const yaw = this.yaw;
    switch (role) {
      case 'fodder': case 'swarm': this.tele({ windup: role === 'swarm' ? 0.4 : 0.55, counter: 'dodge', onCommit: () => { this.walk(8); this.body.vel.y = 3; this.lungeUntil=ctx.time+.32; } }); break;
      case 'guard': this.tele({ windup: 0.7, counter: 'parry', onCommit: () => { this.walk(6); this.lungeUntil=ctx.time+.28; } }); break;
      case 'lancer': { const ly = this.yaw; this.tele({ windup: 0.9, counter: 'dodge', commit: 0.7, onCommit: () => { this.charging = { yaw: ly, t: 0.7 }; } }); break; }
      case 'lobber': { const tp = p.pos.clone(); this.showMarker(tp, 1.6, 1.1); this.tele({ windup: 0.7, counter: 'dodge', onCommit: () => { const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, L = Math.hypot(dx, dz); const g = 20, sp = Math.sqrt(Math.max(1, L * g / Math.sin(2 * 0.8))); this.shoot('cb_foe_lob', Math.min(18, sp), this.aimYaw(Math.atan2(dx, dz)), 0.8); } }); break; }
      case 'sniper': { this.laserOn = true; this.tele({ windup: 1.2, counter: 'dodge', onCommit: () => { this.laserOn = false; const c = this.center(), t = p.pos.clone().setY(p.pos.y + 1); const dir = t.sub(c).normalize(); this.shoot('cb_foe_bolt', 26, this.aimYaw(Math.atan2(dir.x, dir.z)), Math.asin(Math.max(-0.9, Math.min(0.9, dir.y)))); }, onDone: () => { this.laserOn = false; } }); break; }
      case 'leaper': { const tp = p.pos.clone(); this.showMarker(tp, 1.4, 1.2); this.tele({ windup: 0.6, counter: 'dodge', onCommit: () => { const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z; this.body.vel.set(dx / 0.9, 13, dz / 0.9); this.body.grounded = false; this.leap = { t: 0 }; } }); break; }
      case 'support': {
        const ally=this.nearbyActors(9).find(e=>e.isEnemy&&e!==this);
        if(!ally)break;
        this.tele({windup:.8,counter:'stomp',onCommit:()=>{
          if(ally.dead||ally.dying||ally.alive===false||ally._removed)return;
          // A repair may fill the current bar segment. It cannot restore
          // earlier phases after their events and channels have fired.
          const cap=ally.supportHpCap??ally.maxHp;
          if(Number.isFinite(ally.hp))ally.hp=Math.max(ally.hp,Math.min(cap??Infinity,ally.hp+1));
          const dd=ctx.combat?.defenceOf?.(ally);
          if(dd)dd.armor=Math.min(3,(dd.armor||0)+1);
          const target=ctx.worldRef?.gravity?.aimPoint?.(ally,(ally.body?.height??2)/2,V())??ally.center?.()??ally.pos.clone();
          this.fx('sparkle',target,{count:12,color:0x7ae0ff});
          for(let i=0;i<=6;i++)this.fx('sparkle',this.center().lerp(target,i/6),{count:1,color:0x7ae0ff});
        }});
        break;
      }
      case 'summoner': { this.summoned = this.summoned.filter((e) => e.alive !== false && !e.dead); if (this.summoned.length >= 4) break; this.tele({ windup: 1.6, counter: 'stomp', onCommit: () => { for (let i = 0; i < 2; i++) { const a = this.rng() * TAU; const e = ctx.spawn?.('cb_foe', { pos: [this.pos.x + Math.cos(a) * 1.6, this.pos.y + 0.2, this.pos.z + Math.sin(a) * 1.6], props: { role: 'swarm' } }); if (e) this.summoned.push(e); } this.fx('magic', this.center(), { count: 16, color: 0x9a5ad8 }); } }); break; }
      case 'tank': this.tele({ windup: 1.0, counter: 'parry', recover: 0.9, onCommit: () => { this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { color: 0xffa04a, size: 3.2 }); this.shake(0.3, 200); if (floorRing(this,this.plr(),3.2,.42)) this.hurtP(1, 1.8); } }); break;
      case 'trickster': this.tele({ windup: 0.45, counter: 'dodge', onCommit: () => {
        this.shoot('cb_foe_bolt', 16, this.aimYaw(this.yaw));
        const eq = ctx.equipment;
        if (!this.stolen && this.toPlayer(_b) < 2 && eq?.active && !eq.isLocked(eq.active)
            && this.rng() < 0.25 && eq.recovery?.takeBy(this)) {
          toast(ctx, 'The trickster grabbed your weapon! Hit it to get it back');
        }
      } }); break;
      case 'hazard': this.tele({ windup: 0.8, counter: 'dodge', onCommit: () => { this.fx('ring', this.pos.clone().setY(this.pos.y + 0.3), { color: EL_COLOR[this.el] ?? 0xff8a2a, size: 2.4 }); if (floorRing(this,this.plr(),2.4,.55)) this.hurtP(1); } }); break;
    }
  }
  playerInFront() { const p = this.plr(); if (!p) return false; const f = fwd(this.yaw), dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1; return (f.x * dx + f.z * dz) / l > 0.3; }
  showMarker(pos, r, t) { try { const g = this.ctx.elements; void g; this.fx('ring', pos.clone().setY(pos.y + 0.1), { color: 0xff4d4d, size: r }); this.ctx.combat?.telegraphMarker?.(pos, r, t); } catch (e) {} }
  afterPhysics(dt, ctx) {
    if (this.charging) { const c = this.charging; c.t -= dt; this.yaw = c.yaw; this.walk(11); const p = this.plr(); const s=this.sc*this.L.s;if (weaponTouches(this,p,.35*s,0,1.4*s,.55*s,.12*s)) { this.hurtP(1, 1.6); this.charging = null; } else if (this.wallHit(dt)) { this.charging = null; this.stopT = 1.5; const dd = ctx.combat?.defenceOf?.(this); if (dd) dd.stunT = 1.5; this.fx('star', this.center(), { count: 8 }); this.sfx('weak_hit'); } else if (c.t <= 0) this.charging = null; }
    if (this.leap) { this.leap.t += dt; if (this.leap.t > 0.2 && this.body.grounded) { this.leap = null; this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { color: 0x3ac88a, size: 2.4 }); this.shake(0.25, 160); if (floorRing(this,this.plr(),2.4,.42)) this.hurtP(1); } }
    if (this.laserOn && (this._lz = (this._lz || 0) - dt) <= 0) { this._lz = 0.05; const p = this.plr(); if (p) { const a = this.center(), b = p.pos.clone().setY(p.pos.y + 1); for (let i = 1; i <= 8; i++) this.fx('sparkle', a.clone().lerp(b, i / 8), { count: 1, color: 0xff3030, size: 0.35, speed: 0.1 }); } }
  }
  returnWeapon() {
    if (!this.stolen) return;
    const result = this.ctx.equipment?.recovery?.release(this);
    if (result === 'hand') toast(this.ctx, 'Weapon back!');
    if (result === 'drop') toast(this.ctx, 'Weapon dropped beside you');
  }
  onDamaged(hit, dmg, ctx) { super.onDamaged(hit, dmg, ctx); if (dmg > 0) this.returnWeapon(); if (this.role === 'summoner' && this.T?.phase === 'windup') { this.T.cancel?.(); this.fx('star', this.center(), { count: 6 }); } }
  onDeath() { this.releaseToken(); this.returnWeapon(); }
  dispose() { this.releaseToken(); this.returnWeapon(); super.dispose?.(); }
  animate(dt) { const r = this.rig;
    if(this._echo){
      // A violet shimmer builds before a duplicate blinks. The real
      // body never gives this signal or fires the trickster's single bolt.
      this.glowColor.setHex(0x9449ff);
      this.glow=.13+Math.max(0,1-this.blinkT/.5)*.6;
    }
    poseBoss(this,dt);
    if(r.wings){const angle=.54+Math.sin(this.t*(this.T?.phase==='windup'?49:32))*.43;
      r.wings[0].rotation.z=-angle;r.wings[1].rotation.z=angle;}
    if (r.body) r.body.scale.y = (this.role === 'tank' ? 1.05 : 0.95) + Math.sin(this.t * 4) * 0.02; this.eyeAnim(r.eyes); }
}
const foeDef = {
  id: 'cb_foe', category: 'enemies', label: 'Role Foe', tier: 2, size: [1, 1.1, 1], scaleMode: 'uniform', tags: ['enemy', 'combat', 'role', 'telegraph'],
  description: 'A combat enemy with a role: each role asks a different question (keep moving, get behind, sidestep, close in, use cover, look up, use area attacks, prioritise, interrupt, break poise, read tells, control the ground). Telegraphs every attack and takes turns with its squad.',
  props: { role: S('Role', ROLE_IDS, 'fodder', 'What it does (and what it asks of the player)'), hp: N('Health (0 = role default)', 0, 0, 60, 1, 'Hit points'), speed: N('Speed', 2.6, 0.5, 8, 0.1, 'Walk speed'),
    sight: N('Sight (m)', 12, 3, 40, 1, 'How far it notices you'), element: S('Element', ['', 'fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow'], '', 'Body element: material, surfaces (hazard role), tint') },
  buildMesh: (part, kit) => foeMesh(part, kit), create: (part, ctx) => new RoleFoe(part, ctx),
};

// =====================================================================================================================
// boss_core: light Boss Builder (B10). Pattern = the loop and how the opening is earned; modules = the attacks it mixes
// (each with a telegraph, a counter colour and 3 difficulty steps: phase 1..3). Phases at even hp splits; each phase change is
// staged (invulnerable roar, rule trigger onBossPhase n, signal channel "<channel>:<n>"). Defeat pulses the channel.
// =====================================================================================================================
export const BOSS_PATTERNS = {
  return_to_sender: { label: 'Return to Sender', desc: 'Only its own homing orbs, sent back (bat, parry, reflect), open it up', modules: ['bullet_fan', 'homing_orb', 'slam_ring'] },
  climb_giant: { label: 'Climb the Giant', desc: 'Tall: its weak point is on top (stomp it); slams raise climbable pillars', modules: ['slam_ring', 'ceiling_drop', 'floor_wave'] },
  arena_wrecker: { label: 'Arena Wrecker', desc: 'Each phase floods more of the floor with hazards (and switches channel groups off)', modules: ['surface_flood', 'charge_lane', 'slam_ring'] },
  machine_tender: { label: 'Machine Tender', desc: 'Invulnerable while its support generators stand: smash them first', modules: ['bullet_spiral', 'summon_adds', 'laser_grid'] },
  chase: { label: 'Chase', desc: 'Pursues you; opens up after its charge crashes into a wall', modules: ['charge_lane', 'floor_wave', 'lob_barrage'] },
  duelist: { label: 'Duelist', desc: 'Front guard; parries mashing; opens after its own heavy misses', modules: ['grab_throw', 'charge_lane', 'slam_ring'] },
  conductor: { label: 'Conductor', desc: 'Every attack lands on the beat (120 bpm): learn the rhythm', modules: ['floor_wave', 'bullet_fan', 'sweep_beam'] },
  swarm_mother: { label: 'Swarm Mother', desc: 'Weak body, endless adds: use the adds as ammo', modules: ['summon_adds', 'suction_bite', 'bullet_fan'] },
  element_lock: { label: 'Element Lock', desc: 'Its armour only breaks to the lock element (use the arena: braziers, puddles, wires)', modules: ['surface_flood', 'bullet_spiral', 'shield_orbit'] },
  tug_of_war: { label: 'Tug of War', desc: 'Pulls you in; pulls and launches break its poise fast', modules: ['suction_bite', 'wind_push', 'slam_ring'] },
  shell_game: { label: 'Shell Game', desc: 'Splits into copies: find the real one (light reveals it)', modules: ['clone_split', 'homing_orb', 'burrow_erupt'] },
  rising_tide: { label: 'Rising Tide', desc: 'Each phase raises the water (rule action / channel); the fight moves up', modules: ['floor_wave', 'lob_barrage', 'surface_flood'] },
};
export const BOSS_MODULES = {
  slam_ring: { label: 'Slam ring', counter: 'dodge', windup: 0.9 }, sweep_beam: { label: 'Sweep beam (jump)', counter: 'dodge', windup: 1.0 }, charge_lane: { label: 'Charge lane', counter: 'dodge', windup: 1.0 },
  bullet_fan: { label: 'Bullet fan', counter: 'dodge', windup: 0.7 }, bullet_spiral: { label: 'Bullet spiral', counter: 'dodge', windup: 0.8 }, homing_orb: { label: 'Homing orb (reflectable)', counter: 'parry', windup: 0.8 },
  lob_barrage: { label: 'Lob barrage', counter: 'dodge', windup: 0.8 }, floor_wave: { label: 'Floor wave (jump)', counter: 'dodge', windup: 0.8 }, grab_throw: { label: 'Grab and throw', counter: 'parry', windup: 0.9 },
  summon_adds: { label: 'Summon adds', counter: 'stomp', windup: 1.2 }, laser_grid: { label: 'Laser grid', counter: 'dodge', windup: 1.0 }, suction_bite: { label: 'Suction + bite', counter: 'dodge', windup: 0.8 },
  ceiling_drop: { label: 'Drop from above', counter: 'dodge', windup: 0.9 }, burrow_erupt: { label: 'Burrow and erupt', counter: 'dodge', windup: 0.7 }, shield_orbit: { label: 'Shield phase', counter: 'stomp', windup: 0.6 },
  arena_tilt: { label: 'Arena tilt', counter: 'dodge', windup: 0.8 }, wind_push: { label: 'Wind push', counter: 'dodge', windup: 0.7 }, surface_flood: { label: 'Surface flood', counter: 'dodge', windup: 0.8 },
  clone_split: { label: 'Clone split', counter: 'stomp', windup: 0.9 }, enrage: { label: 'Enrage timer', counter: 'parry', windup: 0.6 },
};
const MODULE_IDS = Object.keys(BOSS_MODULES), PATTERN_IDS = Object.keys(BOSS_PATTERNS);
class BossCore extends EnemyBase {
  constructor(part0,ctx,profile=null) {
    // props the level leaves out come from the part's own def (a franchise boss made by bossCoreDef carries its defaults there)
    const D = ctx?.registry?.getDef?.(part0?.type); const part = ownPart(D?.props, part0);
    const size = Math.max(1, Math.min(4, num(part, 'size', 2.2)));
    const ratio=profile?size/profile.size:1;
    super(part0,ctx,{radius:profile?.radius?ratio*profile.radius:.55*size,
      height:profile?.height?ratio*profile.height:1.15*size});
    this._P=part;
    this.isBoss = true; this.heavy = true; this.size = size; this.stompable = true; this.contactDamage = 1;
    this.pattern = PATTERN_IDS.includes(str(part, 'pattern', 'duelist')) ? str(part, 'pattern', 'duelist') : 'duelist';
    const mods = String(part.props?.modules || '').split(/[ ,]+/).filter((m) => BOSS_MODULES[m]);
    this.modules = mods.length ? mods.slice(0, 6) : BOSS_PATTERNS[this.pattern].modules.slice();
    this.phases = Math.max(1, Math.min(3, num(part, 'phases', 3) | 0)); this.phase = 1;
    this.hp = this.maxHp = Math.max(3, num(part, 'hp', 24)); this.bossName = str(part, 'name', '') || BOSS_PATTERNS[this.pattern].label + ' Boss'; this.bossSubtitle = D?.bossSubtitle || BOSS_PATTERNS[this.pattern].desc;
    this.bossPhases = this.phases > 1 ? Array.from({ length: this.phases - 1 }, (_, i) => 1 - (i + 1) / this.phases) : null;
    this.weak = str(part, 'weak', 'opening'); this.lockEl = str(part, 'lockElement', 'fire'); this.channel = str(part, 'channel', '');
    this.state = 'intro'; this.stateT = 0; this.modI = 0; this.cd = 1.5; this.T = null; this.openT = 0; this.invulnT = 0; this.mods = [];
    this.adds = []; this.gens = []; this.enrageT = 0; this.awake = false; this.beat = 0.5; this.sinceOpen = 0;
    this.lanes = []; this.fronts = []; this.rays = []; this.boundaries = [];
    this.waves = []; this.beams = []; this.impacts = [];
    if (this.pattern === 'duelist') ctx.combat?.setDefence?.(this, { guard: 3, poise: 10 });
    if(this.pattern==='tug_of_war')ctx.combat?.setDefence?.(this,{poise:8});
    // element_lock: the gate in onHit turns away every hit that is not the lock element (no armour plates: those would cancel the
    // lock-element hit in the combat defence hook before the gate sees it)
  }
  get supportHpCap(){return Math.floor(this.maxHp*(this.phases-this.phase+1)/this.phases)}
  get pace() { return this.ctx.combat?.pace?.() ?? 1; }
  step3() { return Math.min(3, this.phase); }
  hurtP(n = 1, kb = 1.4) { const p = this.ctx.player; if (!p) return false; try { return !!p.hurt?.(n, { from: this.pos.clone(), source: this, knockback: 8 * kb }); } catch (e) { return false; } }
  fireShot(id,from,dir,speed) {
    const record=getProjectile(id);
    if(!record)return;
    const e=this.ctx.combat?.fire?.(id,{from,dir,owner:this,speedMul:speed/record.speed});
    if(e)e._bossOwner=this;
    return e;
  }
  shoot(id,speed,yaw,pitch=0) {
    const d=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    return this.fireShot(id,this.center().addScaledVector(d,this.body.radius+.4),d,speed);
  }
  fan(count,speed,yaw){
    const p=this.ctx.player,h=(p.body?.height||1.6)*.55;
    const to=this.ctx.worldRef?.gravity?.aimPoint(p,h,V())||p.pos.clone().add(V(0,h,0));
    const from=this.center(),d=to.clone().sub(from),distance=d.length();
    const skip=this.body.radius+.4;
    const muzzle=from.addScaledVector(d,Math.min(1,skip/(distance||1)));
    const v=distance<=skip?d:arcVelocity(this,getProjectile('cb_foe_bolt'),muzzle,to,Math.max(.04,(distance-skip)/speed));
    const pitch=Math.atan2(v.y,Math.hypot(v.x,v.z));
    for(let i=0;i<count;i++)this.shoot('cb_foe_bolt',speed,yaw+(i-(count-1)/2)*.22,pitch);
  }
  lob(mark) {
    const id='cb_foe_lob',rec=getProjectile(id),from=this.center(),to=arenaPoint(this,mark);
    const horizontal=to.clone().sub(from).setY(0),reach=horizontal.length();
    from.addScaledVector(horizontal,Math.min(.85,(this.body.radius+.4)/(reach||1)));
    const time=Math.max(.65,Math.min(1.45,Math.sqrt(from.distanceTo(to)/10)));
    const v=lobVelocity(this,rec,from,mark,time);
    const e=this.fireShot(id,from,v,v.length());
    if(e)this.warnAt(mark,rec.splash,time+.3,e);
    return e;
  }
  // Actor and player velocities are both in the attacker's current frame.
  // Remove the component along the player's normal before adding launch.
  pushPlayer(direction,force,launch=0) {
    const p=this.ctx.player,normal=V(0,1,0);
    if(p.gravityFrame)normal.applyQuaternion(p.gravityFrame.q);
    if(this.gravityFrame)normal.applyQuaternion(this.gravityFrame.inv);
    direction.projectOnPlane(normal);
    if(launch)p.vel.copy(normal).multiplyScalar(launch);
    if(direction.lengthSq()>1e-6)p.vel.addScaledVector(direction.normalize(),force);
  }
  summon(role,wanted,reach){
    this.adds=this.adds.filter(e=>e.alive!==false&&!e.dead&&!e.dying);
    // Compute the available places once. Recounting the new arrivals on
    // every iteration truncated the later waves. Spread them over the arc.
    const count=Math.min(wanted,6-this.adds.length),start=this.rng()*TAU;
    for(let i=0;i<count;i++){
      const a=start+(i+(this.rng()-.5)*.35)*TAU/count;
      const point=this.pos.clone().add(V(Math.cos(a)*reach,0,Math.sin(a)*reach));
      const opts={pos:surfaceSite(this,point,.3).toArray(),props:{role}};
      if(role==='trickster'||this.def.buildMinion){
        opts.props._bossModel={type:this.part.type,size:this.size,color:this._P.props.color,
          radius:this.body.radius/this.sc,height:this.body.height/this.sc};
      }
      if(role==='trickster'){
        const s=.9*this.sc;
        opts.scale=[s,s,s];opts.props.hp=1;
      }
      const e=this.ctx.spawn?.('cb_foe',opts);
      if(e)this.adds.push(e);
    }
  }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_a);
    if (!this.awake) { this.stopH(dt); if (p && d < num(this._P, 'arena', 14)) { this.awake = true; try { ctx.bossBar?.show?.(this.bossName, this.hp, this.maxHp, { entity: this, color: '#ff4d5e', subtitle: this.bossSubtitle, phases: this.bossPhases }); } catch (e) {} toast(ctx, `${this.bossName}: ${this.bossSubtitle}`); this.sfx('roar'); this.shake(0.4, 400); this.cd = 1.5; } return; }
    if (this.invulnT > 0) { this.invulnT -= dt; this.stopH(dt); return; }
    if (this.openT > 0) { this.openT -= dt;
      if(this.openT<=0){
        this.restoreGuard();
        if(this.pattern==='machine_tender'&&!this.gens.length)this._gensMade=false;
      }
      this.stopH(dt); if ((this._of = (this._of || 0) - dt) <= 0) { this._of = 0.2; this.fx('star', this.pos.clone().setY(this.pos.y + this.body.height + 0.2), { count: 1 }); } return; }
    if(this.T&&this.T.phase!=='done'){
      if(this.T.phase==='windup'){
        this.stopH(dt,20);
        if(this.cue?.facing!=null)this.turnToward(this.cue.facing,6,dt);
        else this.turnToPlayer(2.5,dt);
      }
      return;
    }
    this.T = null;
    this.sinceOpen += dt;
    // pattern movement
    if (this.pattern === 'chase') { this.turnToPlayer(3, dt); this.walk(3.2 / this.pace); }
    else if (d > 6) { this.turnToPlayer(2.5, dt); this.walk(2); } else { this.turnToPlayer(3, dt); this.stopH(dt); }
    if (this.pattern === 'swarm_mother' && (this._sw = (this._sw ?? 3) - dt) <= 0) { this._sw = 5 * this.pace; this.module('summon_adds'); return; }
    this.cd -= dt * (this.enrageT > 0 ? 1.6 : 1);
    if (this.cd > 0 || !p) return;
    const m = this.modules[this.modI % this.modules.length]; this.modI++;
    this.cd = (2.6 - this.phase * 0.35) * this.pace;
    const tired = this.modI % 3 === 0 && this.weak !== 'never' &&
      ['climb_giant','arena_wrecker','conductor','swarm_mother','rising_tide','tug_of_war'].includes(this.pattern);
    this.module(m,tired);
  }
  later(t,fn) { this.mods.push({t,fn}); }
  restoreGuard() {
    const d=this.ctx.combat?.defenceOf?.(this);
    if (d && this.guardBefore!=null) {
      d.guard=this.guardBefore;
      d.stunT=0;
    }
    this.guardBefore=null;
  }
  open(why) {
    if(this.dead||this.openT>0||this.invulnT>0)return;
    this.openT=4.5/Math.max(.75,this.pace)*(this.phase===3?.85:1);
    this.sinceOpen=0;
    this.T?.cancel?.();
    this.hideGuide();
    const d=this.ctx.combat?.defenceOf?.(this);
    if(d){
      this.guardBefore=this.orbitT>0 ? this.shieldBefore : d.guard;
      d.stunT=this.openT;d.guard=0;
      this.orbitT=0;
    }
    this.fx('ring',this.center(),{color:0xffd23f,size:2.5});
    this.sfx('bell',{pitch:.7});
    toast(this.ctx,why==='reflect'?'Sent back! It is open!':why==='devices'?'Generators down: it is open!':why==='missed'?'It missed: punish it!':'It is open: hit it!');
  }
  isOpen() { return this.openT>0; }
  telegraph(id,o) {
    const M=BOSS_MODULES[id],pace=this.pace;
    // combat.telegraph applies the maker's pace once. Quantize the attack,
    // not its warning, so even two modules with unlike winds hit the beat.
    let windup=M.windup+(this.phase===1?.3:0);
    if(this.pattern==='conductor'){
      const time=this.ctx.time||0;
      const next=Math.ceil((time+windup*pace-1e-6)/this.beat)*this.beat;
      windup=(next-time)/pace;
    }
    const onCommit=T=>{
      if(this.pattern==='conductor')this.sfx('beat_tick',{pitch:1.18,volume:.55});
      this.hideGuide();
      o.onCommit?.();
      // An interrupted windup cannot open the boss. Wait through the hit,
      // including the last delayed slam, before conceding the opening.
      if(o.tired){
        const end=id==='floor_wave'?(this.phase-1)*.7+.65:
          id==='laser_grid'?2.5:id==='sweep_beam'?1.3:id==='ceiling_drop'?1.05:
          id==='suction_bite'?1.8+this.phase*.3:id==='wind_push'?2+this.phase*.5:
          id==='bullet_spiral'?(10+this.phase*4)*.08:id==='charge_lane'?.65+this.phase*.15:
          id==='burrow_erupt'?1.4:.55;
        this.later(Math.max(end,this.cd*.9-(T?.wind||0)),()=>this.open('tired'));
      }
    };
    this.T=this.ctx.combat?.telegraph?.(this,{id,windup,counter:M.counter,recover:.6,onCommit})||null;
    if(!this.T)onCommit();
    return this.T;
  }
  module(id,tired=false) {
    const tell=o=>this.telegraph(id,{...o,tired});
    const ctx = this.ctx, p = ctx.player, k = this.step3(), c = this.center(); if (!p) return;
    const pyaw = () => Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    const R = this.body.radius;
    switch(id){
      case 'slam_ring':
        this.cue={radius:R+.3};
        tell({onCommit:()=>{
          this.fx('ring',this.pos.clone().setY(this.pos.y+.2),{color:0xffa04a,size:2+k});
          this.shake(.35,250);this.waveRing(R+.3,5+k*2,9);
          if(this.pattern==='climb_giant')for(let i=0;i<3;i++){
            const a=i*TAU/3+this.t;
            const mark=arenaMark(this,this.pos.clone().add(V(Math.cos(a)*(R+2.5),0,Math.sin(a)*(R+2.5))));
            arenaShape(this,mark,{shape:'pillar',w:1.4,h:1+i*.6,d:1.4,color:0x9a8a7a,life:10});
          }
        }});
        break;
      case 'sweep_beam': {
        const yaw=pyaw()-1.4;
        this.cue={angles:[yaw],reach:12,width:.34};
        tell({onCommit:()=>this.beam(yaw,2.8,1.3,.75)});
        break;
      }
      case 'charge_lane': {
        const yaw=pyaw(),t=.6+k*.15;
        this.cue={angles:[yaw],facing:yaw,reach:t*13/this.pace,width:R+.3};
        tell({onCommit:()=>{
          // A chase boss braces its front during the actual rush. A flank,
          // stomp or guard break still works on an arena without walls.
          const braced=this.pattern==='chase'&&!(this.orbitT>0);
          if(braced)this.startShield(t);
          this.charge={yaw,t,hit:false,braced};
        }});
        break;
      }
      case 'bullet_fan':
        tell({onCommit:()=>this.fan(3+k*2,12+k*2,pyaw())});
        break;
      case 'bullet_spiral':
        tell({onCommit:()=>{
          for(let i=0;i<10+k*4;i++)this.later(i*.08,()=>this.shoot('cb_foe_bolt',10,this.t*3+i*.6));
        }});
        break;
      case 'homing_orb':
        tell({onCommit:()=>{
          for(let i=0;i<Math.max(1,k-1);i++)this.later(i*.6,()=>{
            const e=this.shoot('cb_boss_orb',8+k,pyaw());
            if(e)e._bossOrb=this;
          });
        }});
        break;
      case 'lob_barrage':
        tell({onCommit:()=>{
          for(let i=0;i<2+k;i++){
            const mark=this.targetMark((this.rng()-.5)*4,(this.rng()-.5)*4);
            this.later(i*.2,()=>this.lob(mark));
          }
        }});
        break;
      case 'floor_wave':
        this.cue={radius:R+.3};
        tell({onCommit:()=>{
          for(let i=0;i<k;i++)this.later(i*.7,()=>this.waveRing(R+.3,14,7));
        }});
        break;
      case 'grab_throw':
        this.cue={radius:R+2.2};
        tell({onCommit:()=>{
          if(p.pos.distanceTo(this.pos)<R+2.2){
            if(this.hurtP(1,.5))this.pushPlayer(V(Math.sin(this.yaw),0,Math.cos(this.yaw)),10,12);
          }else if(this.pattern==='duelist')this.later(.3,()=>this.open('missed'));
        }});
        break;
      case 'summon_adds':
        tell({onCommit:()=>this.summon(this.pattern==='swarm_mother'?'swarm':'fodder',2+k,R+1.5)});
        break;
      case 'laser_grid': {
        const angles=[this.t,this.t+Math.PI/2];
        this.cue={angles,reach:12,width:.34};
        tell({onCommit:()=>{for(const a of angles)this.beam(a,1.6+k*.4,2.5,1)}});
        break;
      }
      case 'suction_bite':
        this.cue={radius:R+2.2};
        tell({onCommit:()=>{this.suck={t:1.8+k*.3}}});
        break;
      case 'ceiling_drop':
        tell({onCommit:()=>{
          for(let i=0;i<k;i++){
            const mark=this.targetMark((this.rng()-.5)*3*i,(this.rng()-.5)*3*i);
            this.warnAt(mark,1.4,1);
            this.later(1,()=>{
              this.fx('debris',arenaPoint(this,mark,1),{count:14,worldFrame:mark.rotation});
              if(p.pos.distanceTo(arenaPoint(this,mark))<1.4)this.hurtP(1);
              arenaShape(this,mark,{shape:'boulder',w:1.2,h:1,d:1.2,color:0x8a7a6a,life:8});
            });
          }
        }});
        break;
      case 'burrow_erupt':
        tell({onCommit:()=>{
          // Pick a site once. Hiding the model must also remove contact.
          const behind=V(-Math.sin(p.yaw)*2,0,-Math.cos(p.yaw)*2);
          if(p.gravityFrame)behind.applyQuaternion(p.gravityFrame.q);
          if(this.gravityFrame)behind.applyQuaternion(this.gravityFrame.inv);
          const mark=this.targetMark(behind.x,behind.z);
          this.warnAt(mark,R,1.2);
          this.burrow={prior:this.noContact,mark};
          this.object3D.visible=false;this.noContact=true;this.invulnT=1.2;
          this.later(1.2,()=>{
            this.setPose(arenaPoint(this,mark));
            this.unearth();
            this.fx('debris',this.center(),{count:20});this.waveRing(R,4,10);
          });
        }});
        break;
      case 'shield_orbit':
        tell({onCommit:()=>this.startShield(5)});
        break;
      case 'arena_tilt':
        tell({onCommit:()=>{
          this.tilt={t:2,dir:this.rng()<.5?-1:1};
          this.shake(.2,2000);
        }});
        break;
      case 'wind_push':
        tell({onCommit:()=>{this.wind={t:2+k*.5}}});
        break;
      case 'surface_flood':
        tell({onCommit:()=>{
          const kind=this.pattern==='rising_tide'?'puddle':({
            fire:'flame',ice:'ice',water:'puddle',shock:'charged',earth:'mud',shadow:'shade',light:'glow',wind:'updraft'
          })[this.lockEl]||'oil';
          for(let i=0;i<3+k;i++){
            const a=this.rng()*TAU,r=R+2+this.rng()*6;
            const site=surfaceSite(this,this.pos.clone().add(V(Math.cos(a)*r,0,Math.sin(a)*r)));
            this.ownSurface(ctx.elements?.surface?.(site,1.4+this.rng(),kind,8,{from:this}));
          }
        }});
        break;
      case 'clone_split':
        tell({onCommit:()=>{
          this.summon('trickster',2,4);
          this.fx('magic',this.center(),{count:20,color:0xff5ab0});
        }});
        break;
      case 'enrage':
        tell({onCommit:()=>{
          this.enrageT=6;this.glowColor.setHex(0xff2020);this.glow=.6;
        }});
        break;
    }
  }
  targetMark(x,z){
    return floorMark(this,this.ctx.player.pos.clone().add(V(x,0,z)));
  }
  unearth(){
    if(!this.burrow)return;
    this.noContact=this.burrow.prior;
    this.object3D.visible=true;
    this.burrow=null;
  }
  hideGuide(){
    for(const lane of this.lanes)lane.hide();
    this.limit?.hide();
    this.cue=null;
  }
  guide(){
    if(!this.cue)return;
    if(this.T?.phase!=='windup'){this.hideGuide();return}
    const {radius,angles,reach,width}=this.cue;
    const progress=Math.min(1,this.T.t/this.T.wind);
    if(radius){
      this.limit??=impactRing(this,0xffbb40);
      this.limit.draw(this.pos,radius,.42+.55*progress);
    }
    angles?.forEach((yaw,i)=>{
      this.lanes[i]??=strikeGuide(this);
      this.lanes[i].draw(surfaceLine(this,yaw,reach,.08),yaw,width,.34+.44*progress);
    });
  }
  warnAt(mark,radius,t,shot=null){
    let ring=this.boundaries.find(b=>!b.active);
    if(!ring){
      ring=impactRing(this);
      this.boundaries.push(ring);
    }
    ring.active=true;
    this.impacts.push({mark,radius,t,shot,ring});
  }
  waveRing(r0,r1,speed){
    let mesh=this.fronts.find(m=>!m.userData.active);
    if(!mesh){
      mesh=this.addFx(pulseMesh(new THREE.MeshBasicMaterial({
        color:0xff872a,transparent:true,depthWrite:false,toneMapped:false
      }),true));
      mesh.name='bossWave';this.fronts.push(mesh);
    }
    mesh.userData.active=true;
    this.waves.push({...startPulse(this,r0),r1,speed,mesh});
  }
  beam(a0,sweep,dur,h){
    let mesh=this.rays.find(m=>!m.userData.active);
    if(!mesh){
      mesh=sweepTube(this.ctx.kit.glow(0xff3629,{opacity:.94}));
      this.object3D.add(mesh);
      this.rays.push(mesh);
    }
    mesh.userData.active=true;
    this.beams.push({a:a0,a1:a0+sweep,t:0,dur,h,mesh});
  }
  endAttack(list,i){
    const {mesh}=list[i];
    mesh.userData.active=false;mesh.visible=false;
    list.splice(i,1);
  }
  endImpact(i){
    const {ring}=this.impacts[i];
    ring.active=false;ring.hide();
    this.impacts.splice(i,1);
  }
  clearAttacks(){
    this.T?.cancel?.();
    if(this.hp<=0||this.dead||this.alive===false)clearBossShots(this);
    this.mods.length=0;
    this.hideGuide();
    this.unearth();
    this.restoreGuard();
    while(this.waves.length)this.endAttack(this.waves,this.waves.length-1);
    while(this.beams.length)this.endAttack(this.beams,this.beams.length-1);
    while(this.impacts.length)this.endImpact(this.impacts.length-1);
    if(this.orbitT>0)this.endShield();
    if(this.charge)this.walk(0);
    this.charge=this.suck=this.wind=this.tilt=null;
    if(this.enrageT>0){this.glow=0;this.enrageT=0}
  }
  startShield(seconds){
    const combat=this.ctx.combat,base=combat?.defenceOf?.(this);
    const d=base||combat?.setDefence?.(this,{guard:3});
    if(!d)return;
    if(!(this.orbitT>0))this.shieldBefore=base?.guard||0;
    d.guard=3;this.orbitT=seconds;
  }
  endShield(){
    const d=this.ctx.combat?.defenceOf?.(this);
    if(d)d.guard=this.shieldBefore;
    this.orbitT=0;
  }
  onActiveChange(on){
    // Detached visuals have their own scene parent. The central timeline
    // runs even when the actor sleeps, so cancel any uncommitted attack.
    if(on){
      if(this.burrow)this.object3D.visible=false;
      return;
    }
    this.T?.cancel?.();
    this.hideGuide();
    for(const {mesh} of this.waves)mesh.visible=false;
    for(const {mesh} of this.beams)mesh.visible=false;
    for(const {ring} of this.impacts)ring.hide();
    clearBossShots(this);
  }
  afterPhysics(dt,ctx) {
    const p=ctx.player;
    this.guide();
    if(this.pattern==='conductor'&&this.T?.phase==='windup'){
      const beat=Math.floor((ctx.time||0)/this.beat);
      if(this._tick!==beat&&this.T.t>.02)this.sfx('timer_tick',{pitch:beat%2?.92:1,volume:.28});
      this._tick=beat;
    }
    if(this.enrageT>0&&(this.enrageT-=dt)<=0)this.glow=0;
    for(let i=this.mods.length-1;i>=0;i--){
      const m=this.mods[i];
      if((m.t-=dt)<=0){
        this.mods.splice(i,1);
        try{m.fn()}catch(e){console.error('[boss]',e)}
      }
    }
    for(let i=this.impacts.length-1;i>=0;i--){
      const w=this.impacts[i];
      if((w.t-=dt)<=0||w.shot?.alive===false||w.shot?.fromPlayer){this.endImpact(i);continue}
      w.ring.draw(arenaPoint(this,w.mark),w.radius,.64+.28*Math.cos(w.t*16));
    }
    const grounded=p?.mounted?.body?.grounded??p?.grounded;
    for(let i=this.waves.length-1;i>=0;i--){
      const w=this.waves[i];
      w.r+=w.speed*dt;
      w.mesh.material.opacity=Math.min(.94,.34+Math.max(0,w.r1-w.r)*.45);
      if(drawPulse(this,w,w.mesh,grounded?p:null,w.r))this.hurtP(1);
      if(!w.mesh.visible||w.r>w.r1)this.endAttack(this.waves,i);
    }
    for(let i=this.beams.length-1;i>=0;i--){
      const b=this.beams[i];
      b.t+=dt;
      const yaw=b.a+(b.a1-b.a)*Math.min(1,b.t/b.dur);
      const path=surfaceLine(this,yaw,12,b.h);
      drawSweep(this,b.mesh,path,.2,yaw);
      if(!b.hit&&hitsLine(this,path,.2,p)){b.hit=true;this.hurtP(1)}
      if(b.t>=b.dur)this.endAttack(this.beams,i);
    }
    if(this.charge){
      const c=this.charge;
      c.t-=dt;this.yaw=c.yaw;
      this.walk(13/this.pace);
      if(p&&!c.hit&&p.pos.distanceTo(this.pos)<this.body.radius+.8){
        c.hit=true;this.hurtP(1,2);
      }
      const wall=this.wallHit(dt);
      if(wall||c.t<=0){
        this.charge=null;this.walk(0);
        if(c.braced&&this.orbitT>0)this.endShield();
        if(wall){
          this.shake(.4,300);this.fx('star',this.center(),{count:10});
          if(this.pattern==='chase'||this.pattern==='duelist')this.open('missed');
          else this.stopT=1;
        }else if(!c.hit&&this.pattern==='duelist')this.open('missed');
      }
    }
    if(this.suck&&p){
      this.suck.t-=dt;
      const v=this.pos.clone().sub(p.pos);
      if(v.lengthSq()>.25)this.pushPlayer(v,18*dt);
      if(Math.random()<.4)this.fx('smoke',p.pos.clone().setY(p.pos.y+1).lerp(this.center(),.3),{count:1,color:0xd8f0ff});
      if(this.suck.t<=0){
        this.suck=null;
        this.fx('ring',this.center(),{color:0xff4d4d,size:this.body.radius+2});
        if(p.pos.distanceTo(this.pos)<this.body.radius+2.2)this.hurtP(1);
      }
    }
    if(this.wind&&p){
      this.wind.t-=dt;
      this.pushPlayer(p.pos.clone().sub(this.pos),14*dt);
      if(Math.random()<.5)this.fx('sparkle',p.pos.clone().setY(p.pos.y+1),{count:1,color:0xe8fff8});
      if(this.wind.t<=0)this.wind=null;
    }
    if(this.tilt&&p){
      this.tilt.t-=dt;
      this.pushPlayer(V(Math.cos(this.yaw),0,-Math.sin(this.yaw)),8*this.tilt.dir*dt);
      if(this.tilt.t<=0)this.tilt=null;
    }
    if(this.orbitT>0){
      this.orbitT-=dt;
      for(let i=0;i<3;i++){
        const a=this.t*3+i*TAU/3;
        this.fx('sparkle',this.pos.clone().add(V(Math.cos(a)*(this.body.radius+.9),this.body.height*.6,Math.sin(a)*(this.body.radius+.9))),{count:1,color:0x7fd8ff,size:.8});
      }
      if(this.orbitT<=0)this.endShield();
    }
    if(this.pattern==='machine_tender'&&this.awake){
      if(!this.gens.length&&!this._gensMade){
        this._gensMade=true;
        for(let i=0;i<2+this.phase;i++){
          const a=i*TAU/(2+this.phase);
          const sup=this.supportDef();
          const props=sup==='cb_foe'?{role:'support',hp:2,speed:.5}:{};
          if(props.role&&this.def.buildMinion)props._bossModel={type:this.part.type,color:this._P.props.color};
          const e=ctx.spawn?.(sup,{pos:this.supportPoint(a),props});
          if(e){e.bossSupport=this;this.gens.push(e)}
        }
      }else if(this._gensMade&&this.gens.length&&this.gens.every(e=>e.dead||e.alive===false)){
        // The last device can fall during the two-second phase entrance.
        // Keep that earned opening until the boss can actually be hit.
        if(!(this.invulnT>0)&&!this.isOpen()){
          this.gens=[];
          this.open('devices');
        }
      }
    }
  }
  stompRebound(){
    return this.pattern==='climb_giant'?orbitRebound(this.ctx.player,13):13;
  }
  // gates: which hits get through (the 'answer' of the pattern), phase changes, the bar
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return false;
    if (!this.awake) { this.awake = true; }
    const pr = hit.projectile, refl = pr && pr._bossOrb === this && (pr.fromPlayer || pr.owner === ctx.player);
    if (refl && this.pattern === 'return_to_sender') { this.open('reflect'); }
    if (this.invulnT > 0) return false;
    // A heavy body cannot be dragged across the arena. Catch it during
    // its own pull or gust instead, interrupting the force and exposing it.
    if(this.pattern==='tug_of_war'&&(this.suck||this.wind)&&(hit.launch>0||hit.pull>0)){
      this.suck=this.wind=null;this.open('counter');
    }
    let gated = false;
    if (this.pattern === 'return_to_sender' && !this.isOpen() && !refl) gated = true;
    if (this.pattern === 'machine_tender' && !this.isOpen()) gated = true;
    if (this.pattern === 'climb_giant' && !this.isOpen() && !(hit.kind === 'stomp' || hit.kind === 'pound' || (hit.pos && (ctx.worldRef?.gravity?.hitHeight?.(this,hit.pos) ?? hit.pos.y - this.pos.y) > this.body.height * 0.8))) gated = true;
    if(this.pattern==='element_lock'&&!this.isOpen()){
      const raw=ctx.elements?.elementOf?.(hit);
      const el=({frost:'ice',storm:'shock',bloom:'earth'})[raw]||raw;
      if(el===this.lockEl)this.open('lock');
      else gated=true;
    }
    if (this.pattern === 'shell_game' && this.adds.some((e) => !e.dead && e.alive !== false) && !this.isOpen()) { const el = ctx.elements?.elementOf?.(hit); if (el === 'light') this.open('reveal'); else gated = true; }
    if (gated) { this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: 0xcfd8e6 }); this.poke(-0.1); return false; }
    const INST = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explode']);
    let dmg = INST.has(hit.kind) ? 2 : (Number.isFinite(hit.damage) ? hit.damage : 1);
    if (this.isOpen()) dmg *= 2;
    if (this.invuln > 0 && !hit.pierceInvuln) return false;
    this.invuln = 0.15; this.hp -= dmg; this.hurtFlash(0.3); this.poke(-0.3); this.sfx('kick', { pitch: 0.8 });
    if (hit.kind === 'stomp' || hit.kind === 'pound') this.bouncePlayer(this.stompRebound());
    try { ctx.bossBar?.update?.(Math.max(0, this.hp), this.maxHp); } catch (e) {}
    if (this.hp <= 0) { this.die('launch', hit); return true; }
    const nextAt = 1 - this.phase / this.phases;
    if (this.phase < this.phases && this.hp / this.maxHp <= nextAt) this.nextPhase();
    return true;
  }
  nextPhase() {
    const ctx = this.ctx; this.clearAttacks(); this.phase++; this.openT = 0; this.invulnT = 2; this.modI = 0; this._gensMade = false;
    this.fx('ring', this.center(), { color: 0xff4d4d, size: 5 }); this.sfx('roar', { pitch: 0.8 }); this.shake(0.6, 600);
    toast(ctx, `${this.bossName}: phase ${this.phase}!`);
    try { ctx.events?.emit('bossPhase', { entity: this, phase: this.phase, pattern: this.pattern }); ctx.rules?.fire?.('onBossPhase', { n: this.phase, entity: this }); } catch (e) {}
    if (this.channel) { try { ctx.signals?.set?.(this.channel + ':' + this.phase, true); } catch (e) {} }
    if(this.pattern==='arena_wrecker'||this.pattern==='rising_tide'){
      const kind=this.pattern==='rising_tide'?'puddle':'flame';
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        const pos=surfaceSite(this,this.pos.clone().add(V(Math.cos(a)*10,0,Math.sin(a)*10)));
        this.ownSurface(ctx.elements?.surface?.(pos,2.5,kind,30,{from:this}));
      }
    }
  }
  // surfaces the fight made (phase floods, surface_flood) are cleared when the boss dies or is removed (W4K: rising_tide puddles outlived it)
  ownSurface(s){
    // Hooks may hand over an unclaimed patch. Never adopt one placed by
    // the maker or cast by a different actor, even at the same point.
    if(s&&!s.source&&!s.permanent&&!s.from)s.from=this;
  }
  clearOwnSurfaces(){
    const E=this.ctx.elements;
    // Ownership is inherited by reactions, drained patches and spread.
    for(const s of [...(E?.surfaces?.()||[])])if(s.from===this)E._removeSurface?.(s);
  }
  // Machine Tender generators: the `support` prop (a part id, HOOKS3 w4_realm) or the built-in Role Foe in its support role
  supportPoint(angle){
    const point=this.pos.clone().add(V(Math.cos(angle)*9,.3,Math.sin(angle)*9));
    const frame=this.gravityFrame;
    if(!frame?.orbit)return point.toArray();
    const {pos,axis}=markOnPlanet(frame,point);
    return pos.addScaledVector(axis,.3).applyQuaternion(frame.inv).toArray();
  }
  supportDef() { const id = str(this._P, 'support', 'cb_foe'); return id && id !== 'cb_foe' && this.ctx.registry?.getDef?.(id) ? id : 'cb_foe'; }
  // adds and generators never outlive the fight: they go with the boss whether it is defeated or removed (restart, editor, despawn)
  clearMinions(quiet = false) { if (!this.ctx.world?._disposed) for (const e of [...this.adds, ...this.gens]) if (e && !e.dead && e.alive !== false && !e._removed) { try { if (!quiet && typeof e.die === 'function') e.die('poof'); else this.ctx.despawn?.(e); } catch (err) {} } this.adds = []; this.gens = []; }
  dispose() { this.clearAttacks(); this.clearOwnSurfaces(); this.clearMinions(true); super.dispose?.(); }
  onDeath() {
    const ctx = this.ctx; this.clearAttacks(); this.clearOwnSurfaces(); this.clearMinions();
    try { ctx.bossBar?.update?.(0, this.maxHp); } catch (e) {}
    try { ctx.events?.emit('bossDefeated', { entity: this, pattern: this.pattern }); } catch (e) {}
    if (this.channel) { try { ctx.signals?.set?.(this.channel, true); } catch (e) {} }
    if (bool(this._P, 'dropStar', true)) { const point=ctx.worldRef?.gravity?.aimPoint?.(this,1.5,V()) ?? this.pos.clone().add(V(0,1.5,0));
      ctx.spawn?.('goal_star',{pos:point.toArray()}); }
    toast(ctx, `${this.bossName} defeated!`);
  }
  animate(dt) { poseBoss(this,dt); const r = this.rig; if (r.crown) r.crown.rotation.y += dt; this.eyeAnim(r.eyes); if (r.body) r.body.scale.y = 1 + Math.sin(this.t * 3) * 0.03 * (this.openT > 0 ? 3 : 1); }
}
function placeArenaShape(e){
  const m=e.arenaMark;
  e.towerBasis=null;
  updateMark(m);
  e.pos.copy(m.pos);
  if(!e._colTilt||e.markTurn!==m.turn){
    e._colTilt=m.rotation.toArray();e.markTurn=m.turn;
  }
}
function arenaShape(owner,m,props){
  const e=tempShapeAt(owner.ctx,arenaPoint(owner,m),{...props,arena:true});
  if(e&&(owner.gravityFrame||m.field)){e.arenaMark=m;placeArenaShape(e)}
  return e;
}
function tempShapeAt(ctx, pos, props) { try { return ctx.spawn?.('cb_temp_shape', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { return null; } }
function bossMesh(part, kit) {
  const size = Math.max(1, Math.min(4, +(part.props?.size ?? 2.2))); const c = hex(part.props?.color, 0x8a4ad8);
  const r = makeRig(kit, 1.15 * size); const I = r.inner; const s = size;
  const body = sc(at(ball(kit, 0.55 * s, c), 0, 0.6 * s, 0), 1, 0.95, 1); I.add(body);
  I.add(sc(at(ball(kit,.36*s,0xfff2e0),0,.412*s,.411*s),.77,.666,.48));
  const mouth=sc(at(ball(kit,.106*s,0x371936),0,.529*s,.557*s),1,.435,.25);
  I.add(mouth);
  for(const side of [-1,1]){
    I.add(at(coneC(kit,.021*s,.057*s,0xffffff,6),side*.065*s,.539*s,.579*s,Math.PI));
  }
  const pairs=[];
  for(const side of [-1,1]){
    const foot=sc(at(ball(kit,.2*s,0x2a1a3a),side*.3*s,.12*s,.1*s),1,.6,1.3);
    const arm=at(kit.group(),side*.434*s,.604*s);
    arm.add(at(cylC(kit,.094*s,.11*s,.234*s,c,9),0,-.107*s));
    arm.add(at(cylC(kit,.128*s,.127*s,.053*s,0xffd23f,10),0,-.155*s));
    arm.add(at(ball(kit,.146*s,0x382546),0,-.267*s));
    arm.rotation.z=side*.347;I.add(foot,arm);pairs.push({foot,arm,side});
  }
  for (const sx of [-1, 1]) I.add(at(coneC(kit, 0.12 * s, 0.4 * s, 0xfff2e0, 8), sx * 0.32 * s, 1.08 * s, 0, 0, 0, -sx * 0.4));
  const eyes = at(bigEyes(kit, 0.16 * s, 0.18 * s), 0, 0.78 * s, 0.45 * s); I.add(eyes);
  const crown = kit.group(); crown.position.y = 1.12 * s; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; crown.add(at(coneC(kit, 0.07 * s, 0.22 * s, 0xffd23f, 6), Math.cos(a) * 0.2 * s, 0.1 * s, Math.sin(a) * 0.2 * s)); } crown.add(at(cylC(kit, 0.24 * s, 0.24 * s, 0.08 * s, 0xffd23f, 16), 0, 0, 0)); I.add(crown);
  const clasp=at(ball(kit,.064*s,0xff4063,{emissive:0xff4063,emissiveIntensity:.32}),0,1.12*s,.229*s);
  I.add(clasp);
  r.root.userData.poseBoss=({step,speed,wind,charge,open,strike})=>{
    for(const {arm,foot,side} of pairs){
      const walk=side*speed*Math.sin(step);
      foot.position.y=s*(.12+.101*Math.max(0,walk));
      foot.position.z=s*(.1+.134*walk);
      arm.rotation.z=side*(.347+.858*wind+.112*open);
      arm.rotation.x=charge?-1.376:-.262+.468*walk-.764*wind-.916*strike;
    }
    mouth.scale.y=.435+.36*wind+.166*open+.244*strike;
    crown.rotation.z=.281*open;
    clasp.material.emissiveIntensity=.32+wind;
  };
  Object.assign(r, { body, eyes, crown }); r.alert = alertMark(kit, 1.45 * s); r.root.add(r.alert);
  return r.root;
}
// own-def defaults for a level part that leaves props out (shared by BossCore and bossCoreDef meshes)
const ownPart = (props, part) => { const pr = part?.props || {}; let o = null; for (const [k, sp] of Object.entries(props || {})) if (pr[k] == null && sp?.default != null) (o ||= { ...pr })[k] = sp.default; return o ? { ...part, props: o } : part; };
const bossDef = {
  id: 'boss_core', category: 'enemies', label: 'Boss Builder', tier: 3, size: [2.4, 2.6, 2.4], scaleMode: 'none', tags: ['boss', 'enemy', 'builder', 'combat'], boss: true,
  description: 'Build a boss: pick a pattern (how the fight loops and how its opening is earned), up to 6 attack modules (each telegraphed with a counter colour, harder every phase), 1-3 phases and a weak rule. Phase changes fire the rule trigger onBossPhase and the channel "<channel>:<n>"; defeat switches the channel on.',
  props: { name: T('Name', '', 'Shown on the boss bar (empty = pattern name)'), pattern: S('Pattern', PATTERN_IDS, 'duelist', 'The loop: Return to Sender, Climb the Giant, Arena Wrecker, Machine Tender, Chase, Duelist, Conductor, Swarm Mother, Element Lock, Tug of War, Shell Game, Rising Tide'),
    modules: T('Attack modules', '', 'Comma list (empty = the pattern\'s set): ' + MODULE_IDS.join(', ')), phases: N('Phases', 3, 1, 3, 1, '1 = mini-boss'), hp: N('Health', 24, 3, 400, 1, 'Hit points (stomps count 2)'),
    size: N('Size', 2.2, 1, 4, 0.1, 'Body size'), color: { type: 'color', label: 'Colour', default: '#8a4ad8', tip: 'Body colour' }, weak: S('Weak rule', ['opening', 'never'], 'opening', 'opening: punish windows after its attack loop; never: only the pattern gate'),
    lockElement: S('Lock element', ['fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow'], 'fire', 'Element Lock: the element that breaks its armour; also its flood surface'),
    arena: N('Wakes at (m)', 14, 4, 60, 1, 'Wakes up when you come this close'), channel: CH('Channel', 'On at defeat; "<channel>:2" / ":3" at phase changes'), dropStar: B('Drop a star', true, 'Drops a goal star when defeated'),
    support: T('Support part', 'cb_foe', 'Machine Tender: the part id of the generators it raises (empty / unknown = a Role Foe in its support role); they vanish with the boss') },
  buildMesh: (part, kit) => bossMesh(part, kit), create: (part, ctx) => new BossCore(part, ctx),
};

export { BossCore };
// bossCoreDef(spec) -> a franchise boss on the Boss Builder: spec = {id, label, franchise, description?, tags?, pattern, modules (comma
// list), phases, hp, size, color, name (boss bar), subtitle (boss bar second line), arena, weak, lockElement, dropStar, support (Machine
// Tender generator part id), buildMesh?
// (part, kit)}. The values become the def's prop defaults (makers can still change them); bossCoreDef parts share phases, telegraphs,
// the boss bar (name + subtitle + phase notches), onBossPhase rules and the defeat channel with boss_core.
export function bossCoreDef(spec = {}) {
  const KEYS = ['pattern', 'modules', 'phases', 'hp', 'size', 'color', 'name', 'arena', 'weak', 'lockElement', 'dropStar', 'channel', 'support'];
  const props = {}; for (const [k, sp] of Object.entries(bossDef.props)) props[k] = KEYS.includes(k) && spec[k] != null ? { ...sp, default: typeof spec[k] === 'number' && sp.type === 'color' ? '#' + spec[k].toString(16).padStart(6, '0') : spec[k] } : sp;
  if (spec.label && spec.name == null) props.name = { ...props.name, default: spec.label };
  // Dynamic models read size themselves. Fixed art keeps the entire
  // authored silhouette together inside the part transform. Appearance
  // still acts on the resulting model independently of the palette choice.
  const mesh=spec.buildMesh||bossDef.buildMesh;
  const size=props.size.default;
  const baseColor=hex(props.color.default,0x8a4ad8);
  const profile={size,height:spec.bodyHeight,radius:spec.bodyRadius};
  function buildMesh(part,kit){
    const p=ownPart(props,part);
    const color=hex(p.props.color,baseColor);
    const model=mesh(p,kit,color===baseColor?undefined:color);
    if(!spec.meshScale)return model;
    const s=Math.max(1,Math.min(4,num(p,'size',size)));
    const scale=kit.group(model);
    scale.scale.setScalar(spec.meshScale*s/size);
    const root=kit.group(scale);
    root.userData.poseBoss=model.userData.poseBoss;
    return root;
  }
  return { ...bossDef, id: spec.id, label: spec.label || spec.id, franchise: spec.franchise, description: spec.description || bossDef.description,
    tags: [...bossDef.tags, ...(spec.tags || [])], tier: spec.tier ?? bossDef.tier, size: spec.sizeBox || bossDef.size, bossSubtitle: spec.subtitle || undefined, bossName: spec.name || spec.label,
    props,buildMesh,buildMinion:spec.buildMinion,
    create:(part,ctx)=>new BossCore(part,ctx,profile),questBase:undefined };
}

// =====================================================================================================================
// 48 new spells (B3.6): 6 per school, each a different card type / verb. Ids cb_<name>; school, type and aspects declared
// so spells.js (deck, resonance, twists) and fusion.js (aspects) read them without guessing.
// =====================================================================================================================
const UPV = V(0, 1, 0);
const chestOf = (p) => V(p.pos.x, p.pos.y + 1.0 * (p.scale || 1), p.pos.z);
const fwdP = (p) => V(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0));
const isFoeE = (e) => !!e && e.isActor && !e.dead && !e.dying && !e.isPal && !e.friendly && !e.isPlayer && !e.isProjectile;
const centerE = (e) => (typeof e.center === 'function' ? e.center() : V(e.pos.x, e.pos.y + (e.height || 1) * 0.5, e.pos.z));
const aimingP = (p, ctx) => !!(p.aiming || ctx.aim?.active || ctx.aim?.aiming?.());
// the crosshair point while aiming (or a foe under it), else a soft target, else in front; snapped to ground below
function spot(ctx, p, aim, max = 18, ahead = 6) {
  let pt = null;
  const ad = aim?.point ? Math.hypot(aim.point.x - p.pos.x, aim.point.z - p.pos.z) : 0;
  if (aim?.point && ad < max && (aimingP(p, ctx) || ad > 2)) pt = aim.point.clone(); // not aiming: ignore a crosshair point at your feet
  else if (!aimingP(p, ctx)) { const t = ctx.combat?.softTarget?.(); if (t && t.pos.distanceTo(p.pos) < max) pt = t.pos.clone(); }
  if (!pt) { pt = p.pos.clone().addScaledVector(fwdP(p), ahead); const g = ctx.world?.groundAt?.(pt.x, pt.z, pt.y + 2, 6); if (g) pt.y = g.y; }
  return pt;
}
function targetOf(ctx, p, aim, max = 16) {
  if (aim?.entity && isFoeE(aim.entity) && aim.entity.pos.distanceTo(p.pos) < max) return aim.entity;
  const t = ctx.combat?.softTarget?.(); if (t && isFoeE(t) && t.pos.distanceTo(p.pos) < max) return t;
  let best = null, bs = -Infinity; const f = fwdP(p);
  for (const e of foesNear(ctx, p.pos, max)) { const d = _a.subVectors(e.pos, p.pos).setY(0); const L = d.length() || 1; const dot = d.dot(f) / L; if (dot < 0.5) continue; const s = dot * 2 - L / max; if (s > bs) { bs = s; best = e; } }
  return best;
}
function dirOf(ctx, p, aim) {
  const from = chestOf(p);
  if (aim?.entity && isFoeE(aim.entity)) return centerE(aim.entity).sub(from).normalize();
  if (aimingP(p, ctx) && aim?.dir) return aim.dir.clone().normalize();
  const t = targetOf(ctx, p, aim, 22); if (t) return centerE(t).sub(from).normalize();
  return fwdP(p);
}
const face = (p, d) => { if (Math.abs(d.x) + Math.abs(d.z) > 1e-3) p.yaw = Math.atan2(d.x, d.z); };
const hitE = (ctx, p, e, o) => { try { e.onHit?.({ kind: 'magic', damage: 1, from: p, dir: _b.subVectors(e.pos, p.pos).setY(0).normalize().clone(), pos: centerE(e), ...o }, ctx); } catch (err) { console.error(err); } };
const stE = (ctx, e, id, t) => { try { return ctx.elements?.setStatus?.(e, id, t); } catch (err) { return false; } };
const surf = (ctx, pos, r, kind, t, o) => { try { return ctx.elements?.surface?.(pos, r, kind, t, o); } catch (err) { return null; } };
const areaEl = (ctx, pos, r, el, info) => { try { ctx.elements?.area?.(pos, r, el, info || {}); } catch (err) {} };
const SPS = (ctx, x) => x?.spells || ctx.spells;
const shape = (ctx, pos, props) => tempShapeAt(ctx, pos, props);
const shoot = (ctx, p, id, d, o = {}) => { const from = chestOf(p).addScaledVector(d, 0.7); const e = ctx.combat?.fire?.(id, { from, dir: d.clone(), owner: p, ...o }); if (e) Object.assign(e, o.flags || {}); return e; };
const sceneOf = (ctx) => ctx.root || ctx.scene;
// Each mesh passed here owns its own geometry and material. A worn
// effect stays hidden until the first tick has supplied its position.
function vis(ctx,S,obj,dur,fn,tag,{fixed=false,wearer=ctx.player,end}={}){
  const root=sceneOf(ctx);
  if(!root||!S)return null;
  const holder=new THREE.Group();
  holder.add(obj);
  holder.visible=fixed;
  orientEffect(ctx,holder,fixed?null:wearer);
  root.add(holder);
  return S.effect({dur,tag,step(dt,k,e){
    if(!fixed)orientEffect(ctx,holder,wearer);
    fn(obj,k,dt,e);
    holder.visible=true;
  },end(e,cut){
    end?.(e,cut);
    holder.removeFromParent();
    obj.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
  }});
}
const glowBall = (r, c) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
const hail = defineProjectile({ id: 'cb_hailstone', label: 'Hailstone', speed: 17, gravity: 14, radius: 0.32, life: 3, splash: 1.6, hit: { kind: 'blunt', damage: 2, element: 'ice', knock: 7 }, trail: 'ice', color: 0xcff4ff,
  buildMesh: (kit) => { const g = new THREE.IcosahedronGeometry(0.32, 0); g.translate(0, 0.32, 0); return kit.group(new THREE.Mesh(g, kit.mat(0xe6f8ff, { emissive: kit.col(0x6fc8ff) }))); } });
const ballBolt = defineProjectile({ id: 'cb_ball_lightning', label: 'Ball Lightning', speed: 6, radius: 0.36, life: 4, pierce: 9, hit: { kind: 'shock', damage: 1, element: 'shock', knock: 2 }, trail: 'shock', color: 0xfff06a,
  buildMesh: (kit) => kit.group(kit.sphere(0.36, 0xfff8b0, { emissive: kit.col(0xffd23f) })) });
const prismBolt = defineProjectile({ id: 'cb_prism_ray', label: 'Prism Ray', speed: 34, radius: 0.18, life: 1.2, hit: { kind: 'magic', damage: 1, element: 'light', knock: 3 }, trail: 'sparkle', color: 0xfff2a8,
  buildMesh: (kit) => { const g = new THREE.OctahedronGeometry(0.2, 0); g.translate(0, 0.2, 0); return kit.group(new THREE.Mesh(g, kit.mat(0xffffff, { emissive: kit.col(0xfff2a8) }))); } });
const umbral = defineProjectile({ id: 'cb_umbral_hand', label: 'Umbral Hand', speed: 26, radius: 0.3, life: 0.6, hit: { kind: 'magic', damage: 0.5, element: 'shadow', knock: 0 }, trail: 'magic', color: 0x6a3aa8,
  buildMesh: (kit) => { const g = kit.group(); const palm = kit.sphere(0.22, 0x2a1a44, { emissive: kit.col(0x4a2a7a) }); palm.scale.set(1, 0.6, 1.2); g.add(palm); for (let i = 0; i < 4; i++) { const f = kit.cyl(0.04, 0.05, 0.22, 0x2a1a44, 6); f.rotation.x = Math.PI / 2; f.position.set((i - 1.5) * 0.09, 0.1, 0.25); g.add(f); } return g; } });

const SP = [];
const spell = (school, type, aspects, spec) => { const d = defineSpell({ ...spec, school, type, aspects, tags: [school, type, ...aspects, ...(spec.tags || [])] }); if (d) SP.push(d); return d; };
// ---------------------------------------------------------------- Ember
spell('ember', 'move', ['fire'], { id: 'cb_cinder_trail', label: 'Cinder Trail', color: 0xff7a2a, glyph: '~', mana: 16, cooldown: 4, description: 'Sprint for 4 s leaving a trail of flame behind you (+1 s a level). Foes that follow you burn.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); p._cbSpeedN = Math.max(p._cbSpeedN || 0, 1); p._cbSpeedT = Math.max(p._cbSpeedT || 0, (ctx.time || 0) + 3 + lv);
    S?.effect({ dur: 3 + lv, tag: 'cbCinder', data: { k: 0 }, step(dt, k, e) { if ((e.data.k -= dt) > 0 || !p.grounded) return; e.data.k = 0.22; const b = p.pos.clone().addScaledVector(fwdP(p), -1.6); surf(ctx, b, 0.9, 'flame', 2.5, { from: p }); } });
    sfx(ctx, 'fire', p.pos); fx(ctx, 'fire', p.pos.clone().setY(p.pos.y + 0.4), { count: 10 }); return true; } });
spell('ember', 'shape', ['fire', 'earth'], { id: 'cb_kiln_hand', label: 'Kiln Hand', color: 0xd8703a, glyph: '#', mana: 18, cooldown: 2, description: 'Bakes the ground at the crosshair: mud becomes a clay step, otherwise a hot clay pillar rises (lasts 10 s, +4 s a level).',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 16); const m = ctx.elements?.surfaceAt?.(pt, 'mud'); if (m) { ctx.elements.react(m, 'fire'); } shape(ctx, pt, { shape: 'pillar', w: 1.6, d: 1.6, h: m ? 0.8 : 1.4, color: '#c8703a', life: cardTerrain('cb_kiln_hand',lv).life }); fx(ctx, 'ember', pt.clone().setY(pt.y + 0.5), { count: 12 }); sfx(ctx, 'fire', pt, { pitch: 0.7 }); return true; } });
spell('ember', 'move', ['fire', 'wind'], { id: 'cb_flare_lift', label: 'Flare Lift', color: 0xffa04a, glyph: '^', mana: 14, cooldown: 3, description: 'A burst of hot air throws you upward and leaves a hot updraft for 4 s. Higher with each level.',
  cast(p, ctx, aim, lv) { p.vel.y = Math.max(p.vel.y, 13 + lv * 2); p.grounded = false; try { p.setState?.('jump'); } catch (e) {} surf(ctx, p.pos.clone(), 1.6, 'updraft', 4, { hot: true }); fx(ctx, 'fire', p.pos.clone().setY(p.pos.y + 0.2), { count: 14 }); sfx(ctx, 'whoosh', p.pos, { pitch: 0.8 }); return true; } });
spell('ember', 'charm', ['fire'], { id: 'cb_wick', label: 'Wick', color: 0xff5a1a, glyph: '!', mana: 20, cooldown: 3, description: 'Lights a fuse on a foe: 2 s later it bursts into flame, burning everything near it (bigger with level).',
  cast(p, ctx, aim, lv) { const t = targetOf(ctx, p, aim, 18); if (!t) { toast(ctx, 'No target in reach'); return false; } const S = ctx.spells; fx(ctx, 'ember', centerE(t), { count: 8 }); sfx(ctx, 'burn', t.pos);
    S?.effect({ dur: 2, step(dt, k) { if (Math.random() < 0.4 && t.alive !== false) fx(ctx, 'ember', centerE(t).setY(t.pos.y + (t.height || 1) + 0.2), { count: 1 }); }, end(e, cut) { if (cut || t.dead || t.alive === false) return; const c = centerE(t); fx(ctx, 'fire', c, { count: 22, size: 1.2 }); sfx(ctx, 'explode', c); const r = 2 + lv * 0.5; for (const f of foesNear(ctx, c, r)) { hitE(ctx, p, f, { kind: 'explode', damage: 1 + (f === t ? 1 : 0), element: 'fire' }); stE(ctx, f, 'burning', 3); } areaEl(ctx, c, r, 'fire', { from: p }); } }); return true; } });
spell('ember', 'zone', ['fire', 'light'], { id: 'cb_sunspot', label: 'Sunspot', color: 0xffd24a, glyph: 'o', mana: 22, cooldown: 4, description: 'A pool of sunfire at the crosshair: burns foes, lights the dark, melts ice (6 s, wider with level).',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 18); surf(ctx, pt, 1.8 + lv * 0.4, 'flame', 6, { from: p }); surf(ctx, pt, 2.4 + lv * 0.4, 'glow', 6); areaEl(ctx, pt, 2.4, 'fire', { from: p }); fx(ctx, 'fire', pt.clone().setY(pt.y + 0.3), { count: 18 }); sfx(ctx, 'fire', pt); return true; } });
spell('ember', 'trick', ['fire'], { id: 'cb_backdraft', label: 'Backdraft', color: 0xff3a1a, glyph: '<', mana: 12, cooldown: 5, description: 'Snuffs every burning foe near you at once: each takes the rest of its burn as damage and refunds 5 mana.',
  cast(p, ctx, aim, lv) { const E = ctx.elements; let n = 0; for (const f of foesNear(ctx, p.pos, 10 + lv * 2)) { if (!E?.hasStatus?.(f, 'burning')) continue; const left = f._es?.burn || 1; E.clearStatus(f, 'burning'); hitE(ctx, p, f, { kind: 'explode', damage: Math.min(4, 1 + Math.ceil(left * 0.5)), element: 'fire' }); fx(ctx, 'fire', centerE(f), { count: 16 }); n++; } if (!n) { toast(ctx, 'Nothing is burning'); return false; } ctx.spells?.addMana?.(5 * n); sfx(ctx, 'explode', p.pos, { pitch: 1.3 }); return true; } });
// ---------------------------------------------------------------- Rime
spell('rime', 'shape', ['ice'], { id: 'cb_rime_floe', label: 'Rime Floe', color: 0xcff4ff, glyph: '_', mana: 14, cooldown: 1.2, description: 'An ice floe at the crosshair: a platform on ground or water (10 s, bigger with level). Slippery!',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 16); const w = 2 + lv * 0.4; const floe=shape(ctx, pt, { shape: 'disc', w, d: w, h: 0.35, color: '#cff4ff', life: cardTerrain('cb_rime_floe',lv).life }); if(floe)surf(ctx,shapePoint(floe,.35),w*.5,'ice',floe.life0); fx(ctx, 'ice', pt.clone().setY(pt.y + 0.4), { count: 10 }); sfx(ctx, 'freeze', pt); return true; } });
spell('rime', 'shape', ['ice', 'earth'], { id: 'cb_icicle_rungs', label: 'Icicle Rungs', color: 0x9fe8ff, glyph: '=', mana: 18, cooldown: 2, description: 'Shoots a ladder of icicle pegs up the wall at the crosshair (3 rungs +1 a level, 10 s). On open ground: a stair of ice steps.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 14); const n = 2 + lv; const nrm = aim?.normal; const wall = nrm && Math.abs(nrm.y) < 0.5;
    if (wall) { const out = V(nrm.x, 0, nrm.z).normalize(); const yaw = Math.atan2(-out.x, -out.z); for (let i = 0; i < n; i++) shape(ctx, pt.clone().addScaledVector(out, 0.35).setY(pt.y - 0.4 + i * 1.3), { shape: 'peg', w: 0.9, d: 0.7, h: 0.25, color: '#bfeaff', life: cardTerrain('cb_icicle_rungs',lv).life, yaw }); }
    else { const f = _a.subVectors(pt, p.pos).setY(0); const d = f.lengthSq() > 0.01 ? f.normalize().clone() : fwdP(p); for (let i = 0; i < n; i++) shape(ctx, pt.clone().addScaledVector(d, i * 1.2), { shape: 'pillar', w: 1.2, d: 1.2, h: 0.6 + i * 0.6, color: '#bfeaff', life: cardTerrain('cb_icicle_rungs',lv).life }); }
    sfx(ctx, 'freeze', pt, { pitch: 1.4 }); return true; } });
spell('rime', 'zone', ['ice'], { id: 'cb_glaze', label: 'Glaze', color: 0xdff8ff, glyph: 'z', mana: 16, cooldown: 2.5, description: 'Glazes the ground at the crosshair into an ice sheet (8 s): fast slides for you, foes skid and slip; wet foes freeze.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 18); surf(ctx, pt, 2.4 + lv * 0.5, 'ice', 8); for (const f of foesNear(ctx, pt, 2.4 + lv * 0.5)) stE(ctx, f, 'chilled', 3); fx(ctx, 'ice', pt.clone().setY(pt.y + 0.2), { count: 14 }); sfx(ctx, 'freeze', pt, { pitch: 0.9 }); return true; } });
spell('rime', 'ward', ['ice'], { id: 'cb_snow_globe', label: 'Snow Globe', color: 0xe6f8ff, glyph: 'O', mana: 22, cooldown: 8, description: 'A snow globe around you for 4 s (+1 a level): shots that touch it freeze and drop; foes that touch it get chilled.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const m = glowBall(1.6, 0xe6f8ff); m.material.opacity = 0.25; m.material.depthWrite = false;
    vis(ctx, S, m, 3 + lv, (o, k) => { o.position.set(p.pos.x, p.pos.y + 1, p.pos.z); o.material.opacity = k > 0.8 ? 0.25 * Math.abs(Math.sin(k * 60)) : 0.25;
      for (const pr of ctx.projectiles || []) { if (!pr || pr.alive === false || pr.owner === p || pr.fromPlayer) continue; if (pr.pos.distanceTo(o.position) < 1.9) { fx(ctx, 'ice', pr.pos.clone(), { count: 6 }); try { pr.destroy?.() ?? (pr.alive = false); } catch (err) {} } }
      for (const f of foesNear(ctx, p.pos, 1.9)) if (!f._es?.chill) stE(ctx, f, 'chilled', 2.5); }, 'cbGlobe'); sfx(ctx, 'freeze', p.pos, { pitch: 1.6 }); return true; } });
spell('rime', 'charm', ['ice'], { id: 'cb_cold_snap', label: 'Cold Snap', color: 0x7fd8ff, glyph: '*', mana: 24, cooldown: 5, description: 'Every chilled or wet foe near you freezes solid at once; the rest are chilled. Puddles turn to ice.',
  cast(p, ctx, aim, lv) { const r = 8 + lv * 2; let n = 0; for (const f of foesNear(ctx, p.pos, r)) { const cold = f._es?.chill > 0 || f._es?.wet > 0; stE(ctx, f, cold ? 'frozen' : 'chilled', cold ? 5 : 3); n++; } areaEl(ctx, p.pos, r, 'ice', { from: p }); fx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 0.3), { size: r, color: 0x9fe8ff }); sfx(ctx, 'freeze', p.pos, { pitch: 0.7 }); return true; } });
spell('rime', 'bolt', ['ice', 'earth'], { id: 'cb_hailstone', label: 'Hailstone', color: 0xbfeaff, glyph: 'o', mana: 18, cooldown: 1, description: 'Lobs a heavy hailstone on an arc: a blunt hit that chills, shatters brittle foes and breaks ice armour.',
  cast(p, ctx, aim, lv) { const d = dirOf(ctx, p, aim); face(p, d); const e = shoot(ctx, p, 'cb_hailstone', d, { damageMul: 1 + (lv - 1) * 0.3 }); if (!e) return false; e.level = lv; sfx(ctx, 'throw', p.pos, { pitch: 0.8 }); return true; } });
// ---------------------------------------------------------------- Tempest
spell('tempest', 'zone', ['wind'], { id: 'cb_tempest_updraft', label: 'Tempest Updraft', color: 0xc8fff0, glyph: '|', mana: 14, cooldown: 2, description: 'A column of wind at the crosshair for 6 s: lifts you, props and light foes. Glide through it to climb.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 18); surf(ctx, pt, 1.6 + lv * 0.3, 'updraft', 6); for (const f of foesNear(ctx, pt, 1.8)) stE(ctx, f, 'lofted', 2); fx(ctx, 'ring', pt.clone().setY(pt.y + 0.5), { size: 1.8, color: 0xc8fff0 }); sfx(ctx, 'whoosh', pt); return true; } });
spell('tempest', 'move', ['shock'], { id: 'cb_lightning_rail', label: 'Lightning Rail', color: 0xfff06a, glyph: '>', mana: 18, cooldown: 2.5, description: 'Ride a bolt toward the crosshair (8 m, +2 a level), stunning and zapping every foe on the line.',
  cast(p, ctx, aim, lv) { const from = p.pos.clone(); let to = spot(ctx, p, aim, 8 + lv * 2, 8 + lv * 2); const d = _a.subVectors(to, from); if (d.length() > 8 + lv * 2) to = from.clone().addScaledVector(d.normalize(), 8 + lv * 2); const end = spellTeleport(ctx, p, to, { color: 0xfff06a }); if (!end) return false;
    const seg = _b.subVectors(end, from); const L = seg.length() || 1; seg.normalize(); for (const f of foesNear(ctx, from.clone().addScaledVector(seg, L / 2), L / 2 + 1.5)) { const rel = _a.subVectors(f.pos, from); const t = Math.max(0, Math.min(L, rel.dot(seg))); if (rel.addScaledVector(seg, -t).setY(0).length() < 1.6) { hitE(ctx, p, f, { kind: 'shock', damage: 1, element: 'shock' }); stE(ctx, f, 'stunned', 1.2); } }
    for (let i = 0; i <= 6; i++) fx(ctx, 'shock', from.clone().lerp(end, i / 6).setY(from.y + 1), { count: 3 }); sfx(ctx, 'zap', end); return true; } });
spell('tempest', 'charm', ['shock', 'gravity'], { id: 'cb_static_cling', label: 'Static Cling', color: 0xffe14a, glyph: '@', mana: 20, cooldown: 4, description: 'Charges a foe: every foe within 6 m is yanked into a clump against it and stunned. Great before a sweep or a blast.',
  cast(p, ctx, aim, lv) { const t = targetOf(ctx, p, aim, 18); if (!t) { toast(ctx, 'No target in reach'); return false; } const c = t.pos; let n = 0; for (const f of foesNear(ctx, c, 6 + lv, t)) { const d = V(c.x - f.pos.x, 0, c.z - f.pos.z); const L = d.length(); if (L < 0.8) continue; d.normalize(); if (f.body?.vel) { f.body.vel.x += d.x * Math.min(14, L * 3); f.body.vel.z += d.z * Math.min(14, L * 3); f.body.vel.y += 3; } stE(ctx, f, 'stunned', 1.2); fx(ctx, 'shock', centerE(f), { count: 5 }); n++; } stE(ctx, t, 'stunned', 1.5); fx(ctx, 'ring', centerE(t), { size: 1.2, color: 0xffe14a }); sfx(ctx, 'zap', c, { pitch: 1.4 }); return true; } });
spell('tempest', 'zone', ['shock', 'water'], { id: 'cb_thunderhead', label: 'Thunderhead', color: 0x8a8aa8, glyph: 'T', mana: 26, cooldown: 6, description: 'A storm cloud over the crosshair for 6 s: strikes a foe under it every second (stun + 1), charges puddles below.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const pt = spot(ctx, p, aim, 20); const cloud = new THREE.Group(); for (let i = 0; i < 5; i++) { const b = glowBall(0.7 + (i % 2) * 0.3, 0x6a6a88); b.material.opacity = 0.8; b.position.set((i - 2) * 0.6, Math.sin(i) * 0.2, (i % 2) * 0.4); cloud.add(b); }
    cloud.position.set(pt.x, pt.y + 5, pt.z); surf(ctx, pt, 2.4, 'puddle', 6);
    vis(ctx, S, cloud, 5 + lv, (o, k, dt, e) => { o.rotation.y += dt * 0.4; if ((e.data.z = (e.data.z ?? 0.4) - dt) > 0) return; e.data.z = Math.max(0.5, 1 - lv * 0.15); const fs = foesNear(ctx, pt, 3.2); const f = fs[Math.floor(Math.random() * fs.length)]; const at2 = f ? f.pos.clone() : pt.clone().add(V((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)); for (let i = 0; i < 5; i++) fx(ctx, 'shock', at2.clone().setY(at2.y + 5 - i), { count: 2 }); areaEl(ctx, at2, 1, 'shock', { from: p }); if (f) { hitE(ctx, p, f, { kind: 'shock', damage: 1, element: 'shock' }); stE(ctx, f, 'stunned', 1); } sfx(ctx, 'zap', at2, { pitch: 0.6 }); }); return true; } });
spell('tempest', 'move', ['wind', 'shock'], { id: 'cb_slipstream', label: 'Slipstream', color: 0xb8f8ff, glyph: '>', mana: 16, cooldown: 6, description: 'Ride the wind for 5 s (+1 a level): run 60% faster, and the air under you holds you up longer when you jump.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); p._cbSpeedN = Math.max(p._cbSpeedN || 0, 2); p._cbSpeedT = Math.max(p._cbSpeedT || 0, (ctx.time || 0) + 4 + lv);
    S?.effect({ dur: 4 + lv, tag: 'cbSlip', step(dt) { if (!p.grounded && p.vel.y < -3) p.vel.y += 18 * dt; if (Math.random() < 0.3) fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 0.5), { count: 1, color: 0xb8f8ff }); } }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.4 }); return true; } });
spell('tempest', 'bolt', ['shock'], { id: 'cb_ball_lightning', label: 'Ball Lightning', color: 0xfff06a, glyph: 'o', mana: 24, cooldown: 3, description: 'A slow ball of lightning drifts to the crosshair, zapping every foe within 2.5 m twice a second.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const d = dirOf(ctx, p, aim); face(p, d); const b = shoot(ctx, p, 'cb_ball_lightning', d); if (!b) return false; b.level = lv;
    S?.effect({ dur: 4, step(dt, k, e) { if (b.alive === false || b.dead) { e.t = e.dur; return; } if ((e.data.z = (e.data.z ?? 0) - dt) > 0) return; e.data.z = 0.5; for (const f of foesNear(ctx, b.pos, 2.5 + lv * 0.3)) { hitE(ctx, p, f, { kind: 'shock', damage: 0.5, element: 'shock' }); fx(ctx, 'shock', centerE(f), { count: 3 }); } areaEl(ctx, b.pos, 1.2, 'shock', { from: p }); } }); sfx(ctx, 'zap', p.pos); return true; } });
// ---------------------------------------------------------------- Tide
spell('tide', 'move', ['water'], { id: 'cb_hover_bead', label: 'Hover Bead', color: 0x8fdcff, glyph: 'o', mana: 12, cooldown: 4, description: 'Wraps you in a water bead: you float gently for 3 s (+1 a level), drifting where you steer. Jump to pop it.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const m = glowBall(1, 0x8fdcff); m.material.opacity = 0.3; m.material.depthWrite = false; if (p.grounded) p.vel.y = 5; p.grounded = false; let jumped = false;
    vis(ctx, S, m, 2 + lv, (o, k, dt, e) => { o.position.set(p.pos.x, p.pos.y + 0.9, p.pos.z); if (p.grounded && e.t > 0.3) { e.t = e.dur; return; } if (p.vel.y < -0.6) p.vel.y = -0.6; if (p.vel.y > 2 && e.t > 0.3 && !jumped) { jumped = true; e.t = e.dur; fx(ctx, 'splash', o.position.clone(), { count: 10 }); } }, 'cbHover'); sfx(ctx, 'bubble', p.pos); return true; } });
spell('tide', 'bolt', ['water', 'wind'], { id: 'cb_riptide', label: 'Riptide', color: 0x4fb4ff, glyph: ')', mana: 18, cooldown: 2, description: 'A wave rolls out toward the crosshair: shoves and soaks every foe in an 8 m lane and leaves puddles.',
  cast(p, ctx, aim, lv) { const d = dirOf(ctx, p, aim).setY(0); if (d.lengthSq() < 1e-4) d.copy(fwdP(p)); d.normalize(); face(p, d); const L = 8 + lv * 2;
    for (const f of foesNear(ctx, p.pos.clone().addScaledVector(d, L / 2), L / 2 + 1.5)) { const rel = _a.subVectors(f.pos, p.pos); const t = rel.dot(d); if (t < 0 || t > L) continue; if (rel.addScaledVector(d, -t).setY(0).length() > 1.8) continue; if (f.body?.vel) { f.body.vel.x += d.x * 12; f.body.vel.z += d.z * 12; f.body.vel.y += 2; } if ('knockT' in f) f.knockT = 0.4; stE(ctx, f, 'wet', 6); hitE(ctx, p, f, { kind: 'water', damage: 0.5, element: 'water', knock: 0 }); }
    for (let i = 1; i <= 3; i++) { const at2 = p.pos.clone().addScaledVector(d, i * L / 3.2); surf(ctx, at2, 1.2, 'puddle', 6); fx(ctx, 'splash', at2.clone().setY(at2.y + 0.3), { count: 10 }); } sfx(ctx, 'splash', p.pos); return true; } });
spell('tide', 'charm', ['water', 'gravity'], { id: 'cb_bubble_lift', label: 'Bubble Lift', color: 0x9fe8ff, glyph: 'O', mana: 18, cooldown: 3, description: 'Traps a foe in a floating bubble for 3 s (+1 a level): it rises helplessly and drops when the bubble pops.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const t = targetOf(ctx, p, aim, 18); if (!t) { toast(ctx, 'No target in reach'); return false; } const m = glowBall((t.radius || 0.6) * 1.8, 0x9fe8ff); m.material.opacity = 0.3; m.material.depthWrite = false; stE(ctx, t, 'wet', 6);
    vis(ctx, S, m, 2 + lv, (o, k) => { if (t.dead || t.alive === false) return; if (t.body?.vel) { t.body.vel.set(0, k < 0.4 ? 2 : 0.05, 0); t.body.grounded = false; } if ('stopT' in t) t.stopT = Math.max(t.stopT || 0, 0.15); o.position.copy(centerE(t)); }, null); sfx(ctx, 'bubble', t.pos); return true; } });
spell('tide', 'zone', ['water'], { id: 'cb_tidepool', label: 'Tidepool', color: 0x4fc3ff, glyph: 'u', mana: 14, cooldown: 2, description: 'A deep puddle at the crosshair (10 s): soaks whatever stands in it. Add ice for a rink, shock for a trap, fire for steam.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 18); surf(ctx, pt, 2.2 + lv * 0.5, 'puddle', 10); for (const f of foesNear(ctx, pt, 2.4 + lv * 0.5)) stE(ctx, f, 'wet', 8); fx(ctx, 'splash', pt.clone().setY(pt.y + 0.2), { count: 16 }); sfx(ctx, 'splash', pt); return true; } });
spell('tide', 'shape', ['water', 'gravity'], { id: 'cb_spout', label: 'Spout', color: 0x6fd0ff, glyph: '!', mana: 16, cooldown: 2.5, description: 'A water spout at the crosshair: stand on its cap and it carries you up (8 s). Foes on it are thrown off and soaked.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 14); shape(ctx, pt, { shape: 'disc', w: 1.8, d: 1.8, h: 0.4, color: '#6fd0ff', life: cardTerrain('cb_spout',lv).life, rise: 2 + lv * 0.6 }); for (const f of foesNear(ctx, pt, 1.6)) { stE(ctx, f, 'wet', 6); stE(ctx, f, 'lofted', 1.5); } fx(ctx, 'splash', pt.clone().setY(pt.y + 0.5), { count: 16 }); sfx(ctx, 'splash', pt, { pitch: 0.7 }); return true; } });
spell('tide', 'ward', ['water', 'light'], { id: 'cb_brine_mirror', label: 'Brine Mirror', color: 0xa8e8ff, glyph: '|', mana: 20, cooldown: 7, description: 'A sheet of water in front of you for 4 s: enemy shots that hit it bounce back at their owner.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2), new THREE.MeshBasicMaterial({ color: 0xa8e8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    vis(ctx, S, m, 3 + lv, (o) => { const f = fwdP(p); o.position.set(p.pos.x + f.x * 1.1, p.pos.y + 1.1, p.pos.z + f.z * 1.1); o.rotation.y = p.yaw;
      for (const pr of ctx.projectiles || []) { if (!pr || pr.alive === false || pr.owner === p || pr.fromPlayer || pr._cbRefl) continue; if (pr.pos.distanceTo(o.position) < 1.4 && pr.body?.vel) { pr.body.vel.multiplyScalar(-1.2); pr.owner = p; pr.fromPlayer = true; pr._cbRefl = true; fx(ctx, 'splash', pr.pos.clone(), { count: 6 }); sfx(ctx, 'parry', pr.pos); } } }, 'cbMirror'); sfx(ctx, 'splash', p.pos, { pitch: 1.5 }); return true; } });
// ---------------------------------------------------------------- Grove
spell('grove', 'shape', ['nature', 'earth'], { id: 'cb_beanstalk', label: 'Beanstalk', color: 0x5fbf3a, glyph: '|', mana: 18, cooldown: 2, description: 'A climbable beanstalk sprouts at the crosshair (6 m, +2 a level; 12 s, twice as long with Grove resonance).',
  cast(p,ctx,aim,lv){
    const pt=spot(ctx,p,aim,14),h=4+lv*2,{life}=cardTerrain('cb_beanstalk',lv);
    const stalk=shape(ctx,pt,{shape:'pole',w:2.4,h,color:'#5fbf3a',life});
    if(!stalk)return false;
    const cap=shape(ctx,shapePoint(stalk,h),{shape:'flower',w:1.6,h:.5,color:'#9fe86b',life});
    if(cap){cap.stalk=stalk;orientTerrain(cap,stalk)}
    fx(ctx,'leaf',shapePoint(stalk,1),{count:14});sfx(ctx,'water_plant',pt);return true;
  } });
spell('grove', 'shape', ['nature', 'water'], { id: 'cb_lilypad_hop', label: 'Lilypad Hop', color: 0x7dbb4a, glyph: 'o', mana: 14, cooldown: 1.5, description: 'Three lilypads from the crosshair back toward you: stepping stones over water or gaps (8 s).',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 14); const back = _a.subVectors(p.pos, pt).setY(0); const L = back.length(); back.normalize(); const n = 3 + (lv >= 3 ? 1 : 0); const yaw = Math.atan2(back.x, back.z);
    for (let i = 0; i < n; i++) { const at2 = pt.clone().addScaledVector(back, (L / (n + 0.5)) * i); at2.y = pt.y + (p.pos.y - pt.y) * (i / n); shape(ctx, at2, { shape: 'disc', w: 1.6, d: 1.6, h: 0.2, color: '#6abf3a', life: cardTerrain('cb_lilypad_hop',lv).life, yaw }); } fx(ctx, 'leaf', pt.clone().setY(pt.y + 0.4), { count: 10 }); sfx(ctx, 'water_plant', pt, { pitch: 1.3 }); return true; } });
spell('grove', 'shape', ['nature', 'earth'], { id: 'cb_bramble_fence', label: 'Bramble Fence', color: 0x3f7a2a, glyph: '#', mana: 18, cooldown: 3, description: 'A thorny hedge across your path at the crosshair (10 s): blocks foes, hurts what walks through the bramble at its feet.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 14); const d = _a.subVectors(pt, p.pos).setY(0); const yaw = d.lengthSq() > 0.01 ? Math.atan2(d.x, d.z) : p.yaw; const side = V(Math.cos(yaw), 0, -Math.sin(yaw)); const w = 3 + lv;
    const fence=shape(ctx, pt, { shape: 'disc', w, d: 0.5, h: 1.1, color: '#3f7a2a', life: cardTerrain('cb_bramble_fence',lv).life, yaw: yaw }); for (const s of [-1, 0, 1]) surf(ctx, pt.clone().addScaledVector(side, s * w * 0.35), 0.9, 'bramble', fence?.life0||10); fx(ctx, 'leaf', pt.clone().setY(pt.y + 0.8), { count: 14 }); sfx(ctx, 'water_plant', pt, { pitch: 0.8 }); return true; } });
spell('grove', 'shape', ['nature', 'gravity'], { id: 'cb_springcap', label: 'Springcap', color: 0xff6a6a, glyph: '^', mana: 12, cooldown: 1.5, description: 'A bouncy mushroom cap at the crosshair: land on it for a big bounce (12 s). Foes that step on it get launched.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 14); shape(ctx, pt, { shape: 'flower', w: 1.6 + lv * 0.2, h: 0.7, color: '#ff6a6a', life: cardTerrain('cb_springcap',lv).life }); for (const f of foesNear(ctx, pt, 1.2)) stE(ctx, f, 'lofted', 2); fx(ctx, 'leaf', pt.clone().setY(pt.y + 0.4), { count: 8 }); sfx(ctx, 'water_plant', pt, { pitch: 1.6 }); return true; } });
spell('grove', 'move', ['earth', 'blink'], { id: 'cb_burrow', label: 'Burrow', color: 0x8a6a3a, glyph: 'v', mana: 16, cooldown: 3, description: 'Dive into the ground and pop up at the crosshair (10 m, +2 a level): mud where you went in, foes at the exit are rooted.',
  cast(p, ctx, aim, lv) { if (!p.grounded) { toast(ctx, 'Burrow needs ground under you'); return false; } const from = p.pos.clone(); const to = spot(ctx, p, aim, 10 + lv * 2, 6); const end = spellTeleport(ctx, p, to, { color: 0x8a6a3a }); if (!end) return false;
    surf(ctx, from, 1.3, 'mud', 6); fx(ctx, 'debris', end.clone().setY(end.y + 0.3), { count: 14, color: 0x8a6a3a }); for (const f of foesNear(ctx, end, 3)) stE(ctx, f, 'rooted', 2 + lv * 0.5); sfx(ctx, 'dig', end); return true; } });
spell('grove', 'charm', ['nature'], { id: 'cb_pollen_puff', label: 'Pollen Puff', color: 0xffe36b, glyph: '*', mana: 16, cooldown: 3, description: 'A cloud of sleepy pollen at the crosshair: foes inside doze off for 2.5 s; you breathe it in for a small heal.',
  cast(p, ctx, aim, lv) { const pt = spot(ctx, p, aim, 16); const r = 2.5 + lv * 0.4; for (const f of foesNear(ctx, pt, r)) { stE(ctx, f, 'stunned', 2.5); if ('stopT' in f) f.stopT = Math.max(f.stopT || 0, 2 + lv * 0.5); fx(ctx, 'star', centerE(f).setY(f.pos.y + (f.height || 1) + 0.3), { count: 3, color: 0xffe36b }); }
    if (p.pos.distanceTo(pt) < r) { try { ctx.game?.heal?.(1); } catch (e) {} } for (let i = 0; i < 3; i++) fx(ctx, 'leaf', pt.clone().add(V((Math.random() - 0.5) * r, 0.6 + Math.random(), (Math.random() - 0.5) * r)), { count: 5, color: 0xffe36b }); sfx(ctx, 'pop', pt); return true; } });
// ---------------------------------------------------------------- Dawn
spell('dawn', 'summon', ['light'], { id: 'cb_lantern_wisp', label: 'Lantern Wisp', color: 0xfff2a8, glyph: '*', mana: 20, cooldown: 10, description: 'A lantern wisp circles you for 12 s: lights the dark, reveals shades and dazzles + nips the nearest foe every 1.5 s.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const g = new THREE.Group(); g.add(glowBall(0.22, 0xfff2a8)); const halo = glowBall(0.4, 0xfff2a8); halo.material.opacity = 0.25; halo.material.depthWrite = false; g.add(halo); try { const l = new THREE.PointLight(0xfff2a8, 1.2, 7); g.add(l); } catch (e) {}
    vis(ctx, S, g, 10 + lv * 2, (o, k, dt, e) => { e.data.a = (e.data.a || 0) + dt * 2; o.position.set(p.pos.x + Math.cos(e.data.a) * 1.3, p.pos.y + 2 + Math.sin(e.data.a * 2) * 0.2, p.pos.z + Math.sin(e.data.a) * 1.3); if ((e.data.z = (e.data.z ?? 1) - dt) > 0) return; e.data.z = 1.5;
      let best = null, bd = 64; for (const f of foesNear(ctx, p.pos, 8)) { const dd = f.pos.distanceToSquared(p.pos); if (dd < bd) { bd = dd; best = f; } } if (best) { stE(ctx, best, 'dazzled', 2); hitE(ctx, p, best, { kind: 'magic', damage: 0.5, element: 'light', knock: 0 }); fx(ctx, 'sparkle', centerE(best), { count: 6, color: 0xfff2a8 }); } surf(ctx, p.pos.clone(), 1.5, 'glow', 1.6); }, 'cbWisp'); sfx(ctx, 'gem_ring', p.pos); return true; } });
spell('dawn', 'bolt', ['light'], { id: 'cb_prism', label: 'Prism', color: 0xffffff, glyph: '^', mana: 18, cooldown: 1.2, description: 'A ray of light at the crosshair that splits into three on impact. Dazzles; Lv3 splits into five.',
  cast(p, ctx, aim, lv) { const d = dirOf(ctx, p, aim); face(p, d); const e = shoot(ctx, p, 'cb_prism_ray', d, { flags: { _cbSplit: lv >= 3 ? 5 : 3 } }); if (!e) return false; e.level = lv; sfx(ctx, 'gem_ring', p.pos, { pitch: 1.5 }); return true; } });
spell('dawn', 'ward', ['heal', 'light'], { id: 'cb_second_chance', label: 'Second Chance', color: 0xfff6c8, glyph: '+', mana: 30, cooldown: 20, description: 'For 20 s (+10 a level), the hit that would knock out your last heart is turned away instead.',
  cast(p, ctx, aim, lv) { p._cbSecondChance = (ctx.time || 0) + 10 + lv * 10; fx(ctx, 'star', p.pos.clone().setY(p.pos.y + 1.2), { count: 12, color: 0xfff6c8 }); sfx(ctx, 'bell', p.pos, { pitch: 1.3 }); toast(ctx, 'Second Chance ready'); return true; } });
spell('dawn', 'move', ['light', 'blink'], { id: 'cb_halo_step', label: 'Halo Step', color: 0xfff2a8, glyph: '>', mana: 14, cooldown: 2, description: 'Step through light to the crosshair (6 m, +2 a level), leaving a glow pool; the next hit you take is absorbed.',
  cast(p, ctx, aim, lv) { const from = p.pos.clone(); let to = spot(ctx, p, aim, 6 + lv * 2, 6); const d = _a.subVectors(to, from); if (d.length() > 6 + lv * 2) to = from.clone().addScaledVector(d.normalize(), 6 + lv * 2); const end = spellTeleport(ctx, p, to, { color: 0xfff2a8 }); if (!end) return false; surf(ctx, from, 1.4, 'glow', 5); p._cbHalo = Math.max(p._cbHalo || 0, 1); sfx(ctx, 'gem_ring', end, { pitch: 1.8 }); return true; } });
spell('dawn', 'charm', ['light'], { id: 'cb_radiant_brand', label: 'Radiant Brand', color: 0xffe68a, glyph: '!', mana: 16, cooldown: 3, description: 'Brands a foe with light: revealed, dazzled, and your next hit on it does double (the mark).',
  cast(p, ctx, aim, lv) { const t = targetOf(ctx, p, aim, 20); if (!t) { toast(ctx, 'No target in reach'); return false; } t._cbMarked = true; t._cbRevealed = 6; stE(ctx, t, 'dazzled', 2 + lv); if (lv >= 2) ctx.elements?.clearStatus?.(t, 'hexed'); fx(ctx, 'sparkle', centerE(t).setY(t.pos.y + (t.height || 1) + 0.3), { count: 12, color: 0xffe68a }); sfx(ctx, 'bell', t.pos, { pitch: 1.7 }); return true; } });
spell('dawn', 'zone', ['light', 'heal'], { id: 'cb_daybreak', label: 'Daybreak', color: 0xfff6c8, glyph: 'O', mana: 32, cooldown: 12, description: 'Dawn breaks at the crosshair: a big glow pool (8 s) that dazzles foes, dispels shade and heals you a heart if you stand in it.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const pt = spot(ctx, p, aim, 18); const r = 4 + lv; for (const sfc of ctx.elements?.surfaces?.() || []) if (sfc.kind === 'shade' && sfc.pos.distanceTo(pt) < r + sfc.r) ctx.elements.react(sfc, 'light'); surf(ctx, pt, r, 'glow', 8); for (const f of foesNear(ctx, pt, r)) stE(ctx, f, 'dazzled', 3);
    S?.effect({ dur: 8, data: { h: 0 }, step(dt, k, e) { if (e.data.h || p.pos.distanceTo(pt) > r) return; e.data.h = 1; try { ctx.game?.heal?.(1); } catch (err) {} fx(ctx, 'star', p.pos.clone().setY(p.pos.y + 1), { count: 8, color: 0xfff6c8 }); } }); fx(ctx, 'ring', pt.clone().setY(pt.y + 0.3), { size: r, color: 0xfff6c8 }); sfx(ctx, 'bell', pt); return true; } });
// ---------------------------------------------------------------- Dusk
spell('dusk', 'move', ['shadow', 'blink'], { id: 'cb_shade_door', label: 'Shade Door', color: 0x6a3aa8, glyph: 'D', mana: 16, cooldown: 1, description: 'Step through a shadow door to the crosshair (12 m); cast again within 6 s to step back through it for free.',
  cast(p, ctx, aim, lv, x) {
    const S = SPS(ctx, x), back = S?._cbDoor;
    if (back && back.t > (ctx.time || 0)) {
      const glow = () => fx(ctx, 'magic', p.pos.clone().setY(p.pos.y + (p.scale || 1)), { count: 14, color: 0x6a3aa8 });
      if (!returnTo(p, back, { leaving: glow })) return false;
      back.effect.t = back.effect.dur; S._cbDoor = null;
      glow(); sfx(ctx, 'warp', p.pos, { pitch: 1.4 }); return true;
    }
    const from = p.pos.clone(), mark = { ...remember(p), t: (ctx.time || 0) + 6 };
    const end = spellTeleport(ctx, p, spot(ctx, p, aim, 12 + lv * 2, 8), { color: 0x6a3aa8 });
    if (!end) return false;
    surf(ctx, from, 1.1, 'shade', 6);
    if (S) {
      S._cbDoor = mark;
      mark.effect = S.effect({ dur: 6, tag: 'cbDoor', end() { if (S._cbDoor === mark) S._cbDoor = null; } });
    }
    sfx(ctx, 'warp', end, { pitch: 0.8 }); return true;
  } });
spell('dusk', 'charm', ['shadow', 'gravity'], { id: 'cb_puppet_string', label: 'Puppet String', color: 0xb08ae0, glyph: '%', mana: 22, cooldown: 4, description: 'Tugs a foe into the nearest other foe: both crash together, take a hit and are stunned.',
  cast(p, ctx, aim, lv) { const t = targetOf(ctx, p, aim, 18); if (!t) { toast(ctx, 'No target in reach'); return false; } let o = null, bd = 100; for (const f of foesNear(ctx, t.pos, 10, t)) { const dd = f.pos.distanceToSquared(t.pos); if (dd < bd) { bd = dd; o = f; } }
    if (!o) { if (t.body?.vel) { t.body.vel.y += 8; } stE(ctx, t, 'stunned', 1); fx(ctx, 'magic', centerE(t), { count: 8, color: 0xb08ae0 }); return true; }
    const d = V(o.pos.x - t.pos.x, 0, o.pos.z - t.pos.z).normalize(); if (t.body?.vel) { t.body.vel.x = d.x * 16; t.body.vel.z = d.z * 16; t.body.vel.y = 3; } if ('knockT' in t) t.knockT = 0.5; for (const f of [t, o]) { hitE(ctx, p, f, { kind: 'blunt', damage: 1 + (lv >= 3 ? 1 : 0), element: 'shadow' }); stE(ctx, f, 'stunned', 1.2 + lv * 0.2); } fx(ctx, 'magic', centerE(o), { count: 12, color: 0xb08ae0 }); sfx(ctx, 'whoosh', t.pos, { pitch: 0.7 }); return true; } });
spell('dusk', 'bolt', ['shadow', 'gravity'], { id: 'cb_umbral_hand', label: 'Umbral Hand', color: 0x6a3aa8, glyph: 'h', mana: 14, cooldown: 1.2, description: 'A shadow hand grabs what it hits at the crosshair and yanks it to you (foes are stunned on arrival).',
  cast(p, ctx, aim, lv) { const d = dirOf(ctx, p, aim); face(p, d); const e = shoot(ctx, p, 'cb_umbral_hand', d); if (!e) return false; e.level = lv;
    e._cbImpact = (pr, info) => { const t = info?.entity; if (!t || t === p || !t.body?.vel || t.heavy || t.isBoss) return; const v = V(p.pos.x - t.pos.x, 0, p.pos.z - t.pos.z); const L = v.length(); if (L < 1.5) return; v.normalize(); t.body.vel.x = v.x * Math.min(18, L * 2.4); t.body.vel.z = v.z * Math.min(18, L * 2.4); t.body.vel.y = 4; if ('knockT' in t) t.knockT = 0.5; if (isFoeE(t)) stE(ctx, t, 'stunned', 1 + lv * 0.3); };
    sfx(ctx, 'whoosh', p.pos, { pitch: 0.6 }); return true; } });
spell('dusk', 'trick', ['shadow', 'time'], { id: 'cb_pocket', label: 'Pocket', color: 0x8a5ac8, glyph: 'P', mana: 12, cooldown: 0.5, description: 'Pockets your momentum: you stop dead in the air. Cast again (free, within 8 s) to spend it all at once toward the crosshair, 25% stronger.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const k = S?._cbPocket; if (k && k.t > (ctx.time || 0)) { S._cbPocket = null; const d = dirOf(ctx, p, aim); const sp = Math.max(10, k.v.length()) * (1.15 + lv * 0.1); p.vel.copy(d.multiplyScalar(sp)); p.grounded = false; S.addMana?.(12); fx(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 12, color: 0x8a5ac8 }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.2 }); return true; }
    if (S) S._cbPocket = { v: p.vel.clone(), t: (ctx.time || 0) + 8 }; p.vel.set(0, 0, 0); S?.effect({ dur: 0.35, step() { if (p.vel.y < 0) p.vel.y = 0; } }); fx(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 8, color: 0x8a5ac8 }); sfx(ctx, 'pop', p.pos); return true; } });
spell('dusk', 'ward', ['shadow'], { id: 'cb_gloomcloak', label: 'Gloomcloak', color: 0x3a2a5a, glyph: 'c', mana: 20, cooldown: 12, description: 'Wrap yourself in gloom for 5 s (+1 a level): foes lose track of you and sentries look right past. Attacking ends it.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); if(!S)return false;
    // Replacing the tagged effect first lets it restore the real target provider.
    let release,off;
    const eff = S.effect({ dur: 4 + lv, tag: 'cbGloom', step() { if (Math.random() < 0.3) fx(ctx, 'smoke', p.pos.clone().setY(p.pos.y + 0.6), { count: 1, color: 0x3a2a5a }); try { p.model?.setOpacity?.(0.4); } catch (e) {} }, end() { release(); try { off?.(); } catch (e) {} try { p.model?.setOpacity?.(1); } catch (e) {} } });
    release=targetLayer(ctx,e=>e?.isEnemy&&!e.isPal?null:undefined);
    off=ctx.events?.on?.('weaponSwing',()=>{eff.t=eff.dur});
    fx(ctx, 'smoke', p.pos.clone().setY(p.pos.y + 1), { count: 14, color: 0x3a2a5a }); sfx(ctx, 'whoosh', p.pos, { pitch: 0.5 }); return true; } });
spell('dusk', 'trick', ['shadow', 'blink'], { id: 'cb_trade', label: 'Trade', color: 0x9a6ad8, glyph: 'x', mana: 18, cooldown: 2, description: 'Swap places with the foe or prop at the crosshair. Foes are dizzy (stunned 1 s) after the swap.',
  cast(p, ctx, aim, lv) { let t = aim?.entity && aim.entity !== p && aim.entity.pos && !aim.entity.isProjectile && (aim.entity.isActor || aim.entity.isProp) ? aim.entity : targetOf(ctx, p, aim, 20); if (!t || t.isBoss || t.heavy) { toast(ctx, 'Nothing to swap with'); return false; }
    const swap = tradePlaces(ctx, p, t, 20);
    if (!swap) return false;
    fx(ctx, 'magic', swap.a.clone().setY(swap.a.y + (p.scale || 1)), { count: 10, color: 0x9a6ad8 });
    fx(ctx, 'magic', swap.b.clone().addScaledVector(swap.axis,p.scale || 1), { count: 10, color: 0x9a6ad8 });
    if (isFoeE(t)) stE(ctx, t, 'stunned', 1 + lv * 0.3);
    sfx(ctx, 'warp', swap.b); return true; } });
// ---------------------------------------------------------------- Clockwork
spell('clockwork', 'trick', ['time'], { id: 'cb_rewind_mark', label: 'Rewind Mark', color: 0xe0c070, glyph: '@', mana: 10, cooldown: 0.5, description: 'Drops a clock mark where you stand. Cast again within 10 s (free) to snap back to it, facing the same way.',
  cast(p, ctx, aim, lv, x) {
    const S = SPS(ctx, x), m = S?._cbMark;
    if (m && m.t > (ctx.time || 0)) {
      if (!returnTo(p, m, { leaving: () => fx(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 12, color: 0xe0c070 }) })) return false;
      m.effect.t = m.effect.dur; m.obj.parent?.remove(m.obj); S._cbMark = null;
      sfx(ctx, 'warp', p.pos, { pitch: 1.4 }); return true;
    }
    if (!S) return false;
    const obj = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: 0xe0c070, transparent: true, opacity: 0.8, depthWrite: false }));
    const mark = S._cbMark = { ...remember(p), t: (ctx.time || 0) + 10, obj };
    obj.position.set(0, .05, 0).applyQuaternion(mark.q).add(mark.pos);
    obj.quaternion.copy(mark.q); obj.scale.setScalar(.9); sceneOf(ctx)?.add(obj);
    mark.effect = S.effect({dur: 10, tag: 'cbMark',
      step(dt, k) { obj.rotateY(dt * 6); obj.material.opacity = .8 * (1 - k * .6); },
      end() { obj.parent?.remove(obj); obj.material.dispose(); if (S._cbMark === mark) S._cbMark = null; }
    });
    sfx(ctx, 'timer_tick', p.pos); return true; } });
spell('clockwork', 'charm', ['gravity', 'time'], { id: 'cb_heavy_light', label: 'Heavy-Light', color: 0xc8a050, glyph: 'w', mana: 18, cooldown: 5, description: 'Foes near the crosshair turn feather-light and float up; you turn heavy for 4 s: fall fast and slam a shockwave where you land.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const pt = spot(ctx, p, aim, 16); for (const f of foesNear(ctx, pt, 3 + lv * 0.5)) stE(ctx, f, 'lofted', 2.5); fx(ctx, 'ring', pt.clone().setY(pt.y + 0.4), { size: 3, color: 0xe0c070 });
    S?.effect({ dur: 4, tag: 'cbHeavy', data: { air: !p.grounded }, step(dt, k, e) { if (!p.grounded) { e.data.air = true; p.vel.y -= 30 * dt; return; } if (e.data.air) { e.data.air = false; fx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 0.2), { size: 3, color: 0xc8a050 }); fx(ctx, 'dust', p.pos.clone(), { count: 12 }); for (const f of foesNear(ctx, p.pos, 3.2)) { hitE(ctx, p, f, { kind: 'blunt', damage: 1 + (lv >= 2 ? 1 : 0) }); stE(ctx, f, 'stunned', 1); } try { ctx.camera?.shake?.(0.3, 200); } catch (err) {} sfx(ctx, 'stomp', p.pos); } } }); sfx(ctx, 'timer_tick', p.pos, { pitch: 0.6 }); return true; } });
spell('clockwork', 'zone', ['time'], { id: 'cb_pause_frame', label: 'Pause Frame', color: 0xe0c070, glyph: '=', mana: 26, cooldown: 8, description: 'Stops time in a bubble at the crosshair for 3 s (+1 a level): foes and shots inside freeze in place, then carry on.',
  cast(p,ctx,aim,lv,x){
    const S=SPS(ctx,x),pt=spot(ctx,p,aim,18),r=3.5+lv*.5;
    const m=glowBall(r,0xe0c070),held=new Set(),centre=V();
    m.material.opacity=.12;m.material.depthWrite=false;
    m.position.copy(pt);m.position.y+=.5;
    const site=scenePoint(ctx,m.position);
    function hold(){
      const at=localPoint(ctx,site);
      for(const f of foesNear(ctx,at,r))if('stopT' in f)f.stopT=Math.max(f.stopT||0,.12);
      for(const pr of ctx.projectiles||[]){
        if(!pr?.body?.vel||pr.alive===false||pr._done||pr.stuckT>0||pr._lodged||held.has(pr))continue;
        if(shotPoint(ctx,pr,centre).distanceTo(at)>r+(pr.body.radius||0))continue;
        // Leave velocity in its normal frame. This also preserves changes
        // from a legitimate deflection while two overlapping zones hold it.
        held.add(pr);pr._spellPause=(pr._spellPause||0)+1;
      }
    }
    function release(){
      for(const pr of held)pr._spellPause--;
      held.clear();
    }
    if(!vis(ctx,S,m,2+lv,hold,null,{fixed:true,end:release}))return false;
    hold();sfx(ctx,'timer_tick',pt,{pitch:.5});return true;
  } });
spell('clockwork', 'trick', ['time'], { id: 'cb_encore', label: 'Encore', color: 0xf0d080, glyph: 'E', mana: 8, cooldown: 3, description: 'Casts your last spell again for free (not Encore itself).',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const last = S?.lastCast; if (!last || !last.id || last.id === 'cb_encore') { toast(ctx, 'Nothing to encore'); return false; } const rec = getSpell(last.id); if (!rec) return false; const lvl = S.deck?.find?.((d) => d.id === last.id)?.level || 1; let ok = false; try { ok = !!rec.cast(p, ctx, aim, lvl, { ...(x || {}), encore: true }); } catch (e) { console.error(e); } if (ok) { fx(ctx, 'star', p.pos.clone().setY(p.pos.y + 1.6), { count: 8, color: 0xf0d080 }); sfx(ctx, 'gem_ring', p.pos, { pitch: 1.2 }); } return ok; } });
spell('clockwork', 'summon', ['time', 'gravity'], { id: 'cb_orbit', label: 'Orbit', color: 0xd0a040, glyph: 'o', mana: 22, cooldown: 10, description: 'Three brass gears orbit you for 8 s (+2 a level), knocking every foe they touch.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const g = new THREE.Group(); const gears = []; for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.08, 6, 10), new THREE.MeshLambertMaterial({ color: 0xd0a040, emissive: 0x402000 })); g.add(t); gears.push(t); } const cd = new WeakMap();
    vis(ctx, S, g, 6 + lv * 2, (o, k, dt, e) => { e.data.a = (e.data.a || 0) + dt * 4; o.position.set(p.pos.x, p.pos.y + 1, p.pos.z); gears.forEach((m, i) => { const a = e.data.a + (i / 3) * TAU; m.position.set(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8); m.rotation.x += dt * 6; });
      const now = ctx.time || 0; for (const f of foesNear(ctx, p.pos, 2.6)) { if ((cd.get(f) || 0) > now) continue; const fc = centerE(f); if (!gears.some((m) => m.getWorldPosition(_a).distanceTo(fc) < 0.6 + (f.radius || 0.5))) continue; cd.set(f, now + 0.6); hitE(ctx, p, f, { kind: 'blunt', damage: 1 }); sfx(ctx, 'clang', f.pos, { pitch: 1.6, volume: 0.5 }); } }, 'cbOrbit'); sfx(ctx, 'timer_tick', p.pos); return true; } });
spell('clockwork', 'charm', ['time'], { id: 'cb_metronome', label: 'Metronome', color: 0xe0c070, glyph: 'M', mana: 16, cooldown: 10, description: 'A beat ticks once a second for 8 s: hits you land on the beat (ring flash) do double damage.',
  cast(p, ctx, aim, lv, x) { const S = SPS(ctx, x); const t0 = ctx.time || 0; const win = 0.14 + lv * 0.03; const onBeat = () => { const ph = ((ctx.time || 0) - t0) % 1; return ph < win || ph > 1 - win; };
    const rm = ctx.combat?.addDamageMod?.((hit, target) => { if (hit && (hit.from === p || hit.owner === p) && onBeat()) { fx(ctx, 'star', centerE(target), { count: 6, color: 0xe0c070 }); return { ...hit, damage: (hit.damage ?? 1) * 2 }; } return undefined; });
    S?.effect({ dur: 8, tag: 'cbMetro', data: { b: 0 }, step(dt, k, e) { const n = Math.floor(((ctx.time || 0) - t0)); if (n !== e.data.b) { e.data.b = n; fx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 0.1), { size: 1.4, color: 0xe0c070 }); sfx(ctx, 'timer_tick', p.pos, { volume: 0.4 }); } }, end() { try { rm?.(); } catch (err) {} } }); return true; } });
export const COMBAT_SPELL_IDS = SP.map((d) => d.spellId);

// =====================================================================================================================
// combatShowcase: "Proving Grounds" (one level, five stations, south to north)
//   1 Armory: 16 gear cases, one weapon per family (stock / tuned / prime / fabled), the rank bench, mod chips
//   2 Spell Garden: the deck table, a mana font, one new card per school, the four new element shrines
//   3 Surface Walk: all 11 surfaces in a row with tips (try fire on oil, ice on a puddle, shock on water)
//   4 Drill Yard: the 12 enemy roles in three squads (the director hands out attack tokens), a defence-profile zone
//   5 Arena: a two-phase Boss Builder duel; the goal star waits behind it
// =====================================================================================================================
function familyPicks() {
  const out = {}; const ids = Object.keys(REHOME || {}).sort((a, b) => (b.startsWith('base_') - a.startsWith('base_')) || a.localeCompare(b));
  for (const id of ids) { const arch = String(REHOME[id]).split(':')[0]; const fam = ARCHETYPES[arch]?.family; if (fam && !out[fam]) out[fam] = id; }
  return out;
}
function buildCombatShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'cbs' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  const sign = (pos, text, yaw = 180) => add('signpost', pos, { yaw, props: { text } });
  add('ground_slab', [0, 0, 0], { scale: [6, 1, 3] });          // armory 48 x 24
  add('ground_slab', [0, 0, -24], { scale: [6, 1, 3] });        // spell garden
  add('ground_slab', [0, 0, -48], { scale: [6, 1, 3] });        // surface walk
  add('ground_slab', [0, 0, -74], { scale: [6, 1, 3.5] });      // drill yard
  add('ground_slab', [0, 0, -104], { scale: [5, 1, 3.5] });     // arena
  add('start', [0, 1, 9], { yaw: 180 });
  sign([-2.5, 1, 7], 'Proving Grounds. Every weapon family plays differently: try each case, then spar in the Drill Yard. Spells, surfaces and a boss wait further north.');
  // 1 armory
  const picks = familyPicks(); const tiers = ['stock', 'tuned', 'prime', 'fabled'];
  Object.keys(FAMILIES).forEach((fam, i) => { const id = picks[fam]; if (!id) return; const row = i < 8 ? 0 : 1; const x = -17.5 + (i % 8) * 5; add('cb_gear_case', [x, 1, row ? -2 : 3], { yaw: row ? 0 : 180, props: { weapon: id, tier: tiers[i % 4], respawn: 3 } }); });
  add('cb_rank_bench', [20, 1, 8], { yaw: -90, props: { free: true } });
  sign([17.5, 1, 9.5], 'Tinker Bench: spend sparks on rank perks (free here), open the Trigger mod slot, raise a weapon tier.', -90);
  ['mod_tether_coil', 'mod_orbit_ring', 'mod_marker', 'mod_sugarcoat', 'mod_dazzle', 'mod_on_parry'].forEach((m, i) => add(m, [-20 + i * 1.6, 1.3, 8.5]));
  // 2 spell garden
  add('cb_deck_table', [-6, 1, -18], { yaw: 180 }); sign([-8.5, 1, -16.5], 'Deck Table: build a deck, pick level-3 twists and your opening card. Cast spells with the spell button while aiming.');
  add('cb_mana_font', [6, 1, -18], { props: { radius: 2.5, rate: 40 } });
  ['cb_cinder_trail', 'cb_rime_floe', 'cb_lightning_rail', 'cb_spout', 'cb_beanstalk', 'cb_halo_step', 'cb_shade_door', 'cb_rewind_mark'].forEach((s, i) => add('spell_' + s, [-17.5 + i * 5, 1, -24]));
  ['wind', 'earth', 'light', 'shadow'].forEach((e, i) => add('cb_shrine_' + e, [-15 + i * 10, 1, -31], { yaw: 180 }));
  // 3 surface walk
  SURFACE_KINDS.forEach((k, i) => add('cb_surface', [-20 + i * 4, 1, -46], { props: { kind: k, radius: 1.6, variant: 'bouncy' } }));
  sign([-22, 1, -41], 'Surface Walk: walk each patch, then hit it with an element. Fire lights oil, ice freezes puddles, shock charges water, light melts shade.', 90);
  // 4 drill yard
  add('cb_combat_profile', [0, 1, -74], { props: { width: 44, depth: 26 } });
  const roles = Object.keys(ROLES); roles.forEach((r, i) => { const sq = Math.floor(i / 4); add('cb_foe', [-14 + sq * 14 + (i % 2) * 3, 1, -66 - Math.floor((i % 4) / 2) * 6], { yaw: 0, props: { role: r } }); });
  sign([0, 1, -60], 'Drill Yard: squads take turns. Every attack flashes white first, then its rim shows the answer: yellow parry, red dodge, blue stomp.');
  // 5 arena
  add('boss_core', [0, 1, -110], { props: { name: 'Gauntlet Warden', pattern: 'duelist', phases: 2, hp: 18, arena: 14, dropStar: false } });
  add('goal_star', [0, 1.5, -118]);
  for (const x of [-18, 18]) for (const z of [-96, -116]) add('pillar', [x, 1, z]);
  for (const [x, z] of [[-22, 10], [22, -8], [-22, -30], [22, -50], [-22, -80], [22, -100]]) add('tree', [x, 1, z]);
  return {
    version: 1, name: 'Proving Grounds: Combat Depth', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, spellMode: 'deck', style: 'on', fusion: 'on', objectives: [{ type: 'reach_goal', label: 'Beat the Gauntlet Warden and take the star' }], objectiveMode: 'all' },
    parts: P,
  };
}
let _cbs = null;
export const combatShowcase = () => (_cbs ||= buildCombatShowcase());

const defs = [tempShapeDef, decoyDef, candyDef, fanBlade, shard, foeBolt, foeLob, bossOrb, hail, ballBolt, prismBolt, umbral, ...modPickups, gearCaseDef, rankBenchDef, deckTableDef, manaFontDef, ...shrineDefs, surfaceDef, profileDef, foeDef, bossDef, ...SP].filter(Boolean);
export const COMBAT_PART_IDS = defs.map((d) => d.id);
export default defs;
