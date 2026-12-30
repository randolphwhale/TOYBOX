// What Lad and Lass do when nobody moves them (src/play/player/idles.js), with the real World and model: Lass has idles of her own and now
// and then turns to the camera, waves and winks; both stand still at first, rest long between their habits and doze off when left alone (w); with one heart left Lad pants, then bends over with his hands on his kneecaps (w).
import * as THREE from 'three';
import { play } from '../../lad/headless.mjs';
import { SETTLE, FIRST, EVERY, HELLO, BEND, DOZE, weary } from '../../../src/play/player/idles.js';
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const v = new THREE.Vector3(), k = new THREE.Vector3();
const mitten = (m, j) => m.root.worldToLocal(v.set(0, -0.124, 0).applyMatrix4(m.mittens[j].matrixWorld)); // in the hero's own space
const kneecap = (m, j) => { const L = m.limbs.leg[j], n = L.cy.length >> 1; return m.root.worldToLocal(k.set(0, L.cy[n], L.cz[n] + 0.1).applyMatrix4(m.legs[j].matrixWorld)); };
const hearts = (n, max = 3) => `const g=w.ctx.game;if(g){g.maxHearts=${max};g.hearts=${n}}else p.hearts=${n};`;
const watch = async (o, sec, each) => { const n = Math.round(sec * 60); await play({ ...o, count: 1, every: 1, from: n }, (p, f, w) => { if (f >= n) return; p.model.root.updateMatrixWorld(true); each(p, f / 60, w); }); };

for (const who of ['lad', 'lass']) {
  for (const show of ['number', 'bar', 'hearts']) {
    const points = show !== 'hearts', hit = points ? 10 : 2, max = points ? 100 : 5;
    await play({ who, settings: { health: { show, max, hit } }, from: 180, count: 1, every: 1 }, (p, f, w) => {
      const g = w.ctx.game, m = p.model;
      const check = (health, tired) => ok(`${who} ${show} at ${health}/${g.maxHealth}`,
        g.health === health && weary(m, p) === tired, `health ${g.health}, tired ${weary(m, p)}`);
      if (f === 0) {
        const hurt = () => {
          p.iframes = 0;
          p.hurt(1, { knockback: false, attacker: { isEnemy: true, part: { props: { $power: points ? 1.2 : 1 } } } });
        };
        for (let i = 0; i < (points ? 7 : 1); i++) hurt();
        check(points ? 16 : 3, false);
        hurt(); check(points ? 4 : 1, true);
      }
      if (f === 120) {
        ok(`${who} ${show} pants after crossing the threshold`, m.mien === 'tired');
        g.heal(points ? 1 : 2); check(points ? 14 : 3, false);
      }
      if (f === 180) {
        ok(`${who} ${show} stops panting after healing`, m.mien !== 'tired');
        g.damage(g.toHearts(g.health - hit)); check(hit, true);
        g.damage(g.toHearts(points ? 6 : 1)); check(points ? 4 : 1, true);
        g.damage(g.hearts); check(0, false);
        g.setHealth({ show, points, max: hit, hit }); check(hit, false);
        g.damage(g.toHearts(1)); check(hit - 1, false);
      }
    });
  }
}

for (const [name, n, max, tired] of [['one heart of three', 1, 3, true], ['two hearts', 2, 3, false], ['a hero who only ever has one heart', 1, 1, false]]) {
  let far = 0, count = 0, open = 0, shut = 0, bent = 0, faces = 0, last = null, jump = 0;
  await watch({ setup: hearts(n, max) }, BEND + 5, (p, t) => {
    const m = p.model; if (m.mien === 'tired') faces++; m.mouth.scale.y > 0.75 ? open++ : shut++;
    mitten(m, 0); if (last && t > 0.5) jump = Math.max(jump, last.distanceTo(v)); last = v.clone();
    if (t > BEND + 1.6) { count++; bent += m.torso.rotation.x; for (const j of [0, 1]) far = Math.max(far, mitten(m, j).distanceTo(kneecap(m, j))); }
  });
  if (tired) { ok(`${name}: he pants`, faces > 400 && open > 100 && shut > 100, `mouth open ${open} frames, shut ${shut}`); ok(`${name}: then both hands are on his kneecaps`, far < 0.1 && bent / count > 0.4, `${far.toFixed(3)} m at most, leaning ${(bent / count).toFixed(2)}`); ok(`${name}: his hands get there without a jump`, jump < 0.06, `${jump.toFixed(3)} m in a frame`); }
  else ok(`${name}: his usual idle`, faces === 0 && open === 0 && bent / count < 0.2);
}
const at = (n) => `p.model.lad.idleT=${FIRST + n * EVERY};`;
for (const [where, pos, turns] of [['behind her', [0, 3, -7], Math.PI], ['in front of her', [0.8, 2, 6], 0], ['at her side', [6, 2, 0], Math.PI / 2]]) {
  let turned = 0, wink = 0, wave = 0, high = 0, end = 9, lastX = 0, dir = 0;
  await watch({ who: 'lass', setup: `w.ctx.camera={camera:{position:new THREE.Vector3(${pos})}};` + at(2) }, HELLO + 0.7, (p, t) => {
    const m = p.model, a = Math.atan2(Math.sin(m.spinG.rotation.y), Math.cos(m.spinG.rotation.y)); if (t > 1 && t < HELLO - 1) { turned = Math.max(turned, Math.abs(a)); const x = m.mittens[0].getWorldPosition(v).applyMatrix4(m.spinG.matrixWorld.clone().invert()).x; const d = Math.sign(x - lastX); if (d && d !== dir) wave++; dir = d; lastX = x; high = Math.max(high, mitten(m, 0).y); }
    if (m.mien === 'wink') wink++; end = Math.abs(a);
  });
  ok(`camera ${where}: she turns to it, waves and winks, and turns back`, Math.abs(turned - turns) < 0.1 && wave >= 6 && high > 1.05 && wink > 20 && end < 0.1, `turned ${turned.toFixed(2)}, ${wave} swings, hand up to ${high.toFixed(2)}, winked ${wink} frames, ends at ${end.toFixed(2)}`);
}
for (const who of ['lad', 'lass']) { // how long until he does anything, how long between, how many different habits, and no hand that jumps
  const moved = [], hands = []; let last = null, jump = 0, jumpAt = 0, inside = 0, asleep = 0, faces = new Set();
  await watch({ who }, DOZE + 20, (p, t) => {
    const m = p.model, now = [0, 1].map((j) => mitten(m, j).clone()); hands.push(now); const doing = m.lad.hands.some((h) => h.on && /hat|hip/.test(h.set)) || m.boots.some((b) => b.getWorldPosition(v).y > 0.2) || Math.abs(m.torso.rotation.y) > 0.13 || now.some((h) => h.y > 0.75);
    if (t < DOZE && doing) { const e = moved.at(-1); if (e && t - e[1] < 2.5) e[1] = t; else moved.push([t, t]); }
    if (last) for (const j of [0, 1]) { const d = last[j].distanceTo(now[j]); if (d > jump) { jump = d; jumpAt = t; } } last = now;
    for (const h of now) if (Math.hypot(h.x / 0.2, h.z / 0.16) < 1 && h.y > 0.4 && h.y < 0.8) inside++; // in the middle of the body
    if (t < DOZE && m._sleep) asleep = -1e9; if (t > DOZE + 16 && m._sleep && m.head.rotation.x > 0.25) asleep++; if (t > DOZE) faces.add(m._sleep ? 'shut' : m.mien);
  });
  const gaps = moved.slice(1).map((e, i) => e[0] - moved[i][1]); let still = 0; for (let i = 30; i < (SETTLE - 0.3) * 60; i++) for (const j of [0, 1]) still = Math.max(still, hands[i][j].distanceTo(hands[30][j]));
  ok(`${who}: stands still at first`, still < 0.08 && moved[0][0] > 9, `hands move ${still.toFixed(3)} m in the first ${SETTLE} s, first habit after ${moved[0][0].toFixed(1)} s`);
  ok(`${who}: four habits, with long pauses`, moved.length === 4 && Math.min(...gaps) > 8, `${moved.length}, at least ${Math.min(...gaps).toFixed(1)} s apart`);
  ok(`${who}: no hand jumps or passes through the body`, jump < 0.09 && !inside, `${jump.toFixed(3)} m in a frame at ${jumpAt.toFixed(1)} s, ${inside} frames inside`);
  ok(`${who}: left alone, dozes off`, asleep > 200 && faces.has('sleepy') && faces.has(null) && !faces.has('smile'), `asleep ${asleep} frames, ${[...faces].join(' ')}`);
}
const alone = `p.model.lad.idleT=${FIRST + 3 * EVERY + 9};p.model.lad.aloneT=${DOZE};`;
for (const [name, o, want] of [['one heart left', { setup: hearts(1) + alone }, false], ['two hearts left', { setup: hearts(2) + alone }, true], ['somebody turns the camera', { setup: alone + 'w.ctx.camera={get yaw(){return w.time0=(w.time0||0)+0.01},pitch:0};' }, false], ['a dialogue is open', { setup: alone + 'w.ctx.paused=true;' }, false]]) {
  let slept = false; await watch(o, 5, (p) => { slept ||= p.model._sleep; }); ok(`${name}: ${want ? 'dozes' : 'does not doze'}`, slept === want);
}
{
  let up = 9, state = ''; await watch({ setup: alone, keys: [[960, ''], [30, 'KeyW']] }, 16.4, (p, t) => { if (t > 16.3) { up = p.model.head.rotation.x; state = p.state + p.model._sleep; } });
  ok('he is wide awake the moment he runs', up < 0.1 && state === 'runfalse', `${up.toFixed(2)} ${state}`);
}
{ // moved in the middle of a wave
  let worst = 0; await watch({ who: 'lass', setup: 'w.ctx.camera={camera:{position:new THREE.Vector3(0,3,-7)}};' + at(2), keys: [[90, ''], [60, 'KeyW']] }, 2.5, (p, t) => { if (t > 1.95) worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(p.model.spinG.rotation.y), Math.cos(p.model.spinG.rotation.y)))); });
  ok('she drops the wave at once when she has to run', worst < 0.1, worst.toFixed(2));
}
{ // both stand differently, and all her habits keep her feet on the floor or in a hop
  const z = {}; for (const who of ['lad', 'lass']) await watch({ who }, SETTLE + 2, (p) => { z[who] = Math.max(mitten(p.model, 0).z, mitten(p.model, 1).z); });
  ok('Lass holds her hands behind her back, Lad does not', z.lass < -0.12 && z.lad > -0.1, `${z.lass.toFixed(2)}, ${z.lad.toFixed(2)}`);
  let low = 9, seen = new Set(); await watch({ who: 'lass', setup: at(0) }, EVERY * 4, (p) => { seen.add(p.model.mien); for (const b of p.model.boots) low = Math.min(low, b.getWorldPosition(v).y); });
  ok('a whole round of her habits: she smiles, winks, and never sinks into the floor', seen.has('smile') && seen.has('wink') && low > 0.02, `ankle never below ${low.toFixed(2)}`);
}
console.log(`idles ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
