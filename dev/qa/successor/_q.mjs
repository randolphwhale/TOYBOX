import * as THREE from 'three'; import { engine } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js');
const m = new PlayerModel(kit, {}, 'lass'), p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 9), yaw: 0.001, state: 'run', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null };
for (let i = 0; i < 40; i++) { p.stateTime += 1 / 60; m.update(1 / 60, p); if (i > 15 && i % 2 === 0) { const L = m.cloth.lift; console.log(i, 'boots', [24, 27].map((b) => [0, 1, 2].map((k) => L[b + k].toFixed(2)).join(' ')).join(' | '), 'back lift', L[12].toFixed(2), 'open max', Math.max(...L.slice(0, 24)).toFixed(2), 'torso', m.torso.rotation.x.toFixed(2)); } }
process.exit(0);
