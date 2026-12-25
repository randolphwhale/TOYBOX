import {sectionBudget,trimBox} from '../terrain/sectionDetail.js';
// Stream D owns (land_* prefix). Themed terrain sets + scenery: desert, snow, castle, candy, sky islands, lights, signs.
import * as THREE from 'three';
import { box, cyl, ramp, surface, oneWay } from '../collision/shapes.js';
import { Entity } from '../play/Entity.js';
import { colorOf, scaleOf, P, burst, sound, toWorld } from '../gfx/partkit.js';
import { COLORS } from '../core/constants.js';
import { sweepGeo } from '../gfx/curvekit.js';
import { signFace, signProps, readInfo } from '../gfx/signText.js';
import { woodenSignpost } from './signposts.js';

const lift = (geo, h) => { geo.translate(0, h / 2, 0); return geo; };
const darker = (c, f = 0.86) => new THREE.Color(c).multiplyScalar(f).getHex();

function themedBlock(kit, part, w, h, d, style, r = 0.12) {
  const m = kit.soilInfo(style); const sc = scaleOf(part); const k = Math.min(...sc) || 1;
  return kit.group(kit.terrain(kit.geo.rounded(w, h, d, r, sc), { top: h, scale: sc, topMat: m.top, sideMat: m.side, vTile: m.vTile, sideTile: m.sideTile, topTile: m.topTile }));
}
function themedRamp(kit, part, w, h, d, style) {
  const m = kit.soilInfo(style);
  return kit.group(kit.terrain(kit.geo.wedge(w, h, d), { top: (x, z) => h * (z / d + 0.5), scale: scaleOf(part), topMat: m.top, sideMat: m.side, vTile: m.vTile, sideTile: m.sideTile, topTile: m.topTile }));
}
// closed height-field solid (top from fn(u,v) fraction, flat bottom) built with the sweep helper; UVs in world metres
function sweptField(kit, w, h, d, fn, style, seg = 24, part = null) {
  const m = kit.soilInfo(style);
  const topAt = (x, z) => Math.max(0.02, h * fn(Math.max(-1, Math.min(1, (2 * x) / w)), Math.max(-1, Math.min(1, (2 * z) / d))));
  const geo = sweepGeo((t, s) => [s * w / 2, topAt(s * w / 2, (t - 0.5) * d), (t - 0.5) * d, 0], seg, seg, {});
  geo.clearGroups();
  // kit.terrain re-maps in world metres and switches steep faces (a crest stretched tall) to a vertical projection
  return kit.group(kit.terrain(geo, { top: topAt, scale: scaleOf(part), topMat: m.top, sideMat: m.side, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile }));
}

// ---------- entities ----------
class SquashBouncer extends Entity {
  constructor(part, ctx) { super(part, ctx); this.node = this.object3D.getObjectByName('squash'); this.t = Math.random() * 3; this.wob = 0; }
  update(dt) { this.t += dt; this.wob *= Math.exp(-dt * 5); if (this.node) { const s = Math.sin(this.t * 20) * this.wob; this.node.scale.set(1 + s * 0.22, 1 - s * 0.35 + Math.sin(this.t * 2.2) * 0.015, 1 + s * 0.22); } }
  onPlayerContact(player, contact, ctx) {
    if (contact?.kind === 'ground' && this.wob < 0.4) { this.wob = 1; sound(ctx, 'spring', { pitch: 1.35, pos: toWorld(this, 0, 1, 0) }); burst(ctx, 'sparkle', toWorld(this, 0, 1.2, 0), { count: 6, color: colorOf(P(this.part).color, 0xff5d8f) }); }
  }
}
class BannerEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.cloth = this.object3D.getObjectByName('cloth'); this.t = Math.random() * 6; this.base = this.cloth?.geometry?.attributes.position.array.slice(); }
  update(dt) {
    this.t += dt; const c = this.cloth; if (!c || !this.base) return;
    const p = c.geometry.attributes.position; const a = p.array, b = this.base;
    for (let i = 0; i < p.count; i++) { const y = b[i * 3 + 1]; const k = (2.6 - y) / 1.6; a[i * 3 + 2] = b[i * 3 + 2] + Math.sin(this.t * 3.2 + y * 2.2 + b[i * 3] * 3) * 0.12 * Math.max(0, k); }
    p.needsUpdate = true;
  }
}
// leaf platform dips and springs back when stood on
class LeafEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.leaf = this.object3D.getObjectByName('leaf'); this.d = 0; this.v = 0; this.t = Math.random() * 6; this.on = 0; }
  update(dt) {
    this.t += dt; this.on = Math.max(0, this.on - dt);
    const target = this.on > 0 ? -0.12 : 0; this.v += ((target - this.d) * 120 - this.v * 9) * dt; this.d += this.v * dt;
    if (this.leaf) { const flex=(this.part.props?.flex??1)/Math.max(1,this.scale.x);this.leaf.position.y = this.d*flex; this.leaf.rotation.z = Math.sin(this.t * 1.3) * 0.015*flex; this.leaf.rotation.x = this.d * 0.25*flex; }
  }
  onPlayerContact(player, contact) { if (contact?.kind === 'ground') { if (this.on <= 0) this.v -= 1.2; this.on = 0.1; } }
}
// lamp post: a few lamps get a real point light at night/sunset in play mode
class LampEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.halo = this.object3D.getObjectByName('halo'); this.t = Math.random() * 6;
    const sky = ctx.level?.settings?.sky ?? 'day';
    ctx._lampLights = ctx._lampLights || 0;
    if (sky !== 'day' && ctx._lampLights < 6) {
      ctx._lampLights++;
      this.light = new THREE.PointLight(colorOf(P(part).color, 0xffd27a), sky === 'night' ? 9 : 4, 9, 1.6); this.light.position.set(0, 3.05, 0); this.object3D.add(this.light);
    }
    if (this.halo) this.halo.material = this.halo.material.clone();
    this.night = sky === 'night' ? 1 : sky === 'sunset' ? 0.6 : 0.25;
  }
  update(dt) { this.t += dt; if (this.halo) { this.halo.material.opacity = this.night * (0.5 + 0.06 * Math.sin(this.t * 3)); this.halo.scale.setScalar(1 + this.night * 0.6); } }
  dispose() { this.halo?.material?.dispose?.(); }
}

// ---------- builders ----------
function cactusMesh(kit) {
  const c = 0x4caf50, g = kit.group();
  g.add(kit.capsule(0.32, 1.9, c));
  for (const [sx, y, h] of [[1, 0.9, 0.7], [-1, 1.3, 0.5]]) {
    const arm = kit.group(); arm.position.set(sx * 0.32, y, 0);
    const hz = kit.capsule(0.18, 0.35, c); hz.rotation.z = (sx * -Math.PI) / 2; hz.position.set(0, 0, 0); arm.add(hz);
    const up = kit.capsule(0.18, h, c); up.position.set(sx * 0.42, 0, 0); arm.add(up);
    g.add(arm);
  }
  // spines
  const sp = kit.glow(0xfff6c8);
  for (let i = 0; i < 26; i++) { const a = i * 2.39, y = 0.3 + (i / 26) * 2.1; const n = kit.mesh(new THREE.ConeGeometry(0.03, 0.14, 4).rotateZ(-Math.PI / 2).translate(0.07, 0, 0), sp); n.position.set(Math.cos(a) * 0.3, y, Math.sin(a) * 0.3); n.rotation.y = -a; g.add(n); }
  g.add(kit.at(kit.blob(0.14, 0xff7ab8, undefined, 1, 0.6, 1), 0, 2.48, 0));
  return g;
}
function snowPine(kit) {
  const g = kit.group(kit.cyl(0.22, 0.3, 1.0, 'woodDark', 10));
  const levels = [[1.3, 1.4, 0.7], [1.05, 1.3, 1.45], [0.78, 1.2, 2.15], [0.5, 1.0, 2.8]];
  for (const [r, h, y] of levels) { g.add(kit.at(kit.cone(r, h, 0x2e8c5a, 9), 0, y, 0)); g.add(kit.at(kit.cone(r * 0.72, h * 0.42, 0xf7fbff, 9), 0, y + h * 0.58, 0)); const rim = kit.mesh(new THREE.TorusGeometry(r * 0.9, 0.07, 5, 18).rotateX(Math.PI / 2), 0xf7fbff); rim.position.y = y + 0.1; g.add(rim); }
  return g;
}
function snowman(kit) {
  const g = kit.group(kit.blob(0.75, 0xf7fbff, undefined, 1, 0.9, 1));
  g.add(kit.at(kit.sphere(0.52, 0xf7fbff), 0, 1.2, 0)); g.add(kit.at(kit.sphere(0.36, 0xf7fbff), 0, 2.1, 0));
  const nose = kit.cone(0.07, 0.4, 0xff8a1f, 8); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.45, 0.34); g.add(nose);
  for (const x of [-0.13, 0.13]) g.add(kit.at(kit.sphere(0.05, 0x222233), x, 2.53, 0.3));
  for (const y of [1.25, 1.5]) g.add(kit.at(kit.sphere(0.06, 0x222233), 0, y, 0.5));
  g.add(kit.at(kit.cyl(0.38, 0.38, 0.06, 0x3a3f5c, 20), 0, 2.72, 0)); g.add(kit.at(kit.cyl(0.25, 0.25, 0.4, 0x3a3f5c, 20), 0, 2.76, 0)); g.add(kit.at(kit.cyl(0.26, 0.26, 0.08, 0xff4d4d, 20), 0, 2.8, 0));
  const scarf = kit.mesh(new THREE.TorusGeometry(0.33, 0.08, 6, 20).rotateX(Math.PI / 2), 0xff4d4d); scarf.position.y = 1.72; g.add(scarf);
  g.add(kit.at(kit.box(0.14, 0.45, 0.06, 0xff4d4d), 0.2, 1.3, 0.4, 0, 0.2, 0.15));
  for (const sx of [-1, 1]) { const arm = kit.cyl(0.03, 0.04, 0.8, 'woodDark', 5); arm.position.set(sx * 0.45, 1.35, 0); arm.rotation.z = sx * -1.0; g.add(arm); }
  return g;
}
function merlons(kit, w, y, z, d, c, n, allowance) {
  const g = kit.group(); const mw = w / (n * 2 - 1);
  const perTooth=n>40?12:allowance/n;
  for (let i=0;i<n;i++) g.add(kit.at(trimBox(kit,perTooth,mw,.6,d,.05,c), -w/2+mw/2+i*2*mw,y,z));
  return g;
}
// merlon count for a wall of local width w at x-scale sx: teeth stay ~0.57 m wide however long the wall is stretched
const merlonCount = (w, part, pitch = 8 / 7) => Math.max(2, Math.min(200, Math.round(((w * scaleOf(part)[0]) / (pitch / 2) + 1) / 2)));
const merlonBoxes = (w, y, z, d, n) => { const mw = w / (n * 2 - 1); return Array.from({ length: n }, (_, i) => box(mw, 0.6, d, [-w / 2 + mw / 2 + i * 2 * mw, y, z])); };
function crystals(kit, c) {
  const g = kit.group(); const m = kit.mat(c, { emissive: darker(c, 0.35), transparent: true, opacity: 0.92, depthWrite: true });
  const spots = [[0, 0, 1.6, 0.38, 0, 0], [0.45, 0.15, 1.0, 0.26, 0.35, 0.3], [-0.4, 0.2, 1.15, 0.28, -0.4, 0.1], [0.1, -0.45, 0.8, 0.22, 0.1, -0.45], [-0.2, -0.35, 0.6, 0.18, -0.3, -0.2]];
  for (const [x, z, h, r, tx, tz] of spots) {
    const geo = new THREE.CylinderGeometry(0, r, h * 0.28, 6).translate(0, h * 0.86, 0); const body = new THREE.CylinderGeometry(r, r * 0.85, h * 0.72, 6).translate(0, h * 0.36, 0);
    const k = kit.group(kit.mesh(body, m), kit.mesh(geo, m)); k.position.set(x, -0.05, z); k.rotation.set(tz * 0.6, x * 2, -tx * 0.6); g.add(k);
  }
  g.add(kit.blob(0.7, 0x8d96a3, undefined, 1.1, 0.35, 1.1));
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24).rotateX(-Math.PI / 2), kit.glow(c, { opacity: 0.25 })); glowDisc.position.y = 0.03; g.add(kit.shadowless(glowDisc));
  return g;
}
// fx_signs: the face is drawn by the shared sign text system (wrap, auto-fit, "…" + Read when it cannot show it all, live key glyphs)
const SIGN_STYLE = { key: 'wood', bg: '#c98a4b', plank: true, ink: '#fff8ea', shadow: 'rgba(60,30,10,0.55)', titleInk: '#ffe9b0', weight: 800, maxFrac: 0.4, minFrac: 0.19, pad: 0.09, keyBg: '#3a2412', keyInk: '#fff3d6' };
function signMat(kit, part) {
  const p = P(part); const sc = Math.abs(scaleOf(part)?.[0] ?? part?.scale?.[0] ?? 1) || 1;
  const face = signFace({ text: p.text ?? 'This way!', title: p.title ?? '', mode: p.display, w: 1.5, h: 0.7, scale: sc, style: SIGN_STYLE });
  let m; try { m = face.texture ? kit.decal(kit.mat(0xffffff, { map: face.texture })) : kit.mat(0xc98a4b); } catch (e) { m = kit.mat(0xc98a4b); }
  return { m, info: face.info };
}

const themes = [
  // ---------------- desert ----------------
  { id: 'sandstone_block', category: 'land', label: 'Sandstone Block', description: 'Layered desert rock block', size: [2, 1, 2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => themedBlock(kit, part, 2, 1, 2, 'sandstone', 0.08), colliders: () => [box(2, 1, 2)] },
  { id: 'sand_ramp', category: 'land', label: 'Sand Ramp', description: 'Sandy slope rising toward the front', size: [2, 1, 2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => themedRamp(kit, part, 2, 1, 2, 'sand'), colliders: () => [ramp(2, 1, 2)] },
  { id: 'dune', category: 'land', label: 'Dune', description: 'Wind-swept sand dune: long gentle side, steep crest', size: [6, 2, 6], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => sweptField(kit, 6, 2, 6, duneTop, 'sand', 26, part),
    colliders: () => [surface(6, 2, 6, duneTop)] },
  { id: 'cactus', category: 'land', label: 'Cactus', description: 'Prickly! Hurts to touch', size: [1.4, 2.6, 0.8], scaleMode: 'uniform', props: {},
    buildMesh: (part, kit) => cactusMesh(kit), colliders: () => [cyl(0.36, 2.5, [0, 0, 0], { hazard: 'spike' })] },
  // ---------------- snow ----------------
  { id: 'snow_ramp', category: 'land', label: 'Snow Ramp', description: 'Snowy slope rising toward the front', size: [2, 1, 2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => themedRamp(kit, part, 2, 1, 2, 'snow'), colliders: () => [ramp(2, 1, 2)] },
  { id: 'ice_slope', category: 'land', label: 'Ice Slope', description: 'Slippery icy slope (2 x 1 x 4)', size: [2, 1, 4], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => { const g = themedRamp(kit, part, 2, 1, 4, 'ice'); g.add(kit.shadowless(kit.at(kit.box(1.2, 0.03, 0.1, kit.glow(0xffffff, { opacity: 0.6 })), 0.2, 0.62, 0.4, 0.4, -0.245))); return g; },
    colliders: () => [ramp(2, 1, 4, [0, 0, 0], { ice: true })] },
  { id: 'ice_floor', category: 'land', label: 'Ice Floor', description: 'Frozen slab: slippery!', size: [4, 0.5, 4], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => themedBlock(kit, part, 4, 0.5, 4, 'ice', 0.1), colliders: () => [box(4, 0.5, 4, [0, 0, 0], { ice: true })] },
  { id: 'snowy_pine', category: 'land', label: 'Snowy Pine', description: 'Pine tree dusted with snow', size: [2.6, 3.8, 2.6], scaleMode: 'uniform', props: {},
    buildMesh: (part, kit) => snowPine(kit), colliders: () => [cyl(0.3, 1.0), cyl(1.05, 2.6, [0, 1.0, 0])] },
  { id: 'snowman', category: 'land', label: 'Snowman', description: 'Friendly snowman decoration', size: [1.5, 3, 1.5], scaleMode: 'uniform', props: {},
    buildMesh: (part, kit) => snowman(kit), colliders: () => [cyl(0.7, 1.3), cyl(0.5, 1.6, [0, 1.3, 0])] },
  // ---------------- castle ----------------
  { id: 'castle_wall', category: 'land', label: 'Castle Wall', description: 'Stone wall with battlements on top', size: [4, 3.6, 1], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(kit.terrain(kit.geo.rounded(4, 3, 1, 0.05, scaleOf(part)), { top: 3, scale: scaleOf(part), topMat: kit.texMat('stone', 0xd7dce4), sideMat: kit.texMat('stone', 0xc3c9d3, { ao: 0.35 }), topTile: 1, sideTile: 1, vTile: 1 }));
      const teeth=merlonCount(4,part),sc=scaleOf(part),slots=kit.repeatCount(4*sc[0],2);
      const available=sectionBudget(part)-600;
      const perDetail=available/(teeth+slots);
      // Narrow slits on long runs read as dark cutouts in the wall.
      // A flat inset also avoids a six-metre protrusion on a deep stretch.
      const flush=slots>24||perDetail<12;
      const slotCost=flush ? 2 : perDetail>=300 ? 300 : perDetail>=108 ? 108 : 12;
      g.add(merlons(kit,4,3,0,1,0xc9ced8,teeth,available-slots*slotCost));
      g.add(kit.at(kit.roundedBox(4.1,.18,1.1,.04,0xb3bac6),0,2.92,0));
      const slit=()=>flush
        ? kit.mesh(new THREE.PlaneGeometry(.25,.7).translate(0,.35,0),0x2a3350,{layer:1})
        : trimBox(kit,slotCost,.25,.7,.1,.05,0x2a3350);
      g.add(kit.repeatAlong(slit,4*sc[0],2,{axis:'x',scale:sc}).translateY(1.6).translateZ(.5+(flush?.002/sc[2]:0)));
      return g;
    },
    colliders: (part) => [box(4, 3, 1), ...merlonBoxes(4, 3, 0, 1, merlonCount(4, part))] },
  { id: 'battlement', category: 'land', label: 'Battlement Floor', description: 'Stone floor tile with a crenellated front edge', size: [2, 1.6, 2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => { const g = themedBlock(kit, part, 2, 1, 2, 'castle', 0.05); g.add(merlons(kit, 2, 1, 0.8, 0.4, 0xc9ced8, merlonCount(2, part, 4 / 3), sectionBudget(part)-300)); return g; },
    colliders: (part) => [box(2, 1, 2), ...merlonBoxes(2, 1, 0.8, 0.4, merlonCount(2, part, 4 / 3))] },
  { id: 'arch_gate', category: 'land', label: 'Arch Gate', description: 'Stone gateway you can walk through and stand on', size: [4, 4, 1.2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const s = new THREE.Shape(); s.moveTo(-2, 0); s.lineTo(-1, 0); s.lineTo(-1, 2); s.absarc(0, 2, 1, Math.PI, 0, true); s.lineTo(1, 0); s.lineTo(2, 0); s.lineTo(2, 4); s.lineTo(-2, 4); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false, curveSegments: 16 }); geo.translate(0, 0, -0.6);
      const g = kit.group(kit.terrain(geo, { top: 4, scale: scaleOf(part), topMat: kit.texMat('stone', 0xd7dce4), sideMat: kit.texMat('stone', 0xc3c9d3, { ao: 0.3 }), topTile: 1, sideTile: 1, vTile: 1 }));
      const teeth=merlonCount(4,part),each=(sectionBudget(part)-152-teeth*12)/7;
      for (let i = 0; i < 7; i++) { const a = Math.PI - (i / 6) * Math.PI; const k = trimBox(kit,each,0.36, 0.5, 1.26, 0.05, i === 3 ? 0xffd23f : 0xb3bac6); k.position.set(Math.cos(a) * 0.98, 2 + Math.sin(a) * 0.98, 0); k.rotation.z = a - Math.PI / 2; g.add(k); }
      g.add(merlons(kit, 4, 4, 0, 1.2, 0xc9ced8, teeth, sectionBudget(part)-152-7*(each>=300?300:108)));
      return g;
    },
    colliders: (part) => [box(1, 4, 1.2, [-1.5, 0, 0]), box(1, 4, 1.2, [1.5, 0, 0]), surface(2, 2, 1.2, () => 1, [0, 2, 0], {}, (u) => 0.5 * Math.sqrt(Math.max(0, 1 - u * u))),
      ...merlonBoxes(4, 4, 0, 1.2, merlonCount(4, part))] },
  { id: 'tower_roof', category: 'land', label: 'Tower Roof', description: 'Pointy shingled roof (fits the Round Tower)', size: [4.6, 3.6, 4.6], scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Colour', default: '#e0485a' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, 0xe0485a); const g = kit.group();
      const geo = new THREE.ConeGeometry(2.3, 3, 24, 4, true); geo.translate(0, 1.5, 0);
      // shingles 1 m per row along the slope, ~1 m apart around the rim, at any size
      g.add(kit.tiled(geo, kit.texMat('shingles', c), { scale: scaleOf(part), tile: 1, mode: 'cyl' }));
      g.add(kit.mesh(new THREE.CircleGeometry(2.3, 24).rotateX(Math.PI / 2), darker(c, 0.6)));
      g.add(kit.at(kit.mesh(new THREE.TorusGeometry(2.25, 0.12, 6, 32).rotateX(Math.PI / 2), 0xffd23f), 0, 0.05, 0));
      g.add(kit.at(kit.cyl(0.04, 0.04, 0.8, 0xffffff, 6), 0, 2.9, 0));
      const flag = kit.box(0.5, 0.3, 0.03, 0xffd23f); flag.position.set(0.27, 3.35, 0); g.add(flag);
      return g;
    },
    colliders: () => [{ shape: 'cyl', offset: [0, 0, 0], radius: 2.3, h: 3, top: (u, v) => 1 - Math.min(1, Math.hypot(u, v)), flags: { solid: true } }] },
  { id: 'banner', goesOn: ['floor', 'wall'], category: 'land', label: 'Banner', description: 'Waving castle banner on a pole', size: [1, 3, 0.3], scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Colour', default: '#4d8dff' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, COLORS.blue); const g = kit.group(kit.cyl(0.05, 0.06, 3, 0xe8e8ee, 8));
      g.add(kit.at(kit.sphere(0.1, 0xffd23f), 0, 2.95, 0));
      g.add(kit.at(kit.cyl(0.03, 0.03, 1.0, 0xe8e8ee, 6), 0, 2.6, 0, 0, 0, Math.PI / 2));
      const geo = new THREE.PlaneGeometry(0.9, 1.6, 6, 8); geo.translate(0, 1.8, 0.04);
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (y < 1.01) p.setY(i, y + 0.32 * (1 - Math.abs(x) / 0.45)); }
      const cloth = kit.mesh(geo, kit.mat(c, { side: THREE.DoubleSide })); cloth.userData.passable='fabric'; cloth.name = 'cloth'; g.add(cloth);
      const em = kit.star(0.22, 0.02, 0xffffff, { emissive: 0x333333 }); em.userData.passable="embroidered emblem"; em.position.set(0, 1.85, 0.07); g.add(em);
      return g;
    },
    colliders: () => [cyl(0.08, 3)],
    create: (part, ctx) => new BannerEntity(part, ctx) },
  // ---------------- candy / toy ----------------
  { id: 'candy_block', category: 'land', label: 'Cake Block', description: 'Sponge cake block with pink icing', size: [2, 1, 2], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => { const g = themedBlock(kit, part, 2, 1, 2, 'candy', 0.14); const cols = [0xff4d4d, 0x52d06a, 0x4d8dff, 0xffd23f, 0x9b6bff]; for (let i = 0; i < 7; i++) { const s = sectionBudget(part)<5300
        ? kit.mesh(new THREE.CapsuleGeometry(.03,.08,4,12).translate(0,.07,0),cols[i%5])
        : kit.capsule(.03,.08,cols[i%5]); s.rotation.set(1.57, i * 1.3, 0); s.position.set(Math.sin(i * 2.4) * 0.7, 1.0, Math.cos(i * 1.7) * 0.7); g.add(s); } return g; },
    colliders: () => [box(2, 1, 2)] },
  { id: 'striped_pillar', category: 'land', label: 'Candy Pillar', description: 'Peppermint-striped column', size: [1, 4, 1], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const geo = lift(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 20), 3.6);
      g.add(kit.at(kit.tiled(geo, kit.texMat('candy', 0xffffff), { scale: scaleOf(part), tile: 1, mode: 'cyl' }), 0, 0.2, 0));
      g.add(kit.cyl(0.5, 0.5, 0.22, 0xff86c0, 20)); g.add(kit.at(kit.cyl(0.5, 0.5, 0.22, 0xff86c0, 20), 0, 3.78, 0));
      g.add(kit.at(kit.blob(0.48, 0xfff1e0, undefined, 1, 0.35, 1), 0, 3.95, 0));
      return g;
    },
    colliders: () => [cyl(0.5, 4.15)] },
  { id: 'gumdrop_bouncer', category: 'land', label: 'Gumdrop', description: 'Sugary gumdrop that bounces you up', size: [1.6, 1.3, 1.6], scaleMode: 'none',
    props: { color: { type: 'color', label: 'Colour', default: '#ff5d8f' }, power: { type: 'number', label: 'Bounce', default: 20, min: 12, max: 34, step: 1 } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, 0xff5d8f); const sq = kit.group(); sq.name = 'squash';
      const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(0.8 * Math.cos(t * Math.PI * 0.5) ** 0.6 * (1 - 0.1 * t) + 0.001, 1.25 * Math.sin(t * Math.PI * 0.5))); }
      const geo = new THREE.LatheGeometry(prof, 24);
      sq.add(kit.mesh(geo, kit.mat(c, { emissive: darker(c, 0.18), transparent: true, opacity: 0.93, depthWrite: true })));
      const sugar = kit.glow(0xffffff, { opacity: 0.9 });
      for (let i = 0; i < 30; i++) { const a = i * 2.39, y = 0.1 + ((i * 37) % 100) / 100 * 1.0; const r = 0.8 * Math.cos(Math.asin(Math.min(1, y / 1.25))) ** 0.6 * 0.98; const d = kit.mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), sugar); d.position.set(Math.cos(a) * r, y, Math.sin(a) * r); d.rotation.set(a, a * 2, 0); sq.add(d); }
      return kit.group(sq);
    },
    colliders: (part) => [cyl(0.78, 1.22, [0, 0, 0], { bouncy: P(part).power ?? 20 })],
    create: (part, ctx) => new SquashBouncer(part, ctx) },
  { id: 'lollipop', category: 'land', label: 'Lollipop', description: 'Giant swirly lollipop; stand on the candy', size: [2, 3.6, 0.6], scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Colour', default: '#ff7ab8' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, COLORS.pink); const g = kit.group(kit.cyl(0.08, 0.08, 2.6, 0xfff8ee, 8));
      const disc = kit.mesh(new THREE.CylinderGeometry(1, 1, 0.4, 32).rotateX(Math.PI / 2), c); disc.position.y = 2.6; g.add(disc);
      const pts = []; for (let i = 0; i < 90; i++) { const a = i * 0.3, r = 0.05 + (i / 90) * 0.88; pts.push(new THREE.Vector3(Math.cos(a) * r, 2.6 + Math.sin(a) * r, 0.2)); }
      const sw = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.06, 5); g.add(kit.mesh(sw, 0xffffff));
      const sw2 = sw.clone(); sw2.scale(1, 1, -1); sw2.translate(0, 0, 0); g.add(kit.mesh(sw2, 0xffffff));
      g.add(kit.at(kit.mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 16), 0xffd23f), 0, 1.6, 0, 0, Math.PI / 2));
      return g;
    },
    // the candy disc (radius 1, centre y 2.6, 0.4 thick) as five horizontal slabs that follow its round outline
    colliders: () => [cyl(0.12, 1.6), ...[0, 1, 2, 3, 4].map((k) => { const yc = 1.8 + k * 0.4, hw = Math.sqrt(Math.max(0.04, 1 - (yc - 2.6) ** 2)); return box(hw * 2, 0.4, 0.4, [0, yc - 0.2, 0]); })] },
  // ---------------- sky / nature ----------------
  { id: 'floating_island', category: 'land', label: 'Floating Island', description: 'Grassy island with a rocky underside', size: [6, 3, 6], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const m = kit.soilMats('grass');
      const top = lift(new THREE.CylinderGeometry(3, 2.75, 0.7, 28), 0.7); top.translate(0, 2.3, 0);
      g.add(kit.terrain(top, { top: 3, scale: scaleOf(part), topMat: m.top, sideMat: m.side, radialU: true }));
      const rock = new THREE.ConeGeometry(2.75, 2.4, 9, 3); rock.rotateX(Math.PI); rock.translate(0, 1.15, 0);
      const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.1 && y < 2.3) { const k = 1 + 0.16 * Math.sin(i * 1.9) ; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
      const flat = rock.index ? rock.toNonIndexed() : rock; flat.computeVertexNormals(); g.add(kit.mesh(flat, 0xb98a5e));
      g.add(kit.at(kit.blob(0.5, 0x8d96a3, undefined, 1, 0.8, 1), 1.0, 0.9, 1.2)); g.add(kit.at(kit.blob(0.35, 0xa9b1bd), -1.3, 1.4, -0.6));
      for (const [x, z] of [[1.6, -1.2], [-1.7, 1.0], [0.4, 2.1]]) g.add(kit.at(kit.leafBall(0.32, 0x4cc85a), x, 3.0, z));
      return g;
    },
    colliders: () => [cyl(3, 0.7, [0, 2.3, 0]), cyl(2, 1.2, [0, 1.1, 0]), cyl(0.8, 1.1, [0, 0, 0])] },
  { id: 'giant_leaf', category: 'land', label: 'Giant Leaf', description: 'Springy leaf platform (jump up through it)', size: [4, 0.4, 2.4], scaleMode: 'uniform', props: {flex:{type:'number',label:'Flex ×',default:1,min:0,max:1.5,step:.1}},
    buildMesh: (part, kit) => {
      const s = new THREE.Shape(); s.moveTo(-2, 0); s.bezierCurveTo(-1.2, 1.25, 1.0, 1.3, 2, 0); s.bezierCurveTo(1.0, -1.3, -1.2, -1.25, -2, 0);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 16 }); geo.rotateX(-Math.PI / 2); geo.translate(0, 0.2, 0);
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + (0.12 * (z * z) - 0.04 * x)/Math.max(1,part.scale?.[0]||1)); }
      geo.computeVertexNormals();
      const leaf = kit.group(kit.mesh(geo, 0x5ccf4a)); leaf.name = 'leaf';
      leaf.add(kit.at(kit.box(3.6, 0.04, 0.08, 0x8be36a), 0, 0.33, 0));
      for (let i = -3; i <= 3; i++) if (i) { const v = kit.box(0.04, 0.03, 0.9, 0x8be36a); v.position.set(i * 0.45, 0.34, 0); v.rotation.y = i > 0 ? 0.6 : -0.6; leaf.add(v); }
      const g = kit.group(leaf); g.add(kit.at(kit.cyl(0.06, 0.08, 0.6, 0x3a8f3a, 6), -2.0, -0.15, 0, 0, 0, 0.8));
      return g;
    },
    colliders: () => [oneWay(3.4, 0.35, 1.6), oneWay(1.6, 0.35, 2.2)],
    create: (part, ctx) => new LeafEntity(part, ctx) },
  { id: 'crystal_cluster', category: 'land', label: 'Crystals', description: 'Glowing crystal cluster', size: [1.8, 1.7, 1.8], scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Colour', default: '#7fe8ff' } },
    buildMesh: (part, kit) => crystals(kit, colorOf(P(part).color, 0x7fe8ff)),
    colliders: () => [cyl(0.7, 1.4)] },
  { id: 'lamp_post', category: 'land', inside: { when: ['hit'] }, label: 'Lamp Post', description: 'Street lamp that lights up sunset and night levels', size: [0.8, 3.4, 0.8], scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Light', default: '#ffd27a' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, 0xffd27a); const g = kit.group(kit.cyl(0.28, 0.34, 0.3, 0x3a3f5c, 12));
      g.add(kit.at(kit.cyl(0.08, 0.11, 2.5, 0x3a3f5c, 10), 0, 0.3, 0));
      g.add(kit.at(kit.mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 14), 0x3a3f5c), 0, 1.2, 0));
      g.add(kit.at(kit.cyl(0.2, 0.14, 0.12, 0x3a3f5c, 8), 0, 2.75, 0));
      g.add(kit.at(kit.mesh(new THREE.SphereGeometry(0.26, 14, 10).translate(0, 0.26, 0), kit.glow(c)), 0, 2.84, 0));
      g.add(kit.at(kit.cone(0.32, 0.25, 0x3a3f5c, 8), 0, 3.3, 0));
      const halo = new THREE.Sprite(haloMat(c));
      halo.name = 'halo'; halo.position.y = 3.05; halo.scale.setScalar(1.6); halo.castShadow = false; g.add(halo);
      return g;
    },
    colliders: () => [cyl(0.2, 3.3)],
    create: (part, ctx) => new LampEntity(part, ctx) },
  woodenSignpost,
  { id: 'signpost', goesOn: ['floor', 'wall'], category: 'land', inside: { when: ['hit'] }, label: 'Signpost', description: 'Wooden sign with your own text', size: [1.6, 2, 0.3], scaleMode: 'uniform',
    props: { text: { type: 'text', label: 'Text', default: 'This way!', tip: 'Any length: long text ends in … on the board and is read in full with the interact key. | starts a new line (a new page when read). {cast} / {action} show the player\'s current key' }, arrow: { type: 'bool', label: 'Arrow shape', default: false }, ...signProps() },
    buildMesh: (part, kit) => {
      const g = kit.group(kit.cyl(0.08, 0.1, 1.9, 'woodDark', 8));
      const arrow = !!P(part).arrow; const { m, info } = signMat(kit, part);
      const s = new THREE.Shape();
      if (arrow) { s.moveTo(-0.8, -0.38); s.lineTo(0.55, -0.38); s.lineTo(0.85, 0); s.lineTo(0.55, 0.38); s.lineTo(-0.8, 0.38); s.closePath(); }
      else { s.moveTo(-0.8, -0.38); s.lineTo(0.8, -0.38); s.lineTo(0.8, 0.38); s.lineTo(-0.8, 0.38); s.closePath(); }
      // the board wraps the post (22 cm thick, centred on it) so neither text face is crossed by the post when read from behind
      const board = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 1 }); board.translate(0, 1.45, -0.09);
      g.add(kit.mesh(board, 0xc98a4b));
      for (const z of [0.116, -0.116]) { const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.7), m); face.position.set(arrow ? -0.05 : 0, 1.45, z); if (z < 0) face.rotation.y = Math.PI; face.castShadow = false; g.add(face); }
      g.userData.signRead = readInfo(part, { text: P(part).text ?? 'This way!', info, bubbleY: 1.95, color: 0xc98a4b, label: 'Signpost' });
      return g;
    },
    colliders: () => [cyl(0.12, 1.9)] },
];

const HALO_MATS = new Map();
function haloMat(c) {
  if (!HALO_MATS.has(c)) HALO_MATS.set(c, new THREE.SpriteMaterial({ map: haloTex(), color: c, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  return HALO_MATS.get(c);
}
let _halo = null;
function haloTex() {
  if (_halo) return _halo;
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _halo = new THREE.CanvasTexture(cv);
  } catch (e) { _halo = null; }
  return _halo;
}
// dune height (fraction) over u,v in [-1,1]: long windward slope from -Z, steep lee past the crest
function duneTop(u, v) {
  const crest = 0.35; const side = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(u)));
  let h; if (v < crest) { const t = (v + 1) / (crest + 1); h = t * t * (3 - 2 * t); } else { const t = Math.min(1, (v - crest) / (1 - crest)); h = 1 - t * t * (3 - 2 * t); }
  return Math.max(0, h * side * (1 - 0.15 * u * u));
}

export default themes;
