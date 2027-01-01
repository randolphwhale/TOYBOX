// Every piece that is drawn as a line and can lie on the land (def.drawn, src/terrain/laid.js), by itself, without naming it here. In each of its
// looks: it stands on flat land, over a hill, on a log and right round a small and a large planetoid; what is solid goes with it; it fits itself
// again when the land under it goes; and its settings are the shared ones, so that it is drawn, bent and set free like the others.
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props }), flat = part('g', 'terrain_block', [0, -2, 0], {}, [30, 2, 30]), across = [[-24, 0, 1], [0, 0, 0.5], [24, 0, 1]];
const ring = (r) => Array.from({ length: 10 }, (_, i) => { const t = i / 10 * Math.PI * 2; return [Math.sin(t) * r, r + Math.cos(t) * r, 0]; });
const lands = {
  flat: { land: [], from: [0, 0.1, 9], top: 0 }, hill: { land: [part('l', 'land_hill', [0, -0.1, 0], {}, [2.5, 1.5, 2.5])], from: [0, 0.1, 24], top: 4.4 }, log: { land: [part('l', 'land_log', [0, 0, 0], {}, [2, 2, 2])], from: [0, 0.1, 24], top: 5.9 },
  'small planetoid': { land: [part('l', 'gravity_planetoid', [0, 30, 0], {}, [0.4, 0.4, 0.4])], r: 3.2 }, 'large planetoid': { land: [part('l', 'gravity_planetoid', [0, 30, 0], {}, [5, 5, 5])], r: 40 },
};
const box = (o) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return [b.min.toArray(), b.max.toArray()]; }, show = (v) => JSON.stringify(v.map((x) => x.map((y) => +y.toFixed(1))));
const defs = registry.allDefs().filter((d) => d.drawn && !d.hidden); check('there is one at least', defs.length > 0);
for (const def of defs) {
  const p0 = def.props, looks = (def.appearanceOptions || [])[0]; check(`${def.id}: the shared settings`, ['pts', 'nodes', 'closed', 'lay'].every((k) => p0[k]) && p0.lay.options.map((o) => o.value).join() === 'carpet,free', Object.keys(p0).join());
  for (const [value] of looks?.options || [[null]]) for (const [name, L] of Object.entries(lands)) {
    const what = `${def.id}${value ? ', ' + value : ''}, ${name}`, look = value ? { [looks.key]: value } : {}, own = part('f', def.id, [0, L.r ? 30 : 0, 0], { ...look, lay: 'carpet', pts: L.r ? ring(L.r) : across, closed: !!L.r });
    const w = await makeWorld({ version: 1, settings: {}, parts: [part('s', 'start', L.r ? [0, 0.1, 9] : L.from), flat, ...L.land, own] }); setInput(w, stubInput()); for (let i = 0; i < 5; i++) w.update(1 / 60); const e = w.entities.find((x) => x.part?.id === 'f'), [a, b] = box(e.object3D);
    let sound = true; e.object3D.traverse((m) => { if (m.isMesh) for (const k of ['position', 'normal']) if (!m.geometry.attributes[k].array.every(Number.isFinite)) sound = false; }); check(`${what}: every number is one`, sound);
    if (L.r) check(`${what}: it goes right round`, a[1] < 30 - 0.05 && b[1] > 30 + 2 * L.r + 0.05 && a[0] < -L.r - 0.05 && b[0] > L.r + 0.05, show([a, b])); else check(`${what}: it goes up over the land and down again`, b[1] > L.top && b[1] < L.top + 4 && a[1] < 0.2 && a[1] > -0.7, show([a, b]));
    const solid = (e.colliders || []).filter((c) => c.flags?.solid); if (def.drawn.solids && solid.length) { const lo = Math.min(...solid.map((c) => c.minY)), hi = Math.max(...solid.map((c) => c.maxY)); check(`${what}: what is solid goes with it`, Math.abs(lo - a[1]) < 0.6 && Math.abs(hi - b[1]) < 0.6, [lo, hi, a[1], b[1]].map((v) => v.toFixed(2))); }
    if (name === 'hill') { const l = w.entities.find((x) => x.part?.id === 'l'); (w.ctx.despawn || w.remove || w.removeEntity).call(w.ctx.despawn ? w.ctx : w, l); for (let i = 0; i < 5; i++) w.update(1 / 60); const [, c] = box(e.object3D); check(`${what}: it settles when the hill goes`, c[1] < b[1] - 3, c[1].toFixed(2)); }
  }
}
console.log(`${n - bad} of ${n} ok (${defs.map((d) => d.id).join(', ')})`); process.exit(bad ? 1 : 0);
