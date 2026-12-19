// Compare all registered definitions outside the earlier scenery inventory.
import {engine} from './lib.mjs';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
const {registry}=await engine(); await registry.ensureAll();
const prior=JSON.parse(fs.readFileSync('docs/qa/release/start.json')).offenders;
const ids=registry.allDefs().filter(d=>!d.stub&&!prior[d.id]).map(d=>d.id);
const r=spawnSync(process.execPath,['dev/qa/p1_collide.mjs','--ids',ids.join(','),'--verbose','--report','docs/qa/release/catalog.json'],{stdio:'inherit'});
if(r.error)throw r.error;
process.exitCode=r.status??1;
