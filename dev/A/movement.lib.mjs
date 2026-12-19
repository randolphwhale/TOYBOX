// V1-03 shared headless harness for movement tests / replay metrics (real World + PlayerController + registry parts).
// import { mkWorld, P, flat } from './movement.lib.mjs'
// mkWorld(parts, start, yaw, {dt, fixed}) -> { w, p, inp, run(frames, fn(f, p, inp)), frame }   (camera yaw held = start yaw)
// Inputs are edge-cleared by World each frame (inp.clearEdges); press(k) / release(k) set edges.
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
export { registry, THREE };

let pid = 0;
export const P = (type, pos, o = {}) => ({ id: 'p' + pid++, type, pos, rot: 0, yaw: o.yaw ?? 0, scale: o.scale ?? [1, 1, 1], props: o.props ?? {} });
export const flat = (n = 40) => [P('block', [0, -1, 0], { scale: [n, 1, n] })];
const btn = () => ({ pressed: false, held: false, released: false });
const KEYS = ['jump', 'crouch', 'action', 'respawn', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe'];
export function mkInput() {
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, usingGamepad: false, usingTouch: false };
  for (const k of KEYS) i[k] = btn();
  i.poll = () => {}; i.dispose = () => {};
  i.clearEdges = () => { for (const k of KEYS) { i[k].pressed = false; i[k].released = false; } i.moveTap.x = 0; i.moveTap.z = 0; };
  i.press = (k) => { i[k].pressed = true; i[k].held = true; };
  i.release = (k) => { if (i[k].held) i[k].released = true; i[k].held = false; };
  return i;
}
export const quiet = (fn) => { const oe = console.error, ow = console.warn, ol = console.log; const errs = []; console.error = (...a) => errs.push(a.map(String).join(' ')); console.warn = () => {}; console.log = () => {}; try { return [fn(), errs]; } finally { console.error = oe; console.warn = ow; console.log = ol; } };
export function mkWorld(parts, start = [0, 0.05, 0], yaw = 0, o = {}) {
  const level = { version: 1, name: o.name || 'mv', settings: { killY: -40, ...(o.settings || {}) }, parts: [P('start', start, { yaw }), ...parts] };
  if (o.ext) level.ext = o.ext;
  const [w, errs] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {} , setListener() {} }, particles: { burst() {} }, fixedStep: !!o.fixed }));
  if (errs.length && !o.silent) console.log('    construct errors:', errs.slice(0, 3).join(' | ').slice(0, 300));
  const inp = mkInput(); w.input = inp; w.ctx.input = inp;
  const p = w.player; p.yaw = yaw;
  const dt = o.dt || 1 / 60;
  const s = { w, p, inp, frame: 0, camYaw: yaw, errs: [] };
  s.run = (frames, fn) => {
    for (let f = 0; f < frames; f++) {
      fn?.(f, p, inp); w.camera.yaw = s.camYaw;
      const [, e] = quiet(() => w.update(dt));
      if (e.length) s.errs.push(...e);
      s.frame++;
    }
  };
  s.settle = (n = 20) => s.run(n);
  return s;
}
export const f2 = (v) => (+v).toFixed(2);
// deterministic PRNG for bots
export function lcg(seed = 1) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
