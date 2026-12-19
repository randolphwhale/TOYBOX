// volt scenery (no create): skyscrapers, rooftops, signs, street furniture. buildMesh(part, kit) is pure + cheap.
import { signFace, signProps, readInfo } from '../../gfx/signText.js';
import * as THREE from 'three';
import { box, cyl, ramp, oneWay, stairs } from '../../collision/shapes.js';
import { VF, C, glowM, ghostM, neonBar, neonEdges, neonOf, textTex, windowTex, adTex, hazardTex, texPlane, basicMat, neonRing } from './models.js';

const S = (o) => ({ category: 'land', scaleMode: 'xyz', tier: 0, tags: ['scenery', 'city', 'neon'], props: {}, ...o });
const neonProp = (d = 'magenta') => ({ type: 'select', label: 'Neon', options: ['magenta', 'cyan', 'acid', 'violet', 'orange'], default: d });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- skyscraper block
function towerMesh(part, kit) {
  const F = VF(kit); const n = neonOf(part.props?.neon); const g = kit.group();
  const W = 8, H = 16, D = 8;
  g.add(F.panel(W, H, D, 'asphalt', 0.12));
  const wt = windowTex();
  if (wt) {
    const tex = wt; const geoF = new THREE.PlaneGeometry(W - 1.2, H - 2.4); const m = basicMat(tex, { color: 0xbfc6ff });
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(geoF, m); const a = (i * Math.PI) / 2; p.position.set(Math.sin(a) * (W / 2 + 0.02), H / 2 + 0.2, Math.cos(a) * (D / 2 + 0.02)); p.rotation.y = a; p.castShadow = false; g.add(p); }
  }
  g.add(neonEdges(kit, W + 0.06, H, D + 0.06, n, 0.12));
  for (const y of [H * 0.33, H * 0.66]) { const b = F.trim(W + 0.2, 0.25, D + 0.2, 'dark'); b.position.y = y; g.add(b); }
  const crown = F.panel(W + 0.4, 0.6, D + 0.4, 'dark', 0.1); crown.position.y = H; g.add(crown);
  const lip = neonEdges(kit, W + 0.42, 0.6, D + 0.42, 'cyan', 0.07, { verts: false }); lip.position.y = H; g.add(lip);
  const ac = F.panel(1.6, 1, 1.2, 'metal', 0.1); ac.position.set(-2, H + 0.6, -2); g.add(ac);
  const mast = kit.cyl(0.08, 0.12, 3, 'metal', 8); mast.position.set(2.5, H + 0.6, 2.5); g.add(mast);
  const tip = kit.sphere(0.18, glowM(kit, 'red')); tip.position.set(2.5, H + 3.5, 2.5); g.add(tip);
  return g;
}
export const skyscraper = S({ id: 'volt_skyscraper', label: 'Skyscraper Block', description: 'Tall asphalt tower with glowing windows and neon edges; the roof is walkable', size: [8, 16, 8],
  props: { neon: neonProp('magenta') }, buildMesh: towerMesh, colliders: () => [box(8, 16.6, 8)] });

function towerLowMesh(part, kit) {
  const F = VF(kit); const n = neonOf(part.props?.neon, 'cyan'); const g = kit.group(); const W = 8, H = 6, D = 8;
  g.add(F.panel(W, H, D, 'mid' in F.pal ? 'mid' : 0x30303f, 0.1));
  const wt = windowTex(); if (wt) { const geo = new THREE.PlaneGeometry(W - 1, H - 1.6); const m = basicMat(wt, { color: 0xffd0f0 }); for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(geo, m); const a = (i * Math.PI) / 2; p.position.set(Math.sin(a) * (W / 2 + 0.02), H / 2, Math.cos(a) * (D / 2 + 0.02)); p.rotation.y = a; g.add(p); } }
  const lip = neonEdges(kit, W + 0.06, H, D + 0.06, n, 0.1); g.add(lip);
  const roofT = F.panel(W - 0.2, 0.15, D - 0.2, 'asphalt', 0.05); roofT.position.y = H; g.add(roofT);
  return g;
}
export const lowrise = S({ id: 'volt_lowrise', label: 'Low-rise Block', description: 'Squat neon-trimmed building: a rooftop stepping stone', size: [8, 6, 8], props: { neon: neonProp('cyan') }, buildMesh: towerLowMesh, colliders: () => [box(8, 6.15, 8)] });

// ---------------------------------------------------------------- rooftop slab
export const rooftop = S({ id: 'volt_rooftop_slab', label: 'Rooftop Slab', description: 'Tar-black roof deck with acid-yellow safety edges', size: [8, 1, 8],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(8, 1, 8, 'asphalt', 0.08));
    for (const [x, z, w, d] of [[0, 3.9, 8, 0.2], [0, -3.9, 8, 0.2], [3.9, 0, 0.2, 8], [-3.9, 0, 0.2, 8]]) { const t = F.trim(w, 0.12, d, 'acid'); t.position.set(x, 1, z); g.add(t); }
    const vent = F.panel(1, 0.4, 1, 'metal', 0.08); vent.position.set(2.5, 1, -2.5); g.add(vent);
    const grate = kit.box(0.8, 0.04, 0.8, 'black'); grate.position.set(2.5, 1.4, -2.5); g.add(grate);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.6, 0.02, 0.15, glowM(kit, 'cyan', 0.6)); s.position.set(-2 + i * 0.9, 1.0, 2.6); s.castShadow = false; g.add(s); }
    return g;
  }, colliders: () => [box(8, 1, 8)] });

// ---------------------------------------------------------------- street slab
export const street = S({ id: 'volt_street', label: 'Neon Street', description: 'Asphalt road tile with glowing lane markers', size: [8, 0.5, 8],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(8, 0.5, 8, 'dark', 0.04));
    for (let i = 0; i < 4; i++) { const s = kit.box(0.2, 0.03, 1.2, glowM(kit, 'acid', 0.7)); s.position.set(0, 0.5, -3 + i * 2); s.castShadow = false; g.add(s); }
    for (const x of [-3.7, 3.7]) { const s = kit.box(0.12, 0.03, 8, glowM(kit, 'cyan', 0.6)); s.position.set(x, 0.5, 0); s.castShadow = false; g.add(s); }
    return g;
  }, colliders: () => [box(8, 0.5, 8)] });

export const rampSlab = S({ id: 'volt_ramp', label: 'Asphalt Ramp', description: 'Sloped road ramp with neon side rails', size: [4, 2, 6],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(kit.wedge(4, 2, 6, F.m('asphalt')));
    for (const x of [-2, 2]) g.add(neonBar(kit, V(x, 0.05, -3), V(x, 2.05, 3), 'magenta', 0.08));
    for (let i = 0; i < 3; i++) { const z = -1.6 + i * 1.6; const s = kit.box(0.25, 0.04, 0.8, glowM(kit, 'acid', 0.7)); s.position.set(0, (z + 3) / 6 * 2 + 0.03, z); s.rotation.x = -Math.atan2(2, 6); g.add(s); }
    return g;
  }, colliders: () => [ramp(4, 2, 6)] });

// ---------------------------------------------------------------- AC unit
export const acUnit = S({ id: 'volt_ac_unit', label: 'AC Unit', description: 'Chunky rooftop air-con box (stand on it)', size: [1.6, 1.2, 1.2], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(1.6, 1.2, 1.2, 'metal', 0.1));
    const fan = kit.cyl(0.45, 0.45, 0.06, VF(kit).m('dark'), 16); fan.rotation.x = Math.PI / 2; fan.position.set(0, 0.6, 0.6); g.add(fan);
    for (let i = 0; i < 3; i++) { const b = kit.box(0.8, 0.08, 0.04, 'metal'); b.position.set(0, 0.56, 0.665); b.rotation.z = (i * Math.PI) / 3; g.add(b); }
    for (let i = 0; i < 4; i++) { const s = F.trim(0.06, 0.9, 0.04, 'dark'); s.position.set(-0.75, 0.15, -0.35 + i * 0.22); g.add(s); }
    const led = kit.sphere(0.05, glowM(kit, 'acid')); led.position.set(0.6, 1.0, 0.6); g.add(led);
    return g;
  }, colliders: () => [box(1.6, 1.2, 1.2)] });

// fx_signs: neon text faces through the shared sign text system (wraps, fits, "…" + Read; textTex used to cut at 14 letters)
function neonFace(part, def, n, w, h, g, bubbleY, label) {
  const hx = '#' + (C[n] ?? C.magenta).toString(16).padStart(6, '0'); const text = part.props?.text ?? def;
  const face = signFace({ text, title: part.props?.title ?? '', mode: part.props?.display, w, h, scale: Math.abs(part.scale?.[0] ?? 1) || 1, style: { key: 'neon' + n, bg: '#101018', ink: 'rgba(255,255,255,0.9)', glow: hx, titleInk: hx, upper: true, weight: 900, family: 'Arial Black, Impact, sans-serif', maxFrac: 0.7, minFrac: 0.24, pad: 0.1, keyBg: hx, keyInk: '#101018' } });
  g.userData.signRead = readInfo(part, { text, info: face.info, bubbleY, color: C[n] ?? C.magenta, label, voice: { pitch: 1.2, rate: 2.6 } });
  return face.texture || textTex(text, n);
}
// ---------------------------------------------------------------- neon sign (text prop)
export const neonSign = S({ id: 'volt_neon_sign', label: 'Neon Sign', description: 'Glowing shop sign: type your own text', size: [4, 1.6, 0.3], scaleMode: 'uniform', tags: ['scenery', 'sign', 'text', 'neon'],
  props: { text: { type: 'text', label: 'Text', default: 'NOODLES', tip: 'Shop name or message: long text wraps and ends in … (read in full with the interact key)' }, neon: neonProp('magenta'), pole: { type: 'bool', label: 'On a pole', default: false }, ...signProps({ read: 'auto' }) },
  buildMesh(part, kit) {
    const F = VF(kit); const n = neonOf(part.props?.neon); const g = kit.group(); const pole = !!part.props?.pole; const y0 = pole ? 3 : 0;
    if (pole) { const p = kit.cyl(0.1, 0.14, 3, 'metal', 8); g.add(p); }
    const plate = F.panel(4, 1.2, 0.2, 'dark', 0.08); plate.position.y = y0 + 0.2; g.add(plate);
    const tp = texPlane(kit, 3.8, 0.95, neonFace(part, 'NOODLES', n, 3.8, 0.95, g, y0 + 1.6, 'Neon Sign')); tp.position.set(0, y0 + 0.8, 0.11); g.add(tp);
    const bk = tp.clone(); bk.rotation.y = Math.PI; bk.position.z = -0.11; g.add(bk);
    const fr = neonEdges(kit, 4.05, 1.25, 0.24, n, 0.05, { verts: true, bottom: true }); fr.position.y = y0 + 0.18; g.add(fr);
    for (const x of [-1.5, 1.5]) { const b = kit.cyl(0.03, 0.03, 0.25, 'metal', 6); b.position.set(x, y0, 0); if (!pole) g.add(b); }
    return g;
  }, colliders: (part) => [box(4, 1.2, 0.3, [0, (part.props?.pole ? 3 : 0) + 0.2, 0])] });

// ---------------------------------------------------------------- billboard
export const billboard = S({ id: 'volt_billboard', label: 'Billboard', description: 'Rooftop ad board on steel legs (top ledge is walkable)', size: [6, 5, 0.8], scaleMode: 'uniform',
  props: { ad: { type: 'select', label: 'Ad', options: ['zap', 'noodle', 'burger'], default: 'zap' } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const k = ['zap', 'noodle', 'burger'].indexOf(part.props?.ad); const ad = adTex(Math.max(0, k));
    for (const x of [-2, 2]) { const l = kit.box(0.25, 2.2, 0.25, 'metal'); l.position.set(x, 0, 0); g.add(l); const br = kit.box(0.08, 2.4, 0.08, 'metal'); br.position.set(x, 0, -0.3); br.rotation.x = 0.25; g.add(br); }
    const frame = F.panel(6, 2.8, 0.4, 'dark', 0.08); frame.position.y = 2.2; g.add(frame);
    const sc = texPlane(kit, 5.6, 2.4, ad); sc.position.set(0, 3.6, 0.21); g.add(sc);
    const walk = F.panel(6.2, 0.15, 0.8, 'metal', 0.04); walk.position.set(0, 2.05, 0.2); g.add(walk);
    for (let i = 0; i < 4; i++) { const l = kit.sphere(0.09, glowM(kit, 'acid')); l.position.set(-2.25 + i * 1.5, 5.05, 0.25); g.add(l); }
    { const _e = neonEdges(kit, 6.05, 2.85, 0.45, 'cyan', 0.05, { verts: true, bottom: true }); _e.position.set(0, 2.18, 0); g.add(_e); }
    return g;
  }, colliders: () => [box(6, 2.8, 0.4, [0, 2.2, 0]), box(6.2, 0.15, 0.8, [0, 2.05, 0.2]), box(0.25, 2.2, 0.25, [-2, 0, 0]), box(0.25, 2.2, 0.25, [2, 0, 0])] });

// ---------------------------------------------------------------- fire escape (stairs + landing)
export const fireEscape = S({ id: 'volt_fire_escape', label: 'Fire Escape', description: 'Zig-zag metal stairs up to a landing', size: [3, 4, 4], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const n = 8;
    for (let i = 0; i < n; i++) { const st = F.panel(2, 0.12, 0.42, 'metal', 0.03); st.position.set(-0.4, (4 * (i + 1)) / n - 0.12, -2 + (3 / n) * (i + 0.5)); g.add(st); }
    const land = F.panel(3, 0.15, 1.2, 'metal', 0.03); land.position.set(0, 3.85, 1.4); g.add(land);
    for (const x of [-1.45, 1.45]) { const p = kit.cyl(0.06, 0.06, 4.9, VF(kit).m('dark'), 6); p.position.set(x, 0, 1.95); g.add(p); }
    g.add(neonBar(kit, V(-1.45, 4.9, 1.95), V(1.45, 4.9, 1.95), 'acid', 0.06));
    g.add(neonBar(kit, V(0.6, 0.9, -2), V(0.6, 4.9, 0.8), 'magenta', 0.05));
    g.add(neonBar(kit, V(-1.4, 0.9, -2), V(-1.4, 4.9, 0.8), 'magenta', 0.05));
    return g;
  }, colliders: () => [...stairs(2, 3.85, 3, 8, [-0.4, 0, -0.5]), box(3, 0.15, 1.2, [0, 3.85, 1.4])] });

// ---------------------------------------------------------------- glass skybridge
export const skybridge = S({ id: 'volt_glass_skybridge', label: 'Glass Skybridge', description: 'See-through walkway between towers', size: [3, 1.4, 10],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group();
    const floor = kit.box(3, 0.2, 10, ghostM(kit, 'cyan', 0.35)); g.add(floor);
    for (const x of [-1.5, 1.5]) { const rail = F.trim(0.1, 0.1, 10, 'metal'); rail.position.set(x, 1.2, 0); g.add(rail); g.add(neonBar(kit, V(x, 0.2, -5), V(x, 0.2, 5), 'cyan', 0.07));
      for (let i = 0; i <= 5; i++) { const p = kit.box(0.08, 1.0, 0.08, 'metal'); p.position.set(x, 0.2, -5 + i * 2); g.add(p); }
      const glass = kit.box(0.04, 1, 10, ghostM(kit, 'cyan', 0.36)); glass.position.set(x, 0.2, 0); g.add(glass); }
    for (const z of [-5, 5]) { const e = F.trim(3, 0.22, 0.2, 'acid'); e.position.z = z; g.add(e); }
    return g;
  }, colliders: () => [box(3, 0.2, 10), box(0.2, 1.3, 10, [-1.5, 0, 0]), box(0.2, 1.3, 10, [1.5, 0, 0])] });

// ---------------------------------------------------------------- street lamp
export const streetLamp = S({ id: 'volt_street_lamp', label: 'Neon Street Lamp', description: 'Curved lamp post with a glowing tube', size: [0.6, 5, 1.8], scaleMode: 'uniform', props: { neon: neonProp('cyan') },
  buildMesh(part, kit) {
    const F = VF(kit); const n = neonOf(part.props?.neon, 'cyan'); const g = kit.group();
    g.add(kit.cyl(0.3, 0.35, 0.3, VF(kit).m('dark'), 10)); g.add(kit.cyl(0.09, 0.12, 4.6, 'metal', 8));
    const arm = F.trim(0.12, 0.12, 1.6, 'metal'); arm.position.set(0, 4.5, 0.75); g.add(arm);
    const head = F.panel(0.4, 0.2, 0.9, 'dark', 0.06); head.position.set(0, 4.3, 1.3); g.add(head);
    const tube = kit.box(0.2, 0.06, 0.8, glowM(kit, n, 1.4)); tube.position.set(0, 4.26, 1.3); tube.castShadow = false; g.add(tube);
    const band = kit.cyl(0.13, 0.13, 0.2, glowM(kit, 'magenta'), 8); band.position.y = 1.6; g.add(band);
    return g;
  }, colliders: () => [cyl(0.2, 4.6)] });

// ---------------------------------------------------------------- vending bot (scenery)
export const vendingBot = S({ id: 'volt_vending_bot', label: 'Vending Bot', description: 'Cheerful drink machine with a screen face', size: [1.3, 2.2, 1], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(1.3, 2.2, 1, 'magenta', 0.1));
    const glass = kit.box(0.8, 1.2, 0.05, ghostM(kit, 'cyan', 0.45)); glass.position.set(-0.15, 0.7, 0.5); g.add(glass);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const can = kit.cyl(0.07, 0.07, 0.22, [C.acid, C.cyan, C.orange][(r + c) % 3], 8); can.position.set(-0.4 + c * 0.25, 0.8 + r * 0.38, 0.4); g.add(can); }
    const face = kit.box(0.3, 0.3, 0.04, glowM(kit, 'cyan')); face.position.set(0.45, 1.5, 0.51); g.add(face);
    const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0.45, 1.65, 0.55); g.add(e);
    const slot = kit.box(0.3, 0.12, 0.05, VF(kit).m('dark')); slot.position.set(0.45, 0.3, 0.51); g.add(slot);
    return g;
  }, colliders: () => [box(1.3, 2.2, 1)] });

// ---------------------------------------------------------------- subway entrance
export const subway = S({ id: 'volt_subway_entrance', label: 'Subway Entrance', description: 'Stairwell kiosk with a glowing METRO sign (roof is walkable)', size: [4, 3.4, 5], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group();
    for (const x of [-1.9, 1.9]) { const w = F.panel(0.2, 1.2, 5, 'dark', 0.04); w.position.x = x; g.add(w); const p = kit.box(0.15, 3, 0.15, 'metal'); p.position.set(x, 0, 2.4); g.add(p); const p2 = p.clone(); p2.position.z = -2.4; g.add(p2); }
    const roof = F.panel(4.4, 0.25, 5.4, 'asphalt', 0.06); roof.position.y = 3; g.add(roof);
    { const _e = neonEdges(kit, 4.45, 0.25, 5.45, 'cyan', 0.05, { verts: true, bottom: true }); _e.position.set(0, 2.98, 0); g.add(_e); }
    const sign = texPlane(kit, 2.4, 0.6, textTex('METRO', 'acid')); sign.position.set(0, 2.55, 2.5); g.add(sign);
    const hole = kit.box(3.4, 0.05, 4, 'black'); hole.position.y = 0.01; g.add(hole);
    for (let i = 0; i < 5; i++) { const st = kit.box(3.4, 0.06, 0.6, glowM(kit, 'magenta', 0.25)); st.position.set(0, 0.05, -1.6 + i * 0.8); g.add(st); }
    return g;
  }, colliders: () => [box(0.2, 1.2, 5, [-1.9, 0, 0]), box(0.2, 1.2, 5, [1.9, 0, 0]), box(4.4, 0.25, 5.4, [0, 3, 0])] });

// ---------------------------------------------------------------- pipe run
export const pipeRun = S({ id: 'volt_pipe_run', label: 'Pipe Run', description: 'Bundle of conduit with glowing couplings (walk along the top)', size: [6, 1, 1.2],
  buildMesh(part, kit) {
    const g = kit.group(); const cols = ['metal', 0x3d4a66, VF(kit).m('dark')];
    [[-0.35, 0.3, 0.3], [0.35, 0.3, 0.3], [0, 0.72, 0.26]].forEach(([z, y, r], i) => { const p = kit.cyl(r, r, 6, cols[i], 12); p.rotation.z = Math.PI / 2; p.position.set(3, y, z); const w = kit.group(p); g.add(w);
      for (const x of [-2, 0, 2]) { const c = kit.cyl(r + 0.05, r + 0.05, 0.2, glowM(kit, i === 2 ? 'acid' : 'cyan'), 12); c.rotation.z = Math.PI / 2; c.position.set(x + 0.1, y, z); c.castShadow = false; g.add(c); } });
    return g;
  }, colliders: () => [box(6, 0.6, 1.3), box(6, 0.98, 0.52)] });

// ---------------------------------------------------------------- antenna mast
export const antenna = S({ id: 'volt_antenna_mast', label: 'Antenna Mast', description: 'Lattice radio mast with blinking tip', size: [1.2, 8, 1.2], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.box(1.2, 0.3, 1.2, VF(kit).m('dark')));
    for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) g.add(neonBar(kit, V(x, 0.3, z), V(x * 0.2, 7.6, z * 0.2), 'metal' in C ? 'cyan' : 'cyan', 0.05));
    for (let i = 1; i < 7; i++) { const k = 1 - (i / 7) * 0.8; const r = kit.box(0.8 * k, 0.05, 0.8 * k, 'metal'); r.position.y = 0.3 + i * 1.05; g.add(r); }
    for (const y of [3, 5.4]) { const d = kit.cyl(0.4, 0.1, 0.25, VF(kit).m('light'), 12); d.rotation.x = Math.PI / 2; d.position.set(0.35, y, 0.3); g.add(d); }
    const tip = kit.sphere(0.2, glowM(kit, 'red', 1.5)); tip.position.y = 7.6; g.add(tip);
    return g;
  }, colliders: () => [box(1.2, 0.3, 1.2), cyl(0.3, 7.6)] });

// ---------------------------------------------------------------- holo tree
export const holoTree = S({ id: 'volt_holo_tree', label: 'Holo-Tree', description: 'Planter with a shimmering hologram canopy', size: [2, 4.2, 2], scaleMode: 'uniform', props: { neon: neonProp('cyan') },
  buildMesh(part, kit) {
    const F = VF(kit); const n = neonOf(part.props?.neon, 'cyan'); const g = kit.group();
    g.add(F.panel(1.6, 0.6, 1.6, 'dark', 0.1)); g.add(Object.assign(neonEdges(kit, 1.62, 0.6, 1.62, 'magenta', 0.04, { verts: false }), {}));
    const trunk = kit.cyl(0.12, 0.18, 2, 'metal', 8); trunk.position.y = 0.6; g.add(trunk);
    for (const [y, r] of [[2.2, 1.1], [3.1, 0.8], [3.8, 0.45]]) {
      const geo = new THREE.IcosahedronGeometry(r, 0); const m = new THREE.Mesh(geo, ghostM(kit, n, 0.4)); m.position.y = y; m.castShadow = false; m.userData.passable = 'hologram canopy'; g.add(m);
      const wf = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: C[n] })); wf.position.y = y; g.add(wf);
    }
    return g;
  }, colliders: () => [box(1.6, 0.6, 1.6), cyl(0.2, 2.4)] });

// ---------------------------------------------------------------- arcade cabinet
export const arcade = S({ id: 'volt_arcade_cabinet', label: 'Arcade Cabinet', description: 'Retro-future game cabinet with a glowing screen', size: [1, 2, 1], scaleMode: 'uniform', props: { neon: neonProp('violet') },
  buildMesh(part, kit) {
    const F = VF(kit); const n = neonOf(part.props?.neon, 'violet'); const g = kit.group();
    g.add(F.panel(1, 2, 0.9, 'dark', 0.06));
    const scr = kit.box(0.75, 0.6, 0.05, glowM(kit, n, 1.2)); scr.position.set(0, 1.15, 0.43); scr.rotation.x = -0.2; g.add(scr);
    const deck = F.panel(1, 0.12, 0.4, 'metal', 0.03); deck.position.set(0, 0.95, 0.55); g.add(deck);
    const stick = kit.cyl(0.03, 0.03, 0.15, VF(kit).m('dark'), 6); stick.position.set(-0.2, 1.07, 0.55); g.add(stick); const ball = kit.sphere(0.06, 'red'); ball.position.set(-0.2, 1.2, 0.55); g.add(ball);
    for (let i = 0; i < 3; i++) { const b = kit.cyl(0.05, 0.05, 0.04, glowM(kit, NEONS[i]), 10); b.position.set(0.05 + i * 0.13, 1.07, 0.55); g.add(b); }
    const mq = kit.box(1, 0.3, 0.1, glowM(kit, 'magenta')); mq.position.set(0, 1.7, 0.42); g.add(mq);
    return g;
  }, colliders: () => [box(1, 2, 0.9)] });
const NEONS = ['magenta', 'cyan', 'acid'];

// ---------------------------------------------------------------- rooftop garden planter
export const garden = S({ id: 'volt_rooftop_garden', label: 'Rooftop Garden', description: 'Raised planter of glow-ferns and lantern bulbs', size: [3, 1.6, 1.5], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(3, 0.7, 1.5, 'metal', 0.06));
    const soil = kit.box(2.8, 0.08, 1.3, 0x3a2a24); soil.position.y = 0.7; g.add(soil);
    for (let i = 0; i < 6; i++) { const x = -1.1 + i * 0.45; const b = kit.blob(0.28, i % 2 ? 0x2fbf6a : 0x1fa65a, undefined, 1, 1.3, 1); b.position.set(x, 0.72, (i % 2 ? 0.25 : -0.25)); g.add(b); }
    for (const x of [-1.2, 0, 1.2]) { const l = kit.sphere(0.1, glowM(kit, 'acid')); l.position.set(x, 1.45, 0); g.add(l); }
    g.add(neonBar(kit, V(-1.4, 1.55, 0), V(1.4, 1.55, 0), 'dark' in C ? 'magenta' : 'magenta', 0.02));
    return g;
  }, colliders: () => [box(3, 0.8, 1.5)] });

// ---------------------------------------------------------------- helipad
export const helipad = S({ id: 'volt_helipad', label: 'Rooftop Helipad', description: 'Landing pad with neon ring and H mark', size: [6, 0.4, 6],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(kit.cyl(3, 3, 0.4, F.m('asphalt'), 28));
    const ring = neonRing(kit, 2.6, 0.06, 'cyan'); ring.position.y = 0.42; g.add(ring);
    for (const x of [-0.6, 0.6]) { const b = kit.box(0.25, 0.03, 1.8, glowM(kit, 'acid', 0.8)); b.position.set(x, 0.4, 0); g.add(b); }
    const m = kit.box(1.2, 0.03, 0.25, glowM(kit, 'acid', 0.8)); m.position.y = 0.4; g.add(m);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = kit.sphere(0.08, glowM(kit, 'magenta')); l.position.set(Math.sin(a) * 2.85, 0.4, Math.cos(a) * 2.85); g.add(l); }
    return g;
  }, colliders: () => [cyl(3, 0.4)] });

// ---------------------------------------------------------------- satellite dish
export const dish = S({ id: 'volt_satellite_dish', label: 'Satellite Uplink', description: 'Tilted dish pointing at the neon sky', size: [2.4, 2.6, 2.4], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.cyl(0.5, 0.6, 0.4, VF(kit).m('dark'), 12)); const post = kit.cyl(0.12, 0.12, 1.2, 'metal', 8); post.position.y = 0.4; g.add(post);
    const head = kit.group(); head.position.y = 1.6; head.rotation.x = -0.7; g.add(head);
    const geo = new THREE.SphereGeometry(1.2, 20, 8, 0, Math.PI * 2, 0, 0.9); const d = new THREE.Mesh(geo, kit.mat(C.light, { side: THREE.DoubleSide })); d.rotation.x = Math.PI; d.position.y = 1.1; head.add(d);
    const ring = neonRing(kit, 0.95, 0.04, 'magenta'); ring.position.y = 0.35; head.add(ring);
    const feed = kit.cyl(0.03, 0.03, 0.9, 'metal', 6); head.add(feed); const f = kit.sphere(0.1, glowM(kit, 'cyan')); f.position.y = 0.9; head.add(f);
    return g;
  }, colliders: () => [cyl(0.6, 1.6)] });

// ---------------------------------------------------------------- dumpster + traffic cone
export const dumpster = S({ id: 'volt_dumpster', label: 'Neon Dumpster', description: 'Alley bin with graffiti tag (hop on the lid)', size: [2.2, 1.3, 1.2], scaleMode: 'uniform',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const bin = F.panel(2.2, 1.0, 1.2, 0x2f6a5a, 0.06); bin.position.y = 0.1; g.add(bin);
    const lid = F.panel(2.3, 0.15, 1.3, 'dark', 0.04); lid.position.y = 1.1; lid.rotation.x = -0.05; g.add(lid);
    const tag = texPlane(kit, 1.6, 0.4, textTex('ZAP!', 'magenta')); tag.position.set(0, 0.55, 0.61); g.add(tag);
    for (const x of [-0.85, 0.85]) for (const z of [-0.4, 0.4]) { const w = kit.cyl(0.1, 0.1, 0.1, VF(kit).m('dark'), 8); w.rotation.z = Math.PI / 2; w.position.set(x + 0.05, 0.1, z); g.add(w); }
    return g;
  }, colliders: () => [box(2.2, 1.25, 1.2)] });

export const cone = S({ id: 'volt_traffic_cone', label: 'Glow Cone', description: 'Traffic cone with a glowing acid band', size: [0.6, 0.8, 0.6], scaleMode: 'uniform',
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.box(0.6, 0.06, 0.6, VF(kit).m('dark'))); g.add(kit.cone(0.26, 0.8, 0xff7a1a, 12)); const b = kit.cyl(0.17, 0.2, 0.14, glowM(kit, 'acid'), 12); b.position.y = 0.32; g.add(b); return g; },
  colliders: () => [cyl(0.25, 0.8)] });

// ---------------------------------------------------------------- neon arch / gateway
export const neonGate = S({ id: 'volt_neon_gate', label: 'Neon Gateway', description: 'District gate arch with a text banner', size: [6, 5, 1], scaleMode: 'uniform',
  props: { text: { type: 'text', label: 'Text', default: 'VOLTAGE CITY', tip: 'Long text wraps and ends in … (read in full with the interact key)' }, neon: neonProp('cyan'), ...signProps({ only: ['read', 'mustRead', 'readChannel'] }) },
  buildMesh(part, kit) {
    const F = VF(kit); const n = neonOf(part.props?.neon, 'cyan'); const g = kit.group();
    for (const x of [-2.7, 2.7]) { const p = F.panel(0.6, 5, 0.8, 'asphalt', 0.08); p.position.x = x; g.add(p); g.add(neonBar(kit, V(x + 0.31, 0, 0.41), V(x + 0.31, 5, 0.41), n, 0.06)); g.add(neonBar(kit, V(x - 0.31, 0, 0.41), V(x - 0.31, 5, 0.41), n, 0.06)); }
    const top = F.panel(6.4, 1.1, 0.9, 'dark', 0.1); top.position.y = 4.4; g.add(top);
    const tp = texPlane(kit, 5.6, 0.9, neonFace(part, 'VOLTAGE CITY', n === 'cyan' ? 'magenta' : 'cyan', 5.6, 0.9, g, 5.6, 'Neon Gateway')); tp.position.set(0, 4.95, 0.46); g.add(tp);
    const tb = tp.clone(); tb.rotation.y = Math.PI; tb.position.z = -0.46; g.add(tb);
    return g;
  }, colliders: () => [box(0.6, 5, 0.8, [-2.7, 0, 0]), box(0.6, 5, 0.8, [2.7, 0, 0]), box(6.4, 1.1, 0.9, [0, 4.4, 0])] });

// ---------------------------------------------------------------- hazard ledge (one-way rooftop ledge)
export const ledge = S({ id: 'volt_catwalk', label: 'Neon Catwalk', description: 'Thin one-way grate catwalk (jump up through it)', size: [4, 0.2, 1.5],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const ht = hazardTex();
    g.add(kit.box(4, 0.15, 1.5, ht ? kit.mat(0xffffff, { map: ht }) : F.m('acid')));
    g.add(neonBar(kit, V(-2, 0.18, 0.75), V(2, 0.18, 0.75), 'cyan', 0.05)); g.add(neonBar(kit, V(-2, 0.18, -0.75), V(2, 0.18, -0.75), 'cyan', 0.05));
    return g;
  }, colliders: () => [oneWay(4, 0.15, 1.5)] });

export default [skyscraper, lowrise, rooftop, street, rampSlab, acUnit, neonSign, billboard, fireEscape, skybridge, streetLamp, vendingBot, subway, pipeRun, antenna, holoTree, arcade, garden, helipad, dish, dumpster, cone, neonGate, ledge];

// Fit the individual rigid pieces so gaps and curved outlines remain traversable.
for (const def of [skybridge, holoTree, dish]) def.fitSolids = 'replace';
