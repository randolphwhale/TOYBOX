// Winning at the table wins the level a moment later. That moment is game time: standing still in the pause menu does not use it up.
import assert from 'node:assert/strict';
import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const part = (type, pos, props = {}, scale = [1, 1, 1]) => ({ id: type, type, pos, scale, props, rot: 0, yaw: 0 });
const stage = async (props = {}) => {
  const w = await makeWorld({ version: 1, name: 'table', settings: { killY: -40 }, parts: [part('start', [0, 0, -3]), part('block', [0, -1, 0], {}, [40, 1, 40]), part('volley_net', [0, 0, 0], { sport: 'tabletennis' }), part('volley_controller', [8, 0, 0], props)] });
  const S = { w, wins: 0, tick(n) { for (let i = 0; i < n; i++) w.update(1 / 60); } }, g = w.ctx.game, win = g.win;
  g.win = (...a) => { S.wins++; return win?.apply(g, a); }; S.tick(30); S.court = w.ctx.volley.nets[0].court; return S;
};
{ const S = await stage(); S.court._miniClosed({ won: true });
  await new Promise((r) => setTimeout(r, 700)); assert.equal(S.wins, 0, 'nothing happens while the game stands still');
  S.tick(18); assert.equal(S.wins, 0, 'not at once'); S.tick(12); assert.equal(S.wins, 1, 'then the level is won'); S.tick(60); assert.equal(S.wins, 1, 'once'); }
{ const S = await stage(); S.court._miniClosed({ won: false }); S.tick(60); assert.equal(S.wins, 0, 'a lost match wins nothing'); }
{ const S = await stage({ winLevel: false }); S.court._miniClosed({ won: true }); S.tick(60); assert.equal(S.wins, 0, 'nor does a table that is not the goal'); }
console.log('PASS tableWin'); process.exit(0);
