// The "Ride" sign and the key agree: walking up to a ride, wherever the sign shows the key gets the hero on, and nowhere else.
//   node dev/qa/successor/rideSign.test.mjs [piece,piece]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const asked = (process.argv[2] || '').split(',').filter((x) => x && !x.startsWith('-'));
const RIDES = asked.length ? asked : ['kart', 'hoverboard', 'vh_sprocket', 'vh_comet_dart', 'fern_raptor_mount', 'ride_ball'];
const P = (id, type, pos) => ({ id, type, pos, props: {}, scale: [1, 1, 1], yaw: 0, rot: 0 }); let bad = 0;
for (const ride of RIDES) {
  if (!registry.getDef(ride)) { bad++; console.log('  FAIL', ride, 'is not a piece'); continue; }
  const wrong = []; let on = 0;
  for (const [ax, az] of [[0, 1], [1, 0]]) for (let d = 4.2; d > 0.8; d -= 0.2) {
    const w = await makeWorld({ name: 'r', version: 1, settings: { killY: -40 }, parts: [P('g', 'ground_slab', [0, -1, 0]), P('s', 'start', [ax * d, 0, az * d]), P('r', ride, [0, 0, 0])].map((p) => (p.id === 'g' ? { ...p, scale: [6, 1, 6] } : p)) }, { noBatch: true });
    const input = stubInput(); setInput(w, input); const p = w.player; for (let i = 0; i < 20; i++) w.update(1 / 60);
    const sign = !!p.rideInReach(), at = Math.hypot(p.pos.x, p.pos.z).toFixed(1);
    input.action.pressed = true; w.update(1 / 60); input.action.pressed = false; for (let i = 0; i < 3; i++) w.update(1 / 60);
    if (!!p.mounted !== sign) wrong.push(`${at}${ax ? ' beside' : ' in front'}: ${sign ? 'sign, but the key does nothing' : 'no sign, but the key works'}`); if (p.mounted) on++;
    w.dispose?.();
  }
  const good = !wrong.length && on > 1; if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', ride, `gets on from ${on} of 34 places`, wrong.join('; '));
}
{ // the sign on the screen asks that question, and has no reach of its own
  const { readFileSync } = await import('node:fs'), s = readFileSync(new URL('../../../src/ui/hud/extras.js', import.meta.url), 'utf8'), good = /nearMount = p\.rideInReach/.test(s) && !/mountable/.test(s);
  if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', 'the sign asks the player');
}
console.log(bad ? `${bad} FAILED` : 'All passed.'); process.exit(bad ? 1 : 0);
