// Being hit in a kart (kits/kart/drive/hits.js; w, 30 December 2026): four looks, each really shows, the driver moves with the kart, and
// it all ends exactly as it began. Every cause there is shows one of the four.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { HIT } = await import('../../../src/kits/kart/race/data.js');
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
for (const drive of ['new', 'old']) {
  const w = await makeWorld({ version: 1, settings: { kartDrive: drive }, parts: [part('s', 'start', [3, 0, 0]), part('g', 'terrain_block', [0, -2, 0], {}, [300, 2, 300]), part('k', 'ladmobile', [0, 0.1, 0])] });
  setInput(w, stubInput()); const e = w.entities.find((x) => x.isKart), dt = 1 / 60; w.update(dt); w.player.mount(e); for (let i = 0; i < 60; i++) w.update(dt);
  const at = () => { const v = e.vis; return { up: new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion).y, ahead: new THREE.Vector3(0, 0, 1).applyQuaternion(v.quaternion).z, y: v.position.y, tall: v.scale.y, seat: w.player.pos.distanceTo(e.pos) }; };
  const rest = at();
  for (const kind of Object.keys(HIT)) {
    e.kb.invulnT = 0; check(`${drive}: ${kind} lands`, e.hitReact(kind)); const m = { up: 1, ahead: 1, y: 0, tall: 1, stray: 0 }, secs = HIT[kind].t; let last = e.vis.quaternion.clone(), jump = 0;
    for (let t = 0; t < secs + 0.6; t += dt) {
      w.update(dt); const a = at(); m.up = Math.min(m.up, a.up); m.ahead = Math.min(m.ahead, a.ahead); m.y = Math.max(m.y, a.y); m.tall = Math.min(m.tall, a.tall); jump = Math.max(jump, last.angleTo(e.vis.quaternion)); last = e.vis.quaternion.clone();
      const seat = new THREE.Vector3(...e.seatOffset).applyQuaternion(e.vis.quaternion).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw)); // the driver stays by the seat, wherever the kart has turned
      if (a.tall > 0.98 && a.tall < 1.02) m.stray = Math.max(m.stray, w.player.pos.distanceTo(e.pos.clone().add(e.vis.position.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw)).add(seat)));
    }
    const look = { spin: m.ahead < -0.9 && m.y > 0.2, tumble: m.up < -0.8 && m.y > 1.2, launch: m.up < -0.8 && m.y > 1.2, squash: m.tall < 0.3, bump: m.up < 0.99, wobble: m.up < 0.99, stuck: m.up < 0.99 }[kind];
    check(`${drive}: ${kind} shows`, look, m); check(`${drive}: ${kind} never snaps round`, jump < 0.75, jump); check(`${drive}: the driver stays in the seat in ${kind}`, m.stray < 0.12, m.stray);
    const b = at(); check(`${drive}: ${kind} ends as it began`, Math.abs(b.up - rest.up) < 0.01 && Math.abs(b.ahead - rest.ahead) < 0.05 && Math.abs(b.tall - 1) < 0.01 && Math.abs(b.seat - rest.seat) < 0.05, [rest, b]);
  }
}
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
