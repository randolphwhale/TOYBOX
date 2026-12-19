import {engine} from './lib.mjs';
import {forms,lookoutAbilities} from '../../src/play/Possession.js';
import {roster} from '../../src/play/borrowForms.js';
import {signatures} from '../../src/play/signatures.js';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const words=Object.fromEntries([...readFileSync('src/play/borrowMoves.js','utf8').matchAll(/([A-Z]):\['([^']+)'/g)].map(a=>a.slice(1)));
const rows=[],seen=new Set();
for(const [id,[code,name]] of Object.entries(signatures)){
 const d=registry.getDef(id),primary=lookoutAbilities[id]||forms[roster.get(id)][0];
 assert.ok(!seen.has(code),id);seen.add(code);
 assert.ok([...code].every(k=>words[k]));
 rows.push('| '+d.label+' | '+primary+' | '+name+' | '+[...code].map(k=>words[k]).join(' → ')+' | '+id+' |');
}
assert.equal(rows.length,501);
writeFileSync('docs/Host-Guide.md','# Toybox • Possession field guide\n\nDefault attacks and signature moves in Build 31. Search by enemy name or piece ID. Use Attack for the primary and Aim for the signature. Changing a host’s control profile in Behaviour changes the primary.\n\n| Enemy | Attack | Signature | Sequence | Piece ID |\n|---|---|---|---|---|\n'+rows.sort().join('\n')+'\n');
