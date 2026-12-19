import {steer} from '../../gamebot/dsl.mjs';
// Correct for rudder lag as each pickup comes into view.
export function pearls(distance=21,lead=0){
 const id='w2-c4';
 const goals=[['button-east',55,-10],['button-north',25,37],['kink',0,25]];
 return steer(G=>{
  const boat=G.hero().mounted,path=G.world().ctx.racing?.path;
  if(!boat||!path)return {x:0,z:1};
  const p=boat.pos,dest=path.at(path.project(p).s+11,p.clone());
  for(const [name,x,z]of goals){
    const dx=x-p.x,dz=z-p.z,r=Math.hypot(dx,dz);
    if(G.save.isGot(id,id+'-'+name)||r>distance||dx*Math.sin(boat.yaw)+dz*Math.cos(boat.yaw)<0)continue;
    dest.x=x-lead*(boat.vel?.x||0);dest.z=z-lead*(boat.vel?.z||0);break;
  }
  const theta=boat.yaw-Math.atan2(dest.x-p.x,dest.z-p.z);
  return {x:Math.atan2(Math.sin(theta),Math.cos(theta))*2.3,z:1};
 },G=>goals.every(([name])=>G.save.isGot(id,id+'-'+name))||!!G.world().ctx.racing?.results,{timeout:90});
}
