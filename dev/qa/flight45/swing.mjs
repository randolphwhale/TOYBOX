// Physically run off one ledge, reel in on a rotating hook, jump out of
// the swing and land across a six-metre gap. Never assign a player pose.
import {V,run,room,part,tick,suite,round,ups} from './common.mjs';
const cases=[];
for(const dir of Object.keys(ups))for(const [hz,scale,use] of [
 [60,1,false],[60,1,true],[120,.7,true],[30,1.3,true]
]){
 cases.push([[dir,hz,scale,use?'swing':'run'].join(' '),()=>{
  const {parts,at,q,slab}=room(dir);
  parts.pop();parts[0].pos=at(0,.08,-2).toArray();
  const phase={down:0,up:.5,right:.25,left:.75,front:.75,back:.25}[dir];
  const motion={kind:'spin',axis:['front','back'].includes(dir)?'x':'z',phase,period:18};
  parts.push(slab('startPad',0,-1,-2.5,5,1,6),slab('landing',0,-1,10,8,1,7),
   part('suit','suit_lasher',at(0,.06,-2).toArray()),
   part('hook','suit_hook_ring',at(0,2.4,4.3).toArray(),{hanging:true,$motion:motion}));
  return run(parts,(w,p)=>{
   const inv=q.clone().invert(),origin=at();
   const local=()=>p.pos.clone().sub(origin).applyQuaternion(inv);
   const ring=w.byId.get('hook').ring;
   let releases=0;
   w.events.on('playerMove',e=>{if(e.name==='suitRelease')releases++});
   p.tuningMods.add(t=>{t.scale=scale});
   tick(w,Math.round(hz*.2),hz);w.input.simulateKey('KeyW',true);
   let grab=false,attached=0,jump=false,land=false,drop=false;
   let first,initialLength,tip=0,travel=0,reel=0;
   for(let i=0;i<2*hz;i++){
    const pos=local();
    if(use&&!grab&&pos.z>-.45){w.input.simulateKey('KeyE',true);grab=true}
    if(attached>=.3*hz)w.input.simulateKey('KeyE',false);
    if(!jump&&p.state==='swing'&&pos.z>=4.5){w.input.simulateKey('Space',true);jump=true}
    tick(w,1,hz);
    if(p.state==='swing'){
     attached++;
     const data=p.suit.data,anchor=ring.getWorldPosition(new V()),line=p.model._lash.mesh;
     first??=anchor.clone();initialLength??=data.len;
     reel=Math.max(reel,initialLength-data.len);
     travel=Math.max(travel,first.distanceTo(anchor));
     tip=Math.max(tip,data.anchor.distanceTo(anchor),line.visible?line.localToWorld(new V(0,.5,0)).distanceTo(anchor):99);
    }
    if(p.grounded&&p.groundCollider?.owner?.id==='landing'){land=true;break}
    if(local().y<-3||p.dead){drop=true;break}
   }
   const swing=land&&jump&&releases===1&&reel>.9&&travel>.2&&tip<.01&&!drop;
   const miss=drop&&!land&&!releases&&!attached;
   return {land,drop,attached,releases,reel:round(reel),travel:round(travel),tip:round(tip),pos:local().toArray().map(round),
    ok:!!(p.scale===scale&&(use?swing:miss))};
  });
 }]);
}
await suite(cases);
