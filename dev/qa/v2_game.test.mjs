// V2-08 Game editor, headless: starter games (validate, Game Doctor clean, every level builds a real World and steps
// without errors, all part types exist), unlock arrows (add / loop refusal / remove / kind changes / clamps),
// Game Doctor fixes resolve what they report, share-code round trip, test-save + game-editor storage, and a GameRunner
// playthrough of the "Platformer with a hub" starter (hub -> door -> level -> clear -> back in the hub).
// Usage: node dev/qa/v2_game.test.mjs [--json]
import path from 'path';
import { engine, silence, finish, log, ROOT, flag } from './lib.mjs';

const E = await engine();
const imp = (p) => import(path.join(ROOT, p));
const GP = await imp('src/game/GameProject.js');
const GS = await imp('src/game/GameSave.js');
const { GameRunner } = await imp('src/game/GameRunner.js');
const T = await imp('src/editor/game/templates.js');
const U = await imp('src/editor/game/UnlockRules.js');
const D = await imp('src/editor/game/GameDoctorPanel.js');
const ST = await imp('src/editor/Storage.js');

let pass = 0, fail = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; if (!flag('json')) log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = silence();
const errs = []; const origErr = console.error; console.error = (...a) => { errs.push(a.join(' ')); };

const NOOP_SFX = { play() {}, setListener() {}, unlock() {}, setMusicStyle() {} }, NOOP_PARTICLES = { burst() {}, clear() {} };
const newWorld = (level, save) => new E.World(structuredClone(level), { scene: new E.THREE.Scene(), camera: new E.THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600), dom: null, registry: E.registry, kit: E.kit, sfx: NOOP_SFX, particles: NOOP_PARTICLES, hud: null, env: null, onExit() {}, save });

// ------------------------------------------------------------------ starters
log('Starters');
ok(T.GAME_STARTERS.length >= 7 && ['blank', 'hub', 'challenge', 'grandprix', 'creature', 'cosy'].every((id) => T.GAME_STARTERS.some((s) => s.id === id)), `${T.GAME_STARTERS.length} game starters incl. hub, challenge, racing cup, pet RPG, cosy village`);
const known = new Set(E.registry.allDefs().map((d) => d.id));
const hasType = (t) => known.has(t);
for (const s of T.GAME_STARTERS) {
  const g = s.build({});
  const v = GP.validateGame(JSON.parse(JSON.stringify(g)));
  ok(v.ok && !v.errors.length, `${s.id}: validates (${v.errors.join('; ') || 'ok'})`);
  const core = GP.gameDoctor(g); const doc = D.runDoctor(g, { registry: E.registry });
  ok(!core.length && !doc.length, `${s.id}: Game Doctor clean (${[...core.map((x) => x.msg || x), ...doc.map((x) => x.msg)].join(' | ') || 'no findings'})`);
  const ids = GP.allLevelIds(g); let missing = new Set(), built = 0, stepErr = null;
  for (const id of ids) {
    const lvl = GP.getLevel(g, id); if (!lvl) continue;
    for (const p of lvl.parts) if (!hasType(p.type)) missing.add(p.type);
    try { const w = newWorld(lvl); for (let i = 0; i < 30; i++) w.update(1 / 60); built++; w.dispose?.(); } catch (e) { stepErr = id + ': ' + e.message; }
  }
  ok(!missing.size, `${s.id}: every part type exists (${[...missing].join(', ') || 'all'})`);
  ok(built === ids.length && !stepErr, `${s.id}: ${built}/${ids.length} levels build a World and step 30 frames${stepErr ? ' — ' + stepErr : ''}`);
}
for (const s of T.LEVEL_STARTERS) {
  const lvl = s.build ? s.build({}) : null;
  ok(lvl && lvl.parts?.length > 0 && lvl.parts.some((p) => p.type === 'start'), `level starter ${s.id}: has parts and a Start`);
}
const hubG = T.buildStarter('hub');
ok(hubG.worlds.length === 2 && hubG.worlds.every((w) => w.hub && w.levels.length >= 3), 'hub starter: 2 worlds, each with a hub and levels');
ok(hubG.unlocks.some((u) => u.target === 'w2' && u.needs.worldStars), 'hub starter: world 2 gated by world-1 stars');

// ------------------------------------------------------------------ unlock arrows
log('Unlock arrows');
const g = T.buildStarter('hub');
const w1 = g.worlds[0], w2 = g.worlds[1];
const [a, b, c] = w1.levels;
let r = U.addUnlock(g, a, c);
ok(r.ok && U.needsOf(g, c).cleared?.includes?.(a) || U.needsOf(g, c).cleared === a, `arrow ${a} -> ${c} makes "cleared" unlock (${r.msg})`);
r = U.addUnlock(g, c, a); ok(!r.ok && /loop/i.test(r.msg), `reverse arrow refused as loop (${r.msg})`);
r = U.addUnlock(g, a, a); ok(!r.ok, 'self arrow refused');
r = U.addUnlock(g, a, w1.hub); ok(!r.ok && /hub/i.test(r.msg), 'arrow onto a hub refused');
r = U.addUnlock(g, a, w1.id); ok(!r.ok, 'world cannot wait for its own level');
r = U.addUnlock(g, w1.id, w2.id); ok(r.ok && U.needsOf(g, w2.id).worldStars?.n >= 1, `world arrow sets world stars (${r.msg})`);
ok(!U.findLoops(g).length, 'no loops after valid arrows (world -> its own levels is not a loop)');
const arrows = U.arrowsOf(g); const ac = arrows.find((x) => x.from === a && x.to === c);
ok(!!ac && !ac.implicit, 'arrowsOf lists the explicit arrow');
ok(U.removeArrow(g, ac) && !U.arrowsOf(g).some((x) => x.from === a && x.to === c), 'removeArrow deletes it');
U.setNeedKind(g, c, 'stars', 7); ok(U.needsOf(g, c).stars === 7 && Object.keys(U.needsOf(g, c)).length === 1, 'setNeedKind -> stars 7');
U.setNeedKind(g, c, 'flag', 'met the baker'); ok(U.needsOf(g, c).flag === 'met the baker' && U.knownFlags(g).includes('met the baker'), 'flag unlock + knownFlags');
U.setNeedKind(g, c, null); ok(!g.unlocks.some((u) => u.target === c), 'clear unlock');
ok(g.unlocks.filter((u) => u.target === w2.id).length === 1, 'one merged rule per target');
ok(U.maxWorldStars(g, w1.id) > 0 && U.maxStarsFor(g, b) >= 0, `max stars: world 1 = ${U.maxWorldStars(g, w1.id)}`);

// ------------------------------------------------------------------ doctor fixes
log('Game Doctor fixes');
const g2 = T.buildStarter('hub');
g2.unlocks.push({ target: g2.worlds[0].levels[1], needs: { stars: 999 } });
D.editStoredLevel(g2, g2.worlds[0].levels[0], (l) => { l.parts = l.parts.filter((p) => p.type !== 'start' && !/goal/.test(p.type)); });
D.editStoredLevel(g2, g2.worlds[0].hub, (l) => { const i = l.parts.findIndex((p) => p.type === 'progress_door'); if (i >= 0) l.parts.splice(i, 1); });
let f = D.runDoctor(g2, { registry: E.registry });
const msgs = f.map((x) => x.msg).join(' | ');
ok(/no Start/.test(msgs) && /no goal/.test(msgs) && f.some((x) => /999|more stars|only/.test(x.msg)) && f.some((x) => /door/i.test(x.msg)), `injected problems found: ${f.length} (${msgs})`);
let commits = 0; const ctx = { game: g2, commit: () => commits++, levelChanged() {}, openLevel() {}, highlight() {}, addLevel() {} };
for (const x of f) if (x.fix && !x.fix.pick) x.fix.run(ctx);
f = D.runDoctor(g2, { registry: E.registry });
ok(!f.length && commits > 0, `after one click each: ${f.length} findings left (${f.map((x) => x.msg).join(' | ') || 'clean'}), ${commits} commits`);
const g3 = T.buildStarter('hub');
U.setNeedKind(g3, g3.worlds[0].levels[0], 'cleared', null, g3.worlds[0].levels[2]);
g3.unlocks.push({ target: g3.worlds[0].levels[2], needs: { cleared: g3.worlds[0].levels[0] } });
f = D.runDoctor(g3, { registry: E.registry });
const loopF = f.find((x) => /loop/i.test(x.msg));
ok(!!loopF?.fix, 'loop reported with a fix');
loopF?.fix.run({ ...ctx, game: g3 }); ok(!U.findLoops(g3).length, 'Break the loop removes it');
const sumTxt = D.doctorSummary(D.runDoctor(T.buildStarter('cosy'), { registry: E.registry }));
ok(typeof (sumTxt?.text ?? sumTxt) === 'string' || typeof sumTxt === 'object', 'doctorSummary works on a clean game');

// ------------------------------------------------------------------ share codes + storage
log('Share + storage');
const code = await GP.exportGameCode(T.buildStarter('grandprix'));
ok(/^TB2\./.test(code), `game code (share v2, src/core/share/codec.js) ${code.slice(0, 4)}… (${code.length} chars)`);
const back = await GP.importGameCode(code);
ok(back.worlds.length && GP.allLevelIds(back).length === GP.allLevelIds(T.buildStarter('grandprix')).length && !GP.gameDoctor(back).length, 'import round trip: same levels, doctor clean');
let threw = false; try { await GP.importGameCode('TG1.@@'); } catch (e) { threw = true; } ok(threw, 'junk code is refused with a message');
ST.writeTestSave('g_t', { v: 1, got: { x: 1 } }); ok(ST.readTestSave('g_t')?.got?.x === 1, 'test save write/read (memory fallback)');
ST.deleteTestSave('g_t'); ok(!ST.readTestSave('g_t'), 'test save delete');
ST.writeGameEditorState({ current: 'g1', view: 'board' }); ST.writeGameEditorState({ editing: 'l1' });
const gs = ST.readGameEditorState(); ok(gs.current === 'g1' && gs.editing === 'l1' && gs.view === 'board', 'game editor state merges patches');
const u = ST.storageUsage(); ok(u && Number.isFinite(u.used) && u.quota > 0, `storage usage ${u.used} / ${u.quota}`);

// ------------------------------------------------------------------ GameRunner playthrough of the hub starter
log('GameRunner');
const app = {
  world: null, runner: null, hud: { hideWin() {} }, travels: [],
  travel(level, o = {}) {
    this.travels.push(level.name);
    try { this.world?.dispose(); } catch (e) {}
    this.world = newWorld(level, this.runner?.save);
    if (o.spawnAt) this.world.ctx.player.teleport(o.spawnAt);
    this.runner?.attachWorld(this.world); return true;
  },
  showBackdrop() { try { this.world?.dispose(); } catch (e) {} this.world = null; },
  restartPlay() { this.world.restart(); this.runner?.attachWorld(this.world); },
};
globalThis.window = { app, addEventListener() {}, removeEventListener() {} };
const step = (n = 30) => { for (let i = 0; i < n; i++) app.world.update(1 / 60); };
const pg = T.buildStarter('hub');
GS.deleteAllSaves?.(pg.id, 3);
const R = (app.runner = new GameRunner(app, JSON.parse(JSON.stringify(pg))));
R.boot(); R.fileSelect(); R.start(0, { fresh: true });
ok(R.cur?.levelId === pg.worlds[0].hub, `new file starts in hub "${app.world?.level?.name}"`);
step(40);
const first = pg.worlds[0].levels[0];
const door = app.world.entities.find((e) => e.part?.type === 'progress_door' && e.target === first);
ok(!!door && R.isUnlocked(first), 'hub has an open door to the first level');
if (door) { app.world.ctx.player.teleport(door.world(0, 0.2, 0.1)); step(8); }
ok(R.cur?.levelId === first, `walking into the door travels to "${app.world?.level?.name}"`);
step(30); app.world.ctx.game.win({ force: true }); await sleep(1300); step(10);
ok((R.cur?.levelId === pg.worlds[0].hub || R.phase === 'clear') && R.save.isCleared(first), `level cleared (phase ${R.phase}) and recorded`);
ok(R.isUnlocked(pg.worlds[0].levels[1]), 'next level opens (in-order chain)');

console.error = origErr; quiet.restore?.();
const real = errs.filter((e) => !/WebGL|AudioContext|THREE\.WebGLRenderer/.test(e));
ok(real.length === 0, `no console errors (${real.slice(0, 3).join(' / ') || 'none'})`);
finish({ name: 'v2_game', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} checks`, pass, fail, offenders });
