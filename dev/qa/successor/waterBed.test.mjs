// What the water's picture of the land says where land only touches it: water on a ceiling (for whoever falls up), on the ground, and free in the air.
// And the view under water is on whenever the camera that takes the picture is in water, whichever way is down for Lad.
//   node dev/qa/successor/waterBed.test.mjs
import { bedMap, solidsAround } from '../../../src/water/bed.js';
const box = (x0, x1, y0, y1, z0, z1) => ({ enabled: true, minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, toLocal: (x, z, o) => { o[0] = x; o[1] = z; return o; }, topLocal: () => y1, bottomLocal: () => y0,
  closestLocal: (x, z, o) => { o[0] = Math.max(x0, Math.min(x1, x)); o[1] = Math.max(z0, Math.min(z1, z)); return Math.hypot(o[0] - x, o[1] - z); } });
let bad = 0; const mid = (solids) => { const at = { x0: 0, z0: 0, w: 10, d: 10, top: 14, low: 9.45 }, m = bedMap({ ...at, bottom: 9.5, inside: (x, z) => x > 0 && x < 10 && z > 0 && z < 10, solids: solidsAround(solids, at) }), k = ((m.nz >> 1) * m.nx + (m.nx >> 1)) * 4; return [...m.data.slice(k, k + 4)]; };
const ok = (good, name, got) => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, got.map((v) => v.toFixed(2)).join()); };
let v = mid([]); ok(v[3] === 0 && v[0] > 0, 'free in the air: nothing hidden', v);
v = mid([box(-5, 15, 7, 9.5, -5, 15)]); ok(v[3] === 1 && v[0] > 0, 'on the ground: its underside is hidden', v);
for (const y of [14, 13.9999, 14.0001]) { v = mid([box(-5, 15, y, 16, -5, 15)]); ok(v[3] === -1 && v[0] > 0, `on a ceiling at ${y}: its top is hidden, its underside is not`, v); }
const { engine, makeWorld, stubInput, setInput } = await import('../lib.mjs'), { registry } = await engine(); await registry.ensureAll();
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 }), SEA = part('s', 'water_ocean', [0, -3.4, 40]);
for (const [name, parts, at] of [['in the sea, upright', [], [40, -9, 0]], ['in the sea under a planet, upside down', [part('p', 'gravity_planetoid', [0, 0, 0], { reach: 16, enemies: 0 }, [0.75, 0.75, 0.75])], [0, -7, -6]]]) {
  const w = await makeWorld({ name: 'u', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', at), SEA, ...parts] }, { noBatch: true }), p = w.player, I = stubInput(), c = w.camera.camera; setInput(w, I); p.invincible = true; p.pos.set(...at); let in_ = 0, wrong = 0, n = 0;
  for (let i = 0; i < 90; i++) { w.update(1 / 60); if (i < 30) continue; let on = 0; w.deps.scene.traverse((m) => { if (m.name === 'underWater') on = m.material.uniforms.uShown.value; }); const wet = c.position.y < -3.5; n++; if (wet) in_++; if (Math.abs(c.position.y + 3.4) > 0.7 && !!on !== wet) wrong++; }
  ok(in_ > n / 2 && !wrong && (!parts.length || !!p.gravityFrame), `${name}: it looks under water`, [n, in_, wrong]); w.dispose?.(); }
console.log(bad ? `${bad} problems` : 'all ok'); process.exit(bad ? 1 : 0);
