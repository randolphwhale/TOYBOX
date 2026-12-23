// Page half of use.mjs.
import * as THREE from 'three';
import { registry } from '../../src/registry.js';
import { kit } from '../../src/gfx/meshkit.js';
import { gameMaterial } from '../../src/gfx/modelMaterial.js';
import { createEnvironment } from '../../src/gfx/environment.js';
import { Particles } from '../../src/gfx/particles.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import { World } from '../../src/play/World.js';
import { lights, contentBox } from './stage.js';
import { makePip } from './pip.js';
import piece from 'PIECE';
import round2 from 'ROUND2';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.appendChild(r.domElement);
const W = 760, H = 560, V = (...a) => new THREE.Vector3(...a);
const P = (id, type, pos, props = {}, yaw = 0, scale = [1, 1, 1]) => ({ id, type, pos, scale, props, rot: 0, yaw });
const optsOf = (p, v) => (v >= 0 ? p.variants?.[v]?.opts || {} : {});
function legacy(id) { const d = registry.getDef(id), props = {}; for (const [k, v] of Object.entries(d.props || {})) props[k] = v && typeof v === 'object' && 'default' in v ? v.default : v?.def; return d.buildMesh(P('old', id, [0, 0, 0], props), kit); }
function sheet(views, draw, cols = 2) {
  const c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(views.length / cols); const g = c.getContext('2d'); r.setPixelRatio(1); r.setSize(W, H, false);
  views.forEach((v, i) => { const x = (i % cols) * W, y = Math.floor(i / cols) * H; draw(v); g.imageSmoothingEnabled = !v.px; g.drawImage(r.domElement, x, y, W, H); if (v.px) r.setSize(W, H, false); g.font = '20px sans-serif'; g.fillStyle = '#0009'; g.fillRect(x, y, 14 + g.measureText(v.name).width, 28); g.fillStyle = '#fff'; g.fillText(v.name, x + 6, y + 21); });
  return c.toDataURL('image/jpeg', 0.92);
}
const look = (cam, at, az, el, d) => { cam.position.set(at.x + Math.sin(az) * Math.cos(el) * d, at.y + Math.sin(el) * d, at.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(at); cam.updateMatrixWorld(); };

function compare({ variant, zoom, night }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(night ? 0x26325e : 0x8fd3ff);
  const row = [legacy(piece.id), round2.build({ ...optsOf(round2, -1) }), piece.build({ ...optsOf(piece, variant) }), makePip(1)]; round2.animate?.(row[1], 2.55, {}); piece.animate?.(row[2], 2.55, optsOf(piece, variant));
  let x = 0; for (const o of row) { const b = contentBox(o), w = b.max.x - b.min.x; o.position.x = x - b.min.x; x += w + Math.max(0.35, w * 0.12); scene.add(o); } for (const o of row) o.position.x -= x / 2;
  const all = new THREE.Box3(); for (const o of row) all.union(contentBox(o)); const c = all.getCenter(V()), s = all.getSize(V()), w = Math.max(s.x, s.z) * 1.4 + 6, g = terrainBlockMesh(w, 2, w); g.position.y = -2.002; scene.add(g); lights(scene, Math.max(3, s.length() * 0.75), c);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 900), d = Math.max(s.x / (W / H), s.y) * 0.62 / Math.tan(15 * Math.PI / 180) / zoom + s.z / 2;
  const url = sheet([{ name: 'legacy | round 2 | new | Pip', az: 0, el: 0.16 }, { name: 'three-quarter', az: -0.5, el: 0.34 }, { name: 'handheld, game camera', az: 0.25, el: 0.42, k: 1.25, px: 1 }, { name: 'from behind', az: Math.PI - 0.4, el: 0.3 }], (v) => { if (v.px) r.setSize(400, 295, false); look(cam, c, v.az, v.el, d * (v.k || 1)); r.render(scene, cam); });
  return { url };
}
async function use(mode, o0) { const { variant, zoom, at, night } = o0;
  await registry.ensureAll?.(); const id = o0.id, def = registry.getDef(id), o = optsOf(piece, variant), poses = [];
  const old = def.buildMesh; def.buildMesh = (part, k) => { if (o0.legacy) { const g = old(part, k); poses.push(g); return g; } const g = piece.build({ ...o }); piece.animate?.(g, 2.55, o); g.traverse((m) => { if (m.isMesh) m.material = gameMaterial(m.material); }); poses.push(g); return g; };
  if (mode === 'read') def.books ||= 'shelf'; if (mode === 'sit' && !def.seat) def.seat = true; if (mode === 'sleep' && !def.bed) def.bed = true;
  const scene = new THREE.Scene(), env = createEnvironment(scene, r); env.setSky?.(night ? 'night' : 'day', true); const particles = new Particles(scene), cam0 = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), d = def.size?.[2] || 1, w0 = def.size?.[0] || 1;
  const start = at ? [at[0], 0.05, at[1]] : mode === 'sleep' ? [w0 / 2 + 0.7, 0.05, 0.3] : [0, 0.05, d / 2 + 0.75], yaw = mode === 'sleep' ? 270 : 180;
  const level = { version: 1, name: 'use', settings: { killY: -40, furniture: 2 }, parts: [P('p', 'start', start, {}, yaw), P('g', 'block', [0, -1, 0], {}, 0, [40, 1, 40]), P('f', id, [0, 0, 0], { canSit: true, sleepable: true, readable: true, $books: [{ id: 'b1', title: 'A book', text: 'Words.' }] })] };
  const world = new World(level, { scene, renderer: r, camera: cam0, dom: r.domElement, registry, kit, sfx: { play() {}, setListener() {} }, particles, hud: null, env, onExit() {} }), p = world.player, inp = world.input; inp.bindings?.setScheme?.('km'); inp.testPointerLock = true;
  const run = (n) => { for (let i = 0; i < n; i++) { world.update(1 / 60); particles.update(1 / 60); } }; run(25); const prompt = world.ctx?._npcHub?.near?.prompt || null;
  if (mode === 'sit' || mode === 'sleep') { inp.simulateKey('KeyE', true); run(3); inp.simulateKey('KeyE', false); run(mode === 'sleep' ? 36 : 60); }
  env.update?.(1 / 60, p.pos); p.model.root.updateMatrixWorld(true);
  const b = contentBox(p.model.root); for (const g of poses) if (g.parent) b.union(contentBox(g)); const c = b.getCenter(V()), R = b.getSize(V()).length() / 2, cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 400), D = R / Math.sin(16 * Math.PI / 180) * 0.98 / zoom;
  document.querySelectorAll('body > div').forEach((e) => (e.style.display = 'none'));
  const url = sheet([{ name: `${mode}: three-quarter`, az: 0.6, el: 0.3 }, { name: 'side', az: Math.PI / 2, el: 0.08 }, { name: 'front', az: 0, el: 0.12 }, { name: 'other side, above', az: -1.0, el: 0.7 }], (v) => { look(cam, c, v.az, v.el, D); r.render(scene, cam); });
  const res = { url, prompt, state: p.state, mounted: !!p.mounted, feet: p.pos.toArray().map((n) => +n.toFixed(3)) }; world.dispose?.(); return res;
}
window.shoot = (mode, o) => (mode === 'compare' ? registry.ensureAll?.().then?.(() => compare(o)) ?? compare(o) : use(mode, o));
