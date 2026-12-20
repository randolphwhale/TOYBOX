// frost "Frostfiddle Peaks": palette + shared model helpers (ice blue, pine, wool red, aurora green). Pure builders, no work
// at import time. Every helper returns an Object3D with its origin at the bottom-centre, front +Z (unless stated).
import {iceSurface} from '../../gfx/ice.js';
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';

export const C = {
  ice: 0x9fdcf5, iceDeep: 0x5fb4e0, iceDark: 0x3b7fb0, snow: 0xf4f9ff, snowShade: 0xd8e8f5, pine: 0x2f6b4a, pineDark: 0x1f4a35, pineLight: 0x4a8f5e,
  wool: 0xd23c3c, woolDark: 0x9e2a2a, aurora: 0x3ddc84, auroraV: 0xa77bff, auroraP: 0xff7ad9, gold: 0xf2c14e, wood: 0x8a5a36, woodDark: 0x5e3a22,
  cream: 0xf3e6cc, rock: 0x8d97a6, rockDark: 0x667080, ink: 0x22303f, skin: 0xffd6b0, cocoa: 0x7a4a2e, ember: 0xff8a2a, flame: 0xffc94a,
  fur: 0xf0f4fa, furShade: 0xcfdbe8, horn: 0xe8dcc0, metal: 0x9aa8b8, night: 0x24405a, carrot: 0xff8a1f, coal: 0x2a2a30, berry: 0x7a3aa8,
};
const PAL = { base: C.ice, dark: C.night, light: C.snow, accent: C.wool, glow: C.aurora, trim: C.gold, metal: C.metal, ice: C.ice, pine: C.pine, wool: C.wool, aurora: C.aurora, snow: C.snow, wood: C.wood, rock: C.rock };
// fkit with the frost palette (fkit has no frost entry: its pal object is shared by the closures, so we patch it in place)
export const T = (kit) => { const F = fkit(kit, 'frost'); Object.assign(F.pal, PAL); return F; };
export const glowM = (kit, c, k = 0.9) => kit.mat(c, { emissive: c, emissiveIntensity: k });
export const iceM = (kit, c = C.ice, op = 0.82) => kit.mat(c, iceSurface(op, { emissive: 0x1a4a6a, emissiveIntensity: 0.25 }));

// ---------- cached shared geometry helpers ----------
const GEO = {};
const sharedGeo = (k, mk) => { let g = GEO[k]; if (!g) { g = GEO[k] = mk(); g.userData.shared = true; } return g; };
export function ball(kit, r, c, o) { const g = sharedGeo('ball', () => { const s = new THREE.SphereGeometry(1, 16, 12); return s; }); const m = kit.mesh(g, c && c.isMaterial ? c : kit.mat(typeof c === 'number' ? c : kit.col(c), o)); m.scale.setScalar(r); return m; }
export function coneC(kit, r, h, c, seg = 8, o) { const m = kit.cone(r, h, c, seg, o); return m; }
export function cylC(kit, rt, rb, h, c, seg = 10, o) { return kit.cyl(rt, rb, h, c, seg, o); }

// ---------- nature ----------
export function pine(kit, h = 4, snowy = true, c = C.pine) {
  const g = kit.group();
  const trunk = kit.cyl(0.14 * h / 4, 0.2 * h / 4, h * 0.25, C.woodDark, 7); g.add(trunk);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const r = (h * 0.32) * (1 - i * 0.2), th = h * 0.32, y = h * 0.18 + i * h * 0.18;
    const cone = kit.cone(r, th, i % 2 ? c : C.pineDark, 9); cone.position.y = y; g.add(cone);
    if (snowy) { const cap = kit.cone(r * 0.62, th * 0.42, C.snow, 9); cap.position.y = y + th * 0.6; g.add(cap); }
  }
  return g;
}
export function rockLump(kit, r = 1, c = C.rock, sx = 1, sy = 0.7, sz = 1, snowCap = true) {
  const geo = new THREE.IcosahedronGeometry(r, 1); const p = geo.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.12 * Math.sin(v.x * 5.1 + v.z * 3.7) * Math.cos(v.y * 4.3); v.multiplyScalar(k); p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); }
  geo.computeVertexNormals(); geo.translate(0, r * sy * 0.85, 0);
  const g = kit.group(kit.mesh(geo, c));
  if (snowCap) { const cap = kit.blob(r * 0.8, C.snow, undefined, sx, 0.32, sz); cap.position.y = r * sy * 1.45; g.add(cap); }
  return g;
}
export function iceCrystal(kit, h = 1, c = C.ice, glow = false) {
  const geo = sharedGeo('crystal', () => { const g = new THREE.OctahedronGeometry(0.5, 0); g.scale(0.6, 1.6, 0.6); g.translate(0, 0.8, 0); return g; });
  const m = kit.mesh(geo, glow ? glowM(kit, c, 0.6) : iceM(kit, c, 0.85)); m.scale.setScalar(h); return m;
}
export function crystalCluster(kit, s = 1, c = C.ice) {
  const g = kit.group();
  [[0, 0, 0, 1.2, 0], [0.35, 0, 0.15, 0.7, 0.4], [-0.3, 0, 0.2, 0.8, -0.35], [0.1, 0, -0.35, 0.6, 0.2], [-0.2, 0, -0.2, 0.5, -0.5]].forEach(([x, y, z, h, tilt]) => {
    const k = iceCrystal(kit, h * s, c); k.position.set(x * s, y, z * s); k.rotation.z = tilt; g.add(k);
  });
  return g;
}
export function snowPile(kit, r = 1, sy = 0.45) { return kit.blob(r, C.snow, undefined, 1, sy, 1); }
export function icicle(kit, len = 0.6, r = 0.08) { const m = kit.cone(r, len, iceM(kit, C.ice, 0.9), 6); m.rotation.x = Math.PI; m.position.y = len; return kit.group(m); }
export function icicleRow(kit, w, y, z = 0, n = 6) { const g = kit.group(); for (let i = 0; i < n; i++) { const ic = icicle(kit, 0.25 + ((i * 7) % 5) * 0.08, 0.06); ic.position.set(-w / 2 + (w / n) * (i + 0.5), y - (0.25 + ((i * 7) % 5) * 0.08), z); g.add(ic); } return g; }

// ---------- festival ----------
export function bunting(kit, len = 4, y = 0) {
  const g = kit.group(); const rope = kit.cyl(0.02, 0.02, len, C.cream, 4); rope.rotation.z = Math.PI / 2; rope.position.set(len, y, 0); g.add(rope);
  const cols = [C.wool, C.aurora, C.gold, C.ice, C.auroraV]; const n = Math.max(3, Math.round(len / 0.45));
  for (let i = 0; i < n; i++) { const f = kit.cone(0.14, 0.3, cols[i % cols.length], 3); f.rotation.x = Math.PI; f.position.set((len / n) * (i + 0.5), y - 0.3 - Math.sin((i / (n - 1)) * Math.PI) * 0.15, 0); g.add(f); }
  return g;
}
export function lanternBall(kit, c = C.gold, r = 0.16) { const g = kit.group(); const s = ball(kit, r, glowM(kit, c, 0.8)); s.position.y = r; s.castShadow = false; g.add(s); const cap = kit.cyl(r * 0.5, r * 0.5, 0.05, C.woodDark, 8); cap.position.y = r * 2; g.add(cap); return g; }
export function flag(kit, c = C.wool, h = 2.2) { const g = kit.group(); g.add(kit.cyl(0.04, 0.05, h, C.wood, 6)); const f = kit.box(0.6, 0.38, 0.03, c); f.position.set(0.3, h - 0.42, 0); g.add(f); const fl = kit.box(0.6, 0.06, 0.035, C.snow); fl.position.set(0.3, h - 0.25, 0); g.add(fl); return g; }
// knitted stripes (red/cream) around a cylinder-ish shape
export function knitBand(kit, r, y, n = 2, a = C.wool, b = C.cream) { const g = kit.group(); for (let i = 0; i < n; i++) { const s = kit.cyl(r, r, 0.07, i % 2 ? b : a, 14); s.position.y = y + i * 0.07; g.add(s); } return g; }

// ---------- characters ----------
export function beanie(kit, s = 1, c = C.wool, c2 = C.cream) {
  const g = kit.group(); const cap = kit.blob(0.27 * s, c, undefined, 1, 0.78, 1); g.add(cap);
  const brim = kit.cyl(0.275 * s, 0.28 * s, 0.1 * s, c2, 14); g.add(brim);
  const pom = ball(kit, 0.09 * s, c2); pom.position.y = 0.42 * s; g.add(pom);
  return g;
}
export function scarf(kit, r = 0.3, c = C.wool) {
  const g = kit.group(); const ring = kit.cyl(r, r, 0.12, c, 14); g.add(ring);
  for (let i = 0; i < 2; i++) { const s = kit.box(0.12 - i * 0.03, 0.08 - i * 0.02, 0.04, i ? C.cream : c); s.position.set(0, 0.02 + i * 0.01, r + 0.025 + i * 0.03); g.add(s); }
  const tail = kit.box(0.12, 0.4, 0.05, c); tail.position.set(r * 0.4, -0.35, r * 0.9); tail.rotation.z = 0.2; g.add(tail);
  const fr = kit.box(0.13, 0.06, 0.06, C.cream); fr.position.set(r * 0.46, -0.37, r * 0.9); g.add(fr);
  return g;
}
// furry yeti body (white shaggy, blue face)
export function yetiBody(kit, s = 1, fur = C.fur, face = 0x7fb8e0) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const l = kit.blob(0.22 * s, C.furShade, undefined, 1, 1.2, 1); l.position.set(sx * 0.25 * s, 0, 0); g.add(l); const ft = kit.blob(0.2 * s, face, undefined, 1.1, 0.4, 1.4); ft.position.set(sx * 0.25 * s, 0, 0.08 * s); g.add(ft); }
  const torso = kit.blob(0.6 * s, fur, undefined, 1, 1.05, 0.85); torso.position.y = 0.25 * s; g.add(torso);
  for (let i = 0; i < 6; i++) { const tuft = kit.cone(0.12 * s, 0.25 * s, C.furShade, 5); const a = (i / 6) * Math.PI * 2; tuft.position.set(Math.sin(a) * 0.48 * s, 0.95 * s, Math.cos(a) * 0.4 * s); tuft.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6); g.add(tuft); }
  const head = kit.blob(0.38 * s, fur, undefined, 1, 0.95, 0.95); head.position.y = 1.15 * s; head.name = 'head'; g.add(head);
  const mask = kit.blob(0.26 * s, face, undefined, 1.05, 0.85, 0.5); mask.position.set(0, 1.25 * s, 0.24 * s); g.add(mask);
  const mouth = kit.box(0.24 * s, 0.05 * s, 0.04 * s, C.ink); mouth.position.set(0, 1.32 * s, 0.37 * s); g.add(mouth);
  for (const sx of [-1, 1]) { const t = kit.cone(0.03 * s, 0.07 * s, C.snow, 4); t.rotation.x = Math.PI; t.position.set(sx * 0.07 * s, 1.27 * s, 0.38 * s); g.add(t); }
  return g;
}
export function yetiArm(kit, s = 1, fur = C.fur, face = 0x7fb8e0) {
  const a = kit.group(); const up = kit.blob(0.18 * s, fur, undefined, 1, 2.2, 1); up.position.y = -0.75 * s; a.add(up);
  const hand = kit.blob(0.16 * s, face, undefined, 1.2, 0.9, 1.1); hand.position.y = -0.85 * s; a.add(hand); return a;
}
export function snowmanBody(kit, s = 1, hat = true) {
  const g = kit.group();
  const b1 = ball(kit, 0.5 * s, C.snow); b1.position.y = 0.45 * s; g.add(b1);
  const b2 = ball(kit, 0.36 * s, C.snow); b2.position.y = 1.15 * s; g.add(b2);
  const hd = kit.group(); hd.name = 'head'; hd.position.y = 1.68 * s; g.add(hd);
  const b3 = ball(kit, 0.27 * s, C.snow); hd.add(b3);
  for (let i = 0; i < 3; i++) { const c = ball(kit, 0.045 * s, C.coal); c.position.set(0, (0.95 + i * 0.16) * s, 0.34 * s - Math.abs(i - 1) * 0.02 * s); g.add(c); }
  const nose = kit.cone(0.05 * s, 0.26 * s, C.carrot, 6); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.02 * s, 0.25 * s); hd.add(nose);
  const sc = scarf(kit, 0.3 * s); sc.position.y = 1.4 * s; g.add(sc);
  if (hat) { const brim = kit.cyl(0.26 * s, 0.26 * s, 0.04 * s, C.coal, 12); brim.position.y = 0.22 * s; hd.add(brim); const top = kit.cyl(0.17 * s, 0.17 * s, 0.3 * s, C.coal, 12); top.position.y = 0.24 * s; hd.add(top); const band = kit.cyl(0.175 * s, 0.175 * s, 0.06 * s, C.wool, 12); band.position.y = 0.28 * s; hd.add(band); }
  return g;
}
export function skis(kit, len = 1.4, c = C.wool) { const g = kit.group(); for (const sx of [-1, 1]) { const s = kit.roundedBox(0.12, 0.04, len, 0.015, c); s.position.set(sx * 0.14, 0, 0); g.add(s); const tip = kit.box(0.12, 0.04, 0.16, c); tip.position.set(sx * 0.14, 0.04, len / 2 - 0.02); tip.rotation.x = -0.5; g.add(tip); } return g; }
export function sledMesh(kit, w = 0.7, len = 1.4, c = C.wool) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const run = kit.box(0.05, 0.05, len, C.metal); run.position.set(sx * w * 0.42, 0, 0); g.add(run); const curl = kit.torus(0.12, 0.025, C.metal); curl.rotation.y = Math.PI / 2; curl.position.set(sx * w * 0.42, 0, len / 2 - 0.05); g.add(curl); for (const z of [-len * 0.3, len * 0.25]) { const post = kit.box(0.05, 0.18, 0.05, C.woodDark); post.position.set(sx * w * 0.42, 0.04, z); g.add(post); } }
  for(const side of [-1,1]){
    const rail=kit.box(.045,.055,len*.94,C.woodDark);
    rail.position.set(side*w*.42,.16,0);
    g.add(rail);
  }
  for (let i = 0; i < 5; i++) { const slat = kit.box(w, 0.05, len / 6, i % 2 ? c : C.wood); slat.position.set(0, 0.2, -len / 2 + (len / 5) * (i + 0.5)); g.add(slat); }
  return g;
}
export function cocoaMug(kit, s = 1) {
  const g = kit.group(); const cup = kit.cyl(0.16 * s, 0.13 * s, 0.3 * s, C.wool, 14); g.add(cup);
  const band = kit.cyl(0.162 * s, 0.162 * s, 0.05 * s, C.cream, 14); band.position.y = 0.18 * s; g.add(band);
  const top = kit.cyl(0.14 * s, 0.14 * s, 0.02 * s, C.cocoa, 14); top.position.y = 0.29 * s; g.add(top);
  for (let i = 0; i < 3; i++) { const mm = kit.roundedBox(0.06 * s, 0.05 * s, 0.06 * s, 0.015, C.snow); mm.position.set(Math.cos(i * 2.1) * 0.06 * s, 0.3 * s, Math.sin(i * 2.1) * 0.06 * s); mm.rotation.y = i; g.add(mm); }
  const h = kit.torus(0.07 * s, 0.022 * s, C.wool); h.position.set(0.17 * s, 0.04 * s, 0); g.add(h);
  return g;
}
export function campfireMesh(kit, s = 1) {
  const g = kit.group();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const st = rockLump(kit, 0.16 * s, C.rockDark, 1, 0.7, 1, false); st.position.set(Math.cos(a) * 0.55 * s, 0, Math.sin(a) * 0.55 * s); g.add(st); }
  for (let i = 0; i < 4; i++) { const log = kit.cyl(0.07 * s, 0.07 * s, 0.8 * s, C.woodDark, 6); log.rotation.set(0, (i * Math.PI) / 4, Math.PI / 2 - 0.35); log.position.y = 0.12 * s; const lg = kit.group(log); lg.rotation.y = (i * Math.PI) / 2; g.add(lg); }
  const flames = kit.group(); flames.name = 'flames'; flames.position.y = 0.1 * s; g.add(flames);
  const f1 = kit.cone(0.3 * s, 0.75 * s, glowM(kit, C.ember, 1), 7); f1.castShadow = false; flames.add(f1);
  const f2 = kit.cone(0.18 * s, 0.55 * s, glowM(kit, C.flame, 1), 7); f2.position.y = 0.05 * s; f2.castShadow = false; flames.add(f2);
  return g;
}
// big wooden chalet sign board
export function signBoard(kit, w = 1.2, h = 0.5, c = C.wool) { const g = kit.group(); const b = kit.roundedBox(w, h, 0.08, 0.04, C.wood); g.add(b); const s = kit.box(w * 0.86, h * 0.5, 0.09, c); s.position.y = h * 0.25; g.add(s); return g; }
export const unlit = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };

// A continuous cut edge gives a safe landing a readable silhouette at
// sunset. The branching fault appears only under load. Each is a single
// shared draw, independent of the translucency of the sheet below it.
function iceMarks(broken) {
  const xyz=[],colors=[];
  function triangle(a,b,c,color) {
    const t=new THREE.Color(color);
    xyz.push(a[0],0,a[1], b[0],0,b[1], c[0],0,c[1]);
    for (let i=0;i<3;i++) colors.push(t.r,t.g,t.b);
  }
  function ribbon(a,b,start,end,color) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const edge=(p,k)=>[p[0]-dz*k/length,p[1]+dx*k/length];
    const v=edge(a,start),w=edge(a,-start),x=edge(b,end),y=edge(b,-end);
    triangle(v,x,w,color);if(end) triangle(x,y,w,color);
  }
  if (broken) {
    const paths=[
      [[0,0],[.33,-.22],[.75,-.15],[1.4,-.55]],
      [[0,0],[.18,.42],[.13,.72],[.52,1.41]],
      [[0,0],[-.34,.27],[-.81,.21],[-1.32,.67]],
      [[0,0],[-.51,-.32],[-.58,-.75],[-1.04,-1.38]],
      [[0,0],[.04,-.43],[.47,-.9],[.49,-1.35]],
      [[.18,.42],[.72,.53],[1.27,1.06]],
      [[-.51,-.32],[-.92,-.27],[-1.24,-.52]],
      [[-.81,.21],[-.81,.68],[-.97,.81]]
    ];
    // A shadow lip on one side, reflected light on the other.
    for(const path of paths) for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],w=.055*(1-(i-1)/path.length);
      const end=i===path.length-1?0:w*.87;
      ribbon(a,b,w,end,0x317191);
      ribbon(a,b,w*.45,end*.45,0xeaffff);
    }
  } else {
    const ring=(a,b)=>[[-b,-a],[-a,-b],[-a,b],[-b,a],[b,a],[a,b],[a,-b],[b,-a]];
    const points=ring(1.466,1.318),edge=ring(1.39,1.27);
    for(let i=0;i<8;i++){
      const j=(i+1)%8,col=i%2?0xeeffff:0xabecfc;
      triangle(points[i],points[j],edge[i],col);triangle(edge[i],points[j],edge[j],col);
    }
    ribbon([-.31,-1.21],[-1.17,-.5],.045,.009,0xf3feff);
    ribbon([-.76,-1.17],[-1.19,-.82],.026,0,0xeeffff);
    ribbon([1.16,.34],[.26,1.12],.036,.012,0xf7ffff);
    const at=[.97,.87];
    for (const [x,z] of [[.135,0],[-.135,0],[0,.17],[0,-.17]])
      ribbon(at,[at[0]+x,at[1]+z],.041,0,0xffffff);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();return geo;
}
export function thinPane(kit) {
  const sheet=kit.group();sheet.name='sheet';
  sheet.add(kit.roundedBox(3,.2,3,.05,iceM(kit,0x91ddff,.68)));
  for(const broken of [false,true]){
    const name=broken?'cracks':'frostEdge';
    const marks=kit.mesh(sharedGeo(name,()=>iceMarks(broken)),0xffffff,{
      vertexColors:true,side:THREE.DoubleSide,rim:false,layer:broken?2:1,
    });
    marks.castShadow=false; marks.name=name;
    marks.visible=!broken; marks.position.y=.203+(broken ? .004 : 0);
    sheet.add(marks);
  }
  return kit.group(sheet);
}
