import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const { getSpecialShowcases, getShowcases } = await import('../../src/franchises/index.js');
const sfx = { play() {}, setListener() {} }, particles = { burst() {} };
const list = [...getSpecialShowcases(), ...getShowcases()];
console.log('specials', getSpecialShowcases().length, 'franchise showcases', getShowcases().length);
let bad = 0;
for (const s of list) {
  const errs = []; const oe = console.error; console.error = (...a) => errs.push(a.map(String).join(' '));
  const ow = console.warn; console.warn = () => {};
  let n = 0;
  try {
    const scene = new THREE.Scene();
    const w = new World(structuredClone(s.level), { scene, camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx, particles, hud: null, env: null, onExit() {} });
    n = w.entities.length;
    for (let f = 0; f < 180; f++) w.update(1 / 60);
    w.restart(); for (let f = 0; f < 20; f++) w.update(1 / 60);
    w.dispose();
  } catch (e) { errs.push('THROW ' + (e.stack || e)); }
  console.error = oe; console.warn = ow;
  const unknown = s.level.parts.filter((p) => !registry.get?.(p.type) && !registry.def?.(p.type)).length;
  if (errs.length) bad++;
  console.log((errs.length ? 'FAIL ' : 'ok   ') + (s.modeLabel || s.franchise).padEnd(14), (s.level.name || '').padEnd(36), 'ents', n, errs.length ? errs.length + ' errs: ' + errs[0].slice(0, 220) : '');
}
console.log('bad', bad);
