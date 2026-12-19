// Preserve the historical register. Attach context to every outstanding
// question so hidden runtime helpers and accidental substrings can be
// inspected separately from placeable objects. Never change a verdict here.
import fs from 'node:fs';
import {engine} from './lib.mjs';
const {registry}=await engine();await registry.ensureAll();
const records=registry.allDefs().map(d=>({id:d.id,description:d.description||'',tags:d.tags||[],name:d.label,props:Object.keys(d.props||{}),hidden:!!d.hidden,scale:d.scaleMode,actor:!!d.create,colliders:!!d.colliders}));
fs.writeFileSync(process.argv[2],JSON.stringify(records))
