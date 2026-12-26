// W5a-INFRA (V3_WAVE5 1.5): headless GameRunner harness (the fake App of v1_game.test.mjs, made reusable). Node only.
//   const G = await openGame(gameOrId, { slot = 0, save?: SaveData fixture, fresh = true, unlockAll = false, seed = 1, start = true, from? })
//   G.runner (GameRunner), G.game (validated GameProject), G.app (fake App), G.world() (current World|null), G.input (scripted stub input,
//   re-attached to every World; bots write move / jump / action into it), G.save (runner.save, the ctx.save api)
//   G.step(dt = 1/60) one frame (World.update + runner.tick); G.frames(n, dt?) n frames; G.travel(levelId, entrance?) (forced travel)
//   G.clear(result?) clears the current level now (as if its goal was reached; LevelClear runs synchronously: no 1.1 s timer here)
//   G.levelId() current level id;  G.phase();  G.hero() the player controller;  G.close()
// gameOrId: a GameProject / JSON, a built-in id ('tb-school', ...: src/games/index.js loadBuiltinGame) or 'tb-fixture' (src/games/_fixture).
// Win events are handled synchronously (runner._onWin is replaced on this instance), so a route's clear is deterministic in frames.
import path from 'path';
import { opt, engine, silence, ROOT, stubInput, setInput, seedRandom } from './lib.mjs';

const NOOP_SFX = { play() {}, setListener() {}, unlock() {}, setMusicStyle() {} }, NOOP_PARTICLES = { burst() {}, clear() {} };
let mods = null;
async function load() {
  if (mods) return mods;
  const E = await engine();
  const GP = await import(path.join(ROOT, 'src/game/GameProject.js'));
  const GS = await import(path.join(ROOT, 'src/game/GameSave.js'));
  const GR = await import(path.join(ROOT, 'src/game/GameRunner.js'));
  const GI = await import(path.join(ROOT, 'src/games/index.js'));
  return (mods = { E, GP, GS, GR, GI });
}
export async function resolveGame(gameOrId) {
  const { GP, GI } = await load();
  if (typeof gameOrId === 'string') {
    if (gameOrId === 'tb-fixture') { const fx = await import(path.join(ROOT, 'src/games/_fixture/index.js')); const { makeGame, validateGame } = GP; return validateGame(await fx.buildGame({ makeGame, validateGame, chunks: [], meta: fx.meta })).game; }
    return GI.loadBuiltinGame(gameOrId);
  }
  return GP.validateGame(gameOrId).game;
}

export async function openGame(gameOrId, o = {}) {
  const { E, GS, GR } = await load();
  const game = await resolveGame(gameOrId);
  const restoreRand = seedRandom(o.seed ?? 1);
  const quiet = o.quiet === false ? null : silence();
  const input = stubInput();
  const mode = o.mode || opt('mode', '');
  if (mode && !['keys','hands'].includes(mode)) throw new Error('Expected --mode keys or --mode hands');
  input.scheme = mode === 'hands' ? 'th' : 'km';
  input.family = input.scheme;
  const app = {
    world: null, runner: null, hud: { hideWin() {} }, travels: [],
    travel(level, t = {}) {
      this.travels.push({ name: level.name, levelId: this.runner?.cur?.levelId });
      try { this.world?.dispose(); } catch (e) {}
      const cam = new E.THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600);
      this.world = new E.World(structuredClone(level), { scene: new E.THREE.Scene(), camera: cam, dom: null, registry: E.registry, kit: E.kit, sfx: NOOP_SFX, particles: NOOP_PARTICLES, hud: null, env: null, onExit() {}, save: this.runner?.save, gameInfo: this.runner && !this.runner.disposed ? this.runner.gameInfo() : undefined });
      setInput(this.world, input);
      if (t.spawnAt) { const p = this.world.ctx.player; p.teleport(t.spawnAt); if (t.spawnYaw != null) p.yaw = t.spawnYaw; }
      this.runner?.attachWorld(this.world);
      return true;
    },
    showBackdrop() { try { this.world?.dispose(); } catch (e) {} this.world = null; },
    restartPlay() { this.world.restart(); setInput(this.world, input); this.runner?.attachWorld(this.world); },
  };
  const hadWindow = 'window' in globalThis; const prevWindow = globalThis.window;
  globalThis.window = { app, addEventListener() {}, removeEventListener() {} };
  const slot = o.slot ?? 0;
  if (o.fresh !== false || o.save) GS.deleteSave(game.id, slot);
  if (o.save) GS.writeSave(game.id, slot, GS.migrateSave(o.save));
  const runner = (app.runner = new GR.GameRunner(app, game, { unlockAll: !!o.unlockAll, from: o.from }));
  // synchronous level clear (the real runner waits 1.1 s of wall time for the win fanfare)
  runner._onWin = (world, p) => {
    if (runner.phase !== 'play' || !runner.cur || app.world !== world) return;
    const result = { levelId: runner.cur.levelId, stars: p?.stars | 0, time: +p?.time || world.ctx?.game?.time || 0, coins: p?.coins | 0 };
    runner.levelCleared(result);
  };
  if (o.start !== false) runner.start(slot, { fresh: o.fresh !== false });
  const G = {
    game, app, runner, input,
    get save() { return runner.save; },
    world: () => app.world,
    hero: () => app.world?.ctx?.player || null,
    levelId: () => runner.cur?.levelId || null,
    phase: () => runner.phase,
    step(dt = 1 / 60) { if (app.world) { app.world.update(dt); runner.tick(dt); } return G; },
    frames(n, dt = 1 / 60) { for (let i = 0; i < n; i++) G.step(dt); return G; },
    travel(levelId, entrance = null) { return runner.travelTo('game:' + levelId + (entrance ? '#' + entrance : ''), { force: true }); },
    clear(result = {}) { const id = runner.cur?.levelId; if (!id) return false; runner.levelCleared({ levelId: id, time: app.world?.ctx?.game?.time || 0, ...result }); return true; },
    close() {
      try { runner.dispose(); } catch (e) {} try { app.world?.dispose(); } catch (e) {} app.world = null;
      quiet?.restore(); restoreRand();
      if (hadWindow) globalThis.window = prevWindow; else delete globalThis.window;
      return quiet?.errs || [];
    },
  };
  return G;
}
