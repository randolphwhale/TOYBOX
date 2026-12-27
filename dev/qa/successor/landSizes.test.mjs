// Bent land (arch, tunnel, half-pipe, loop) and the Cone Hill at any size, from tiny to as large as a valley. Its thickness is a measure of
// its own, which width, height and depth leave alone. Its grass hangs over the edge by the same few decimetres on every size, no earth
// comes through the grass, and it is solid where it is drawn.
//   node dev/qa/successor/landSizes.test.mjs
import { engine, makeWorld } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { planetShape, shapeGap } = await import('../../../src/play/planetShapes.js'), { LIP, bentShape } = await import('../../../src/play/bends.js'), { LevelStore, setRegistryForValidation } = await import('../../../src/core/LevelStore.js');
const V = THREE.Vector3; let bad = 0; const check = (name, ok, note = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const SIZES = [[1, 1, 1], [.25, .25, .25], [5, 6, 6], [5, 6, .5], [12, 12, 12], [1, 1, .25], [2, 1, 8]], KINDS = ['land_arch', 'land_tunnel', 'land_half_pipe', 'land_loop'];
const real = (def, k) => def.size.map((v, i) => v * k[i]);

for (const type of KINDS) {
  const def = registry.getDef(type), name = def.label;
  // ---- the thickness is what it says, and stays when the piece is made larger
  const off = SIZES.filter((k) => k[0] >= 1).map((k) => { const s = def.scaleFit?.(k) || k; return planetShape(def.planetKind, real(def, s), { thick: 1 }).thick; }).filter((t) => Math.abs(t - 1) > 1e-6);
  check(`${name}: 1 m thick at every size`, !off.length, off.join());
  // ---- a level from before thickness was a setting looks as it did, and is not changed by resizing afterwards
  setRegistryForValidation(registry); const old = LevelStore.validate({ parts: [part('a', type, [0, 0, 0], {}, [3, 3, 3])] }).level.parts[0];
  check(`${name}: an older one keeps the thickness it had`, Math.abs(old.props.thickness - bentShape(def.planetKind, real(def, [3, 3, 3])).thick) < .006, `${old.props.thickness} m`);
  for (const k0 of SIZES) for (const thickness of [0, 1, 6]) for (const planet of [false, true]) {
    const k = def.scaleTies ? [k0[0], k0[0], k0[2]] : def.scaleFit?.(k0) || k0, size = real(def, k), p = part('t', type, [0, 0, 0], { planet, ...thickness ? { thickness } : {} }, k), S = planetShape(def.planetKind, size, { planet, thick: thickness });
    const w = await makeWorld({ name: 'sizes', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 900, 0]), p] }, { noBatch: true }), e = w.entities.find((x) => x.part?.id === 't'), root = e.object3D; root.updateMatrixWorld(true);
    let sunk = 0, low = 0, proud = 0, tris = 0; const at = new V(), c = new V(), up = new V(), v = [new V(), new V(), new V()];
    root.traverse((m) => {
      const P = m.geometry?.attributes.position, C = m.geometry?.attributes.color; if (!m.isMesh || m.isInstancedMesh || m.name === 'grass-blades' || !m.geometry.index || !C) return;
      const I = m.geometry.index.array, turf = [].concat(m.material)[0] === grassOf(root); tris += I.length / 3;
      for (let i = 0; i < I.length; i += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, I[i + j]).applyMatrix4(m.matrixWorld);
        at.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3); const g = shapeGap(S, at), dark = Math.min(C.getX(I[i]), C.getX(I[i + 1]), C.getX(I[i + 2]));
        if (!turf) { proud = Math.max(proud, g); continue; }
        if (dark > .97) sunk = Math.max(sunk, -g);
        if (dark < .9) { S.core(at, c); const n = at.clone().sub(c).normalize().dot(S.strip.up(up)); low = Math.max(low, Math.acos(Math.min(1, Math.abs(n))) * S.r); }
      }
    });
    const deep = Math.max(.05, Math.min(.16, S.r * .16));
    // ---- solid where it is drawn
    let gap = 0, seen = 0; for (let i = 0; i < 300; i++) { const a = i * 2.39996, q = Math.sqrt((i + .5) / 300) * .97, x = Math.cos(a) * q * size[0] / 2, z = Math.sin(a) * q * size[2] / 2;
      let y = -1; for (const col of e.colliders) if (col.contains(x, z) && col.worldTop(x, z) - col.worldBottom(x, z) > .01) y = Math.max(y, col.worldTop(x, z)); if (y > 0) { gap = Math.max(gap, Math.abs(shapeGap(S, at.set(x, y, z)))); seen++; } }
    const ok = sunk < deep * .75 && proud < (planet ? 0 : .02) + 1e-3 && low < LIP && gap < .25 && seen > 20 && tris < 230000; if (!ok) bad++;
    if (!ok || thickness === 6 && !planet) console.log(ok ? '  ok  ' : '  FAIL', `${name} ${size.map((x) => +x.toFixed(1)).join(' x ')}, ${S.thick.toFixed(1)} m thick${planet ? ', planet' : ''}:`, `grass at most ${(sunk * 100).toFixed(1)} of ${(deep * 100).toFixed(0)} cm low, earth ${(proud * 100).toFixed(1)} cm proud, lip ${low.toFixed(2)} m down, solid within ${gap.toFixed(2)} m, ${Math.round(tris / 1000)}k triangles`);
    w.dispose?.();
  }
}
// The turf is the part of the model with the most upward reach: the first mesh that bentLand (gfx/bentLand.js) adds, before the earth
function grassOf(root) { let mat = null; root.traverse((m) => { if (!mat && m.isMesh && !m.isInstancedMesh && m.geometry.index && m.geometry.attributes.color) mat = [].concat(m.material)[0]; }); return mat; }
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
