// W3-06 Cards kit: card art. Every card's picture is a render of a real 3D model: the part it was generated from (franchise sets) or a
// toy figurine built here (Shelf Basics without a matching part). Rendered at ART_SIZE px by a private WebGL renderer (never the
// game's), queued and spread over frames (a few per frame), cached as data URLs for the session.
//   figure(kit, name) -> THREE.Group      FIGURES: names (also used by the card_figurine part)
//   artUrl(card) -> url | ''  (sync; '' while not rendered)      requestArt(card, cb(url)) (queues a render; cb fires when ready)
//   artStats() -> {rendered, queued, failed}
import * as THREE from 'three';
import { kit } from '../../gfx/meshkit.js';
import { registry } from '../../registry.js';

export const ART_SIZE = 160;
// ------------------------------------------------------------------ toy figurines (simple, chunky, readable at 60 px)
const M = (c, o) => kit.mat(c, o);
const add = (g, mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); g.add(mesh); return mesh; };
const sph = (r, c, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), M(c)); m.scale.set(sx, sy, sz); m.castShadow = true; return m; };
const bx = (w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); m.castShadow = true; return m; };
const rbx = (w, h, d, r, c) => { const m = kit.roundedBox(w, h, d, r, c); m.position.y = 0; return m; };
const cyl = (rt, rb, h, c, seg = 18) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), M(c)); m.castShadow = true; return m; };
const cone = (r, h, c, seg = 16) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), M(c)); m.castShadow = true; return m; };
const tor = (R, r, c) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 10, 24), M(c)); m.castShadow = true; return m; };
const eyes = (g, y, z, s = 0.1, sp = 0.13) => { const e = kit.eyes(s, sp); e.position.set(0, y, z); g.add(e); return e; };
const BUILD = {
  mouse(g) { add(g, sph(0.42, 0xb8bcc8, 1, 0.8, 1.35), 0, 0.36, 0); add(g, sph(0.17, 0xffb0c0), -0.24, 0.7, 0.18); add(g, sph(0.17, 0xffb0c0), 0.24, 0.7, 0.18); add(g, sph(0.06, 0x332233), 0, 0.42, 0.58);
    eyes(g, 0.52, 0.42, 0.07, 0.11); const key = new THREE.Group(); key.position.set(0, 0.62, -0.5); g.add(key); add(key, cyl(0.04, 0.04, 0.3, 0xffd23f), 0, 0, -0.1, Math.PI / 2); add(key, tor(0.12, 0.035, 0xffd23f), 0, 0, -0.3, 0, Math.PI / 2); add(g, cyl(0.02, 0.02, 0.6, 0xff8aa0), 0, 0.2, -0.75, 1.2); },
  boat(g) { const hull = new THREE.Group(); g.add(hull); add(hull, new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.5, 1.4, 3, 1), M(0xf6f2e4)), 0, 0.3, 0, Math.PI / 2, 0, Math.PI); hull.children[0].scale.set(1, 1, 0.45);
    add(g, new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 3), M(0xfaf6ea)), 0, 0.85, 0); add(g, bx(0.04, 0.02, 1.2, 0x9ab0d8), 0, 0.31, 0.32); },
  drummer(g) { add(g, cyl(0.25, 0.25, 0.7, 0xd8283c), 0, 0.75, 0); add(g, sph(0.22, 0xffd9b3), 0, 1.28, 0); add(g, cyl(0.2, 0.22, 0.32, 0x22284a), 0, 1.55, 0); add(g, cyl(0.07, 0.07, 0.1, 0xffd23f), 0, 1.75, 0);
    add(g, cyl(0.28, 0.28, 0.3, 0xffffff), 0, 0.62, 0.36, Math.PI / 2); add(g, tor(0.28, 0.03, 0xffd23f), 0, 0.62, 0.51); add(g, cyl(0.1, 0.1, 0.4, 0x22284a), -0.12, 0.2, 0); add(g, cyl(0.1, 0.1, 0.4, 0x22284a), 0.12, 0.2, 0);
    add(g, cyl(0.02, 0.02, 0.5, 0xc89a5a), -0.2, 0.95, 0.42, 0.9); add(g, cyl(0.02, 0.02, 0.5, 0xc89a5a), 0.2, 0.95, 0.42, 0.9); eyes(g, 1.32, 0.18, 0.06, 0.09); },
  puppet(g) { add(g, cyl(0.3, 0.32, 1.1, 0x4dc3ff), 0, 0.55, 0); add(g, sph(0.36, 0x4dc3ff, 1, 0.9, 1.1), 0, 1.25, 0.05); add(g, sph(0.2, 0xff4d6d, 1.4, 0.5, 1), 0, 1.12, 0.3);
    eyes(g, 1.45, 0.3, 0.1, 0.13); add(g, tor(0.3, 0.06, 0xffffff), 0, 0.12, 0, Math.PI / 2); for (let i = 0; i < 3; i++) add(g, cyl(0.31, 0.31, 0.06, 0xffd23f), 0, 0.35 + i * 0.25, 0); },
  marble(g) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), M(0x6ad8ff, { transparent: true, opacity: 0.85 })); m.position.y = 0.5; g.add(m); add(g, sph(0.25, 0xff4d6d, 1, 0.3, 1), 0, 0.5, 0, 0.5, 0, 0.4); add(g, sph(0.07, 0xffffff), 0.18, 0.8, 0.32); },
  golem(g) { const C = [0xff4d5a, 0x4d8dff, 0xffd23f, 0x52d06a]; add(g, bx(0.9, 0.6, 0.6, C[0]), 0, 0.9, 0); add(g, bx(0.5, 0.45, 0.5, C[2]), 0, 1.45, 0); add(g, bx(0.3, 0.6, 0.3, C[1]), -0.3, 0.3, 0); add(g, bx(0.3, 0.6, 0.3, C[1]), 0.3, 0.3, 0);
    add(g, bx(0.28, 0.7, 0.28, C[3]), -0.62, 0.95, 0, 0, 0, 0.15); add(g, bx(0.28, 0.7, 0.28, C[3]), 0.62, 0.95, 0, 0, 0, -0.15); for (const x of [-0.12, 0.12]) add(g, cyl(0.07, 0.07, 0.06, C[2]), x, 1.71, 0); eyes(g, 1.5, 0.26, 0.07, 0.11); },
  kite(g) { const s = new THREE.Shape(); s.moveTo(0, 0.7); s.lineTo(0.45, 0); s.lineTo(0, -0.9); s.lineTo(-0.45, 0); s.closePath(); const k = new THREE.Mesh(new THREE.ShapeGeometry(s), M(0xff8a3d, { side: THREE.DoubleSide })); k.position.set(0, 1.1, 0); k.rotation.x = -0.3; g.add(k);
    add(g, bx(0.04, 1.6, 0.04, 0x8a5a2e), 0, 1.05, 0.05, -0.3); add(g, bx(0.9, 0.04, 0.04, 0x8a5a2e), 0, 1.1, 0.05); for (let i = 0; i < 5; i++) add(g, cone(0.08, 0.16, i % 2 ? 0x4dc3ff : 0xffd23f), Math.sin(i) * 0.15, 0.3 - i * 0.05 + 0.0, 0.25 + i * 0.12, Math.PI / 2); eyes(g, 1.15, 0.1, 0.08, 0.12); },
  popgun(g) { add(g, cyl(0.3, 0.38, 0.3, 0x5d6678), 0, 0.15, 0); add(g, sph(0.32, 0x52d06a), 0, 0.55, 0); add(g, cyl(0.12, 0.12, 0.8, 0x52d06a), 0, 0.65, 0.35, Math.PI / 2 - 0.2); add(g, sph(0.1, 0xfff1c0), 0, 0.73, 0.78); eyes(g, 0.66, 0.24, 0.07, 0.11); },
  jack(g) { add(g, bx(0.9, 0.7, 0.9, 0xc98a4b), 0, 0.35, 0); add(g, bx(0.92, 0.08, 0.92, 0x8a5a2e), 0, 0.72, 0); for (let i = 0; i < 4; i++) add(g, tor(0.18, 0.03, 0xb8c2cf), 0, 0.85 + i * 0.1, 0, Math.PI / 2);
    add(g, sph(0.3, 0xffd9b3), 0, 1.4, 0); add(g, cone(0.25, 0.4, 0xff4d6d), 0, 1.82, 0); add(g, sph(0.08, 0xffd23f), 0, 2.05, 0); eyes(g, 1.45, 0.26, 0.07, 0.11); add(g, sph(0.06, 0xff4d6d), 0, 1.35, 0.3); },
  yoyo(g) { add(g, cyl(0.45, 0.45, 0.18, 0xff4d6d, 28), -0.13, 0.6, 0, 0, 0, Math.PI / 2); add(g, cyl(0.45, 0.45, 0.18, 0xff4d6d, 28), 0.13, 0.6, 0, 0, 0, Math.PI / 2); add(g, cyl(0.1, 0.1, 0.1, 0xffffff), 0, 0.6, 0, 0, 0, Math.PI / 2);
    add(g, cyl(0.01, 0.01, 1, 0xffffff), 0, 1.3, 0); add(g, tor(0.08, 0.025, 0xffffff), 0, 1.82, 0); add(g, sph(0.08, 0xffd23f), 0.24, 0.6, 0); add(g, sph(0.08, 0xffd23f), -0.24, 0.6, 0); },
  teddy(g) { add(g, sph(0.45, 0xb5793f, 1, 1.05, 0.9), 0, 0.55, 0); add(g, sph(0.34, 0xb5793f), 0, 1.25, 0); for (const x of [-0.24, 0.24]) add(g, sph(0.13, 0xb5793f), x, 1.52, 0); add(g, sph(0.15, 0xe8c08a, 1, 0.8, 1), 0, 1.18, 0.28);
    add(g, sph(0.05, 0x332222), 0, 1.24, 0.42); eyes(g, 1.35, 0.27, 0.06, 0.11); for (const x of [-0.42, 0.42]) add(g, sph(0.15, 0xb5793f, 1, 1.3, 1), x, 0.75, 0.05); add(g, sph(0.2, 0xe8c08a, 1, 1, 0.5), 0, 0.5, 0.38); add(g, cyl(0.16, 0.16, 0.12, 0xff4d5a), -0.45, 0.6, 0.1, 0, 0, Math.PI / 2); },
  gremlin(g) { add(g, sph(0.45, 0x52d06a, 1.1, 0.8, 1), 0, 0.4, 0); add(g, cone(0.12, 0.35, 0x52d06a), -0.3, 0.8, 0, 0, 0, 0.5); add(g, cone(0.12, 0.35, 0x52d06a), 0.3, 0.8, 0, 0, 0, -0.5); eyes(g, 0.55, 0.38, 0.11, 0.15);
    add(g, sph(0.2, 0xeaf6ff, 1, 0.3, 1), 0.1, 0.05, 0.45); add(g, cyl(0.12, 0.14, 0.3, 0xffffff), 0.45, 0.4, 0.2); add(g, cone(0.06, 0.12, 0xff8a3d), 0.45, 0.6, 0.2); },
  horse(g) { const rock = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 8, 30, Math.PI * 0.7), M(0xc9302c)); rock.rotation.set(0, Math.PI / 2, Math.PI + Math.PI * 0.15); rock.position.y = 0.95; g.add(rock);
    add(g, sph(0.35, 0xfff1e0, 1.6, 0.9, 0.9), 0, 0.85, 0, 0, Math.PI / 2); add(g, sph(0.24, 0xfff1e0, 0.8, 1, 1.3), 0, 1.25, 0.55, 0.4); add(g, bx(0.06, 0.4, 0.12, 0x8a5a2e), 0, 1.25, 0.35, 0.5); for (const z of [-0.35, 0.35]) for (const x of [-0.18, 0.18]) add(g, cyl(0.06, 0.06, 0.5, 0xfff1e0), x, 0.45, z);
    add(g, bx(0.3, 0.06, 0.4, 0xd8283c), 0, 1.15, -0.05); eyes(g, 1.38, 0.7, 0.05, 0.12); },
  butler(g) { add(g, cyl(0.32, 0.38, 0.8, 0xb8c2cf), 0, 0.6, 0); add(g, bx(0.5, 0.4, 0.45, 0xd8dee8), 0, 1.25, 0); add(g, bx(0.3, 0.12, 0.02, 0x2ff3ff), 0, 1.28, 0.23); add(g, cyl(0.02, 0.02, 0.25, 0x5d6678), 0, 1.55, 0); add(g, sph(0.05, 0xff4d5a), 0, 1.69, 0);
    add(g, cyl(0.34, 0.34, 0.04, 0xffd23f), 0.5, 0.95, 0.2); add(g, cone(0.12, 0.2, 0xffffff), 0.5, 1.06, 0.2); add(g, bx(0.2, 0.08, 0.05, 0x22284a), 0, 1.0, 0.36); add(g, cyl(0.2, 0.2, 0.12, 0x5d6678), 0, 0.14, 0); },
  bunny(g) { add(g, sph(0.5, 0x9aa1ad, 1, 0.85, 1), 0, 0.45, 0); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; add(g, sph(0.15, 0xb0b6c0), Math.cos(a) * 0.45, 0.45 + Math.sin(i * 3) * 0.2, Math.sin(a) * 0.45); }
    add(g, cone(0.12, 0.6, 0x9aa1ad), -0.18, 1.05, 0, 0, 0, 0.2); add(g, cone(0.12, 0.6, 0x9aa1ad), 0.18, 1.05, 0, 0, 0, -0.2); add(g, cyl(0.24, 0.3, 0.2, 0xffd23f, 6), 0, 0.92, 0); eyes(g, 0.55, 0.42, 0.09, 0.14); },
  dino(g) { const C = [0x52d06a, 0x3fa046, 0xffd23f]; add(g, bx(0.8, 0.7, 1.1, C[0]), 0, 0.7, 0); add(g, bx(0.6, 0.5, 0.6, C[0]), 0, 1.3, 0.5); add(g, bx(0.5, 0.2, 0.5, C[1]), 0, 1.15, 0.85); add(g, bx(0.4, 0.3, 0.8, C[0]), 0, 0.65, -0.85, 0.3);
    for (const x of [-0.25, 0.25]) add(g, bx(0.28, 0.5, 0.35, C[1]), x, 0.25, 0.1); for (let i = 0; i < 4; i++) add(g, cone(0.12, 0.25, C[2], 4), 0, 1.15 - i * 0.12, 0.2 - i * 0.3); eyes(g, 1.45, 0.82, 0.07, 0.15); },
  pillow(g) { const m = sph(0.6, 0xfff1f8, 1.3, 0.45, 1); m.position.y = 0.3; g.add(m); for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]]) add(g, sph(0.1, 0xffd0e8), x, 0.3, z); for (let i = 0; i < 4; i++) add(g, sph(0.05, 0xffffff, 1, 0.2, 2), -0.5 + i * 0.35, 0.8 + (i % 2) * 0.2, 0.2, 0.3, i); },
  sticker(g) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.28 : 0.62; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const geo = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
    const m = new THREE.Mesh(geo, M(0xffd23f, { emissive: kit.col(0x553f00) })); m.position.y = 0.7; g.add(m); eyes(g, 0.78, 0.16, 0.07, 0.12); },
  broom(g) { add(g, cyl(0.04, 0.04, 1.4, 0xb5793f), 0, 1.0, 0, 0, 0, 0.25); add(g, cone(0.3, 0.6, 0xe8c04a), 0.21, 0.25, 0, Math.PI, 0, 0.25); add(g, tor(0.12, 0.03, 0xd8283c), 0.13, 0.55, 0, Math.PI / 2, 0, 0.25); add(g, bx(0.6, 0.3, 0.5, 0x4d8dff), -0.5, 0.15, 0.2); add(g, bx(0.2, 0.2, 0.2, 0xffd23f), -0.6, 0.4, 0.2); },
  juice(g) { add(g, rbx(0.55, 0.85, 0.4, 0.06, 0xff8a3d), 0, 0, 0); add(g, bx(0.4, 0.4, 0.01, 0xfff1c0), 0, 0.42, 0.205); add(g, sph(0.12, 0xff4d5a), 0, 0.45, 0.22); add(g, cyl(0.03, 0.03, 0.5, 0xff5fa8), 0.12, 1.0, 0, 0, 0, -0.3); eyes(g, 0.62, 0.21, 0.06, 0.1); },
  glove(g) { add(g, sph(0.42, 0xff4d5a, 1.1, 1, 1.2), 0, 0.7, 0); add(g, sph(0.16, 0xff4d5a, 1, 1, 1.4), 0.4, 0.7, 0.2); add(g, cyl(0.28, 0.3, 0.4, 0xffffff), 0, 0.7, -0.55, Math.PI / 2); for (let i = 0; i < 3; i++) add(g, sph(0.06, 0xffffff, 1, 1, 0.3), -0.3 + i * 0.3, 1.15, 0.2); },
  box(g) { add(g, bx(1, 0.6, 0.8, 0xc98a4b), 0, 0.3, 0); add(g, bx(1.02, 0.04, 0.4, 0xa86f35), 0, 0.62, -0.2, -0.6); add(g, bx(1.02, 0.04, 0.4, 0xa86f35), 0, 0.62, 0.2, 0.6); add(g, sph(0.2, 0xff4d5a), -0.2, 0.68, 0); add(g, bx(0.25, 0.25, 0.25, 0x4dc3ff), 0.25, 0.7, 0.05, 0.4, 0.4); add(g, cyl(0.12, 0.12, 0.35, 0x52d06a), 0, 0.75, 0.2, 0.6); },
  tantrum(g) { add(g, sph(0.45, 0xff4d5a, 1, 0.9, 1), 0, 0.45, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(g, cone(0.1, 0.4, 0xffd23f, 4), Math.cos(a) * 0.65, 0.5 + Math.sin(a) * 0.5, 0, 0, 0, a - Math.PI / 2); }
    eyes(g, 0.6, 0.38, 0.08, 0.14); add(g, bx(0.3, 0.06, 0.05, 0x331111), 0, 0.34, 0.43); add(g, bx(0.12, 0.04, 0.04, 0x331111), -0.14, 0.75, 0.42, 0, 0, -0.5); add(g, bx(0.12, 0.04, 0.04, 0x331111), 0.14, 0.75, 0.42, 0, 0, 0.5); },
  piggy(g) { add(g, sph(0.5, 0xff9ac0, 1.25, 1, 1), 0, 0.55, 0); add(g, cyl(0.16, 0.16, 0.12, 0xff7aa8), 0, 0.55, 0.62, Math.PI / 2); for (const x of [-0.06, 0.06]) add(g, sph(0.03, 0x993355), x, 0.55, 0.68); for (const z of [-0.25, 0.25]) for (const x of [-0.3, 0.3]) add(g, cyl(0.09, 0.09, 0.2, 0xff9ac0), x, 0.1, z);
    add(g, bx(0.25, 0.03, 0.06, 0x553344), 0, 1.04, 0); add(g, cyl(0.12, 0.12, 0.03, 0xffd23f), 0, 1.15, 0, Math.PI / 2); for (const x of [-0.2, 0.2]) add(g, cone(0.1, 0.18, 0xff9ac0), x, 1.0, 0.25); eyes(g, 0.75, 0.48, 0.06, 0.18); },
  cake(g) { add(g, cyl(0.5, 0.5, 0.4, 0xfff1e0, 24), 0, 0.2, 0); add(g, cyl(0.52, 0.52, 0.1, 0xff86c0, 24), 0, 0.45, 0); add(g, cyl(0.4, 0.4, 0.3, 0xfff1e0, 24), 0, 0.65, 0); add(g, cyl(0.42, 0.42, 0.08, 0xff86c0, 24), 0, 0.82, 0); add(g, sph(0.12, 0xe0384f), 0, 0.95, 0); add(g, cyl(0.02, 0.02, 0.2, 0x8a5a2e), 0.02, 1.1, 0); },
  battery(g) { add(g, cyl(0.3, 0.3, 0.9, 0x2b3045, 20), 0, 0.45, 0); add(g, cyl(0.31, 0.31, 0.35, 0xffd23f, 20), 0, 0.75, 0); add(g, cyl(0.12, 0.12, 0.1, 0xb8c2cf), 0, 0.95, 0); eyes(g, 0.55, 0.3, 0.06, 0.1); },
};
export const FIGURES = Object.keys(BUILD);
export const FIGURE_LABELS = { mouse: 'Wind-up Mouse', boat: 'Paper Boat', drummer: 'Tin Drummer', puppet: 'Sock Puppet', marble: 'Marble', golem: 'Block Golem', kite: 'Kite', popgun: 'Pop-gun Sentry', jack: 'Jack-in-a-Crate',
  yoyo: 'Yo-yo', teddy: 'Teddy Bear', gremlin: 'Glue Gremlin', horse: 'Rocking Horse', butler: 'Robo Butler', bunny: 'Dust Bunny', dino: 'Block Dinosaur', pillow: 'Pillow', sticker: 'Gold Star Sticker', broom: 'Broom and Toybox',
  juice: 'Juice Box', glove: 'Boxing Glove', box: 'Rummage Box', tantrum: 'Tantrum Cloud', piggy: 'Piggy Bank', cake: 'Party Cake', battery: 'Toy Battery' };
export function figure(k, name) { const g = new THREE.Group(); (BUILD[name] || BUILD.box)(g, k || kit); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }

// ------------------------------------------------------------------ renderer
const cache = new Map(); const waiting = new Map(); const queue = []; const stats = { rendered: 0, failed: 0 };
let R = null, scene = null, cam = null, pumping = false, failedGL = false;
export function artStats() { return { ...stats, queued: queue.length, cached: cache.size }; }
const keyOf = (c) => (c.fig ? 'fig:' + c.fig : c.art ? 'part:' + c.art : 'fig:box');
export function artUrl(c) { return c ? cache.get(keyOf(c)) || '' : ''; }
function setup() {
  if (R || failedGL) return !!R;
  try {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = ART_SIZE;
    R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(1); R.setSize(ART_SIZE, ART_SIZE, false); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.setClearColor(0, 0);
    scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a7a, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(3, 6, 5); scene.add(sun); const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9); rim.position.set(-4, 3, -4); scene.add(rim);
    cam = new THREE.PerspectiveCamera(28, 1, 0.05, 500);
  } catch (e) { failedGL = true; R = null; }
  return !!R;
}
function frameObj(obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3(); const b = new THREE.Box3();
  obj.traverseVisible((o) => { if (!(o.isMesh && o.geometry)) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && m.transparent && (m.opacity ?? 1) < 0.3) return; o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(b); });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const sp = box.getBoundingSphere(new THREE.Sphere()); const r = Math.max(0.25, sp.radius);
  const dir = new THREE.Vector3(0.75, 0.55, 1.3).normalize(); const dist = (r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2))) * 0.86;
  cam.position.copy(sp.center).addScaledVector(dir, dist); cam.near = dist / 50; cam.far = dist + r * 4; cam.lookAt(sp.center); cam.updateProjectionMatrix();
}
function renderOne(key, c) {
  let obj = null;
  if (key.startsWith('fig:')) obj = figure(kit, key.slice(4));
  else {
    const d = registry.getDef(c.art); if (!d) return '';
    if (d.stub) return null; // chunk not loaded yet
    const props = {}; for (const [k, p] of Object.entries(d.props || {})) props[k] = p && typeof p === 'object' && !Array.isArray(p) ? p.default : p;
    if (d.thumbProps) Object.assign(props, structuredClone(d.thumbProps));
    const part = { id: 'card', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props };
    try { obj = typeof d.thumbnail === 'function' ? d.thumbnail(kit, part) : d.buildMesh ? d.buildMesh(part, kit) : null; } catch (e) { obj = null; }
    if (obj && Number.isFinite(d.thumbYaw)) obj.rotation.y += d.thumbYaw;
  }
  if (!obj) return '';
  let url = '';
  try {
    scene.add(obj); frameObj(obj); R.render(scene, cam);
    try { url = R.domElement.toDataURL('image/webp', 0.88); } catch (e) { url = ''; }
    if (!url.startsWith('data:image/webp')) url = R.domElement.toDataURL('image/png');
  } catch (e) { url = ''; stats.failed++; }
  finally { scene.remove(obj); obj.traverse((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); }); }
  return url;
}
function pump() {
  if (!queue.length) { pumping = false; return; }
  pumping = true;
  const t0 = performance.now();
  while (queue.length && performance.now() - t0 < 10) {
    const { key, c } = queue.shift();
    if (cache.has(key)) { flushWait(key); continue; }
    if (!setup()) { cache.set(key, ''); flushWait(key); continue; }
    const url = renderOne(key, c);
    if (url === null) { // lazy chunk: load then retry
      const fr = registry.getDef(c.art)?.franchise;
      Promise.resolve(registry.ensure?.(fr)).then(() => { queue.push({ key, c }); if (!pumping) requestAnimationFrame(pump); });
      continue;
    }
    cache.set(key, url); stats.rendered++; flushWait(key);
  }
  requestAnimationFrame(pump);
}
function flushWait(key) { const cbs = waiting.get(key); if (!cbs) return; waiting.delete(key); const u = cache.get(key) || ''; for (const f of cbs) { try { f(u); } catch (e) {} } }
export function requestArt(c, cb) {
  if (!c) return; const key = keyOf(c);
  if (cache.has(key)) { cb?.(cache.get(key)); return; }
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return;
  if (cb) { if (!waiting.has(key)) waiting.set(key, []); waiting.get(key).push(cb); }
  if (!queue.some((q) => q.key === key)) queue.push({ key, c });
  if (!pumping) { pumping = true; requestAnimationFrame(pump); }
}
// drop queued renders whose callbacks no longer matter (a closed binder page); cached results stay
export function cancelArt() { queue.length = 0; waiting.clear(); }
