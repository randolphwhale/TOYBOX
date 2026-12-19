# CONTRACTS2 (Phase S0)

Edit only `src/franchises/<id>/**` (imports below are relative to it).

## Imports
```js
import * as THREE from 'three';
import { defineWeapon, defineProjectile, defineSpell, defineProp, defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { fkit } from '../_shared/fkit.js';
import { EnemyBase, fwd, yawOf, num } from '../../parts/enemies_base.js';
import { Patroller } from '../../parts/enemies_ai.js';
import { Collectible, toWorld, burst, sound, P, colorOf } from '../../gfx/partkit.js';
import { Mech, num as pnum, bool, str, chan, hurtPlayer, capsuleHitsPlayer, spawnPart, lamp, glow } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl, ramp, oneWay, hazardVolume } from '../../collision/shapes.js';
```
`define*(spec)` returns a part def. Put results in `index.js` `defs`: `export default { id, defs, weapons:[], spells:[], costumes:[] }`; registry stamps `franchise`. Spec `buildMesh(kit, part)` (kit first!); part defs keep `buildMesh(part, kit)`.

| factory | part id | category |
|---|---|---|
| defineWeapon | `gear_<id>` pickup -> `ctx.equipment.give(id)` | gear |
| defineProjectile | `<id>` (hidden) -> `ctx.combat.fire(id, …)` | — |
| defineSpell | `spell_<id>` card -> `ctx.spells.add(id)` | spells |
| defineProp | `<id>` PhysProp | `category` or sports (balls/champ) or items |
| defineMount | `<id>` Mount | mounts |
| defineCraft | `<id>` Craft (tag flying) | vehicles |
| defineCostume | record only | — |

ctx: `ctx.combat.{meleeArc(origin,yaw,{range,arcDeg,height,hit,owner}), fire(projId,{from,dir,owner,speedMul}), explode(pos,r,hit), aimRay()->{origin,dir,point,entity}}`, `ctx.equipment.{give,remove,has,active,list,back,cycle,ammo,addAmmo}`, `ctx.spells.{deck,selected,mana,maxMana,add,remove,select,cast,canCast}`, `ctx.objectives.report(type,{tag,n})`, `ctx.gravityScale`, `ctx.timeScale`. Input: `attack/aim/cast/swap/drop {pressed,held,released}`, `spellSel`, `spellCycle` (X/LMB V/RMB G/MMB T H 1-6).
New names: skies `space nebula neon storm undersea`; SFX `swing slash clang bow laser blast reload empty cast zap freeze heal gallop neigh roar thrust whistle cheer bounce pickup equip unlock`; particles `slashArc muzzle magic ice shock bubble leaf ember trail` (safe now; aliased until implemented).

## Hit kinds
`hit = {kind, damage?, element?, knock?, from, dir, pos?}`. Kinds: stomp pound fire star shell dive explosion crush head + slash blunt pierce shot ball ice shock magic water. Actor's default onHit applies `damage ?? 1` (star/crush/explosion/shell lethal). Enemies may declare `resist`/`weak` maps.

## Recipe: a franchise part
1. File by kind (`land.js`, `enemies.js`, `gear.js`…) -> `index.js` `defs`. id `<fr>_<name>`, `tier` 0..3, `tags`.
2. Model with `const F = fkit(kit, '<fr>')`: `F.pal` (base dark light accent glow trim metal + extras), `F.m(name|hex, opts?)` cached material, `F.panel(w,h,d,name,r)`, `F.trim(w,h,d,name)`, `F.glowStrip(len,name,t)`, `F.eyes('round'|'angry'|'visor'|'slit'|'button'|'glow')`, `F.rigBase(h)` -> `{root,base,spin,inner}`. Module-level cached geometries get `geometry.userData.shared = true`; buildMesh pure, cheap.
3. Scenery = no `create`. Build, play-test.

## EnemyBase (`parts/enemies_base.js`)
`super(part, ctx, {radius, height, hp, gravity, stompable, contactDamage, stepHeight})` (size x part.scale[0]; `this.rig` from `F.rigBase` root, else auto-wrapped). Override `think(dt,ctx)`, optional `afterPhysics`, `animate`, `onStomp(player)`, `onTouch(player)`, `onDeath(style,hit)`. **Default `onHit` kills at once**: for HP override it. Helpers: `setState(s)`/`state`/`stateT`, `t`, `home`, `props`, `plr()`, `toPlayer(out)->dist`, `playerDY()`, `playerFacingMe()`, `turnToPlayer(rate,dt)`, `walk(speed)`, `stopH(dt)`, `ledgeAhead()`, `wallHit(dt)`, `center()`, `hurtPlayer(n,kb)`, `bouncePlayer(vy)`, `poke(v)` squash, `showAlert()`, `hurtFlash()`, `explode(r)`, `nearbyActors(r)`, `eyeAnim(eyes)`, `sfx`, `fx`. `Patroller`: `patrolStep(dt)` (props patrol, speed).

## Collectible (`gfx/partkit.js`)
`super(part, ctx, {spinRate, bobAmp, radius, centerY})`; bobs child `'spin'`; override `onCollect(ctx)`; collider `sensorCyl(r,h)`.

## Mech (`parts/mech_util.js`)
Entity with `t`, `refs` (`object3D.userData.refs`), `home`. Override `step(dt,ctx)` (errors caught) and `onContact(player,c,ctx)`; `standing()`, `playerLocal()`, `handle(i)`/`setColEnabled(i,on)`, `world(lx,ly,lz)`, `sfx`, `burst`. Prop readers `num(part,k,d)`, `bool`, `str`, `chan`.

## Examples
```js
// enemy
class Bloop extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9 }); this.hp = 2; this.cd = 2; }
  think(dt, ctx) { this.turnToPlayer(4, dt); if ((this.cd -= dt) <= 0 && this.toPlayer() < 14) { this.cd = 2; ctx.combat.fire('star_pip_bolt', { from: this.center(), dir: this.dirToPlayer(), owner: this }); } }
  onHit(hit) { if (this.dead) return; this.hp -= hit?.damage ?? 1; this.hurtFlash(); if (this.hp <= 0 || hit?.kind === 'star') this.die('poof', hit); }
}
export const bloop = { id: 'star_bloop', category: 'enemies', label: 'Bloop', size: [1, 1, 1], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => { const F = fkit(kit, 'star'); const r = F.rigBase(0.9); r.inner.add(F.panel(0.9, 0.8, 0.9, 'navy', 0.3)); const e = F.eyes('visor'); e.position.set(0, 0.6, 0.46); r.inner.add(e); return r.root; },
  create: (part, ctx) => new Bloop(part, ctx) };
// scenery
export const crate = { id: 'star_cargo_pod', category: 'land', label: 'Cargo Pod', size: [2, 2, 2], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => fkit(kit, 'star').panel(2, 2, 2, 'hull', 0.2), colliders: () => [box(2, 2, 2)] };
// weapon (+ its projectile)
export const bolt = defineProjectile({ id: 'star_pip_bolt', speed: 30, radius: 0.15, life: 1.5, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0x39e6ff });
export const blaster = defineWeapon({ id: 'star_pip_blaster', franchise: 'star', label: 'Pip Blaster', kind: 'ranged', projectile: 'star_pip_bolt', fireRate: 5,
  buildMesh: (kit) => fkit(kit, 'star').panel(0.2, 0.25, 0.6, 'hull') });
// spell
export const zap = defineSpell({ id: 'star_zap', franchise: 'star', label: 'Zap', color: 0x39e6ff, glyph: 'Z', mana: 25, cooldown: 0.8,
  cast: (player, ctx, aim, level) => !!ctx.combat.fire('star_pip_bolt', { dir: aim?.dir, owner: player }) }); // truthy = cast
// prop
export const ball = defineProp({ id: 'champ_soccer_ball', franchise: 'champ', label: 'Soccer Ball', radius: 0.35, mass: 0.6, bounce: 0.6, shape: 'ball', kickable: true, carry: 'overhead' });
// mount
export const horse = defineMount({ id: 'realm_destrier', franchise: 'realm', label: 'Destrier', gait: { walk: 5, run: 13, accel: 30, turn: 6 }, jump: { vel: 14, airJumps: 0 }, swim: 'none' });
// craft
export const dart = defineCraft({ id: 'star_dart_fighter', franchise: 'star', label: 'Dart Fighter', model: 'fighter', speed: { min: 6, cruise: 16, boost: 26 }, turn: { yaw: 1.8, pitch: 1.2 },
  hull: 6, weapons: [{ projectile: 'star_pip_bolt', rate: 6, mounts: [[-0.8, 0.4, 1], [0.8, 0.4, 1]] }] });
```
No `buildMesh` = placeholder. Props spin a child `'spin'`; crafts bank child `'vis'`.
