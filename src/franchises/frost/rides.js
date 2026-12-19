// frost rides + people: mounts (Woolly Yak, Husky Team Sled, Toboggan, Snow Hare), crafts (Snow Skimmer, Aurora Moth),
// costumes (Alpine Yodeler, Yeti Onesie, Slalom Racer) and townsfolk (Granny Marzipan the cocoa lady, Fiddler Fennick).
// Sled feel: sled mounts pick up speed downhill along their heading and coast on snow and ice (momentum kept).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped, legPivot } from '../../systems/mounts.js';
import { defineNPC } from '../../systems/npc.js';
import { T, C, ball, glowM, iceM, sledMesh, skis, beanie, scarf, yetiBody } from './models.js';
import { warm } from './foe.js';

const _f = new THREE.Vector3(), _p = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };

// wrap a mount def: extra per-step behaviour after the Mount's own think (sled physics, warm rider)
function withThink(def, extra) {
  if (!def) return def; const base = def.create;
  def.create = (part, ctx) => { const m = base(part, ctx); const th = m.think.bind(m); m.think = (dt, c) => { th(dt, c); try { extra(m, dt, c || ctx); } catch (e) { if (!m._fe) { m._fe = true; console.error(e); } } }; return m; };
  return def;
}
// downhill acceleration along the heading + coasting; k = slope gain, max speed, friction on flat
function sledStep(m, dt, ctx, k = 26, max = 24, fric = 1.5) {
  if (!m.ridden) return; const b = m.body; if (!b.grounded) return;
  const n = b.groundNormal; const g = m.rec.gait;
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
  const down = n ? n.x * fx + n.z * fz : 0; // > 0 when the ground falls away ahead
  const ice = !!b.groundCollider?.flags?.ice;
  if (down > 0.02) { m.speed = Math.min(max, m.speed + down * k * dt); m._momT = 0.25; }
  else if (m.speed > g.run * 0.9) { m.speed = Math.max(0, m.speed - (ice ? fric * 0.3 : fric) * dt + Math.min(0, down) * k * dt); m._momT = 0.25; }
  b.vel.x = fx * m.speed; b.vel.z = fz * m.speed;
  if (m.speed > 6 && Math.random() < dt * 14) safe(() => ctx.particles.burst('snowpuff', _p.set(m.pos.x - fx * 0.8, m.pos.y + 0.1, m.pos.z - fz * 0.8), { count: 1, size: 0.7 }));
}
const fwdOf = (m) => _f.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
const arc = (m, ctx, range, deg, hit) => safe(() => ctx.combat.meleeArc(_p.copy(m.pos).addScaledVector(fwdOf(m), m.body.radius * 0.5).setY(m.pos.y + 0.2), m.yaw, { range: m.body.radius + range, arcDeg: deg, height: m.body.height + 0.6, hit: { ...hit, from: ctx.player }, owner: m })) || [];

// ------------------------------------------------------------------ mounts
const MD = (spec) => defineMount({ franchise: 'frost', ...spec, tags: ['frost', ...(spec.tags || [])] });

export const woollyYak = withThink(MD({ id: 'frost_woolly_yak', label: 'Woolly Yak', tier: 1, tags: ['yak', 'beast', 'warm', 'plow'], radius: 0.95, height: 1.9, seat: [0, 1.75, -0.1], protectsPlayer: true,
  description: 'Shaggy, sure-footed and toasty: riding it keeps you warm in blizzards. Attack = snowplow headbutt that bowls foes over and kicks up snowballs.',
  gait: { walk: 4, run: 9, accel: 18, turn: 3.8 }, jump: { vel: 11 }, swim: 'none', abilityCd: 1,
  ability: (m, ctx) => { arc(m, ctx, 2, 110, { kind: 'blunt', damage: 2, knock: 12 }); const f = fwdOf(m); m.body.vel.x += f.x * 6; m.body.vel.z += f.z * 6; m._snapT = 0.3; m.sfx('roar', { pitch: 0.6 }); safe(() => ctx.particles.burst('snowpuff', m.pos.clone().addScaledVector(f, 1.5).setY(m.pos.y + 0.4), { count: 14 }));
    if (Math.random() < 0.5) safe(() => ctx.spawn('frost_snowball', { pos: [m.pos.x + f.x * 2, m.pos.y + 0.6, m.pos.z + f.z * 2], vel: [f.x * 6, 3, f.z * 6] })); return 1; },
  buildMesh: (kit) => { const root = buildQuadruped(kit, { len: 1.9, wid: 1.1, hgt: 0.95, legH: 0.7, legR: 0.16, color: 0x7a5a42, dark: 0x3a2a1e, belly: 0x5e4433, head: { r: 0.42, y: 0.7, z: 0.1, ears: true, snout: true, snoutColor: 0x4a3626 }, tail: { len: 0.4, r: 0.12 }, saddle: C.wool });
    const body = root.getObjectByName('body'); const head = root.getObjectByName('head');
    for (let i = 0; i < 10; i++) { const f = kit.blob(0.32, i % 2 ? 0x8a6a50 : 0x6e503a, undefined, 1, 1.3, 1); f.position.set((i % 2 ? 1 : -1) * 0.45, -0.45, -0.8 + (i >> 1) * 0.4); body?.add(f); }
    if (head) for (const sx of [-1, 1]) { const h = kit.cone(0.08, 0.55, C.horn, 7); h.position.set(sx * 0.38, -0.1, 0); h.rotation.z = -sx * 1.1; head.add(h); }
    const blanket = kit.roundedBox(1.15, 0.12, 0.9, 0.05, C.wool); blanket.position.set(0, 0.5, -0.1); body?.add(blanket); for (let i = 0; i < 5; i++) { const s = kit.box(0.12, 0.13, 0.92, i % 2 ? C.cream : C.aurora); s.position.set(-0.46 + i * 0.23, 0.51, -0.1); body?.add(s); }
    const bell = kit.cyl(0.08, 0.12, 0.16, C.gold, 10); bell.position.set(0, 0.0, 1.05); body?.add(bell);
    return root; } }), (m, dt, ctx) => { if (m.ridden) { const w = ctx.weather; if (w?.cold && w.warmth < 1) w.warmth = Math.min(1, w.warmth + dt * 0.04); } });

function huskySledMesh(kit) {
  const root = kit.group(); const sled = sledMesh(kit, 1.0, 1.8, C.wool); sled.position.z = -0.6; root.add(sled);
  const back = kit.roundedBox(0.9, 0.5, 0.1, 0.04, C.wood); back.position.set(0, 0.25, -1.45); root.add(back);
  const blanket = kit.roundedBox(0.9, 0.08, 0.9, 0.04, C.aurora); blanket.position.set(0, 0.26, -0.6); root.add(blanket);
  // two huskies harnessed in front (shared leg pivots animate the front dog)
  for (const [i, sx] of [[0, -0.35], [1, 0.35]]) {
    const dog = kit.group(); dog.position.set(sx, 0, 1.1); root.add(dog);
    const body = kit.roundedBox(0.36, 0.34, 0.8, 0.15, 0x5a6470); body.position.y = 0.42; dog.add(body); const belly = kit.roundedBox(0.3, 0.16, 0.7, 0.07, C.snow); belly.position.y = 0.4; dog.add(belly);
    const head = kit.group(); head.name = i === 0 ? 'head' : ''; head.position.set(0, 0.8, 0.45); dog.add(head);
    const skull = kit.roundedBox(0.3, 0.28, 0.3, 0.1, 0x5a6470); head.add(skull); const mask = kit.roundedBox(0.22, 0.16, 0.24, 0.06, C.snow); mask.position.set(0, -0.02, 0.12); head.add(mask);
    const nose = ball(kit, 0.04, C.ink); nose.position.set(0, 0.06, 0.26); head.add(nose);
    for (const ex of [-1, 1]) { const ear = kit.cone(0.06, 0.16, 0x5a6470, 4); ear.position.set(ex * 0.1, 0.25, -0.04); head.add(ear); const eye = ball(kit, 0.03, 0x6fc8ff); eye.position.set(ex * 0.07, 0.17, 0.14); head.add(eye); }
    const tail = kit.blob(0.07, C.snow, undefined, 1, 1, 3); tail.position.set(0, 0.55, -0.45); tail.rotation.x = -0.8; dog.add(tail);
    const names = i === 0 ? ['legFL', 'legFR', 'legBL', 'legBR'] : ['', '', '', ''];
    [[-0.12, 0.28], [0.12, 0.28], [-0.12, -0.28], [0.12, -0.28]].forEach(([x, z], k) => { const l = legPivot(kit, names[k] || 'dl' + k, x, 0.38, z, 0.05, 0x5a6470, C.snow); dog.add(l); });
    const harness = kit.box(0.4, 0.06, 0.06, C.wool); harness.position.set(0, 0.55, 0.1); dog.add(harness);
  }
  for (const sx of [-0.35, 0.35]) { const r = kit.cyl(0.015, 0.015, 1.1, C.wool, 4); r.rotation.x = Math.PI / 2; r.position.set(sx, 0.45, 0.25); root.add(r); }
  return root;
}
export const huskySled = withThink(MD({ id: 'frost_husky_sled', label: 'Husky Team Sled', tier: 2, tags: ['sled', 'dogs', 'fast', 'snow'], radius: 0.8, height: 1.2, seat: [0, 0.5, -0.65], riderPose: 'sit',
  description: 'Two eager huskies pull your sled: very fast, wide turns, picks up speed downhill and coasts on snow. Attack = "Mush!" burst + bark that scares foes.',
  gait: { walk: 6, run: 15, accel: 22, turn: 2.6 }, jump: { vel: 9 }, swim: 'none', abilityCd: 2,
  ability: (m, ctx) => { const f = fwdOf(m); m.body.vel.x += f.x * 10; m.body.vel.z += f.z * 10; m.sfx('roar', { pitch: 2 }); m.sfx('whoosh'); arc(m, ctx, 3, 120, { kind: 'blunt', damage: 1, knock: 10 }); return 2; },
  buildMesh: huskySledMesh }), (m, dt, ctx) => sledStep(m, dt, ctx, 24, 24, 1.2));

export const toboggan = withThink(MD({ id: 'frost_toboggan', label: 'Toboggan', tier: 0, tags: ['sled', 'toboggan', 'slope'], radius: 0.55, height: 0.8, seat: [0, 0.35, -0.1], riderPose: 'sit',
  description: 'A classic red wooden toboggan: slow on the flat, but point it downhill and WHEEE! Coasts far on snow and ice. Attack = lean-hop.',
  gait: { walk: 2.5, run: 6, accel: 10, turn: 3 }, jump: { vel: 8 }, swim: 'none', abilityCd: 0.6,
  ability: (m, ctx) => { if (m.body.grounded) { m.body.vel.y = 7; m.body.grounded = false; m.sfx('jump', { pitch: 1.3 }); } return 0.6; },
  buildMesh: (kit) => { const g = kit.group(); const s = sledMesh(kit, 0.8, 1.5, C.wool); g.add(s); const curl = kit.torus(0.25, 0.06, C.wood); curl.rotation.y = Math.PI / 2; curl.position.set(0, 0.25, 0.75); g.add(curl); const rope = kit.torus(0.2, 0.02, C.gold); rope.rotation.x = Math.PI / 2; rope.position.set(0, 0.35, 0.65); g.add(rope); return g; } }),
  (m, dt, ctx) => sledStep(m, dt, ctx, 34, 26, 1.0));

export const snowHare = MD({ id: 'frost_snow_hare', label: 'Snow Hare', tier: 1, tags: ['hare', 'jump', 'agile'], radius: 0.6, height: 1.4, seat: [0, 1.15, -0.15],
  description: 'A giant fluffy snow hare: huge double jumps and a stomping thump attack.',
  gait: { walk: 5, run: 12, accel: 34, turn: 7 }, jump: { vel: 17, airJumps: 1 }, swim: 'none', abilityCd: 1, ability: 'stomp', stompRadius: 3.5,
  buildMesh: (kit) => { const root = buildQuadruped(kit, { len: 1.1, wid: 0.75, hgt: 0.8, legH: 0.5, legR: 0.13, color: C.fur, dark: C.furShade, head: { r: 0.32, y: 0.95, z: 0, ears: false }, tail: false, saddle: C.aurora });
    const head = root.getObjectByName('head'); if (head) for (const sx of [-1, 1]) { const ear = kit.blob(0.09, C.fur, undefined, 1, 4, 0.6); ear.position.set(sx * 0.12, 0.15, -0.1); ear.rotation.z = -sx * 0.2; head.add(ear); const inr = kit.blob(0.05, C.auroraP, undefined, 1, 4, 0.4); inr.position.set(sx * 0.12, 0.2, -0.05); inr.rotation.z = -sx * 0.2; head.add(inr); }
    const body = root.getObjectByName('body'); const tail = ball(kit, 0.16, C.snow); tail.position.set(0, 0.45, -0.6); body?.add(tail); return root; } });

// ------------------------------------------------------------------ crafts
export const snowSkimmer = defineCraft({ id: 'frost_snow_skimmer', franchise: 'frost', label: 'Snow Skimmer', model: 'hover', tier: 2, tags: ['frost', 'hover', 'snowmobile'],
  description: 'A festival hover-skimmer that zips just above the snow (jump = rise, crouch = sink). Attack = snowball blaster.',
  speed: { min: 0, cruise: 15, boost: 24 }, turn: { yaw: 2.1, pitch: 1 }, hull: 6, radius: 1, height: 0.9, seat: [0, 0.85, -0.2],
  weapons: [{ projectile: 'frost_snowball_p', rate: 4, mounts: [[-0.45, 0.6, 1.2], [0.45, 0.6, 1.2]] }],
  buildMesh: (kit) => { const root = kit.group(); const vis = kit.group(); vis.name = 'vis'; root.add(vis); const F = T(kit);
    const hull = F.panel(1.3, 0.45, 2.4, C.wool, 0.18); hull.position.y = 0.2; vis.add(hull); const nose = kit.cone(0.6, 0.7, C.wool, 10); nose.rotation.x = Math.PI / 2; nose.scale.y = 0.6; nose.position.set(0, 0.42, 1.45); vis.add(nose);
    const stripe = kit.box(1.32, 0.1, 2.2, C.snow); stripe.position.y = 0.45; vis.add(stripe); const seat = F.panel(0.8, 0.2, 0.9, C.ink, 0.06); seat.position.set(0, 0.65, -0.3); vis.add(seat);
    const shield = kit.box(0.9, 0.4, 0.05, iceM(kit, C.ice, 0.6)); shield.position.set(0, 0.85, 0.55); shield.rotation.x = -0.4; vis.add(shield);
    for (const sx of [-1, 1]) { const ski = kit.roundedBox(0.15, 0.06, 2.2, 0.03, C.metal); ski.position.set(sx * 0.55, 0, 0); vis.add(ski); const th = kit.cyl(0.18, 0.14, 0.3, glowM(kit, C.aurora, 1), 10); th.rotation.x = Math.PI / 2; th.position.set(sx * 0.35, 0.35, -1.25); th.name = 'thrust'; vis.add(th); }
    return root; } });
export const auroraMoth = defineCraft({ id: 'frost_aurora_moth', franchise: 'frost', label: 'Aurora Moth', model: 'heli', tier: 3, tags: ['frost', 'flying', 'moth', 'aurora'],
  description: 'A gentle giant moth with wings of northern light: hover-fly anywhere (jump = up, crouch = down). Attack = aurora sparks.',
  speed: { min: 0, cruise: 11, boost: 18 }, turn: { yaw: 2.2, pitch: 1.2 }, hull: 5, radius: 1, height: 1, seat: [0, 1.0, -0.2],
  weapons: [{ projectile: 'frost_aurora_bolt', rate: 3, mounts: [[0, 0.8, 1]] }],
  buildMesh: (kit) => { const root = kit.group(); const vis = kit.group(); vis.name = 'vis'; root.add(vis);
    const thorax = kit.blob(0.35, C.fur, undefined, 1, 0.9, 1.5); thorax.position.set(0, 0.45, 0); vis.add(thorax); const head = ball(kit, 0.25, C.furShade); head.position.set(0, 0.75, 0.6); vis.add(head);
    for (const sx of [-1, 1]) { const ant = kit.cyl(0.015, 0.015, 0.5, C.ink, 4); ant.position.set(sx * 0.1, 0.9, 0.7); ant.rotation.set(0.5, 0, -sx * 0.4); vis.add(ant); const eye = ball(kit, 0.09, glowM(kit, C.aurora, 0.6)); eye.position.set(sx * 0.14, 0.8, 0.78); vis.add(eye); }
    [[C.aurora, 0.25, 1.7], [C.auroraV, -0.2, 1.3]].forEach(([c, z, len]) => { for (const sx of [-1, 1]) { const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.25, 0.7, z); const m = kit.blob(0.4, kit.mat(c, { emissive: c, emissiveIntensity: 0.7, transparent: true, opacity: 0.7 }), undefined, len / 0.8, 0.05, 0.9); m.position.x = sx * len * 0.5; m.castShadow = false; w.add(m); vis.add(w); } });
    const saddle = kit.roundedBox(0.5, 0.1, 0.5, 0.04, C.wool); saddle.position.set(0, 0.92, -0.2); vis.add(saddle);
    return root; } });

// ------------------------------------------------------------------ costumes
export const yodelerCostume = defineCostume({ id: 'frost_alpine_yodeler', franchise: 'frost', label: 'Alpine Yodeler', colors: { body: C.pine, accent: C.cream, skin: 0xffd6a8, trim: C.wool },
  hat: (kit) => { const g = kit.group(); const brim = kit.cyl(0.36, 0.38, 0.04, C.pine, 16); g.add(brim); const crown = kit.cyl(0.2, 0.25, 0.28, C.pine, 14); g.add(crown); const band = kit.cyl(0.255, 0.255, 0.06, C.wool, 14); band.position.y = 0.03; g.add(band); const f = kit.box(0.03, 0.3, 0.08, C.gold); f.position.set(0.24, 0.2, 0); f.rotation.z = -0.4; g.add(f); return g; },
  back: (kit) => { const g = kit.group(); const tube = kit.cyl(0.04, 0.08, 1.1, C.wood, 8); tube.position.set(0, -0.9, -0.05); tube.rotation.z = 0.3; g.add(tube); const bell = kit.cone(0.14, 0.2, C.wood, 10); bell.rotation.x = Math.PI; bell.position.set(0.28, -0.98, -0.05); g.add(bell); return g; } });
export const yetiCostume = defineCostume({ id: 'frost_yeti_onesie', franchise: 'frost', label: 'Yeti Onesie', colors: { body: C.fur, accent: 0x7fb8e0, skin: 0xffd6a8, trim: C.furShade },
  hat: (kit) => { const g = kit.group(); const hood = kit.blob(0.34, C.fur, undefined, 1.05, 0.85, 1.05); hood.position.y = -0.12; g.add(hood); for (const sx of [-1, 1]) { const h = kit.cone(0.06, 0.2, C.horn, 6); h.position.set(sx * 0.22, 0.3, 0); h.rotation.z = -sx * 0.5; g.add(h); } for (let i = 0; i < 5; i++) { const t = kit.cone(0.06, 0.14, C.furShade, 5); t.position.set(-0.2 + i * 0.1, 0.25, 0.25); t.rotation.x = 0.4; g.add(t); } return g; },
  back: (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const t = kit.blob(0.12, C.furShade, undefined, 1, 1.4, 0.6); t.position.set(-0.15 + (i % 2) * 0.3, -0.4 - (i >> 1) * 0.3, -0.05); g.add(t); } return g; } });
export const racerCostume = defineCostume({ id: 'frost_slalom_racer', franchise: 'frost', label: 'Slalom Racer', colors: { body: C.wool, accent: C.snow, skin: 0xffd6a8, trim: C.gold },
  hat: (kit) => { const g = kit.group(); const helm = kit.blob(0.31, C.wool, undefined, 1, 0.85, 1.05); helm.position.y = -0.08; g.add(helm); const goggles = kit.box(0.42, 0.12, 0.1, glowM(kit, C.gold, 0.5)); goggles.position.set(0, 0.06, 0.26); g.add(goggles); const strap = kit.cyl(0.32, 0.32, 0.06, C.ink, 16); strap.position.y = 0.06; g.add(strap); return g; },
  back: (kit) => { const s = skis(kit, 1.2, C.wool); s.rotation.x = Math.PI / 2; s.position.set(0, -0.6, -0.12); return kit.group(s); } });

// ------------------------------------------------------------------ townsfolk
export const grannyNpc = defineNPC({ id: 'npc_frost_granny', franchise: 'frost', label: 'Granny Marzipan',
  look: { shape: 'stout', body: C.wool, legs: C.woolDark, sleeves: C.cream, accent: C.gold, hat: 'beanie', hatC: C.cream, hatC2: C.wool, hair: 0xe8e8ee, extras: ['apron', 'scarf'], apron: C.cream, scarfC: C.aurora, prop: 'mug', skin: 0xffd9b3 },
  idle: 'sway', voice: { pitch: 0.92, rate: 0.9 }, bark: 'Cocoa! Hot cocoa!', height: 1.4, tags: ['frost', 'cocoa', 'vendor'],
  description: 'Granny Marzipan runs the cocoa stand. She warms you up and frets about her grandmother, the glacier.',
  lines: 'Brr! Come here, dearie, you look frozen solid.|My cocoa keeps the frost out of your toes. Campfires help too!|When the blizzard blows, your warmth drains away. Stay near something toasty.|Could you fetch me three snowflakes for the festival cakes? {Of course!>A>Bless you, dearie!}{Maybe later}' });
export const fiddlerNpc = defineNPC({ id: 'npc_frost_fiddler', franchise: 'frost', label: 'Fiddler Fennick',
  look: { shape: 'tall', body: C.pine, legs: C.ink, sleeves: C.pine, accent: C.wool, hat: 'cowboy', hatC: C.pine, hatC2: C.wool, hair: 0xc8873a, extras: ['mustache', 'vest', 'scarf'], vestC: C.wool, scarfC: C.gold, prop: 'flag', skin: 0xf2c19a },
  idle: 'tap', voice: { pitch: 1.1, rate: 1.15 }, bark: 'Yodel-ay-ee-hoo!', height: 1.7, tags: ['frost', 'music', 'festival'],
  description: 'The festival fiddler: knows every yodel, every slope and every secret of Frostfiddle Peaks.',
  lines: 'Welcome to the Frostfiddle Festival! Fiddles, sleds and snowball fights!|Roll a snowball across fresh snow and watch it GROW. Big ones make fine platforms.|Stack three big snowballs on the golem plinth and you get a frosty friend!|Grandmother Glacier only feels heat. The old sun mirrors still work... {Tell me more>>Step on a mirror\'s pedal and it bounces sunlight at the nearest ice. Aim for her glowing joints!}{Got it}' });

export const MOUNTS = [woollyYak, huskySled, toboggan, snowHare, snowSkimmer, auroraMoth].filter(Boolean);
export const COSTUMES = [yodelerCostume, yetiCostume, racerCostume].filter(Boolean);
export const NPCS = [grannyNpc, fiddlerNpc].filter(Boolean);
