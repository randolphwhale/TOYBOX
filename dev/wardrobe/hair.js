// Pip's head of hair from every side, bare and in hats. window.sheet({ kind, cols }) -> { url, n }.
import * as THREE from 'three';
import { makePerson, HEADS, OUTFITS } from '../../src/successor/models/people.js';
const W = 340, H = 340, LAB = 30, r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); r.setSize(W * 2, H * 2, false);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe9f3dc); scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9b0, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2.5, 4, 3); scene.add(sun);
const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 50), T = Math.PI, P = OUTFITS.pip, { hat, ...none } = P, SIDES = [['front', 0], ['three-quarter', 0.6], ['side', T / 2], ['back three-quarter', T - 0.7], ['back', T], ['other side', -T / 2]];
const HATS = { 'no hat': none, 'bobble hat': P, 'straw hat': { ...P, hat: OUTFITS.farmer.hat }, "baker's hat": { ...P, hat: OUTFITS.baker.hat } };
const LISTS = {
  head: () => SIDES.map(([n, y]) => [n, none, y, 1]), above: () => SIDES.map(([n, y]) => [n + ', from above', none, y, 2]),
  hats: () => Object.entries(HATS).flatMap(([h, w]) => SIDES.slice(0, 5).map(([n, y]) => [h + ', ' + n, w, y, 1])),
  body: () => [none, OUTFITS.plain].filter(Boolean).flatMap((w) => SIDES.slice(0, 5).map(([n, y]) => [n, w, y, 0])),
};
window.sheet = async ({ kind, cols = 3 }) => {
  const list = LISTS[kind](), c = document.createElement('canvas'); c.width = cols * W; c.height = Math.ceil(list.length / cols) * (H + LAB); const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height); g.font = '700 18px system-ui, sans-serif'; g.textAlign = 'center';
  list.forEach(([label, wear, yaw, view], i) => {
    const p = makePerson({ head: HEADS.pip, wear }); p.root.rotation.y = yaw; scene.add(p.root); for (let k = 0; k < 20; k++) p.move(k / 60, 'idle', { dt: 1 / 60 });
    cam.position.set(0, view === 2 ? 4 : view ? 1.55 : 1.4, view === 2 ? 2.6 : view ? 3.6 : 5.6); cam.lookAt(0, view ? 1.45 : 1.05, 0); r.render(scene, cam);
    const x = (i % cols) * W, y = Math.floor(i / cols) * (H + LAB); g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, x, y, W, H); g.fillStyle = '#2a2f4a'; g.fillText(label, x + W / 2, y + H + 21); scene.remove(p.root);
  });
  return { url: c.toDataURL('image/jpeg', 0.9), n: list.length };
};
