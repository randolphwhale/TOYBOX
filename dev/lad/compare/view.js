// One hero in the real World, played through a scene of ../scenes.mjs frame by frame, seen by a camera that orbits the hero.
// The page around it (index.html) runs two of these, built from two versions of the game, and keeps them on the same frame and camera.
// Messages in: { load: { scene, who, wear } }, { frame: n }, { orbit: { az, el, dist } }. Out: { ready }, { at: n, state }, { orbit }.
import * as THREE from 'three';
import { registry } from '../../../src/registry.js';
import { kit } from '../../../src/gfx/meshkit.js';
import { createEnvironment } from '../../../src/gfx/environment.js';
import { Particles } from '../../../src/gfx/particles.js';
import { World } from '../../../src/play/World.js';

const r = new THREE.WebGLRenderer({ antialias: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true;
r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); document.body.appendChild(r.domElement);
const eye = new THREE.PerspectiveCamera(32, 1, 0.05, 300), V = THREE.Vector3;
const P = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, scale, props, rot: 0, yaw: 0 });
const POSED = ['state', 'stateTime', 'vel', 'pos', 'yaw', 'grounded', 'poundPhase', 'climb', 'climbPhase', 'ledge', 'swimSub', 'waterSurface', 'mounted', 'iframes', 'dead', 'deadT', 'wallN'];
let S = null, args = null, orbit = { az: 0.6, el: 0.2, dist: 4 }, busy = Promise.resolve();
const tell = (m) => parent.postMessage(m, '*');
// the browser may take a view's graphics away when it runs short: say so instead of standing still
addEventListener('webglcontextlost', (e) => tell({ error: 'the browser took this view\'s graphics away. Reload the page.' }), true);

async function load({ scene: o, who, wear }) {
  if (S) { try { S.w.input.simulateBlur?.(); S.w.dispose?.(); S.env.dispose?.(); } catch (e) { /* gone */ } }
  await registry.ensureAll?.();
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), env = createEnvironment(scene, r); env.setSky?.('day');
  const particles = new Particles(scene), start = P('p', 'start', [0, 0, 0], [1, 1, 1], { who });
  const level = { version: 1, name: 'compare', settings: { killY: -40, ...(o.settings || {}) }, parts: (o.level || []).concat(o.noGround ? [] : [start, P('g', 'block', [0, -1, 0], [60, 1, 60])]) };
  if (o.noGround) { const s = level.parts.find((q) => q.type === 'start'); if (s) s.props = { ...s.props, who }; }
  const w = new World(level, { scene, renderer: r, camera: cam, dom: r.domElement, registry, kit, sfx: { play() {}, setListener() {} }, particles, hud: null, env, onExit() {} });
  const p = w.player, inp = w.input; inp.bindings?.setScheme?.('km'); inp.testPointerLock = true;
  const step = () => { w.update(1 / 60); particles.update(1 / 60); };
  for (let i = 0; i < 20; i++) step();
  if (o.setup) await new Function('w', 'p', 'THREE', 'step', 'return (async()=>{' + o.setup + '})()')(w, p, THREE, step);
  if (wear) { p.model.setOutfit({ wear }); }
  const fake = o.fake && new Function('p', 'i', 'dt', 'THREE', o.fake);
  const st = fake && Object.create(p, Object.fromEntries(POSED.map((k) => [k, { value: p[k], writable: true }])));
  if (st) { st.vel = new V(); st.pos = p.pos.clone(); st.stateTime = 0; st.iframes = 0; }
  const script = []; for (const [n, keys] of o.keys || []) for (let i = 0; i < n; i++) script.push(keys ? keys.split(' ') : []);
  S = { w, p, env, particles, scene, step, fake, st, script, f: 0, down: new Set(), o, eyeY: 0.45 };
}
function frame() {
  const { w, p, st, fake, script } = S;
  if (st) { fake(st, S.f, 1 / 60, THREE); p.model.update(1 / 60, st); st.stateTime += 1 / 60; if (p.model.finishTrails) p.model.finishTrails(st); }
  else {
    const inp = w.input, want = new Set(script[Math.min(S.f, script.length - 1)] || []), press = (k, on) => (k.startsWith('Mouse') ? inp.simulateMouse(+k[5], on) : inp.simulateKey(k, on));
    for (const k of S.down) if (!want.has(k)) press(k, false); for (const k of want) if (!S.down.has(k)) press(k, true); S.down = want; S.step();
  }
  S.f++;
}
function draw() {
  if (!S) return; const c = r.domElement, W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
  r.setSize(W, H, false); eye.aspect = W / H; eye.updateProjectionMatrix();
  const q = S.st || S.p, s = q.scale || 1, root = S.p.model.root, at = root.position.clone().add(new V(0, S.eyeY * s, 0)), a = root.rotation.y + orbit.az, d = orbit.dist * s;
  eye.position.set(at.x + Math.sin(a) * Math.cos(orbit.el) * d, at.y + Math.sin(orbit.el) * d, at.z + Math.cos(a) * Math.cos(orbit.el) * d); eye.lookAt(at);
  S.env.update?.(1 / 60, S.p.pos); root.updateMatrixWorld(true); r.render(S.scene, eye);
}
async function goto(n, seq) {
  if (!S) return tell({ at: 0, state: 'not loaded', seq }); if (n < S.f) await load(args); // back in time: play it again from the start
  while (S.f < n) frame();
  draw(); const q = S.st || S.p; tell({ at: S.f, state: q.state, seq });
}
addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.orbit) { orbit = { ...m.orbit }; draw(); }
  if (m.load) busy = busy.then(async () => { args = m.load; await load(args); await goto(m.frame || 0, m.seq); }).catch((x) => tell({ error: String(x?.message || x) }));
  else if (m.frame != null) busy = busy.then(() => goto(m.frame, m.seq)).catch((x) => tell({ error: String(x?.message || x) }));
});
// turning the camera: drag; nearer or further: the wheel or a pinch
const c = r.domElement, pts = new Map(); let pinch = 0;
const moved = () => { draw(); tell({ orbit }); };
c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
c.addEventListener('pointerup', (e) => { pts.delete(e.pointerId); pinch = 0; });
c.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
c.addEventListener('pointermove', (e) => {
  const was = pts.get(e.pointerId); if (!was) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orbit.dist = Math.min(10, Math.max(1.2, orbit.dist * pinch / d)); pinch = d; moved(); return; }
  orbit.az -= (e.clientX - was[0]) * 0.01; orbit.el = Math.min(1.45, Math.max(-0.08, orbit.el + (e.clientY - was[1]) * 0.01)); moved();
});
c.addEventListener('wheel', (e) => { e.preventDefault(); orbit.dist = Math.min(10, Math.max(1.2, orbit.dist * Math.exp(e.deltaY * 0.001))); moved(); }, { passive: false });
new ResizeObserver(draw).observe(c);
tell({ ready: true });
