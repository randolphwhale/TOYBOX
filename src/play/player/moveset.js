// Lad's moveset: what he can do, what may follow what, and how big each jump is. One small record, the same shape everywhere:
//
//   { feel, custom, moves: { dive: false }, chains: { 'airSpin>dive': true }, jumps: { longJump: { h: 2, d: 12 } },
//     airJumps: 1, wallRefresh, tripleTurn, runBoost: 1.4, coaching, air, inherit }
//
// Every key is optional and an absent key means "whatever the layer below says". Layers, lowest first:
//   the game as shipped  <  whole game (game.options.player, copied to level.ext.gamePlayer when a game level is played)
//   <  this level or area (level.ext.player)  <  Move Zones (the piece props $moves, $chains, $jumps: per key, the higher priority wins)
//   <  rules while playing (player.setMove with { rule: true }, setChain, setJump), until "back to the level's moves" or a restart
// An area made with "+ Area" carries inherit: 'level', which slips the main area's record in between game and area.
//
// jumps: h = height of the top of the jump, d = distance across, both in metres at normal gravity (x1), at full run speed, from flat
// ground. The level's gravity setting then acts on them the same way it acts on the standard jumps.
// chains: '<from>><next>': true = always allowed, false = never. Absent = the standard rule (FOLLOW_STANDARD describes it for the menu;
// the controller's own state sets remain the source, and dev/qa/successor/moveset.test.mjs checks that the two agree).
import { T0, FEEL_PRESETS, applyCustomFeel, scaleGravity } from './tuning.js';
import { MOVE_NAMES, REQUIREMENTS, CLIMB_STATES } from './states.js';
import { room, rooms, currentRoom } from '../../game/Areas.js';

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// ---------------------------------------------------------------- moves
export const MOVE_GROUPS = [['ground', 'On the ground'], ['fight', 'Attacks'], ['jumps', 'Jumps'], ['air', 'In the air'], ['wall', 'Walls and climbing'], ['water', 'Water']];
// name: [label, what it does, group]
export const MOVE_INFO = {
  jump: ['Jump', 'Jump from the ground. Turning this off also locks jump combinations.', 'jumps'],
  doubleJump: ['Double jump', 'Second leap in a running chain', 'jumps'],
  tripleJump: ['Triple jump', 'Run and jump again right as you land, three times: each jump higher', 'jumps'],
  longJump: ['Long jump', 'Crouch + jump while running', 'jumps'],
  flips: ['Back & side flips', 'Crouch-jump, or turn back sharply and jump', 'jumps'],
  rollJump: ['Roll jump', 'Leap out of a roll', 'jumps'],
  twirl: ['Twirl jump', 'A spinning hover at the top of a jump', 'jumps'],
  poundJump: ['Pound jump', 'Spring up after landing a ground pound', 'jumps'],
  run: ['Run', 'Tap a direction twice to go faster than a walk. Jumps from a run go further', 'ground'],
  runStop: ['Skid to a stop', 'Letting go after a run gives a short skid. Attack during it is the slide kick', 'ground'],
  roll: ['Roll', 'A little faster than running. Hold crouch and it goes on all the way down a hill', 'ground'],
  airJump: ['Air jump', 'Use an extra jump in mid-air. Lad needs at least one: from equipment, a hero ability or Air jumps in Extras', 'air'],
  airSpin: ['Air spin', 'Spin while airborne', 'air'],
  dive: ['Dive', 'Use Interact in mid-air or at a run to dive forward', 'air'],
  groundPound: ['Ground pound', 'Crouch in the air: slam down', 'air'],
  punch: ['Punch', 'Attack with empty hands. With this off, that button spins instead', 'fight'],
  punchCombo: ['Punch combo', 'Punch, punch, upper hook: the hook knocks foes into the air. Press each time a punch has landed. Hammering the button only gives plain punches', 'fight'],
  bigPunch: ['Charged punch', 'Hold the button and Lad winds up his fist. When a star lights up on it, let go for a punch that sends a foe very far', 'fight'],
  tornado: ['Whirl', 'Keep both buttons down until a star lights up, then let go: Lad unwinds twice round and knocks back everyone close to him. You can steer him a little. He is open to attack while he winds up and just after', 'fight'],
  bigKick: ['Sky kick', 'Hold the buttons until a star lights up, then let go: a kick that sends a foe straight up, with Lad right behind it, ready to kick it again in the air', 'fight'],
  slap: ['Quiet slap', 'A slap while tiptoeing. It makes no noise, so other foes do not notice. Foes that are not after Lad yet do not notice him tiptoe, however close he comes', 'fight'],
  standKick: ['Combo kick', 'A standing kick right after a punch. It leads into two more endings', 'fight'],
  burstKick: ['Burst kick', 'Ends punch, punch: a burst forward, right through a crowd. Nothing can hurt Lad during it', 'fight'],
  downPunch: ['Hammer punch', 'Ends punch, kick: a blow from above that sticks a foe half into the ground', 'fight'],
  flipKick: ['Flip kick', 'Ends punch, kick: a backflip on the spot. It hits in front and behind, and throws the foe in front over Lad’s head', 'fight'],
  airPunch: ['Jump kick', 'Kick in the middle of a jump. Each kick that lands holds Lad up for another, up to three', 'fight'],
  sweepKick: ['Sweep kick', 'A low kick all the way round that knocks foes off their feet', 'fight'],
  spinPunch: ['Spin punch', 'One big swinging punch that sends foes flying. The hardest hit Lad has. In the air it goes all the way round', 'fight'],
  slideKick: ['Slide kick', 'Slide feet first through a line of foes', 'fight'],
  runPunch: ['Running punch', 'A long lunge that sends one foe straight ahead', 'fight'],
  flyKick: ['Flying kick', 'A leap forward, feet first, from the ground or in the air', 'fight'],
  backKick: ['Backflip kick', 'A kick all the way round in the middle of a backflip', 'fight'],
  grabFoe: ['Pick up foes', 'Pick up a foe that lies on its back or is stuck in the ground, and throw it. Be quick, or it wriggles free', 'fight'],
  spin: ['Spin attack', 'Spin to bonk everything close by', 'fight'],
  weaponSpin: ['Spin with a weapon', 'Spin while holding gear, and mix spins into weapon combos', 'fight'],
  wallKick: ['Wall kick', 'Jump off walls', 'wall'],
  ledgeGrab: ['Ledge grab', 'Catch ledges and pull up', 'wall'],
  climb: ['Climbing', 'Ladders, poles, nets, ropes', 'wall'],
  climbLeap: ['Climb leap', 'Jump off a climbable surface', 'wall'],
  swimDash: ['Swim dash', 'A burst of speed in water, and out of it like a dolphin', 'water'],
  waterJump: ['Water jump', 'Hop out of the water', 'water'],
  swimHold: ['Stop at the edge', 'Lad stops at the sides and the underside of floating water. With this off he swims right out and falls, so staying in takes care', 'water'],
};
export const MOVE_ORDER = Object.keys(MOVE_INFO); // the order the menu shows them in
// how to do each move, for the menu and the "New move" badge (glyph tokens show the player's own keys)
export const MOVE_HOWTO = {
  jump: '{jump} on the ground. Hold to go higher',
  doubleJump: 'Keep running and use {jump} as you land',
  airJump: 'With an extra jump equipped, use {jump} in mid-air',
  rollJump: '{jump} while rolling', climbLeap: '{climb:jump} while climbing',
  waterJump: '{swim:jump} at the top of the water, or at its side',
  swimHold: 'By itself, while swimming. A hop, a dash or a new press of {swim:crouch} still takes you out',
  poundJump: '{jump} as your ground pound lands',
  airSpin: '{spin} in the air, once per jump',
  run: 'Tap a direction twice and hold it: you run until you stop. On a controller, hold the run button',
  punch: '{attack} with empty hands', bigPunch: 'Hold {attack}, then let go', tornado: 'Hold {spin} and {attack} together, then let go', bigKick: 'Hold {crouch} and {attack}, then let go of {attack}',
  slap: 'Hold {tiptoe} and use {spin} or {attack}', punchCombo: '{attack}, {attack}, {attack}, each time just after the punch lands',
  standKick: '{attack}, then {crouch} and {attack} just after it lands', burstKick: '{attack}, {attack}, then {crouch} and {attack}',
  downPunch: '{attack}, {crouch} and {attack}, then {attack} alone', flipKick: '{attack}, then {crouch} and {attack} twice',
  flyKick: '{dive} and {attack} together', backKick: 'Hold {crouch} and {jump}, then {attack}', runStop: 'Run, then let go. {attack} during the skid gives the slide kick', airPunch: '{attack} in the air with empty hands. When it lands, {attack} again',
  sweepKick: 'Hold {crouch} and {attack}', spinPunch: '{spin} and {attack} together, or {attack} during a spin',
  slideKick: 'While moving fast, hold {crouch} and {attack}', runPunch: '{attack} while running (tap a direction twice to run)', grabFoe: '{action} beside a foe that lies on its back or is stuck in the ground, keep it held to carry the foe and let go to throw. {attack} puts it down',
  weaponSpin: '{spin} with a weapon in hand. {attack} during the spin follows up with a swing',
  tripleJump: 'Run and {jump} again right as you land, three times', longJump: 'Run, hold {crouch}, then {jump}', flips: 'Hold {crouch} and {jump} to backflip',
  spin: '{spin} to spin', roll: 'Hold {crouch} and press {dive} to roll', dive: '{dive} in the air to dive', groundPound: '{crouch} in the air to pound',
  wallKick: '{jump} off a wall in mid-air', ledgeGrab: 'Jump at a ledge to grab it', climb: 'Walk into a ladder, net or vine', swimDash: '{swim:spin} in water to dash. Hold {swim:jump} or {swim:crouch} to dash up or down',
  twirl: '{jump} during a ground spin, then hold {jump} to float',
};
const words = (m) => { const s = String(m).replace(/([A-Z])/g, ' $1').toLowerCase(); return s[0].toUpperCase() + s.slice(1); };
export const moveLabel = (m) => MOVE_INFO[m]?.[0] || words(m);
export const moveTip = (m) => MOVE_INFO[m]?.[1] || '';
export const moveGroup = (m) => MOVE_INFO[m]?.[2] || 'ground';
// the first move in `moves` that is off and that `name` cannot work without
export function lockedBy(name, isOn) { return (REQUIREMENTS[name] || []).find((k) => !isOn(k) || lockedBy(k, isOn)) || null; }

// ---------------------------------------------------------------- what may follow what (in the air)
export const FOLLOW_FROM = [
  ['jump', 'Jump or fall'], ['tripleJump', 'Triple jump'], ['longJump', 'Long jump'], ['flips', 'Back & side flips'], ['twirl', 'Twirl jump'],
  ['airJump', 'Air jump'], ['wallKick', 'Wall kick'], ['poundJump', 'Pound jump'], ['bounce', 'Bounce'],
  ['airSpin', 'Air spin'], ['dive', 'Dive'], ['rollout', 'Dive flip'], ['groundPound', 'Ground pound (start)'], ['punch', 'Jump kick'],
];
export const FOLLOW_NEXT = [
  ['airSpin', 'Air spin'], ['punch', 'Jump kick'], ['dive', 'Dive'], ['groundPound', 'Ground pound'], ['airJump', 'Air jump'], ['wallKick', 'Wall kick'], ['ledgeGrab', 'Ledge grab'], ['rollout', 'Dive flip'],
];
// controller state -> the FOLLOW_FROM row it counts as; null = not a move of Lad's (thrown, hurt), where only the standard rules apply.
// States that are missing here (fall, glide, wall slide) keep the row of the move before them, so "after an air spin" holds until landing.
const FROM_STATE = { jump: 'jump', jump2: 'jump', jump3: 'tripleJump', longjump: 'longJump', backflip: 'flips', sideflip: 'flips', twirl: 'twirl', airjump: 'airJump',
  walljump: 'wallKick', poundjump: 'poundJump', bounce: 'bounce', airspin: 'airSpin', dive: 'dive', flykick: 'dive', rollout: 'rollout', pound: 'groundPound', launched: null, hurt: null, bonk: null, held: null };
const GRIPS = new Set([...CLIMB_STATES, 'ledge', 'climb', 'swim']); // letting go of these starts afresh
// (an air punch is not a state either: it plays over the move under it. Its row is asked first, then the row of that move.)
export function followFrom(state, prev, grounded) { if (GRIPS.has(state)) return 'jump'; if (state in FROM_STATE) return FROM_STATE[state]; return state === 'fall' || state === 'glide' || state === 'wallslide' ? prev : grounded ? 'jump' : prev; }
const N = (...no) => new Set(no);
const BLOCKED = { longJump: N('airSpin', 'dive', 'airJump'), twirl: N('airSpin', 'punch', 'dive', 'wallKick'), airSpin: N('airSpin', 'punch', 'dive'), rollout: N('dive'),
  dive: N('airSpin', 'punch', 'dive', 'groundPound', 'airJump', 'wallKick', 'ledgeGrab'), groundPound: N('airSpin') };
// can this pair ever happen? (the ground pound only listens during its short hang; the dive flip only comes out of a dive)
export function followPossible(from, next) {
  if (next === 'rollout') return from === 'dive';
  if (from === 'groundPound') return next === 'dive' || next === 'airSpin';
  return true;
}
export const followStandard = (from, next) => followPossible(from, next) && !BLOCKED[from]?.has(next);
export const chainKey = (from, next) => from + '>' + next;

// ---------------------------------------------------------------- jump sizes
// vy: the launch speeds the height sets. push: the forward speeds the distance sets. A jump without its own forward speed (it keeps the
// run speed) reaches further by hanging longer: `hang` is the controller state whose gravity is eased.
export const JUMPS = {
  jump: { label: 'Jump', move: 'jump', color: '#4d8dff', vy: 'jumpVel', hang: 'jump' },
  double: { label: 'Double jump', move: 'doubleJump', color: '#2ec4b6', vy: 'jump2Vel', hang: 'jump2' },
  triple: { label: 'Triple jump', move: 'tripleJump', color: '#9b6bff', vy: 'jump3Vel', hang: 'jump3' },
  longJump: { label: 'Long jump', move: 'longJump', color: '#ff9a2e', vy: 'longJumpVy', push: ['longJumpFwd', 'longJumpMinFwd', 'longJumpChainCap', 'rollJumpMin', 'rollJumpMax'], note: 'Also sets the roll jump' },
  backflip: { label: 'Backflip', move: 'flips', color: '#ff5a8a', vy: 'backflipVy', push: ['backflipBack'], note: 'Backwards, keys let go' },
  sideflip: { label: 'Side flip', move: 'flips', color: '#e0559b', vy: 'sideflipVy', push: ['sideflipSpeed'] },
  wallKick: { label: 'Wall kick', move: 'wallKick', color: '#34a853', vy: 'wallJumpVy', push: ['wallJumpAway'], note: 'Steering away from the wall' },
  twirl: { label: 'Twirl jump', move: 'twirl', color: '#b0883b', vy: 'twirlVy', push: ['twirlSpeedCap'], note: 'With jump held' },
  airJump: { label: 'Air jump', move: 'airJump', color: '#38b6ff', vy: 'airJumpVel', hang: 'airjump', note: 'From where it starts' },
  poundJump: { label: 'Pound jump', move: 'poundJump', color: '#8f6a4a', vy: 'poundJumpVel', flat: true },
};
export const JUMP_LIMITS = { h: [0.4, 20], d: [0.5, 50] };
const lim = (v, [a, b]) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null);

export function applyFeel(t, feel, custom) { if (feel === 'custom') applyCustomFeel(t, custom || {}); else FEEL_PRESETS[feel]?.(t); return t; }

// One jump on flat ground, stepped the way PlayerController._airStep moves the hero: jump held, stick held the way the jump goes (the
// backflip: stick let go), at full run speed where the jump keeps it. -> { apex, reach, air (s), path: [[across, up], ...] }.
// Used by the ruler, and by jumpScales() to find the launch that gives the size asked for; dev/qa/successor/moveset.test.mjs holds it to the real thing.
const STEP = 1 / 120;
export function simJump(t, key, { path = false, kv = 1, kp = 1, kg = null, run = t.runSpeed } = {}) {
  const J = JUMPS[key]; let vy = t[J.vy] * kv, x = 0, y = 0, apex = 0, n = 0; const pts = path ? [[0, 0]] : null;
  const g0 = kg ?? ((J.hang && t.hang?.[J.hang]) || 1), push = J.push ? t[J.push[0]] * kp : 0;
  const cap = key === 'twirl' ? push : Infinity;
  let v = key === 'twirl' ? Math.min(run, push) : J.flat ? 0 : J.push ? push : run;
  const top = key === 'twirl' && push > T0.twirlSpeedCap ? Math.max(run, push) : run;
  const control = { longJump: t.longJumpControl, backflip: t.backflipControl, sideflip: t.sideflipControl, twirl: t.twirlControl }[key] ?? 1;
  const soft = ['jump', 'double', 'triple', 'airJump', 'backflip', 'sideflip', 'wallKick', 'poundJump'].includes(key), lock = key === 'sideflip' ? t.sideflipLock : key === 'wallKick' ? t.wallJumpLock : 0;
  x = v * STEP; y = apex = vy * STEP; // the substep of the take-off moves before gravity acts
  while (n++ < 2400) {
    let g = vy > 0 ? t.gravityUp : t.gravityDown;
    if (key === 'longJump') g = t.longJumpGravity; else if (key === 'twirl') { if (vy < 0) g *= t.twirlGravity; } else if (soft && Math.abs(vy) < t.apexVy) g *= t.apexGravity;
    vy = Math.max(vy - g * g0 * STEP, -t.terminal); if (key === 'twirl') vy = Math.max(vy, -t.twirlFallCap);
    if (n * STEP > lock && !J.flat) {
      if (key === 'backflip') v = Math.max(0, v - t.airDecel * control * STEP);
      else v = v < top ? Math.min(top, v + t.airAccel * control * STEP) : Math.max(top, v - t.airDecel * control * 0.5 * STEP);
      v = Math.min(v, cap);
    }
    const y0 = y; x += v * STEP; y += vy * STEP; if (y > apex) apex = y;
    if (y <= 0 && vy < 0) { x -= v * STEP * (-y / Math.max(1e-9, y0 - y)); pts?.push([x, 0]); break; } // touchdown inside the step
    if (pts && n % 3 === 0) pts.push([x, y]);
  }
  return { apex, reach: x, air: n * STEP, path: pts };
}
// k in [lo, hi] where the rising function f reaches `want` (the nearest end when it cannot)
function solve(f, want, lo, hi, n = 22) {
  if (f(lo) >= want) return lo; if (f(hi) <= want) return hi;
  for (let i = 0; i < n; i++) { const m = Math.sqrt(lo * hi); if (f(m) < want) lo = m; else hi = m; }
  return Math.sqrt(lo * hi);
}
// multipliers that turn the standard jumps (with this feel, at normal gravity) into the sizes asked for
export function jumpScales(jumps, feel = 'standard', custom = null) {
  if (!isObj(jumps)) return [];
  const keys = Object.keys(jumps).filter((k) => JUMPS[k] && isObj(jumps[k])); if (!keys.length) return [];
  const t = applyFeel({ ...T0 }, feel, custom); const out = [];
  for (const k of keys) {
    const J = JUMPS[k], h = lim(jumps[k].h, JUMP_LIMITS.h), d = J.flat ? null : lim(jumps[k].d, JUMP_LIMITS.d);
    if (h == null && d == null) continue;
    const b = simJump(t, k), want = h ?? b.apex; let kv = 1, kp = 1, kg = 1;
    const lift = (g) => (h == null && g === 1 ? 1 : solve((x) => simJump(t, k, { kv: x, kg: g }).apex, want, 0.1, 6));
    kv = lift(1);
    if (d != null) {
      if (J.hang) { kg = 1 / solve((x) => simJump(t, k, { kv: lift(1 / x), kg: 1 / x }).reach, d, 0.12, 12, 18); kv = lift(kg); } // same height, longer or shorter in the air
      else kp = solve((x) => simJump(t, k, { kv, kp: x }).reach, d, 0.05, 10);
    }
    out.push({ key: k, vy: J.vy, kv, push: J.push, kp, hang: J.hang, kg });
  }
  return out;
}
export function applyJumpScales(t, scales) {
  for (const s of scales) {
    t[s.vy] *= s.kv;
    if (s.push && s.kp !== 1) for (const p of s.push) t[p] *= s.kp;
    if (s.hang && s.kg !== 1) (t.hang ||= {})[s.hang] = s.kg;
  }
  return t;
}
// the tuning table the hero has in a level with moveset `m` and this level gravity (editor ruler)
// balance: the game's Game balance record, whose run and jump multipliers act on top
export function movesetTuning(m = {}, gravity = 1, balance = null) {
  const t = { ...T0 }; const g = +gravity;
  if (Number.isFinite(g) && g > 0 && Math.abs(g - 1) > 1e-3) scaleGravity(t, Math.min(1.5, Math.max(0.2, g)));
  applyFeel(t, m.feel || 'standard', m.custom); t.airJumps += airJumpsOf(m);
  applyJumpScales(t, jumpScales(m.jumps, m.feel || 'standard', m.custom));
  if (balance) { t.runSpeed *= balance.run ?? 1; t.jumpVel *= balance.jump ?? 1; }
  return t;
}
// { jump: { apex, reach, air, path }, ... } for every jump of the ruler
export function measureJumps(m = {}, gravity = 1, balance = null) {
  const t = movesetTuning(m, gravity, balance); return Object.fromEntries(Object.keys(JUMPS).map((k) => [k, simJump(t, k, { path: true })]));
}
// how much faster a run is than a walk; null = standard
export const RUN_BOOST = [1.1, 2.2];
export const runBoostOf = (m) => lim(m?.runBoost, RUN_BOOST);
export const airJumpsOf = (m) => Math.max(0, Math.min(5, Math.round(+m?.airJumps || 0)));

// ---------------------------------------------------------------- layers
const MAPS = ['moves', 'chains'];
export function mergeMoveset(...layers) {
  const out = {};
  for (const l of layers) {
    if (!isObj(l)) continue;
    for (const [k, v] of Object.entries(l)) {
      if (v === undefined || k === 'custom' || k === 'inherit') continue;
      if (MAPS.includes(k)) { if (isObj(v)) out[k] = { ...out[k], ...v }; }
      else if (k === 'jumps') { if (isObj(v)) { out.jumps = { ...out.jumps }; for (const j of Object.keys(v)) if (isObj(v[j])) out.jumps[j] = { ...out.jumps[j], ...v[j] }; } }
      else out[k] = v;
    }
    if (l.feel !== undefined) out.custom = l.custom; else if (l.custom !== undefined && out.feel === 'custom') out.custom = l.custom; // the numbers travel with their feel
  }
  if (out.custom === undefined) delete out.custom;
  return out;
}
// the record of the level's main area, when `level` currently shows another area that asked to follow it
export function mainAreaMoveset(level) {
  if (level?.ext?.player?.inherit !== 'level') return null;
  const main = rooms(level).find((r) => r.id === 'main') || rooms(level)[0];
  return main && main.id !== currentRoom(level) ? main.level?.ext?.player || null : null;
}
export const inArea = (level) => currentRoom(level) !== 'main' && !!room(level);
// what the level's own record sits on (game, then main area)
export const movesetBelow = (level, game = level?.ext?.gamePlayer) => mergeMoveset(game, mainAreaMoveset(level));
export const movesetOf = (level, game = level?.ext?.gamePlayer) => mergeMoveset(game, mainAreaMoveset(level), level?.ext?.player);

// a tidy copy of anything loaded from outside (game files, share codes); null when nothing is left
const FEELS = ['standard', 'floaty', 'weighty', 'tiny', 'custom'];
export function cleanMoveset(o) {
  if (!isObj(o)) return null; const out = {};
  if (FEELS.includes(o.feel)) out.feel = o.feel;
  if (isObj(o.custom)) { const c = {}; for (const k of ['run', 'jump', 'gravity', 'air']) if (Number.isFinite(+o.custom[k])) c[k] = +o.custom[k]; if (Object.keys(c).length) out.custom = c; }
  const bools = (m, ok) => { const r = {}; for (const [k, v] of Object.entries(isObj(m) ? m : {})) if (typeof v === 'boolean' && ok(k)) r[k] = v; return Object.keys(r).length ? r : null; };
  const mv = bools(o.moves, (k) => MOVE_NAMES.includes(k)); if (mv) out.moves = mv;
  const ch = bools(o.chains, (k) => /^\w+>\w+$/.test(k)); if (ch) out.chains = ch;
  const js = cleanJumps(o.jumps); if (js) out.jumps = js;
  if (airJumpsOf(o) || o.airJumps === 0) out.airJumps = airJumpsOf(o);
  for (const k of ['wallRefresh', 'tripleTurn']) if (typeof o[k] === 'boolean') out[k] = o[k];
  if (runBoostOf(o)) out.runBoost = runBoostOf(o);
  if (['on', 'first', 'off'].includes(o.coaching)) out.coaching = o.coaching;
  if (Number.isFinite(+o.air) && o.air != null) out.air = Math.max(0, Math.min(600, +o.air));
  return Object.keys(out).length ? out : null;
}
export function cleanJumps(js) {
  const out = {};
  for (const k of Object.keys(isObj(js) ? js : {})) {
    if (!JUMPS[k] || !isObj(js[k])) continue; const r = {}; const h = lim(js[k].h, JUMP_LIMITS.h), d = lim(js[k].d, JUMP_LIMITS.d);
    if (h != null) r.h = h; if (d != null && !JUMPS[k].flat) r.d = d; if (Object.keys(r).length) out[k] = r;
  }
  return Object.keys(out).length ? out : null;
}
