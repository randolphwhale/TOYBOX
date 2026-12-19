// gloom "Gloomwick Hollow" shared model helpers. Violet night, pumpkin orange, green glow, bone.
// All builders are pure (called from buildMesh), origin bottom-centre, front +Z. Materials come from F.m (cached).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';

export const GL = {
  violet: 0x4a2d7a, deep: 0x241638, plum: 0x6b3fa0, lilac: 0xb79cff, pumpkin: 0xff8c1a, pumpkinDark: 0xd9620f,
  bone: 0xe8e0d0, slime: 0x8cff6a, ghost: 0xf2eeff, wood: 0x5a4038, woodDark: 0x3a2a26, iron: 0x3b3550, stone: 0x7d7590,
  moss: 0x5f8a4a, candle: 0xfff1c9, flame: 0xffc24a, blush: 0xff9ab8, red: 0xd2344a, gold: 0xf2c14e, glass: 0x7fd6ff,
};
export const gk = (kit) => fkit(kit, 'gloom');
export const gm = (F, c, o) => F.m(c, o);
export const emis = (F, c, k = 0.9) => F.m(c, { emissive: c, emissiveIntensity: k });
export const ghostMat = (F, c = GL.ghost, o = 0.85) => F.m(c, { transparent: true, opacity: o, emissive: 0x6a5aa8, emissiveIntensity: 0.25 });

// pumpkin with ribs, stem, optional carved glowing face
export function pumpkin(kit, F, r = 0.4, { face = true, glow = true, color = GL.pumpkin, angry = false, patch = false } = {}) {
  const g = kit.group();
  const m = F.m(color);
  const core = kit.blob(r, m, undefined, 1.15, 0.82, 1.15); g.add(core);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = patch?new THREE.Mesh(new THREE.SphereGeometry(r*.55,12,10).translate(0,r*.55,0).scale(.9,1.45,.9),m)
      :kit.blob(r * 0.55, m, undefined, 0.9, 1.45, 0.9);
    rib.position.set(Math.sin(a) * r * 0.62, -r * 0.03, Math.cos(a) * r * 0.62); g.add(rib);
  }
  const stem = kit.cyl(r * 0.09, r * 0.13, r * 0.4, F.m(GL.moss), 6); stem.position.y = r * 1.55; stem.rotation.z = 0.25; g.add(stem);
  const leaf = kit.blob(r * 0.18, F.m(GL.moss), undefined, 1.6, 0.3, 1); leaf.position.set(r * 0.18, r * 1.58, 0); g.add(leaf);
  if (face) {
    const fm = glow ? emis(F, GL.flame, 1) : F.m(GL.deep);
    for (const sx of [-1, 1]) {
      const eye = kit.cone(r * 0.16, r * 0.24, fm, 3); eye.position.set(sx * r * 0.32, r * 0.88, r * 0.98); eye.rotation.x = Math.PI / 2; eye.rotation.y = angry ? sx * 0.5 : 0; eye.castShadow = false; g.add(eye);
    }
    const mouth = kit.box(r * 0.7, r * 0.13, r * 0.1, fm); mouth.position.set(0, r * 0.45, r * 1.02); mouth.castShadow = false; g.add(mouth);
    for (const sx of [-1, 1]) { const tooth = kit.box(r * 0.1, r * 0.1, r * 0.1, F.m(color)); tooth.position.set(sx * r * 0.15, r * 0.5, r * 1.05); g.add(tooth); }
  }
  return g;
}

// friendly ghost: teardrop body + wavy tail puffs + stubby arms + big eyes + blush. Returns {g, body, arms, tails, eyes}
export function ghost(kit, F, r = 0.45, { color = GL.ghost, opacity = 0.88, eyes = 'round', blush = true } = {}) {
  const g = kit.group(); const m = ghostMat(F, color, opacity);
  const body = kit.group(); g.add(body);
  const head = kit.blob(r, m, undefined, 1, 1.15, 1); head.position.y = r * 0.55; body.add(head);
  const skirt = kit.cyl(r * 0.98, r * 1.05, r * 0.7, m, 16); skirt.position.y = r * 0.35; body.add(skirt);
  const tails = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3; const t = kit.blob(r * 0.3, m, undefined, 1, 1.2, 1);
    t.position.set(Math.sin(a) * r * 0.7, r * 0.05, Math.cos(a) * r * 0.7); body.add(t); tails.push(t);
  }
  const arms = [];
  for (const sx of [-1, 1]) { const a = kit.blob(r * 0.22, m, undefined, 1.3, 0.8, 0.9); a.position.set(sx * r * 1.0, r * 0.9, r * 0.1); body.add(a); arms.push(a); }
  const e = F.eyes(eyes); e.position.set(0, r * 1.35, r * 0.86); e.scale.setScalar(r / 0.45); body.add(e);
  if (blush) for (const sx of [-1, 1]) { const b = kit.blob(r * 0.11, F.m(GL.blush), undefined, 1.4, 0.6, 0.4); b.position.set(sx * r * 0.48, r * 1.02, r * 0.88); b.castShadow = false; body.add(b); }
  return { g, body, arms, tails, eyes: e };
}

export function candle(kit, F, h = 0.4, r = 0.07) {
  const g = kit.group();
  g.add(kit.cyl(r, r * 1.08, h, F.m(GL.candle), 10));
  const drip = kit.blob(r * 0.5, F.m(GL.candle), undefined, 1, 1.4, 1); drip.position.set(r * 0.8, h * 0.55, 0); g.add(drip);
  const fl = kit.cone(r * 0.75, r * 2.6, emis(F, GL.flame, 1.2), 8); fl.position.y = h + 0.02; fl.castShadow = false; fl.name = 'flame'; g.add(fl);
  return g;
}

export function batWings(kit, F, span = 0.5, color = GL.deep) {
  const out = [];
  for (const sx of [-1, 1]) {
    const w = kit.group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(span, 0.18); shape.lineTo(span * 0.85, -0.05); shape.lineTo(span * 0.62, 0.04); shape.lineTo(span * 0.45, -0.1); shape.lineTo(span * 0.25, 0.0); shape.lineTo(0, -0.12);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }); geo.translate(0, 0, -0.02);
    const mesh = kit.mesh(geo, F.m(color)); mesh.scale.x = sx; w.add(mesh); out.push(w);
  }
  return out;
}

export function fenceBar(kit, F, h = 1.2) {
  const g = kit.group();
  g.add(kit.cyl(0.04, 0.04, h, F.m(GL.iron), 6));
  const tip = kit.cone(0.08, 0.18, F.m(GL.iron), 4); tip.position.y = h; g.add(tip);
  return g;
}

// soft green wisp (emissive ball + halo)
export function wisp(kit, F, r = 0.14, c = GL.slime) {
  const g = kit.group();
  const core = kit.sphere(r, emis(F, c, 1.2)); core.castShadow = false; g.add(core);
  const halo = kit.sphere(r * 1.8, kit.glow(c, { opacity: 0.25 })); halo.position.y = -r * 0.8; halo.castShadow = false; g.add(halo);
  return g;
}

export function cobweb(kit, F, r = 0.6) {
  const g = kit.group(); const m = kit.glow(0xe8e0f8, { opacity: 0.55 });
  for (let i = 0; i < 5; i++) { const a = (i / 4) * (Math.PI / 2); const s = kit.box(0.02, r, 0.02, m); s.rotation.z = -a; g.add(s); s.castShadow = false; }
  for (let k = 1; k <= 3; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry((r * k) / 3.4, 0.012, 3, 12, Math.PI / 2), m); t.rotation.z = 0; g.add(t); }
  return g;
}

export function stoneBlock(kit, F, w, h, d, c = GL.stone) { return F.panel(w, h, d, c, 0.08); }

// moon disc (glowing) used by moon gate / signs
export function moon(kit, F, r = 0.4) {
  const g = kit.group();
  // true crescent: the moon disc minus a bite disc (a dark bite disc poked out past the rim against the sky)
  const dx = r * 0.4, dy = r * 0.15, R2 = r * 0.85, d = Math.hypot(dx, dy), phi = Math.atan2(dy, dx);
  const a = (r * r - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a));
  const al = Math.atan2(h, a), de = Math.atan2(h, d - a);
  const sh = new THREE.Shape();
  sh.absarc(0, 0, r, phi + al, phi - al + Math.PI * 2, false);
  sh.absarc(dx, dy, R2, phi + Math.PI + de, phi + Math.PI - de, true);
  const m = kit.mesh(new THREE.ShapeGeometry(sh, 24), kit.glow(0xfff4c2)); g.add(m);
  return g;
}
