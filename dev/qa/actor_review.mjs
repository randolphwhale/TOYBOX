import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();
const list=[];
for(const d of registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden&&d.create)){
 const parts=[1,2].map((s,i)=>({id:'unit'+i,type:d.id,pos:[20*i,0,0],rot:0,yaw:0,scale:[s,s,s],props:Object.fromEntries(Object.entries(d.props||{}).map(([k,f])=>[k,f.default]))}));
 const w=await makeWorld({version:1,settings:{},parts:[{...parts[0],id:'spawn',type:'start',pos:[0,0,-10],props:{}},...parts]},{noBatch:true});
 const [a,b]=parts.map(p=>w.byId.get(p.id));
 const body=a?.body;
 list.push([d.id,d.scaleMode,a?.constructor.name,!!a?.isActor,!!a?.noContact,body?.radius,body?.height,b?.body?.radius,b?.body?.height,!!a?.onHit]);
 w.dispose();
}
console.log(JSON.stringify(list));
