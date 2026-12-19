// Headless smoke test for World with the real registry (whatever parts exist right now). Run: node dev/A/world.smoke.mjs
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const defs = registry.allDefs();
console.log('defs:', defs.length, defs.map((d) => d.id).join(' '));
const parts = [{ id: 'g', type: defs.find((d) => d.id === 'block') ? 'block' : defs[0].id, pos: [0, -1, 0], scale: [30, 1, 30] }];
let i = 0;
for (const d of defs) { if (d.hidden) continue; parts.push({ id: 'p' + i, type: d.id, pos: [((i % 8) - 4) * 4, 0, (Math.floor(i / 8) - 3) * 4], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); i++; }
const scene = new THREE.Scene();
const sfx = { play() {}, setListener() {} }, particles = { burst() {} };
const level = { version: 1, name: 't', settings: { killY: -30 }, parts };
const errs = []; const oe = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ')); };
const w = new World(level, { scene, camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx, particles, hud: null, env: null, onExit() {} });
console.error = oe;
console.log('entities', w.entities.length, 'colliders', w.col.all.size, 'player', !!w.player, 'construct errors', errs.length);
errs.slice(0, 10).forEach((e) => console.log('  ERR', e.slice(0, 300)));
const e2 = []; console.error = (...a) => { e2.push(a.map(String).join(' ')); };
const t0 = performance.now();
for (let f = 0; f < 300; f++) w.update(1 / 60);
console.error = oe;
console.log('300 frames in', (performance.now() - t0).toFixed(0), 'ms; player pos', w.player?.pos?.toArray().map((v) => v.toFixed(2)).join(','), 'grounded', w.player?.grounded, 'update errors', e2.length);
e2.slice(0, 10).forEach((e) => console.log('  ERR', e.slice(0, 300)));
w.restart(); for (let f = 0; f < 30; f++) w.update(1 / 60);
console.log('after restart entities', w.entities.length, 'colliders', w.col.all.size);
w.dispose(); console.log('disposed; scene children', scene.children.length);
{ const w2 = new World(structuredClone(level), { scene, camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx, particles });
  const a = w2.entities.map((e) => e.part.type); w2.restart(); const b = w2.entities.map((e) => e.part.type);
  const cnt = (l) => l.reduce((m, t) => ((m[t] = (m[t] || 0) + 1), m), {});
  const ca = cnt(a), cb = cnt(b); for (const k of new Set([...a, ...b])) if (ca[k] !== cb[k]) console.log('diff', k, ca[k], cb[k]);
  w2.dispose(); }
