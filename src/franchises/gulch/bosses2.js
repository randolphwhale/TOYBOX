// gulch Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and the defeat
// channel; the values below are the defs' prop defaults (makers can still retune them). Plus four Wave 4 items.
//   Ticket Inspector Gage (mini-boss, conductor pattern): every attack lands on the beat of his punch clock.
//   The Overland Juggernaut (boss, chase pattern, 3 phases): a runaway armoured locomotive-on-legs; it opens up only after its charge
//   crashes into a wall: lure it into the canyon sides.
import { bossCoreDef } from '../../parts/kit_combat.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C, G, at, cog, topHat, stack, bulb, cylZ, wagonWheel, rivetRow, gauge, stache, ballC } from './models.js';

function gageMesh(part,kit,coat=0x2a3a5a) {
  const F = G(kit); const g = kit.group(); const s = 1.1;
  g.add(at(kit.roundedBox(1.1 * s, 1.3 * s, 0.8 * s, 0.25, coat), 0, 0.5 * s)); for (const sx of [-1, 1]) g.add(at(kit.cyl(0.14, 0.14, 0.6 * s, C.black, 8), sx * 0.3 * s, 0, 0));
  g.add(at(kit.box(0.08, 1.1 * s, 0.05, C.brass), 0, 0.6 * s, 0.41 * s)); for (let i = 0; i < 4; i++) g.add(at(ballC(kit, 0.05, C.brass), 0.18, 0.75 * s + i * 0.22, 0.42 * s));
  g.add(at(kit.sphere(0.42 * s, 0xf0c8a0), 0, 1.75 * s)); g.add(at(stache(kit, 0.5), 0, 1.98 * s, 0.4 * s)); const e = F.eyes('angry'); e.position.set(0, 2.15 * s, 0.38 * s); e.scale.setScalar(0.6); g.add(e);
  g.add(at(kit.cyl(0.42, 0.45, 0.3, coat, 16), 0, 2.45 * s)); g.add(at(kit.box(0.6, 0.06, 0.4, C.black), 0, 2.45 * s, 0.3)); g.add(at(kit.box(0.3, 0.12, 0.05, C.brass), 0, 2.6 * s, 0.43));
  const clock = gauge(kit, 0.3); clock.g.position.set(-0.75 * s, 1.0 * s, 0.2); g.add(clock.g); g.add(at(kit.cyl(0.05, 0.05, 0.6, C.brass, 6), -0.75 * s, 0.4 * s, 0.2));
  const clockHand=clock.needle;
  // Counterweight on the left and a working brass punch in the right hand.
  g.add(at(kit.cyl(.14,.16,.64,coat,10),-.81,1.16,.06,0,0,-.46));
  const arm=kit.group();arm.position.set(.54,1.77,.05);g.add(arm);
  arm.add(at(kit.cyl(.14,.16,.57,coat,10),0,-.57,0));
  arm.add(at(kit.sphere(.16,C.cream),0,-.75,.05));
  arm.add(at(kit.box(.36,.05,.34,C.brass),0,-.56,.27));
  const jaw=at(kit.box(.36,.07,.34,C.brass),0,-.39,.27);arm.add(jaw);
  const ticket=at(kit.box(.26,.025,.44,C.cream),0,-.51,.42);arm.add(ticket);
  ticket.add(at(kit.box(.22,.01,.06,C.red),0,.025,.13));
  g.userData.poseBoss=({clock,step,speed,tick,wind,strike,open})=>{
    clockHand.rotation.z=1.14*Math.cos(clock*Math.PI*2)-.28*wind;
    arm.rotation.x=-.52-.6*wind+.35*strike;
    arm.rotation.z=.32+.23*wind-.2*open;
    jaw.position.y=-.39-.12*Math.max(tick,strike);
    ticket.position.z=.45-.1*wind+.14*strike;
    g.rotation.z=.042*Math.sin(step)*speed+.028*tick-.14*open;
  };
  return g;
}
function juggernautMesh(part,kit,plate=C.black) {
  const F = G(kit); const g = kit.group();
  const legs=[],wheels=[];
  for(const x of [-.9,.9])for(const z of [-1,1]){
    const leg=kit.group();g.add(leg);leg.position.set(x,0,z);
    leg.add(kit.box(.4,1.4,.4,C.iron));
    leg.add(at(kit.roundedBox(.6,.3,.8,.08,C.black),0,0,.1));
    legs.push({leg,z,sign:Math.sign(x*z)});
  }
  const boiler = cylZ(kit, 1.0, 3.4, plate, 18); boiler.position.set(0, 2.2, 0.2); g.add(boiler); for (const z of [-1, 0.2, 1.4]) g.add(at(cylZ(kit, 1.04, 0.14, C.brass, 18), 0, 2.2, z));
  g.add(at(kit.roundedBox(2.4, 1.0, 3.4, 0.1, C.rustDark), 0, 1.2, 0)); g.add(rivetRow(kit, 2.2, 1.9, 1.72, 7)); g.add(at(stack(kit, 0.35, 1.3, C.black, C.brass), 0, 3.1, 1.2));
  const cc = kit.wedge(2.4, 0.9, 1.1, C.red); cc.rotation.y = Math.PI; cc.position.set(0, 0.7, 2.25); g.add(cc); g.add(at(bulb(kit, 0.28, 0xfff0b0), 0, 2.4, 1.95));
  for (const sx of [-1, 1]) { const w = wagonWheel(kit, 0.75, 0.12, C.red, C.brass); w.position.set(sx * 1.3, 1.6, -0.4); g.add(w);wheels.push(w); }
  const e = F.eyes('angry'); e.position.set(0, 2.65, 1.75); e.scale.setScalar(1.1); g.add(e); g.add(at(cog(kit, 0.5, 0.14), 0, 2.2, -1.6));
  const puffs=[];
  for(let i=0;i<3;i++){
    const puff=kit.sphere(.24,kit.mat(C.cream,{transparent:true,opacity:.65,depthWrite:false}));
    puff.visible=false;g.add(puff);puffs.push(puff);
  }
  g.userData.poseBoss=({step,speed,wind,charge,strike,t,open})=>{
    for(const w of wheels)w.rotation.x=step*1.5;
    for(const {leg,z,sign} of legs){
      leg.position.y=Math.max(0,Math.sin(step)*sign)*.29*speed;
      leg.position.z=z+.26*speed*Math.cos(step)*sign;
    }
    cc.position.y=.7-.25*wind+.18*open;
    cc.rotation.x=charge?-.11:.1*strike;
    puffs.forEach((p,i)=>{
      p.visible=charge||speed>.25||wind>.2;
      const u=(t*(charge?2:1)+i/3)%1;
      p.position.set(.07*Math.sin(i+t*3),4.35+u*.95,1.2-u*u*(charge?2.4:.65));
      p.scale.setScalar(.3+u*1.7);
      p.material.opacity=(1-u)*.69;
    });
  };
  return g;
}
export const gageDef = bossCoreDef({ id: 'gulch_inspector_gage', label: 'Ticket Inspector Gage', franchise: 'gulch', tags: ['gulch', 'western', 'miniboss', 'train', 'rhythm'], pattern: 'conductor', modules: 'floor_wave, bullet_fan, charge_lane',
  phases: 1, hp: 14, size: 1.6, color: 0x2a3a5a, name: 'Ticket Inspector Gage', subtitle: 'No ticket, no ride: every punch lands on the beat', arena: 12, sizeBox: [1.8, 3, 1.4], buildMesh: gageMesh, meshScale:.89, bodyHeight:2.52,
  description: 'Mini-boss: the clockwork ticket inspector of the Brasswater line. Every attack lands on the beat of his punch clock (jump the floor waves, dodge the hole-punch fans, side-step his charge) and he opens up after each loop. Drops a Goal Star.' });
export const juggernautDef = bossCoreDef({ id: 'gulch_overland_juggernaut', label: 'The Overland Juggernaut', franchise: 'gulch', tags: ['gulch', 'western', 'train', 'giant'], pattern: 'chase', modules: 'charge_lane, floor_wave, lob_barrage, slam_ring',
  phases: 3, hp: 36, size: 3, color: 0x2a2228, name: 'The Overland Juggernaut', subtitle: 'A runaway engine on iron legs: make it crash into the walls', arena: 18, sizeBox: [3, 4, 5], buildMesh: juggernautMesh, meshScale:.88, bodyHeight:3.14,
  description: 'Boss: a runaway armoured locomotive that walked off its rails. It guards the front of a charge. Lure it into a canyon wall to crack its guard and double your damage. Each phase brings heavier volleys of coal and ground-shaking slams. Drops a Goal Star.' });
export const BOSSES2 = [gageDef, juggernautDef];

// ------------------------------------------------------------------ items
const spinWrap = (kit, child, y = 0.5) => { const s = kit.group(child); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
class Pick extends Collectible { constructor(part, ctx, fn, y = 0.5) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.1, radius: 0.55, centerY: y }); this.fn = fn; } onCollect(ctx) { this.fn(ctx, this); } }
const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, franchise: 'gulch', size: [0.9, 1.1, 0.9], ...o, tags: ['western', 'gulch', ...(o.tags || [])], colliders: () => [sensorCyl(0.5, 1.1)], create: (part, ctx) => new Pick(part, ctx, o.onCollect) });
export const ITEMS2 = [
  item({ id: 'gulch_mail_sack', label: 'Mail Sack', tags: ['delivery', 'collect', 'mail'], description: 'A sack of Brasswater mail (counts for "collect" objectives and adds 1 to the rule counter mail). Great for delivery runs',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.blob(0.32, 0xc8b89a, undefined, 1, 1.2, 0.9), 0, -0.35)); g.add(at(kit.cyl(0.12, 0.08, 0.12, C.leather, 8), 0, 0.38)); g.add(at(kit.box(0.3, 0.2, 0.02, C.cream), 0, -0.05, 0.28)); g.add(at(kit.box(0.08, 0.08, 0.03, C.red), 0, -0.05, 0.3)); return spinWrap(kit, g, 0.55); },
    onCollect: (ctx, it) => { try { ctx.rules?.vars?.add?.('mail', 1); } catch (e) {} report(ctx, 'gulch_mail_sack'); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'pickup', { pos: p }); burst(ctx, 'sparkle', p, { count: 6, color: C.cream }); } }),
  item({ id: 'gulch_ore_chunk', label: 'Copper Ore', tags: ['ore', 'cargo', 'tycoon', 'collect'], description: 'A chunk of copper ore: loads 1 crate into your wagon (rule counter cargo) if there is room, else it is worth 2 coins',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.blob(0.28, C.rustDark, undefined, 1.2, 0.8, 1), 0, -0.25)); for (let i = 0; i < 4; i++) g.add(at(kit.sphere(0.07, C.brass, { emissive: C.brass, emissiveIntensity: 0.3 }), Math.sin(i * 1.7) * 0.2, -0.1 + (i % 2) * 0.1, Math.cos(i * 1.7) * 0.2)); return spinWrap(kit, g, 0.5); },
    onCollect: (ctx, it) => { const V = ctx.rules?.vars; let loaded = false; try { if (V && V.get('cargo') < (V.get('cargoMax') || 3)) { V.add('cargo', 1); loaded = true; } } catch (e) {} if (!loaded) try { ctx.game?.addCoins?.(2); } catch (e) {} report(ctx, 'gulch_ore_chunk'); sound(ctx, 'coin', { pos: toWorld(it, 0, 0.5, 0), pitch: 0.7 }); } }),
  item({ id: 'gulch_train_ticket', label: 'Golden Ticket', tier: 1, tags: ['ticket', 'collect', 'key', 'rail'], description: 'A punched golden ticket for the Brasswater line: sets the game flag gulch_ticket (doors, talk choices and "Make it happen" objectives can check it)',
    buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.roundedBox(0.6, 0.34, 0.04, 0.04, C.gold, { emissive: C.gold, emissiveIntensity: 0.35 }), 0, -0.17)); for (const x of [-0.18, 0, 0.18]) g.add(at(kit.cyl(0.04, 0.04, 0.05, C.black, 8), x, 0.05, 0, Math.PI / 2, 0, 0)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { try { ctx.rules?.flags?.set?.('gulch_ticket', true); } catch (e) {} report(ctx, 'gulch_train_ticket'); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.gold }); toast(ctx, 'Golden Ticket! All aboard.'); } }),
  item({ id: 'gulch_canteen', label: 'Desert Canteen', tags: ['heal', 'heart', 'water'], description: 'A dented canteen of cool spring water: restores 2 hearts',
    buildMesh: (part, kit) => { const g = kit.group(); const b = kit.cyl(0.3, 0.3, 0.14, C.steel, 16); b.rotation.x = Math.PI / 2; b.position.set(0, 0, -0.07); g.add(b); g.add(at(kit.cyl(0.07, 0.07, 0.16, C.brass, 8), 0, 0.28)); g.add(at(kit.torus(0.3, 0.025, C.leather), 0, -0.33, 0)); return spinWrap(kit, g, 0.6); },
    onCollect: (ctx, it) => { try { ctx.game?.heal?.(2); } catch (e) {} const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'splash', p, { count: 6 }); } }),
];
