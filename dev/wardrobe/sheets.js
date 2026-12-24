// Contact sheets of everything the hero can wear, on the hero's current model. window.sheet({ kind }) -> { url, n }.
import * as THREE from 'three';
import { registry } from '../../src/registry.js';
import { kit } from '../../src/gfx/meshkit.js';
import { PlayerModel, HAT_STYLES, BACK_STYLES, FACE_STYLES } from '../../src/play/PlayerModel.js';
import { allCostumes } from '../../src/systems/api.js';
import { HEROES } from '../../src/systems/heroes.js';
import { FRANCHISES } from '../../src/core/constants.js';
import { OUTFITS } from '../../src/successor/models/wardrobe/index.js';
import { SUITS } from '../../src/play/player/suits.js';

const W = 300, H = 340, LAB = 34;
const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); r.setSize(W * 2, H * 2, false);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe9f3dc);
scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9b0, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2.5, 4, 3); scene.add(sun);
const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 50);
const still = (yaw) => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null });
const order = (f) => FRANCHISES.findIndex((x) => x.id === f);
const LISTS = {
  hats: () => HAT_STYLES.map((h) => [h.label, (m) => m.setOutfit({ hat: h.id, colors: {} })]),
  backs: () => BACK_STYLES.filter((b) => b.id).map((b) => [b.label, (m) => m.setOutfit({ back: b.id, colors: {} }), Math.PI + 0.6]),
  faces: () => FACE_STYLES.filter((b) => b.id).map((b) => [b.label, (m) => m.setOutfit({ face: b.id, colors: {} }), 0.25]),
  costumes: () => allCostumes().sort((a, b) => order(a.franchise) - order(b.franchise)).map((c) => [c.label, (m) => m.setCostume(c)]),
  costumes_back: () => allCostumes().filter((c) => typeof c.back === 'function').sort((a, b) => order(a.franchise) - order(b.franchise)).map((c) => [c.label, (m) => m.setCostume(c), Math.PI + 0.6]),
  hair: () => [['no hat', 'none'], ['bobble hat', 'beanie'], ['cap', 'cap']].flatMap(([n, h]) => [['front', 0], ['three-quarter', 0.6], ['side', Math.PI / 2], ['back', Math.PI]].map(([v, y]) => [n + ', ' + v, (m) => m.setOutfit({ hat: h, colors: {} }), y || 0.001])),
  dressed: () => Object.entries(OUTFITS).filter(([k]) => k !== 'lad').flatMap(([k, o]) => { const wear = { hat: null, neck: null, hands: null, ...o }; // each of the shared outfits, standing and moving
    return [['', 0.45], [', back', Math.PI + 0.5], [', running', 1.1, 'run'], [', jumping', 0.6, 'jump']].map(([v, y, st]) => [k + v, (m) => m.setOutfit({ wear }), y, st]); }),
  heroes: () => HEROES.map((h) => [h.name, (m) => m.setHeroLook(h.look)]),
  suits: () => Object.values(SUITS).map((s) => [s.label, (m) => m.setSuit(s.id)]),
};
// view: { yaw, y, up, far } to see every one from another side or close up
window.sheet = async ({ kind, cols = 8, who = 'lad', view = {} }) => {
  if (/costumes|suits/.test(kind)) await registry.ensureAll();
  const list = LISTS[kind](), rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = cols * W; c.height = rows * (H + LAB);
  const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height); g.font = '700 20px system-ui, sans-serif'; g.textAlign = 'center'; const bad = [];
  list.forEach(([label, dress, yaw = 0.45, state], i) => {
    const m = new PlayerModel(kit, {}, who); try { dress(m); } catch (e) { bad.push(label + ': ' + e.message); }
    scene.add(m.root); if (view.yaw !== undefined) yaw = view.yaw; const p = still(yaw); if (state) { p.state = state; p.grounded = state === 'run'; p.vel.set(Math.sin(yaw) * 9, state === 'jump' ? 6 : 0, Math.cos(yaw) * 9); } for (let k = 0; k < 20; k++) m.update(1 / 60, p);
    const far = /costumes|suits/.test(kind); cam.position.set(0, far ? 1.55 : 1.4, far ? 7.6 : 6.4); cam.lookAt(0, far ? 1.42 : 1.2, 0); if (view.far) { cam.position.set(0, view.up, view.far); cam.lookAt(0, view.y, 0); } r.render(scene, cam);
    const x = (i % cols) * W, y = Math.floor(i / cols) * (H + LAB); g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, x, y, W, H); g.fillStyle = '#2a2f4a'; g.fillText(label, x + W / 2, y + H + 24);
    scene.remove(m.root); m.dispose();
  });
  return { url: c.toDataURL('image/jpeg', 0.88), n: list.length, labels: list.map((l) => l[0]), bad };
};
// Lad and Lass side by side, all the way round. bare: without the hat
// wears: one outfit per picture instead, by name (OUTFITS)
window.pair = async ({ wears = null, turn = 25, yaws = [0, 45, 90, 135, 180, 225, 270, 315], bare = false, w = 520, h = 500, cols = 4, y = 1.02, up = 1.25, far = 7.4, shade = false }) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = cols * w; c.height = Math.ceil(yaws.length / cols) * h; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const two = ['lad', 'lass'].map((who) => { const m = new PlayerModel(kit, {}, who); if (bare) m.setOutfit({ hat: 'none', colors: {} }); return m; });
  if (wears) yaws = wears.map((_, i) => [].concat(turn)[i % [].concat(turn).length]);
  if (shade) scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x223044 });
  yaws.forEach((d, i) => { const a = d * Math.PI / 180; two.forEach((m, k) => { if (wears) m.setOutfit({ wear: { hat: null, neck: null, hands: null, ...(OUTFITS[wears[i]] || wears[i]) } }); const p = still(a || 0.001); p.pos.x = k ? 0.72 : -0.72; for (let q = 0; q < 40; q++) m.update(1 / 60, p); m.root.position.x = p.pos.x; scene.add(m.root); }); cam.position.set(0, up, far); cam.lookAt(0, y, 0); r.render(scene, cam); g.drawImage(r.domElement, (i % cols) * w, Math.floor(i / cols) * h); });
  scene.overrideMaterial = null; two.forEach((m) => { scene.remove(m.root); m.dispose(); }); r.setSize(W * 2, H * 2, false); cam.aspect = W / H; cam.updateProjectionMatrix(); return { url: c.toDataURL('image/jpeg', 0.92) };
};
// clothes in motion: one row per outfit, a frame every `every` sixtieths of a second. who: 'lad' | 'lass', state: 'run', 'jump', 'crouch' ..., turn: degrees
window.motion = async ({ who = 'lad', wears, turn = 90, state = 'run', speed = 9, from = 12, every = 4, cols = 8, w = 300, h = 340, y = 0.75, up = 1, far = 4.6 }) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = cols * w; c.height = wears.length * h; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  wears.forEach((wear, j) => {
    const m = new PlayerModel(kit, {}, who), yaw = [].concat(turn)[j % [].concat(turn).length] * Math.PI / 180 || 0.001, p = still(yaw); m.setOutfit({ wear: { hat: null, neck: null, ...wear } }); scene.add(m.root);
    p.state = state; p.grounded = !/jump|fall/.test(state); if (p.grounded && state !== 'crouch') p.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed); else if (!p.grounded) p.vel.set(Math.sin(yaw) * speed, state === 'jump' ? 6 : -9, Math.cos(yaw) * speed);
    for (let k = 0, n = 0; n < cols; k++) { m.update(1 / 60, p); p.stateTime += 1 / 60; if (k < from || (k - from) % every) continue; cam.position.set(0, up, far); cam.lookAt(0, y, 0); r.render(scene, cam); g.drawImage(r.domElement, n++ * w, j * h); }
    scene.remove(m.root); m.dispose();
  });
  r.setSize(W * 2, H * 2, false); cam.aspect = W / H; cam.updateProjectionMatrix(); return { url: c.toDataURL('image/jpeg', 0.92) };
};
