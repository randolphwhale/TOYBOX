// Starhopper scenery (no create: static parts with colliders).
import { box, cyl, ramp, oneWay, surface, sensor } from '../../collision/shapes.js';
import { signFace, signProps, readInfo } from '../../gfx/signText.js';
import { SF, hullBlock, glowMat, glassMat, at, rockLump, antenna as antennaM, thruster, ringFlat, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const N = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
const S = (id, label, description, size, buildMesh, colliders, o = {}) => ({ id: 'star_' + id, category: o.category || 'land', label, description, size, scaleMode: o.scaleMode || 'xyz', tier: o.tier ?? 0, tags: ['star', 'space', ...(o.tags || [])], props: o.props || {}, buildMesh, colliders });

// hologram sign face: shared sign text system (fx_signs) -- wraps, fits, "…" + Read instead of the old 18-character cut
const HOLO_STYLE = { key: 'holo', bg: 'rgba(10,30,60,0.55)', border: '#39e6ff', ink: '#e8fdff', titleInk: '#ffffff', outline: 'rgba(0,30,60,0.8)', weight: 800, maxFrac: 0.46, minFrac: 0.27, pad: 0.12, keyBg: '#39e6ff', keyInk: '#06233a' };
function holoFace(part) { const sc = Math.abs(part?.scale?.[0] ?? 1) || 1; return signFace({ text: part?.props?.text ?? 'SECTOR 7', title: part?.props?.title ?? '', mode: part?.props?.display, w: 3, h: 0.75, scale: sc, style: HOLO_STYLE }); }

export const LAND = [
  S('hull_ramp', 'Hull Ramp', 'Sloped hull plating with grip stripes', [4, 2, 4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(kit.wedge(4, 2, 4, F.m('hull')));
    for (let i = 0; i < 4; i++) { const z = -1.5 + i; const y = ((z + 2) / 4) * 2; const s = F.trim(3.2, 0.06, 0.16, i % 2 ? 'accent' : 'navy'); at(s, 0, y - 0.02, z, -Math.atan2(2, 4)); g.add(s); }
    for (const s of [-1, 1]) g.add(at(F.glowStrip(4.4, 'glow', 0.06), s * 2.0, 0.98, 0, Math.atan2(2, 4), Math.PI / 2));
    return g;
  }, () => [ramp(4, 2, 4)], { tags: ['ramp', 'slope'] }),
  S('window_corridor', 'Window Corridor', 'Walk-through corridor section with star windows', [4, 3.6, 4], (part, kit) => {
    const F = SF(kit); const g = kit.group();
    g.add(F.panel(4, 0.3, 4, 'hull', 0.06)); g.add(at(F.glowStrip(3.4, 'glow', 0.05), 0, 0.3, 0, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      g.add(at(F.panel(0.3, 3.0, 4, 'hull', 0.06), s * 1.85, 0.3, 0));
      const w = kit.box(0.05, 1.3, 2.6, glassMat(kit, 0x9feaff, 0.35)); at(w, s * 1.68, 1.4, 0); w.castShadow = false; g.add(w);
      g.add(at(F.trim(0.08, 0.1, 2.8, 'accent'), s * 1.68, 2.75, 0)); g.add(at(F.trim(0.08, 0.1, 2.8, 'accent'), s * 1.68, 1.28, 0));
    }
    g.add(at(F.panel(4, 0.3, 4, 'navy', 0.06), 0, 3.3, 0));
    for (const z of [-1.2, 0, 1.2]) { const l = kit.box(1.4, 0.05, 0.2, glowMat(kit, 0xdff8ff)); at(l, 0, 3.25, z); l.castShadow = false; g.add(l); }
    return g;
  }, () => [box(4, 0.3, 4), box(0.3, 3.6, 4, [-1.85, 0, 0]), box(0.3, 3.6, 4, [1.85, 0, 0]), box(4, 0.3, 4, [0, 3.3, 0])], { tags: ['corridor', 'tunnel', 'window'] }),
  S('airlock_arch', 'Airlock Arch', 'Chunky airlock frame with hazard stripes and a status light', [4, 4, 1.2], (part, kit) => {
    const F = SF(kit); const g = kit.group();
    for (const s of [-1, 1]) { g.add(at(F.panel(0.8, 3.2, 1.2, 'hull', 0.1), s * 1.6, 0, 0)); for (let i = 0; i < 4; i++) g.add(at(F.trim(0.82, 0.18, 1.24, i % 2 ? 'accent' : 'navy'), s * 1.6, 0.4 + i * 0.4, 0)); }
    g.add(at(F.panel(4, 0.8, 1.2, 'navy', 0.1), 0, 3.2, 0)); g.add(at(F.glowStrip(2.2, 'glow', 0.08), 0, 3.5, 0.62));
    const l = kit.sphere(0.16, glowMat(kit, LIME)); at(l, 0, 3.75, 0.5); l.castShadow = false; g.add(l);
    return g;
  }, () => [box(0.8, 4, 1.2, [-1.6, 0, 0]), box(0.8, 4, 1.2, [1.6, 0, 0]), box(4, 0.8, 1.2, [0, 3.2, 0])], { tags: ['door', 'gate', 'arch'] }),
  S('antenna', 'Comm Mast', 'Tall comm mast with blinking beacons', [1.2, 6, 1.2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(1.2, 0.4, 1.2, 'navy', 0.1)); g.add(at(kit.cyl(0.12, 0.18, 5.2, F.m('metal'), 10), 0, 0.4, 0));
    for (const y of [1.6, 3, 4.3]) { const b = F.trim(1.2 - y * 0.12, 0.08, 0.08, 'accent'); at(b, 0, y, 0); g.add(b); const b2 = F.trim(0.08, 0.08, 1.2 - y * 0.12, 'accent'); at(b2, 0, y, 0); g.add(b2); }
    g.add(at(antennaM(kit, 0.6, RED), 0, 5.5, 0));
    return g;
  }, () => [cyl(0.4, 6)], { scaleMode: 'uniform', tags: ['mast', 'tower', 'decor'] }),
  S('solar_wing', 'Solar Wing', 'Big blue solar panel on a pylon (the panel is walkable)', [6, 3, 2.4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(at(kit.cyl(0.18, 0.25, 2.6, F.m('metal'), 10), 0, 0, 0));
    const p = kit.box(6, 0.12, 2.4, kit.mat(0x2a4fc0, { emissive: 0x0b1f66, emissiveIntensity: 0.4 })); at(p, 0, 2.7, 0); g.add(p);
    for (let i = -2; i <= 2; i++) g.add(at(F.trim(0.05, 0.14, 2.42, 'light'), i * 1.15, 2.69, 0));
    g.add(at(F.trim(6.04, 0.14, 0.06, 'accent'), 0, 2.69, 1.2)); g.add(at(F.trim(6.04, 0.14, 0.06, 'accent'), 0, 2.69, -1.2));
    return g;
  }, () => [cyl(0.25, 2.7), oneWay(6, 0.12, 2.4, [0, 2.7, 0])], { tags: ['solar', 'panel', 'platform'] }),
  S('cargo_pod', 'Cargo Pod', 'Stackable orange cargo container', [2, 2, 2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(2, 2, 2, 'accent', 0.16));
    for (const y of [0.05, 1.8]) g.add(at(F.trim(2.04, 0.15, 2.04, 'navy'), 0, y, 0));
    g.add(at(F.panel(1.2, 1.1, 0.06, 'hull', 0.04), 0, 0.45, 1.0)); g.add(at(F.glowStrip(0.9, 'glow', 0.05), 0, 1.3, 1.04));
    return g;
  }, () => [box(2, 2, 2)], { tags: ['crate', 'box', 'container'] }),
  S('crater_rock', 'Crater Rock', 'Lumpy grey moon boulder', [2.4, 1.8, 2.4], (part, kit) => rockLump(kit, 1.2, 'rock', 2), () => [cyl(1.1, 1.7)], { scaleMode: 'uniform', tags: ['rock', 'boulder', 'moon'] }),
  S('moon_dust_slab', 'Moon Dust Slab', 'Pale cratered moon ground', [8, 1, 8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(8, 1, 8, 'dust', 0.25));
    for (const [x, z, r] of [[-2, -2, 0.9], [2.2, 1.4, 0.6], [-1, 2.5, 0.45], [2.6, -2.6, 0.5], [0.3, -0.2, 0.35]]) { const c = kit.cyl(r, r * 0.8, 0.06, F.m(0xb9b2c6), 16); at(c, x, 0.98, z); g.add(c); const rim = ringFlat(kit, r, 0.07, F.m(0xe2dcea)); at(rim, x, 1.02, z); rim.castShadow = true; g.add(rim); }
    return g;
  }, () => [box(8, 1, 8)], { tags: ['ground', 'floor', 'moon', 'dust'] }),
  S('crystal_spire', 'Crystal Spire', 'Glowing cyan crystal cluster', [1.6, 3, 1.6], (part, kit) => {
    const g = kit.group(); const m = kit.mat(0x8ff0ff, { emissive: CYAN, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
    const base = SF(kit).panel(1.4, 0.3, 1.4, 'rock', 0.12); g.add(base);
    for (const [x, z, h, rz, rx] of [[0, 0, 2.8, 0, 0], [0.4, 0.2, 1.6, -0.35, 0.1], [-0.35, 0.25, 1.3, 0.4, 0.2], [0.05, -0.4, 1.1, 0.1, -0.45]]) { const c = kit.cone(0.28, h, m, 6); at(c, x, 0.2, z, rx, 0, rz); g.add(c); }
    return g;
  }, () => [cyl(0.5, 2.8)], { scaleMode: 'uniform', tags: ['crystal', 'gem', 'decor'] }),
  S('pipe_bundle', 'Pipe Bundle', 'Run of chunky coolant pipes (walkable)', [4, 1, 1.4], (part, kit) => {
    const F = SF(kit); const g = kit.group();
    for (const [x, y, r, c] of [[-0.4, 0, 0.32, 'hull'], [0.35, 0, 0.3, 'navy'], [0, 0.45, 0.26, 'accent']]) { const p = kit.cyl(r, r, 4, F.m(c), 14); p.geometry.rotateZ(Math.PI / 2); p.geometry.translate(2, 0, 0); at(p, 0, y + r, x); g.add(p); }
    for (const x of [-1.6, 1.6]) g.add(at(F.panel(0.25, 1.0, 1.4, 'metal', 0.05), x, 0, 0));
    g.add(at(F.glowStrip(3.2, 'glow', 0.05), 0, 0.98, 0));
    return g;
  }, () => [box(4, 0.62, 1.4), box(4, 0.97, 0.52)], { tags: ['pipe', 'tube'] }),
  S('holo_sign', 'Hologram Sign', 'Floating hologram sign with your text', [3, 2.6, 0.6], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(0.6, 0.3, 0.6, 'navy', 0.08)); const em = kit.cyl(0.15, 0.2, 0.2, glowMat(kit, CYAN), 10); at(em, 0, 0.3, 0); g.add(em);
    const face = holoFace(part); const t = face.texture;
    const m = kit.mat(0xffffff, { transparent: true, opacity: 0.9, emissive: 0x39e6ff, emissiveIntensity: 0.6, map: t, depthWrite: false, side: kit.THREE.DoubleSide });
    const pl = new kit.THREE.Mesh(new kit.THREE.PlaneGeometry(3, 0.75), m); at(pl, 0, 1.6, 0); g.add(pl);
    const beam = kit.cone(1.2, 1.2, kit.mat(CYAN, { transparent: true, opacity: 0.12, emissive: CYAN, depthWrite: false }), 4); beam.rotation.x = Math.PI; at(beam, 0, 1.4, 0); beam.rotation.set(Math.PI, Math.PI / 4, 0); beam.scale.z = 0.15; beam.castShadow = false; g.add(beam);
    g.userData.signRead = readInfo(part, { text: part?.props?.text ?? 'SECTOR 7', info: face.info, bubbleY: 2.1, color: 0x39e6ff, label: 'Hologram Sign', voice: { pitch: 1.3, rate: 2.6 } });
    return g;
  }, () => [cyl(0.3, 0.5)], { scaleMode: 'uniform', tags: ['sign', 'text', 'hologram'], props: { text: { type: 'text', label: 'Text', default: 'SECTOR 7', tip: 'Any length: long text ends in … and is read in full with the interact key. | = new line / page' }, ...signProps() } }),
  S('glass_bridge', 'Star-Glass Bridge', 'See-through glowing bridge span', [2.4, 0.3, 8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const gl = kit.box(2.4, 0.2, 8, glassMat(kit, 0x9feaff, 0.4)); gl.castShadow = false; g.add(gl);
    for (const s of [-1, 1]) { g.add(at(F.trim(0.12, 0.12, 8, 'navy'), s * 1.18, 0.18, 0)); g.add(at(F.glowStrip(8, 'glow', 0.06), s * 1.18, 0.3, 0, 0, Math.PI / 2)); for (const z of [-3.5, -1, 1.5, 3.5]) g.add(at(kit.cyl(0.04, 0.04, 0.8, F.m('metal'), 6), s * 1.18, 0.2, z)); }
    for (const z of [-4, 4]) g.add(at(F.trim(2.44, 0.22, 0.22, 'accent'), 0, 0, z - Math.sign(z) * 0.1));
    return g;
  }, () => [box(2.4, 0.3, 8)], { tags: ['bridge', 'glass', 'walkway'] }),
  S('hull_wall', 'Bulkhead Wall', 'Tall bulkhead wall with a glowing seam', [4, 4, 0.6], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(4, 4, 0.6, 'hull', 0.1));
    for (const s of [-1, 1]) { g.add(at(F.panel(1.6, 1.6, 0.08, 'navy', 0.05), s * 0.95, 1.8, 0.3)); g.add(at(F.trim(4.04, 0.14, 0.64, 'accent'), 0, s > 0 ? 3.75 : 0.1, 0)); }
    g.add(at(F.glowStrip(3.6, 'glow', 0.06), 0, 1.0, 0.32));
    return g;
  }, () => [box(4, 4, 0.6)], { tags: ['wall', 'bulkhead'] }),
  S('catwalk', 'Catwalk', 'Thin grated walkway on struts (jump-through)', [2, 2, 6], (part, kit) => {
    const F = SF(kit); const g = kit.group();
    g.add(at(F.panel(2, 0.12, 6, 'metal', 0.04), 0, 1.88, 0));
    for (let z = -2.5; z <= 2.5; z += 1) g.add(at(F.trim(1.9, 0.04, 0.08, 'navy'), 0, 2.0, z));
    for (const s of [-1, 1]) { g.add(at(F.trim(0.06, 0.06, 6, 'accent'), s * 0.95, 2.6, 0)); for (const z of [-2.8, 0, 2.8]) { g.add(at(kit.cyl(0.04, 0.04, 0.7, F.m('metal'), 6), s * 0.95, 1.95, z)); g.add(at(kit.cyl(0.08, 0.08, 1.9, F.m('navy'), 8), s * 0.8, 0, z)); } }
    return g;
  }, () => [oneWay(2, 0.12, 6, [0, 1.88, 0]), ...[-1, 1].flatMap(s => [-2.8, 0, 2.8].map(z => cyl(0.08, 1.9, [s * 0.8, 0, z])))], { tags: ['walkway', 'bridge', 'platform'] }),
  S('reactor_pillar', 'Reactor Pillar', 'Column with a pulsing energy core', [1.6, 4, 1.6], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(1.6, 0.6, 1.6, 'navy', 0.12)); g.add(at(F.panel(1.6, 0.6, 1.6, 'navy', 0.12), 0, 3.4, 0));
    const core = kit.cyl(0.45, 0.45, 2.8, kit.mat(CYAN, { emissive: CYAN, emissiveIntensity: 0.8, transparent: true, opacity: 0.85 }), 16); at(core, 0, 0.6, 0); g.add(core);
    for (const y of [1.3, 2.0, 2.7]) { const r = ringFlat(kit, 0.52, 0.06, F.m('accent')); at(r, 0, y, 0); g.add(r); }
    for (const s of [-1, 1]) g.add(at(F.trim(0.12, 2.8, 0.12, 'metal'), s * 0.6, 0.6, 0.6));
    return g;
  }, () => [cyl(0.8, 4)], { scaleMode: 'uniform', tags: ['pillar', 'column', 'reactor', 'energy'] }),
  S('cryo_pod', 'Cryo Pod', 'Frosty sleeper pod with someone napping inside', [1.4, 2.4, 1.2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(1.4, 0.4, 1.2, 'navy', 0.1));
    g.add(at(kit.capsule(0.55, 1.0, glassMat(kit, 0xcff6ff, 0.5)), 0, 0.35, 0));
    const s = kit.capsule(0.25, 0.5, F.m(0xffd6a8)); at(s, 0, 0.6, 0); g.add(s); const e = F.eyes('button'); e.scale.setScalar(0.5); at(e, 0, 1.4, 0.23); g.add(e);
    g.add(at(F.panel(1.3, 0.3, 1.1, 'hull', 0.1), 0, 2.0, 0)); g.add(at(F.glowStrip(0.8, 'glow', 0.05), 0, 2.15, 0.56));
    return g;
  }, () => [box(1.4, 2.3, 1.2)], { tags: ['cryo', 'pod', 'sleep', 'decor'] }),
  S('comm_dish_deco', 'Comm Dish', 'Big satellite dish on a swivel base', [3, 3.6, 3], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(1.6, 0.5, 1.6, 'navy', 0.12)); g.add(at(kit.cyl(0.2, 0.3, 1.4, F.m('metal'), 10), 0, 0.5, 0));
    const d = kit.cone(1.5, 0.6, F.m('hull'), 20); d.rotation.x = Math.PI * 0.75; at(d, 0, 2.6, -0.3); d.rotation.set(-Math.PI * 0.72, 0, 0); g.add(d);
    const tip = kit.sphere(0.14, glowMat(kit, ORANGE)); at(tip, 0, 2.8, 0.6); g.add(tip); g.add(at(kit.cyl(0.03, 0.03, 0.9, F.m('metal'), 6), 0, 2.2, 0.3, 0.9));
    return g;
  }, () => [cyl(0.8, 2)], { scaleMode: 'uniform', tags: ['dish', 'satellite', 'radio'] }),
  S('space_console', 'Bridge Console', 'Blinky control console', [2, 1.3, 1], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(2, 0.9, 1, 'navy', 0.1));
    const top = F.panel(2, 0.2, 1.0, 'hull', 0.06); at(top, 0, 0.9, 0); top.rotation.x = -0.3; g.add(top);
    const cols = [CYAN, ORANGE, LIME, RED, CYAN, VIOLET];
    for (let i = 0; i < 6; i++) { const b = kit.box(0.18, 0.06, 0.14, glowMat(kit, cols[i])); at(b, -0.6 + (i % 3) * 0.6, 1.1 - Math.floor(i / 3) * 0.08, 0.1 - Math.floor(i / 3) * 0.25, -0.3); b.castShadow = false; g.add(b); }
    const sc = kit.box(1.4, 0.6, 0.05, kit.mat(0x0f3550, { emissive: CYAN, emissiveIntensity: 0.35 })); at(sc, 0, 1.2, -0.42, -0.2); g.add(sc);
    return g;
  }, () => [box(2, 1.1, 1)], { tags: ['console', 'computer', 'decor'] }),
  S('fuel_tank_deco', 'Fuel Silo', 'Tall striped fuel silo (decor)', [2, 4, 2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(kit.capsule(0.95, 2.1, F.m('hull')));
    for (const y of [0.9, 1.9, 2.9]) { const r = ringFlat(kit, 0.97, 0.08, F.m('accent')); at(r, 0, y, 0); g.add(r); }
    g.add(at(F.glowStrip(1.4, 'glow', 0.06), 0, 2.4, 0.95, 0, 0, Math.PI / 2));
    for (const a of [0, 2.1, 4.2]) g.add(at(kit.cyl(0.08, 0.12, 0.8, F.m('navy'), 6), Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8));
    return g;
  }, () => [cyl(0.95, 4)], { scaleMode: 'uniform', tags: ['tank', 'silo', 'fuel'] }),
  S('asteroid', 'Floating Asteroid', 'Drifting rock platform (stand on top)', [3, 2, 3], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const r = rockLump(kit, 1.4, 'rock', 5); r.scale.y = 0.7; g.add(r); g.add(at(F.panel(2.4, 0.2, 2.4, 'dust', 0.1), 0, 1.4, 0));
    return g;
  }, () => [cyl(1.3, 1.6)], { scaleMode: 'uniform', tags: ['rock', 'platform', 'floating'] }),
  S('hangar_floor', 'Hangar Floor', 'Big striped deck plate with guide lights', [8, 0.6, 8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(8, 0.6, 8, 'navy', 0.08));
    for (const s of [-1, 1]) { g.add(at(F.trim(0.25, 0.04, 7.2, 'accent'), s * 3.2, 0.6, 0)); for (let z = -3; z <= 3; z += 1.5) { const l = kit.sphere(0.08, glowMat(kit, CYAN)); at(l, s * 2.7, 0.55, z); l.castShadow = false; g.add(l); } }
    g.add(at(F.trim(0.2, 0.03, 7, 'light'), 0, 0.6, 0));
    return g;
  }, () => [box(8, 0.6, 8)], { tags: ['floor', 'deck', 'hangar', 'ground'] }),
  S('ring_planet_deco', 'Ringed Planet', 'Tiny decorative ringed planet on a stand', [2, 2.6, 2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(0.8, 0.2, 0.8, 'navy', 0.06)); g.add(at(kit.cyl(0.05, 0.05, 0.8, F.m('metal'), 6), 0, 0.2, 0));
    g.add(at(kit.sphere(0.65, F.m(0xff9e6b)), 0, 1.0, 0)); const r = ringFlat(kit, 1.0, 0.07, F.m(0xffe1a8)); r.rotation.set(0.35, 0, 0.2); at(r, 0, 1.65, 0); r.rotation.set(0.35, 0, 0.2); g.add(r);
    return g;
  }, () => [cyl(0.4, 2.3)], { scaleMode: 'uniform', tags: ['planet', 'decor', 'globe'] }),
];

// Rigid assemblies leave the spaces between struts and inside rings open.
for (const def of LAND) {
  if (['star_crystal_spire', 'star_glass_bridge', 'star_comm_dish_deco', 'star_ring_planet_deco'].includes(def.id)) def.fitSolids = 'replace';
}
