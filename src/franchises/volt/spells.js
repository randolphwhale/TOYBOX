// volt spells: Overclock, Holo Decoy, EMP Burst, Short Circuit, Surge Dash (defineSpell) + the holo decoy part.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Mech, spawnPart, toWorld } from '../../parts/mech_util.js';
import { bodyPoint, fromBody } from '../../play/actorFrame.js';
import { travelTo } from '../../play/spellSpace.js';
import { VF, C, glowM, ghostM, neonRing } from './models.js';
import { addFlow, tickFlow } from './flow.js';

// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = { volt_overclock: 'clockwork|ward|time,shock', volt_holo_decoy: 'dusk|summon|light,summon', volt_emp_burst: 'tempest|zone|shock',
  volt_short_circuit: 'tempest|bolt|shock|stunLong', volt_surge_dash: 'tempest|move|shock,blink' };
const SD = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };

const FR = 'volt';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst?.(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o); } catch (e) {} };
const enemiesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];

// shared decoy registry (volt enemies chase the decoy instead of the player)
export const DECOYS = new Set();
export function decoyFor(ctx) { for (const d of DECOYS) if (d.ctx === ctx && d.alive !== false && !d.gone) return d; return null; }

export const overclock = defineSpell({ ...SD('volt_overclock'), id: 'volt_overclock', franchise: FR, label: 'Overclock', color: C.acid, glyph: 'O', mana: 40, cooldown: 12, tier: 1, tags: ['time', 'buff', 'flow'],
  description: 'World slows to half speed for 4 s (5 s at level 3) and your Flow maxes out',
  cast(p, ctx, aim, level = 1) {
    const prev = ctx.timeScale ?? 1; ctx.timeScale = 0.5; addFlow(ctx, 100, 'overclock');
    fx(ctx, 'ring', V(p.pos.x, p.pos.y + 1, p.pos.z), { size: 6, color: C.acid }); sfx(ctx, 'cast', { pitch: 0.6 }); try { ctx.game?.toast?.('OVERCLOCK!'); } catch (e) {}
    setTimeout(() => { try { if (ctx.timeScale === 0.5) ctx.timeScale = prev === 0.5 ? 1 : prev; } catch (e) {} }, (3500 + level * 500));
    return true;
  } });

export const holoDecoy = defineSpell({ ...SD('volt_holo_decoy'), id: 'volt_holo_decoy', franchise: FR, label: 'Holo Decoy', color: C.cyan, glyph: 'D', mana: 30, cooldown: 8, tier: 0, tags: ['decoy', 'hologram', 'stealth'],
  description: 'Project a flickering hologram of yourself: Voltage City enemies chase it for 8 s',
  cast(p, ctx, aim, level = 1) {
    const at = V(p.pos.x + Math.sin(p.yaw) * 2.5, p.pos.y, p.pos.z + Math.cos(p.yaw) * 2.5);
    const e = spawnPart(ctx, 'volt_holo_decoy', at, p.yaw, { life: 6 + level * 2 }); if (!e) return false;
    sfx(ctx, 'cast', { pitch: 1.4 }); fx(ctx, 'magic', at.clone().setY(at.y + 1), { count: 16, color: C.cyan }); return true;
  } });

export const emp = defineSpell({ ...SD('volt_emp_burst'), id: 'volt_emp_burst', franchise: FR, label: 'EMP Burst', color: C.cyan, glyph: 'E', mana: 35, cooldown: 6, tier: 1, tags: ['shock', 'stun', 'area'],
  description: 'Electro-magnetic pulse: shocks and stuns every enemy within 7 m (bots and drones take double)',
  cast(p, ctx, aim, level = 1) {
    const c = V(p.pos.x, p.pos.y + 1, p.pos.z); const r = 6 + level;
    fx(ctx, 'ring', c, { size: r, color: C.cyan }); fx(ctx, 'shock', c, { count: 30, speed: 8, color: C.cyan }); sfx(ctx, 'zap', { pos: c, pitch: 0.6 }); try { ctx.camera?.shake?.(0.25, 250); } catch (e) {}
    for (const e of enemiesNear(ctx, p.pos, r)) { const d = V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(); e.stopT = Math.max(e.stopT || 0, 1.5 + level * 0.5); e.empT = 3; try { e.onHit?.({ kind: 'shock', damage: (e.robot ? 2 : 1) * level, knock: 6, from: p, dir: d, element: 'shock' }, ctx); } catch (er) {} }
    return true;
  } });

export const shortCircuit = defineSpell({ ...SD('volt_short_circuit'), id: 'volt_short_circuit', franchise: FR, label: 'Short Circuit', color: C.violet, glyph: 'S', mana: 30, cooldown: 4, tier: 2, tags: ['chain', 'lightning', 'shock'],
  description: 'Lightning arcs from enemy to enemy (up to 4 + level hops)',
  cast(p, ctx, aim, level = 1) {
    let from = V(p.pos.x, p.pos.y + 1, p.pos.z); const hit = new Set(); let n = 0;
    for (let hop = 0; hop < 4 + level; hop++) {
      let best = null, bd = hop === 0 ? 12 : 7;
      for (const e of enemiesNear(ctx, from, bd)) { if (hit.has(e)) continue; const d = e.pos.distanceTo(from); if (d < bd) { bd = d; best = e; } }
      if (!best) break; hit.add(best); n++;
      const to = V(best.pos.x, best.pos.y + 0.8, best.pos.z);
      for (let k = 1; k <= 5; k++) fx(ctx, 'shock', from.clone().lerp(to, k / 5).add(V((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0)), { count: 1, color: C.violet });
      try { best.onHit?.({ kind: 'shock', damage: 1.5, knock: 3, from: p, dir: to.clone().sub(from).setY(0).normalize(), element: 'shock' }, ctx); } catch (er) {}
      from = to;
    }
    if (!n) { try { ctx.game?.toast?.('No target for Short Circuit'); } catch (e) {} return false; }
    sfx(ctx, 'zap', { pitch: 1.2 }); addFlow(ctx, 4 * n, 'chain'); return true;
  } });

export const surgeDash = defineSpell({ ...SD('volt_surge_dash'), id: 'volt_surge_dash', franchise: FR, label: 'Surge Dash', color: C.magenta, glyph: '>', mana: 25, cooldown: 3, tier: 1, tags: ['teleport', 'dash', 'cable'],
  description: 'Ride the grid: zap to the far end of the nearest cable or rail (15 m), else blink 8 m forward',
  cast(p, ctx) {
    const chest = V(0, p.scale || 1, 0), src = p.pos.clone().add(chest);
    let cable = null, closest = 15 * 15;
    // The nearest point on a long line can be many metres from its origin.
    // Read the rider's live endpoints, including authored zeros and movers.
    for (const c of ctx.worldRef?.entities || []) {
      if (!c.aL || !c.bL || c.alive === false || c.inactive || !/grind_rail|grind_cable|kunai_cable|zipline/.test(c.part?.type || '')) continue;
      const origin = bodyPoint(ctx, c, 0, V());
      const tip = local => fromBody(ctx, c, toWorld(c, local).sub(c.pos)).add(origin);
      const a = tip(c.aL), b = tip(c.bL), line = new THREE.Line3(a, b);
      if (line.distanceSq() < 1e-8) continue;
      const gap = line.closestPointToPoint(p.pos, true, V()).distanceToSquared(p.pos);
      if (gap > closest) continue;
      closest = gap;
      cable = (a.distanceToSquared(p.pos) > b.distanceToSquared(p.pos) ? a : b).add(V(0, .8, 0));
    }
    const to = cable || p.pos.clone().add(V(Math.sin(p.yaw) * 8, .3, Math.cos(p.yaw) * 8));
    const dest = travelTo(ctx, p, to, { through: !!cable, margin: .8 });
    if (!dest) return false;
    const end = dest.clone().add(chest);
    for (let k = 0; k <= 8; k++) fx(ctx, 'trail', src.clone().lerp(end, k / 8), { count: 1, color: C.magenta });
    sfx(ctx, 'zap', { pitch: 1.6 }); fx(ctx, 'shock', end, { count: 14, color: C.magenta }); addFlow(ctx, 10, 'surge'); return true;
  } });

// ---------------------------------------------------------------- holo decoy part (hidden, spawned by the spell)
class Decoy extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = +part.props?.life || 8; this.isDecoy = true; DECOYS.add(this); }
  step(dt) {
    tickFlow(this.ctx, dt);
    this.object3D.visible = this.t > this.life - 1.5 ? Math.floor(this.t * 12) % 2 === 0 : Math.random() > 0.04;
    if (this.refs.ring) this.refs.ring.rotation.y += dt * 3;
    if (this.t > this.life) { this.gone = true; DECOYS.delete(this); fx(this.ctx, 'magic', this.pos.clone().setY(this.pos.y + 1), { count: 12, color: C.cyan }); try { this.ctx.despawn?.(this); } catch (e) {} }
  }
  dispose() { DECOYS.delete(this); }
}
export const decoyPart = { id: 'volt_holo_decoy', category: 'spells', label: 'Holo Decoy', hidden: true, size: [1, 1.8, 1], scaleMode: 'none', props: {}, tier: 0, tags: [],
  buildMesh(part, kit) {
    const g = kit.group(); const m = ghostM(kit, 'cyan', 0.45);
    const body = kit.capsule(0.32, 0.6, m); body.position.y = 0.1; g.add(body); const head = kit.sphere(0.3, m); head.position.y = 1.15; g.add(head);
    const cape = kit.box(0.6, 0.8, 0.04, ghostM(kit, 'magenta', 0.4)); cape.position.set(0, 0.3, -0.3); g.add(cape);
    const ring = neonRing(kit, 0.6, 0.03, 'cyan'); ring.position.y = 0.05; g.add(ring); const base = kit.cyl(0.5, 0.55, 0.06, glowM(kit, 'cyan', 0.6), 16); g.add(base);
    g.userData.refs = { ring }; void VF; return g;
  }, colliders: () => [], create: (part, ctx) => new Decoy(part, ctx) };

export const spells = [overclock, holoDecoy, emp, shortCircuit, surgeDash];
export default [...spells, decoyPart].filter(Boolean);
