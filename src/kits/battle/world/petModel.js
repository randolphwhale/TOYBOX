// W3-05 battle world: procedural pet models built from species data, so every one of the 180 species reads as its own creature
// without a bespoke mesh. Deterministic: the same species id always gives the same pet (hash of the id drives proportions).
//
// buildPet(kit, species, { shimmer = false, scale = 1, level? }) -> THREE.Group (origin at the feet, facing +Z)
//   group.userData.pet = { height, radius, plan, rig: { bob, body, head, legs[], arms[], tail, wings[], flick[] (glowing bits),
//                          spin[] (orbiting bits) } }
// animatePet(group, t, dt, mood = 'idle' | 'walk' | 'hurt' | 'happy' | 'faint' | 'sleep')  idle loop (bob, breathe, tail, wings, flicker)
// disposePet(group)  frees non-shared geometry (all pet geometry is shared and cached, so this only detaches)
//
// How a species maps to a look:
//   body plan   from the archetype (two candidates each, the id hash picks one): quad, biped, blob, float, bird, serpent, shell
//   palette     primary type colour (hue-jittered by the hash), belly = light tint, accent = secondary type colour; shimmer = hue +150
//   features    each type owns 2-3 feature builders (leaf ears, flame crest, fins, bolt antennae, ice spikes, wings, shell plates,
//               cogs, wisps, horns, headband, frosting, folded ears, armour plates, jester collar, star halo ...): the primary type
//               adds its full set, the secondary 1-2 accents
//   stage       line stage scales size and feature count: base 0.78, mid 1.0, final 1.22, solo 1.1, apex 1.55, mythic 1.75 (+ aura)
//   face        eye size / spacing / style (round, sleepy, sharp, visor), mouth (smile, fangs, beak, none) from the hash
import * as THREE from 'three';
import { typeLook, hashRand, mix, hueShift } from './look.js';

const GEO = new Map();
const visibleBounds=new THREE.Box3();
const G = (key, make) => { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; };
const q = (v) => Math.round(v * 100) / 100;
const sph = (r, sx = 1, sy = 1, sz = 1) => G(`s${q(r)}_${q(sx)}_${q(sy)}_${q(sz)}`, () => { const g = new THREE.SphereGeometry(r, 18, 12); g.scale(sx, sy, sz); return g; });
const cone = (r, h, seg = 10) => G(`k${q(r)}_${q(h)}_${seg}`, () => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return g; });
const cyl = (rt, rb, h, seg = 12) => G(`c${q(rt)}_${q(rb)}_${q(h)}_${seg}`, () => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(0, h / 2, 0); return g; });
const box = (w, h, d) => G(`b${q(w)}_${q(h)}_${q(d)}`, () => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return g; });
const tor = (R, r) => G(`t${q(R)}_${q(r)}`, () => new THREE.TorusGeometry(R, r, 8, 24));
const cap = (r, len) => G(`p${q(r)}_${q(len)}`, () => { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.translate(0, -(len / 2 + r), 0); return g; });
const oct = (r) => G(`o${q(r)}`, () => new THREE.OctahedronGeometry(r, 0));
const star = (r) => G(`st${q(r)}`, () => {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.45 : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.3, bevelEnabled: false }); g.translate(0, 0, -r * 0.15); return g;
});

const PLANS = {
  striker: ['quad', 'bird'], caster: ['float', 'serpent'], bruiser: ['biped', 'quad'], cannon: ['shell', 'blob'], wall: ['shell', 'biped'],
  ward: ['float', 'blob'], tank: ['blob', 'shell'], pivot: ['quad', 'biped'], support: ['blob', 'float'], trickster: ['serpent', 'biped'],
  glass: ['bird', 'float'], allround: ['blob', 'quad'],
};
const TYPE_PLAN = { gale: 'bird', brine: 'serpent', gloam: 'float', astral: 'float', titan: 'biped', grit: 'biped', gear: 'shell', sand: 'shell' };
export function stageOf(sp) {
  if(sp?.lineKind==='X')return 'apex';
  if(sp?.lineKind==='S')return 'solo';
  if(sp?.num>176)return 'mythic';
  const l = String(sp?.line ?? '').toLowerCase();
  if (/myth/.test(l)) return 'mythic'; if (/apex/.test(l)) return 'apex'; if (/solo/.test(l)) return 'solo';
  if (Number.isFinite(sp?.stage)) return ['base', 'mid', 'final'][Math.max(0, Math.min(2, sp.stage | 0))];
  if (/final|(fiery|gentle) 2/.test(l)) return 'final';
  if (/(fiery|gentle) 1|mid/.test(l)) return 'mid';
  return 'base';
}
export const STAGE_SCALE = { base: 0.78, mid: 1.0, final: 1.22, solo: 1.1, apex: 1.55, mythic: 1.75 };
const STAGE_RANK = { base: 0, mid: 1, final: 2, solo: 2, apex: 3, mythic: 3 };
export const typesOf = (sp) => (Array.isArray(sp?.types) ? sp.types : [sp?.type, sp?.type2]).filter(Boolean).map((t) => String(t).toLowerCase());

import {design} from './speciesDesign.js';
export function planOf(sp) {
  if(sp && design(sp))return design(sp).body;
  const r = hashRand('plan:' + (sp?.id || sp?.name));
  const ty = typesOf(sp); const arch = String(sp?.archetype || 'allround').toLowerCase();
  const cand = PLANS[arch] || PLANS.allround;
  if (TYPE_PLAN[ty[0]] && r() < 0.45) return TYPE_PLAN[ty[0]];
  return cand[r() < 0.62 ? 0 : 1];
}

// ------------------------------------------------------------------ builder
export function buildPet(kit, sp, opts = {}) {
  sp = sp || { id: 'unknown', types: ['paper'] };
  const R = hashRand('pet:' + (sp.id || sp.name));
  const ty = typesOf(sp); if (!ty.length) ty.push('paper');
  const t1 = typeLook(ty[0]), t2 = typeLook(ty[1] || ty[0]);
  const stage = stageOf(sp), rank = STAGE_RANK[stage];
  const plan = opts.plan || planOf(sp);
  let base = hueShift(t1.c, (R() - 0.5) * 34); base = mix(base, 0xffffff, R() * 0.15);
  let accent = ty[1] ? t2.c : hueShift(t1.dark, (R() - 0.5) * 40), belly = mix(t1.light, 0xffffff, 0.3), dark = t1.dark;
  if(ty[1]){
    base=mix(base,t2.c,rank>1 ? .49 : .26);
    belly=mix(belly,t2.light,.45);
  }
  if (opts.shimmer) { base = hueShift(base, 150); accent = hueShift(accent, 150); belly = mix(belly, 0xfff6c8, 0.5); dark = hueShift(dark, 150); }
  const M = (c) => kit.mat(c), GLOW = (c, o) => kit.glow(c, o);
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; m.receiveShadow = true; return m; };
  const root = new THREE.Group(); root.name = 'pet:' + (sp.id || 'x');
  const bob = new THREE.Group(); root.add(bob);
  const rig = { bob, body: null, head: null, legs: [], arms: [], tail: null, wings: [], flick: [], spin: [] };
  // proportions
  const fat = 0.85 + R() * 0.4, longK = 0.85 + R() * 0.5, headK = 0.8 + R() * 0.45, legK = 0.75 + R() * 0.6;
  let H = 1, rad = 0.5, headPos = new THREE.Vector3(), headR = 0.32 * headK, faceZ = 0;
  const body = new THREE.Group(); bob.add(body); rig.body = body;
  const head = new THREE.Group(); rig.head = head;
  const legPair = (x,z,len,r) => {
    for (const sx of [-1,1]){
      const g=new THREE.Group();
      // The sole is 1.5 radii below the shin plus a .75 radius shoe.
      g.position.set(sx*x,len+2.25*r,z);
      g.add(mk(cap(r,len),M(mix(base,dark,.25))));
      g.add(mk(sph(r*1.25,1,.6,1.3),M(dark),0,-len-r*1.5,r*.3));
      body.add(g);rig.legs.push(g);
    }
  };
  switch (plan) {
    case 'quad': {
      const L = 0.5 * longK, br = 0.32 * fat, lh = 0.28 * legK;
      body.add(mk(sph(br, 1, 0.9, 1.6 * longK), M(base), 0, lh + br, 0));
      body.add(mk(sph(br * 0.85, 0.9, 0.6, 1.3 * longK), M(belly), 0, lh + br * 0.75, 0.02));
      legPair(br * 0.6, L * 0.55, lh, 0.075 * fat); legPair(br * 0.6, -L * 0.55, lh, 0.075 * fat);
      headPos.set(0, lh + br * 1.6, L * 0.85 + headR * 0.5); H = headPos.y + headR * 1.6; rad = Math.max(0.4, L + headR); break;
    }
    case 'biped': {
      const br = 0.34 * fat, lh = 0.3 * legK;
      body.add(mk(sph(br, 1, 1.25, 0.9), M(base), 0, lh + br * 1.2, 0));
      body.add(mk(sph(br * 0.8, 0.85, 1, 0.6), M(belly), 0, lh + br * 1.1, br * 0.38));
      legPair(br * 0.5, 0, lh, 0.09 * fat);
      for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * br * 0.95, lh + br * 1.7, 0.02); a.rotation.z = sx * 0.35; a.add(mk(cap(0.07 * fat, 0.22 * legK), M(base))); a.add(mk(sph(0.1 * fat), M(mix(base, dark, 0.3)), 0, -0.36 * legK, 0)); body.add(a); rig.arms.push(a); }
      headPos.set(0, lh + br * 2.35 + headR * 0.6, 0.03); H = headPos.y + headR * 1.7; rad = Math.max(0.4, br * 1.2); break;
    }
    case 'blob': {
      const br = 0.45 * fat;
      body.add(mk(sph(br, 1, 0.92, 1), M(base), 0, br * 0.92, 0));
      // Put the marking on the lower abdomen. Two nearly coincident
      // surfaces under the smile used to flicker like a second mouth.
      body.add(mk(sph(br*.65,.9,.58,.65),M(belly),0,br*.48,br*.68));
      for (const sx of [-1, 1]) { const f = new THREE.Group(); f.position.set(sx * br * 0.5, 0.06 * fat, br * 0.35); f.add(mk(sph(0.1 * fat, 1.2, 0.6, 1.4), M(dark))); body.add(f); rig.legs.push(f); }
      for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * br * 0.98, br * 0.95, 0.05); a.add(mk(sph(0.09 * fat, 0.8, 1.2, 0.8), M(base))); body.add(a); rig.arms.push(a); }
      headPos.set(0, br * 1.05, br * 0.82); headR = 0; faceZ = 0; H = br * 1.9; rad = br * 1.05; break;
    }
    case 'float': {
      const br = 0.36 * fat, lift = 0.55;
      body.add(mk(sph(br, 1, 1.05, 1), M(base), 0, lift + br, 0));
      body.add(mk(sph(br * 0.7, 0.9, 0.8, 0.5), M(belly), 0, lift + br * 0.9, br * 0.55));
      const tl = new THREE.Group(); tl.position.set(0, lift + br * 0.3, -br * 0.4); tl.add(mk(cone(br * 0.55, 0.55 * longK, 10), M(mix(base, accent, 0.3)), 0, 0, 0)); tl.children[0].rotation.x = Math.PI * 0.85; body.add(tl); rig.tail = tl;
      for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * br * 1.0, lift + br * 1.0, 0); a.add(mk(sph(0.1 * fat, 1.6, 0.6, 0.8), M(accent))); body.add(a); rig.arms.push(a); }
      headPos.set(0, lift + br * 1.15, br * 0.85); headR = 0; H = lift + br * 2.2; rad = br * 1.2; rig.floats = true; break;
    }
    case 'bird': {
      const br = 0.3 * fat, lh = 0.34 * legK;
      body.add(mk(sph(br, 1, 1.1, 1.25), M(base), 0, lh + br, 0));
      body.add(mk(sph(br * 0.75, 0.9, 0.9, 0.6), M(belly), 0, lh + br * 0.9, br * 0.5));
      for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * br * 0.4, lh + 0.07, 0); g.add(mk(cyl(0.025, 0.03, lh, 6), M(0xe8a040), 0, -lh, 0)); g.add(mk(cone(0.07, 0.14, 6), M(0xe8a040), 0, -lh, 0.05)); g.children[1].rotation.x = Math.PI / 2; body.add(g); rig.legs.push(g); }
      for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * br * 0.95, lh + br * 1.2, -0.02); const m = mk(sph(0.32 * longK, 1.3, 0.18, 0.75), M(mix(base, accent, 0.45)), sx * 0.3 * longK, 0, 0); w.add(m); body.add(w); rig.wings.push({ o: w, sx }); }
      headPos.set(0, lh + br * 2.0 + headR * 0.4, br * 0.45); H = headPos.y + headR * 1.6; rad = Math.max(0.4, br * 1.3); rig.beak = true; break;
    }
    case 'serpent': {
      const n = 5, sr = 0.2 * fat; let y = sr, z = -0.5 * longK;
      for (let i = 0; i < n; i++) { const k = i / (n - 1); const s = mk(sph(sr * (0.75 + k * 0.45)), M(i % 2 ? mix(base, accent, 0.25) : base), Math.sin(i * 1.3) * 0.12, y, z); body.add(s); rig.legs.push(s); z += 0.22 * longK; y += 0.05 + k * 0.09; }
      headPos.set(0, y + sr * 0.6, z + 0.05); H = headPos.y + headR * 1.6; rad = Math.max(0.45, 0.6 * longK); rig.serpent = true; break;
    }
    case 'shell': default: {
      const br = 0.4 * fat, lh = Math.max(.16,br*.47);
      body.add(mk(sph(br * 0.85, 1.1, 0.55, 1.25), M(belly), 0, lh + 0.02, 0));
      const dome = mk(sph(br, 1.1, 0.75, 1.15), M(mix(base, dark, 0.15)), 0, lh + br * 0.35, -0.04); body.add(dome);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; body.add(mk(sph(br * 0.24, 1, 0.5, 1), M(accent), Math.sin(a) * br * 0.55, lh + br * 0.95, Math.cos(a) * br * 0.55 - 0.04)); }
      legPair(br * 0.75, br * 0.55, 0.1, 0.09 * fat); legPair(br * 0.75, -br * 0.55, 0.1, 0.09 * fat);
      headPos.set(0, lh + br * 0.65, br * 1.1 + headR * 0.3); H = lh + br * 1.6; rad = br * 1.25; break;
    }
  }
  // head (blob / float plans put the face straight on the body)
  head.position.copy(headPos); bob.add(head);
  if (headR > 0) {
    head.add(mk(sph(headR, 1, 0.95, 0.95), M(base), 0, 0, 0));
    head.add(mk(sph(headR * 0.62, 1, 0.7, 0.7), M(belly), 0, -headR * 0.28, headR * 0.55));
    faceZ = headR * 0.93;
  } else { faceZ = plan==='blob'?.068*fat:.048*fat; }
  // face
  const eyeS = (headR > 0 ? headR : 0.36 * fat) * (0.29 + R() * 0.065), eyeSp = eyeS * (1.19 + R() * 0.13);
  const style = R(); const ey = new THREE.Group(); ey.position.set(0, headR > 0 ? headR * 0.12 : 0.02, faceZ);
  // The small, low eyes on the sleepy starter forms still need a
  // visible white rim around the pupil at pedestal and portrait scale.
  const eyeHeight=style<.25 ? (clovers.has(sp.id)||sailors.has(sp.id) ? .89 : .55) : 1.1;
  const eyeCol = ty.includes('gloam') || ty.includes('astral') ? GLOW(mix(t1.light, 0xffffff, 0.4)) : M(0xffffff);
  for (const sx of [-1, 1]) {
    const w = mk(sph(eyeS, 0.85, eyeHeight, 0.5), eyeCol, sx * eyeSp, 0, 0); ey.add(w);
    if (magicians.has(sp.id) || !(ty.includes('gloam') && style > 0.5)) { const p = mk(sph(eyeS * 0.52, 1, style > 0.8 ? 1.5 : 1.1, 0.6), M(0x16142a), sx * eyeSp, -eyeS * 0.05, eyeS * 0.34); ey.add(p); const s = mk(sph(eyeS * 0.15), GLOW(0xffffff), sx * eyeSp + eyeS * 0.14, eyeS * 0.2, eyeS * 0.5); s.castShadow = false; ey.add(s); }
    if (style > 0.8) { const b = mk(box(eyeS * 1.5, eyeS * 0.25, eyeS * 0.2), M(dark), sx * eyeSp, eyeS * 0.85, eyeS * 0.1); b.rotation.z = -sx * 0.35; ey.add(b); }
  }
  head.add(ey); rig.eyes = ey;
  // A closed eyelid follows the curve of the cheek. Flattening the whole
  // open-eye assembly left the pupil and brow floating in front of it.
  const lids=new THREE.Group(),lid=G('eyelid',()=>new THREE.TorusGeometry(1.42,.15,6,15,1.16));
  const light=((base>>16)&255)*.3+((base>>8)&255)*.59+(base&255)*.11;
  for(const side of [-1,1]){
    const arc=mk(lid,M(light<72?0xffebce:0x2c1939),side*eyeSp,ey.position.y+1.19*eyeS,faceZ-.07*eyeS);
    arc.scale.setScalar(eyeS);arc.rotation.order='YXZ';
    arc.rotation.y=side*(headR ? .40 : .32);arc.rotation.z=Math.PI*1.5-.58;
    lids.add(arc);
  }
  head.add(lids);lids.visible=false;rig.lids=lids;
  rig.neck=headPos.clone();rig.chin=headR;
  const mouthR = ty.includes('primal') ? .58 : .25;
  if (rig.beak) { const b = mk(cone(eyeS * 0.7, eyeS * 1.6, 8), M(0xffb030), 0, -eyeS * 0.9, faceZ + eyeS * 0.1); b.rotation.x = Math.PI / 2; head.add(b); }
  else if (mouthR < 0.45) { const smile=G('smile',()=>new THREE.TorusGeometry(.5,.095,6,12,Math.PI*.79)); const m=mk(smile,M(0x38243b),0,-eyeS*.87,faceZ+eyeS*.25);m.rotation.z=Math.PI*1.105;m.scale.set(eyeS,eyeS*.65,eyeS); head.add(m); }
  else if (mouthR < 0.75 || ty.includes('primal')) { for (const sx of [-1, 1]) { const f = mk(cone(eyeS * 0.18, eyeS * 0.55, 5), M(0xffffff), sx * eyeS * 0.4, -eyeS * 1.05, faceZ); f.rotation.x = Math.PI; head.add(f); } }
  if (R() < 0.5 && !rig.beak) for (const sx of [-1, 1]) { const c = mk(sph(eyeS * 0.38, 1, 0.6, 0.3), GLOW(mix(accent, 0xff9ab8, 0.6), { opacity: 0.55 }), sx * eyeSp * 1.45, -eyeS * 0.8, faceZ - eyeS * 0.1); c.castShadow = false; head.add(c); }
  // tail (non-float plans)
  if (!rig.tail && plan !== 'serpent') {
    const tl = new THREE.Group(); const tz = plan === 'quad' ? -0.5 * longK - 0.1 : -rad * 0.75; tl.position.set(0, Math.max(0.3, H * 0.35), tz);
    const tlen = (0.25 + R() * 0.35) * longK;
    const tm = mk(cone(0.08 * fat, tlen, 8), M(mix(base, dark, 0.15))); const droop=Math.PI*(.62+R()*.2);
    tm.rotation.x=-Math.acos(Math.max(Math.cos(droop),-(tl.position.y-.04)/tlen)); tl.add(tm);
    body.add(tl); rig.tail = tl; rig.tailLen = tlen;
  }
  // ---- type features: primary gets its full set, secondary 1-2 accents
  const ctx = { kit, R, mk, M, GLOW, head, body, bob, rig, headR: headR || 0.36 * fat, faceZ, H, rad, base, accent, belly, dark, plan, rank, headTop: headR > 0 ? headR * 0.9 : 0.36 * fat * 0.9 };
  const feats = (t, n, col) => { const f = FEATURES[t]; if (!f) return; const order = f.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } for (let i = 0; i < Math.min(n, order.length); i++) { try { order[i](ctx, col, t); } catch (e) {} } };
  if(design(sp))signature(ctx,design(sp).mark);
  else {feats(ty[0], 1 + Math.min(2, rank), t1);
  if (ty[1] && ty[1] !== ty[0]) feats(ty[1], rank >= 2 ? 2 : 1, t2);
  }
  starterDetails(ctx,sp.id,fat);
  // stage flair: finals get a collar band, apex/mythic an aura ring and spikes
  if (rank >= 2) { const band = mk(tor(rad * 0.55, 0.035), M(accent), 0, H * 0.45, 0); band.rotation.x = Math.PI / 2; body.add(band); }
  if (rank >= 3) {
    const aura = mk(tor(rad * 1.25, 0.03), GLOW(stage === 'mythic' ? 0xfff2a8 : t1.c, { opacity: 0.7 }), 0, 0.06, 0); aura.rotation.x = Math.PI / 2;
    // Spin around the ring's normal. Turning the horizontal torus round
    // its local Y axis used to drive half of it through the floor.
    aura.userData.spinAxis='z';
    const R=rad*1.25;
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3;
      aura.add(mk(oct(.05),GLOW(0xffeaa8),Math.cos(a)*R,Math.sin(a)*R,0));
    }
    aura.castShadow=false;root.add(aura);rig.spin.push(aura);rig.aura=aura;
    if (stage === 'mythic') { const orb = new THREE.Group(); orb.position.y = H * 0.6; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const o = mk(oct(0.08), GLOW(i % 2 ? t1.c : t2.c), Math.sin(a) * (rad + 0.35), 0, Math.cos(a) * (rad + 0.35)); o.castShadow = false; orb.add(o); } bob.add(orb); rig.spin.push(orb); }
  }
  const s = (STAGE_SCALE[stage] || 1) * (opts.scale || 1) * (0.92 + R() * 0.16);
  bob.scale.setScalar(s);
  rig.aura?.scale.set(s,s,1);
  const height=Math.max(H*s,visibleBounds.setFromObject(root).max.y)+(rig.floats?.16:.03);
  const radius=Math.max(rad*s,visibleBounds.max.x,-visibleBounds.min.x);
  const depth=Math.max(visibleBounds.max.z,-visibleBounds.min.z);
  root.userData.pet = { height, shimmer:!!opts.shimmer, radius, depth, plan, stage, rig, types: ty, colors: { base, accent, belly, dark } };
  root.traverse((o) => { o.userData.noClone = true; });
  return root;
}

// These lines keep a recognisable family trait when a player takes the
// other evolution branch. The field models, portraits and fights share it.
const clovers=new Set(['tumblet','emberoll','budroll','blazeroll','bloomroll']);
const magicians=new Set(['heximp','scorchimp','charmimp','infernimp','hearthimp']);
const sailors=new Set(['deckcrab','snapclaw','pearlcrab','cutlaw','reefcrab']);
function starterDetails(c,id,fat) {
  if(!clovers.has(id) && !magicians.has(id) && !sailors.has(id))return;
  const {rig,body,head,headR:r,rad,base,accent,dark,belly,M,GLOW,mk}=c;
  const small=G('kit-oval',()=>new THREE.SphereGeometry(1,10,7));
  const piece=(parent,shape,col,x,y,z,tilt=0)=>{
    const o=mk(shape,typeof col==='number'?M(col):col,x,y,z);
    o.rotation.z=tilt;parent.add(o);return o;
  };
  function oval(parent,col,x,y,z,w,h,d,tilt=0){
    const o=piece(parent,small,col,x,y,z,tilt);
    o.scale.set(w,h,d);return o;
  }
  const sun=0xffc444,cream=0xffefd4;
  if(clovers.has(id)) {
    const fire=id==='emberoll'||id==='blazeroll';
    const stem=fire?0xb44231:0x247d46;
    const leaf=fire?0xff8728:0x6fcf48;
    if(id==='tumblet'){
      // A three-leaf sprig grows out of the forehead. The two outside
      // leaves are already part of the seed crest.
      oval(rig.crest,leaf,0,1.5,-.1,.32,.52,.19,.1);
      oval(rig.crest,sun,0,1.11,.22,.18,.18,.16);
      oval(rig.crest,cream,-.05,1.15,.36,.065,.065,.035);
    }
    // Folded leaves wrap round the back so the pet is recognisable from
    // above, even when running away from the camera.
    const R=rad/1.05;
    if(rig.tail){
      rig.tail.clear();
      oval(rig.tail,stem,0,.08*R,-.25*R,.14*R,.13*R,.29*R);
      oval(rig.tail,leaf,0,.21*R,-.47*R,.19*R,.22*R,.17*R);
    }
    if(id==='emberoll'||id==='budroll'){
      for(const s of [-1,1]){
        const frond=oval(rig.crest,fire?0xd94527:0x58ad3b,s*.64,.88,-.11,.19,.61,.16,-s*.98);
        frond.rotation.x=-.24;
      }
    }
    if(id==='blazeroll'){
      const track=piece(body,tor(R*.94,.029),0x82382f,0,R*.43,0);
      track.rotation.x=Math.PI*.51;
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        piece(track,oct(R*.102),j%2?sun:leaf,R*.94*Math.cos(a),R*.94*Math.sin(a),0);
      }
    }
    if(id==='bloomroll'){
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7;
        const bloom=oval(rig.crest,j%2?0xffc04b:0xffdf81,Math.cos(a)*.82,.86,Math.sin(a)*.82,.32,.27,.36);
        bloom.rotation.y=-a;
      }
    }
    const wrap=rig.leaves=new THREE.Group();
    wrap.position.set(0,R*1.02,-.9*R);body.add(wrap);
    for(const s of [-1,1]){
      const l=oval(wrap,stem,s*.35*R,0,.04*R,.33*R,.62*R,.18*R,-s*.58);
      l.rotation.y=-s*.31;
      oval(wrap,leaf,s*.32*R,.07*R,-.08*R,.105*R,.43*R,.063*R,-s*.58);
    }
    piece(wrap,oct(.13*R),sun,0,-.18*R,-.2*R);
  }else if(magicians.has(id)){
    const warm=id==='charmimp'||id==='hearthimp';
    const ink=warm?0x973464:0x4d2b70,hem=warm?0xff98ad:0x9562cf;
    // The mantle trails behind the shoulders as the pet changes speed.
    if(rig.tail){body.remove(rig.tail);rig.tail=null}
    const cape=rig.mantle=new THREE.Group();
    cape.position.set(0,-r*.85,-.06);head.add(cape);
    const collar=piece(cape,tor(r*.91,r*.19),ink,0,-.01,0);
    collar.rotation.x=Math.PI*.46;
    piece(cape,star(r*.28),sun,0,-.035,r*.98);
    for(const s of [-1,1]){
      const o=oval(cape,ink,s*.43*r,-.76*r,-.79*r,.61*r,1.14*r,.25*r,s*.28);
      o.rotation.x=.36;
      oval(cape,hem,s*.68*r,-1.27*r,-1.2*r,.36*r,.49*r,.085*r,s*.28);
    }
    piece(cape,warm?oct(r*.24):star(r*.31),sun,0,-.49*r,-1.08*r);
    const hand=rig.arms[1];
    if(hand?.children?.[1]){
      const wand=rig.wand=new THREE.Group();
      wand.position.copy(hand.children[1].position);
      hand.add(wand);
      piece(wand,cyl(.021,.024,r*1.56,7),ink,0,0,0,-.28);
      const light=GLOW(warm?0xffdf99:0xffbe4a);
      if(id==='infernimp'){
        // A gold nib and a broad, two-tone quill of fire.
        piece(wand,oct(r*.23),sun,r*.26,r*1.05,0);
        oval(wand,0xce3f2a,r*.62,r*1.94,0,r*.41,r*.89,r*.22,-.48);
        oval(wand,light,r*.62,r*1.91,r*.13,r*.21,r*.67,r*.14,-.48);
        for(const s of [-1,1]){
          piece(cape,cone(.38*r,1.4*r),0xd73a27,s*r*.89,-.15*r,-.57*r,-s*1.04);
          piece(cape,cone(.26*r,.93*r),sun,s*r*.89,-.15*r,-.37*r,-s*1.04);
        }
      }else{
        piece(wand,warm?oct(r*.33):star(r*.42),light,r*.44,r*1.58,0);
        oval(wand,cream,r*.42,r*1.61,r*.09,r*.12,r*.12,r*.07);
      }
      if(id==='heximp'){
        const puff=rig.smoke=piece(wand,tor(r*.34,r*.045),GLOW(0xf6dda6,{opacity:.82}),r*.56,r*2.17,0);
        puff.rotation.x=1.15;
      }
      wand.rotation.x=.64;
    }
    if(warm){
      // Carry cocoa with the free hand. The cauldron turns into a mug
      // with a striped scarf and a pair of soft earmuffs.
      const mug=id==='hearthimp';
      const side=rig.arms[0];
      const pot=new THREE.Group();side.add(pot);
      pot.position.copy(side.children[1].position);
      pot.position.x-=r*.38;pot.position.z+=r*.42;pot.rotation.z=.35;
      const rim=mug?.45:.59;
      if(mug){
        piece(pot,cyl(r*.46,r*.41,r*.83,14),0x276b75,0,-.45*r,0);
        piece(pot,tor(r*.28,r*.083),0x276b75,.45*r,0,0);
        for(const s of [-1,1]){
          oval(head,cream,s*.95*r,.13*r,0,.36*r,.49*r,.45*r);
          oval(head,0x23999b,s*1.12*r,.14*r,0,.25*r,.35*r,.34*r);
          const wrap=oval(cape,0x24818a,s*.46*r,-.91*r,-r,.7*r,.23*r,.38*r,s*.29);
          wrap.rotation.x=.15;
        }
        const trim=piece(cape,tor(r*.98,r*.21),0x21717d,0,.17*r,0);trim.rotation.x=Math.PI*.48;
      }else{
        oval(pot,0x3c324f,0,-.03*r,0,.69*r,.56*r,.63*r);
        for(const s of [-1,1])piece(pot,tor(.19*r,.065*r),sun,s*.62*r,.15*r,0);
      }
      const lip=piece(pot,tor(r*rim,r*.065),cream,0,.36*r,0);
      lip.rotation.x=Math.PI/2;
      oval(pot,0x954329,0,.36*r,0,r*rim,.067*r,r*rim);
      oval(pot,cream,-.18*r,.46*r,.13*r,.16*r,.15*r,.18*r);
    }
    if(id==='scorchimp'){
      // Buckle the grimoire to a diagonal satchel strap. Both sides of
      // the costume then read, even before the player sees its back.
      const strap=piece(body,tor(.34*fat,.047*fat),0x6a3347,0,body.children[0].position.y,0);
      strap.scale.set(1.19,.965,1);
      strap.rotation.set(Math.PI/2,0,.91,'ZXY');
      piece(strap,oct(.076*fat),sun,.115*fat,.329*fat,0);
      piece(cape,box(.36,.39,.085),0x663737,0,-1.56*r,-1.42*r,.2);
      piece(cape,box(.3,.33,.085),cream,0,-1.45*r,-1.44*r,.2);
      const book=piece(cape,box(.36,.39,.04),0x914636,0,-1.55*r,-1.51*r,.2);
      piece(book,star(.087),sun,0,.195,-.027);
      for(const s of [-1,1]){
        piece(book,box(.071,.07,.05),0x442743,s*.146,-.005,-.012);
        piece(book,box(.071,.07,.05),0x442743,s*.146,.324,-.012);
      }
    }
  }else{
    const reef=id==='pearlcrab'||id==='reefcrab';
    const enamel=reef?0x4cb795:id==='snapclaw'?0xd63f38:0xf26a44,tip=reef?0xd6fff4:0xffbf7a;
    if(id==='snapclaw'){
      // A tied sparring band and one wrapped, heavier claw.
      const band=piece(head,tor(r*.808,r*.104),0xa92e3f,0,r*.61,0);
      band.rotation.x=Math.PI/2;
      for(const side of [-1,1]){
        const end=oval(head,enamel,-.91*r,.61*r+side*.26*r,-.3*r,.43*r,.13*r,.085*r,-side*.46);
        end.rotation.y=-.48;
      }
      piece(head,oct(.19*r),sun,0,r*.61,r*.845);
    }
    if(rig.tail){body.remove(rig.tail);rig.tail=null}
    rig.pincers=[];
    for(const s of [-1,1]){
      const claw=new THREE.Group();body.add(claw);
      claw.position.set(s*rad*.76,.28*fat,rad*.73);
      claw.scale.setScalar(fat*(s===1&&id==='snapclaw'?1.38:1));
      oval(claw,mix(base,dark,.3),s*.06,-.022,0,.19,.073,.09,s*.22);
      oval(claw,enamel,s*.18,0,.06,.15,.145,.13);
      const left=piece(claw,cone(.093,.228,8),enamel,s*.275,.035,.06,s*.19);
      const right=piece(claw,cone(.085,.2,8),tip,s*.089,.041,.073,-s*.21);
      if(id==='snapclaw'&&s===1){
        const cuff=piece(claw,tor(.081,.025),0x263961,s*.05,-.025,0);
        cuff.rotation.y=Math.PI/2;
        for(const dx of [-1,1])oval(claw,cream,.158+dx*.036,-.022,.179,.015,.057,.012,-.29);
      }
      rig.pincers.push({s,claw,left,right});
    }
    // A knotted sailor collar becomes either a kelp garden or a
    // captain's hat, matching the field-guide entries.
    const band=piece(body,tor(rad*.887,.032),reef?0x327361:0x1f3768,0,.18+.33*rad,-.04);
    band.rotation.x=Math.PI/2;band.scale.y=1.04;
    oval(body,cream,0,.18+.33*rad,-rad*.955-.04,.09,.065,.07);
    if(id==='reefcrab'){
      const fish=rig.fish=new THREE.Group();body.add(fish);
      fish.position.set(0,.24+.67*rad,-rad*.81);
      oval(fish,0xff963e,0,0,0,.149,.079,.062);
      piece(fish,cone(.072,.119,5),0xff8156,-.207,0,0,-Math.PI/2);
      oval(fish,0x282447,.058,.011,-.06,.019,.022,.016);
    }
    for(const s of [-1,1]){
      if(reef){
        const k=oval(body,0x429966,s*rad*.45,.21+rad*.9,-.18,.087,.28,.07,-s*.28);
        k.rotation.x=-.25;
        oval(body,tip,s*rad*.55,.24+rad,-.24,.059,.13,.035,-s*.28);
      }else{
        piece(body,oct(.065),sun,s*rad*.5,.28+.58*rad,-rad*.64);
      }
    }
    if(id==='cutlaw'){
      oval(head,0x273c66,0,r,0,1.4*r,.24*r,.99*r);
      oval(head,0x23345b,0,r*1.33,0,1.2*r,.62*r,.68*r);
      piece(head,star(r*.38),sun,0,r*1.35,r*.67);
    }
  }
}

// ------------------------------------------------------------------ type features (ctx, look, type)
const side = (fn) => { for (const sx of [-1, 1]) fn(sx); };
const FEATURES = {
  bloom: [
    (c) => side((sx) => { const l = c.mk(sph(c.headR * 0.32, 0.55, 1.7, 0.25), c.M(0x5ccf5a), sx * c.headR * 0.62, c.headTop * 0.9, 0); l.rotation.z = -sx * 0.6; c.head.add(l); }),
    (c) => { const f = new THREE.Group(); f.position.set(c.headR * 0.3, c.headTop + 0.02, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; f.add(c.mk(sph(0.07, 1, 0.5, 1.4), c.M(i % 2 ? 0xff9ad0 : 0xfff0f6), Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08)); } f.add(c.mk(sph(0.05), c.M(0xffd23f), 0, 0.02, 0)); c.head.add(f); },
    (c) => { if (!c.rig.tail) return; const l = c.mk(sph(0.14, 0.4, 1.5, 0.8), c.M(0x4fb84a), 0, 0.05, -0.05); c.rig.tail.add(l); },
  ],
  ember: [
    (c) => { for (let i = 0; i < 3 + c.rank; i++) { const k = i - (2 + c.rank) / 2; const f = c.mk(cone(0.07 + 0.02 * c.rank, (0.22 + 0.08 * c.rank) * (1 - Math.abs(k) * 0.15), 7), c.GLOW(i % 2 ? 0xffd23f : 0xff7a2a), k * 0.08, c.headTop, -0.04 - Math.abs(k) * 0.03); f.rotation.x = -0.3; f.castShadow = false; c.head.add(f); c.rig.flick.push(f); } },
    (c) => { if (!c.rig.tail) return; const f = c.mk(cone(0.11, 0.3, 7), c.GLOW(0xff9a3a), 0, 0, 0); f.position.set(0, (c.rig.tailLen || 0.4) * 0.6, -(c.rig.tailLen || 0.4) * 0.6); f.castShadow = false; c.rig.tail.add(f); c.rig.flick.push(f); },
    (c) => side((sx) => { const e = c.mk(sph(0.06), c.GLOW(0xffb03a), sx * c.rad * 0.6, c.H * 0.3, c.rad * 0.4); e.castShadow = false; c.body.add(e); c.rig.flick.push(e); }),
  ],
  brine: [
    (c) => { const f = c.mk(cone(0.16, 0.38 + 0.1 * c.rank, 4), c.M(c.accent), 0, c.H * 0.55, -c.rad * 0.25); f.scale.z = 0.25; f.rotation.x = -0.35; c.body.add(f); },
    (c) => side((sx) => { const f = c.mk(sph(0.16, 0.25, 0.7, 1.2), c.M(mix(c.accent, 0xffffff, 0.3)), sx * c.headR * 0.95, 0, -0.02); f.rotation.z = sx * 0.6; c.head.add(f); }),
    (c) => { for (let i = 0; i < 3; i++) { const b = c.mk(sph(0.05 + i * 0.015), c.GLOW(0xcfe6ff, { opacity: 0.65 }), 0.1 * i - 0.1, c.headTop + 0.12 + i * 0.1, 0.05); b.castShadow = false; c.head.add(b); c.rig.flick.push(b); } },
  ],
  spark: [
    (c) => side((sx) => { const a = new THREE.Group(); a.position.set(sx * c.headR * 0.45, c.headTop * 0.9, 0); const s1 = c.mk(box(0.05, 0.18, 0.05), c.M(0x2a2a3a)); s1.rotation.z = sx * 0.4; a.add(s1); const s2 = c.mk(box(0.05, 0.16, 0.05), c.M(0xffd23f), sx * 0.08, 0.15, 0); s2.rotation.z = -sx * 0.5; a.add(s2); const t = c.mk(sph(0.06), c.GLOW(0xfff4a0), sx * 0.05, 0.3, 0); t.castShadow = false; a.add(t); c.rig.flick.push(t); c.head.add(a); }),
    (c) => side((sx) => { const k = c.mk(sph(c.headR * 0.22, 1, 1, 0.4), c.GLOW(0xffe040), sx * c.headR * 0.62, -c.headR * 0.2, c.faceZ * 0.8); k.castShadow = false; c.head.add(k); c.rig.flick.push(k); }),
    (c) => { if (!c.rig.tail) return; const z = c.mk(box(0.18, 0.06, 0.04), c.M(0xffd23f), 0, (c.rig.tailLen || 0.3) * 0.7, -(c.rig.tailLen || 0.3) * 0.5); z.rotation.z = 0.7; c.rig.tail.add(z); },
  ],
  frost: [
    (c) => { for (let i = 0; i < 3 + c.rank; i++) { const s = c.mk(cone(0.06, 0.22 + 0.05 * (i % 2), 5), c.M(0xe8faff), (i - (2 + c.rank) / 2) * 0.1, c.H * 0.62, -c.rad * 0.25 - i * 0.04); s.rotation.x = -0.5; c.body.add(s); } },
    (c) => { const h = c.mk(oct(0.1 + 0.03 * c.rank), c.GLOW(0xbff0ff, { opacity: 0.85 }), 0, c.headTop + 0.08, c.headR * 0.2); h.scale.y = 1.8; h.castShadow = false; c.head.add(h); },
    (c) => { const s = c.mk(tor(c.headR * 0.95, 0.06), c.M(0xffffff), 0, -c.headR * 0.5, 0); s.rotation.x = Math.PI / 2; c.head.add(s); },
  ],
  gale: [
    (c) => { if (c.rig.wings.length) return; side((sx) => { const w = new THREE.Group(); w.position.set(sx * c.rad * 0.6, c.H * 0.62, -c.rad * 0.15); w.add(c.mk(sph(0.26, 1.3, 0.16, 0.7), c.M(mix(c.belly, c.accent, 0.3)), sx * 0.24, 0, 0)); c.body.add(w); c.rig.wings.push({ o: w, sx }); }); },
    (c) => { for (let i = 0; i < 3; i++) { const f = c.mk(sph(0.06, 0.6, 2.2, 0.4), c.M(i === 1 ? c.accent : c.belly), (i - 1) * 0.06, c.headTop + 0.1, -0.02); f.rotation.z = (i - 1) * 0.4; c.head.add(f); } },
    (c) => { const r = c.mk(tor(c.rad * 0.7, 0.025), c.GLOW(0xe8fbf8, { opacity: 0.6 }), 0, c.H * 0.25, 0); r.rotation.x = Math.PI / 2; r.userData.spinAxis='z'; r.castShadow = false; c.body.add(r); c.rig.spin.push(r); },
  ],
  sand: [
    (c) => side((sx) => { const e = c.mk(cone(c.headR * 0.38, c.headR * 1.1, 4), c.M(c.base), sx * c.headR * 0.55, c.headTop * 0.8, 0); e.scale.z = 0.35; e.rotation.z = -sx * 0.45; c.head.add(e); }),
    (c) => { for (let i = 0; i < 3; i++) { const p = c.mk(sph(c.rad * 0.38, 1.1, 0.35, 0.8), c.M(mix(0xe0b86a, c.dark, i * 0.15)), 0, c.H * (0.48 + i * 0.07), -c.rad * 0.3 + i * 0.05); c.body.add(p); } },
    (c) => { const s = c.mk(box(c.headR * 1.4, 0.05, 0.03), c.M(c.dark), 0, c.headR * 0.45, c.faceZ * 0.95); c.head.add(s); },
  ],
  gear: [
    (c) => { const g = new THREE.Group(); g.position.set(0, c.H * 0.6, -c.rad * 0.6); g.add(c.mk(cyl(0.16, 0.16, 0.05, 10), c.M(0xa3a9b6))); g.children[0].rotation.x = Math.PI / 2; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const t = c.mk(box(0.06, 0.06, 0.05), c.M(0x8a909c), Math.cos(a) * 0.18, Math.sin(a) * 0.18 - 0.03, 0); g.add(t); } c.body.add(g); c.rig.spin.push(g); g.userData.spinAxis = 'z'; },
    (c) => side((sx) => { const b = c.mk(cyl(0.05, 0.05, 0.06, 6), c.M(0x6a707c), sx * c.headR * 0.8, 0, 0); b.rotation.z = Math.PI / 2; c.head.add(b); }),
    (c) => { const a = c.mk(cyl(0.015, 0.015, 0.3, 5), c.M(0x4a505c), 0, c.headTop, 0); c.head.add(a); const t = c.mk(sph(0.05), c.GLOW(0xff4d4d), 0, c.headTop + 0.3, 0); t.castShadow = false; c.head.add(t); c.rig.flick.push(t); },
  ],
  gloam: [
    (c) => { const h = c.mk(cone(c.headR * 1.05, c.headR * 1.3, 12), c.M(mix(c.dark, 0x1a1030, 0.4)), 0, c.headTop * 0.55, -c.headR * 0.12); h.rotation.x = -0.25; c.head.add(h); },
    (c) => { for (let i = 0; i < 3; i++) { const w = c.mk(sph(0.08, 1, 1.4, 1), c.GLOW(0xc8a8ff, { opacity: 0.5 }), Math.sin(i * 2.1) * c.rad * 0.9, c.H * (0.3 + i * 0.2), Math.cos(i * 2.1) * c.rad * 0.9); w.castShadow = false; c.body.add(w); c.rig.flick.push(w); } },
    (c) => { if (!c.rig.tail) return; const w = c.mk(cone(0.1, 0.35, 8), c.GLOW(0x9a7ae0, { opacity: 0.6 }), 0, 0.1, -0.15); w.rotation.x = -2.2; w.castShadow = false; c.rig.tail.add(w); },
  ],
  primal: [
    (c) => side((sx) => { const h = c.mk(cone(0.06 + 0.02 * c.rank, 0.22 + 0.1 * c.rank, 6), c.M(0xf2e8d8), sx * c.headR * 0.5, c.headTop * 0.85, c.headR * 0.1); h.rotation.z = -sx * 0.5; h.rotation.x = -0.3; c.head.add(h); }),
    (c) => { for (let i = 0; i < 4 + c.rank; i++) { const s = c.mk(cone(0.07, 0.2, 5), c.M(c.dark), 0, c.H * 0.6 - i * 0.03, c.rad * 0.25 - i * 0.12); s.rotation.x = -0.6; c.body.add(s); } },
    (c) => side((sx) => { for (let i = 0; i < 3; i++) { const s = c.mk(box(0.12, 0.025, 0.02), c.M(c.dark), sx * c.rad * 0.7, c.H * 0.35 + i * 0.07, 0); s.rotation.z = sx * 0.3; c.body.add(s); } }),
  ],
  grit: [
    (c) => { const b = c.mk(tor(c.headR * 0.98, 0.045), c.M(0xe0553d), 0, c.headR * 0.38, 0); b.rotation.x = Math.PI / 2; c.head.add(b); const t = c.mk(box(0.04, 0.2, 0.03), c.M(0xe0553d), 0.05, c.headR * 0.2, -c.headR); t.rotation.z = 0.4; c.head.add(t); },
    (c) => { for (const a of c.rig.arms) a.add(c.mk(sph(0.14, 1, 0.9, 1), c.M(0xffffff), 0, -0.36, 0)); if (!c.rig.arms.length) side((sx) => c.body.add(c.mk(sph(0.13), c.M(0xffffff), sx * c.rad * 0.9, c.H * 0.4, c.rad * 0.3))); },
    (c) => { const s = c.mk(tor(c.rad * 0.6, 0.05), c.M(0xffd23f), 0, c.H * 0.38, 0); s.rotation.x = Math.PI / 2; c.body.add(s); },
  ],
  sugar: [
    (c) => { const f = c.mk(sph(c.headR * 1.02, 1, 0.45, 1), c.M(0xfff0f6), 0, c.headTop * 0.55, 0); c.head.add(f); const ch = c.mk(sph(0.07), c.M(0xff3a5a), 0, c.headTop + 0.06, 0); c.head.add(ch); },
    (c) => { const cols = [0xff5f8f, 0xffd23f, 0x52d06a, 0x4d8dff, 0x9b6bff]; for (let i = 0; i < 10; i++) { const a = i * 2.4, y = c.H * (0.25 + (i % 4) * 0.12); const s = c.mk(box(0.06, 0.02, 0.02), c.M(cols[i % 5]), Math.sin(a) * c.rad * 0.85, y, Math.cos(a) * c.rad * 0.85); s.rotation.set(a, a * 2, 0); c.body.add(s); } },
    (c) => { if (!c.rig.tail) return; c.rig.tail.add(c.mk(sph(0.12, 1, 1, 1), c.M(0xff8fc8), 0, (c.rig.tailLen || 0.3) * 0.55, -(c.rig.tailLen || 0.3) * 0.6)); },
  ],
  paper: [
    (c) => side((sx) => { const e = c.mk(cone(c.headR * 0.42, c.headR * 0.9, 3), c.M(0xfffaf0), sx * c.headR * 0.55, c.headTop * 0.85, 0); e.rotation.z = -sx * 0.25; c.head.add(e); }),
    (c) => { for (let i = 0; i < 3; i++) { const l = c.mk(box(c.rad * 1.3, 0.012, 0.012), c.M(0x9a8a68), 0, c.H * (0.3 + i * 0.12), c.rad * 0.55); c.body.add(l); } },
    (c) => { if (!c.rig.tail) return; const t = c.mk(cone(0.14, 0.32, 3), c.M(0xf6eedd), 0, (c.rig.tailLen || 0.3) * 0.6, -(c.rig.tailLen || 0.3) * 0.6); t.rotation.x = -1.2; c.rig.tail.add(t); },
  ],
  titan: [
    (c) => side((sx) => { const p = c.mk(sph(c.rad * 0.38, 1, 0.6, 1), c.M(mix(c.dark, 0x8a7a6a, 0.4)), sx * c.rad * 0.75, c.H * 0.6, 0); c.body.add(p); }),
    (c) => { const h = c.mk(cone(0.1 + 0.04 * c.rank, 0.3 + 0.12 * c.rank, 6), c.M(0x4a3a2a), 0, c.headTop, c.headR * 0.4); h.rotation.x = 0.5; c.head.add(h); },
    (c) => { const b = c.mk(box(c.headR * 1.5, c.headR * 0.3, c.headR * 0.4), c.M(c.dark), 0, c.headR * 0.4, c.headR * 0.4); c.head.add(b); },
  ],
  trick: [
    (c) => { const col = new THREE.Group(); col.position.y = c.H * 0.52; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p = c.mk(cone(0.09, 0.22, 4), c.M(i % 2 ? 0xc25bff : 0xffd23f), Math.sin(a) * c.rad * 0.6, 0, Math.cos(a) * c.rad * 0.6); p.rotation.set(Math.cos(a) * 1.6, 0, -Math.sin(a) * 1.6); col.add(p); } c.body.add(col); },
    (c) => side((sx) => { const s = c.mk(star(c.headR * 0.18), c.M(0xffd23f), sx * c.headR * 0.62, -c.headR * 0.15, c.faceZ * 0.85); c.head.add(s); }),
    (c) => side((sx) => { const h = c.mk(cone(0.08, 0.3, 6), c.M(sx < 0 ? 0xc25bff : 0x4dd0ff), sx * c.headR * 0.45, c.headTop * 0.85, 0); h.rotation.z = -sx * 0.7; c.head.add(h); h.add(c.mk(sph(0.05), c.M(0xffd23f), 0, 0.3, 0)); }),
  ],
  astral: [
    (c) => { const h = new THREE.Group(); h.position.y = c.headTop + 0.18; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const s = c.mk(star(0.06), c.GLOW(0xfff2a8), Math.sin(a) * c.headR * 0.75, 0, Math.cos(a) * c.headR * 0.75); s.castShadow = false; h.add(s); } c.head.add(h); c.rig.spin.push(h); },
    (c) => { const m = c.mk(tor(c.headR * 0.4, 0.05), c.M(0xfff2a8), c.headR * 0.2, c.headTop + 0.05, 0); m.scale.set(1, 1, 0.6); c.head.add(m); },
    (c) => { for (let i = 0; i < 6; i++) { const d = c.mk(sph(0.03), c.GLOW(0xffffff), Math.sin(i * 1.9) * c.rad * 0.7, c.H * (0.25 + (i % 3) * 0.15), Math.cos(i * 1.9) * c.rad * 0.7 + 0.02); d.castShadow = false; c.body.add(d); c.rig.flick.push(d); } },
  ],
};

// ------------------------------------------------------------------ idle animation
// Find the support point of a folded pose once, in the pet's own frame.
// Soles, tails, shells and belly shapes differ. Measuring in world Y
// would invert the support on a loop or a banked vehicle.
const relative=new THREE.Matrix4(),inverseRoot=new THREE.Matrix4();
function seatedHeight(g,r){
  g.updateWorldMatrix(true,true);
  inverseRoot.copy(g.matrixWorld).invert();
  let floor=Infinity;
  r.bob.traverseVisible(o=>{
    const points=o.geometry?.attributes?.position;
    if(!points)return;
    const e=relative.multiplyMatrices(inverseRoot,o.matrixWorld).elements;
    for(let i=0;i<points.count;i++){
      floor=Math.min(floor,points.getX(i)*e[1]+points.getY(i)*e[5]+points.getZ(i)*e[9]+e[13]);
    }
  });
  return Number.isFinite(floor)?-floor:0;
}

export function animatePet(g, t, dt, mood = 'idle') {
  const P = g?.userData?.pet; if (!P) return;
  const r = P.rig;
  const curled=mood==='curl',riding=mood==='ride';
  if(curled)mood='sleep';
  const sp = mood === 'happy' ? 2 : mood === 'hurt' ? 3 : mood === 'sleep' ? 0.4 : 1;
  const amp = mood === 'faint' ? 0 : mood === 'sleep' ? 0.3 : 1;
  const k = t * sp;
  // Ease from a held pose into a gait and back. The outer root remains
  // at its ground sample, so a hop never feeds height back into the trail.
  const pace=r.pace=((r.pace||0)+((mood==='walk'?1:0)-(r.pace||0))*(1-Math.exp(-14*dt)))*amp;
  const skip=Math.sin(t*8.6)*pace;
  if(!r.serpent){
    for(let i=0;i<r.legs.length;i++)r.legs[i].rotation.x=(i===0||i===3?1:-1)*skip*.48;
  }
  for(let i=0;i<r.arms.length;i++)r.arms[i].rotation.x=(i%2?1:-1)*skip*.44;
  if(r.leaves)r.leaves.rotation.z=.1*Math.sin(k*3)*amp+.2*skip;
  if(r.mantle)r.mantle.rotation.x=.044*Math.sin(k*2.7)*amp+.32*pace;
  if(r.wand)r.wand.rotation.x=.64+.14*Math.sin(k*4)*amp;
  if(r.smoke){
    const pulse=(t*.62)%1;
    r.smoke.scale.setScalar(.7+pulse*.7);
    r.smoke.position.y=(2.09+.63*pulse)*r.crest.scale.y;
  }
  if(r.fish){
    r.fish.position.x=.081*Math.sin(t*2.3);
    r.fish.rotation.z=.19*Math.cos(t*2.3);
  }
  if(r.pincers){
    for(const {s,claw,left,right} of r.pincers){
      const pinch=.11*Math.sin(k*3.8+s)*amp;
      left.rotation.z=s*(.19+pinch);
      right.rotation.z=-s*(.21+pinch);
      claw.rotation.z=s*(.16+.1*Math.sin(k*3+s)*amp)+.2*skip;
    }
  }
  r.bob.position.y = (r.floats ? 0.08 + Math.sin(k * 2) * 0.08 : Math.abs(Math.sin(k * 2.2)) * 0.03) * amp + (mood === 'happy' ? Math.abs(Math.sin(k * 6)) * 0.18 : 0);
  if(!r.floats)r.bob.position.y+=Math.abs(skip)*(P.plan==='blob'?.15:.065);
  if (r.body) { const b = 1 + Math.sin(k * 2.4) * 0.02 * amp; r.body.scale.set(b, 1 / b, b); }
  if(r.crest){
    const wind=['seed','bud','flower','flame','plume','leaf','wick'].includes(r.mark);
    r.crest.rotation.z=wind?Math.sin(k*3.1)*.09*amp:0;
    if(r.mark==='halo'||r.mark==='star')r.crest.rotation.y=k*.7;
  }
  if (r.head) r.head.rotation.z = Math.sin(k * 1.3) * 0.05 * amp;
  if (r.tail) r.tail.rotation.y = Math.sin(k * 3.1) * 0.35 * amp;
  for (const w of r.wings) w.o.rotation.z = w.sx * (0.2 + Math.sin(k * (r.floats ? 6 : 4)) * 0.3) * amp;
  for (let i = 0; i < r.legs.length && r.serpent; i++) r.legs[i].position.x = Math.sin(k * 2 + i * 0.9) * 0.1 * amp;
  for (let i = 0; i < r.flick.length; i++) { const f = r.flick[i]; const s = 1 + Math.sin(t * 9 + i * 1.7) * 0.15; f.scale.set(s, 1 + Math.sin(t * 11 + i) * 0.2, s); }
  for (const s of r.spin) { if (s.userData.spinAxis === 'z') s.rotation.z += dt * 1.5; else s.rotation.y += dt * 1.2; }
  const closed=mood==='sleep'||Math.sin(t*.9)>.9989;
  r.eyes.visible=!closed;r.lids.visible=closed;
  if(curled||riding){
    // Fold a pair of long hind legs forwards, bring four paws in under
    // the body or tuck short talons back. Blobs keep both soles flat.
    const angle=P.plan==='biped'?-1.18:P.plan==='bird'?1.1:P.plan==='quad'?1.02:P.plan==='shell' ? .38 : 0;
    if(!r.serpent)for(let i=0;i<r.legs.length;i++)r.legs[i].rotation.x=i<2?angle:-angle;
    r.bob.rotation.z=0;
    r.bob.position.y=0;
    r.head.position.copy(r.neck);
    if(curled){
      r.head.rotation.x=(r.chin ? .29 : .105)+.03*Math.sin(t*2.5);
      r.head.rotation.z=-.15;
      r.head.position.y-=.17*r.chin;
      r.head.position.z+=.21*r.chin;
    }else r.head.rotation.x=-.055+.035*Math.sin(t*4.2);
    for(const a of r.arms)a.rotation.x=curled?-.93:-.49;
    if(r.tail)r.tail.rotation.y=curled ? .9 : .69+.16*Math.sin(t*4);
    for(const w of r.wings)w.o.rotation.z=-w.sx*.35;
    const key=curled?'bedHeight':'seatHeight';
    r.bob.position.y=r[key]??=seatedHeight(g,r);
    r.sitting=true;
  }else if(r.sitting){
    r.head.position.copy(r.neck);
    r.head.rotation.x=0;r.sitting=false;
  }
}
export function disposePet(g) { try { g?.parent?.remove(g); g?.traverse?.((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); if (o.userData?._emc) { o.userData._emc.dispose?.(); o.userData._emc = null; } }); } catch (e) {} }

// Coordinates relative to the skull, including round pets with a face on the torso.
function signature(c,mark){
  const {head,headR:r,plan,M,base,accent,dark,belly,rank}=c;
  const crest=new THREE.Group();head.add(crest);
  c.rig.crest=crest;
  c.rig.mark=mark;
  crest.scale.setScalar(r);
  if(plan==='blob'||plan==='float')crest.position.z=-r*.87;
  const gold=0xffc34c,leaf=0x59bc68,coal=0xe85037;
  const add=(geo,col,x,y,z,angle=0)=>{
    const o=c.mk(geo,M(col),x,y,z);o.rotation.z=angle;crest.add(o);return o;
  };
  const oval=(x,y,z,w,h,d,col,a)=>add(sph(1),col,x,y,z,a).scale.set(w,h,d);
  const spike=(x,y,z,w,h,col,a)=>add(cone(w,h,7),col,x,y,z,a);
  const ring=(y,w,col)=>{const t=add(tor(w,.065),col,0,y,0);t.rotation.x=Math.PI/2;};
  const pair=fn=>{fn(-1);fn(1)};
  if(plan==='quad'&&mark!=='ears'&&mark!=='fang'&&mark!=='horns'){
    pair(i=>oval(i*.8,.55,0,.26,.53,.24,dark,-i*.72));
  }
  if(c.rig.tail&&plan==='quad'){
    const t=c.rig.tailLen||.3;
    const tuft=c.mk(sph(.125,1,1.45,1),M(accent),0,t*.55,-t*.76);
    tuft.rotation.x=-.7;c.rig.tail.add(tuft);
  }
  switch(mark){
    case 'ears':case 'fang':case 'horns':case 'bat':
      pair(i=>{
        spike(i*.58,.55,0,.4,mark==='bat'?1.16:.92,mark==='horns'?belly:dark,-i*.32);
        if(mark!=='horns')oval(i*.75,1,.19,.14,.31,.08,accent,-i*.32);
        if(mark==='fang')spike(i*.3,-.29,.9,.12,.45,0xfff6df,Math.PI);
        if(mark==='bat')oval(i*1.12,.18,-.13,.65,.3,.14,dark,i*.4);
      });break;
    case 'seed':case 'leaf':case 'bud':case 'flower':case 'heart':case 'laurel':
      pair(i=>oval(i*.36,1.02,0,.25,.61,.17,mark==='heart'?0xff7695:leaf,-i*.98));
      if(mark==='flower')for(let j=0;j<6;j++){const a=j*Math.PI/3;oval(Math.sin(a)*.35,1.32+Math.cos(a)*.35,.24,.22,.32,.13,belly,-a)}
      if(mark==='bud'||mark==='flower')oval(0,1.32,.39,.26,.28,.18,mark==='bud'?0xff8299:gold);
      if(mark==='laurel'||mark==='leaf')pair(i=>oval(i*.81,.72,.1,.25,.59,.14,gold,-i*.6));break;
    case 'coal':case 'flame':case 'wick':case 'fuse':case 'steam':
      if(mark==='wick'||mark==='fuse')add(cyl(.065,.08,.57),dark,0,.75,0,-.18);
      if(mark==='steam'){pair(i=>add(cyl(.16,.21,.66),dark,i*.41,.67,0));break}
      oval(.07,1.24,0,.34,.48,.32,coal,-.28);
      oval(.04,1.21,.23,.2,.32,.15,gold,-.28);
      if(mark==='flame')pair(i=>spike(i*.44,.69,0,.31,.96,coal,-i*.44));break;
    case 'jelly':case 'kraken':case 'slime':case 'cloud':case 'hive':
      oval(0,.66,0,1.1,.56,.99,mark==='hive'?gold:accent);
      if(mark==='hive'){ring(.84,1,dark);ring(1.1,.69,dark)}
      else pair(i=>oval(i*.89,.46,0,.29,mark==='kraken'?.98:.39,.38,accent,i*.16));break;
    case 'dig':
      pair(i=>oval(i*.85,-.38,.34,.37,.22,.4,belly,-i*.23));
      if(rank>0){pair(i=>spike(i*.55,.61,0,.23,.73,belly,-i*.38));spike(0,.78,0,.36,.95,gold,0)}
      else oval(0,1,0,.22,.29,.23,gold);
      break;
    case 'cone':case 'jar':case 'bell':case 'cap':case 'box':
      if(mark==='box'){add(box(1.42,.45,1.08),dark,0,.66,0);add(box(.22,.48,1.12),gold,0,.65,0);break}
      add(cyl(mark==='cone'?.12:.57,.79,.78,12),mark==='bell'?gold:accent,0,.64,0);
      ring(.72,.79,dark);ring(1.13,mark==='cone'?.39:.67,belly);
      if(mark==='cap')oval(0,.71,.66,.94,.1,.71,dark);break;
    case 'plug':case 'bolt':case 'antenna':case 'visor':case 'lure':case 'wisp':
      pair(i=>oval(i*.92,.18,0,.23,.42,.42,dark));
      if(mark==='visor')add(box(1.42,.18,.35),accent,0,.52,.61);
      else {const x=mark==='lure'?0:.53;add(cyl(.05,.07,.89),dark,x,.55,0);add(oct(.29),gold,x,1.49,0)}
      if(mark==='bolt')pair(i=>spike(i*.83,.31,0,.24,.96,gold,-i*.5));break;
    case 'halo':case 'star':case 'pearl':case 'stone':
      if(mark==='halo')ring(1.35,.82,gold);
      else add(mark==='star'?star(.46):mark==='pearl'?sph(.4):oct(.57),mark==='star'?gold:belly,0,1.08,.08);break;
    case 'reef':case 'crab':case 'thorns':
      pair(i=>{spike(i*.56,.56,0,.26,.89,accent,-i*.62);if(mark==='crab')oval(i*.96,1.18,0,.29,.29,.29,coal)});
      if(mark!=='crab')spike(0,.79,0,.35,.85,belly);break;
    case 'fin':case 'plume':case 'crest':case 'blade':case 'paper':
      for(let j=-1;j<=1;j++){
        const blade=mark==='blade'||mark==='paper';
        const f=add(blade?oct(.55):sph(.52),j?accent:belly,j*.36,1.02,j?-.1:0,-j*.57);
        f.scale.set(.47,j?1:1.43,blade?.19:.43);f.rotation.x=-.42;
      }break;
  }
}
