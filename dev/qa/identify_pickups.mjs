import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();
const {Collectible}=await import('../../src/gfx/partkit.js');
const defs=registry.allDefs().filter(d=>!d.hidden&&d.create&&!d.props?.takeWhen&&['items','powerups','vehicles','sports','gear','spells','magic','contraptions'].includes(d.category));
const a=[];
for(let i=0;i<defs.length;i+=40){
 const ps=defs.slice(i,i+40).map((d,j)=>({id:'qa'+j,type:d.id,scale:[1,1,1],pos:[j*15,0,0],rot:0,yaw:0,props:{}}));
 const w=await makeWorld({version:1,name:'QA',settings:{},parts:[{...ps[0],type:'start',id:'start',pos:[0,2,-15]},...ps]},{noBatch:true});
 for(const p of ps){const e=w.byId.get(p.id);if(e instanceof Collectible)a.push([p.type,e.constructor.name,e.collect===Collectible.prototype.collect,registry.getDef(p.type).scaleMode]);}
 w.dispose();
}
console.log(JSON.stringify(a));
