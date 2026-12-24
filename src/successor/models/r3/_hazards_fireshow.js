// Shows a fire recipe in the gallery: standing or thrown, by day or at night.
import { THREE, TAU } from '../worldkit.js';
import { makeBlaze, runBlaze } from './_hazards_blaze.js';
import { FIRES } from './_hazards_fires.js';
const SPEED = 2, R = 1.3, RING = 2.4, STAND = 2;
// Night: only while this group is being drawn the lights go down; everything is put back straight after, so no other piece is touched.
function night(group) {
  let top = group, n = group; while (n.parent) { n = n.parent; top = n; } if (!top.isScene || top.userData.fireNight === group.uuid) return;
  top.userData.fireNight = group.uuid; let kept = null; const here = () => { for (let o = group; o; o = o.parent) { if (!o.visible) return false; if (o === top) return true; } return false; };
  const off = () => { top.onBeforeRender = top.onAfterRender = () => {}; delete top.userData.fireNight; };
  top.onBeforeRender = () => { if (!here()) return group.parent && top.getObjectById(group.id) ? undefined : off(); kept = [top.background]; top.background = new THREE.Color(0x18245a);
    for (const l of top.children) if (l.isHemisphereLight || l.isDirectionalLight) { kept.push([l, l.intensity, l.color.clone()]); l.intensity *= l.isHemisphereLight ? 0.5 : 0.24; l.color.set(l.isHemisphereLight ? 0x627ac8 : 0x9fb8ff); } };
  top.onAfterRender = () => { if (!kept) return; const [bg, ...ls] = kept; top.background = bg; for (const [l, p, c] of ls) { l.intensity = p; l.color.copy(c); } kept = null; };
}
const fly = (b, a, r) => { b.position.set(Math.sin(a) * r, 0.95, Math.cos(a) * r); b.rotation.set(0, a + Math.PI, 0, 'YXZ'); b.rotateZ(-Math.PI / 2 + 0.12); };
// a number that always faces the camera, so the ring of fires can turn and still be told apart
function sign(n) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(32, 32, 30, 0, TAU); g.fill(); g.fillStyle = '#222238'; g.font = 'bold 42px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 32, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); s.name = 'sign'; s.scale.setScalar(0.42); s.renderOrder = 9; return s;
}
function build(ids, o = {}) {
  const g = new THREE.Group(), many = ids.length > 1; ids.forEach((id, i) => { const q = FIRES[id], w = new THREE.Group(); w.add(makeBlaze(o.thrown ? { ...q, body: null, ...q.ball } : q)); if (many) w.add(sign(i + 1)); g.add(w); });
  // nothing to see: it only tells the camera how much room the flight needs
  if (o.thrown) { const r = (many ? RING : R) + 0.5, room = new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, 1.7, r * 1.8).translate(0, 0.85, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); room.name = 'room'; g.add(room); }
  pose(g, 0.6, o); return g;
}
function pose(g, t, o = {}) {
  if (o.night) night(g); const ws = g.children.filter((w) => w.name !== 'room'), n = ws.length;
  ws.forEach((w, i) => { const b = w.children[0], tag = w.children[1], a = i / n * TAU; runBlaze(b, t + i * 0.37); if (o.thrown) fly(b, n > 1 ? t * 0.9 - a : t * SPEED, n > 1 ? RING : R); else if (n > 1) b.position.set(Math.sin(a) * STAND, 0, Math.cos(a) * STAND); if (tag) tag.position.copy(b.position).setY(o.thrown ? 1.75 : 2.6); });
}
const LOOKS = [{ label: 'Standing, by day', opts: {} }, { label: 'Standing, at night', opts: { night: true } }, { label: 'Thrown, by day', opts: { thrown: true } }, { label: 'Thrown, at night', opts: { thrown: true, night: true } }];
export const firePiece = (id, label, ids, blurb) => ({ id, label, family: 'Hazards', size: ids.length > 1 ? [5.6, 2.8, 5.6] : [1.6, 2.2, 1.6], blurb, build: (o) => build(ids, o), animate: (g, t, o) => pose(g, t, o), variants: LOOKS,
  hitbox: (o = {}) => (o.thrown || ids.length > 1 ? [] : [{ type: 'cylinder', size: [0.5, 1.2], pos: [0, 0, 0], sensor: true, hurts: true, note: 'the hot part; the tips never hurt' }]) });
