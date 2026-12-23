import { PIP_STYLE } from '../../src/play/player/pipkit.js';
// Contact sheets of everything the hero can wear, on the hero's current model. window.sheet({ kind }) -> { url, n }.
import * as THREE from 'three';
import { registry } from '../../src/registry.js';
import { kit } from '../../src/gfx/meshkit.js';
import { PlayerModel, HAT_STYLES, BACK_STYLES, FACE_STYLES } from '../../src/play/PlayerModel.js';
import { allCostumes } from '../../src/systems/api.js';
import { HEROES } from '../../src/systems/heroes.js';
import { FRANCHISES } from '../../src/core/constants.js';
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
  faces_new: () => Object.entries({ today: 'Today', nose: '1 Bigger nose', eyes: '2 Taller eyes', mouth: '3 Grin, freckles', brows: '4 Brows and chin', mix: '5 A mix' }).flatMap(([f, l]) => [['none', 0], ['none', 0.6], ['none', Math.PI / 2], ['beanie', 0], ['beanie', 0.6], ['beanie', Math.PI / 2]].map(([h, y], i) => [i ? '' : l, (m) => m.setOutfit({ hat: h, colors: {} }), y || 0.001, f])),
  faces_moods: () => ['today', 'nose', 'eyes', 'mouth', 'brows', 'mix'].flatMap((f) => [0, 1, 2].map((k) => [f + ['', ', blink', ', talking'][k], (m) => { m.setOutfit({ hat: 'none', colors: {} }); m.moodTest = k; }, 0.3, f])),
  heroes: () => HEROES.map((h) => [h.name, (m) => m.setHeroLook(h.look)]),
  suits: () => Object.values(SUITS).map((s) => [s.label, (m) => m.setSuit(s.id)]),
};
window.sheet = async ({ kind, cols = 8 }) => {
  if (/costumes/.test(kind)) await registry.ensureAll();
  const list = LISTS[kind](), rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = cols * W; c.height = rows * (H + LAB);
  const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height); g.font = '700 20px system-ui, sans-serif'; g.textAlign = 'center'; const bad = [];
  list.forEach(([label, dress, yaw = 0.45, face = 'today'], i) => {
    PIP_STYLE.FACE = face;
    const m = new PlayerModel(kit, {}); try { dress(m); } catch (e) { bad.push(label + ': ' + e.message); }
    scene.add(m.root); const p = still(yaw); for (let k = 0; k < 20; k++) m.update(1 / 60, p);
    if (m.moodTest !== undefined) m._faceMat.map = m._faces[m.moodTest];
    const far = /costumes|suits/.test(kind); cam.position.set(0, far ? 1.55 : 1.4, far ? 7.6 : 6.4); cam.lookAt(0, far ? 1.42 : 1.2, 0); if (/faces_/.test(kind)) { cam.position.set(0, 1.75, 4.1); cam.lookAt(0, 1.68, 0); } r.render(scene, cam);
    const x = (i % cols) * W, y = Math.floor(i / cols) * (H + LAB); g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, x, y, W, H); g.fillStyle = '#2a2f4a'; g.fillText(label, x + W / 2, y + H + 24);
    scene.remove(m.root); m.dispose();
  });
  return { url: c.toDataURL('image/jpeg', 0.88), n: list.length, labels: list.map((l) => l[0]), bad };
};
