// The cylinder lives in the scene and the hand is a child of the avatar.
// Compare both visible endpoints. Include a field switch during extension
// and hooks whose own moving ring is the target.
import {V,Q,run,room,part,tick,suite,round} from './common.mjs';
const cases=[];
const motion=dir=>({kind:'spin',axis:dir==='front'?'x':'z',phase:{down:0,right:.25,up:.5,front:.75}[dir],period:9});
for(const dir of ['down','right','up','front'])for(const [id,mode] of [
 ['gecko','coin'],['gecko','gate'],['gecko','wall'],['gecko','turn'],
 ['lasher','coin'],['lasher','miss'],['lasher','hook'],['lasher','turn'],['kipa','hook']
]){
 cases.push([[id,mode,dir].join(' '),()=>{
  const {parts,at,up,q,slab}=room(dir);
  const hook=mode==='hook'||mode==='turn'&&id==='lasher',tongue=id==='gecko',coin=mode==='coin'||mode==='gate'||mode==='wall';
  if(mode==='turn')Object.assign(parts[1].props,{signal:'turn',override:dir==='front'?'right':'front'});
  if(id!=='kipa')parts.push(part('grant','suit_'+id,at(0,.03).toArray()));
  if(coin)parts.push(part('target','coin',at(0,.24,3.6).toArray(),{collectSignal:mode==='gate'?'locked':'',bobMul:0}));
  if(mode==='wall')parts.push(slab('wall',0,-.2,2,4,4,.3));
  if(hook)parts.push(part('hook','suit_hook_ring',at(0,1.8,3.4).toArray(),{hanging:true,$motion:motion(dir)}));
  return run(parts,(w,p,ctx)=>{
   tick(w,34);
   const L=p.model._lash,hand=tongue?p.model.mouth:p.model.mittens[1];
   const ring=w.byId.get('hook')?.ring,target=w.byId.get('target');
   const burst=ctx.particles.burst;let reward;
   ctx.particles.burst=function(k,v,o){
    if(k==='sparkle'&&o?.count===7)reward=v.clone();
    return burst.call(this,k,v,o);
   };
   if(id==='kipa'){
    w.input.simulateKey('Space',true);tick(w,11);w.input.simulateKey('Space',false);
   }
   const start=p.pos.clone();
   w.input.simulateKey('KeyE',true);tick(w);w.input.simulateKey('KeyE',false);
   const item=target?.pos.clone().addScaledVector(up,.5);
   let aim;
   if(hook)aim=ring.getWorldPosition(new V());
   else if(mode==='coin')aim=target.pos.clone().addScaledVector(up,tongue?.5:.6);
   else if(mode==='wall'){
    const src=start.clone().addScaledVector(up,1.32);
    aim=src.lerp(item,1.85/3.6);
   }else aim=start.clone().add(new V(0,tongue?1.32:4,tongue?5:4).applyQuaternion(q));
   let gap=0,error=0,count=0;
   for(let i=2;i<=16;i++){
    if(i===4&&mode==='turn')w.signals.set('turn',true);
    tick(w);
    if(!L.mesh.visible)continue;
    const a=L.mesh.localToWorld(new V(0,-.5,0)),b=L.mesh.localToWorld(new V(0,.5,0));
    gap=Math.max(gap,a.distanceTo(hand.getWorldPosition(new V())));
    if(i>=13){
     if(id==='lasher'&&hook)aim=ring.getWorldPosition(new V());
     error=Math.max(error,b.distanceTo(aim));count++;
    }
   }
   const swing=id==='lasher'&&hook;
   const move=swing?p.state==='swing':id==='kipa'?p.state==='jump3':true;
   if(swing){w.input.simulateKey('Space',true);tick(w,2);w.input.simulateKey('Space',false)}
   tick(w,41);
   const collected=w.game.coins,fx=mode==='coin'?reward?.distanceTo(item)??99:0;
   const done=!L.mesh.visible&&p.state!=='swing';
   return {gap:round(gap),tip:round(error),fx:round(fx),collected,move,count,done,
    ok:count===4&&gap<.015&&error<.025&&fx<.002&&collected===(mode==='coin'?1:0)&&move&&done};
  },{settings:{hero:id==='kipa'?'kipa':'pip'}});
 }]);
}
await suite(cases);
