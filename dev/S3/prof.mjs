import * as THREE from 'three';
const { registry } = await import('/home/user/toybox/src/registry.js');
const { kit } = await import('/home/user/toybox/src/gfx/meshkit.js');
const { World } = await import('/home/user/toybox/src/play/World.js');
const defs = registry.allDefs();
const parts = [{ id: 'g', type: 'block', pos: [0, -1, 0], scale: [30, 1, 30] }];
let i = 0;
for (const d of defs) { if (d.hidden) continue; parts.push({ id: 'p' + i, type: d.id, pos: [((i % 8) - 4) * 4, 0, (Math.floor(i / 8) - 3) * 4], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); i++; }
const oe = console.error; console.error = () => {}; const ow = console.warn; console.warn = () => {};
const w = new World({ version: 1, name: 't', settings: { killY: -30 }, parts }, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} }, hud: null, env: null, onExit() {} });
for (let f = 0; f < 60; f++) w.update(1 / 60);
const cost = new Map();
for (const e of w.entities) { if (typeof e.update !== 'function') continue; const u = e.update; e.update = function (dt, c) { const t = performance.now(); try { return u.call(this, dt, c); } finally { const k = this.part.type; cost.set(k, (cost.get(k) || 0) + performance.now() - t); } }; }
const pl = w.player; const fu = pl.fixedUpdate; let pt = 0; pl.fixedUpdate = function (...a) { const t = performance.now(); try { return fu.apply(this, a); } finally { pt += performance.now() - t; } };
const sep = w._separateActors; let st = 0; w._separateActors = function (h) { const t = performance.now(); sep.call(this, h); st += performance.now() - t; };
const sy = w._syncColliders; let syt = 0; w._syncColliders = function (h) { const t = performance.now(); sy.call(this, h); syt += performance.now() - t; };
const eb = w._egBuild; let ebt = 0, ebn = 0; w._egBuild = function () { const t = performance.now(); eb.call(this); ebt += performance.now() - t; ebn++; };
const t0 = performance.now(); for (let f = 0; f < 300; f++) w.update(1 / 60); const tot = performance.now() - t0;
console.log("egBuild ms/frame", (ebt / 300).toFixed(3), "builds", ebn);
console.error = oe;
const arr = [...cost].sort((a, b) => b[1] - a[1]); const sum = arr.reduce((s, x) => s + x[1], 0);
console.log('ms/frame', (tot / 300).toFixed(2), 'entity updates', (sum / 300).toFixed(2), 'player', (pt / 300).toFixed(2), 'sep', (st / 300).toFixed(2), 'sync', (syt / 300).toFixed(2), 'n', w.entities.length);
console.log('acts', [0, 1, 2].map((a) => w.entities.filter((e) => (e._act | 0) === a).length), 'nonactor updaters', w.entities.filter((e) => !e.isActor && !e._static && typeof e.update === 'function').length);
for (const [k, v] of arr.slice(0, 25)) console.log((v / 300).toFixed(3), k);
{ const L = w.entities; let t = performance.now(); for (let r = 0; r < 100; r++) for (const e of L) { if (e.alive === false || !e.pos) continue; } console.log('pos loop', ((performance.now() - t) / 100).toFixed(3));
  t = performance.now(); for (let r = 0; r < 100; r++) for (const e of L) { const br = e.body?.radius; } console.log('body loop', ((performance.now() - t) / 100).toFixed(3));
  t = performance.now(); for (let r = 0; r < 100; r++) for (let i = 0; i < L.length; i++) { L[i]._ei = i; } console.log('ei loop', ((performance.now() - t) / 100).toFixed(3));
  const slow = []; for (const e of L) { const t1 = performance.now(); for (let r = 0; r < 200; r++) { e.alive; e.pos; e.body; } const d = performance.now() - t1; if (d > 1) slow.push([e.part?.type, d.toFixed(1)]); } console.log('slow getters', slow.slice(0, 10)); }
{ let t = performance.now(); for (let r = 0; r < 100; r++) eb.call(w); console.log('egBuild direct', ((performance.now() - t) / 100).toFixed(3), 'cells', w._eg.size, 'maxR', w._egR);
  const big = w.entities.filter((e) => (e.body?.radius ?? 0) > 3).map((e) => e.part.type + ':' + e.body.radius); console.log(big.slice(0, 10)); }
