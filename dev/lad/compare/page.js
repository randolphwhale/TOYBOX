// The before-and-after page of the skirt fixes. One copy of the game runs a move of ../scenes.mjs once. Every frame, the same
// player state poses two models: the hero's model as it is now (left to the game, as in play) and as it was before the fixes
// (before:PlayerModel, see vite.config.mjs). Each frame of both is recorded, so playing, scrubbing and stepping back only put the
// recorded poses back: both sides always show the same moment. One camera, drawn twice, one view per side.
import * as THREE from 'three';
import { registry } from '../../../src/registry.js';
import { kit } from '../../../src/gfx/meshkit.js';
import { createEnvironment } from '../../../src/gfx/environment.js';
import { Particles } from '../../../src/gfx/particles.js';
import { World } from '../../../src/play/World.js';
import { PlayerModel as OldModel } from 'before:PlayerModel';

const WEAR = [
  ['lass', 'Lass, her own skirt', 'lass', null],
  ['lass-coat', 'Lass, long coat', 'lass', { top: ['longcoat'] }],
  ['lass-robe', 'Lass, robe', 'lass', { top: ['robe'] }],
  ['lad-coat', 'Lad, long coat', 'lad', { top: ['longcoat'] }],
  ['lad-robe', 'Lad, robe', 'lad', { top: ['robe'] }],
  ['lad-kilt', 'Lad, skirt (as a kilt)', 'lad', { bottom: ['skirt'] }],
];
const CAMS = [['Front', 0, 0.15, 6.5], ['Side', 1.57, 0.12, 6.5], ['Behind', 3.14, 0.2, 6.5], ['Low behind', 3.5, -0.05, 5], ['Close', 0.6, 0.15, 3.6], ['From above', 0.6, 1.1, 7]];
const POSED = ['state', 'stateTime', 'vel', 'pos', 'yaw', 'grounded', 'poundPhase', 'climb', 'climbPhase', 'ledge', 'swimSub', 'waterSurface', 'mounted', 'iframes', 'dead', 'deadT', 'wallN'];
const $ = (i) => document.getElementById(i), V = THREE.Vector3, DT = 1 / 60;
const P = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, scale, props, rot: 0, yaw: 0 });

const r = new THREE.WebGLRenderer({ antialias: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true;
r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); $('stage').prepend(r.domElement);
const eye = new THREE.PerspectiveCamera(32, 1, 0.05, 300);
let SC = [], shown = null, S = null, T = null, f = 0, playing = false, acc = 0, last = 0, orbit = { az: 0.6, el: 0.2, dist: 6.5 }, job = 0;
r.domElement.addEventListener('webglcontextlost', () => { fail('The browser took the page\'s graphics away. Reload the page.'); }, false);

function fail(x) { $('err').textContent = String(x?.message || x); $('wait').hidden = true; setPlay(false); console.error(x); }
function drop() {
  if (!S) return;
  try { S.w.input.simulateBlur?.(); S.old.root.removeFromParent(); S.old.shadow?.removeFromParent(); S.old.dispose?.(); S.w.dispose?.(); S.env.dispose?.(); } catch (e) { /* gone */ }
  S = null; T = null;
}

// one run of the move, both models posed from it, every frame from the move's start to its end recorded
async function load() {
  const my = ++job, s = SC.find((x) => x.id === $('pose').value), [, , who, wear] = WEAR.find((x) => x[0] === $('wear').value);
  if (s.id !== shown && s.cam) { const [az, el, dist] = s.cam; orbit = { az, el, dist }; } // a move that would hide her from the usual camera starts with its own
  shown = s.id;
  setPlay(false); drop(); $('err').textContent = ''; $('wait').hidden = false; $('wait').textContent = 'Getting the move ready…';
  await new Promise((ok) => setTimeout(ok, 30));
  await registry.ensureAll?.();
  const o = s.scene, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), env = createEnvironment(scene, r); env.setSky?.('day');
  const particles = new Particles(scene), start = P('p', 'start', [0, 0, 0], [1, 1, 1], { who });
  const level = { version: 1, name: 'compare', settings: { killY: -40, ...(o.settings || {}), noBatch: true }, parts: (o.level || []).concat(o.noGround ? [] : [start, P('g', 'block', [0, -1, 0], [60, 1, 60])]) };
  if (o.noGround) { const q = level.parts.find((x) => x.type === 'start'); if (q) q.props = { ...q.props, who }; }
  const w = new World(level, { scene, renderer: r, camera: cam, dom: r.domElement, registry, kit, sfx: { play() {}, setListener() {} }, particles, hud: null, env, onExit() {} });
  const p = w.player, inp = w.input, now = p.model; inp.bindings?.setScheme?.('km'); inp.testPointerLock = true;
  const old = new OldModel(now.kit, now.ctx, now.who); now.root.parent.add(old.root); if (old.shadow) now.shadow.parent.add(old.shadow);
  if (now.trail) now.trail.visible = false;
  // what the game tells the model besides update (a landing's squash, a change of move, ...) the old model hears too
  for (const k of ['onState', 'squash', 'drawPose', 'blockPose', 'setOpacity', 'finishTrails']) {
    const mine = now[k]; if (typeof mine !== 'function' || typeof old[k] !== 'function') continue;
    now[k] = function (...a) { const v = mine.apply(this, a); old[k](...a); return v; };
  }
  const look = () => { old._layers = { ...now._layers }; old._suitId = now._suitId; old._applyLook(); old.setPowerups?.([...now.powerups]); };
  let pose = p; // what poses the old model: the player, or the scene's stand-in for it
  // and what it is told by setting a field (how to sit on a ride, how to carry, ...)
  const FIELDS = ['riderPose', 'carryMode', 'suitState', 'direct', 'aimOn', 'drawOn', 'blockOn', 'castT', 'kickT', 'throwT', 'strokeT'];
  const oldUpdate = (q) => { for (const k of FIELDS) { const v = now[k]; if (v === null || typeof v !== 'object') old[k] = v; } old.update(DT, q); };
  const step = () => { w.update(DT); particles.update(DT); oldUpdate(pose); };
  S = { w, p, old, now, env, particles, scene };
  look(); for (let i = 0; i < 20; i++) step();
  if (o.setup) await new Function('w', 'p', 'THREE', 'step', 'return (async()=>{' + o.setup + '})()')(w, p, THREE, step);
  if (wear) now.setOutfit({ wear });
  look();
  const fake = o.fake && new Function('p', 'i', 'dt', 'THREE', o.fake);
  const st = fake && Object.create(p, Object.fromEntries(POSED.map((k) => [k, { value: p[k], writable: true }])));
  if (st) { st.vel = new V(); st.pos = p.pos.clone(); st.stateTime = 0; st.iframes = 0; pose = st; }
  const script = []; for (const [n, keys] of o.keys || []) for (let i = 0; i < n; i++) script.push(keys ? keys.split(' ') : []);
  let down = new Set();
  const frame = (n) => {
    if (st) { fake(st, n, DT, THREE); now.update(DT, st); oldUpdate(st); st.stateTime += DT; now.finishTrails?.(st); return; }
    const want = new Set(script[Math.min(n, script.length - 1)] || []), press = (k, on) => (k.startsWith('Mouse') ? inp.simulateMouse(+k[5], on) : inp.simulateKey(k, on));
    for (const k of down) if (!want.has(k)) press(k, false); for (const k of want) if (!down.has(k)) press(k, true); down = want; step();
  };
  const tape = new Tape([now.root, now.shadow, old.root, old.shadow].filter(Boolean)), q = st || p;
  for (let n = 0; n < s.end; n++) {
    if (n >= s.start) tape.take(n, now.root, q.state);
    frame(n);
    if (n % 20 === 19) { $('wait').textContent = `Getting the move ready… ${Math.round((100 * n) / s.end)}%`; await new Promise((ok) => setTimeout(ok, 0)); if (my !== job) return; }
  }
  tape.take(s.end, now.root, q.state);
  for (const m of [now, old]) m.root.traverse((x) => { x.frustumCulled = false; });
  T = tape; S.s = s; f = Math.min(Math.max(f, s.start), s.end); if (f < s.start || f > s.end) f = s.start;
  $('f').min = s.start; $('f').max = s.end; $('wait').hidden = true; show(); save();
}

// every node's place and every changed vertex list of both models, frame by frame
class Tape {
  constructor(roots) {
    this.roots = roots; this.frames = new Map(); this.bufs = new Map(); // attribute -> { base, ver, hist: [[frame, copy]], on }
    for (const x of roots) x.traverse((m) => { for (const a of Object.values(m.geometry?.attributes || {})) if (!this.bufs.has(a)) this.bufs.set(a, { base: a.array.slice(), ver: a.version, hist: [], on: -1 }); });
  }
  take(n, root, state) {
    const nodes = []; this.roots.forEach((x) => x.traverse((m) => nodes.push(m)));
    const v = new Float32Array(nodes.length * 11);
    nodes.forEach((m, i) => { m.position.toArray(v, i * 11); m.quaternion.toArray(v, i * 11 + 3); m.scale.toArray(v, i * 11 + 7); v[i * 11 + 10] = m.visible ? 1 : 0; });
    for (const x of this.roots) x.traverse((m) => { for (const a of Object.values(m.geometry?.attributes || {})) {
      let b = this.bufs.get(a); if (!b) this.bufs.set(a, (b = { base: a.array.slice(), ver: a.version, hist: [], on: -1 }));
      else if (a.version !== b.ver) { b.ver = a.version; b.hist.push([n, a.array.slice()]); }
    } });
    this.frames.set(n, { nodes, v, at: root.position.clone(), yaw: root.rotation.y, state });
  }
  put(n) {
    const F = this.frames.get(n); if (!F) return null;
    F.nodes.forEach((m, i) => { m.position.fromArray(F.v, i * 11); m.quaternion.fromArray(F.v, i * 11 + 3); m.scale.fromArray(F.v, i * 11 + 7); m.visible = F.v[i * 11 + 10] > 0; });
    for (const [a, b] of this.bufs) {
      if (!b.hist.length) continue;
      let k = -1; for (let j = 0; j < b.hist.length && b.hist[j][0] <= n; j++) k = j;
      if (k === b.on) continue; b.on = k; a.array.set(k < 0 ? b.base : b.hist[k][1]); a.needsUpdate = true;
    }
    return F;
  }
}

// one camera, drawn twice: before on the left (or on top on a narrow screen), after on the right
function draw() {
  if (!S || !T) return; const F = T.put(f); if (!F) return;
  const c = r.domElement, W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
  r.setSize(W, H, false); const tall = W < 700, w = tall ? W : W / 2, h = tall ? H / 2 : H;
  eye.aspect = w / h; eye.updateProjectionMatrix();
  const at = F.at.clone().add(new V(0, orbit.y ?? 0.7, 0)), a = F.yaw + orbit.az, d = orbit.dist;
  eye.position.set(at.x + Math.sin(a) * Math.cos(orbit.el) * d, at.y + Math.sin(orbit.el) * d, at.z + Math.cos(a) * Math.cos(orbit.el) * d); eye.lookAt(at);
  S.env.update?.(0.0001, S.p.pos);
  const shows = [S.old, S.now], seen = shows.map((m) => [m.root.visible, m.shadow?.visible]);
  r.setScissorTest(true);
  shows.forEach((m, i) => {
    shows.forEach((o, j) => { o.root.visible = i === j && seen[j][0]; if (o.shadow) o.shadow.visible = i === j && seen[j][1]; });
    const x = tall ? 0 : i * w, y = tall ? (1 - i) * h : 0; r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.render(S.scene, eye);
  });
  r.setScissorTest(false); shows.forEach((o, j) => { o.root.visible = seen[j][0]; if (o.shadow) o.shadow.visible = seen[j][1]; });
  $('tags').classList.toggle('tall', tall);
  $('at').textContent = `Frame ${f - S.s.start + 1} of ${S.s.end - S.s.start + 1}, ${F.state}`;
}
function show() { $('f').value = f; draw(); }

function setPlay(on) { playing = on && !!T; $('play').textContent = playing ? '❚❚ Pause' : '▶ Play'; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); acc = 0; last = performance.now(); }
function loop(t) {
  requestAnimationFrame(loop);
  if (!playing || !T) { last = t; return; }
  acc += ((t - last) / 1000) * 60 * +$('speed').value; last = t;
  if (acc < 1) return; const n = Math.floor(acc); acc -= n;
  f += n; if (f > S.s.end) f = S.s.start + ((f - S.s.start) % (S.s.end - S.s.start + 1)); show();
}
requestAnimationFrame(loop);
function to(n) { if (!T) return; setPlay(false); f = Math.min(S.s.end, Math.max(S.s.start, n)); show(); save(); }
function save() { try { window.claude?.hot?.snapshot?.(() => ({ pose: $('pose').value, wear: $('wear').value, f, orbit })); } catch (e) { /* no snapshot */ } }

$('wear').innerHTML = WEAR.map(([id, l]) => `<option value="${id}">${l}</option>`).join('');
$('cams').innerHTML = CAMS.map(([l], i) => `<button data-i="${i}">${l}</button>`).join('');
$('play').onclick = () => setPlay(!playing);
$('back').onclick = () => to(f - 1);
$('next').onclick = () => to(f + 1);
$('f').oninput = () => to(+$('f').value);
$('pose').onchange = () => { f = -1; load().catch(fail); };
$('wear').onchange = () => { load().catch(fail); };
$('cams').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const [, az, el, dist] = CAMS[+b.dataset.i]; orbit = { az, el, dist }; draw(); save(); };
addEventListener('keydown', (e) => { if (e.target.tagName === 'SELECT' || !T) return; if (e.key === ' ') { e.preventDefault(); setPlay(!playing); } if (e.key === 'ArrowLeft') to(f - 1); if (e.key === 'ArrowRight') to(f + 1); });

// turning the camera: drag; nearer or further: the wheel or a pinch
const c = r.domElement, pts = new Map(); let pinch = 0;
c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
c.addEventListener('pointerup', (e) => { pts.delete(e.pointerId); pinch = 0; save(); });
c.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
c.addEventListener('pointermove', (e) => {
  const was = pts.get(e.pointerId); if (!was) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orbit.dist = Math.min(16, Math.max(2, orbit.dist * pinch / d)); pinch = d; draw(); return; }
  orbit.az -= (e.clientX - was[0]) * 0.01; orbit.el = Math.min(1.45, Math.max(-0.08, orbit.el + (e.clientY - was[1]) * 0.01)); draw();
});
c.addEventListener('wheel', (e) => { e.preventDefault(); orbit.dist = Math.min(16, Math.max(2, orbit.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
new ResizeObserver(draw).observe(c);

const begin = (d) => fetch('scenes.json').then((x) => x.json()).then((list) => {
  SC = list; $('pose').innerHTML = SC.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
  if (d?.pose && SC.some((s) => s.id === d.pose)) $('pose').value = d.pose; if (d?.wear) $('wear').value = d.wear; f = d?.f ?? -1; if (d?.orbit) orbit = d.orbit;
  return load();
}).catch(fail);
window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data ?? {});
window.__orbit = (o) => { orbit = { ...o }; draw(); };
window.__S = () => S && { ...S, tape: T, eye };
window.__cmp = () => ({ f, playing, ready: !!T, start: S?.s?.start, end: S?.s?.end, state: T?.frames.get(f)?.state, err: $('err').textContent });
