// The new kart driving (kits/kart/drive): what it promises, at 20, 60 and 144 pictures a second.
import fs from 'node:fs'; import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { replay } = await import('../../../src/kits/kart/drive/record.js'), { SURFACES, pieceGeom } = await import('../../../src/parts/kit_kart_track.js');
let bad = 0, n = 0; const check = (what, ok, saw) => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const near = (a, b, by) => Math.abs(a - b) <= by, V = (x, y, z) => new THREE.Vector3(x, y, z);
const place = async (extra = []) => {
  const w = await makeWorld({ version: 1, settings: { kartDrive: 'new' }, parts: [{ id: 's', type: 'start', pos: [3, 0, 0] }, { id: 'g', type: 'terrain_block', pos: [0, -2, 0], scale: [150, 2, 150], props: {} }, { id: 'k', type: 'kart_racer', pos: [0, 0.1, 0], yaw: 0 }, ...extra] }, { noBatch: true, scene: false });
  const I = stubInput(); setInput(w, I); const e = w.entities.find((x) => x.isKart); w.update(1 / 60); w.player.mount(e); w.update(1 / 60); return { w, I, e, k: e.kb };
};
const feel = {};
for (const fps of [20, 60, 144]) {
  const { w, I, e, k } = await place(), dt = 1 / fps, secs = (s, f) => { for (let i = 0; i < Math.round(s * fps); i++) { w.update(dt); f?.(); } };
  check('the new driving is on', !!k.drive); I.move.z = 1; let t = 0; while (k.speed < 19 && t < 6) { w.update(dt); t += dt; } check(`${fps}: near top speed in 1.7 s`, t > 1.4 && t < 2, t);
  const turn = (steer, drift) => {
    I.move.x = 0; I.jump.held = false; e.respawnAt(V(0, 0.1, 0), 0); secs(3); I.move.x = 1; I.jump.held = drift; secs(0.5); I.move.x = steer; secs(0.3);
    const head = () => Math.atan2(k.v3.x, k.v3.z); let a = head(), d = 0, round = 0; secs(1, () => { const b = head(); round += Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); a = b; d += Math.hypot(k.speed, k.lat) * dt; });
    const tier = k.tier; I.jump.held = false; I.move.x = 0; secs(0.15); return { r: d / round, tier, boost: k.boostT > 0 };
  };
  const grip = turn(1, false), into = turn(1, true), hold = turn(0, true), out = turn(-1, true); feel[fps] = [grip.r, into.r, hold.r, out.r];
  check(`${fps}: a drift is gentle by itself and tightens by steering into it`, into.r < hold.r * 0.72 && into.r < grip.r * 0.92 && hold.r > into.r && out.r > hold.r * 0.97, feel[fps]);
  check(`${fps}: a drift gives sparks, and letting go a boost`, into.tier > 0 && into.boost && !grip.boost, into);
  I.move.z = 0; I.move.x = 0; e.respawnAt(V(0, 0.1, 0), 0); I.move.z = -1; secs(2); check(`${fps}: S from a standstill goes backwards`, k.speed < -4, k.speed); I.move.z = 1; secs(2); check(`${fps}: and W forwards again`, k.speed > 15, k.speed);
}
for (const f of [20, 144]) feel[f].forEach((r, i) => check(`the same turn at ${f} pictures a second`, near(r, feel[60][i], feel[60][i] * 0.06), [r, feel[60][i]]));
{ // off a road's 25 cm edge and back on, at a shallow and a steep angle: no hop, no knock
  const { w, e, k, I } = await place([{ id: 'r', type: 'kt_straight', pos: [0, -0.1, 20], props: { length: 100, width: 16, edgeL: 'kerb', edgeR: 'kerb' } }]); I.move.z = 1;
  for (const deg of [8, 30, 90, 150]) { const a = deg / 57.29578, d = V(Math.sin(a), 0, Math.cos(a)); for (const side of [0, -25]) {
    e.respawnAt(V(side, side ? 0.1 : 0.3, 70).addScaledVector(d, side ? 0 : -4), a); k.speed = 10; let air = 0, py = null, step = 0, low = 99; const surfaces = new Set();
    for (let i = 0; i < 150; i++) { w.update(1 / 60); if (i < 3) { py = k.pos.y + k.lift; continue; } surfaces.add(k.mode); air += k.airborne ? 1 : 0; step = Math.max(step, Math.abs(k.pos.y + k.lift - py)); py = k.pos.y + k.lift; low = Math.min(low, k.speed); }
    check(`road edge at ${deg}°`, step < 0.06 && low > 8 && air < 3, { side, air, step, low, on: [...surfaces] });
  } }
}
{ // walls: head on it stops without sticking (it can back away), at a slant it slides along
  const { w, e, k, I } = await place([{ id: 'b', type: 'terrain_block', pos: [0, 0, 30], scale: [60, 4, 2], props: {} }]); const go = (a, s) => { e.respawnAt(V(-10, 0.1, 0), a); k.speed = 20; I.move.z = 1; for (let i = 0; i < s * 60; i++) w.update(1 / 60); };
  go(0, 3); check('never through the wall', k.pos.z < 26, k.pos.z); I.move.z = -1; for (let i = 0; i < 90; i++) w.update(1 / 60); check('it backs away from a wall', k.pos.z < 18, k.pos.z); go(75 / 57.3, 3); check('a slanted touch keeps its speed', k.speed > 17, k.speed);
}
{ // messy hands for half a minute, then the saved drive played back exactly
  const lv = { version: 1, settings: { kartDrive: 'new' }, parts: [{ id: 's', type: 'start', pos: [3, 0, 0] }, { id: 'g', type: 'terrain_block', pos: [0, -2, 0], scale: [40, 2, 40], props: {} }, { id: 'h', type: 'land_cone', pos: [30, 0, 30], scale: [5, 0.5, 5], props: {} }, { id: 'r', type: 'kt_straight', pos: [-20, -0.1, -30], props: { length: 60, width: 16 } }, { id: 'k', type: 'kart_racer', pos: [0, 0.1, 0] }] };
  const one = async () => { const w = await makeWorld(structuredClone(lv), { noBatch: true, scene: false }), I = stubInput(); setInput(w, I); const e = w.entities.find((x) => x.isKart); w.update(1 / 60); w.player.mount(e); w.update(1 / 60); return { w, I, k: e.kb }; };
  const a = await one(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2000; i++) { if (i % 17 === 0) { a.I.move.x = Math.round(rnd() * 2 - 1); a.I.move.z = rnd() < 0.85 ? 1 : -1; a.I.jump.held = rnd() < 0.6; } a.w.update([1 / 60, 1 / 30, 1 / 144][Math.floor(rnd() * 3)]); }
  check('messy driving stays finite and in the world', Number.isFinite(a.k.pos.x + a.k.speed) && a.k.pos.y > -5, a.k.pos.toArray());
  const data = JSON.parse(JSON.stringify(a.k.recorder.save(a.k, {}))), b = await one(), off = replay(b.k, data, SURFACES); check('a saved drive replays exactly', off < 1e-6, off);
}
{ // the page loses the keyboard, or he pauses: the kart does not keep the steering it had (w, 28 December 2026: it went round in circles)
  const { Input } = await import('../../../src/play/Input.js'), I = new Input(null); I.kart = { go: 1, steer: 1 }; I._kartWas = { aim: 0.8 }; I._releaseAll(); check('after a pause or a lost window nothing of the old steering is left', !I.kart && !I._kartWas, [I.kart, I._kartWas]); I.dispose?.();
}
{ // the mouse: a line to follow, small movements small corrections, the same at any picture rate; arrows: a tap is less than a hold
  const { pollKart, NOT_IN_A_KART } = await import('../../../src/play/kartInput.js'), { FEEL } = await import('../../../src/play/kartFeel.js'); const ends = {};
  const heading = (k) => -Math.atan2(k.fwd.x, k.fwd.z) * 57.29578;
  for (const fps of [20, 60, 144]) for (const wheel of [0, 1]) {
    FEEL.wheel = wheel; const { w, e, k, I } = await place(), keys = new Map(), B = () => ({ held: false, pressed: false, released: false }); I._hero = () => w.player; I._keys = keys; I.enabled = true; I._mouse = { side: 0 };
    for (const n of [...NOT_IN_A_KART, 'jump', 'attack', 'lookBack', 'action']) I[n] ||= B();
    const run = (s, px = 0) => { const n = Math.round(s * fps); for (let i = 0; i < n; i++) { I._mouse.side = px / n; pollKart(I, 1 / fps, null, NOT_IN_A_KART); w.update(1 / fps); } }, fresh = () => { keys.clear(); I._kartWas = null; e.respawnAt(V(0, 0.1, -100), 0); run(3); };
    fresh(); const h0 = heading(k); run(0.1, 30); run(1.2); const small = heading(k) - h0; fresh(); const h1 = heading(k); run(0.3, 200); run(1.5); const big = heading(k) - h1, late = k.st;
    if (!wheel) { check(`${fps}: 30 pixels turn the kart 6 degrees and it straightens up`, near(small, 6, 1.5), small); check(`${fps}: 200 pixels turn it 40`, near(big, 40, 5) && Math.abs(late) < 0.1, [big, late]); (ends.a ||= []).push(big); }
    else check(`${fps}: a held wheel goes on turning`, late > 0.6 && big > 50, [big, late]);
    fresh(); run(0.1); keys.set('Mouse0', 2); I.attack.pressed = I.attack.released = true; pollKart(I, 1 / fps, null, NOT_IN_A_KART); check(`${fps}: the drift button never uses his item, and the right button does`, !I.attack.pressed && !I.attack.released && I.jump.pressed && (keys.set('Mouse2', 3), pollKart(I, 1 / fps, null, NOT_IN_A_KART), I.attack.pressed), I.attack); I.jump.pressed = I.attack.pressed = I.attack.held = false;
    fresh(); run(0.1, 60); keys.set('Mouse0', 2); run(0.6, 60); const drifting = k.driftDir; run(1.5, wheel ? 0 : 200); const tier = k.tier; keys.delete('Mouse0'); run(0.2); check(`${fps}: the left button drifts right when he steers right and lets go of a boost`, drifting === 1 && tier > 0 && k.boostT > 0, { drifting, tier });
    fresh(); run(0.1, -60); keys.set('Mouse0', 2); run(0.6, -20); const left = k.driftDir; fresh(); keys.set('Mouse0', 2); run(0.1); run(0.3, 40); const after = k.driftDir;
    check(`${fps}: it drifts the way he steers, also when he steers only after pressing`, left === -1 && after === 1, [left, after]);
    if (!wheel) { // how tight a drift is: by how far the mouse points into it, and it stays as set
      const rate = (px) => { fresh(); run(0.1, -20); keys.set('Mouse0', 2); run(0.5); run(0.2, 300); run(0.2, -115 - px); run(0.5); const h = heading(k); run(0.5); return (h - heading(k)) * 2; }, away = rate(-300), none = rate(65), full = rate(500);
      check(`${fps}: pointed out of it a drift is nearly straight, pointed into it tight`, away > 5 && away < 18 && none > 25 && none < 50 && near(full, 83, 5), [away, none, full]);
      fresh(); const h3 = heading(k); keys.set('KeyA', 3); keys.set('KeyD', 4); run(0.4); check(`${fps}: A looks behind and D sounds the horn, and neither steers`, near(heading(k), h3, 0.1) && I.lookBack.held && I.whistle.held, heading(k) - h3);
      { const still = () => { fresh(); keys.set('KeyS', 1); run(3); keys.clear(); }, hold = (on, s) => { if (on) keys.set('KeyS', 5); else keys.delete('KeyS'); run(s); return k.speed; };
        fresh(); const top = k.speed, some = hold(1, 0.5), stop = hold(1, 2.5), later = hold(1, 1), on = (hold(0, 0.6), k.speed); check(`${fps}: it goes by itself, S slows it to a stand and holds it there, and it goes on after`, top > 19 && some > 4 && some < 17 && Math.abs(stop) < 0.1 && Math.abs(later) < 0.1 && on > 3, [top, some, stop, later, on]);
        fresh(); hold(1, 3); hold(0, 0.2); const back = hold(1, 1.5), off = hold(0, 1.5); check(`${fps}: held to a stand, let go and held again at once, it backs up, and goes forward when let go`, back < -3 && off > 3, [back, off]);
        fresh(); hold(1, 0.1); hold(0, 0.15); const mid = hold(1, 0.4), back2 = hold(1, 3); check(`${fps}: a quick double tap at speed slows it to a stand and then backs up`, mid > 3 && back2 < -3, [mid, back2]);
        fresh(); hold(1, 0.1); hold(0, 0.7); const slow = hold(1, 3); check(`${fps}: two presses further apart only stop it`, Math.abs(slow) < 0.1, slow);
        fresh(); keys.set('KeyW', 1); I._mouse.rise = -40; run(0.5); check(`${fps}: moving the mouse back does not slow it`, k.speed > 19, k.speed); I._mouse.rise = 0;
        { const wave = (s) => { let n = 0, was = false; for (let i = 0; i < Math.round(s * fps); i++) { I._mouse.side = (i * 8 / fps) % 1 < 0.5 ? 400 / fps : -400 / fps; pollKart(I, 1 / fps, null, NOT_IN_A_KART); if (I.kart.trick && !was) n++; was = I.kart.trick; w.update(1 / fps); } I._mouse.side = 0; return n; };
          fresh(); const n = wave(1.2); check(`${fps}: going on shaking asks for a trick again and again, also a small shake`, n >= 3 && n < 8, n); }
        { fresh(); k.gliding = true; k.airborne = true; I._kartWas.aim = 0.8; I._kartWas.tilt = 1; pollKart(I, 1 / fps, null, NOT_IN_A_KART); const s = I.kart.steer, t = I.kart.tilt; k.gliding = false; k.airborne = false; check(`${fps}: wings open flying straight and level, whatever the mouse did before`, Math.abs(s) < 0.01 && Math.abs(t) < 0.01, [s, t]); }
        { fresh(); k.gliding = true; k.airborne = true; const M = (side, rise) => { Object.assign(I._mouse, { side, rise, path: Math.hypot(side, rise) }); pollKart(I, 1 / fps, null, NOT_IN_A_KART); return I.kart; }, go = (secs, side, rise) => { let c; for (let i = 0; i < Math.round(secs * fps); i++) c = M(side / fps, rise / fps); return { ...c }; }; // speeds in pixels a second
          go(0.1, 0, 0); const lean = go(0.3, 400, 0).steer, rest = go(1.2, 0, 0).steer, small = go(1, 0, 60).tilt, back = go(0.3, 0, -400).tilt, holds = go(0.5, 0, 0).tilt, ended = go(0.15, 0, 400).tilt; go(0.8, 0, 0); const dive = go(0.3, 0, 400).tilt, level = go(1.5, 0, 0).tilt;
          check(`${fps}: on wings the mouse leans the kart and it straightens up when the hand stops`, lean > 0.5 && Math.abs(rest) < 0.05, [lean, rest]); check(`${fps}: back floats, forward dives, moving back the other way ends it, small movements do nothing`, small === 0 && back === 1 && holds === 1 && ended === 0 && dive === -1 && level === 0, [small, back, holds, ended, dive, level]);
          I._keys.set('KeyS', 1); const d1 = M(0, 0).drop, d2 = M(0, 0).drop; k.gliding = false; const c = { ...M(0, 0) }; I._keys.delete('KeyS'); M(0, 0); I._keys.set('KeyS', 1); const again = { ...M(0, 0) }; I._keys.delete('KeyS'); k.airborne = false; check(`${fps}: S folds the wings once, and brakes only when pressed again`, d1 && !d2 && c.go === 1 && !c.brake && !c.park && again.go === 0, [d1, d2, c, again]); }
        { fresh(); k.mode = 'rail'; const poll = (px) => { I._mouse.side = px; pollKart(I, 1 / fps, null, NOT_IN_A_KART); I._mouse.side = 0; }; const side = (px) => { keys.delete('Mouse0'); poll(px); for (let i = 0; i < fps / 2; i++) poll(0); keys.set('Mouse0', 9); poll(0); const s = I.kart.side; keys.clear(); poll(0); return s; }; const r = side(60), l = side(-160), still = side(0); k.mode = 'free'; check(`${fps}: on a rail the left button leaps off to the side the mouse went, also half a second later, and always to one`, r > 0.7 && l < -0.7 && Math.abs(still) >= 0.8, [r, l, still]); }
        const shake = (s) => { let hit = 0; for (let i = 0; i < Math.round(s * fps); i++) { I._mouse.side = Math.sin(i * 60 / fps * 0.9) * 25 * 60 / fps * (fps < 30 ? 0.1 : 1); I._mouse.path = 25 * 60 / fps * 0.8; pollKart(I, 1 / fps, null, NOT_IN_A_KART); hit ||= I.kart.trick; } I._mouse.path = undefined; I._mouse.side = 0; return !!hit; }, move = (px) => { let hit = 0; const n = Math.max(1, Math.round(0.15 * fps)); for (let i = 0; i < n; i++) { I._mouse.side = px / n; pollKart(I, 1 / fps, null, NOT_IN_A_KART); hit ||= I.kart.trick; } I._mouse.side = 0; return !!hit; };
        still(); const plain = move(300); still(); check(`${fps}: shaking the mouse is a trick, one quick movement is not`, !plain && shake(0.35), plain); }
    }
    if (!wheel) { fresh(); const h2 = heading(k); keys.set('ArrowRight', 3); run(0.1); keys.delete('ArrowRight'); run(0.5); const tap = heading(k) - h2; keys.set('ArrowRight', 4); run(0.5); check(`${fps}: a tap of an arrow is a small correction`, tap > 0.3 && tap < 4.5 && k.st > 0.9, [tap, k.st]); }
  }
  FEEL.wheel = 0; check('the mouse turns it as far at every picture rate', Math.max(...ends.a) - Math.min(...ends.a) < 3, ends.a);
}
{ // ramps on the road: the speed is kept over them, and every trick pays, early or late, slow or fast, never costs
  for (const fps of [20, 60, 144]) for (const type of ['kt_kicker', 'kt_trick_ramp', 'kt_kicker_big']) {
    const { w, e, k, I } = await place([{ id: 'r0', type: 'kt_straight', pos: [0, -0.1, 0], props: { length: 40, width: 16 } }, { id: 'r1', type, pos: [0, -0.1, 40], props: { width: 16 } }, { id: 'r2', type: 'kt_straight', pos: [0, -0.1, 40 + pieceGeom({ type, props: {} }).segs[0].P.at(-1)[2]], props: { length: 40, width: 16 } }]);
    const lipAt = 40 + (() => { const g = pieceGeom({ type, props: {} }).segs[0], i = g.flags.findIndex((f) => f & 4); return g.P[i][2]; })();
    for (const [v, when] of [[20, null], [20, 'before'], [20, 0], [20, 0.13], [20, 0.35], [12, 0.13]]) {
      e.respawnAt(V(0, 0.3, 22), 0); k.speed = v; k.boostT = 0; I.move.z = 1; I.jump.held = false; let done = when === null, flew = 0, tricked = 0, after = 0, paid = 0, lift = 0, hold = 0;
      for (let i = 0; i < 3.4 * fps && !after; i++) {
        const now = !done && (when === 'before' ? k.pos.z > lipAt - v * 0.12 : k.airborne && k.airT >= when);
        if (now) { done = true; hold = 0.1; } I.jump.pressed = now; I.jump.held = hold > 0; hold -= 1 / fps; if (!k.airborne) lift = Math.hypot(k.speed, k.lat); w.update(1 / fps); flew += k.airborne ? 1 : 0; tricked ||= k.tricked; if (flew > 3 && !k.airborne) { after = Math.hypot(k.speed, k.lat); paid = k.boostT; }
      }
      check(`${fps} ${type}, ${v} m/s, trick ${when}: speed kept, and the trick pays`, after > lift * 0.97 && (when === null ? !tricked && paid <= 0 : tricked && paid > 0.4), { flew: flew / fps, lift, after, tricked, paid });
    }
  }
}
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
