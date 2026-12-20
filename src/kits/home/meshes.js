// W3-07 Home kit: meshes for the non-furniture parts (plot, room, pond, bug hosts, dig field, garden bed, shop stall, museum desk
// and exhibits, villager, spot, noticeboard, mailbox). partMesh(type, part, kit) -> Object3D (origin bottom-centre, front +Z).
// Rooms and garden beds are sized by props (metres), not by scale, so trims and finishes keep world-metre density at any size.
import { ROOM_T,ROOM_DOOR,FRAME_HEIGHT,roomDims,HOME_TRIMS,HOME_STYLES,homeStyle,isHouse } from '../../parts/homePlan.js';
export { ROOM_T,roomDims,roomColliders } from '../../parts/homePlan.js';
import { visitBuilding } from '../../parts/home_architecture.js';
import { fillFit } from '../../gfx/signText.js';
import * as THREE from 'three';
import { townsfolk } from '../../systems/npc.js';
import { finishMat, metreUV } from './finishes.js';
import { LOOK_BY_NAME, VILLAGER_POOL } from './data/folk.js';
import { buildFurniture, mergeByMaterial } from './models/furniture.js';
import { furn } from '../../parts/kit_home.js';

const P = (part) => part?.props || {};
const num = (part, k, d, lo = -Infinity, hi = Infinity) => { const v = Number(P(part)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (part, k, d) => (typeof P(part)[k] === 'string' && P(part)[k] ? P(part)[k] : d);
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const signCache = new Map();
export function signSprite(text, sub = '', color = 0x7fc65a) {
  if (!hasDom()) return null;
  const key = text + '|' + sub + '|' + color; let m = signCache.get(key);
  if (!m) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d'); if (!g) return null;
    const col = '#' + (color >>> 0).toString(16).padStart(6, '0');
    g.fillStyle = '#00000044'; g.beginPath(); g.roundRect?.(14, 22, 488, 128, 40); g.fill();
    g.fillStyle = '#fff8ea'; g.beginPath(); g.roundRect?.(8, 10, 496, 128, 40); g.fill(); g.lineWidth = 8; g.strokeStyle = col; g.stroke();
    g.fillStyle = '#4a3020'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fillFit(g, text, 256, sub ? 58 : 74, 450, { size: 54, min: 24, weight: 900 }); if (sub) { g.fillStyle = col; fillFit(g, sub, 256, 106, 460, { size: 30, min: 18, weight: 700 }); } // fx_signs: shrink, then "…"
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }); signCache.set(key, m);
  }
  const s = new THREE.Sprite(m); s.scale.set(2.4, 0.75, 1); s.raycast = () => {}; s.userData.noClone = true; s.renderOrder = 3; return s;
}
const WOOD = 0xc48a52, WOOD_D = 0x8a5a2e, STONE = 0xb8b0a4, STONE_D = 0x8a847a;

// ------------------------------------------------------------------ plot
function plotMesh(part, k) {
  const g = k.group(); const W = num(part, 'w', 12, 4, 32), D = num(part, 'd', 10, 4, 32);
  const fence = P(part).fence !== false;
  // corner posts + low edging that marks the plot; a picket fence along the sides when fence is on (gap at the front)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = k.cyl(0.09, 0.11, 0.9, WOOD_D, 10); p.position.set(sx * W / 2, 0, sz * D / 2); g.add(p); const cap = k.sphere(0.12, 0xf2ead8); cap.position.set(sx * W / 2, 0.9, sz * D / 2); g.add(cap); }
  const edge = (len, x, z, ry) => { const n = Math.max(1, Math.round(len / 0.5)); for (let i = 0; i < n; i++) { const s = k.roundedBox(len / n - 0.05, 0.12, 0.18, 0.04, i % 2 ? STONE : 0xc8c0b4); s.position.set(x + Math.cos(ry) * (-len / 2 + (i + 0.5) * len / n), 0, z - Math.sin(ry) * (-len / 2 + (i + 0.5) * len / n)); s.rotation.y = ry; g.add(s); } };
  edge(W - 0.3, 0, -D / 2, 0); edge(D - 0.3, -W / 2, 0, Math.PI / 2); edge(D - 0.3, W / 2, 0, Math.PI / 2);
  edge((W - 2.4) / 2, -W / 4 - 0.6, D / 2, 0); edge((W - 2.4) / 2, W / 4 + 0.6, D / 2, 0);
  if (fence) {
    const pick = (x, z, ry, len) => { const n = Math.max(2, Math.round(len / 0.3)); const grp = k.group(); for (let i = 0; i < n; i++) { const pk = k.box(0.08, 0.6, 0.04, 0xf8f6f0); pk.position.set(-len / 2 + (i + 0.5) * len / n, 0.1, 0); grp.add(pk); const tip = k.cone(0.06, 0.08, 0xf8f6f0, 4); tip.rotation.y = Math.PI / 4; tip.position.set(-len / 2 + (i + 0.5) * len / n, 0.7, 0); grp.add(tip); } for (const y of [0.28, 0.58]) { const r = k.box(len, 0.05, 0.03, 0xf2eee6); r.position.set(0, y, -0.03); grp.add(r); } grp.position.set(x, 0, z); grp.rotation.y = ry; g.add(grp); };
    pick(0, -D / 2 - 0.15, 0, W - 0.3); pick(-W / 2 - 0.15, 0, Math.PI / 2, D - 0.3); pick(W / 2 + 0.15, 0, Math.PI / 2, D - 0.3);
  }
  // the sign at the front-left of the gate: decorate prompt in play
  const sg = k.group(); sg.position.set(-1.6, 0, D / 2 + 0.4);
  const post = k.cyl(0.06, 0.07, 1.3, WOOD_D, 8); sg.add(post); const bd = k.roundedBox(1.1, 0.6, 0.08, 0.04, WOOD); bd.position.y = 1.1; sg.add(bd);
  const face = k.box(0.95, 0.45, 0.02, 0xf8f0dc); face.position.set(0, 1.17, 0.05); sg.add(face); const hm = k.cone(0.16, 0.14, 0xe84a4a, 4); hm.rotation.y = Math.PI / 4; hm.position.set(0, 1.44, 0.06); hm.scale.z = 0.2; sg.add(hm);
  g.add(sg);
  mergeByMaterial(g);
  const sp = signSprite(str(part, 'name', 'My Plot'), 'Home plot', 0x7fc65a); if (sp) { sp.position.set(-1.6, 2.2, D / 2 + 0.4); sp.scale.multiplyScalar(0.7); g.add(sp); }
  return g;
}
// ------------------------------------------------------------------ room
export function roomMesh(part, k, fin = {}) {
  const g = k.group(); let panel=g; const { W, D, H, door, cut } = roomDims(part); const T = ROOM_T;
  const wallM = finishMat(fin.wall || str(part, 'wall', 'wall_cream')), floorM = finishMat(fin.floor || str(part, 'floor', 'floor_oak'));
  const slab = (w, h, d, m, x, y, z, metres) => { const geo = new THREE.BoxGeometry(w, h, d); geo.translate(x, y + h / 2, z); metreUV(geo, metres || m.userData?.metres || 1); const mesh = new THREE.Mesh(geo, m); mesh.userData.fin = m === floorM ? 'floor' : 'wall'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.side = panel.userData.side; panel.add(mesh); return mesh; };
  slab(W, 0.2, D, floorM, 0, 0, 0); // floor top at 0.2
  const doorW=ROOM_DOOR,doorH=FRAME_HEIGHT;
  const wall = (side) => {
    panel=k.group();panel.name='house:'+side;panel.userData.side=side;g.add(panel);
    const face=P(part).inside || P(part)['wall_'+side];
    const paper=!fin.wall && face&&face!=='inherit'?finishMat(face):wallM;
    const isX = side === 'back' || side === 'front'; const len = isX ? W : D; const hgt = side === 'front' && cut ? 0.7 : H;
    const pos = { back: [0, -D / 2 + T / 2], front: [0, D / 2 - T / 2], left: [-W / 2 + T / 2, 0], right: [W / 2 - T / 2, 0] }[side];
    const hasDoor = door === side;
    const piece = (a, b, y0, y1) => { const l = b - a; if (l <= 0.01 || y1 - y0 <= 0.01) return; const c = (a + b) / 2; if (isX) slab(l, y1 - y0, T, paper, c, 0.2 + y0, pos[1]); else slab(T, y1 - y0, l, paper, pos[0], 0.2 + y0, c); };
    if (!hasDoor) piece(-len / 2, len / 2, 0, hgt);
    else { piece(-len / 2, -doorW / 2, 0, hgt); piece(doorW / 2, len / 2, 0, hgt); if (hgt > doorH + 0.05) piece(-doorW / 2, doorW / 2, doorH, hgt); }
    // skirting and cornice trims (inside faces), constant world size
    const trimC = 0xf2ead8; const inner = { back: [0, -D / 2 + T + 0.015], front: [0, D / 2 - T - 0.015], left: [-W / 2 + T + 0.015, 0], right: [W / 2 - T - 0.015, 0] }[side];
    const tr = (y, h) => { const segs = hasDoor ? [[-len / 2 + T, -doorW / 2], [doorW / 2, len / 2 - T]] : [[-len / 2 + T, len / 2 - T]]; for (const [a, b] of segs) { const m = k.box(isX ? b - a : 0.03, h, isX ? 0.03 : b - a, trimC); m.position.set(isX ? (a + b) / 2 : inner[0], 0.2 + y, isX ? inner[1] : (a + b) / 2); panel.add(m); } };
    tr(0, 0.12); if (hgt === H) tr(H - 0.1, 0.1); else tr(hgt - 0.06, 0.06);
  };
  for (const s of ['back', 'left', 'right', 'front']) wall(s);
  // door frame
  if (door !== 'none') {
    panel=g.getObjectByName('house:'+door);
    const isX = door === 'back' || door === 'front'; const p = { back: [0, -D / 2 + T / 2], front: [0, D / 2 - T / 2], left: [-W / 2 + T / 2, 0], right: [W / 2 - T / 2, 0] }[door];
    for (const s of [-1, 1]) { const f = k.box(isX ? 0.12 : T + 0.06, Math.min(doorH, door === 'front' && cut ? 0.7 : doorH), isX ? T + 0.06 : 0.12, WOOD_D); f.position.set(isX ? s * (doorW / 2 + 0.06) : p[0], 0.2, isX ? p[1] : s * (doorW / 2 + 0.06)); panel.add(f); }
    const mat = k.box(isX ? doorW : 0.6, 0.03, isX ? 0.6 : doorW, 0x9a4a3a); mat.position.set(isX ? 0 : p[0] + (door === 'left' ? 0.5 : -0.5), 0.2, isX ? p[1] + (door === 'front' ? -0.5 : 0.5) : 0); mat.castShadow = false; g.add(mat);
  }
  g.userData.roomInner = { W: W - 2 * T, D: D - 2 * T, H, floorY: 0.2 };
  return g;
}

// ------------------------------------------------------------------ fishing spot
function pondMesh(part, k) {
  const g = k.group(); const R = num(part, 'radius', 3, 1.5, 12); const pond = P(part).pond !== false; const hab = str(part, 'water', 'pond');
  const waterC = { pond: 0x4a9ac8, river: 0x3a8ab8, sea: 0x2a7ab8, lake: 0x3a7aa8, bog: 0x4a5a3a, canal: 0x3a6a8a, ice: 0x9ad0e8, oasis: 0x3ab8c8, soup: 0xd8a050, ink: 0x2a2a4a, sky: 0xa8d8ff }[hab] || 0x4a9ac8;
  if (!pond) { const b = k.cyl(0.18, 0.22, 0.5, 0xe84a4a, 12); g.add(b); const t = k.cyl(0.2, 0.2, 0.12, 0xffffff, 12); t.position.y = 0.3; g.add(t); const f = k.cone(0.1, 0.3, 0xffd23f, 8); f.position.y = 0.5; g.add(f); return g; }
  const n = Math.max(10, Math.round(R * 6));
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const r = R + 0.15 + Math.sin(i * 3.7) * 0.08; const s = k.blob(0.28 + (i % 3) * 0.06, i % 2 ? STONE : STONE_D, undefined, 1.3, 0.55, 1); s.position.set(Math.cos(a) * r, -0.04, Math.sin(a) * r); g.add(s); }
  const bed = k.cyl(R + 0.1, R + 0.1, 0.06, 0x5a4a3a, 40); bed.position.y = -0.02; g.add(bed);
  const wgeo = new THREE.CircleGeometry(R + 0.05, 48); wgeo.rotateX(-Math.PI / 2);
  const wm = k.mat(waterC, { transparent: true, opacity: 0.82, emissive: new THREE.Color(waterC).multiplyScalar(0.25).getHex() });
  const water = new THREE.Mesh(wgeo, wm); water.position.y = 0.12; water.receiveShadow = true; water.name = 'water'; g.add(water);
  if (hab === 'pond' || hab === 'bog' || hab === 'lake') for (let i = 0; i < Math.round(R * 1.4); i++) { const a = i * 2.4; const r = R * (0.4 + ((i * 37) % 10) / 20); const lp = k.cyl(0.25, 0.25, 0.02, 0x5aa84a, 12); lp.position.set(Math.cos(a) * r, 0.13, Math.sin(a) * r); lp.castShadow = false; g.add(lp); if (i % 2 === 0) { const fl = k.blob(0.07, 0xffb8d8, undefined, 1, 0.8, 1); fl.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r); g.add(fl); } }
  for (let i = 0; i < 5; i++) { const a = 0.6 + i * 0.35; const reed = k.cyl(0.02, 0.025, 0.9 + (i % 3) * 0.2, 0x6a8a3a, 5); reed.position.set(Math.cos(a) * (R + 0.35), 0, Math.sin(a) * (R + 0.35)); g.add(reed); const tip = k.capsule(0.035, 0.12, 0x7a5232); tip.position.set(reed.position.x, 0.8 + (i % 3) * 0.2, reed.position.z); g.add(tip); }
  if (hab === 'ice') { const ice = k.cyl(R + 0.6, R + 0.6, 0.08, k.mat(0xe8f6ff, { transparent: true, opacity: 0.9 }), 40); ice.position.y = 0.04; g.add(ice); water.scale.setScalar(0.6); }
  return g;
}
// ------------------------------------------------------------------ bug host
function bugHostMesh(part, k) {
  const g = k.group(); const host = str(part, 'host', 'flower');
  switch (host) {
    case 'flower': for (let i = 0; i < 9; i++) { const a = i * 2.39, r = Math.sqrt(i / 9) * 1.1; const st = k.cyl(0.015, 0.02, 0.35 + (i % 3) * 0.1, 0x4a8a3a, 5); st.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.add(st); const cols = [0xff6a8a, 0xffd23f, 0xffffff, 0xb88aff, 0xff9a3a]; const fl = k.blob(0.09, cols[i % 5], undefined, 1, 0.6, 1); fl.position.set(st.position.x, 0.35 + (i % 3) * 0.1, st.position.z); g.add(fl); const c = k.sphere(0.035, 0xffe03a); c.position.set(st.position.x, 0.38 + (i % 3) * 0.1, st.position.z); g.add(c); const lf = k.blob(0.08, 0x5aa84a, undefined, 1.4, 0.3, 0.7); lf.position.set(st.position.x + 0.05, 0.1, st.position.z); g.add(lf); } break;
    case 'grass': for (let i = 0; i < 16; i++) { const a = i * 2.39, r = Math.sqrt(i / 16) * 1.2; const bl = k.cone(0.06, 0.5 + (i % 4) * 0.12, i % 2 ? 0x6ab84a : 0x5aa83a, 4); bl.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); bl.rotation.z = Math.sin(i) * 0.2; g.add(bl); } break;
    case 'tree': { const st = k.cyl(0.45, 0.55, 0.7, 0x7a5232, 14); g.add(st); const top = k.cyl(0.42, 0.42, 0.04, 0xd8b07a, 14); top.position.y = 0.7; g.add(top); for (let i = 0; i < 3; i++) { const r = k.torus(0.15 + i * 0.1, 0.012, 0xa8804a); r.rotation.x = Math.PI / 2; r.position.y = 0.72 - (0.15 + i * 0.1 + 0.012); r.geometry.translate(0, 0, 0); g.add(r); } const m = k.blob(0.15, 0x5aa84a, undefined, 1.2, 0.5, 1); m.position.set(0.4, 0.1, 0.3); g.add(m); const sh = k.blob(0.12, 0xd8783a, undefined, 1.3, 0.4, 1); sh.position.set(-0.45, 0.25, 0.2); g.add(sh); break; }
    case 'rock': for (let i = 0; i < 4; i++) { const r = k.blob(0.4 - i * 0.07, i % 2 ? STONE : STONE_D, undefined, 1.2, 0.7, 1); r.position.set((i - 1.5) * 0.45, 0, Math.sin(i * 2) * 0.3); g.add(r); } { const m = k.blob(0.12, 0x6a9a4a, undefined, 1.4, 0.4, 1); m.position.set(-0.3, 0.42, 0); g.add(m); } break;
    case 'lamp': { g.add(k.cyl(0.14, 0.18, 0.2, 0x2a2a32, 12)); const p = k.cyl(0.04, 0.05, 2.2, 0x2a2a32, 10); p.position.y = 0.2; g.add(p); const sh = k.cyl(0.14, 0.1, 0.3, k.mat(0xfff4c8, { transparent: true, opacity: 0.6, emissive: 0x8a6a2a }), 8); sh.position.y = 2.4; g.add(sh); const b = k.sphere(0.07, k.glow(0xffe6a0)); b.position.y = 2.48; b.name = 'glowLamp'; g.add(b); const cap = k.cone(0.2, 0.15, 0x2a2a32, 8); cap.position.y = 2.7; g.add(cap); break; }
    case 'water': { const w = k.cyl(0.9, 0.9, 0.04, k.mat(0x4a9ac8, { transparent: true, opacity: 0.8 }), 24); g.add(w); for (let i = 0; i < 9; i++) { const a = i * 0.7; const reed = k.cyl(0.02, 0.025, 0.9 + (i % 3) * 0.3, 0x6a8a3a, 5); reed.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05); g.add(reed); if (i % 2) { const tip = k.capsule(0.035, 0.12, 0x7a5232); tip.position.set(reed.position.x, 0.85 + (i % 3) * 0.3, reed.position.z); g.add(tip); } } break; }
    case 'crop': for (let i = 0; i < 6; i++) { const c = k.group(); c.position.set((i % 3 - 1) * 0.6, 0, (Math.floor(i / 3) - 0.5) * 0.6); const m = k.blob(0.2, 0x5a3a24, undefined, 1.3, 0.3, 1); c.add(m); for (let j = 0; j < 3; j++) { const l = k.blob(0.06, 0x4aa84a, undefined, 0.6, 2.5, 0.35); l.rotation.y = j * 2; c.add(l); } const fr = k.sphere(0.07, 0xff6a3a); fr.position.y = 0.2; c.add(fr); g.add(c); } break;
    case 'sand': { const s = k.blob(1.1, 0xf2dca0, undefined, 1, 0.12, 1); g.add(s); for (let i = 0; i < 4; i++) { const sh = k.blob(0.06, 0xffd8c8, undefined, 1.2, 0.5, 1); sh.position.set(Math.cos(i * 1.6) * 0.6, 0.1, Math.sin(i * 1.6) * 0.6); g.add(sh); } break; }
    case 'snow': { const s = k.blob(1.1, 0xf8fcff, undefined, 1, 0.25, 1); g.add(s); const s2 = k.blob(0.5, 0xf0f8ff, undefined, 1, 0.5, 1); s2.position.set(0.3, 0.1, -0.2); g.add(s2); break; }
    default: { const f = k.cone(0.3, 0.5, 0x5aa84a, 8); g.add(f); }
  }
  mergeByMaterial(g);
  return g;
}
// ------------------------------------------------------------------ dig field
function digFieldMesh(part, k) {
  const g = k.group(); const W = num(part, 'w', 8, 2, 32), D = num(part, 'd', 6, 2, 32); const soil = str(part, 'soil', 'grass');
  const col = { grass: 0x7ab85a, sand: 0xf2dca0, snow: 0xf2f8ff, dirt: 0x9a7a52 }[soil] || 0x7ab85a;
  const pad = k.roundedBox(W, 0.05, D, 0.02, col); pad.castShadow = false; g.add(pad);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = k.cyl(0.04, 0.05, 0.5, WOOD_D, 6); p.position.set(sx * W / 2, 0, sz * D / 2); g.add(p); const fl = k.box(0.2, 0.14, 0.01, 0xffd23f); fl.position.set(sx * W / 2 + 0.1, 0.36, sz * D / 2); g.add(fl); }
  for (let i = 0; i < Math.round(W * D / 3); i++) { const x = ((i * 37) % 100) / 100 * W - W / 2, z = ((i * 61) % 100) / 100 * D - D / 2; const t = k.cone(0.05, 0.14, soil === 'sand' ? 0xd8c088 : soil === 'snow' ? 0xe0ecf8 : 0x5a9a3a, 4); t.position.set(x, 0.04, z); g.add(t); }
  const sh = k.group(); sh.position.set(-W / 2 + 0.3, 0, D / 2 + 0.2); const h = k.cyl(0.02, 0.02, 0.8, WOOD, 6); h.rotation.z = 0.3; sh.add(h); const bl = k.roundedBox(0.2, 0.26, 0.03, 0.02, 0xa8b0bc); bl.position.set(0.15, -0.05, 0); bl.rotation.z = 0.3; sh.add(bl); g.add(sh);
  mergeByMaterial(g);
  return g;
}
// ------------------------------------------------------------------ garden bed
export function bedDims(part) { return { cols: Math.round(num(part, 'cols', 4, 1, 12)), rows: Math.round(num(part, 'rows', 2, 1, 12)) }; }
function gardenMesh(part, k) {
  const g = k.group(); const { cols, rows } = bedDims(part); const W = cols + 0.3, D = rows + 0.3;
  for (const [w, d, x, z] of [[W, 0.15, 0, -D / 2 + 0.075], [W, 0.15, 0, D / 2 - 0.075], [0.15, D - 0.3, -W / 2 + 0.075, 0], [0.15, D - 0.3, W / 2 - 0.075, 0]]) { const b = k.roundedBox(w, 0.3, d, 0.03, WOOD); b.position.set(x, 0, z); g.add(b); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = k.box(0.18, 0.34, 0.18, WOOD_D); c.position.set(sx * (W / 2 - 0.09), 0, sz * (D / 2 - 0.09)); g.add(c); }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const t = k.roundedBox(0.92, 0.22, 0.92, 0.06, (i + j) % 2 ? 0x6a4a2a : 0x5e4226); t.position.set(-cols / 2 + i + 0.5, 0.02, -rows / 2 + j + 0.5); t.castShadow = false; g.add(t); for (let r = 0; r < 3; r++) { const f = k.box(0.8, 0.02, 0.05, 0x4e3620); f.position.set(-cols / 2 + i + 0.5, 0.24, -rows / 2 + j + 0.2 + r * 0.3); f.castShadow = false; g.add(f); } }
  mergeByMaterial(g);
  return g;
}
// ------------------------------------------------------------------ shop stall / museum desk / exhibits
const SHOP_COL = { furniture: 0xe8577a, general: 0x4aa8e8, seeds: 0x6ac84a, finishes: 0xb88aff, travelling: 0xffb020, sell: 0xe8b040 };
function stallMesh(part, k) {
  const g = k.group(); const pre = str(part, 'preset', 'furniture'); const col = SHOP_COL[pre] || 0xe8577a;
  const counter = k.roundedBox(2.8, 1.0, 0.8, 0.05, WOOD); counter.position.z = 0.4; g.add(counter);
  const top = k.roundedBox(3.0, 0.08, 0.95, 0.03, WOOD_D); top.position.set(0, 1.0, 0.4); g.add(top);
  for (let i = 0; i < 4; i++) { const pl = k.box(0.6, 0.6, 0.02, i % 2 ? 0xf8f0e0 : col); pl.position.set(-1.05 + i * 0.7, 0.2, 0.81); g.add(pl); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = k.cyl(0.06, 0.06, 2.6, WOOD_D, 8); p.position.set(sx * 1.4, 0, sz * 0.6 - 0.1); g.add(p); }
  const n = 7; for (let i = 0; i < n; i++) { const s = k.roundedBox(3.2 / n, 0.08, 1.7, 0.02, i % 2 ? 0xffffff : col); s.position.set(-1.6 + (i + 0.5) * 3.2 / n, 2.62, -0.05); s.rotation.x = 0.28; g.add(s); const v = k.cone(3.2 / n / 2, 0.22, i % 2 ? 0xffffff : col, 3); v.rotation.x = Math.PI; v.position.set(-1.6 + (i + 0.5) * 3.2 / n, 2.55, 0.85); v.scale.z = 0.2; g.add(v); }
  // wares on the counter by preset
  const wares = k.group(); wares.position.set(0, 1.08, 0.4); g.add(wares);
  if (pre === 'seeds' || pre === 'general') for (let i = 0; i < 5; i++) { const pk = k.roundedBox(0.2, 0.28, 0.06, 0.02, [0xff6a3a, 0x6ac84a, 0xffd23f, 0xe84a8a, 0x4aa8e8][i]); pk.position.set(-1 + i * 0.5, 0, 0); pk.rotation.x = -0.2; wares.add(pk); }
  else if (pre === 'finishes') for (let i = 0; i < 4; i++) { const r = k.cyl(0.08, 0.08, 0.5, [0xf0b8c0, 0x9ac4e8, 0xd8c078, 0x7a4a9a][i], 12); r.rotation.z = Math.PI / 2; r.position.set(-0.9 + i * 0.6, 0.08, 0); wares.add(r); }
  else { const ch = buildFurniture(k, furn('base_stool'), 1); ch.scale.setScalar(0.5); ch.position.x = -0.8; wares.add(ch); const lp = buildFurniture(k, furn('base_lantern'), 0); lp.position.x = 0.8; wares.add(lp); const pl = buildFurniture(k, furn('clover_tlamp'), 0); pl.position.x = 0.1; wares.add(pl); }
  for (const x of [-1.9, 1.8]) { const cr = k.roundedBox(0.6, 0.5, 0.6, 0.04, WOOD); cr.position.set(x, 0, 0.6); g.add(cr); for (let i = 0; i < 3; i++) { const f = k.sphere(0.1, [0xe84a4a, 0xffd23f, 0x6ac84a][i]); f.position.set(x - 0.15 + i * 0.15, 0.5, 0.6); g.add(f); } }
  mergeByMaterial(g);
  const sp = signSprite(str(part, 'name', 'Shop'), { furniture: 'Furniture', general: 'General store', seeds: 'Seeds and tools', finishes: 'Wallpaper and floors', travelling: 'Travelling cart' }[pre] || 'Shop', col); if (sp) { sp.position.set(0, 3.25, 0.4); g.add(sp); }
  const keeper = villagerMesh({ props: { name: str(part, 'keeper', 'Tock') } }, k); keeper.position.set(0, 0, -0.45); keeper.name = 'animKeeper'; g.add(keeper);
  return g;
}
function deskMesh(part, k) {
  const g = k.group();
  const desk = k.roundedBox(2.4, 1.0, 0.9, 0.05, 0x7a4a2a); desk.position.z = 0.3; g.add(desk); const top = k.roundedBox(2.6, 0.08, 1.05, 0.03, 0x5a3420); top.position.set(0, 1.0, 0.3); g.add(top);
  const front = k.box(2.2, 0.7, 0.02, 0xc8a040); front.position.set(0, 0.15, 0.76); g.add(front);
  const book = k.roundedBox(0.5, 0.06, 0.35, 0.02, 0x3a6ac8); book.position.set(-0.6, 1.08, 0.3); g.add(book); const bell = k.blob(0.08, 0xe8c040, undefined, 1, 0.8, 1); bell.position.set(0.7, 1.08, 0.45); g.add(bell);
  for (let i = 0; i < 3; i++) { const f = k.capsule(0.03, 0.15, 0xe8dcc0); f.rotation.z = Math.PI / 2; f.position.set(0.1 + i * 0.12, 1.12, 0.2); g.add(f); }
  mergeByMaterial(g);
  const sp = signSprite(str(part, 'name', 'Village Museum'), 'Donations welcome', 0xc8a040); if (sp) { sp.position.set(0, 2.9, 0.3); g.add(sp); }
  const cur = villagerMesh({ props: { name: str(part, 'curator', 'Quill') } }, k); cur.position.set(0, 0, -0.5); cur.name = 'animKeeper'; g.add(cur);
  return g;
}
function tankMesh(part, k, kind) {
  const g = k.group(); const W = num(part, 'w', 3, 1.5, 12); const D = 1.4, H = 2.0;
  const base = k.roundedBox(W, 0.6, D, 0.05, kind === 'plinth' ? 0xd8d0c0 : 0x5a3420); g.add(base);
  if (kind === 'plinth') { const n = Math.max(1, Math.round(W / 1.2)); for (let i = 0; i < n; i++) { const p = k.roundedBox(0.8, 0.5, 0.8, 0.04, 0xe8e0d0); p.position.set(-W / 2 + (i + 0.5) * W / n, 0.6, 0); g.add(p); } mergeByMaterial(g); return g; }
  const glassC = kind === 'tank' ? 0x6ac8e8 : 0xdff4e8;
  const glass = k.roundedBox(W - 0.06, H - 0.6, D - 0.06, 0.03, k.mat(glassC, { transparent: true, opacity: kind === 'tank' ? 0.38 : 0.25, emissive: kind === 'tank' ? 0x1a4a6a : 0x1a3a2a })); glass.position.y = 0.6; g.add(glass);
  const lid = k.roundedBox(W, 0.1, D, 0.03, 0x5a3420); lid.position.y = H; g.add(lid);
  const floor = k.box(W - 0.1, 0.06, D - 0.1, kind === 'tank' ? 0xe8d8a8 : 0x6a5a3a); floor.position.y = 0.6; g.add(floor);
  for (let i = 0; i < Math.round(W * 1.5); i++) { const x = -W / 2 + 0.3 + (i * 0.7) % (W - 0.6); const pl = k.blob(0.07, kind === 'tank' ? 0x3aa85a : 0x5aa84a, undefined, 0.5, kind === 'tank' ? 4 : 2, 0.5); pl.position.set(x, 0.66, -0.3 + (i % 3) * 0.25); g.add(pl); }
  if (kind === 'vivarium') { const log = k.cyl(0.12, 0.12, W * 0.6, 0x7a5232, 10); log.rotation.z = Math.PI / 2; log.position.set(0, 0.66, 0.1); g.add(log); }
  mergeByMaterial(g);
  const sw = k.group(); sw.name = 'animExhibit'; sw.position.y = 0.6 + (H - 0.6) / 2; g.add(sw);
  return g;
}
// ------------------------------------------------------------------ villager
export function villagerLook(part) {
  const name = String(P(part).name || 'Pippa'); const known = LOOK_BY_NAME[name.toLowerCase()];
  if (known) return known.look;
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return VILLAGER_POOL[h % VILLAGER_POOL.length][2];
}
export function villagerMesh(part, k) { const look = { ...villagerLook(part) }; try { return townsfolk(k, look); } catch (e) { const g = k.group(); g.add(k.capsule(0.3, 0.6, look.body || 0xff8ab0)); return g; } }
// ------------------------------------------------------------------ spot / noticeboard / mailbox
function spotMesh(part, k) {
  const g = k.group(); const pad = k.cyl(0.45, 0.48, 0.06, 0xffb020, 20); g.add(pad); const ring = k.torus(0.38, 0.03, 0xffffff); ring.rotation.x = Math.PI / 2; ring.position.y = 0.07 - 0.41; g.add(ring);
  const pole = k.cyl(0.025, 0.025, 1.1, 0xffffff, 6); pole.position.set(0.3, 0, 0); g.add(pole); const fl = k.box(0.36, 0.24, 0.02, 0xffb020); fl.position.set(0.48, 0.85, 0); g.add(fl);
  const sp = signSprite(str(part, 'name', 'plaza'), 'Villager spot: ' + str(part, 'kind', 'plaza'), 0xffb020); if (sp) { sp.position.set(0, 1.6, 0); sp.scale.multiplyScalar(0.5); g.add(sp); }
  return g;
}
function boardMesh(part, k) {
  const g = k.group(); for (const sx of [-1, 1]) { const p = k.cyl(0.07, 0.08, 2.0, WOOD_D, 8); p.position.x = sx * 0.9; g.add(p); }
  const nb = buildFurniture(k, furn('base_noticeboard'), 0, { merge: false }); nb.scale.set(1.6, 1.4, 1); nb.position.set(0, 0.9, 0.06); g.add(nb);
  const roof = k.roundedBox(2.2, 0.08, 0.5, 0.03, 0xc84a3a); roof.position.set(0, 2.05, 0.1); roof.rotation.x = 0.2; g.add(roof);
  mergeByMaterial(g);
  const sp = signSprite('Noticeboard', 'Requests and news', 0xc84a3a); if (sp) { sp.position.set(0, 2.6, 0.1); sp.scale.multiplyScalar(0.6); g.add(sp); }
  return g;
}
function mailboxMesh(part, k) { const g = buildFurniture(k, furn('base_mailbox'), 0); const fl = g.children.find((c) => c.isMesh); return g; }

// ------------------------------------------------------------------ dispatch
function buildingMesh(part,k){
  const root=k.group(), faces=new Map();
  const glazing=P(part).glazing,conservatory=homeStyle(part)==='glass';
  visitBuilding(part,(w,h,d,x,y,z,color,side,solid,finish,profile)=>{
    side=side||P(part).$homeSide||'';
    let group=faces.get(side);
    if(!group){ group=k.group(); group.name='house:'+side; faces.set(side,group); root.add(group); }
    if(finish){
      const face=P(part).inside || P(part)['wall_'+side];
      const mat=profile==='plaster'?k.mat(color):finishMat(finish==='floor'?P(part).floor||'floor_oak':face&&face!=='inherit'?face:P(part).wall||'wall_cream');
      const geo=new THREE.BoxGeometry(w,h,d); geo.translate(x,y+h/2,z); metreUV(geo,mat.userData?.metres||1);
      const m=new THREE.Mesh(geo,mat); m.userData.fin=finish; m.userData.side=side; m.receiveShadow=true;
      if(profile==='plaster')m.userData.plaster=color;
      group.add(m);
    } else {
      let m;
      if(profile==='oval'){
        const g=new THREE.SphereGeometry(.5,10,6);
        g.scale(w,h,d);g.translate(0,h/2,0);m=k.mesh(g,color);
      }else if(profile==='arch'){
        m=w>d?k.archX(w,h,d,.105,color):k.arch(w,h,d,.105,color);
      }else if(profile==='pane'||profile==='skylight'){
        const transparent=glazing==='clear'||glazing==='frosted'||(glazing!=='solid'&&(conservatory||profile==='skylight'));
        const opts=transparent?{transparent:true,opacity:glazing==='frosted'?.68:.27,depthWrite:false}:undefined;
        m=k.box(w,h,d,color,opts);
      }else m=k.box(w,h,d,color);
      m.position.set(x,y,z);
      if(part.type==='home_build_sill' && !solid && !P(part).$homeAnchor){
        m.userData.passable='flower petals and leaves';root.add(m);
      } else group.add(m);
    }
  });
  for(const g of faces.values()){
    const finishes=g.children.filter(o=>o.userData.fin);
    for(const m of finishes)g.remove(m);
    mergeByMaterial(g);
    for(const m of finishes)g.add(m);
  }
  const house=isHouse(part.type);
  if(P(part).doorLeaf==='swing' && ((house&&!P(part).$modular)||part.type==='home_build_door')){
    const parent=faces.get('front')||root;
    const colors=HOME_STYLES[homeStyle(part)];
    const trim=HOME_TRIMS[P(part).trim]||colors[2];
    for(const s of [-1,1]){
      const pivot=k.group();pivot.name='door:'+s;
      pivot.position.set(s*.89,house?.2:0,house?roomDims(part).D/2-.1:0);
      function plank(w,h,d,color,x,y,z){
        const m=k.box(w,h,d,color);m.position.set(-s*x,y,z);pivot.add(m);
      }
      plank(.87,2.43,.085,colors[4],.44,.025,0);
      for(const dir of [-1,1]){
        plank(.68,1.07,.025,trim,.44,1.24,.05*dir);
        plank(.58,.97,.025,0xbbeaf3,.44,1.29,.065*dir);
        plank(.045,.97,.025,trim,.44,1.29,.085*dir);
        for(const y of [.12,.89,1.76])plank(.68,.05,.025,trim,.44,y,.085*dir);
        plank(.095,.095,.04,0xffdb68,.75,1.04,.07*dir);
      }
      mergeByMaterial(pivot);parent.add(pivot);
    }
  }
  return root;
}
export function partMesh(type, part, k) {
  if(type.startsWith('home_house_')||type.startsWith('home_build_'))return buildingMesh(part,k);
  if (type.startsWith('home_f_')) { const f = furn(type); return f ? buildFurniture(k, f, num(part,'variant',0,0,f.builder==='collection'?3:2) | 0,{part}) : null; }
  switch (type) {
    case 'home_plot': return plotMesh(part, k);
    case 'home_room': return roomMesh(part, k);
    case 'home_fishing_spot': return pondMesh(part, k);
    case 'home_bug_spot': return bugHostMesh(part, k);
    case 'home_dig_field': return digFieldMesh(part, k);
    case 'home_garden_bed': return gardenMesh(part, k);
    case 'home_shop': return stallMesh(part, k);
    case 'home_museum': return deskMesh(part, k);
    case 'home_museum_tank': return tankMesh(part, k, 'tank');
    case 'home_museum_vivarium': return tankMesh(part, k, 'vivarium');
    case 'home_museum_plinth': return tankMesh(part, k, 'plinth');
    case 'home_villager': return villagerMesh(part, k);
    case 'home_spot': return spotMesh(part, k);
    case 'home_noticeboard': return boardMesh(part, k);
    case 'home_mailbox': return mailboxMesh(part, k);
    default: return null;
  }
}
