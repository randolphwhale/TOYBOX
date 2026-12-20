import {engine,makeWorld,seedRandom,stubInput,setInput} from '../lib.mjs';
import {mission,specs,variations} from './levels.mjs';
import {Pilot} from './drive.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const args=process.argv.slice(2),filter=args.filter(x=>!x.startsWith('--'));
const opt=k=>args.find(x=>x.startsWith('--'+k+'='))?.split('=')[1];
const trace=args.includes('--trace');
const capture=console.error;
let count=0,fail=0;
const cases=opt('case')==='all'?Object.keys(variations):(opt('case')?.split(',')||[null]);
for(const name of cases)for(const id in specs){
 const v=variations[name];
 if(name&&(!v||v.id!==id))continue;
 if(filter.length&&!filter.some(f=>id.includes(f)))continue;
 for(const shape of opt('surface')?[opt('surface')]:['moon','column']){
  const settings={trace,...v,variant:name||'pattern'};
  if(opt('gear'))settings.gear=opt('gear');
  if(opt('limit'))settings.limit=+opt('limit');
  if(opt('recovery'))settings.recovery=+opt('recovery');
  if(opt('config'))Object.assign(settings,JSON.parse(opt('config')));
  const {spec,level}=mission(id,shape,settings);
  const restore=seedRandom(45);
  const errors=[];console.error=(...args)=>{errors.push(args.map(String).join(' '));capture(...args)};
  let w;
  try{
   count++;
   w=await makeWorld(level);setInput(w,stubInput());
   const a=new Pilot(w,spec);
   while(!a.complete)a.step();
   if(errors.length)a.fail(false,'runtime errors '+errors.length);
   const out=a.finish();
   if(out.issues.length)fail++;
   console.log(JSON.stringify(out));
  }catch(err){fail++;console.log(JSON.stringify({boss:id,surface:shape,error:err.message}));capture(err)}
  finally{w?.dispose();console.error=capture;restore()}
 }
}
assert(count>0,'Unknown boss filter');
if(fail)process.exitCode=1;
