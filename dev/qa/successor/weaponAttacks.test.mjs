// The Attacks page of the pause menu shows the moves of what Lad holds: his own punches and kicks with empty hands, and only the weapon's with a
// weapon (w). Every line that systems/weaponMoves.js reads off a weapon is done here with the real buttons in the real World, so the page
// promises nothing that the weapon does not do. A weapon that runs its own buttons has to bring its own list.
//   node dev/qa/successor/weaponAttacks.test.mjs [--only=<weapon id>]
import { engine, makeWorld, stubInput, setInput, opt } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { getWeapon, allWeapons } = await import('../../../src/systems/api.js');
const { hasPicture } = await import('../../../src/ui/handheld/movePictures.js');
const { PauseOverlay } = await import('../../../src/ui/PauseOverlay.js');
let fail = 0, seen = 0; const ok = (n, c, d = '') => { if (!c) { fail++; console.log(`  FAIL ${n}${d ? '  (' + d + ')' : ''}`); } else seen++; };
const part = (type, pos, scale = [1, 1, 1]) => ({ id: type + pos.join(), type, pos, scale, props: {}, rot: 0, yaw: 0 });
const btn = () => ({ pressed: false, held: false, released: false }), did = [];
let w, si, p, lo, eq; // a world of its own for each weapon: some leave a ride or a trap behind
const world = async () => {
  w?.dispose(); w = await makeWorld({ version: 1, name: 'attacks', settings: { killY: -40 }, parts: [part('start', [0, 0, 0]), part('block', [0, -1, 0], [120, 1, 120])] }); si = stubInput(); setInput(w, si); si.spin = btn(); si.dive = btn(); si.run = btn(); p = w.player; lo = p.loadout; eq = w.ctx.equipment;
  for (const f of Object.values(VERB)) { const was = lo[f]; lo[f] = function (...a) { const r = was.apply(this, a); if (r !== false) did.push(f); return r; }; }
};
const VERB = { hold: '_famHeavy', air: '_famAir', dash: '_famDash', special: '_famSpecial', overcharge: '_overcharge' };
const tick = (n = 1) => { while (n-- > 0) { w.update(1 / 60); for (const k of ['jump', 'crouch', 'attack', 'aim', 'spin', 'dive', 'action']) si[k].pressed = si[k].released = false; } };
const down = (...k) => k.forEach((x) => { si[x].pressed = si[x].held = true; }), up = (...k) => k.forEach((x) => { si[x].held = false; si[x].released = true; }), tap = (k, n = 2) => { down(k); tick(n); up(k); tick(); };
await world(); tick(30); ok('empty hands: his own moves', lo.attackList() === null);

const only = opt('only', null), ids = allWeapons().filter((r) => r.slot !== 'back' && (!only || r.id === only)).map((r) => r.id);
ok('weapons to look at', ids.length > (only ? 0 : 40), String(ids.length));
// the page itself, without a screen: are all the words of its lines written out, none cut short?
const page = Object.create(PauseOverlay.prototype); page.app = () => ({ world: w }); page.keysHead = {}; page.keys = { replaceChildren() {} };
const el = () => ({ append() {}, setAttribute() {}, addEventListener() {}, classList: { add() {} }, style: {}, dataset: {} }); // enough of a document for the hidden words that screen readers get
globalThis.Node ??= class {};
const fits = () => { globalThis.document = { createElement: el, createTextNode: el }; try { page.listAttacks(); } finally { delete globalThis.document; } page._attackSplit(580); return !page.tight; };
const fresh = (id) => { for (const k of ['jump', 'crouch', 'attack', 'aim', 'spin', 'dive']) si[k] = btn(); si.move.z = 0; lo.suspend(); eq.reset(); p.pos.set(0, 0.05, 0); p.vel.set(0, 0, 0); p.setState('idle'); p.controlLock = 0; p.yaw = 0; tick(25); eq.give(id); lo._fam = null; lo.cd = 0; tick(8); did.length = 0; };
for (const id of ids) {
  const rec = getWeapon(id); await world(); fresh(id); const list = lo.attackList(), rows = [...(list?.combos || []), ...(list?.singles || [])];
  ok(`${id}: has lines`, rows.length > 0); if (rec.control) ok(`${id} runs its own buttons and brings its own list`, !!rec.attacks);
  for (const [pic, steps, name] of rows) { ok(`${id}, ${name}: a picture`, hasPicture(pic), pic); ok(`${id}, ${name}: none of Lad's own blows`, !/punch|kick|slap|tornado|sweep/i.test(pic)); ok(`${id}, ${name}: steps`, steps.length > 0 && steps.every((s) => Array.isArray(s) && s.length)); }
  ok(`${id}: every line fits on the page`, fits(), rows.map((r) => r[2]).join(', '));
  ok(`${id}: no line twice`, new Set(rows.map((r) => r[2])).size === rows.length);
  for (const [, steps, name, verb] of rows) {
    if (!verb) continue; fresh(id);
    if (verb === 'hold' || verb === 'overcharge') { down('attack'); tick(verb === 'hold' ? 40 : 60); up('attack'); tick(4); }
    else if (verb === 'special') tap('aim', 3);
    else if (verb === 'air') { down('jump'); tick(12); for (let i = 0; i < 40 && p.vel.y > 5; i++) tick(); down('attack'); tick(3); up('attack', 'jump'); tick(3); }
    else if (verb === 'dash') { si.move.z = 1; tick(20); down('crouch'); down('dive'); tick(8); down('attack'); tick(3); up('attack', 'crouch', 'dive'); tick(3); }
    ok(`${id}: "${name}" does what it says`, did.includes(VERB[verb]), `${verb}: ${did.join()} ${p.state}`);
  }
}
if (!only) {
  await world(); fresh('discus'); let names = lo.attackList(); ok('the Discus shows its own throws', names.combos.length === 0 && names.singles.length === 12, JSON.stringify(names));
  p.setMove?.('weaponSpin', false); ok('spinning with a weapon taken away: no such line', !lo.attackList().singles.some((r) => r[0] === 'spin')); p.setMove?.('weaponSpin', true);
  const sword = getWeapon('wooden_sword'); await world(); fresh('wooden_sword'); const plain = lo.attackList(); sword.attacks = { singles: [['trick', [['attack']], 'Its own trick'], ['trick', [['jump'], ['attack']], 'Its own air cut', 'air']] };
  const mixed = lo.attackList(); delete sword.attacks; const say = (l) => l.singles.map((r) => r[2]);
  ok('a move of its own stands among the shared ones, and takes the place of the shared one on the same verb', mixed.combos.length === plain.combos.length && say(mixed).includes('Its own trick') && !say(mixed).includes('Cut in the air') && say(mixed).length === say(plain).length + 1 && say(mixed).at(-1) === 'Spin', say(mixed).join());
  eq.reset(); tick(5); ok('put down: his own moves again', lo.attackList() === null);
}
console.log(`[weaponAttacks] ${fail ? fail + ' failed' : 'PASS'}: ${seen} checks, ${ids.length} weapons`); process.exit(fail ? 1 : 0);
