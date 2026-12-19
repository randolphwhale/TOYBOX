// gloom mounts (defineMount), flying craft (defineCraft) and costumes (defineCostume).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped, buildBiped, buildWings, legPivot } from '../../systems/mounts.js';
import { GL, gk, emis, ghostMat, pumpkin, ghost, wisp, batWings } from './models.js';
import { fearEnemy } from './enemies_base.js';

const FR = 'gloom';
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };

// ---------------------------------------------------------------- flying broomstick (free flight)
export const broom = defineCraft({
  id: 'gloom_broomstick', franchise: FR, label: 'Broomstick', model: 'broom', speed: { min: 0, cruise: 13, boost: 22 }, turn: { yaw: 2.2, pitch: 1.2 }, hull: 4, vtol: true, radius: 0.8, height: 0.9, tier: 0, tags: ['broom', 'witch', 'fly'],
  description: 'Hop on for free flight: jump = rise, crouch = sink, attack flicks wisps',
  weapons: [{ projectile: 'gloom_wisp_bolt', rate: 3, mounts: [[0, 0.55, 1.3]] }],
  buildMesh: (kit) => {
    const F = gk(kit); const vis = kit.group(); vis.name = 'vis';
    const stick = kit.cyl(0.06, 0.07, 2.4, F.m(GL.wood), 8); stick.rotation.x = Math.PI / 2; stick.position.set(0, 0.55, -1.0); vis.add(stick);
    const knob = kit.sphere(0.09, F.m(GL.woodDark)); knob.position.set(0, 0.46, 1.42); vis.add(knob);
    const curl = kit.torus(0.1, 0.03, F.m(GL.woodDark)); curl.position.set(0, 0.55, 1.35); curl.rotation.y = Math.PI / 2; vis.add(curl);
    const bristle = kit.cone(0.4, 1.0, F.m(GL.gold), 10); bristle.rotation.x = Math.PI / 2; bristle.position.set(0, 0.55, -1.9); vis.add(bristle);
    for (const z of [-0.98, -0.82]) { const band = kit.cyl(0.13, 0.13, 0.08, F.m(z < -0.9 ? GL.violet : GL.pumpkin), 10); band.rotation.x = Math.PI / 2; band.position.set(0, 0.55, z); vis.add(band); }
    const charm = pumpkin(kit, F, 0.09); charm.position.set(0.12, 0.3, 0.9); vis.add(charm);
    const w = wisp(kit, F, 0.07); w.position.set(-0.15, 0.7, 1.1); w.name = 'thrust'; vis.add(w);
    const trail = kit.sparkleRing(0.3, GL.slime); trail.rotation.x = Math.PI / 2; trail.position.set(0, 0.55, -2.0); vis.add(trail);
    return kit.group(vis);
  },
});
// giant bat craft (heli-style hover flight)
export const giantBat = defineCraft({
  id: 'gloom_giant_bat', franchise: FR, label: 'Giant Bat', model: 'hover', speed: { min: 0, cruise: 11, boost: 18 }, turn: { yaw: 2.4, pitch: 1.2 }, hull: 6, vtol: true, radius: 1.2, height: 1.4, tier: 2, tags: ['bat', 'fly', 'creature'],
  description: 'Cuddly giant bat you can fly: jump = flap up, crouch = glide down, attack = echo screech (homing friend-bats)',
  weapons: [{ projectile: 'gloom_friend_bat', rate: 2, mounts: [[0, 1.0, 1.0]] }],
  buildMesh: (kit) => {
    const F = gk(kit); const vis = kit.group(); vis.name = 'vis';
    const body = kit.blob(0.6, F.m(GL.violet), undefined, 1, 0.9, 1.2); body.position.y = 0.3; vis.add(body);
    const belly = kit.blob(0.45, F.m(GL.lilac), undefined, 1, 0.8, 1); belly.position.set(0, 0.32, 0.3); vis.add(belly);
    for (const sx of [-1, 1]) { const ear = kit.cone(0.16, 0.45, F.m(GL.violet), 5); ear.position.set(sx * 0.3, 1.25, 0.2); ear.rotation.z = -sx * 0.3; vis.add(ear); }
    const e = F.eyes('round'); e.position.set(0, 1.0, 0.62); vis.add(e);
    for (const sx of [-1, 1]) { const f = kit.cone(0.04, 0.1, F.m(0xffffff), 4); f.rotation.x = Math.PI; f.position.set(sx * 0.08, 0.72, 0.66); vis.add(f); }
    const ws = batWings(kit, F, 1.6, GL.plum); ws.forEach((w, i) => { w.position.set((i ? 1 : -1) * 0.45, 0.9, 0); w.name = 'rotor_' + i; vis.add(w); });
    const saddle = F.panel(0.6, 0.12, 0.6, GL.red, 0.05); saddle.position.set(0, 1.28, -0.2); vis.add(saddle);
    return kit.group(vis);
  },
});

// ---------------------------------------------------------------- mounts
export const boneSteed = defineMount({
  id: 'gloom_bone_steed', franchise: FR, label: 'Bone Steed', gait: { walk: 5, run: 14, accel: 30, turn: 6 }, jump: { vel: 13, airJumps: 1 }, swim: 'surface', radius: 0.7, height: 1.6, tier: 1, tags: ['horse', 'skeleton', 'water'],
  description: 'Rattly skeleton horse with ghost-fire mane: double jump and gallops right over water. Attack = rearing kick.',
  ability: 'stomp',
  buildMesh: (kit) => {
    const F = gk(kit);
    const root = buildQuadruped(kit, { len: 1.6, wid: 0.55, hgt: 0.55, legH: 0.85, legR: 0.08, color: GL.bone, dark: 0xc8bfa8, belly: 0xd8cfbb, head: { r: 0.3, ears: true, snout: true, mane: GL.slime }, saddle: GL.violet, tail: { color: GL.slime, len: 0.7, r: 0.12 } });
    const body = root.getObjectByName('body');
    if (body) { for (let i = 0; i < 4; i++) { const rib = kit.torus(0.3, 0.035, F.m(0xc8bfa8)); rib.rotation.y = Math.PI / 2; rib.position.set(0, -0.05, -0.35 + i * 0.22); body.add(rib); } const glow = kit.sphere(0.12, emis(F, GL.slime, 1)); glow.position.set(0, 0.15, 0.3); body.add(glow); }
    const head = root.getObjectByName('head'); if (head) { for (const sx of [-1, 1]) { const ey = kit.sphere(0.06, emis(F, GL.slime, 1.2)); ey.position.set(sx * 0.14, -0.1, 0.24); head.add(ey); } }
    return root;
  },
});
export const ghostCarriage = defineMount({
  id: 'gloom_ghost_carriage', franchise: FR, label: 'Ghost Carriage', gait: { walk: 4, run: 10, accel: 18, turn: 3 }, jump: { vel: 9, airJumps: 0 }, swim: 'surface', radius: 1.1, height: 2.2, riderPose: 'sit', protectsPlayer: true, tier: 2, tags: ['carriage', 'coach', 'ghost', 'vehicle'],
  description: 'Spectral horse-drawn coach: you ride safely inside. Attack = spooky horn that sends enemies fleeing.',
  seat: [0, 1.0, -0.6],
  ability(mount, ctx) { if ((mount._hornT ?? 0) > (ctx.time ?? 0)) return; mount._hornT = (ctx.time ?? 0) + 2; const c = mount.pos.clone().setY(mount.pos.y + 1.5); sfx(ctx, 'neigh', { pos: c }); fx(ctx, 'ring', c, { size: 7, color: GL.slime }); for (const e of ctx.world?.entitiesInRadius?.(mount.pos, 8, (e) => e.isEnemy && !e.dead) || []) fearEnemy(e, 3, mount.pos); },
  buildMesh: (kit) => {
    const F = gk(kit); const root = kit.group(); const hm = ghostMat(F, 0xc8f0ff, 0.75);
    const horse = buildQuadruped(kit, { len: 1.2, wid: 0.45, hgt: 0.5, legH: 0.7, legR: 0.07, color: 0xc8f0ff, dark: 0x9ad0e8, head: { r: 0.25, ears: true, mane: GL.slime }, saddle: false });
    horse.traverse((o) => { if (o.isMesh) o.material = hm; }); horse.position.z = 1.3; root.add(horse);
    const coach = kit.group(); coach.name = 'body'; coach.position.z = -0.6; root.add(coach);
    const cab = F.panel(1.5, 1.3, 1.6, GL.deep, 0.15); cab.position.y = 0.55; coach.add(cab);
    const roof = kit.blob(0.85, F.m(GL.violet), undefined, 1, 0.35, 1.05); roof.position.y = 1.75; coach.add(roof);
    for (const sx of [-1, 1]) { const win = kit.box(0.04, 0.5, 0.7, emis(F, GL.slime, 0.7)); win.position.set(sx * 0.76, 1.0, 0); coach.add(win); }
    const trim = F.trim(1.54, 0.08, 1.64, GL.gold); trim.position.y = 1.8; coach.add(trim);
    for (const [x, z] of [[-0.8, 0.55], [0.8, 0.55], [-0.8, -0.55], [0.8, -0.55]]) { const w = kit.torus(0.32, 0.05, F.m(GL.wood)); w.rotation.y = Math.PI / 2; w.position.set(x, 0, z); coach.add(w); }
    const lamp = kit.group(); lamp.position.set(0.85, 1.5, 0.85); lamp.add(kit.cyl(0.08, 0.08, 0.2, emis(F, GL.flame, 1), 6)); coach.add(lamp);
    for (const sx of [-1, 1]) { const shaft = kit.cyl(0.03, 0.03, 1.4, F.m(GL.wood), 5); shaft.rotation.x = Math.PI / 2; shaft.position.set(sx * 0.35, 0.65, 0.75); root.add(shaft); }
    return root;
  },
});
export const spiderSteed = defineMount({
  id: 'gloom_spider_steed', franchise: FR, label: 'Spider Steed', gait: { walk: 5, run: 12, accel: 40, turn: 8 }, jump: { vel: 15, airJumps: 2, glide: true }, swim: 'none', radius: 0.8, height: 1.1, tier: 2, tags: ['spider', 'climb', 'web'],
  description: 'Fuzzy eight-legged pal: triple jump, hold jump to drift on a web-sail. Attack = bite.',
  ability: 'bite',
  buildMesh: (kit) => {
    const F = gk(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.6; root.add(body);
    const abd = kit.blob(0.55, F.m(GL.deep), undefined, 1, 0.8, 1.2); abd.position.set(0, -0.1, -0.5); body.add(abd);
    const mark = kit.blob(0.2, emis(F, GL.pumpkin, 0.6), undefined, 1, 0.3, 1.2); mark.position.set(0, 0.32, -0.5); body.add(mark);
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0, 0.35); body.add(head);
    const hd = kit.blob(0.35, F.m(GL.plum)); hd.position.y = -0.3; head.add(hd);
    const e = F.eyes('round'); e.scale.setScalar(0.9); e.position.set(0, 0.0, 0.3); head.add(e);
    const e2 = F.eyes('glow'); e2.scale.setScalar(0.45); e2.position.set(0, 0.18, 0.28); head.add(e2);
    for (const sx of [-1, 1]) { const fang = kit.cone(0.04, 0.12, F.m(GL.bone), 4); fang.rotation.x = Math.PI; fang.position.set(sx * 0.08, -0.25, 0.3); head.add(fang); }
    const saddle = F.panel(0.6, 0.12, 0.5, GL.red, 0.05); saddle.position.set(0, 0.28, -0.15); body.add(saddle);
    const names = ['legFL','legFR','legM1L','legM1R','legM2L','legM2R','legBL','legBR'];
    // Silk fans hinge beside the abdomen so Pip's seat stays clear.
    for(const sign of [-1,1]){
      const fan=kit.group();fan.name=sign<0?'silkL':'silkR';
      fan.position.set(sign*.37,.81,-.24);fan.visible=false;root.add(fan);
      const verts=[],thread=[];
      const point=(i,k)=>[sign*k*(.46+1.18*Math.sin(i*Math.PI/6)),.24*k+.11*Math.sin(k*Math.PI),k*(.79-i*.31)];
      for(let j=0;j<=6;j++){
        thread.push(0,0,0,...point(j,1));
        if(j===6)break;
        for(let n=1;n<=3;n++){
          const a=point(j,(n-1)/3),b=point(j,n/3),c=point(j+1,n/3),d=point(j+1,(n-1)/3);
          verts.push(...a,...b,...c);if(n>1)verts.push(...a,...c,...d);
          thread.push(...b,...c);
        }
      }
      const make=points=>{const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));return geo};
      const film=new THREE.Mesh(make(verts),new THREE.MeshBasicMaterial({color:0x8b91ed,side:THREE.DoubleSide,transparent:true,opacity:.48,depthWrite:false}));
      const web=new THREE.LineSegments(make(thread),new THREE.LineBasicMaterial({color:0xebffff}));
      fan.add(film,web);
    }
    for (let i = 0; i < 8; i++) {
      const sx = i % 2 ? 1 : -1; const row = (i / 2) | 0; const nm=names[i];
      const leg = kit.group(); leg.name=nm; leg.position.set(sx * 0.35, 0.65, 0.3 - row * 0.25);
      const up = kit.cyl(0.04, 0.05, 0.6, F.m(GL.deep), 6); up.rotation.z = sx * -1.0; leg.add(up);
      const low = kit.cyl(0.03, 0.04, 0.75, F.m(GL.deep), 6); low.position.set(sx*.5,-.65,0); low.rotation.z=-sx*.12;low.scale.y=1.31; leg.add(low);
      root.add(leg);
    }
    return root;
  },
});
export const rockingHorse = defineMount({
  id: 'gloom_rocking_horse', franchise: FR, label: 'Haunted Rocking Horse', gait: { walk: 3, run: 8, accel: 20, turn: 5 }, jump: { vel: 16, airJumps: 0 }, swim: 'none', radius: 0.6, height: 1.3, tier: 1, tags: ['toy', 'horse', 'bounce'],
  description: 'Possessed nursery toy that bucks along in big boings. Attack = buck (stomp).',
  ability: 'stomp',
  buildMesh: (kit) => {
    const F = gk(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    for (const sx of [-1, 1]) { const rock = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 6, 20, Math.PI * 0.5), F.m(GL.woodDark)); rock.rotation.z = Math.PI * 1.25; rock.position.set(sx * 0.25, 1.0, 0); rock.rotation.y = Math.PI / 2; body.add(rock); }
    const torso = F.panel(0.4, 0.45, 1.1, GL.red, 0.15); torso.position.y = 0.6; body.add(torso);
    for (const [x, z] of [[-0.15, 0.35], [0.15, 0.35], [-0.15, -0.35], [0.15, -0.35]]) { const l = kit.cyl(0.05, 0.05, 0.6, F.m(GL.red), 6); l.position.set(x, 0.05, z); body.add(l); }
    const head = kit.group(); head.name = 'head'; head.position.set(0, 1.1, 0.55); body.add(head);
    const hd = F.panel(0.32, 0.4, 0.55, GL.red, 0.12); hd.position.set(0, -0.1, 0.1); head.add(hd);
    const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 0.17, 0.3); head.add(e);
    const mane = kit.box(0.08, 0.5, 0.5, F.m(GL.gold)); mane.position.set(0, 0.0, -0.1); head.add(mane);
    const saddle = F.panel(0.45, 0.1, 0.4, GL.violet, 0.04); saddle.position.set(0, 1.05, -0.05); body.add(saddle);
    for (let i = 0; i < 4; i++) { const dot = kit.sphere(0.05, F.m(GL.bone)); dot.position.set(0.21, 0.8, -0.35 + i * 0.22); body.add(dot); }
    return root;
  },
});
export const marshGondola = defineMount({
  ability(m,ctx){
    if(!m.body.water&&!m.body.grounded)return .2;m._poleT=.48;
    if(!m.body.water){m.sfx('kick');m.body.vel.y=Math.max(m.body.vel.y,4);return .8}
    m._charged.clear();m.chargeT=.48;m.sfx('splash');
    fx(ctx,'splash',m.pos.clone(),{count:9});return 1.6;
  },
  id: 'gloom_marsh_gondola', franchise: FR, label: 'Marsh Gondola', gait: { walk: 2, run: 6, accel: 10, turn: 2.5 }, jump: { vel: 6, airJumps: 0 }, swim: 'surface', radius: 0.9, height: 1.0, riderPose: 'stand', tier: 1, tags: ['boat', 'swamp', 'water'],
  description: 'Lantern-lit boat. Attack plants the pole for a short burst across the water or a small hop on dry land.',
  buildMesh: (kit) => {
    const F = gk(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    const hull = kit.blob(0.9, F.m(GL.woodDark), undefined, 0.7, 0.35, 1.9); hull.position.y = -0.1; body.add(hull);
    const deck = F.panel(1.0, 0.08, 2.6, GL.wood, 0.04); deck.position.y = 0.48; body.add(deck);
    for (const z of [1.5, -1.5]) { const curl = kit.torus(0.18, 0.05, F.m(GL.woodDark)); curl.position.set(0, 0.55, z); curl.rotation.y = Math.PI / 2; body.add(curl); }
    const post = kit.cyl(0.03, 0.03, 0.9, F.m(GL.iron), 5); post.position.set(0, 0.5, 1.2); body.add(post);
    const lan = kit.cyl(0.09, 0.09, 0.2, emis(F, GL.slime, 1.1), 6); lan.position.set(0, 1.3, 1.25); body.add(lan);
    const pole = kit.cyl(0.03, 0.03, 2.4, F.m(GL.wood), 5); pole.name='puntPole';pole.position.set(0.5, 0.3, -0.6); pole.rotation.z = -0.25; body.add(pole);
    return root;
  },
});

// ---------------------------------------------------------------- costumes
export const witchCostume = defineCostume({
  id: 'gloom_witchling', franchise: FR, label: 'Little Witch', colors: { body: GL.violet, accent: GL.pumpkin, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const F = gk(kit); const g = kit.group(); const brim = kit.cyl(0.42, 0.42, 0.04, F.m(GL.deep), 16); g.add(brim); const cone = kit.cone(0.26, 0.6, F.m(GL.deep), 12); cone.position.y = 0.02; cone.rotation.z = -0.25; g.add(cone); const band = kit.cyl(0.25, 0.26, 0.07, F.m(GL.pumpkin), 12); band.position.y = 0.04; g.add(band); const buckle = kit.box(0.08, 0.06, 0.02, F.m(GL.gold)); buckle.position.set(0, 0.05, 0.25); g.add(buckle); return g; },
  back: (kit) => { const F = gk(kit); const c = kit.box(0.6, 0.75, 0.04, F.m(GL.plum)); c.position.y = -0.75; return kit.group(c); },
});
export const pumpkinCostume = defineCostume({
  id: 'gloom_pumpkin_king', franchise: FR, label: 'Pumpkin King', colors: { body: GL.deep, accent: GL.pumpkin, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const F = gk(kit); const g = kit.group(); const p = pumpkin(kit, F, 0.3); p.position.y = -0.05; g.add(p); const crown = kit.cone(0.15, 0.2, F.m(GL.gold), 5); crown.position.y = 0.48; g.add(crown); return g; },
  back: (kit) => { const F = gk(kit); const c = kit.box(0.65, 0.85, 0.04, F.m(GL.red)); c.position.y = -0.8; return kit.group(c); },
});
export const ghostCostume = defineCostume({
  id: 'gloom_bedsheet_ghost', franchise: FR, label: 'Bedsheet Ghost', colors: { body: 0xf2eeff, accent: GL.lilac, skin: 0xf2eeff }, face: 'surprised',
  hat: (kit) => { const F = gk(kit); const g = kit.group(); const sheet = kit.blob(0.36, F.m(0xf2eeff), undefined, 1, 0.75, 1); sheet.position.y = -0.15; g.add(sheet); for (const sx of [-1, 1]) { const hole = kit.sphere(0.06, F.m(GL.deep)); hole.position.set(sx * 0.12, 0.12, 0.32); hole.scale.z = 0.3; g.add(hole); } return g; },
  back: null,
});
export const vampireCostume = defineCostume({
  id: 'gloom_little_count', franchise: FR, label: 'Little Count', colors: { body: GL.deep, accent: GL.red, skin: 0xe8e4f4 }, face: 'fangs',
  hat: (kit) => { const F = gk(kit); const g = kit.group(); const hair = kit.blob(0.32, F.m(GL.deep), undefined, 1.05, 0.5, 1.05); hair.position.y = -0.08; g.add(hair); const peak = kit.cone(0.08, 0.15, F.m(GL.deep), 3); peak.position.set(0, -0.02, 0.28); peak.rotation.x = Math.PI * 0.6; g.add(peak); return g; },
  back: (kit) => { const F = gk(kit); const g = kit.group(); const c = kit.box(0.75, 0.9, 0.04, F.m(GL.deep)); c.position.y = -0.85; g.add(c); const l = kit.box(0.7, 0.85, 0.02, F.m(GL.red)); l.position.set(0, -0.82, 0.03); g.add(l); const col = kit.cone(0.4, 0.35, F.m(GL.deep), 6); col.position.y = -0.1; col.scale.z = 0.4; g.add(col); return g; },
});

export const MOUNTS = [broom, giantBat, boneSteed, ghostCarriage, spiderSteed, rockingHorse, marshGondola];
export const COSTUMES = [witchCostume, pumpkinCostume, ghostCostume, vampireCostume];
