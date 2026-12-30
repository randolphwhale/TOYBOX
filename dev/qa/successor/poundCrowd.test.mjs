// Landing on foes that stand close together. The first foe bounces the hero, and the next one, touched in the same step, must not treat a hero on
// his way up as a bump from the side.
//  1. Every enemy in the game that one pound (or stomp) lands on unharmed: the same onto three of them packed together, just as unharmed.
//  2. Wobblers that really chase him, pounded with the keys: no harm on the way down or off them, and a pound flattens all those under him.
//  3. A foe that cannot be stomped still hurts, alone or in a crowd, and one Wobbler walking into him still hurts.
//  4. Of two foes a plain stomp takes the nearest, dead centre included. Armour set by the maker and spikes hurt beside an ordinary foe too.
//   node dev/qa/successor/poundCrowd.test.mjs [--only=enemy_walker]
import { engine, installDomStub, makeWorld, stubInput, setInput, seedRandom } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll(); installDomStub();
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','), say = console.log; console.error = console.warn = () => {};
let fail = 0; const bad = (m) => { fail++; say('FAIL ' + m); };
const part = (type, pos, id, scale = [1, 1, 1]) => ({ id, type, pos, scale, props: {}, rot: 0, yaw: 0 });
const world = async (foes) => { seedRandom(7); const w = await makeWorld({ version: 1, name: 'crowd', settings: { killY: -40 }, parts: [part('start', [-12, 0, 0], 's'), part('block', [0, -1, 0], 'floor', [60, 1, 60]), ...foes] }), si = stubInput(); setInput(w, si); return { w, si, p: w.player }; };
const mine = (w) => w.entities.filter((e) => /^foe/.test(e.part?.id || '') && e.isActor && e.body), gone = (e) => e.dead || e.dying || e.alive === false;
// dropped onto them from just above, before they have had time to do anything
async function drop(type, n, how) {
  const { w, p } = await world(Array.from({ length: n }, (_, i) => part(type, [0, 0, 0], 'foe' + i))), es = mine(w); if (es.length !== n) { w.dispose(); return null; }
  const r = es[0].body.radius ?? 0.5, off = n > 1 ? [[0, 0], [r * 0.5, 0.1], [-0.1, r * 0.6]] : [[0, 0]]; let hurt = 0, up = 0, touching = false; const harm = p.hurt.bind(p);
  p.hurt = (m, o) => { const did = harm(m, o); if (did && touching && (!o?.attacker || es.includes(o.attacker))) hurt++; return did; }; // a foe's own sparks, shots, blades and helpers are its attack, not a bump
  const contacts = w._actorContacts.bind(w); w._actorContacts = (q) => { touching = true; try { contacts(q); } finally { touching = false; } };
  if (es[0].gravity === 0) for (let i = 0; i < 90; i++) w.update(1 / 60); // one that flies climbs to its height first
  for (const e of es) e.pos.y = es[0].pos.y;
  es.forEach((e, i) => { e.pos.x = off[i][0]; e.pos.z = off[i][1]; }); const b = p.bounce.bind(p); p.bounce = (...a) => { up++; return b(...a); };
  p.pos.set(0, es[0].pos.y + (es[0].body.height ?? 1) + 0.7, 0); p._apiMoved = true; p.grounded = p.body.grounded = false; p.body.groundCollider = null; p.setState(how === 'pound' ? 'pound' : 'fall'); p.poundPhase = 1; p.vel.set(0, how === 'pound' ? -34 : -14, 0);
  for (let i = 0; i < 14; i++) w.update(1 / 60); const out = { hurt, up, down: es.filter(gone).length }; w.dispose(); return out;
}
let tried = 0;
for (const d of registry.allDefs()) {
  if (only ? !only.includes(d.id) : d.category !== 'enemies' || d.hidden || !d.create) continue;
  for (const how of ['pound', 'stomp']) try {
    const one = await drop(d.id, 1, how); if (!one || one.hurt || !one.up) continue; tried++;
    const three = await drop(d.id, 3, how); if (three?.hurt) bad(`${d.id}: a ${how} onto one is safe, onto three close together it hurts`);
    if (d.id === 'enemy_walker' && how === 'pound' && three.down !== 3) bad(`Wobblers: a pound onto three flattens ${three.down}`);
  } catch (e) { if (only) bad(`${d.id}: ${e.message}`); }
}
if (!tried) bad('no enemy could be tried: the check itself is broken');
let landed = 0; const RUNS = 40;
if (!only) for (let r = 0; r < RUNS; r++) {
  const { w, si, p } = await world(Array.from({ length: 6 }, (_, i) => { const a = r * 0.7 + i * (r % 3 ? 0.35 : Math.PI / 3), far = 5 + (i % 2) * 0.8; return part('enemy_walker', [-12 + Math.sin(a) * far, 0, Math.cos(a) * far], 'foe' + i); })), es = mine(w);
  let hurt = 0, bounced = 0; const step = (n = 1) => { while (n-- > 0) { w.update(1 / 60); si.clearEdges(); } };
  for (let i = 0; i < 240 && es.filter((e) => e.pos.distanceTo(p.pos) < 1.9 + (r % 4) * 0.3).length < 2; i++) step();
  si.jump.pressed = si.jump.held = true; step(14 + r % 14); si.jump.held = false; w.ctx.events.on('playerHurt', () => { hurt++; }); const b = p.bounce.bind(p); p.bounce = (...a) => { bounced++; return b(...a); };
  si.crouch.pressed = true; step(); let i = 0; while (i++ < 50 && !bounced && p.state === 'pound') step(); if (bounced) { landed++; step(20); }
  if (hurt) bad(`run ${r}: hurt while pounding Wobblers that chase him`); w.dispose();
}
if (!only && landed < RUNS * 0.6) bad(`only ${landed} of ${RUNS} pounds came down on a Wobbler: the check itself is broken`);
if (!only) {
  for (const crowd of [false, true]) { // one with stompable switched off, alone and among Wobblers
    const { w, p } = await world([part('enemy_walker', [0, 0, 0], 'foe0'), ...(crowd ? [part('enemy_walker', [0.3, 0, 0], 'foe1')] : [])]); let hurt = 0; w.ctx.events.on('playerHurt', () => { hurt++; }); const es = mine(w); es[0].stompable = false; es.forEach((e, i) => { e.pos.x = i * 0.3; });
    p.pos.set(0, 1.7, 0); p._apiMoved = true; p.grounded = p.body.grounded = false; p.setState('pound'); p.poundPhase = 1; p.vel.set(0, -34, 0); for (let i = 0; i < 14; i++) w.update(1 / 60); if (!hurt) bad(`a foe that cannot be stomped no longer hurts${crowd ? ' in a crowd' : ''}`); w.dispose();
  }
  // two foes under him, in either order: which one a stomp takes, and what hurts him
  const pair = async (foes, how) => { // foes: [distance from the middle, piece, options]
    const { w, p } = await world(foes.map(([, type, props], i) => ({ ...part(type, [0, 0, 0], 'foe' + i), props: props || {} }))), es = foes.map((_, i) => w.entities.find((e) => e.part?.id === 'foe' + i)); let hurt = 0; w.ctx.events.on('playerHurt', () => { hurt++; });
    const met = w._actorContacts.bind(w); let first = true; // held in place until he lands, or they nudge each other apart on the way
    w._actorContacts = (q) => { if (first) es.forEach((e, i) => { e.pos.x = foes[i][0]; e.pos.z = 0; q.pos.x = q.pos.z = 0; }); const vy = q.vel.y; met(q); if (q.vel.y > 0 && vy < 0) first = false; };
    p.pos.set(0, 1.7, 0); p._apiMoved = true; p.grounded = p.body.grounded = false; p.body.groundCollider = null; p.setState(how === 'pound' ? 'pound' : 'fall'); p.poundPhase = 1; p.vel.set(0, how === 'pound' ? -34 : -14, 0);
    for (let i = 0; i < 14; i++) w.update(1 / 60); const out = { hurt, down: es.map(gone) }; w.dispose(); return out;
  };
  for (const near of [0, 0.01, -0.1]) for (const flip of [false, true]) {
    const foes = [[near, 'enemy_walker'], [0.35, 'enemy_walker']], r = await pair(flip ? foes.reverse() : foes, 'stomp'), [a, b] = flip ? r.down.reverse() : r.down;
    if (!a || b || r.hurt) bad(`a stomp ${near} m off the middle of one Wobbler, another at 0.35 m: ${a ? '' : 'the near one is missed, '}${b ? 'the far one is taken, ' : ''}hurt ${r.hurt}`);
  }
  for (const [name, type, props] of [['an armoured Wobbler', 'enemy_walker', { contactRule: 'armoured' }], ['a Prickle', 'enemy_spiky', {}]]) for (const how of ['stomp', 'pound']) {
    const foe = [0.35, type, props]; if (!(await pair([foe], how)).hurt) bad(`a ${how} onto ${name} alone does not hurt`);
    for (const near of [0, 0.01]) for (const flip of [false, true]) { const foes = [[near, 'enemy_walker'], foe]; if (!(await pair(flip ? foes.reverse() : foes, how)).hurt) bad(`a ${how} onto ${name} beside an ordinary one ${near} m off the middle does not hurt${flip ? ', listed first' : ''}`); }
  }
  const { w, p } = await world([part('enemy_walker', [-12, 0, 3], 'foe0')]); let hurt = 0; w.ctx.events.on('playerHurt', () => { hurt++; }); for (let i = 0; i < 300 && !hurt; i++) w.update(1 / 60); if (!hurt) bad('a Wobbler that walks into him no longer hurts'); w.dispose();
}
say(`${fail ? 'FAIL' : 'PASS'} poundCrowd: ${tried} pounds and stomps onto crowds, ${landed} of ${RUNS} pounds onto chasing Wobblers`); process.exit(fail ? 1 : 0);
