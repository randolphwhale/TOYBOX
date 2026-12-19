// Recheck the previous inventory without blessing new issues. The full
// checker is still needed to catch previously passing pieces that regress.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
const file='dev/qa/snapshots/p1_collide.json';
const prior=process.argv.includes('--previous');
if(prior && process.argv.includes('--shrink'))throw Error('Cannot update the live inventory from a historical snapshot');
const snapshot=JSON.parse(fs.readFileSync(prior?'docs/qa/polish/prior-inventory.json':file));
const ids=Object.keys(snapshot.offenders);
if(!ids.length){console.log('No known mismatches. Run p1_collide for a full audit.');process.exit(0);}
const out=prior?'docs/qa/polish/scenery.json':'docs/qa/release/inventory.json';
const result=spawnSync(process.execPath,['dev/qa/p1_collide.mjs','--ids',ids.join(','),'--report',out,'--verbose'],{encoding:'utf8'});
console.log(result.stdout);if(result.stderr)console.error(result.stderr);
const count=Number(result.stdout.match(/p1_collide: (\d+) defs/)?.[1]);
if(result.status!==0||count!==ids.length) throw Error('Incomplete sweep or new failures. Kept previous inventory.');
const report=JSON.parse(fs.readFileSync(out));
const remaining=new Set(report.map(r=>r.id));
const fixed=ids.filter(id=>!remaining.has(id));
console.log('Resolved',fixed.length,fixed.join(' '));
if(process.argv.includes('--shrink')){
 for(const id of fixed)delete snapshot.offenders[id];
 snapshot.count=Object.keys(snapshot.offenders).length;
 fs.writeFileSync(file,JSON.stringify(snapshot,null,1));
}
