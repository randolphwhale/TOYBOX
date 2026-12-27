// Plays back a drive that w saved with K on the Kart test track (kits/kart/drive/record.js), step for step, and says how far off it ends.
//   node kartReplay.mjs DRIVE.json LEVEL.json [--trace]       (levels: /mnt/project-files/successor/karts/kart-test-track.json)
import fs from 'node:fs'; import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { replay } = await import('../../../src/kits/kart/drive/record.js'), { SURFACES } = await import('../../../src/parts/kit_kart_track.js');
const data = JSON.parse(fs.readFileSync(process.argv[2])), level = JSON.parse(fs.readFileSync(process.argv[3])); level.settings = { ...level.settings, kartDrive: 'new' };
const w = await makeWorld(level, { noBatch: true, scene: false }), kart = w.entities.find((e) => e.isKart); w.player.mount(kart); w.update(1 / 60);
let t = 0, next = 0; const off = replay(kart.kb, data, SURFACES, process.argv.includes('--trace') ? (k, dt) => { t += dt; if (t >= next) { next += 0.25; console.log(t.toFixed(2), k.mode, k.surface.id, 'v', k.speed.toFixed(1), 'slip', (k.slip * 57.3).toFixed(0), k.driftDir ? 'drift ' + k.tier : '', k.boostT > 0 ? 'boost' : '', k.airborne ? 'air' : '', k.pos.toArray().map((v) => v.toFixed(2)).join(' ')); } } : null);
console.log(`${data.page || ''} ${data.parts.length} parts, changed numbers ${JSON.stringify(data.feel)}: ends ${off.toExponential(1)} m off`); process.exit(off < 1e-6 ? 0 : 1);
