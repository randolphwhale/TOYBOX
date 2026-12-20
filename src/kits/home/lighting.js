import * as THREE from 'three';

// One warm bounce light follows the occupied interior. Thirty houses do
// not add thirty lights to every forward-shaded fragment on the street.
// A light is created only once this world actually enters a lit room.
export function roomLight(H,D){
  const ctx=H.ctx,lamps=new Set();
  const aim=new THREE.Vector3();
  let source=null,since=0;
  function tick(dt){
    let energy=0,total=0,room;
    const at=ctx.player?.pos;
    const cover=lamps.size&&at?D.coverAt(at):0;
    if(cover>0){
      room=(D.active&&D.zone?.kind==='room'?D.zone:D.roomAt(at))||D.zones().find(z=>z.kind==='room'&&z.contains(at,1.15));
      if(room){
        aim.set(0,0,0);
        for(const c of lamps){
          const e=c.ent;
          if(!c.on||!e?.alive||e.inactive||(c.zone||D.roomAt(e.pos))!==room)continue;
          const weight=1/(2+at.distanceToSquared(e.pos));
          aim.addScaledVector(e.pos,weight);total+=weight;
          energy+=Math.min(1,c.f.size[1]*e.scale.y+.34);
        }
        if(total>0){
          aim.divideScalar(total).lerp(room.ent.pos,.29);
          aim.y=room.ent.pos.y+room.floorY+Math.min(1.88,room.H-.2);
          if(!source&&ctx.root){
            source=D.light=new THREE.PointLight(0xffba70,0,6.25,1.35);
            source.name='home:lamplight';source.castShadow=false;
            source.position.copy(aim);ctx.root.add(source);
          }
        }
      }
    }
    if(!source)return;
    const target=(H.phase==='night'||H.phase==='dusk'?3.9:1.65)*Math.min(1.32,energy)*cover;
    if(total>0)source.position.lerp(aim,1-Math.exp(-6*dt));
    source.intensity+=(target-source.intensity)*(1-Math.exp(-9*dt));
    if(target===0&&source.intensity<.005){source.intensity=0;since+=dt;}else since=0;
    if(since>6)clear();
  }
  function clear(){
    if(source){source.removeFromParent();source.dispose?.();}
    source=D.light=null;since=0;
  }
  return {lamps,tick,clear};
}
