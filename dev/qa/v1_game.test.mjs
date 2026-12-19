// V1-09 Game core, headless end-to-end: a 3-level game with a hub, unlock rules and 2 save slots, loaded from JSON
// (dev/qa/v1_game_fixture.mjs), played through GameRunner with real Worlds: title -> new file -> hub -> walk through a Level Door ->
// collect persistent coins / bonus stars -> clear -> back in front of the door -> unlocks -> ghosts on replay -> finale -> credits flag,
// then save persistence, a second slot, copy / erase, share-code round trip, validation of junk and the Game Doctor.
// Usage: node dev/qa/v1_game.test.mjs [--json]
import path from 'path';
import { engine, silence, finish, log, ROOT, flag } from './lib.mjs';
import { demoGameJSON } from './v1_game_fixture.mjs';

const E = await engine();
const GP = await import(path.join(ROOT, 'src/game/GameProject.js'));
const GS = await import(path.join(ROOT, 'src/game/GameSave.js'));
const { GameRunner, parseLinkTarget } = await import(path.join(ROOT, 'src/game/GameRunner.js'));

let pass = 0, fail = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; if (!flag('json')) log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = silence(); // engine noise; errors are collected and checked at the end

// ------------------------------------------------------------------ fake App (same contract as src/App.js for the runner)
const NOOP_SFX = { play() {}, setListener() {}, unlock() {}, setMusicStyle() {} }, NOOP_PARTICLES = { burst() {}, clear() {} };
const app = {
  world: null, runner: null, hud: { hideWin() { app.hidWin = (app.hidWin || 0) + 1; } }, travels: [],
  travel(level, o = {}) {
    this.travels.push({ name: level.name, o });
    try { this.world?.dispose(); } catch (e) {}
    const cam = new E.THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600);
    this.world = new E.World(structuredClone(level), { scene: new E.THREE.Scene(), camera: cam, dom: null, registry: E.registry, kit: E.kit, sfx: NOOP_SFX, particles: NOOP_PARTICLES, hud: null, env: null, onExit() {}, save: this.runner?.save });
    if (o.spawnAt) { const p = this.world.ctx.player; p.teleport(o.spawnAt); if (o.spawnYaw != null) p.yaw = o.spawnYaw; }
    this.runner?.attachWorld(this.world);
    return true;
  },
  showBackdrop() { try { this.world?.dispose(); } catch (e) {} this.world = null; },
  restartPlay() { this.world.restart(); this.runner?.attachWorld(this.world); },
};
globalThis.window = { app, addEventListener() {}, removeEventListener() {} };
const step = (n = 30) => { for (let i = 0; i < n; i++) app.world.update(1 / 60); };
const ent = (type, pred = () => true) => app.world.entities.find((e) => e.part?.type === type && pred(e));

// ------------------------------------------------------------------ project
const v = GP.validateGame(demoGameJSON());
ok(v.ok && v.errors.length === 0, `fixture validates (${v.errors.join('; ') || 'no errors'})`);
const game = v.game;
ok(game.worlds.length === 1 && game.worlds[0].hub === 'hub' && game.worlds[0].levels.join() === 'l1,l2,l3', 'world with hub + 3 levels');
ok(Object.values(game.levels).every((l) => l.min && !l.level), 'levels stored minified');
const tot = GP.gameTotals(game);
ok(tot.levels === 3 && tot.starsMax === 6 && GP.levelStats(game,"l2").stars.length === 1, `totals: 3 levels, ${tot.starsMax} stars max (two each on l1 and l2, one each on l3 and hub, including auto pid)`);
ok(GP.gameDoctor(game).filter((d) => d.severity === 'error').length === 0, 'Game Doctor: no errors');
ok(parseLinkTarget('game:l1#from-hub')?.entrance === 'from-hub' && parseLinkTarget('nope') === null, 'parseLinkTarget');

// ------------------------------------------------------------------ play slot 0
GS.deleteAllSaves(game.id, 3);
const R = (app.runner = new GameRunner(app, demoGameJSON()));
R.boot(); ok(R.phase === 'title', 'boot -> title');
R.fileSelect(); ok(R.phase === 'files', 'file select');
R.start(0, { fresh: true });
ok(R.cur?.levelId === 'hub' && app.world?.level?.name === 'Shelf Plaza', 'new file starts in the hub');
ok(R.save.active && R.save.data.created > 0 && GS.readSave(game.id, 0), 'save file created on disk (memory fallback in node)');
ok(app.world.ctx.gameInfo?.isHub === true && app.world.ctx.save === R.save, 'ctx.gameInfo + ctx.save wired');
let d2 = R.doorInfo('l2'), d3 = R.doorInfo('l3');
ok(R.isUnlocked('l1') && !d2.unlocked && /Pond Hop/.test(d2.reason) && !d3.unlocked && /4/.test(d3.reason), `locks: l2 "${d2.reason}", l3 "${d3.reason}"`);
const door2 = ent('progress_door', (e) => e.target === 'l2');
ok(door2?.info?.locked === true && door2.r.bars?.visible === true, 'locked door is barred in the hub');
// hub bonus star
const hs = ent('bonus_star'); hs.collect(app.world.ctx); step(40);
ok(R.save.isGot('hub', 'hub-star') && R.save.stars('hub') === 1 && R.save.stars() === 1, 'hub bonus star saved (1 star)');
// walk into door 1
const door1 = ent('progress_door', (e) => e.target === 'l1');
step(40);
const pl = app.world.ctx.player; const inDoor = door1.world(0, 0.2, 0.1); pl.teleport(inDoor); step(6);
ok(R.cur?.levelId === 'l1' && app.world.level.name === 'Pond Hop', 'walking into the Level Door travels to level 1');
ok(R.ret?.levelId === 'hub' && Array.isArray(R.ret.pos), 'return spot in front of the door remembered');
// level 1: coin with pid + bonus star, then win
const c1 = ent('coin', (e) => e.part.props.$pid === 'c1'); c1.collect(app.world.ctx);
const bs1 = ent('bonus_star'); bs1.collect(app.world.ctx); step(40);
ok(R.save.isGot('l1', 'c1') && R.save.isGot('l1', 'l1-star'), 'persistent coin + bonus star marked got at once');
app.world.ctx.game.win({ force: true });
ok(R.phase === 'clear' && app.hidWin === 1, 'win -> clear phase, HUD win card replaced');
await sleep(1250);
ok(R.lastClear?.levelId === 'l1' && R.lastClear.stars === 2 && R.lastClear.fresh === 2, `level clear: ${R.lastClear?.stars} stars (${R.lastClear?.fresh} new)`);
ok(R.lastClear.news.some((n) => /Gear Climb/.test(n)), `unlock news: ${R.lastClear.news.join(' | ')}`);
ok(R.lastClear.buttons[0] === 'hub', 'Continue goes back to the hub');
ok(GS.readSave(game.id, 0)?.cleared?.l1 === true, 'clear committed to disk');
R._afterClear('hub', 'l1', 'l2');
const back = app.world.ctx.player.pos; const want = R.ret?.pos || [0, 0, 0];
ok(R.cur.levelId === 'hub' && Math.hypot(back.x - want[0], back.z - want[2]) < 0.6, `back in the hub in front of door 1 (${back.x.toFixed(1)}, ${back.z.toFixed(1)})`);
ok(R.isUnlocked('l2') && !R.isUnlocked('l3'), 'l2 open, l3 still needs 4 stars (have 3)');
const door2b = ent('progress_door', (e) => e.target === 'l2');
ok(door2b?.info?.locked === false && door2b.r.bars?.visible === false, 'door 2 opens (bars gone) after the clear');
ok(ent('bonus_star')?.ghost === true, 'collected hub star is a ghost now');
// locked door refuses
ok(R.travelTo('game:l3') === false && R.cur.levelId === 'hub', 'travel to a locked level is refused');
// level 2: clear without its star
ok(R.travelTo('l2') && R.cur.levelId === 'l2', 'travel to level 2');
ok(R.statsFor('l2').stars.length === 1 && /^auto/.test(R.statsFor('l2').stars[0]), 'bonus star without $pid gets a stable auto pid');
app.world.ctx.game.win({ force: true }); await sleep(1250);
ok(R.save.stars() === 4 && R.lastClear.news.some((n) => /Sky Tower/.test(n)), `4 stars -> Sky Tower opens (${R.lastClear.news.join(' | ')})`);
// replay level 1: ghosts
R.travelTo('l1');
const g1 = ent('coin', (e) => e.part.props.$pid === 'c1'), g3 = ent('coin', (e) => !e.part.props.$pid), gs = ent('bonus_star');
ok(g1?.ghost === true && gs?.ghost === true && !g3?.ghost, 'replay: got coin + star are ghosts, plain coin is not');
gs.collect(app.world.ctx); step(40);
ok(R.save.stars('l1') === 2 && app.world.ctx.game.stars === 0, 'ghost star gives nothing new');
// restart keeps the game hooks
app.restartPlay(); ok(ent('coin', (e) => e.part.props.$pid === 'c1')?.ghost === true, 'restart re-applies ghosts');
// pause-menu exit from a level -> hub
ok(R.exitLabel() === 'Back to Shelf Plaza', `pause exit label "${R.exitLabel()}"`);
R.leaveLevel(); ok(R.cur.levelId === 'hub', 'leave level -> hub');
// finale
R.travelTo('l3'); app.world.ctx.game.win({ force: true }); await sleep(1250);
ok(R.lastClear.finale === true && R.lastClear.buttons[0] === 'credits' && R.save.data.finished === true, 'last level -> finished, ending offered');
for (let i = 0; i < 120; i++) R.tick(1 / 60);
R.credits(); ok(R.phase === 'title', 'credits (node: instant) -> title');
ok(GS.readSave(game.id, 0)?.playtime > 1.9, 'play time saved');

// ------------------------------------------------------------------ persistence, slot 2, copy / erase
const R2 = (app.runner = new GameRunner(app, demoGameJSON()));
R2.start(0);
ok(R2.save.isCleared('l3') && R2.save.stars() === 5 && R2.cur.levelId === 'hub', 'reload slot 0: progress kept, continues in the hub');
const sums = R2.slotSummaries(); ok(sums.length === 2 && sums[0] && sums[0].finished && sums[1] === null, 'file cards: slot 1 used (finished), slot 2 empty');
R2.start(1, { fresh: true });
ok(R2.save.slot === 1 && !R2.isUnlocked('l2') && R2.save.stars() === 0, 'slot 2 is a separate fresh adventure');
ok(GS.copySave(game.id, 0, 1) && GS.readSave(game.id, 1)?.cleared?.l2, 'copy slot 1 -> 2');
GS.deleteSave(game.id, 1); ok(GS.readSave(game.id, 1) === null, 'erase slot 2');
// arcade (no saving)
const A = new GameRunner(app, { ...demoGameJSON(), saveSlots: 0 }); app.runner = A; A.fileSelect();
ok(A.cur?.levelId === 'hub' && A.save.active === false && A.save.commit() === false, 'saveSlots 0: plays at once, nothing written');

// ------------------------------------------------------------------ codes, validation, rules
const code = await GP.exportGameCode(game); const back2 = await GP.importGameCode(code);
ok(/^TB2\./.test(code) && back2.id === game.id && GP.getLevel(back2, 'l2')?.parts.length === GP.getLevel(game, 'l2').parts.length, `share code round trip (${code.length} chars)`);
let threw = ''; try { await GP.importGameCode('TB1.xyz'); } catch (e) { threw = e; } ok(threw.code === 'corrupt' && /damaged/i.test(threw.message), 'bad code -> friendly error');
ok(!GP.validateGame('nonsense').ok && !GP.validateGame({}).ok && GP.validateGame(null).game.format === 'toybox-game', 'junk input never throws');
const messy = GP.validateGame({ format: 'toybox-game', levels: { a: { level: { name: 'A', parts: [] } }, b: { name: 'B', level: { parts: [] } } }, unlocks: [{ target: 'zzz', needs: { stars: 2 } }, { target: 'b', needs: {} }], worlds: 'x' });
ok(messy.game.worlds.length === 1 && messy.game.worlds[0].levels.length === 2 && messy.game.unlocks.length === 0, 'loose levels get a world, bad unlocks dropped');
const chain = GP.makeGame({ title: 'Chain', levels: { a: { name: 'A', parts: [{ id: 'x', type: 'start', pos: [0, 1, 0], props: {} }] }, b: { name: 'B', parts: [] }, c: { name: 'C', parts: [] } } });
ok(GP.isUnlocked(chain, GS.emptySave(), 'a') && !GP.isUnlocked(chain, GS.emptySave(), 'b') && GP.isUnlocked(chain, { ...GS.emptySave(), cleared: { a: true } }, 'b'), 'map worlds chain levels in order');
const loop = GP.makeGame({ title: 'Loop', levels: { a: { name: 'A', parts: [] }, b: { name: 'B', parts: [] } }, unlocks: [{ target: 'a', needs: { cleared: 'b' } }, { target: 'b', needs: { cleared: 'a' } }] });
ok(GP.gameDoctor(loop).some((d) => /never be reached/.test(d.msg)), 'Game Doctor finds an unlock loop');
ok(GP.gameDoctor(GP.makeGame({ levels: { a: { name: 'A', parts: [] } }, unlocks: [{ target: 'a', needs: { stars: 99 } }] })).some((d) => /99/.test(d.msg)), 'Game Doctor finds an impossible star count');
// ctx.save outside games
const W0 = new E.World({ version: 1, name: 'x', settings: {}, parts: [{ id: 's', type: 'start', pos: [0, 1, 0], props: {} }] }, { scene: new E.THREE.Scene(), camera: new E.THREE.PerspectiveCamera(), dom: null, registry: E.registry, kit: E.kit, sfx: NOOP_SFX, particles: NOOP_PARTICLES, hud: null, env: null, onExit() {} });
ok(W0.ctx.save.active === false && W0.ctx.save.markGot('x', 'p') === true && W0.ctx.save.commit() === false, 'outside a game ctx.save is inactive and harmless'); W0.dispose();

quiet.restore();
const errs = quiet.errs.filter((e) => !/AudioContext|WebGL|canvas/i.test(e));
ok(errs.length === 0, `no console errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
log(`\n${pass} passed, ${fail} failed`);
finish({ name: 'v1_game', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} game-core checks`, metrics: { pass, fail }, offenders });
process.exit(fail ? 1 : 0);
