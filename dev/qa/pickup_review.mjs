import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();
const errors=[];let n=0;
for(const d of registry.allDefs().filter(d=>d.props?.takeWhen)){
 const test={id:'unit',type:d.id,pos:[0,0,0],rot:0,yaw:0,scale:[2,2,2],props:{takeWhen:'display only',spinMul:0,bobMul:0,rewardSignal:'Test'}};
 const w=await makeWorld({version:1,settings:{},parts:[{...test,id:'spawn',type:'start',pos:[0,0,-10],props:{}},test]},{noBatch:true});
 const a=w.byId.get('unit');n++;
 if(!a?.collect||a.takeWhen!=='display only'||a.spinRate!==0||a.bobAmp!==0)errors.push([d.id,a?.constructor.name,a?.spinRate,a?.bobAmp]);
 else{
   a.collect(w.ctx);if(a.collected)errors.push([d.id,'display collected']);
 }
 w.dispose();
}
console.log(JSON.stringify({n,errors}));if(errors.length)process.exitCode=1;
