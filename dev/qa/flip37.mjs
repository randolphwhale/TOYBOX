import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
await engine();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
for(const mode of ['off','manual','timer','layer','rotated','blocked','origin','dynamic','zone']){
 const parts=[part('start',[0,.02,0]),part('block',[0,-2,0],[16,2,16])];
 if(mode==='blocked')parts.push(part('block',[5,0,0],[1,3,1]));
 if(mode==='origin')parts.push(part('block',[5,0,0],[3.5,3,1]));
 if(mode==='zone')parts.push(part('vw_view_zone',[0,0,0],[3,3,3],{view:'side'}));
 const w=await makeWorld({name:mode,version:1,parts,settings:{killY:-40},ext:{view:{preset:mode==='zone'?'free':'side',side:{flip:mode!=='off',flipTime:mode==='timer'?1:0,axis:mode==='rotated'?37:90,layers:2,spacing:6}}}});
 try{
 const i=stubInput();setInput(w,i);i.flipView={pressed:false};
 const p=w.player,v=w.ctx.kits.view;
 const tick=n=>{while(n--){w.update(1/60);i.clearEdges();i.flipView.pressed=false}};
 tick(30);assert.equal(v.kind,'side');
 if(mode==='layer'){assert.ok(v.setLayer('2'));tick(45)}
 const L=v.lane,D=mode==='layer'?-6:0;
 i.flipView.pressed=true;tick(1);
 if(mode==='off'){assert.equal(v.kind,'side');continue}
 assert.equal(v.kind,'free');
 p.pos.set(L.ax*5+L.cx*4,.02,L.az*5+L.cz*4);
 tick(20);assert.equal(v.kind,'free');
 const marker=(w.ctx.root||w.root||w.ctx.scene).getObjectByName('Return to lane');
 assert(marker.visible);
 if(mode==='dynamic'){
  const wall=w.ctx.spawn('block',{pos:[3,0,0],scale:[10,3,1]});tick(10);
  assert.equal(marker.userData.returnStatus,'blocked');
  i.flipView.pressed=true;tick(2);assert.equal(v.kind,'free');assert(!p.dead);
  w.ctx.despawn(wall);tick(10);
 }
 const status=mode==='blocked'?'nearby':mode==='origin'?'origin':'direct';
 assert.equal(marker.userData.returnStatus,status);
 const dest=marker.position.clone();
 if(mode!=='timer')i.flipView.pressed=true;
 tick(mode==='timer'?49:4);
 console.log(mode,v.kind,v.layer,p.pos.toArray());
 assert.equal(v.kind,'side');
 assert.ok(Math.abs(p.pos.x*L.cx+p.pos.z*L.cz-D)<.04);
 const s=p.pos.x*L.ax+p.pos.z*L.az;
 assert(Math.hypot(p.pos.x-dest.x,p.pos.z-dest.z)<.05);
 assert.ok(mode==='blocked'||mode==='origin'?Math.abs(s-5)>1.3:Math.abs(s-5)<.1);
 assert.ok(!p.dead);
 }finally{w.dispose()}
}
