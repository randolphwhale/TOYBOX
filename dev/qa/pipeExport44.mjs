// Reopen both real artifacts written by pipeBrowser44. The compact code
// must also work with the portable codec used in older browsers.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {engine,opt} from './lib.mjs';
import {readShare} from '../../src/core/share/index.js';

// Default to the archived browser downloads. A fresh browser export
// can be checked by pointing --out at its own download directory.
const dir=resolve(opt('out','docs/qa/release/build44/pipes'));
const {registry}=await engine();
const expected=await registry.showcaseLevel('meadow:glassBell');
await registry.ensureFor(expected);
const tuples=level=>level.parts.map(p=>[p.type,p.pos,p.yaw,p.rot,p.scale,p.props]);
for(const name of ['Bell-Harbour.level.toybox','Bell-Harbour.code.txt']){
  const input=readFileSync(resolve(dir,name));
  for(const native of [true,false]){
    const item=await readShare(name.endsWith('.txt')?input.toString('utf8'):input,{native});
    assert.equal(item.level.name,expected.name);
    assert.deepEqual(item.unknown,{});
    assert.deepEqual(item.warnings,[]);
    assert.deepEqual(tuples(item.level),tuples(expected));
    console.log('PASS',name,native?'native':'portable',item.level.name,item.level.parts.length,'placements');
  }
}
