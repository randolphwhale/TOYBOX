// Legacy pieces stay beside their remakes (w): when a piece's Build 42 model is replaced, a piece that still builds the Build 42 model must
// be in the registry (shown with the legacy library on). legacyModels.json holds a signature of every Build 42 model, made from the legacy
// branch; legacyModels.known.json names the pieces that may differ, each with its reason.
// Run: node dev/qa/successor/legacyModels.test.mjs       Make the signatures again: ... --write <folder of a legacy checkout>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createHash } from 'crypto';
const HERE = path.dirname(fileURLToPath(import.meta.url)), write = process.argv.indexOf('--write'), ROOT = write > 0 ? path.resolve(process.argv[write + 1]) : path.resolve(HERE, '../../..');
const { engine, silence, installDomStub } = await import(path.join(ROOT, 'dev/qa/lib.mjs')); installDomStub(); globalThis.Path2D ??= class { constructor() { return new Proxy(this, { get: () => () => {} }); } };
const quiet = silence(), { registry, kit } = await engine(); await registry.ensureAll();
const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }, random = Math.random; // models with random colours come out the same every time
// how a model looks from far enough away: triangles, the space it takes and its colours
function signature(d) {
  const props = {}; for (const k in d.props || {}) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
  Math.random = seeded();
  try {
    const root = d.buildMesh({ id: 'it', type: d.id, pos: [0, 0, 0], scale: [1, 1, 1], yaw: 0, rot: 0, props }, kit); root.updateMatrixWorld(true);
    let tri = 0; const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], cols = new Set();
    root.traverse((m) => {
      const P = m.isMesh && m.geometry.attributes.position; if (!P) return; tri += (m.geometry.index || P).count / 3; for (const x of [].concat(m.material)) if (x?.color) cols.add(x.color.getHexString());
      const e = m.matrixWorld.elements; for (let i = 0; i < P.count; i++) for (let k = 0; k < 3; k++) { const v = e[k] * P.getX(i) + e[4 + k] * P.getY(i) + e[8 + k] * P.getZ(i) + e[12 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    });
    const round = (v) => (Math.round(v * 20) / 20 || 0).toFixed(2);
    return createHash('sha1').update([Math.round(tri), ...lo.map(round), ...hi.map(round), ...[...cols].sort()].join()).digest('base64url').slice(0, 10);
  } catch (e) { return 'fails'; } finally { Math.random = random; }
}
const now = {}; for (const d of registry.allDefs()) now[d.id] = signature(d);
quiet.restore();
const FILE = path.join(HERE, 'legacyModels.json');
if (write > 0) { fs.writeFileSync(FILE, '{\n' + Object.entries(now).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}\n'); console.log(Object.keys(now).length + ' signatures written'); process.exit(0); }
const old = JSON.parse(fs.readFileSync(FILE)), known = JSON.parse(fs.readFileSync(path.join(HERE, 'legacyModels.known.json'))), builds = new Set(Object.values(now));
const excused = new Map(Object.entries(known).flatMap(([why, ids]) => ids.map((id) => [id, why])));
const gone = [], lost = [], settled = []; let kept = 0;
for (const [id, sig] of Object.entries(old)) {
  if (!(id in now)) { gone.push(id); continue; } const same = now[id] === sig; if ((same || builds.has(sig)) && excused.has(id) && !/run to run/.test(excused.get(id))) settled.push(id);
  if (same || excused.has(id)) continue; if (builds.has(sig)) kept++; else lost.push(id);
}
console.log(`${Object.keys(old).length} Build 42 pieces. ${kept} remade with the legacy one beside them, ${excused.size} known to differ.`);
if (settled.length) console.log('  need no excuse any more, take them out of legacyModels.known.json: ' + settled.join(', '));
for (const id of gone) console.log(`  FAIL ${id} is no longer in the game: old levels need it`);
for (const id of lost) console.log(`  FAIL ${id}: no piece builds its Build 42 model any more`);
if (lost.length) console.log('Keep the legacy one beside its remake: docs/successor/PIECE-CHECKLIST.md, "Before you start".');
console.log(gone.length + lost.length ? 'FAILED' : 'ok'); process.exit(gone.length + lost.length ? 1 : 0);
