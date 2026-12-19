import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const only = process.argv[2] || 'cw_';
const defs = registry.allDefs().filter(d => d.id.startsWith(only) || (only==='enemies' && d.category==='enemies'));
const parts = [{ id: 'g', type: 'block', pos: [0, -1, 0], scale: [80, 1, 80] }]; let i = 0;
for (let r = 0; r < (only==='enemies'?1:5); r++) for (const d of defs) { if (d.hidden) continue; parts.push({ id: 'p' + i, type: d.id, pos: [((i % 10) - 5) * 7, 0, (Math.floor(i / 10) - 5) * 7], yaw: 0, scale: [1,1,1], props: {} }); i++; }
const level = { version: 1, name: 't', settings: { killY: -30 }, parts };
const oe=console.error; const errs=[]; console.error=(...a)=>errs.push(a.join(' '));
const w = new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } });
for (let f = 0; f < 30; f++) w.update(1/60);
const t0 = performance.now(); for (let f = 0; f < 300; f++) w.update(1 / 60);
console.error=oe;
console.log(only, 'parts', i, 'ents', w.entities.length, 'ms/frame', ((performance.now() - t0)/300).toFixed(2), 'errs', errs.length); errs.slice(0,8).forEach(e=>console.log(' ', e.slice(0,300)));
