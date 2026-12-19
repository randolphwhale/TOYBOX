// volt Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js) + seven Wave 4 items.
//   DJ Overdrive (mini-boss, conductor pattern): every attack lands on the beat of his set; laser grids and floor waves on the drop.
//   The Midnight Express (boss, machine tender pattern, 3 phases): a maglev engine that will not stop while its coupling generators
//   stand: smash the couplings first, then the engine opens up.
// Items: Flow Capsule (+2 Flow pips), Grip Tape (wall-runs last twice as long for 20 s), Rail Wax (grinds 30% faster for 20 s),
//   EMP Charm (one pulse stuns every bot near you), Metro Pass (flag volt_metro_pass + key item for Turnstile gates), Mixtape
//   (collectible: counter mixtapes, lifts the music), Chain Token (collect in a quick chain: rule counter chain, Flow).
import { bossCoreDef } from '../../parts/kit_combat.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { VF, C, glowM, ghostM, neonBar, neonRing, textTex, texPlane } from './models.js';
import { addFlow } from './flow.js';
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
function djMesh(part, kit) {
  const F = VF(kit); const g = kit.group();
  g.add(at(F.panel(3.2, 1.1, 1.4, 'asphalt', 0.1), 0, 0, 1.0)); g.add(at(kit.box(3.25, 0.06, 1.45, glowM(kit, 'magenta')), 0, 1.1, 1.0));
  for (const x of [-0.8, 0.8]) { g.add(at(kit.cyl(0.42, 0.42, 0.06, C.dark, 20), x, 1.12, 1.0)); g.add(at(kit.cyl(0.08, 0.08, 0.08, glowM(kit, 'cyan'), 10), x, 1.16, 1.0)); }
  g.add(at(F.panel(1.1, 1.5, 0.8, 'asphalt', 0.25), 0, 0.6, 0)); g.add(at(kit.box(0.9, 0.08, 0.82, glowM(kit, 'acid', 0.8)), 0, 1.5, 0));
  g.add(at(kit.sphere(0.5, C.dark), 0, 2.05, 0)); const visor = kit.roundedBox(0.8, 0.2, 0.1, 0.06, glowM(kit, 'cyan', 1.3)); visor.position.set(0, 2.5, 0.42); g.add(visor);
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.2, 0.2, 0.18, C.magenta, 14), sx * 0.5, 2.38, 0)); g.add(at(kit.box(0.08, 0.5, 0.08, C.dark), sx * 0.46, 2.55, 0)); }
  g.add(at(kit.box(1.1, 0.08, 0.1, C.dark), 0, 3.0, 0)); for (const sx of [-1, 1]) { g.add(at(F.panel(0.9, 2.4, 0.9, 'asphalt', 0.1), sx * 2.3, 0, -0.2)); for (const y of [0.6, 1.6]) { const c = kit.cyl(0.32, 0.22, 0.1, C.mid, 16); c.rotation.x = Math.PI / 2; c.position.set(sx * 2.3, y, 0.28); g.add(c); g.add(at(kit.torus(0.34, 0.03, glowM(kit, 'violet')), sx * 2.3, y - 0.37, 0.3)); } }
  return g;
}
function expressMesh(part, kit) {
  const F = VF(kit); const g = kit.group();
  g.add(at(F.panel(3, 2.6, 7, 'asphalt', 0.4), 0, 0.5, -0.5)); const nose = kit.wedge(3, 2.2, 2.6, C.dark); nose.position.set(0, 0.5, 4.3); g.add(nose);
  // The wedge's high end is +Z. Keep the cab and lamps ahead of its face.
  g.add(at(kit.box(2.76,.98,.08,glowM(kit,0x12638c,.45)),0,1.56,5.63));
  for(const sign of [-1,1]){
    g.add(neonBar(kit,V(0,.63,5.68),V(sign*1.45,.92,5.68),'magenta',.11));
    g.add(neonBar(kit,V(sign*1.43,1.55,5.68),V(sign*1.43,2.54,5.68),'cyan',.08));
    g.add(at(kit.box(.44,.38,.16,C.mid),sign*1.05,.94,5.69));
  }
  g.add(neonBar(kit,V(-1.45,2.55,5.68),V(1.45,2.55,5.68),'cyan',.08));
  g.add(at(kit.box(3.3,.24,1.52,C.mid),0,.26,4.92));
  for(let j=-3;j<=3;j++)g.add(at(kit.box(.18,.13,.84,glowM(kit,'violet',.7)),j*.44,.14,5.24));
   for (const sx of [-1, 1]) { g.add(neonBar(kit, V(sx * 1.52, 1.2, -4), V(sx * 1.52, 1.2, 4.5), 'magenta', 0.08)); g.add(neonBar(kit, V(sx * 1.52, 2.6, -4), V(sx * 1.52, 2.6, 3), 'cyan', 0.06)); }
  g.add(at(kit.box(3.4, 0.45, 8.5, C.mid), 0, 0, 0)); for (const z of [-3, 0, 3]) g.add(at(kit.box(3.5, 0.12, 0.6, glowM(kit, 'violet', 1.2)), 0, 0.1, z));
  g.add(at(kit.sphere(0.32, glowM(kit, 'white', 1.6)), 0, 1.0, 5.78)); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.18, glowM(kit, 'red', 1.4)), sx * 1.05, 1.12, 5.82));
  const e = F.eyes('angry'); e.position.set(0, 2.04, 5.73); e.scale.setScalar(1.3); g.add(e);
  const t = textTex('MIDNIGHT', 'magenta'); if (t) { const s = texPlane(kit, 3, 0.7, t); s.position.set(1.53, 1.85, 0); s.rotation.y = Math.PI / 2; g.add(s); }
  return g;
}
export const djDef = bossCoreDef({ id: 'volt_dj_overdrive', label: 'DJ Overdrive', franchise: 'volt', tags: ['volt', 'neon', 'miniboss', 'music', 'rhythm', 'beat'], pattern: 'conductor', modules: 'laser_grid, floor_wave, sweep_beam',
  phases: 2, hp: 16, size: 1.8, color: 0x8a4dff, name: 'DJ Overdrive', subtitle: 'Every drop is an attack: dance to his beat', arena: 13, sizeBox: [5.4, 3.2, 2.4], buildMesh: djMesh,
  description: 'Mini-boss: the rooftop DJ who turned his set into a weapon. Every attack lands on the beat (laser grids on the drop, floor waves to jump, a sweeping beam): learn the rhythm and hit him after each loop. Drops a Goal Star.' });
export const expressDef = bossCoreDef({ id: 'volt_midnight_express', label: 'The Midnight Express', franchise: 'volt', tags: ['volt', 'neon', 'train', 'maglev', 'giant'], pattern: 'machine_tender', modules: 'charge_lane, laser_grid, slam_ring, summon_adds',
  phases: 3, hp: 34, size: 3, color: 0x2a2a36, name: 'The Midnight Express', subtitle: 'Break the couplings, then derail the engine', arena: 18, sizeBox: [3.6, 3.4, 10], buildMesh: expressMesh,
  description: 'Boss: the maglev engine that runs the city loop all night and will not stop. It is armoured while its coupling generators hum: smash them first, then hit the engine. It charges down its lane, sprays bolts and calls security drones. Three phases. Drops a Goal Star.' });
export const BOSSES2 = [djDef, expressDef];

// ------------------------------------------------------------------ items
const spinWrap = (kit, child, y = 0.5) => { const s = kit.group(child); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) { /* */ } };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) { /* */ } };
const varAdd = (ctx, k, n) => { try { ctx.rules?.vars?.add?.(k, n); } catch (e) { /* */ } };
class Pick extends Collectible { constructor(part, ctx, fn, y = 0.5) { super(part, ctx, { spinRate: 2.4, bobAmp: 0.1, radius: 0.55, centerY: y }); this.fn = fn; } onCollect(ctx) { this.fn(ctx, this); } }
const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, franchise: 'volt', size: [0.9, 1.1, 0.9], ...o, tags: ['neon', 'volt', ...(o.tags || [])], colliders: () => [sensorCyl(0.5, 1.1)], create: (part, ctx) => new Pick(part, ctx, o.onCollect) });
const fxAt = (ctx, it, c, snd = 'pickup') => { const p = toWorld(it, 0, 0.5, 0); sound(ctx, snd, { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: c }); };
const until = (ctx, s) => (ctx.time ?? 0) + s;
const capsule = (kit, c, inner) => { const g = kit.group(); const sh = kit.cyl(0.22, 0.22, 0.7, ghostM(kit, c, 0.35), 14); sh.position.y = -0.35; g.add(sh); for (const y of [-0.38, 0.32]) g.add(at(kit.cyl(0.24, 0.24, 0.08, C.dark, 14), 0, y, 0)); if (inner) g.add(inner); return g; };
let chainT = -99, chainN = 0;
export const ITEMS2 = [
  item({ id: 'volt_flow_capsule', label: 'Flow Capsule', tags: ['flow', 'boost', 'capsule'], description: 'A fizzing capsule of pure momentum: +2 Flow pips at once (open Flow Gates, power Data Streams)',
    buildMesh: (part, kit) => spinWrap(kit, capsule(kit, 'magenta', at(kit.sphere(0.12, glowM(kit, 'acid', 1.3)), 0, -0.12, 0)), 0.6),
    onCollect: (ctx, it) => { addFlow(ctx, 40, 'capsule'); fxAt(ctx, it, C.magenta, 'powerup'); } }),
  item({ id: 'volt_grip_tape', label: 'Grip Tape', tags: ['wall run', 'buff', 'tape'], description: 'A roll of neon grip tape for your shoes: wall-runs (towers, up-run strips) last twice as long for 20 s',
    buildMesh: (part, kit) => { const g = kit.group(); const r = kit.torus(0.22, 0.09, glowM(kit, 'acid', 0.8)); r.position.y = -0.31; g.add(r); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { const p = ctx.player; if (p) p.voltGripUntil = until(ctx, 20); toast(ctx, 'Grip Tape: double wall-run time for 20 s'); fxAt(ctx, it, C.acid, 'powerup'); } }),
  item({ id: 'volt_rail_wax', label: 'Rail Wax', tags: ['grind', 'buff', 'wax'], description: 'A puck of glowing rail wax: grinds run 30% faster for 20 s',
    buildMesh: (part, kit) => spinWrap(kit, at(kit.cyl(0.26, 0.26, 0.14, glowM(kit, 'cyan', 0.7), 16), 0, -0.07, 0), 0.6),
    onCollect: (ctx, it) => { const p = ctx.player; if (p) p.voltWaxUntil = until(ctx, 20); toast(ctx, 'Rail Wax: faster grinds for 20 s'); fxAt(ctx, it, C.cyan, 'powerup'); } }),
  item({ id: 'volt_emp_charm', label: 'EMP Charm', tags: ['emp', 'stun', 'bots', 'charm'], description: 'A one-shot pulse charm: every bot within 14 m is stunned for 4 s the moment you grab it',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.sphere(0.2, glowM(kit, 'cyan', 1.2)), 0, -0.2, 0)); const r = neonRing(kit, 0.32, 0.03, 'violet'); r.rotation.x = Math.PI / 2; g.add(r); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { const p = ctx.player; const pos = toWorld(it, 0, 0.5, 0); let n = 0;
      try { for (const e of ctx.world?.entitiesInRadius?.(pos, 14, (e) => e && e.isEnemy && !e.dead) || []) { if ('dazedT' in e) e.dazedT = 4; if ('empT' in e) e.empT = 4; e.stopT = Math.max(e.stopT || 0, 4); n++; } } catch (e) { /* */ }
      burst(ctx, 'shock', pos, { count: 30, color: C.cyan }); sound(ctx, 'zap', { pos }); toast(ctx, n ? `EMP! ${n} bot${n > 1 ? 's' : ''} stunned` : 'EMP pulse!'); void p; } }),
  item({ id: 'volt_metro_pass', label: 'Metro Pass', tier: 1, tags: ['key', 'pass', 'subway', 'collect'], description: 'A holographic Metro Pass: sets the game flag volt_metro_pass (turnstiles, talk choices and "Make it happen" goals can check it)',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.roundedBox(0.6, 0.38, 0.04, 0.05, glowM(kit, 'cyan', 0.6)), 0, -0.19, 0)); g.add(at(kit.box(0.4, 0.06, 0.05, C.magenta), 0, 0.05, 0)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { try { ctx.rules?.flags?.set?.('volt_metro_pass', true); } catch (e) { /* */ } report(ctx, 'volt_metro_pass'); fxAt(ctx, it, C.cyan, 'key'); toast(ctx, 'Metro Pass! The turnstiles let you through.'); } }),
  item({ id: 'volt_mixtape', label: 'Mixtape', tags: ['music', 'collect', 'tape', 'secret'], description: 'A lost cassette mixtape (collectible: adds 1 to the rule counter mixtapes, counts for "collect" goals, and pumps the music up a notch)',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.roundedBox(0.6, 0.38, 0.1, 0.04, C.dark), 0, -0.19, 0)); g.add(at(kit.box(0.44, 0.16, 0.11, glowM(kit, 'magenta', 0.7)), 0, -0.1, 0)); for (const x of [-0.12, 0.12]) g.add(at(kit.cyl(0.05, 0.05, 0.12, C.light, 10), x, -0.04, 0)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { varAdd(ctx, 'mixtapes', 1); report(ctx, 'volt_mixtape'); try { const v = +(ctx.rules?.vars?.get?.('mixtapes') || 1); ctx.music?.intensity?.(Math.min(1, 0.4 + v * 0.15)); } catch (e) { /* */ } fxAt(ctx, it, C.magenta, 'coin'); toast(ctx, 'Mixtape found!'); } }),
  item({ id: 'volt_chain_token', label: 'Chain Token', tags: ['flow', 'chain', 'combo', 'collect', 'line'], size: [0.8, 1, 0.4], description: 'A neon ring token. Grab them in a quick chain (each within 1.5 s of the last) to build the rule counter chain and pour on Flow; a slow grab restarts the chain. Lay them along a line through a course',
    buildMesh: (part, kit) => { const g = kit.group(); const r = kit.torus(0.3, 0.06, glowM(kit, 'acid', 1.2)); r.position.y = -0.36; g.add(r); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { const t = ctx.time ?? 0; chainN = t >= chainT && t - chainT <= 1.5 ? chainN + 1 : 1; chainT = t; try { ctx.rules?.vars?.set?.('chain', chainN); } catch (e) { /* */ } addFlow(ctx, 6 + Math.min(14, chainN * 2), 'chain'); report(ctx, 'volt_chain_token');
      const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1 + Math.min(1, chainN * 0.08) }); burst(ctx, 'sparkle', p, { count: 6, color: C.acid }); } }),
];
