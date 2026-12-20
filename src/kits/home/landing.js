// The hero waits in place under the Decorate camera. Before an edit or a
// purchase that would cover that spot, reserve a return on the same floor.
// No preview colliders are ever registered with the live collision world.
import {Vector3} from 'three';
import {Collider} from '../../collision/Collider.js';
import {carryOffset,carryBob} from '../../play/player/sockets.js';
import {furn} from '../../parts/kit_home.js';

function proposed(ctx,z,records){
  const solids=[];
  for(const [id,x,y,d,yaw,,variant,song,meta] of records){
    const type=furn(id)?.part;
    const def=type&&ctx.registry?.getDef?.(type);
    if(!def?.colliders||meta?.props?.$look?.passage)continue;
    const pos=z.toWorld(x,y,d),angle=z.yaw+yaw*Math.PI/180;
    const scale=meta?.scale||[1,1,1];
    const part={type,props:{...meta?.props,variant,song},pos:pos.toArray(),yaw:angle*180/Math.PI,rot:0,scale};
    const pose={part,pos,yaw:angle,scale:new Vector3().fromArray(scale)};
    for(const desc of def.colliders(part)||[]){
      if(!desc||desc.flags?.homeLeaf&&part.props.homeOpen)continue;
      const c=new Collider(desc,pose);
      if(c.solid&&!c.flags.oneWay)solids.push(c);
    }
  }
  return solids;
}

export function landing(ctx,z,records=null,replace=false){
  const p=ctx.player,w=ctx.world;
  if(!p||p.dead||p.mounted||!z?.contains(p.pos)||p._holds?.size!==1||!p.isHeldBy?.('homeDecor'))return true;
  const solids=records?proposed(ctx,z,records):[];
  const frame=p.gravityFrame,up=new Vector3(0,1,0);
  if(frame)up.applyQuaternion(frame.q);
  const body=[{r:p.radius,h:p.height,offset:new Vector3()}];
  const item=p.loadout?.carry?.item;
  if(item){
    const r=item.body?.radius??item.rec?.radius??.4;
    const h=(item.body?.height??2*r)+(item.rec?.carry==='hand'?0:carryBob);
    const offset=carryOffset(p,item,p.yaw,0,new Vector3());
    if(frame)offset.applyQuaternion(frame.q);
    body.push({r,h,offset});
  }
  const ignore=new Set([p]);
  if(item)ignore.add(item);
  if(replace)for(const {ent} of z.live)ignore.add(ent);
  const opts={ignore,stepClear:.035,skin:.01};
  const feet=new Vector3();
  const clear=(at,existing)=>{
    for(const {r,h,offset} of body){
      feet.copy(at).add(offset);
      if(frame){
        // A non-upright hero must stay on the current gravity surface.
        // Conservatively reserve the occupied cylinder in the plan.
        const end=feet.clone().addScaledVector(up,h);
        for(const c of solids){
          if(c.minX<Math.max(feet.x,end.x)+r&&c.maxX>Math.min(feet.x,end.x)-r&&
             c.minZ<Math.max(feet.z,end.z)+r&&c.maxZ>Math.min(feet.z,end.z)-r&&
             c.minY<Math.max(feet.y,end.y)+r&&c.maxY>Math.min(feet.y,end.y)-r)return false;
        }
      }else{
        for(const c of solids)if(c.cylOverlap(feet.x,feet.z,r-.01,feet.y+.035,feet.y+h-.01))return false;
        if(existing&&!w.canStand(feet,r,h,opts))return false;
      }
    }
    return true;
  };
  if(clear(p.pos,!records))return p.pos;
  const view=ctx.kits?.view?.kind;
  if(frame||view&&view!=='free')return null;
  const start=z.toLocal(p.pos),spot=new Vector3();
  const sample=(x,d)=>{
    if(Math.abs(x)>z.W/2-p.radius||Math.abs(d)>z.D/2-p.radius)return false;
    z.toWorld(x,z.floorY+.015,d,spot);
    if(!clear(spot,true))return false;
    const floor=w.groundAt(spot.x,spot.z,spot.y+.1,.52,opts);
    if(!floor||floor.normal?.y<.73||floor.collider?.flags?.hazard)return false;
    spot.y=floor.y+.015;
    if(!clear(spot,true))return false;
    const next=ctx.worldRef?.gravity?.sample?.({pos:spot,height:p.height,gravityFrame:null});
    return !next?.orbit&&(!next?.q||Math.abs(next.q.w)>.999999);
  };
  // Bounded even for a 32 m plot on sparse terrain. Try nearby floor first,
  // then the protected approach of each door, then a coarse interior grid.
  for(let ring=1;ring<=6;ring++){
    const r=.35*ring,n=8+ring*3;
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n;
      if(sample(start.x+r*Math.cos(a),start.z+r*Math.sin(a)))return spot;
    }
  }
  for(const entry of (z.openings||[]).slice(0,12)){
    const cross=entry.side==='left'||entry.side==='right';
    const sign=entry.side==='back'||entry.side==='left'?-1:1;
    const step=sign*((cross?z.W:z.D)/2-Math.max(p.radius+.16,.73));
    if(cross?sample(step,entry.at):sample(entry.at,step))return spot;
  }
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    if(sample(i*(z.W/2-p.radius-.05)/4,j*(z.D/2-p.radius-.05)/4))return spot;
  }
  return null;
}
