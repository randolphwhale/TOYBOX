// Overlapping pieces are drawn a little further back so that they never flicker (src/gfx/depthOrder.js). However far away and however flat
// they are seen, that stays a small share of the distance: once it had no end, and trees far off stood in the air over ground that was not drawn.
import * as THREE from 'three';
import { installDepthOrder, SINK } from '../../../src/gfx/depthOrder.js';
let bad = 0, n = 0; const ok = (c, s) => { n++; if (!c) { bad++; console.log('FAIL', s); } };
const addr = {}, sent = [], offsets = [], program = { getUniforms: () => ({ map: { projectionMatrix: { addr } } }) };
const r = { getContext: () => ({ uniformMatrix4fv: (a, t, m) => sent.push([...m]) }), state: { setMaterial() {}, setPolygonOffset: (...a) => offsets.push(a) }, properties: { get: () => ({ currentProgram: program }) }, renderBufferDirect(c, s, g, m) { r.state.setMaterial(m, false); } };
installDepthOrder(r); const cam = new THREE.PerspectiveCamera(60, 1.7, 0.1, 600), mat = new THREE.MeshLambertMaterial(); cam.updateProjectionMatrix();
const draw = (sink, c = cam, m = mat) => { const o = new THREE.Object3D(); if (sink) o.userData.tbSink = sink; sent.length = 0; r.renderBufferDirect(c, null, null, m, o, null); return sent[0]; };
const depth = (e, d) => (e[10] * -d + e[14]) / d, place = (e, d) => { let a = d, b = d * 2; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (depth(cam.projectionMatrix.elements, m) < depth(e, d)) a = m; else b = m; } return a - d; }; // how much further off it seems
ok(!draw(0), 'a piece that overlaps nothing is drawn as it is');
for (const d of [2, 20, 160, 400]) { let was = 0; for (let s = 1; s <= SINK.max; s++) { const far = place(draw(s), d); ok(far > was, `slot ${s} lies behind slot ${s - 1} at ${d} m`); ok(far < d * 0.0065, `slot ${s} at ${d} m is only ${far.toFixed(3)} m back`); was = far; } }
draw(3); const back = draw(0); ok(back && back.every((v, i) => Math.abs(v - Math.fround(cam.projectionMatrix.elements[i])) < 1e-6), 'the next piece with the same paint is drawn in its own place'); ok(!draw(0), 'and is put right only once');
draw(3); ok(!!draw(3, cam, Object.assign(new THREE.MeshLambertMaterial(), { depthTest: false })), 'also one that ignores depth'); const flat = new THREE.OrthographicCamera(); draw(2, flat); ok(offsets.length === 1, 'a flat view keeps its even offset');
console.log(`${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
