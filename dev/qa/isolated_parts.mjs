// Each definition gets a new world with no other functional pieces.
import { engine, makeWorld } from './lib.mjs';
import { kitsFor } from '../../src/kits/load.js';
import { sampleLevel } from '../../src/sampleLevel.js';
const {registry}=await engine();
const defs=registry.allDefs();
const errors=[], dependencies=[], interactive=[];
let count=0;
for(const d of defs){
  if(process.argv[2] && !new RegExp(process.argv[2]).test(d.id))continue;
  const level={version:1,name:'Isolated',settings:{},parts:[...sampleLevel.parts.slice(0,2),
    {id:'probe',type:d.id,pos:[0,1,2],scale:[1,1,1],rot:0,yaw:0,props:Object.fromEntries(Object.entries(d.props||{}).filter(([,v])=>v?.default!==undefined).map(([k,v])=>[k,structuredClone(v.default)]))}]};
  const expected=[d.kit,...(d.kits||[])].filter(Boolean);
  const missing=expected.filter(k=>!kitsFor(level,true).includes(k));
  if(missing.length) dependencies.push(d.id);
  const log=console.error;
  console.error=(...args)=>errors.push([d.id,args.map(x=>String(x)).join(' ').slice(0,200)]);
  let w;
  try {
    w=await makeWorld(level,{noBatch:true});
    for(let i=0;i<4;i++)w.update(1/60);
    const h=w.ctx._npcHub;
    if(h?.inter.size){
      interactive.push(d.id);
      if(h.lastT<0) throw Error('Interaction hub never ran');
    }
    for(const k of expected)if(!w.ctx.kits[k]&&!missing.includes(k))throw Error('Missing '+k);
  }catch(e){console.error(e)}
  finally {w?.dispose();console.error=log}
  if(++count%250===0){global.gc?.();console.log(count,errors.length)}
}
console.log(JSON.stringify({count,dependencies,interactive,errors}));
if(dependencies.length||errors.length)process.exitCode=1;
