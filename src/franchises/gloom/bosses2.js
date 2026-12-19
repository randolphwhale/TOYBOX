// gloom Wave 4 boss (The Grandfather: the Thirteenth Hour finale) and miniboss (Madame Cobwebb) on the Boss Builder (bossCoreDef, src/parts/kit_combat.js) + six light-and-clock items.
//   The Grandfather (mini-boss, conductor pattern): the mansion clock come alive; every attack lands on its tick (hands sweep the floor
//   as jump beams, chime rings), and it opens up after each loop of the dial.
//   Madame Cobwebb (mini-boss, swarm mother): the chandelier spider matron; spiderlings drop from the ceiling and she lobs silk; her
//   adds are the ammo.
// Items: Candle (you carry a small light until you are hit), Matchbox (relights every light near you), Lantern Oil (the lantern
// shines 60% further for 30 s), Spirit Bell (stops every clockwork ghost near you for 3 s), Clock Key (turns every House Clock
// forward an hour), Raven Feather (the gloom collectible: counter `feathers`).
import * as THREE from 'three';
import { bossCoreDef } from '../../parts/kit_combat.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { Entity } from '../../play/Entity.js';
import { GL, gk, emis, candle, batWings } from './models.js';
import { carryCandle, setLightsNear, lightState } from './light.js';

const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
function grandfatherMesh(part, kit) {
  const F = gk(kit); const g = kit.group(); g.add(F.panel(2.2, 5.2, 1.3, GL.woodDark, 0.1)); g.add(at(kit.cone(1.4, 0.9, F.m(GL.wood), 4), 0, 5.2)); g.children.at(-1).rotation.y = Math.PI / 4;
  const face = kit.cyl(0.85, 0.85, 0.1, F.m(GL.bone), 28); face.rotation.x = Math.PI / 2; face.position.set(0, 4.1, 0.66); g.add(face);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const t = kit.box(0.07, 0.16, 0.03, F.m(GL.deep)); t.position.set(Math.sin(a) * 0.68, 4.02 + Math.cos(a) * 0.68, 0.73); t.rotation.z = -a; g.add(t); }
  const e = F.eyes('angry'); e.scale.setScalar(0.9); e.position.set(0, 4.25, 0.74); g.add(e); g.add(at(kit.box(0.08, 0.6, 0.04, F.m(GL.deep)), 0, 3.85, 0.76));
  const pend = kit.cyl(0.35, 0.35, 0.08, F.m(GL.gold), 18); pend.rotation.x = Math.PI / 2; pend.position.set(0, 1.0, 0.66); g.add(pend); g.add(at(kit.box(0.06, 1.8, 0.04, F.m(GL.gold)), 0, 1.3, 0.64));
  for (const sx of [-1, 1]) { const arm = kit.box(0.3, 1.8, 0.3, F.m(GL.wood)); arm.position.set(sx * 1.35, 2.4, 0); arm.rotation.z = sx * 0.4; g.add(arm); g.add(at(kit.sphere(0.25, F.m(GL.gold)), sx * 1.75, 2.2, 0)); }
  for (const sx of [-1, 1]) g.add(at(kit.box(0.5, 0.4, 0.9, F.m(GL.woodDark)), sx * 0.6, -0.05, 0.1)); return g;
}
function cobwebbMesh(part, kit) {
  const F = gk(kit); const g = kit.group(); g.add(at(kit.blob(1.2, F.m(GL.deep), undefined, 1, 0.8, 1.3), 0, 1.4)); g.add(at(kit.blob(0.7, F.m(GL.plum), undefined, 1, 0.9, 1), 0, 2.2, 1.1));
  for (const sx of [-1, 1]) for (let j = 0; j < 4; j++) { const l = kit.box(1.8, 0.14, 0.14, F.m(GL.deep)); l.position.set(sx * 1.4, 1.5, -0.8 + j * 0.55); l.rotation.z = sx * -0.5; l.rotation.y = (j - 1.5) * 0.25 * sx; g.add(l); }
  const e = F.eyes('glow'); e.scale.setScalar(1.1); e.position.set(0, 2.5, 1.7); g.add(e); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.12, emis(F, GL.red, 1)), sx * 0.45, 2.75, 1.55));
  const hat = kit.cone(0.35, 0.7, F.m(GL.violet), 10); hat.position.set(0.2, 2.75, 0.9); hat.rotation.z = -0.3; g.add(hat); g.add(at(kit.cyl(0.5, 0.5, 0.06, F.m(GL.violet), 14), 0.15, 2.8, 0.95));
  const lace = kit.torus(0.6, 0.06, kit.mat(0xeee8ff)); lace.rotation.x = Math.PI / 2; lace.position.set(0, 1.85, 1.25); g.add(lace); return g;
}
export const grandfatherDef = bossCoreDef({ id: 'gloom_the_grandfather', label: 'The Grandfather', franchise: 'gloom', tags: ['gloom', 'spooky', 'boss', 'clock', 'rhythm', 'final boss'], pattern: 'conductor', modules: 'sweep_beam, floor_wave, slam_ring',
  phases: 3, hp: 24, size: 2, color: 0x3a2a26, name: 'The Grandfather', subtitle: 'Every tick an attack: jump the sweeping hands', arena: 12, sizeBox: [3.6, 6, 1.6], buildMesh: grandfatherMesh,
  description: 'Boss (the Thirteenth Hour finale): the mansion\'s grandfather clock, awake and furious. Every attack lands on its tick: the hour hand sweeps the floor (jump it), chimes roll out in rings, and it stamps the floor. After each loop of the dial its case swings open: hit the pendulum. Drops a Goal Star.' });
export const cobwebbDef = bossCoreDef({ id: 'gloom_madame_cobwebb', label: 'Madame Cobwebb', franchise: 'gloom', tags: ['gloom', 'spooky', 'miniboss', 'spider', 'chandelier'], pattern: 'swarm_mother', modules: 'summon_adds, ceiling_drop, bullet_fan',
  phases: 2, hp: 16, size: 2, color: 0x241638, name: 'Madame Cobwebb', subtitle: 'The chandelier matron: her spiderlings are your ammo', arena: 12, sizeBox: [4, 3.4, 4], buildMesh: cobwebbMesh,
  description: 'Mini-boss: the chandelier spider matron in her lace collar and hat. She drops from the ceiling, lobs fans of silk and lowers spiderlings on threads: stomp the spiderlings and throw them back at her. Drops a Goal Star.' });
export const BOSSES2 = [grandfatherDef, cobwebbDef];

// ------------------------------------------------------------------ items
const spinWrap = (kit, child, y = 0.5) => { const s = kit.group(child); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
class Pick extends Collectible { constructor(part, ctx, fn, y = 0.5) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.1, radius: 0.55, centerY: y }); this.fn = fn; } onCollect(ctx) { this.fn(ctx, this); } }
class BellEcho extends Entity { constructor(part, ctx) { super(part, ctx); this.left = 3; this.held = []; } update(dt) { if ((this.left -= dt) > 0) return; for (const e of this.held) { try { e.onRuleAction?.('motionStart'); } catch (er) {} } this.held = []; try { this.ctx.despawn?.(this); } catch (e) {} } }
const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, franchise: 'gloom', w4: true, size: [0.9, 1.1, 0.9], ...o, tags: ['gloom', 'spooky', ...(o.tags || [])], colliders: () => [sensorCyl(0.5, 1.1)], create: (part, ctx) => new Pick(part, ctx, o.onCollect) });
export const ITEMS2 = [
  item({ id: 'gloom_carry_candle', label: 'Candle', tags: ['candle', 'light', 'carry'], description: 'Pick it up and you carry a small light (3 m) for 90 s: Dark Floors firm up under you and Shylights freeze. It goes out the moment you are hit, or in a Snuff Draft',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.2, 0.22, 0.06, F.m(GL.gold), 12)); g.add(at(candle(kit, F, 0.4, 0.08), 0, 0.05)); return spinWrap(kit, g, 0.35); },
    onCollect: (ctx, it) => { carryCandle(ctx, 90, 3.2); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: p, pitch: 1.2 }); burst(ctx, 'sparkle', p, { count: 10, color: GL.flame }); toast(ctx, 'You carry a candle: do not get hit!'); } }),
  item({ id: 'gloom_matchbox', label: 'Matchbox', tags: ['match', 'light', 'relight'], description: 'Strike a match: every candle, lamp and hearth within 10 m lights up at once (Moon Window shutters stay as they are)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.roundedBox(0.5, 0.18, 0.32, 0.03, F.m(GL.red))); g.add(at(kit.box(0.5, 0.02, 0.2, F.m(0xe8d0a0)), 0, 0.18)); g.add(at(kit.box(0.04, 0.04, 0.35, F.m(0xe8d0a0)), 0.12, 0.2, 0.05)); g.add(at(kit.sphere(0.04, F.m(GL.red)), 0.12, 0.2, 0.22)); return spinWrap(kit, g, 0.4); },
    onCollect: (ctx, it) => { const w = toWorld(it, 0, 0.6, 0); const n = setLightsNear(ctx, w, 10, true); sound(ctx, 'pop', { pos: w, pitch: 1.5 }); burst(ctx, 'ring', w, { size: 4, color: GL.flame }); toast(ctx, n ? `Matchbox: ${n} light${n > 1 ? 's' : ''} relit` : 'Matchbox: nothing to light here'); } }),
  item({ id: 'gloom_lantern_oil', label: 'Lantern Oil', tags: ['oil', 'lantern', 'light', 'buff'], description: 'A flask of whale-free lantern oil: for 30 s the Gloom Lantern shines 60% further',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.blob(0.25, kit.mat(0xffd27a, { transparent: true, opacity: 0.8, emissive: 0xffa020, emissiveIntensity: 0.5 }), undefined, 1, 1.1, 1)); g.add(at(kit.cyl(0.07, 0.09, 0.2, F.m(GL.woodDark), 8), 0, 0.5)); return spinWrap(kit, g, 0.4); },
    onCollect: (ctx, it) => { lightState(ctx).oilUntil = (ctx.time ?? 0) + 30; const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: w }); burst(ctx, 'sparkle', w, { count: 10, color: 0xffd27a }); toast(ctx, 'Lantern Oil: your lantern shines further for 30 s'); } }),
  item({ id: 'gloom_spirit_bell', label: 'Spirit Bell', tags: ['bell', 'pause', 'clockwork', 'ghost'], description: 'Ring it: every gloom clockwork ghost within 14 m stops dead for 3 s (processions, chandeliers, waltzers, wardens...)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.12, 0.3, 0.4, F.m(GL.gold), 14)); g.add(at(kit.sphere(0.13, F.m(GL.gold)), 0, 0.33)); g.add(at(kit.box(0.04, 0.2, 0.04, F.m(GL.woodDark)), 0, 0.55)); return spinWrap(kit, g, 0.35); },
    onCollect: (ctx, it) => { const w = toWorld(it, 0, 0.6, 0); const hit = [];
      for (const e of ctx.entities || []) { if (!e?.isClockwork || e.dead || !String(e.part?.type || '').startsWith('gloom_') || e.pos.distanceTo(w) > 14) continue; try { if (e.onRuleAction?.('motionStop')) hit.push(e); } catch (er) {} }
      sound(ctx, 'bell', { pos: w, pitch: 1.3 }); burst(ctx, 'ring', w, { size: 8, color: GL.gold }); toast(ctx, hit.length ? 'The Spirit Bell rings: the ghosts stand still' : 'The Spirit Bell rings');
      if (hit.length) { const echo = ctx.spawn?.('gloom_bell_echo', { pos: [w.x, w.y, w.z], props: {} }); if (echo) echo.held = hit; } } }),
  item({ id: 'gloom_clock_key', label: 'Clock Key', tags: ['clock', 'key', 'hour', 'time'], description: 'A winding key: turns every House Clock in the level forward one hour (stairs, doors and ghosts on the hour channel flip)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.torus(0.18, 0.05, F.m(GL.gold)), 0, 0.2)); g.add(at(kit.box(0.08, 0.45, 0.08, F.m(GL.gold)), 0, -0.25)); g.add(at(kit.box(0.2, 0.08, 0.08, F.m(GL.gold)), 0.08, -0.22)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { let n = 0; for (const e of ctx.entities || []) if (e?.part?.type === 'gloom_house_clock' && e.advance) { e.advance(1); n++; } const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: w }); burst(ctx, 'sparkle', w, { count: 12, color: GL.gold }); toast(ctx, n ? 'Clock Key: the house clock jumps an hour' : 'Clock Key (no House Clock here)'); } }),
  item({ id: 'gloom_raven_feather', label: 'Raven Feather', tags: ['feather', 'collect', 'collectible'], description: 'A glossy raven feather: the Gloomwick collectible (counts for "collect" objectives and adds 1 to the rule counter feathers)',
    buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); const v = kit.blob(0.12, F.m(0x2a2240, { emissive: 0x4a3a7a, emissiveIntensity: 0.4 }), undefined, 0.6, 3.2, 0.2); v.rotation.z = 0.4; g.add(v); g.add(at(kit.box(0.02, 0.5, 0.02, F.m(GL.bone)), 0.05, -0.15)); return spinWrap(kit, g, 0.5); },
    onCollect: (ctx, it) => { try { ctx.rules?.vars?.add?.('feathers', 1); } catch (e) {} report(ctx, 'gloom_raven_feather'); const w = toWorld(it, 0, 0.6, 0); sound(ctx, 'coin', { pos: w, pitch: 0.8 }); burst(ctx, 'sparkle', w, { count: 8, color: GL.lilac }); } }),
  // hidden helper: the Spirit Bell's echo starts the stopped clockwork again after 3 s, then leaves
  { id: 'gloom_bell_echo', category: 'items', hidden: true, franchise: 'gloom', label: 'Spirit Bell echo', tags: ['gloom', 'helper'], size: [0.5, 0.5, 0.5], scaleMode: 'none', props: {}, colliders: () => [],
    buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new BellEcho(part, ctx) },
];

