// Runs the scenes of scenes.mjs without a browser: real World, real keys, real model, no picture. each(p, f, scene) is called every frame.
import * as THREE from 'three';
import { engine, makeWorld } from '../qa/lib.mjs';
const FLAT = [{ id: 'lab-floor', type: 'block', pos: [0, -1, 0], scale: [120, 1, 120], props: {}, rot: 0, yaw: 0 }, { id: 'lab-start', type: 'start', pos: [0, 0, 0], scale: [1, 1, 1], props: {}, rot: 0, yaw: 0 }];
const POSED = ['state', 'stateTime', 'vel', 'pos', 'yaw', 'grounded', 'poundPhase', 'climb', 'climbPhase', 'ledge', 'swimSub', 'waterSurface', 'mounted', 'iframes', 'dead', 'deadT', 'wallN'];
export async function play(o, each, extra = 0) {
  const { registry } = await engine(); await registry.ensureAll();
  const w = await makeWorld({ version: 1, name: 'lab', settings: { killY: -40, ...(o.settings || {}) }, parts: (o.level || []).concat(o.who ? FLAT.map((q) => (q.type === 'start' ? { ...q, props: { who: o.who } } : q)) : FLAT) }), p = w.player, inp = w.input;
  inp.bindings?.setScheme?.('km'); inp.testPointerLock = true;
  const step = () => w.update(1 / 60); for (let i = 0; i < 20; i++) step();
  if (o.setup) await new Function('w', 'p', 'THREE', 'step', 'return (async()=>{' + o.setup + '})()')(w, p, THREE, step);
  const fake = o.fake && new Function('p', 'i', 'dt', 'THREE', o.fake), st = fake && Object.create(p, Object.fromEntries(POSED.map((k) => [k, { value: p[k], writable: true }])));
  if (st) { st.vel = new THREE.Vector3(); st.pos = p.pos.clone(); st.stateTime = 0; st.iframes = 0; }
  const script = (o.keys || []).flatMap(([n, keys]) => Array.from({ length: n }, () => (keys ? keys.split(' ') : []))), N = Math.max(script.length, (o.from || 0) + (o.count || 8) * (o.every || 3)) + extra;
  let down = new Set(); const press = (k, on) => (k.startsWith('Mouse') ? inp.simulateMouse(+k[5], on) : inp.simulateKey(k, on));
  for (let f = 0; f < N; f++) {
    if (st) { fake(st, f, 1 / 60, THREE); p.model.update(1 / 60, st); st.stateTime += 1 / 60; }
    else { const want = new Set(script[Math.min(f, script.length - 1)] || []); for (const k of down) if (!want.has(k)) press(k, false); for (const k of want) if (!down.has(k)) press(k, true); down = want; step(); }
    each(st || p, f, w);
  }
  w.dispose();
}
