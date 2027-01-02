// The little stage of Lad's moves menu: a real play World (same controller, model and pieces as a level) on its own small canvas, with a
// script pressing the buttons. So what the menu shows is what the level will do, follow-ups and jump sizes included.
//
//   const st = await createStage(canvas, app)     // loads the play chunk and the few pieces it needs
//   st.show('dive', moveset, { gravity })          // loop a move (SHOWS), a follow-up ('longJump>airSpin') or a jump on the ruler
//                                                  // ('ruler:longJump': a flat side view with the take-off at a fixed spot)
//   st.frame({ left, right, bottom, top })          // the ruler's window, in metres around the take-off
//   st.onFrame = (info) => {}                      // { keys: ['jump'], doing, done, pos }
//   st.shot('dive', 220, 160)                      // a still of the move at its most telling moment (data URL, clear background)
//   st.dispose()
import * as THREE from 'three';
import { registry } from '../../registry.js';
import { kit } from '../../gfx/meshkit.js';

let pid = 0;
const P = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: 'mv' + pid++, type, pos, rot: 0, yaw: 0, scale, props });
const slab = (x, z, w, d, top = 0, h = 1) => P('terrain_block', [x, top - h, z], [w / 8, h, d / 8]);
// Lad starts at z = 0 and goes toward +z (to the right in the side view)
const foe = (z, x = 0) => P('enemy_walker', [x, 0, z], [1, 1, 1], { behavior: 'stand', speed: 0, chase: false, patrol: 0 });
const SETS = {
  foes: () => [slab(0, 34, 8, 120), foe(3.4)],
  pair: () => [slab(0, 34, 8, 120), foe(3.4), foe(1.0)],
  line: () => [slab(0, 34, 8, 120), foe(3.4), foe(4.6, 0.5), foe(5.6, -0.4)],
  ring: () => [slab(0, 34, 8, 120), foe(3.5), foe(2.2, 1.1), foe(2.3, -1.1)],
  flat: () => [slab(0, 34, 8, 120)],
  walls: () => [slab(0, 6, 10, 30), slab(0, 9.4, 8, 3, 12, 12), slab(0, 2.2, 8, 3, 12, 9.4)],
  wall: () => [slab(0, 16, 10, 60), slab(0, 9.4, 8, 3, 9, 9)],
  ledge: () => [slab(0, 6, 10, 26), slab(0, 9, 8, 6, 3.3, 3.3)],
  climb: () => [slab(0, 6, 10, 26), slab(0, 8.4, 8, 4, 5, 5), P('ladder', [0, 0, 6.1], [1, 5 / 4, 1])],
  pool: () => [slab(0, -7, 14, 14, 0, 3), P('water_block', [0, -4.2, 11.8], [3.5, 4, 5.9]), slab(0, 12, 14, 24, -4.2, 1), slab(0, 27, 14, 8, 0, 3)],
  brink: () => [slab(0, -3, 14, 14, 0, 3), P('water_block', [0, -2, 6.5], [2.5, 5, 2.5]), slab(0, 14, 14, 20, -5, 1)], // water that reaches out over a drop
};

const KEYS = ['jump', 'crouch', 'action', 'dive', 'respawn', 'attack', 'spin', 'run', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe'];
const btn = () => ({ pressed: false, held: false, released: false });
function scripted(real) {
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, usingGamepad: false, usingTouch: false, poll() {}, dispose() {}, resetForSpawn() {} };
  for (const k of new Set([...KEYS, ...Object.keys(real || {}).filter((n) => real[n] && typeof real[n] === 'object' && 'pressed' in real[n] && 'held' in real[n])])) i[k] = btn();
  const all = Object.keys(i).filter((k) => i[k] && typeof i[k] === 'object' && 'pressed' in i[k]);
  i.clearEdges = () => { for (const k of all) i[k].pressed = i[k].released = false; i.moveTap.x = i.moveTap.z = 0; };
  i.up = (k) => { if (i[k].held) i[k].released = true; i[k].held = false; }; i.allUp = () => { for (const k of all) i.up(k); i.move.x = i.move.z = 0; };
  i.down = (k) => { i[k].pressed = true; i[k].held = true; };
  i.spinKey = real?.spin && 'pressed' in real.spin ? 'spin' : 'attack'; // the spin has a button of its own once the new controls are in
  return i;
}

// ---------------------------------------------------------------- scripts (generators: one yield = one frame)
// a = { p: player, i: input, go(z), tap(key), hold(key), up(key), wait(s), until(fn, max) }
// up to the foe and tough enough for a whole combo; then the presses of one, each in time (R attack, S crouch + attack)
function* near(a) { for (const e of a.p.ctx.worldRef.entities) if (e.isEnemy) e.hp = Math.max(e.hp, 4); a.go(1); yield* a.until(() => a.p.pos.z > 2.1, 1); a.go(0); yield* a.wait(0.25); }
function* combo(a, seq) { for (const c of seq) { if (c === 'S') a.hold('crouch'); a.tap('attack'); yield* a.wait(0.05); a.up('crouch'); yield* a.wait(c === 'S' ? 0.31 : 0.26); } }
function* runUp(a, s = 0.55) { a.go(1); yield* a.wait(s); }
function* hop(a) { a.hold('jump'); yield* a.until(() => !a.p.grounded, 0.3); }
function* fly(a) { yield* a.until(() => a.p.vel.y < 3, 1); a.up('jump'); }
function* land(a, max = 3) { yield* a.until(() => a.p.grounded, max); a.allUp(); yield* a.wait(0.55); }
const TAKEOFF = {
  *jump(a) { yield* runUp(a); yield* hop(a); },
  *double(a) { yield* runUp(a); a.p.chain = 1; a.p.sinceLand = 0; a.p._chainDir = null; yield* hop(a); },
  *triple(a) { yield* runUp(a); a.p.chain = 2; a.p.sinceLand = 0; a.p._chainDir = null; yield* hop(a); },
  *longJump(a) { yield* runUp(a); a.hold('crouch'); a.hold('jump'); yield* a.until(() => !a.p.grounded, 0.3); a.up('crouch'); },
  *backflip(a) { a.p.yaw = Math.PI; yield* a.wait(0.35); a.hold('crouch'); yield* a.wait(0.18); a.hold('jump'); yield* a.until(() => !a.p.grounded, 0.3); a.up('crouch'); },
  *sideflip(a) { a.go(-1); yield* a.wait(0.5); a.go(1); yield; yield; a.hold('jump'); yield* a.until(() => !a.p.grounded, 0.3); },
  *twirl(a) { yield* runUp(a, 0.45); a.spin(); yield* a.wait(0.07); a.hold('jump'); yield* a.until(() => a.p.state === 'twirl', 0.2); },
  *poundJump(a) { yield* hop(a); yield* a.wait(0.2); a.up('jump'); a.tap('crouch'); yield* a.until(() => a.p.state === 'poundLand', 2); yield* a.wait(0.05); a.hold('jump'); yield* a.until(() => a.p.state === 'poundjump', 0.3); },
  *airJump(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.p.airJumpsLeft = Math.max(1, a.p.airJumpsLeft); a.hold('jump'); yield; yield; },
  *wallKick(a) { yield* a.until(() => { a.go(1); return a.p.pos.z > 4.2; }, 1.5); yield* hop(a); yield* a.until(() => a.p.wallT < 0.05 && a.p.vel.y < 5, 1.2); a.up('jump'); yield; a.go(-1); a.hold('jump'); yield* a.until(() => a.p.state === 'walljump', 0.3); },
};
// name: { set, run, how }
export const SHOWS = {
  jump: { set: 'flat', *run(a) { yield* TAKEOFF.jump(a); yield* land(a); } },
  doubleJump: { set: 'flat', *run(a) { yield* runUp(a, 0.4); for (let k = 0; k < 2; k++) { yield* hop(a); yield* fly(a); yield* a.until(() => a.p.grounded, 2); } a.allUp(); yield* a.wait(0.5); } },
  tripleJump: { set: 'flat', *run(a) { yield* runUp(a, 0.4); for (let k = 0; k < 3; k++) { yield* hop(a); yield* fly(a); yield* a.until(() => a.p.grounded, 2); } a.allUp(); yield* a.wait(0.6); } },
  longJump: { set: 'flat', *run(a) { yield* TAKEOFF.longJump(a); yield* land(a); } },
  flips: { set: 'flat', *run(a) { yield* TAKEOFF.backflip(a); yield* land(a); a.p.yaw = 0; yield* TAKEOFF.sideflip(a); yield* land(a); } },
  roll: { set: 'flat', *run(a) { yield* runUp(a, 0.35); a.hold('crouch'); yield; a.tap('dive'); yield* a.wait(0.9); a.allUp(); yield* a.wait(0.5); } },
  rollJump: { set: 'flat', *run(a) { yield* runUp(a, 0.35); a.hold('crouch'); yield; a.tap('dive'); yield* a.wait(0.25); a.hold('jump'); yield* a.until(() => !a.p.grounded, 0.3); a.up('crouch'); yield* land(a); } },
  airJump: { set: 'flat', *run(a) { yield* TAKEOFF.airJump(a); yield* land(a); } },
  airSpin: { set: 'flat', *run(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.spin(); yield* land(a); } },
  dive: { set: 'flat', *run(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.tap('dive'); yield* land(a); yield* a.wait(0.4); } },
  groundPound: { set: 'flat', *run(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.go(0); a.tap('crouch'); yield* land(a); } },
  poundJump: { set: 'flat', *run(a) { yield* TAKEOFF.poundJump(a); yield* land(a); } },
  twirl: { set: 'flat', *run(a) { yield* TAKEOFF.twirl(a); yield* land(a, 4); } },
  spin: { set: 'flat', *run(a) { yield* a.wait(0.35); a.spin(); yield* a.wait(0.9); yield* runUp(a, 0.35); a.spin(); yield* a.wait(0.5); a.allUp(); yield* a.wait(0.4); } },
  wallKick: { set: 'walls', *run(a) { yield* TAKEOFF.wallKick(a); a.up('jump'); for (let k = 0; k < 3; k++) { const s = k % 2 ? -1 : 1; yield* a.until(() => a.p.controlLock <= 0, 0.4); a.go(-s); yield* a.until(() => a.p.wallT < 0.05 && a.p.controlLock <= 0, 1); a.up('jump'); yield; a.hold('jump'); yield* a.wait(0.1); } yield* a.wait(0.5); a.allUp(); yield* land(a); } },
  ledgeGrab: { set: 'ledge', *run(a) { yield* runUp(a, 0.42); yield* hop(a); yield* a.until(() => a.p.state === 'ledge', 1.4); a.up('jump'); a.go(0); yield* a.wait(0.6); a.go(1); yield* a.wait(0.9); a.allUp(); yield* a.wait(0.5); } },
  climb: { set: 'climb', *run(a) { a.go(1); yield* a.wait(3); a.allUp(); yield* a.wait(0.4); } },
  run: { set: 'flat', *run(a) { yield* a.wait(0.3); a.go(1); yield* a.wait(0.07); a.go(0); yield* a.wait(0.08); a.go(1); a.hold('run'); yield* a.wait(1.2); a.allUp(); yield* a.wait(0.6); } },
  punch: { set: 'flat', *run(a) { for (let k = 0; k < 2; k++) { yield* a.wait(0.5); a.tap('attack'); } yield* a.wait(0.7); } },
  punchCombo: { set: 'flat', *run(a) { yield* a.wait(0.35); yield* combo(a, 'RRR'); yield* a.wait(0.8); } },
  bigPunch: { set: 'foes', *run(a) { yield* near(a); a.hold('attack'); yield* a.wait(1.2); a.up('attack'); yield* a.wait(1.5); } },
  tornado: { set: 'ring', *run(a) { a.go(1); yield* a.until(() => a.p.pos.z > 1.9, 1); a.go(0); yield* a.wait(0.2); a.hold('attack'); a.hold('spin'); yield* a.wait(1.5); a.up('attack'); a.up('spin'); yield* a.wait(2); } },
  bigKick: { set: 'foes', *run(a) { yield* near(a); a.hold('crouch'); yield* a.wait(0.12); a.hold('attack'); yield* a.wait(1.4); a.up('attack'); a.up('crouch'); yield* a.wait(1.8); } },
  slap: { set: 'foes', *run(a) { a.hold('tiptoe'); a.go(1); yield* a.until(() => a.p.pos.z > 2.1, 2); a.go(0); yield* a.wait(0.25); a.spin(); yield* a.wait(0.8); a.allUp(); yield* a.wait(0.9); } },
  standKick: { set: 'foes', *run(a) { yield* near(a); yield* combo(a, 'RS'); yield* a.wait(1); } },
  burstKick: { set: 'line', *run(a) { yield* near(a); yield* combo(a, 'RRS'); yield* a.wait(1.4); } },
  downPunch: { set: 'foes', *run(a) { yield* near(a); yield* combo(a, 'RSR'); yield* a.wait(1.8); } },
  flipKick: { set: 'pair', *run(a) { yield* near(a); yield* combo(a, 'RSS'); yield* a.wait(1.4); } },
  flyKick: { set: 'foes', *run(a) { yield* a.wait(0.3); a.tap('dive'); a.tap('attack'); yield* a.wait(1.7); } },
  backKick: { set: 'pair', *run(a) { yield* near(a); a.hold('crouch'); yield* a.wait(0.12); a.hold('jump'); yield* a.until(() => a.p.state === 'backflip', 0.3); yield* a.wait(0.06); a.tap('attack'); yield* a.wait(0.2); a.allUp(); yield* a.until(() => a.p.grounded, 2); yield* a.wait(0.8); } },
  runStop: { set: 'flat', *run(a) { yield* a.wait(0.3); a.go(1); a.hold('run'); yield* a.wait(0.9); a.allUp(); yield* a.wait(1); } },
  airPunch: { set: 'flat', *run(a) { yield* TAKEOFF.jump(a); yield* a.wait(0.12); a.tap('attack'); yield* a.wait(0.2); a.tap('attack'); yield* land(a); } },
  sweepKick: { set: 'ring', *run(a) { a.go(1); yield* a.until(() => a.p.pos.z > 1.9, 1); a.go(0); yield* a.wait(0.25); a.hold('crouch'); yield* a.wait(0.12); a.tap('attack'); yield* a.wait(0.3); a.up('crouch'); yield* a.wait(1.2); } },
  spinPunch: { set: 'foes', *run(a) { a.go(1); yield* a.until(() => a.p.pos.z > 2.1, 1); a.go(0); yield* a.wait(0.2); a.tap('attack'); a.spin(); yield* a.wait(1.7); } },
  slideKick: { set: 'foes', *run(a) { a.go(1); yield* a.until(() => a.p.pos.z > 1.3 && a.p.hSpeed > 6, 1); a.hold('crouch'); a.tap('attack'); yield* a.wait(0.5); a.allUp(); yield* a.wait(1.2); } },
  runPunch: { set: 'foes', *run(a) { a.go(1); yield* a.wait(0.07); a.go(0); yield* a.wait(0.08); a.go(1); a.hold('run'); yield* a.until(() => a.p.pos.z > 1.4, 1); a.tap('attack'); yield* a.wait(0.4); a.allUp(); yield* a.wait(1.2); } },
  grabFoe: { set: 'foes', *run(a) { // the foe has the health to live through the trip
    for (const e of a.p.ctx.worldRef.entities) if (e.isEnemy) e.hp = 5; const e = a.p.ctx.worldRef.entities.find((q) => q.isEnemy), carry = () => a.p.loadout?.carry?.item;
    a.go(1); yield* a.until(() => a.p.pos.z > 2.2, 1); a.go(0); yield* a.wait(0.2); a.hold('crouch'); yield* a.wait(0.1); a.tap('attack'); yield* a.wait(0.2); a.up('crouch');
    yield* a.until(() => e?.carryable, 1.5); a.go(1); yield* a.until(() => !e || e.pos.z - a.p.pos.z < 1.05, 1); a.go(0); a.hold('action'); yield* a.until(carry, 0.3); yield* a.wait(0.8); a.up('action'); yield* a.wait(1.4); } },
  weaponSpin: { set: 'flat', *run(a) {
    const lo = a.p.loadout; if (!lo?.wantsAttack?.()) { Promise.resolve(a.p.ctx.equipment?.give?.('base_steel_sword')).catch(() => {}); yield* a.until(() => lo?.wantsAttack?.(), 2); }
    yield* a.wait(0.3); a.tap('attack'); yield* a.wait(0.3); a.spin(); yield* a.wait(0.35); a.tap('attack'); yield* a.wait(1); } },
  climbLeap: { set: 'climb', *run(a) { a.go(1); yield* a.until(() => a.p.pos.y > 2, 2.5); a.go(0); yield* a.wait(0.25); a.go(-1); a.hold('jump'); yield* a.wait(0.3); yield* land(a); } },
  waterJump: { set: 'pool', *run(a) { a.go(1); yield* a.wait(2.2); a.hold('jump'); yield* a.wait(0.4); a.up('jump'); yield* a.wait(1.2); a.allUp(); } },
  swimHold: { set: 'brink', *run(a) { a.go(1); yield* a.wait(3.2); a.allUp(); yield* a.wait(0.6); } },
  swimDash: { set: 'pool', *run(a) { a.go(1); yield* a.wait(0.9); a.hold('crouch'); yield* a.wait(0.8); a.up('crouch'); a.spin(); yield* a.wait(1.2); a.allUp(); yield* a.wait(0.3); } },
};
// the moment a move looks most like itself: [controller state or a test, frames after it starts]
const SHOT = { bigPunch: ['bigpunch', 7], tornado: ['tornado', 24], bigKick: ['skykick', 9], slap: [(p) => !!p.punch?.def.quiet, 7], standKick: ['standkick', 8], burstKick: ['burstkick', 9], downPunch: ['downpunch', 12], flipKick: ['flipkick', 10], flyKick: ['flykick', 10], backKick: ['backkick', 10], runStop: ['brake', 9], sweepKick: ['sweep', 10], spinPunch: ['whirl', 13], slideKick: ['slidekick', 9], runPunch: ['runpunch', 8], grabFoe: [(p) => !!p.loadout?.carry?.item, 26], run: [(p) => p.sprinting, 12], punch: [(p) => !!p.punch, 5], punchCombo: [(p) => p.punch?.n === 3, 8], airPunch: [(p) => !!p.punch && !p.grounded, 5], weaponSpin: [(p) => p.state === 'spin' && !!p.loadout?.wantsAttack?.(), 9], jump: ['jump', 17], doubleJump: ['jump2', 15], tripleJump: ['jump3', 20], longJump: ['longjump', 15], flips: ['backflip', 12], roll: ['roll', 7], rollJump: ['longjump', 12], airJump: ['airjump', 7],
  airSpin: ['airspin', 5], dive: ['dive', 9], groundPound: ['pound', 12], poundJump: ['poundjump', 14], twirl: ['twirl', 20], spin: ['spin', 6], wallKick: ['walljump', 5], ledgeGrab: ['ledge', 14], climb: ['ladder', 30], climbLeap: [(p) => p.state !== 'ladder' && !p.grounded && p.pos.y > 1.5, 7],
  swimDash: ['swim', 112], swimHold: ['swim', 90], waterJump: [(p) => p.state !== 'swim' && p.pos.z > 6 && p.vel.y > 2, 7] };
const FROM_RUN = {
  *jump(a) { yield* TAKEOFF.jump(a); yield* fly(a); }, *tripleJump(a) { yield* TAKEOFF.triple(a); yield* fly(a); }, *longJump(a) { yield* TAKEOFF.longJump(a); yield* a.wait(0.16); a.up('jump'); },
  *flips(a) { yield* TAKEOFF.sideflip(a); yield* fly(a); }, *twirl(a) { yield* TAKEOFF.twirl(a); yield* fly(a); }, *airJump(a) { yield* TAKEOFF.airJump(a); yield* fly(a); },
  *wallKick(a) { yield* TAKEOFF.wallKick(a); yield* a.until(() => a.p.controlLock <= 0 && a.p.vel.y < 5, 0.6); a.up('jump'); }, *poundJump(a) { yield* TAKEOFF.poundJump(a); a.go(1); yield* fly(a); },
  *bounce(a) { yield* runUp(a, 0.4); a.p.bounce(16); yield* a.until(() => a.p.vel.y < 3, 1); }, *airSpin(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.spin(); yield* a.wait(0.2); },
  *punch(a) { yield* TAKEOFF.jump(a); yield* a.wait(0.15); a.tap('attack'); yield* a.wait(0.2); a.up('jump'); },
  *dive(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.tap('dive'); yield* a.wait(0.2); }, *rollout(a) { yield* FROM_RUN.dive(a); a.tap('jump'); yield* a.wait(0.16); }, *groundPound(a) { yield* TAKEOFF.jump(a); yield* fly(a); a.tap('crouch'); yield* a.wait(0.05); },
};
const NEXT_RUN = {
  *airSpin(a) { a.spin(); }, *punch(a) { a.tap('attack'); }, *dive(a) { a.tap('dive'); }, *groundPound(a) { a.tap('crouch'); }, *airJump(a) { a.p.airJumpsLeft = Math.max(1, a.p.airJumpsLeft); a.tap('jump'); }, *rollout(a) { a.tap('jump'); },
  *wallKick(a) { yield* a.until(() => a.p.wallT < 0.05, 1.2); yield; a.tap('jump'); yield* a.wait(0.1); a.go(a.dir ? 1 : -1); }, *ledgeGrab(a) { yield* a.until(() => a.p.state === 'ledge', 1.2); yield* a.wait(0.5); },
};
// kicks and grabs need a wall right where the first move takes Lad: `meets` has the stage fly it once in the open and build one there
function follow(from, next) {
  const meets = next === 'wallKick' ? 'wall' : next === 'ledgeGrab' ? 'ledge' : null;
  return { set: from === 'wallKick' ? 'wall' : 'flat', meets, *run(a) { yield* FROM_RUN[from](a); a.mark(); yield* NEXT_RUN[next](a); yield* land(a); } };
}
export function rulerShow(key) { return { set: key === 'wallKick' ? 'wall' : 'flat', ruler: true, *run(a) { yield* TAKEOFF[key](a); a.mark(); yield* land(a); } }; }
export const showOf = (id) => (id.startsWith('ruler:') ? rulerShow(id.slice(6)) : id.includes('>') ? (([f, n]) => (FROM_RUN[f] && NEXT_RUN[n] ? follow(f, n) : null))(id.split('>')) : SHOWS[id] || null);

// ---------------------------------------------------------------- the stage
export async function createStage(canvas, app, who = 'lad') { // who: which hero shows the moves
  await app.loadPlay(); const { World } = await import('../../play/bundle.js');
  await registry.ensureFor({ version: 1, parts: Object.values(SETS).flatMap((f) => f()) });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(); const hemi = new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.25), sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.035; sun.shadow.bias = -0.0005; Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target);
  const follow = new THREE.PerspectiveCamera(34, 1, 0.1, 200), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), dummy = new THREE.PerspectiveCamera();
  const look = new THREE.Vector3(), eye = new THREE.Vector3();
  let world = null, input = null, show = null, gen = null, id = '', level = null, win = { left: -3, right: 12, bottom: -1, top: 6 }, take = null, raf = 0, last = 0, acc = 0, dead = false, marked = false, W = 0, H = 0, fresh = true, rest = 0;

  const api = { p: null, i: null,
    go(z) { api.i.move.z = Math.abs(z); api.dir = z < 0 ? Math.PI : 0; }, tap(k) { api.i.down(k); api.tapped.push([k, 5]); }, hold(k) { api.i.down(k); }, up(k) { api.i.up(k); }, spin() { api.tap(api.i.spinKey); }, allUp() { api.i.allUp(); },
    *wait(s) { for (let n = Math.round(s * 60); n > 0; n--) yield; }, *until(ok, max = 2) { for (let n = Math.round(max * 60); n > 0 && !ok(); n--) yield; }, mark() { marked = true; }, tapped: [], dir: 0 };
  function build() {
    const parts = SETS[show.set](); makeWorld(parts); take = null;
    if (!show.ruler && !show.meets) return;
    rehearse(); // a silent run in the open: where does the move take Lad?
    if (show.ruler) { const s = trail.at(-1).s; let k = trail.length - 1; while (k > 0 && trail[k - 1].s === s) k--; take = trail[Math.max(0, k - 1)]; restart(); return; }
    const at = trail.length, side = Math.sign(api.p.vel.z) || (api.dir ? -1 : 1); for (let n = 0; n < 200 && !api.p.grounded; n++) { world.update(1 / 60); note(); }
    const air = trail.slice(at).filter((q) => !q.g); if (!air.length) { restart(); return; }
    let q;
    if (show.meets === 'wall') q = air[Math.min(air.length - 1, 8)];
    else q = air.find((v, k) => k > 4 && v.vy < -2) || air.at(-1); // hands catch while falling: the lip 1.55 m above the feet
    const top = show.meets === 'wall' ? 14 : q.y + 1.55, face = q.z + side * 0.42, h = show.meets === 'wall' ? 13.8 : Math.min(top - 0.1, 2.4);
    makeWorld([...parts, slab(0, face + side * 1.5, 8, 3, top, side < 0 ? Math.min(h, Math.max(1, top - 2.6)) : h)]);
  }
  const note = () => { const p = api.p; trail.push({ z: p.pos.z, y: p.pos.y, vy: p.vel.y, g: p.grounded, s: p.state }); };
  function rehearse() { let n = 0; while (!marked && n++ < 500) tick(); }
  function makeWorld(parts) {
    world?.dispose(); while (scene.children.length > 3) scene.remove(scene.children[3]);
    world = new World({ version: 1, name: 'moves', settings: { killY: -30, music: false, gravity: level.gravity }, parts: [P('start', [0, 0.02, 0], [1, 1, 1], { who }), ...parts], ext: { player: { ...level.moveset, obstruction: 'opaque' } } },
      { scene, camera: dummy, dom: null, registry, kit, sfx: { play() {}, setListener() {}, stop() {}, loop() { return null; } }, particles: { burst() {} }, fixedStep: true });
    const own = world.input; input = scripted(own); try { own.dispose?.(); } catch (e) {} world._ownInput = null; world.input = world.ctx.input = input; api.i = input;
    api.p = world.player; world.player.yaw = 0; for (const e of world.entities) if (e.isEnemy) e.noContact = true; // they are there to be hit
    restart();
  }
  let trail = [];
  function restart() {
    const p = api.p; input.allUp(); input.clearEdges(); api.tapped.length = 0; api.dir = 0; marked = false; trail = [];
    try { p.respawn?.(new THREE.Vector3(0, 0.02, 0), 0); } catch (e) { p.teleport(new THREE.Vector3(0, 0.02, 0), 0); } p.iframes = 0; p.chain = 0;
    gen = null; rest = 18; fresh = true;
  }
  const again = () => (/^(foes|ring|pair|line)$/.test(show.set) ? build() : restart()); // beaten foes have to come back too
  function tick() {
    if (rest > 0) { if (--rest === 0) gen = show.run(api); }
    else if (gen) { for (const t of api.tapped) if (--t[1] <= 0) input.up(t[0]); api.tapped = api.tapped.filter((t) => t[1] > 0); let r; try { r = gen.next(); } catch (e) { console.error('[moves stage]', id, e); r = { done: true }; } if (r.done) { again(); return; } }
    world.camera.yaw = api.dir; if ('inputYaw' in world.camera) try { world.camera.inputYaw = api.dir; } catch (e) {}
    world.update(1 / 60); note(); aim();
    if (api.p.pos.y < -20 || trail.length > 60 * 14) again();
  }
  let fixed = null, near = 1, held = false;
  function size() {
    const [w, h] = fixed || [canvas.clientWidth | 0, canvas.clientHeight | 0]; if (!w || !h) return false;
    if (w !== W || h !== H) { W = w; H = h; renderer.setSize(w, h, false); follow.aspect = w / h; follow.updateProjectionMatrix(); }
    return true;
  }
  function aim() { // the camera glides after Lad, quicker the further he gets
    const p = api.p.pos; eye.set(0, Math.max(0.9, p.y * 0.8 + 0.9), p.z + 0.6); const k = fresh ? 1 : Math.min(0.5, 0.1 + look.distanceTo(eye) * 0.08); look.lerp(eye, k); fresh = false;
  }
  function draw() {
    if (!size()) return; const p = api.p.pos; let cam = follow;
    if (show.ruler) {
      cam = flat; const z = take?.z || 0, y = take?.y || 0; flat.left = win.left; flat.right = win.right; flat.bottom = win.bottom; flat.top = win.top; flat.updateProjectionMatrix();
      flat.position.set(id === 'ruler:wallKick' ? 40 : -40, y, z); flat.lookAt(0, y, z);
    } else {
      const d = (/^(flat|foes|ring)$/.test(show.set) && !show.meets ? 9.5 : 12.5) * near;
      follow.position.set(look.x - d, look.y + d * 0.2, look.z - d * 0.3); follow.lookAt(look);
    }
    sun.target.position.set(0, 0, p.z); sun.position.set(-9, 18, p.z - 7); sun.target.updateMatrixWorld();
    renderer.render(scene, cam);
  }
  function loop(t) {
    if (dead) return; raf = requestAnimationFrame(loop); if (!world || held || document.hidden) { last = t; return; }
    acc = Math.min(0.1, acc + (t - last) / 1000); last = t; let n = 0;
    while (acc >= 1 / 60) { acc -= 1 / 60; if (n++ < 4) tick(); }
    if (n) { draw(); st.onFrame?.({ keys: input, state: api.p.state, marked, pos: api.p.pos, take }); }
  }
  const st = {
    onFrame: null, get world() { return world; }, get player() { return api.p; }, get id() { return id; },
    show(next, moveset = {}, { gravity = 1 } = {}) {
      const s = showOf(next); if (!s) return false; const sig = JSON.stringify([next, moveset, gravity]); if (sig === st._sig) return true; st._sig = sig;
      id = next; show = s; level = { moveset: structuredClone(moveset), gravity }; build(); return true;
    },
    // a picture is taken in one go, so a move that needs a weapon gets it beforehand
    async gear(name, moveset = { airJumps: 1 }) { if (st.show(name, moveset)) try { await api.p.ctx.equipment?.give?.('base_steel_sword'); } catch (e) {} },
    shot(name, w, h, moveset = { airJumps: 1 }) {
      if (!st.show(name, moveset)) return null; const [state, after] = SHOT[name] || [() => true, 40];
      let n = 0; while (n++ < 400 && (rest > 0 || !(typeof state === 'function' ? state(api.p) : api.p.state === state))) tick(); for (n = 0; n < after; n++) tick();
      const p = api.p.pos; look.set(0, p.y + 0.75, p.z); fixed = [w, h]; near = 0.62; draw(); const url = canvas.toDataURL('image/webp', 0.9); fixed = null; near = 1; st._sig = ''; return url;
    },
    pause() { held = true; }, frame(w) { win = w; }, still(n = 1) { for (let k = 0; k < n; k++) tick(); draw(); }, tick, trail: () => trail, get take() { return take; },
    dispose() { dead = true; cancelAnimationFrame(raf); world?.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); },
  };
  raf = requestAnimationFrame((t) => { last = t; loop(t); });
  return st;
}
