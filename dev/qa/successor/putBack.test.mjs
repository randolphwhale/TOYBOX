// Being put back. The claw never sets the kart down over nothing: not past an edge, not in empty space beside a planet, and not where
// it only falls again. It does not come for a kart that drives on a planet's side, however far out that planet is. Other rides go
// home to their real home from there too. And a kart held against a rounded side stands still, without costing the game its speed.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0 });
let bad = 0; const say = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', what, more); };
const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const play = async (parts, settings = {}) => {
  const w = await makeWorld({ name: 'putBack', version: 1, settings, parts: [part('start', 'start', [6, 0.1, 6]), ...parts] }, { noBatch: true }), p = w.player, si = stubInput();
  setInput(w, si); p.invincible = true; for (let i = 0; i < 10; i++) w.update(1 / 60);
  return { w, p, si, get: (id) => w.entities.find((e) => e.part?.id === id) };
};
// how far the nearest ground is, whichever way is down there
const gap = (w, at) => { let best = 99; for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), d = new V(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r); const h = w.col.raycast(at.clone().addScaledVector(d, -0.5), d, 5); if (h) best = Math.min(best, h.dist - 0.5); } return best; };

{ // off a platform's edge again and again, held forward all the while
  const { w, p, si, get } = await play([part('g', 'terrain_block', [0, -1, 0], {}, [3, 2, 3]), part('k', 'kart_racer', [0, 0, 0])]), k = get('k'), kb = k.kb; p.mount(k);
  let worst = 0, over = 0, most = 0, run = 0;
  for (let a = 0; a < 6; a++) {
    k.respawnAt(new V(0, 0, 0), a * 1.05 + 0.2); run = 0;
    for (let t = 0; t < 700; t++) {
      si.move.z = 1; const m = kb.mode; w.update(1 / 60);
      if (m === 'crane' && kb.mode !== 'crane') { const e = Math.max(Math.abs(kb.pos.x), Math.abs(kb.pos.z)) - 12; if (e > -0.75) over++; worst = Math.max(worst, e); if (++run > most) most = run; }
    }
  }
  say(!over, 'over a platform\'s edge: set down with ground under all four wheels', `(${over} times over the edge)`);
}
{ // off a platform that moves: it stops for a moment at each end, and is gone again before the claw could set him down there
  const { w, p, si, get } = await play([part('g', 'terrain_block', [0, -1, 0], {}, [2, 2, 2]), part('m', 'moving_platform', [0, -0.25, 14], { offset: [30, 0, 0], speed: 4 }, [4, 1, 4]), part('k', 'kart_racer', [2, 0, 0])], { killY: -30 }), k = get('k'), kb = k.kb, m = get('m'); p.mount(k);
  let sets = 0, over = 0;
  for (let r = 0; r < 6; r++) {
    k.respawnAt(m.pos.clone().add(new V(0, 0.5, 0)), 0); si.move.z = 0; for (let t = 0; t < 200; t++) w.update(1 / 60); si.move.z = 1;
    for (let t = 0; t < 600; t++) { const was = kb.mode; w.update(1 / 60); if (was === 'crane' && kb.mode !== 'crane') { sets++; si.move.z = 0; if (gap(w, kb.pos) > 1.2) over++; } }
  }
  say(sets > 3 && !over, 'off a moving platform: set down on ground that stays', `(${over} of ${sets} over nothing)`);
}
{ // round planets far from the middle of the level: their sides are "below the level" when measured along their own down
  const { w, p, si, get } = await play([part('g', 'terrain_block', [0, -1, 0], {}, [2, 2, 2]), part('m', 'gravity_planetoid', [90, -8, 0]), part('n', 'gravity_planetoid', [0, -8, -90], {}, [0.8, 0.8, 0.8]), part('k', 'kart_racer', [0, 0, 0])], { killY: -60 }), k = get('k'), kb = k.kb; p.mount(k);
  const r = rng(77); let set = 0, space = 0, taken = 0, lost = 0;
  for (let s = 0; s < 8; s++) {
    const m = get(s % 2 ? 'm' : 'n'), top = m.pos.y + 16 * m.scale.y; k.respawnAt(new V(m.pos.x, top + 0.3, m.pos.z), r() * 6.28); let turn = 0;
    for (let t = 0; t < 600; t++) {
      if (t % 60 === 0) turn = (r() - 0.5) * 1.2; si.move.z = 1; si.move.x = turn; const was = kb.mode, d = kb.pos.distanceTo(m.pos.clone().setY(m.pos.y + 8 * m.scale.y)) - 8 * m.scale.x; w.update(1 / 60);
      if (was !== 'crane' && kb.mode === 'crane' && d < 6) taken++;
      if (was === 'crane' && kb.mode !== 'crane') { set++; if (gap(w, kb.pos) > 1.2) space++; }
    }
    if (kb.mode !== 'crane' && gap(w, kb.pos) > 4.5) lost++;
  }
  say(!taken, 'driving round far planets: the claw leaves him alone', `(came ${taken} times)`); say(!space && !lost, 'and he is never left in empty space', `(${space} of ${set} set down there, ${lost} lost)`);
  // fallen from a planet, with the last safe place on another side of it
  let off = 0, n = 0; const m = get('m'), c = m.pos.clone().setY(m.pos.y + 8);
  for (const d of [new V(1, 0, 0), new V(0, 0, 1), new V(0, -1, 0), new V(-0.6, 0.5, 0.6).normalize()]) {
    k.respawnAt(c.clone().addScaledVector(d, 8.3), 0); si.move.z = 0.6; si.move.x = 0; for (let t = 0; t < 90; t++) w.update(1 / 60);
    kb.craneLift('tow'); for (let t = 0; t < 400 && kb.mode === 'crane'; t++) w.update(1 / 60); n++; if (gap(w, kb.pos) > 1.2) off++;
  }
  say(!off, 'fetched from a planet\'s side: set down on ground', `(${off} of ${n} in empty space)`);
}
{ // another ride, sent home while he drives it on a planet's side
  for (const type of ['kart', 'hoverboard']) {
    const { w, p, get } = await play([part('g', 'terrain_block', [0, -1, 0], {}, [2, 2, 2]), part('m', 'gravity_planetoid', [40, -8, 0]), part('c', type, [-5, 0, 4])]), car = get('c');
    if (car?.resetHome && car.home) {
      const home = car.home.clone(); p.mount(car); car.pos.set(48.4, 0, 0); car.body?.vel?.set(0, 0, 0); p.pos.copy(car.pos); for (let t = 0; t < 40; t++) w.update(1 / 60);
      const side = !!p.gravityFrame && p.gravityFrame.q.w < 0.95, go = () => car.resetHome(); if (p.gravityFrame) w.gravity.run(p, go); else go();
      say(side && p.mounted === car && car.pos.distanceTo(home) < 1, `${type} goes home from a planet's side`, `(${car.pos.distanceTo(home).toFixed(1)} m off, ${side ? 'on the side' : 'NOT on the side'})`);
    } else console.log('  --  ', type, 'has no home');
  }
}
for (const [type, at] of [['land_tunnel', [[0, 0, 180], [1, 0, 180], [1.5, 0, 180], [2, 0, 180], [10, -11, 270], [10, -11, 285]]], ['gravity_planetoid', [[0, 0, 180], [2, 0, 180]]], ['land_loop', [[0, 0, 180]]]]) if (registry.getDef(type)) { // held against a rounded side
  const { w, p, si, get } = await play([part('g', 'terrain_block', [0, -1, 0], {}, [8, 2, 8]), part('t', type, [0, 0, -14], type === 'gravity_planetoid' ? { reach: 0 } : {}), part('k', 'kart_racer', [20, 0, 10])]), k = get('k'), kb = k.kb; p.mount(k);
  for (const [x, z, deg] of at) {
    k.respawnAt(new V(x, 0, z), deg * Math.PI / 180); let twitch = 0, pd = null; const ms = [];
    for (let t = 0; t < 420; t++) { si.move.z = 1; si.move.x = 0; const b = kb.pos.clone(), t0 = performance.now(); w.update(1 / 60); ms.push(performance.now() - t0); if (kb.mode === 'crane') { pd = null; continue; } const d = kb.pos.clone().sub(b); if (t > 150 && pd && pd.dot(d) < -1e-5) twitch++; pd = d; }
    ms.sort((a, b) => a - b); say(twitch < 4 && ms[210] < 25, `held against ${type} at ${x}, ${z}`, `(${twitch} twitches, ${ms[210].toFixed(1)} ms a step)`);
  }
}
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
