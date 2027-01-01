// Lad on a turntable, and small pictures of clothes. The wardrobe menu in play (ui/hud/wardrobe.js) and the maker's wardrobe window
// (editor/wardrobe) both use it. Its own small renderers, made on first use.
//   const view = ladView(canvas, { from: a PlayerModel whose hero or costume to start from, who: 'lad' or 'lass' })
//     view.wear(wear, gear)   dress him; gear = weapon ids, the first goes in his hand and a back item on his back
//     view.hop()  view.turn(yaw)  view.stop()
//   picture(canvas2d, wear, slot, gear, who)   draws a piece of clothing on him, close up (slot null = all of him, with gear). Drawn later, a few per
//                                   frame, and remembered. Until then a soft round spot stands in for it
import * as THREE from 'three';
import { kit } from '../gfx/meshkit.js';
import { PlayerModel } from '../play/PlayerModel.js';
import { heldMesh } from '../systems/weapons.js';
import { getWeapon } from '../systems/api.js';

const lit = () => {
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0xffe0b8, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(2.5, 4, 3); scene.add(sun); return scene;
};
const still = () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null });
const free = (o) => o?.traverse?.((m) => { if (m.isMesh && !m.geometry?.userData?.shared) m.geometry?.dispose(); });
function arm(model, gear, held) {
  for (const m of held) { m.obj.parent?.remove(m.obj); free(m.obj); } held.length = 0; let hand = null, back = null;
  for (const id of gear || []) { const rec = getWeapon(id); if (!rec || (rec.slot === 'back' ? back : hand)) continue; const m = heldMesh(rec, kit); held.push(m); if (rec.slot === 'back') back = [m, rec]; else hand = [m, rec]; }
  model.setHeld(hand?.[0].obj || null, hand?.[1] || null, hand?.[0]); model.setBackItem(back?.[0].obj || null, back?.[1] || null);
}
const like = (model, from) => { const L = from?.look; if (L) { model.setHeroLook(L.hero); model.setCostume(L.costume); } };

export function ladView(canvas, { from = null, yaw = 0.35, who = from?.who, features = from?.features, resident = from?.resident === true } = {}) {
  let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); canvas.dataset.live = '1'; } catch (e) { console.warn('[lad view] no preview', e); return { wear() {}, hop() {}, turn() {}, stop() {} }; }
  const scene = lit(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50), model = new PlayerModel(kit, { resident }, who, features), p = still(), held = []; like(model, from);
  const lawn = new THREE.Group(), geos = [new THREE.CylinderGeometry(1.02, 1.02, 0.1, 40), new THREE.CylinderGeometry(1.0, 0.86, 0.2, 40)], mats = [new THREE.MeshLambertMaterial({ color: 0x7fd35a }), new THREE.MeshLambertMaterial({ color: 0xd9a066 })];
  geos.forEach((g, i) => { const m = new THREE.Mesh(g, mats[i]); m.position.y = i ? -0.2 : -0.05; lawn.add(m); }); scene.add(lawn, model.root); if (model.shadow) model.shadow.visible = true;
  let raf = 0, last = 0, drag = null, jump = 0, w = 0, h = 0, goal = yaw; p.yaw = yaw;
  const frame = (now) => {
    raf = requestAnimationFrame(frame); const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now;
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) { w = canvas.clientWidth; h = canvas.clientHeight; if (w && h) { r.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1)); r.setSize(w, h, false); cam.aspect = w / h; const d = Math.max(6.3, 4.1 / cam.aspect); cam.position.set(0, 1.6, d); cam.lookAt(0, 1.14, 0); /* the tallest hat fits */ cam.updateProjectionMatrix(); } }
    if (!w || !h) return; if (!drag) p.yaw += (goal - p.yaw) * (1 - Math.exp(-dt * 9)); p.stateTime += dt;
    if (jump > 0) { jump = Math.max(0, jump - dt); const k = 1 - jump / 0.45; p.pos.y = Math.sin(k * Math.PI) * 0.3; p.vel.y = Math.cos(k * Math.PI) * 4; p.state = jump ? 'jump' : 'idle'; p.grounded = !jump; if (!jump) { p.pos.y = p.vel.y = 0; p.stateTime = 0; model.squash(0.86); } }
    try { model.update(dt, p); r.render(scene, cam); } catch (e) { cancelAnimationFrame(raf); console.error('[lad view]', e); }
  };
  const down = (e) => { drag = { x: e.clientX, yaw: p.yaw }; canvas.setPointerCapture?.(e.pointerId); }, move = (e) => { if (drag) goal = p.yaw = drag.yaw + (e.clientX - drag.x) * 0.012; }, up = () => { drag = null; };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  raf = requestAnimationFrame(frame);
  return {
    model, wear(wear, gear) { model.setWear(wear && Object.keys(wear).length ? wear : null); arm(model, gear, held); },
    hop() { if (!jump) { jump = 0.45; model.squash(1.25); } }, turn(a) { goal = a; },
    stop() { cancelAnimationFrame(raf); arm(model, null, held); model.dispose(); for (const x of [...geos, ...mats]) x.dispose(); r.dispose(); r.forceContextLoss?.(); },
  };
}

// ---- pictures: one hidden renderer, and one Lad (and one Lass, once she is asked for) for all of them
const N = 168, SHOTS = { hat: [1.66, 1.75, 0.45], face: [1.45, 1.45, 0.25], neck: [1.02, 1.5, 0.35], top: [0.86, 1.95, 0.4], back: [0.95, 2.1, Math.PI + 0.6], hands: [0.78, 1.8, 0.5], bottom: [0.52, 1.6, 0.4], shoes: [0.16, 1.25, 0.6], all: [1.05, 2.75, 0.4] };
const done = new Map(), queue = []; let booth = null, tick = 0, css = null;
function shoot({ key, wear, slot, gear, who }) {
  if (!booth) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(N, N, false); const scene = lit(); booth = { r, scene, models: {}, cam: new THREE.PerspectiveCamera(20, 1, 0.1, 30) }; }
  const one = booth.models[who] ||= { model: new PlayerModel(kit, {}, who), held: [] };
  const { r, scene, cam } = booth, { model, held } = one, [y, size, yaw] = SHOTS[slot || 'all'], p = still(); p.yaw = yaw; scene.add(model.root);
  model.setWear(wear); arm(model, gear, held); for (let i = 0; i < 6; i++) model.update(1 / 30, p);
  const d = size / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, y + d * 0.12, d); cam.lookAt(0, y, 0); r.render(scene, cam); scene.remove(model.root);
  const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').drawImage(r.domElement, 0, 0); done.set(key, c); return c;
}
const paint = (to, c) => { delete to.dataset.wait; const g = to.getContext('2d'); g.clearRect(0, 0, to.width, to.height); g.drawImage(c, 0, 0, to.width, to.height); };
export function picture(to, wear, slot = null, gear = null, who = 'lad') {
  to.width = to.height = N; const key = JSON.stringify([wear, slot, gear, who]); if (done.has(key)) { paint(to, done.get(key)); return to; }
  to.dataset.wait = ''; if (!css) { css = document.createElement('style'); css.textContent = 'canvas[data-wait]{background:radial-gradient(circle at 50% 54%,rgba(120,130,160,.22) 0 27%,transparent 28%);animation:ladWait 1s ease-in-out infinite alternate}@keyframes ladWait{to{opacity:.45}}'; document.head.append(css); }
  queue[to.closest?.('.on') ? 'unshift' : 'push']({ to, key, wear, slot, gear, who }); // what is chosen is drawn first
  const work = () => {
    tick = 0; const t = performance.now();
    while (queue.length && performance.now() - t < 9) { const q = queue.shift(); if (!q.to.isConnected) continue; try { paint(q.to, done.get(q.key) || shoot(q)); } catch (e) { console.error('[picture]', e); } }
    if (queue.length) tick = requestAnimationFrame(work);
    else if (booth && done.size > 400) done.clear();
  };
  tick ||= requestAnimationFrame(work); return to;
}
