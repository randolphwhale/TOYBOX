// W5a-INFRA (V3_WAVE5 1.5): the route DSL. Routes are data: each verb returns a plain step object { v, ...args } that
// dev/qa/gamebot/bot.mjs executes closed loop on the hero position (steer by the camera's input yaw, jump at gaps / ledges / when
// stuck, retry from the last checkpoint() marker up to 3 times). Routes live in dev/qa/games/<gameId>/routes*.mjs (never shipped):
//   export default { [levelId]: { save?: SaveData fixture, steps: [...], expect: { cleared: true, stars: [pids], kinds?: {kind: n},
//                    pids?: [any persistent $pid got], flags?: [names], vars?: {name: n} } }, '<levelId>:<name>': { ... extra route for the same level (star routes) } }
// Points are [x, y, z] or a target spec { pid } | { name } | { group } | { type, i? } (resolved against the live World each frame).
// Options shared by movement verbs: tol (m, default 0.7), run (default true), timeout (s, default 25).
export const go = (to, o = {}) => ({ v: 'go', to, ...o });                      // walk / run there; hops gaps, ledges and when stuck
export const jumpTo = (to, o = {}) => ({ v: 'jumpTo', to, ...o });              // run up and jump to land on `to`
export const longJumpTo = (to, o = {}) => ({ v: 'longJumpTo', to, ...o });      // crouch + jump at speed (10.5 m)
export const tripleTo = (to, o = {}) => ({ v: 'tripleTo', to, ...o });          // jump chain: jump, jump2, jump3 on each landing
export const wallKickTo = (to, o = {}) => ({ v: 'wallKickTo', to, ...o });      // jump at the wall, kick off on contact, repeat (shaft)
export const climbTo = (to, o = {}) => ({ v: 'climbTo', to, ...o });            // walk into a climbable surface and hold up until `to`
export const swimTo = (to, o = {}) => ({ v: 'swimTo', to, ...o });              // swim (jump strokes when below `to`)
export const poundAt = (to, o = {}) => ({ v: 'poundAt', to, ...o });            // jump above `to`, crouch in the air: ground pound
export const spin = (o = {}) => ({ v: 'spin', ...o });                          // attack button (unarmed: spin)
export const wait = (s) => (typeof s === 'function' ? { v: 'wait', until: s } : { v: 'wait', s: +s || 0 });   // seconds or (G) => bool
export const press = (action, o = {}) => ({ v: 'press', action, frames: o.frames ?? 1, hold: o.hold ?? 0 }); // a button edge (+hold frames)
export const interact = (target, o = {}) => ({ v: 'interact', target, ...o });  // go next to it, press action
export const talk = (choices = [], o = {}) => ({ v: 'talk', choices, ...o });   // advance the open talk; pick choice indices in order
export const defeat = (target, o = {}) => ({ v: 'defeat', target, ...o });      // part / group: stomp or spin it until it is gone
export const carry = (target, to, o = {}) => ({ v: 'carry', target, to, ...o }); // pick up, bring to `to`, drop
export const ride = (target, o = {}) => ({ v: 'ride', target, ...o });          // get onto it and stay until o.until(G) / o.s seconds
export const drive = (pathOrPoints, o = {}) => ({ v: 'drive', path: pathOrPoints, ...o }); // follow a path_track name or points
export const race = (o = {}) => ({ v: 'race', ...o });                          // steer through race_ring parts in index order, laps
export const battle = (policy = 'first', o = {}) => ({ v: 'kit', kit: 'battle', fn: 'bot', args: [policy], ...o });   // menu kits:
export const duel = (policy = 'first', o = {}) => ({ v: 'kit', kit: 'cards', fn: 'bot', args: [policy], ...o });     // through the
export const solve = (o = {}) => ({ v: 'kit', kit: 'puzzle', fn: 'solve', args: [], ...o });                         // kit's public
export const home = (script = [], o = {}) => ({ v: 'kit', kit: 'home', fn: 'bot', args: [script], ...o });           // API (logged)
export const api = (path, ...args) => ({ v: 'api', path, args });              // any ctx call, e.g. api('kits.rpg.giveXp', 50) (logged)
export const until = (cond, o = {}) => ({ v: 'until', cond, ...o });            // 'flag:<name>' | 'var:<name>>=n' | 'cleared' | (G) => bool
export const checkpoint = () => ({ v: 'checkpoint' });                          // retry marker: a death restarts here (3 tries)
export const look = (dx, frames = 10) => ({ v: 'look', dx, frames });          // camera turn: g_route FAILS routes that use it
// Closed-loop vehicle controls. control(G, frame) returns {x, z, buttons?: string[]}.
// Character movement and camera remain under normal simulation. Replay stores the same input rows as go().
export const steer = (control, until, o = {}) => ({ v: 'steer', control, until, ...o });
