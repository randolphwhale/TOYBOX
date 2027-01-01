// The Fence at very large sizes: long, tall, over large hills and round large planetoids. Nothing gets through it, on foot or in a kart at full
// speed; nobody is thrown about or stuck beside it; and what is solid stays a small number of long bodies.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { LOOKS } = await import('../../../src/successor/models/pieces/garden_fence.js'), part = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } }, line = (m) => [[-m, 0, 0], [m, 0, 0]], level = (parts, settings = {}) => ({ version: 1, settings, parts });
const flat = part('g', 'terrain_block', [0, -2, 0], {}, [60, 2, 60]), big = { height: 40 };
const fence = (look, lay, o = {}, yaw = 0, scale) => part('f', 'garden_fence', [0, 0, 0], { look, lay, pts: line(120), ...big, ...o }, scale, yaw), hill = part('h', 'land_hill', [0, -0.1, 0], {}, [8, 5, 8]);

const lands = { flat: [flat], hill: [flat, hill] };
// ---- a kart at full speed, straight on and at a slant (after about 7 s against a wall the game itself puts a kart back)
for (const look of LOOKS) for (const [land, parts] of Object.entries(lands)) for (const [yaw, slant] of [[0, 0], [30, 0.5]]) {
  const f = fence(look, land === 'flat' ? 'free' : 'carpet', {}, yaw), a = yaw * Math.PI / 180, nx = Math.sin(a), nz = Math.cos(a), tx = nz, tz = -nx, at = (d, s) => [nx * d + tx * s, 0, nz * d + tz * s], z0 = 62, w = await makeWorld(level([part('s', 'start', [at(z0, 60)[0] + 3, 0, at(z0, 60)[2]]), ...parts, f, part('k', 'ladmobile', at(z0, 60), {}, [1, 1, 1], yaw + 180)], { kartDrive: 'new' }));
  const I = stubInput(); setInput(w, I); const e = w.entities.find((x) => x.isKart), k = e.kb; w.update(1 / 60); w.player.mount(e); w.update(1 / 60); let least = 99, high = -9, when = 0; I.move.z = 1;
  for (let i = 0; i < 60 * 6; i++) { I.move.x = slant && i < 25 ? slant : 0; w.update(1 / 60); least = Math.min(least, e.pos.x * nx + e.pos.z * nz); if (e.pos.y > high) { high = e.pos.y; when = i; } }
  check(`${look}, ${land}, turned ${yaw}: a kart at full speed stays on its side`, least > 0 && least < 30, [least.toFixed(2), k.speed.toFixed(1)]); check(`${look}, ${land}, turned ${yaw}: and on the ground`, high < (land === 'flat' ? 1.2 : 18), [high.toFixed(1), when, e.pos.toArray().map((v) => v.toFixed(1))].join(' '));
}
// ---- on foot: pushed hard into it at a corner of its hillside, and dropped onto its top
for (const look of LOOKS) {
  const w = await makeWorld(level([part('s', 'start', [20, 14.5, 4]), flat, hill, fence(look, 'carpet')])), p = w.player; setInput(w, stubInput()); for (let i = 0; i < 60; i++) w.update(1 / 60); let least = 99, jump = 0, was = p.pos.clone();
  for (let i = 0; i < 200; i++) { p.vel.x = 5; p.vel.z = -9; w.update(1 / 60); least = Math.min(least, p.pos.z); jump = Math.max(jump, p.pos.distanceTo(was)); was = p.pos.clone(); } check(`${look}: he slides along it on a hillside`, least > 0.2 && jump < 0.6 && p.pos.x > 24, [least.toFixed(2), jump.toFixed(2), p.pos.x.toFixed(1)]);
  p.pos.set(0, 40, 0); p.vel.set(0, 0, 0); let low = 99; for (let i = 0; i < 240; i++) { w.update(1 / 60); low = Math.min(low, p.pos.y); } check(`${look}: dropped on it, he is not caught inside`, Math.abs(p.pos.z) < 0.4 ? p.pos.y > 22 : Math.abs(p.pos.z) > 0.2 && low > 12, p.pos.toArray().map((v) => v.toFixed(2)));
}
// ---- right round a large planetoid: a man can't get past it on any side, and it costs little
for (const look of LOOKS) for (const S of [1, 6]) {
  const r = 8 * S, H = S > 1 ? 10 : 2, pts = Array.from({ length: 12 }, (_, i) => { const t = i / 12 * Math.PI * 2; return [Math.sin(t) * r, r + Math.cos(t) * r, 0]; }), P = [part('p', 'gravity_planetoid', [0, 0, 0], {}, [S, S, S]), part('f', 'garden_fence', [0, 0, 0], { look, lay: 'carpet', closed: true, pts, height: H })];
  for (const t of [0.1, 1.5, 3, 4.4]) { const w = await makeWorld(level([part('s', 'start', [Math.sin(t) * (r + 1), r + Math.cos(t) * (r + 1), 3]), ...P])), p = w.player; setInput(w, stubInput()); const e = w.entities.find((x) => x.part?.id === 'f'); p.pos.set(Math.sin(t) * (r + 0.3), r + Math.cos(t) * (r + 0.3), 3); for (let i = 0; i < 50; i++) w.update(1 / 60);
    const up0 = p.pos.clone(); let least = 99, far = 0, was = p.pos.clone(), jump = 0; const t0 = performance.now(); for (let i = 0; i < 150; i++) { p.vel.z = -7; w.update(1 / 60); least = Math.min(least, p.pos.z); far = Math.max(far, Math.hypot(p.pos.x, p.pos.y - r)); jump = Math.max(jump, was.distanceTo(p.pos)); was = p.pos.clone(); } const ms = (performance.now() - t0) / 150;
    check(`${look}, planetoid of ${r} m, ${t}: it stops him`, least > 0 && least < 1.5, [least.toFixed(2), far.toFixed(1), jump.toFixed(2), up0.toArray().map((v) => v.toFixed(1))].join(' ')); check(`${look}, planetoid of ${r} m, ${t}: calmly`, far < r + 1.5 && jump < 0.6, [far.toFixed(1), jump.toFixed(2)]);
    if (t === 0.1) { const at = 2 * Math.PI * r; check(`${look}, planetoid of ${r} m: few bodies`, e.colliders.length < at / 1.4 + 35, [e.colliders.length, at.toFixed(0)]); check(`${look}: quick beside it`, ms < 6, ms.toFixed(1)); } }
}
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
