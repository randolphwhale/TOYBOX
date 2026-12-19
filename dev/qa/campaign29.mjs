import path from 'path';
import { engine, silence, finish, log, ROOT, flag } from './lib.mjs';
import { demoGameJSON } from './v1_game_fixture.mjs';

const E = await engine();
const GP = await import(path.join(ROOT, 'src/game/GameProject.js'));
const GS = await import(path.join(ROOT, 'src/game/GameSave.js'));
const { GameRunner, parseLinkTarget } = await import(path.join(ROOT, 'src/game/GameRunner.js'));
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
import assert from 'node:assert/strict';
import {storyFor} from '../../src/ui/StoryBook.js';
import {example,inherit} from '../../src/game/Threads.js';
const g=demoGameJSON();g.options={...g.options,threads:{plus:true,keepMeters:true,scenes:example()}};
const r=app.runner=new GameRunner(app,g);
r.start(0);step(5);
let s=storyFor(app);
assert.ok(s);assert.equal(s.t.available()[0].id,'bell');
const pick=key=>{const a=s.t.available().find(x=>x.id===key);assert.ok(a,key);assert.ok(s.t.choose(a,a.answers[0]))};
pick('bell');
assert.ok(r.travelTo('l1',{force:true}));step(5);s=storyFor(app);
assert.ok(s.save.getFlag('keeper_saved'));pick('anchor');pick('light');
const dest=GS.createSaveApi({gameId:r.game.id,slot:1});
assert.ok(inherit(s.book,r.save,dest));dest.commit();
assert.equal(GS.readSave(r.game.id,0).finished,true);
assert.equal(GS.readSave(r.game.id,1).finished,false);
r.start(1);step(5);s=storyFor(app);
assert.equal(s.t.value('Mercy'),15);assert.ok(s.t.available().some(a=>a.id==='echo'));assert.equal(s.t.ended(),undefined);
console.log('PASS • hub to l1, fork, ending, new slot, inherited scores and bonus scene');
r.dispose();app.world?.dispose();
