// The Discus (src/systems/discus.js), played in the real World with real button presses: how far it goes and how soon it is back, holding it
// out, bouncing off it (once in the air), the throw that holds him up, what it hits, takes and stops at, every other throw, and that it never
// gets lost: weapon put down, death, rewind, a planet underfoot, Lass, slow and fast frames.
//   node dev/qa/successor/discus.test.mjs
import { engine, installDomStub, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); installDomStub(); // some pieces have painted pictures
let fail = 0; const ok = (n, c, d = '') => { if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${d !== '' ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 });
const FLOOR = part('block', [0, -1, 0], [80, 1, 80]);
async function play(parts = [], { who = 'lad', fps = 60, floor = [FLOOR], start = [0, 0, 0], settings = {} } = {}) {
  const w = await makeWorld({ version: 1, name: 'discus', settings: { killY: -40, ...settings }, parts: [{ ...part('start', start), props: { who } }, ...floor, ...parts] }), si = stubInput(); setInput(w, si);
  const p = w.player, dt = 1 / fps; w.ctx.equipment.give('discus');
  const g = { w, si, p, get s() { const d = p.loadout._discus; return d?.out ? d.shot : null; }, get d() { return p.loadout._discus; }, errors: 0,
    tick(n, f) { for (let i = 0; i < n; i++) { w.camera.yaw = 0; w.update(dt); for (const k of ['jump', 'attack', 'action', 'crouch', 'spin', 'drop']) if (si[k]) { si[k].pressed = si[k].released = false; } if (f?.(i)) return i + 1; } return n; },
    down(k) { (si[k] ||= {}).pressed = true; si[k].held = true; }, up(k) { si[k].held = false; si[k].released = true; }, tap(k) { this.down(k); this.tick(1); this.up(k); },
    sec: (s) => Math.round(s * fps), home() { return this.tick(this.sec(4), () => !this.s) / fps; } };
  si.spin ||= { pressed: false, held: false, released: false }; g.tick(30); return g;
}
const ahead = (g) => g.s.pos.clone().sub(g.p.pos);

for (const who of ['lad', 'lass']) {
  const g = await play([], { who }), A = g.p.model.lad;
  g.down('crouch'); g.tick(25);
  const planted = A.hands[0].tag === 'floor' && A.hands[1].tag === 'disc';
  g.si.move.z = 1; g.tick(25);
  const crawling = A.hands[0].tag === 'floor';
  g.up('crouch'); g.tick(35);
  ok(who + ' keeps the free hand on the ground when crouched and swings it when walking with a discus',
    planted && crawling && g.p.state === 'run' && !(A.hands[0].on && A.hands[0].tag === 'balance'));
  g.w.dispose();
}

for (const [who, fps] of [['lad', 60], ['lass', 60], ['lad', 30], ['lad', 144]]) {
  const g = await play([], { who, fps }); g.down('attack'); g.tick(1); const first = g.s; g.up('attack'); let far = 0, t = 1; t += g.tick(g.sec(3), () => { if (!g.s) return true; far = Math.max(far, ahead(g).z); });
  ok(`${who} at ${fps} fps: it leaves his hand in the very frame of the press, goes 7 to 8.5 m and is back within a second`, first && far > 7 && far < 8.5 && t / fps < 1, `${far.toFixed(1)} m, ${(t / fps).toFixed(2)} s`);
  g.down('attack'); g.tick(g.sec(1.9)); const out = g.s?.mode; t = g.tick(g.sec(3), () => !g.s) / fps + 1.9; ok(`${who} at ${fps} fps: held, it stays out for two seconds and then comes back by itself`, out === 'hover' && t > 2.2 && t < 2.9, t.toFixed(2)); g.w.dispose();
}
{
  const g = await play(); g.si.move.x = 1; g.tap('attack'); g.tick(8); ok('it goes the way the stick points, at once', ahead(g).x < -3 && Math.abs(ahead(g).z) < 0.5); g.home(); g.si.move.x = 0; g.tick(30);
  g.si.move.z = 1; g.tick(40); const v = g.p.hSpeed; g.tap('attack'); g.tick(6); ok('throwing does not slow his run', g.p.hSpeed > v - 0.05, g.p.hSpeed.toFixed(2)); g.w.dispose();
}
{ // bounce
  const g = await play(); let top = 0; const { p } = g;
  g.down('attack'); g.tick(25); g.si.move.z = 1; let went = g.tick(90, () => p.state === 'bounce'); ok('running into it while it is held out bounces him off the ground', went < 90, p.pos.z.toFixed(1));
  g.si.move.z = 0; const y0 = p.pos.y; g.tick(60, () => { top = Math.max(top, p.pos.y); }); ok('about three metres up', top - y0 > 2.6 && top - y0 < 3.4, (top - y0).toFixed(2)); g.up('attack'); g.home(); g.tick(60);
  // jump, throw, dive, bounce, throw, dive
  g.si.move.z = 1; g.tick(30); const z0 = p.pos.z; g.down('jump'); g.tick(14); g.down('attack'); g.tick(14); g.up('jump'); g.tap('action');
  went = g.tick(60, () => p.state === 'bounce'); ok('jump, throw, dive: he bounces off it in the air', went < 60 && p.pos.y > 1, `${p.pos.y.toFixed(1)} m up, ${(p.pos.z - z0).toFixed(1)} m on`);
  g.tick(16); g.up('attack'); g.tick(3); g.down('attack'); g.tick(3); ok('it is back in time to be thrown again on the way up', g.s && g.d.lifted, g.s?.mode); g.tick(12); g.tap('action');
  went = 0; g.tick(90, () => { if (p.state === 'bounce') went++; return p.grounded; }); ok('and a second bounce in one time in the air is not given', !went); ok('the whole chain covers a wide gap', p.pos.z - z0 > 16, (p.pos.z - z0).toFixed(1) + ' m');
  g.up('attack'); g.up('action'); g.si.move.z = 0; g.home(); g.tick(40); g.down('jump'); g.tick(12); g.down('attack'); g.tick(14); g.up('jump'); g.si.move.z = 1; g.tap('action'); went = g.tick(60, () => p.state === 'bounce'); ok('on the ground he gets it back', went < 60); g.up('attack'); g.w.dispose();
}
{ // the throw in the air holds him up
  const air = async (n) => { const g = await play(); g.down('jump'); g.tick(24); let t = 0; for (let i = 0; i < 120; i++) { if (i === 0 && n || i === 26 && n > 1) { g.up('attack'); g.down('attack'); g.tick(1); g.up('attack'); } else g.tick(1); t++; if (g.p.grounded) break; } g.w.dispose(); return t / 60; };
  const a = await air(0), b = await air(1), c = await air(2); ok('a throw in the air holds him up a little, only the first', b - a > 0.15 && b - a < 0.6 && c - b < 0.06, [a, b, c].map((v) => v.toFixed(2)).join(' '));
}
{ // foes, props, treasure
  const g = await play([part('enemy_walker', [0, 0, 6]), part('coin', [0, 0, 3]), part('coin', [0, 0, 5]), part('coin_line', [0, 0.4, 4]), part('gear_bow', [0, 0, 4]), part('punching_bag', [-7, 0, 0])]), foe = g.w.entities.find((e) => e.isEnemy), had = g.w.game?.coins ?? g.w.ctx.game.coins;
  let blows = 0; const f = foe.onHit; foe.onHit = function (...a) { blows++; return f.apply(this, a); }; g.tap('attack'); g.home();
  ok('it strikes a foe', blows > 0 && (foe.dead || foe.dying || foe.hp < (foe.maxHp ?? 9)), blows); ok('it takes the coins on its way, single ones and a row', g.w.ctx.game.coins - had === 7, g.w.ctx.game.coins - had); ok('and leaves another weapon lying', !g.w.ctx.equipment.has('bow')); g.w.dispose();
}
{
  const g = await play([part('punching_bag', [0, 0, 7])]), bag = g.w.entities.find((e) => e.part?.type === 'punching_bag'); let blows = 0; const f = bag.onHit; bag.onHit = function (...a) { blows++; return f.apply(this, a); };
  g.down('attack'); g.tick(110); g.up('attack'); ok('spinning in a foe it strikes again and again, with a pause between', blows >= 3 && blows <= 6, blows); g.w.dispose();
}
{
  const g = await play([part('enemy_flyer', [5, 1.5, 7])]), foe = g.w.entities.find((e) => e.isEnemy); foe.update = () => {}; let blows = 0; const f = foe.onHit; foe.onHit = function (...a) { blows++; return f.apply(this, a); };
  g.tap('attack'); g.tick(22); const before = blows; g.tap('attack'); g.tick(25); ok('attack while it is out: it goes for a foe to the side', !before && blows > 0, `${before} ${blows}`); g.home();
  g.p.pos.set(-20, 0, 0); g.tap('attack'); g.tick(24); g.tap('attack'); g.tick(4); ok('with none about it comes straight home', g.s?.mode === 'back', g.s?.mode); g.w.dispose();
}
{ // walls
  const g = await play([part('block', [0, 0, 5], [8, 4, 1])]); g.down('attack'); g.tick(24); ok('head-on into a wall it stops there', g.s?.mode === 'hover' && ahead(g).z < 4.3 && ahead(g).z > 3.6, ahead(g).z.toFixed(2)); g.up('attack'); g.home();
  g.p.pos.set(0, 0, 4.05); g.tick(5); g.p.yaw = 0; g.tap('attack'); let through = 0; g.tick(60, () => { if (g.s?.pos.z > 4.6) through++; return !g.s; }); ok('thrown with his nose to the wall it stays on his side', !through);
  g.p.pos.set(-3, 0, 1); g.tick(5); g.p.yaw = 0.9; g.tap('attack'); g.tick(18); ok('at a slant it slides along', g.s && g.s.pos.x > 1 && g.s.pos.z < 4.6, `${g.s?.pos.x.toFixed(1)} ${g.s?.pos.z.toFixed(1)}`); g.w.dispose();
}
{
  const g = await play([part('brick_block', [0, 0.4, 5]), part('wooden_crate', [6, 0, 0]), part('mystery_box', [-6, 0.4, 0])]), by = (t) => g.w.entities.find((e) => e.part?.type === t); g.tap('attack'); g.tick(12); ok('it goes through a brick block', !by('brick_block') || by('brick_block').broken || by('brick_block').alive === false); g.home();
  const box = by('mystery_box'); let asked = 0; const f = box.onHit; box.onHit = function (...a) { asked++; return f.apply(this, a); }; g.p.yaw = -Math.PI / 2; g.tap('attack'); g.home(); ok('it knocks on an item box, once', asked === 1, asked); g.w.dispose();
}
{ // the other throws
  const g = await play([part('coin', [0, 5, 0])]), { p } = g, had = g.w.ctx.game.coins; g.down('crouch'); g.tick(12); g.tap('attack'); g.up('crouch'); let up = 0; g.tick(60, () => { if (!g.s) return true; up = Math.max(up, ahead(g).y); }); ok('crouching still: straight up', up > 5 && up < 7.5, up.toFixed(1)); ok('and it brings a coin down', g.w.ctx.game.coins > had);
  g.tick(30); g.si.move.z = 1; g.tick(30); g.down('crouch'); g.tick(3); const z = p.pos.z; g.tap('attack'); let low = 0, far = 0; g.tick(90, () => { if (!g.s) return true; if (g.s.mode === 'roll') { low = Math.max(low, g.s.pos.y); far = Math.max(far, g.s.pos.z - z); } }); g.up('crouch'); ok('crouching on the move: it rolls along the ground, farther than a throw', low < 0.5 && far > 9, `${far.toFixed(1)} m, ${low.toFixed(2)} high`); g.w.dispose();
}
{
  const g = await play([1, 2, 3, 4].map((i) => part('punching_bag', [Math.sin(i * 1.57) * 2.4, 0, Math.cos(i * 1.57) * 2.4]))), hit = new Set(); for (const e of g.w.entities) if (e.part?.type === 'punching_bag') { const f = e.onHit; e.onHit = function (h, c) { if (h.source?.id === 'discus') hit.add(e); return f.call(this, h, c); }; }
  g.down('spin'); g.tick(3); g.up('spin'); const st = g.p.state; g.tap('attack'); const m = g.s?.mode; g.home(); ok('out of a spin it sweeps all round him, with no wait', st === 'spin' && m === 'spin' && hit.size === 4, `${st} ${m} ${hit.size}`); g.w.dispose();
}
{
  const g = await play(); for (let i = 0; i < 3; i++) { g.tap('attack'); if (i === 2) ok('the third throw in a row is the big one', g.s.big && g.s.damageMul === 2); g.home(); g.tick(4); }
  g.tap('attack'); g.tick(60, () => g.s?.mode === 'back'); const one = g.s; g.tap('attack'); const n = g.tick(30, () => g.s && g.s !== one); ok('a press while it flies home throws it again at the catch', n < 25, n + ' frames'); g.w.dispose();
}
{ // two buttons at once, in either order and up to a tenth of a second apart
  const N = (g) => g.w.entities.filter((e) => e.part?.type === 'punching_bag'), ring = [1, 2, 3, 4].map((i) => part('punching_bag', [Math.sin(i * 1.57) * 2.4, 0, Math.cos(i * 1.57) * 2.4]));
  for (const [first, second, gap] of [['attack', 'spin', 0], ['attack', 'spin', 4], ['attack', 'spin', 7], ['spin', 'attack', 4]]) for (const air of [false, true]) {
    const g = await play(ring), hit = new Set(); for (const e of N(g)) { const f = e.onHit; e.onHit = function (h, c) { if (h.source?.id === 'discus') hit.add(e); return f.call(this, h, c); }; }
    if (air) { g.down('jump'); g.tick(10); } g.down(first); if (gap) g.tick(gap); g.down(second); g.tick(2); const m = g.s?.mode, st = g.p.state; g.up('attack'); g.up('spin'); let jump = 0, last = g.s?.pos.clone(); g.tick(100, () => { if (!g.s) return true; if (g.s.mode === 'spin') jump = Math.max(jump, g.s.pos.distanceTo(last)); last = g.s.pos.clone(); });
    ok(`${first} then ${second} ${gap} frames later${air ? ', in the air' : ''}: the sweep, without starting a spin first`, m === 'spin' && (air || hit.size === 4) && (first === 'spin' || !/spin/.test(st)) && jump < 1.2, `${m} ${st} hits ${hit.size}, longest step ${jump.toFixed(2)} m`); g.w.dispose();
  }
  const g = await play(); g.tap('spin'); g.tick(2); ok('spin alone is still a spin', g.p.state === 'spin' && !g.s); g.tick(60); g.down('attack'); g.tick(25); g.tap('spin'); g.tick(1); ok('and so it is while the disc is held out', g.p.state === 'spin' && g.s?.mode === 'hover'); g.w.dispose();
}
{ // crouch and both buttons: down, and round him on the ground
  const orders = [['crouch', 'attack', 'spin'], ['attack', 'spin', 'crouch'], ['spin', 'attack', 'crouch'], ['crouch', 'spin', 'attack'], ['attack', 'crouch', 'spin'], ['spin', 'crouch', 'attack']];
  for (const air of [true, false]) for (const keys of orders) for (const gap of [0, 3]) {
    if (!air && gap && keys[0] !== 'crouch') continue; // standing, he crouches first
    const g = await play([1, 2, 3, 4].map((i) => part('punching_bag', [Math.sin(i * 1.57) * 3, 0, Math.cos(i * 1.57) * 3]))), { p } = g, hit = new Set(); for (const e of g.w.entities) if (e.part?.type === 'punching_bag') { const f = e.onHit; e.onHit = function (h, c) { if (h.source?.id === 'discus') hit.add(e); return f.call(this, h, c); }; }
    if (air) { g.down('jump'); g.tick(12); } for (const k of keys) { g.down(k); if (gap) g.tick(gap); } g.tick(1); for (const k of keys) g.up(k); let pound = 0, ring = 0, high = 0, turn = 0, last = null, step = 0, was = null;
    g.tick(110, () => { if (/^pound/.test(p.state) && (air && gap < 1)) pound++; const s = g.s; if (!s) return true; if (s.mode === 'ring') { ring++; high = Math.max(high, s.pos.y); const x = s.pos.x - p.pos.x, z = s.pos.z - p.pos.z, a = Math.atan2(x, z); if (last != null && Math.hypot(x, z) > 0.5) { let d = a - last; d = Math.atan2(Math.sin(d), Math.cos(d)); turn += d; } last = a; if (was) step = Math.max(step, was.distanceTo(s.pos)); was = s.pos.clone(); } });
    ok(`${air ? 'in the air' : 'standing'}, ${keys.join(', ')}${gap ? ' one after the other' : ' together'}: it goes round him on the ground`, ring > 40 && !pound && high < 0.35 && Math.abs(turn) > 9 && hit.size === 4 && step < 1.3 && !g.s && p.grounded, `${ring} frames, ${(turn / 6.28).toFixed(1)} turns, ${high.toFixed(2)} high, hit ${hit.size}, longest step ${step.toFixed(2)}, ${p.state}`); g.w.dispose();
  }
  const g = await play([part('block', [2, 0, 0], [1, 3, 12])]); g.down('crouch'); g.tick(8); g.down('spin'); g.down('attack'); let through = 0; g.tick(110, () => { if (g.s?.mode === 'ring' && g.s.pos.x > 1.5) through++; }); ok('a wall holds the ring in', !through && g.s?.mode === 'hover', `${through} ${g.s?.mode}`); g.w.dispose();
}
{ // straight down
  for (const [first, second, gap] of [['crouch', 'attack', 0], ['crouch', 'attack', 5], ['crouch', 'attack', 9], ['attack', 'crouch', 5]]) for (const fps of [60, 30]) {
    const g = await play([part('punching_bag', [0, 0, 9])], { fps }), { p } = g, G = Math.round(gap * fps / 60); let pounds = 0, blows = 0; const bag = g.w.entities.find((e) => e.part?.type === 'punching_bag'), f = bag.onHit; bag.onHit = function (h, c) { if (h.source?.id === 'discus') blows++; return f.call(this, h, c); };
    g.si.move.z = 1; g.down('jump'); g.tick(g.sec(0.25)); const run = p.hSpeed; g.down(first); if (G) g.tick(G); g.down(second); g.tick(1); g.up('attack'); g.up('crouch'); const m = g.s?.mode; g.si.move.z = 0; let low = 9, far = 0; const z0 = p.pos.z; g.tick(g.sec(1.2), () => { if (/^pound/.test(p.state)) pounds++; if (g.s) { low = Math.min(low, g.s.pos.y); far = Math.max(far, g.s.pos.z - z0); } return !g.s; });
    ok(`in the air, ${first} then ${second} ${gap} frames of 60 later, at ${fps} fps: straight down and off along the ground, no pound`, /down|roll/.test(m) && !pounds && low < 0.3 && far > 7 && blows > 0, `${m}, ${low.toFixed(2)} high, ${far.toFixed(1)} m, speed ${run.toFixed(1)}, blows ${blows}`); g.w.dispose();
  }
  const g = await play(), { p } = g; g.down('jump'); g.tick(15); g.down('crouch'); g.tick(4); ok('crouch alone in the air is the ground pound, disc in hand', p.state === 'pound' && !g.s); g.tick(60); ok('and it lands', /poundLand|crouch|idle/.test(p.state) && !g.s, p.state); g.up('crouch'); g.tick(40);
  g.up('jump'); g.down('jump'); g.tick(22); g.down('crouch'); g.tick(13); const st = p.state, ph = p.poundPhase; g.tap('attack'); g.up('crouch'); let seen = new Set(), land = 0; g.tick(60, () => { if (p.state === 'poundLand') land++; if (g.s) seen.add(g.s.mode); }); ok('attack in the fall of a pound: he lands it, and the disc rolls off', st === 'pound' && ph === 1 && land > 0 && seen.has('roll') && !seen.has('down'), `${st} ${ph} ${[...seen]}`); g.w.dispose();
  const h = await play([], { floor: [part('block', [0, 29, 0], [6, 1, 6])], start: [0, 30, 0] }); h.p.pos.set(0, 31.5, 20); h.p.vel.set(0, 6, 0); h.tick(2); h.down('crouch'); h.down('attack'); h.tick(1); h.up('crouch'); const y = h.p.pos.y; h.tick(28); const d = h.s && y - h.s.pos.y; ok('over nothing at all it stops below him and hovers', h.s?.mode === 'hover' && d > 11 && d < 16, `${h.s?.mode} ${d?.toFixed(1)}`); h.up('attack'); h.w.dispose();
  const j = await play([part('enemy_walker', [0, 0, 0])], { start: [6, 0, 0] }), foe = j.w.entities.find((e) => e.isEnemy); foe.update = () => {}; let b = 0; const f = foe.onHit; foe.onHit = function (...a) { b++; return f.apply(this, a); }; j.p.pos.set(0, 4, 0); j.p.vel.set(0, 0, 0); j.p.setState('fall'); j.tick(1); j.down('crouch'); j.down('attack'); j.tick(12); ok('it hits what is under him', b > 0, b); j.w.dispose();
}
{ // it turns, in every kind of throw
  const g = await play(), turned = {}; for (const [n, go] of [['out', () => g.tap('attack')], ['spin', () => { g.down('spin'); g.tap('attack'); g.up('spin'); }], ['up', () => { g.down('crouch'); g.tick(10); g.tap('attack'); g.up('crouch'); }]]) { go(); const s = g.s; let last = s.spinNode.rotation.y, same = 0, all = 0; g.tick(80, () => { if (!g.s) return true; all++; if (Math.abs(s.spinNode.rotation.y - last) < 0.05) same++; last = s.spinNode.rotation.y; }); turned[n] = all > 10 && !same; g.tick(30); }
  ok('it turns all the time it is in the air', Object.values(turned).length === 3 && Object.values(turned).every(Boolean), JSON.stringify(turned)); g.w.dispose();
}
{ // the skilled moves: every one has to work over a wide range of timings, so that it is his skill that decides
  const watch = (g) => { const B = [], o = g.p.bounce; g.p.bounce = function (...a) { B.push(g.p.pos.y); return o.apply(this, a); }; return B; };
  const overhead = async (wait = 14) => { const g = await play(), B = watch(g); g.down('crouch'); g.tick(4); g.down('attack'); g.tick(3); g.up('crouch'); g.tick(wait); g.down('jump'); g.tick(60, () => B.length); g.up('jump'); return { g, B, p: g.p }; };
  let n = 0; for (const wait of [2, 14, 30, 60]) { const { g, B } = await overhead(wait); n += B.length; g.w.dispose(); } ok('thrown overhead and held, a plain jump reaches it and bounces', n === 4, n);
  n = 0; let all = 0; for (const t of [2, 12, 24, 32]) for (const d of [10, 18, 26]) { const { g, B, p } = await overhead(); g.up('attack'); g.si.move.z = 1; g.tick(t); g.down('attack'); g.tick(d); g.tap('action'); g.tick(60, () => B.length > 1 || p.grounded); all++; if (B.length === 2) n++; g.w.dispose(); } ok('and from there: thrown ahead, held, dived onto, a second bounce', n === all, `${n} of ${all} timings`);
  { const { g, B, p } = await overhead(); for (let i = 0; i < 3; i++) { g.up('attack'); g.si.move.z = 1; g.tick(12); g.down('attack'); g.tick(10); g.tap('action'); g.tick(40, () => B.length > i + 1); } ok('never a third', B.length === 2, B.length); g.w.dispose(); }
  n = 0; for (const t of [2, 6, 10, 16, 22]) for (const dive of [0, 8]) { const g = await play(), B = watch(g); g.si.move.z = 1; g.tick(30); g.down('crouch'); g.tick(3); g.down('jump'); g.tick(3); g.up('crouch'); g.tick(t); g.down('attack'); if (dive) { g.tick(dive); g.tap('action'); } g.tick(70, () => B.length || g.p.grounded); if (B.length) n++; else console.log('    long jump', t, dive, g.s?.kind); g.w.dispose(); } ok('a long jump, thrown ahead, with and without a dive, bounces: the crouch that began it is no throw downward', n >= 9, n + ' of 10');
  { const g = await play([part('block', [0, 0, 3], [10, 14, 1])]), B = watch(g); g.si.move.z = 1; g.down('jump'); g.tick(16); g.up('jump'); g.down('attack'); g.tick(12, () => B.length); let kick = 0; g.tick(60, () => { if (g.p.state === 'wallslide' && !kick) { kick = 1; g.down('jump'); } return g.p.state === 'walljump'; }); ok('thrown at a wall beside him he bounces at once, and can kick off the wall after it', B.length === 1 && g.p.state === 'walljump'); g.w.dispose(); }
  const rise = {}; for (const st of ['fall', 'pound']) { const g = await play(), B = watch(g), { p } = g; g.down('attack'); g.tick(25); const d = g.s.pos; p.pos.set(d.x, 4.5, d.z); p.vel.set(0, 0, 0); p._apiMoved = true; p.setState('fall'); g.tick(1); if (st === 'pound') { g.tick(3); g.down('crouch'); } g.tick(60, () => B.length); const y = p.pos.y; let top = y; g.tick(60, () => { top = Math.max(top, p.pos.y); }); rise[st] = top - y; g.w.dispose(); } ok('a pound onto it sends him higher', rise.pound > rise.fall + 0.6, JSON.stringify(rise));
}
{ // crouch and attack together on the move: only a throw along the ground, at full speed
  for (const sprint of [false, true]) for (const [a, b, gap] of [['crouch', 'attack', 0], ['crouch', 'attack', 6], ['attack', 'crouch', 6]]) {
    const g = await play(), { p } = g; g.si.run ||= { pressed: false, held: false, released: false }; g.si.run.held = sprint; g.si.move.z = 1; g.tick(70); const v = p.hSpeed; g.down(a); if (gap) g.tick(gap); g.down(b); let low = 99, m = new Set(), after = 0; g.tick(50, (i) => { if (i > 0) low = Math.min(low, p.hSpeed); if (g.s) m.add(g.s.mode); if (/crouch/.test(p.state) && i > 0) after++; });
    ok(`${sprint ? 'running' : 'walking'}, ${a} then ${b} ${gap} frames later, both kept down: it rolls and he does not slow down`, m.has('roll') && low > v - 0.1 && !after, `${v.toFixed(1)} then never under ${low.toFixed(1)}, ${[...m]}`);
    g.up('crouch'); g.up('attack'); g.tick(5); g.down('crouch'); g.tick(60); ok('  and crouch, pressed again, makes him crawl', p.state === 'crouch', p.state); g.w.dispose();
  }
}
{ // straight up it stands on its edge, whichever button came first
  for (const [a, b, gap] of [['crouch', 'attack', 3], ['attack', 'crouch', 4]]) { const g = await play(); g.down(a); g.tick(gap); g.down(b); g.tick(26); const s = g.s, n = new THREE.Vector3(0, 1, 0).applyQuaternion(s.tilt.getWorldQuaternion(new THREE.Quaternion())), at = s.pos.clone().sub(g.p.pos); ok(`${a} then ${b}, standing: overhead, on its edge`, s.mode === 'hover' && Math.abs(n.y) < 0.08 && at.y > 4 && Math.hypot(at.x, at.z) < 0.3, `lid ${n.toArray().map((v) => v.toFixed(2))}, at ${at.toArray().map((v) => v.toFixed(1))}`); g.w.dispose(); }
}
{ // what his animations are told, the same for every disc weapon
  const { allWeapons } = await import('../../../src/systems/api.js'), discs = allWeapons().filter((r) => r.control && r.tags?.includes('disc'));
  ok('every disc weapon that is thrown like the Discus is held like one (grip: disc)', discs.length > 0 && discs.every((r) => r.grip === 'disc'), discs.map((r) => r.id).join());
  const g = await play(), L = () => g.p.model.discLive; g.tick(1); ok('in his hand: not out', L() && !L().out);
  g.down('attack'); g.tick(1); const a = { ...L() }; g.tick(24); const b = { ...L() }, at = L().at.distanceTo(g.s.center(new THREE.Vector3())); g.up('attack'); g.home(); g.tick(1); const c = L();
  ok('thrown, waiting with the button held, and caught are all told', a.out && a.kind === 'out' && a.thrown < 0.05 && b.mode === 'hover' && b.held && b.thrown > 0.35 && at < 0.3 && !c.out && c.caught < 0.05, `${b.mode}, ${at.toFixed(2)} m, ${c.caught.toFixed(2)} s`); g.w.dispose();
}
{ // never lost
  const g = await play(), { w, p } = g, eq = w.ctx.equipment, gone = () => !w.entities.some((e) => e.part?.type === 'discus_shot' && e.alive !== false);
  g.down('attack'); g.tick(25); ok('his hand is empty while it is out', p.model.held.getObjectByName('disc').visible === false && p.model.held.visible); g.tap('drop'); g.up('attack'); g.tick(3); ok('put down while it flies: it does not stay in the air', gone() && !eq.has('discus')); w.dispose();
  const h = await play(); h.down('attack'); h.tick(25); h.p.kill?.('test'); h.tick(3); ok('it goes when he dies', !h.s); h.up('attack'); h.tick(150); h.tap('attack'); h.tick(5); ok('and he has it again when he is back', !!h.s); h.home(); h.tick(3); ok('and in his hand', h.p.model.held.getObjectByName('disc').visible);
  h.down('attack'); h.tick(20); h.p.pos.set(200, 0, 0); h.tick(3); ok('it does not stay behind when he is carried off', !h.s); h.w.dispose();
}
{ // on a planet
  const g = await play([part('gravity_planetoid', [0, 0, 0], [2, 2, 2])], { floor: [], start: [0, 33, 0] }), { p } = g; g.tick(90); const C = new THREE.Vector3(0, 16, 0), alt = (v) => v.distanceTo(C); ok('he stands on the planet', p.grounded, alt(p.pos).toFixed(1));
  p.pos.set(17, 16, 0); g.tick(120); const base = alt(p.pos), side = p.pos.clone().sub(C).normalize(); ok('and on its side', p.grounded && side.y < 0.5, side.y.toFixed(2));
  const from = p.pos.clone(); g.down('attack'); g.tick(24); const a = g.s && alt(g.s.pos) - base, d = g.s && g.s.pos.distanceTo(from); ok('there it flies level with the ground under him', g.s?.mode === 'hover' && a > 0 && a < 2.6 && d > 6, `${a?.toFixed(2)} up, ${d?.toFixed(1)} away`);
  g.si.move.z = 1; const went = g.tick(100, () => p.state === 'bounce'); ok('and he can bounce off it there', went < 100); g.up('attack'); ok('and it comes home', g.home() < 3); g.w.dispose();
}
console.log(fail ? `${fail} failed` : 'all ok'); process.exit(fail ? 1 : 0);
