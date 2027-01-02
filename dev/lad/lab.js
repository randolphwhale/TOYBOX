// Lad animation lab: filmstrips of the hero in the real World (real controller, real materials and light), several views per
// moment. dev/lad/shoot.mjs drives it headless; dev/lad/scenes.mjs lists the scenes.
//   lab.film({ level, setup, keys:[[frames,'KeyW Space'],...], from, every, count, views, fake }) -> data URL (contact sheet)
//   clip: true returns one picture per moment instead (for a video).
//   `keys` plays real input at 60 Hz; `fake(p, i)` (source text) instead poses the model from a stand-in player, for states
//   that are hard to reach. Rows are views, columns are moments.
import * as THREE from 'three';
import { registry } from '../../src/registry.js';
import { kit } from '../../src/gfx/meshkit.js';
import { createEnvironment } from '../../src/gfx/environment.js';
import { Particles } from '../../src/gfx/particles.js';
import { World } from '../../src/play/World.js';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; document.body.appendChild(r.domElement);
const V = THREE.Vector3;
const P = (id, type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ id, type, pos, scale, props, rot: 0, yaw });
const FLAT = [P('p', 'start', [0, 0, 0]), P('g', 'block', [0, -1, 0], [250, 1, 250])];
// camera offsets around the hero, in the hero's own frame (+z ahead, +x his left)
const VIEWS = { side: [4.2, 0.6, 0], sideR: [-4.2, 0.6, 0], front: [0, 0.7, 4.2], back: [0, 0.9, -4.2], q: [2.7, 1.5, 3], qb: [-2.6, 1.9, -3], top: [0.01, 5, -0.6], game: [0, 3, -7], chase: [0, 2.2, -4.4], low: [2.6, -0.6, 3] };

async function film(o) {
  await registry.ensureAll?.();
  const W = o.w || 200, H = o.h || 230, views = o.views || ['side', 'q', 'back'], count = o.count || 8, every = o.every || 3;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), eye = new THREE.PerspectiveCamera(o.fov || 34, W / H, 0.05, 300);
  const env = createEnvironment(scene, r); env.setSky?.('day');
  const particles = new Particles(scene);
  const level = { version: 1, name: 'lab', settings: { killY: -40, ...(o.settings || {}) }, parts: (o.level || []).concat(o.noGround ? [] : FLAT) };
  if (o.start) level.parts.find((q) => q.type === 'start').pos = o.start;
  if (o.ext) level.ext = o.ext;
  if (o.who) level.parts.find((q) => q.type === 'start').props.who = o.who;
  const w = new World(level, { scene, renderer: r, camera: cam, dom: r.domElement, registry, kit, sfx: { play() {}, setListener() {} }, particles, hud: null, env, onExit() {} });
  const p = w.player, inp = w.input; w.input.bindings?.setScheme?.('km');
  window.w = w; window.p = p; inp.testPointerLock = true;
  const step = () => { w.update(1 / 60); particles.update(1 / 60); };
  for (let i = 0; i < 20; i++) step();
  if (o.setup) await new Function('w', 'p', 'THREE', 'step', 'return (async()=>{' + o.setup + '})()')(w, p, THREE, step);
  const fake = o.fake && new Function('p', 'i', 'dt', 'THREE', o.fake);
  const st = fake && Object.create(p, Object.fromEntries(['state', 'stateTime', 'vel', 'pos', 'yaw', 'grounded', 'poundPhase', 'climb', 'climbPhase', 'ledge', 'swimSub', 'waterSurface', 'mounted', 'iframes', 'dead', 'deadT', 'wallN'].map((k) => [k, { value: p[k], writable: true }])));
  if (st) { st.vel = new V(); st.pos = p.pos.clone(); st.stateTime = 0; st.iframes = 0; }
  const script = []; for (const [n, keys] of o.keys || []) for (let i = 0; i < n; i++) script.push(keys ? keys.split(' ') : []);
  let down = new Set(), f = 0;
  const frame = () => {
    if (st) { fake(st, f, 1 / 60, THREE); p.model.update(1 / 60, st); st.stateTime += 1 / 60; if (p.model.finishTrails) p.model.finishTrails(st); }
    else {
      const want = new Set(script[Math.min(f, script.length - 1)] || []);
      for (const k of down) if (!want.has(k)) k.startsWith('Mouse') ? inp.simulateMouse(+k[5], false) : inp.simulateKey(k, false);
      for (const k of want) if (!down.has(k)) k.startsWith('Mouse') ? inp.simulateMouse(+k[5], true) : inp.simulateKey(k, true);
      down = want;
      const k = p.mounted;
      if(f===70){k.kb.invulnT=0;if(!k.onHit({kind:'spin'}))throw Error('spin');}
      if(f===160){k.kb.invulnT=0;if(!k.onHit({kind:'explosion'}))throw Error('tumble');}
      if(f===220){k.kb.tumble=0;k.kb.hitKind=null;k.kb.hitT=0;k.kb.onTrick();k.heroTrick.dur=.72;}
      step();
    }
    f++;
  };
  const sheet = document.createElement('canvas'); sheet.width = W * (o.clip ? 1 : count); sheet.height = (H + 14) * views.length;
  const g = sheet.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, sheet.width, sheet.height); g.font = '11px sans-serif';
  r.setSize(W, H, false); r.setPixelRatio(1);
  const from = o.from ?? 0, log = [], clip = [];
  while (f < from) frame();
  for (let c = 0; c < count; c++) {
    if(f===264){p.dismount(true);step();} const q = st || p, s = q.scale || 1;
    const at = o.at ? new V(...o.at) : p.model.root.position.clone().add(new V(0, (o.eyeY ?? 0.95) * s, 0));
    const a = o.camYaw ?? p.model.root.rotation.y;
    env.update?.(1 / 60, p.pos);
    p.model.root.updateMatrixWorld(true); if(!o.old && !p.model.boots.every(b=>b.visible===(f===184||f===224||f===264)))throw Error("boot visibility "+f);
    views.forEach((v, j) => {
      const [x, y, z] = Array.isArray(v) ? v : VIEWS[v], d = (o.dist || 1) * s;
      eye.position.set(at.x + (x * Math.cos(a) + z * Math.sin(a)) * d, at.y + y * d, at.z + (-x * Math.sin(a) + z * Math.cos(a)) * d);
      eye.lookAt(at); eye.updateMatrixWorld();
      r.render(scene, eye);
      const pixels=()=>{const gl=r.getContext(),a=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
      const shown=pixels(), shoes=p.model.wearParts.shoes;
      for(const b of shoes)b.visible=false;
      r.render(scene,eye);const other=pixels();
      for(const b of shoes)b.visible=true;
      r.render(scene,eye);
      let n=0;for(let i=0;i<shown.length;i+=4)if(Math.abs(shown[i]-other[i])+Math.abs(shown[i+1]-other[i+1])+Math.abs(shown[i+2]-other[i+2])>18)n++;
      if(n)window.changes.push([f,v,n]);
      const X = o.clip ? 0 : c * W; g.drawImage(r.domElement, X, j * (H + 14) + 14);
      if (o.clip) return; g.fillStyle = '#fff'; g.fillText(`${v} f${f} ${q.state} ${(q.stateTime || 0).toFixed(2)}`, c * W + 4, j * (H + 14) + 11);
    });
    log.push([f, q.state, +(q.stateTime || 0).toFixed(3), ...q.pos.toArray().map((n) => +n.toFixed(2))]);
    if (o.clip) clip.push(sheet.toDataURL('image/jpeg', 0.92));
    for (let i = 0; i < every; i++) frame();
  }
  const probe = o.probe ? new Function('w', 'p', 'THREE', o.probe)(w, p, THREE) : null;
  inp.simulateBlur?.(); w.dispose?.(); env.dispose?.();
  return { url: sheet.toDataURL('image/jpeg', 0.9), log, probe, clip };
}
window.lab = { film, P };
document.title = 'ready';




