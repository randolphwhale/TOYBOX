// w4_fold helper: print fold def ids with their prop defaults (filter regex as argv[2]). Used while laying out the showcases.
import { engine } from './lib.mjs';
await engine();
const d = (await import('../../src/franchises/fold/index.js')).default;
const want = process.argv[2] ? new RegExp(process.argv[2]) : /./;
for (const x of d.defs) if (want.test(x.id)) console.log(x.id, '|', x.category, '|', x.size, '|', Object.entries(x.props || {}).map(([k, v]) => k + '=' + JSON.stringify(v?.default)).join(' '));
process.exit(0);
