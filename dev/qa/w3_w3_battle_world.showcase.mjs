// W3-05 (stream w3_battle_world): plays the "Clover Route" pet-battle showcase headless in a real World.
// Starter, sight-line trainers (3), rule-opened hall gate, encounter grass, a type leader (badge -> flag objective), the legend.
// Run: node dev/qa/w3_w3_battle_world.showcase.mjs
import * as L from './lib.mjs';

await L.engine();
const kb = await import(L.ROOT + '/src/parts/kit_battle.js');
const lvl = kb.battleShowcase();
const results = []; let failed = 0;
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok }); if (!ok) failed++; L.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const errs = []; const oe = console.error, ow = console.warn; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); console.warn = () => {};

const w = await L.makeWorld(lvl);
const B = w.ctx.kits?.battle; const p = w.ctx.player;
const tick = async (n = 60) => { for (let i = 0; i < n; i++) { w.update(1 / 60); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } };
check('battle kit installed on the showcase', !!B && w.ctx.battle === B);
await tick(30);
check('parts wire up (trainers, zones, arena, starter)', B.reg.trainer?.size === 4 && B.reg.zone?.size === 2 && B.reg.arena?.size === 1 && B.reg.starter?.size === 1, JSON.stringify(Object.fromEntries(Object.entries(B.reg).map(([k, v]) => [k, v.size]))));
const ended = []; w.ctx.events.on('battleEnd', (e) => ended.push(e.spec.name + ':' + e.result?.outcome));

await B.pickStarter(['heximp'], 5);
B.givePet('Moundlord', 28, { toast: false }); B.givePet('Snapclaw', 28, { toast: false });
check('starter + bag from the level', B.store.party[0]?.species === 'heximp' && B.store.bag.potion === 4 && B.store.tools.feast === 1);
const door = w.entities.find((e) => e.part.type === 'door');
check('hall gate starts closed', door && !door.isOpen);
for (const name of ['Rambler Fern', 'Deckhand Marlo', 'Baker Bun']) {
  const t = [...B.reg.trainer].find((x) => x.trainerName === name);
  p.pos.set(t.pos.x + Math.sin(t.yaw) * 3.5, t.pos.y, t.pos.z + Math.cos(t.yaw) * 3.5);
  for (let k = 0; k < 40 && !ended.some((l) => l.startsWith(name)); k++) await tick(30);
  check(`trainer ${name} spots you and battles`, B.isDefeated(t.pid), ended.filter((l) => l.startsWith(name)).join(','));
}
await tick(30);
check('beating Baker Bun opens the gate (battleWon rule)', door?.isOpen === true);
const z = [...B.reg.zone][0]; const n0 = ended.length;
for (let k = 0; k < 120 && ended.length === n0; k++) { p.pos.set(z.pos.x + Math.sin(k * 1.3) * 3, z.pos.y, z.pos.z + Math.cos(k * 1.3) * 3); await tick(20); }
check('walking the grass meets a wild pet', ended.length > n0, ended.slice(n0).join(','));
B.healParty();
const ld = [...B.reg.trainer].find((t) => t.isLeader);
p.pos.set(ld.pos.x, ld.pos.y, ld.pos.z + 2); await tick(10); ld.interact();
for (let k = 0; k < 40 && !ended.some((l) => l.startsWith('Captain')); k++) await tick(30);
check('leader battle gives the badge', B.store.badges.length === 1, B.store.badges.join(','));
check('badge rule sets the flag objective', w.ctx.rules?.flags?.get?.('badge_clover') === true);
const stE = w.entities.find((e) => e.part.type === 'bt_static');
B.healParty(); stE.use(); await tick(30);
check('the legend battles and stays gone', ended.at(-1)?.startsWith('Old Thornback') && !stE.pet, ended.at(-1));
console.error = oe; console.warn = ow;
const mine = [...new Set(errs)].filter((e) => /battle|bt_|kits\/battle/i.test(e));
check('no battle errors logged', !mine.length, mine.slice(0, 3).join(' | '));
L.log(`\n[w3_battle_world.showcase] ${failed ? 'FAIL' : 'PASS'}: ${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
