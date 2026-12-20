// A suspended ring can be inside the advertised 9 m reach even when its
// mounting point lies beyond it. A solid door should stop a direct pull.
import {V,run,room,part,tick,suite,round} from './common.mjs';
const cases=[];
for(const dir of ['down','right','up','front'])for(const mode of [
 'near','far','wall','through','short','large','oneWay','dummy','blockedDummy'
]){
 cases.push([mode+' '+dir,()=>{
  const {parts,at,slab}=room(dir);
  const hooked=mode==='near'||mode==='far';
  const foe=mode==='dummy'||mode==='blockedDummy';
  const blocked=mode==='wall'||mode==='blockedDummy';
  const scale=mode==='short'?.55:mode==='large'?1.75:1;
  parts.push(part('gift','suit_lasher',at(0,.03).toArray()));
  if(hooked){
   const tilt={kind:'spin',axis:'x',phase:dir==='front'?.5:.75,period:7,channel:'parked'};
   parts.push(part('hook','suit_hook_ring',at(0,1.85,mode==='near'?10.7:11.8).toArray(),{hanging:true,$motion:tilt}));
  }else{
   if(foe)parts[1].props.enemies=true;
   parts.push(part('loot',foe?'tinker_dummy':'coin',at(0,foe?.04:.28,3.9).toArray()));
   if(mode==='oneWay'){
    const tilt={kind:'spin',axis:dir==='front'?'x':'z',phase:{down:0,right:.25,up:.5,front:.75}[dir],period:5,channel:'parked'};
    parts.push(part('door','oneway_platform',at(0,.7,2).toArray(),{$motion:tilt}));
   }else parts.push(slab('door',0,blocked?0:2.5,2,4,4,.35));
  }
  return run(parts,(w,p)=>{
   const loot=w.byId.get('loot');
   if(foe)w.gravity.select(loot,true,{keepFeet:true});
   tick(w,36);
   p.tuningMods.add(t=>{t.scale=scale});tick(w,4);
   const hook=w.byId.get('hook'),d=p.suit.data;
   const target=hook?.ring.getWorldPosition(new V());
   const reach=target?.distanceTo(at(0,.8,0))||0;
   const origin=at(0,.8*scale,0),toward=at(0,foe?.64:.88,3.9).sub(origin);
   const obstruction=w.col.raycast(origin,toward,toward.length()-.05)?.collider;
   const geometry=mode==='oneWay'?!!obstruction?.flags?.oneWay:blocked?obstruction?.owner===w.byId.get('door'):true;
   const hp=loot?.hp;
   w.input.simulateKey('KeyE',true);tick(w);w.input.simulateKey('KeyE',false);tick(w,12);
   const attached=p.state==='swing',coins=w.game.coins;
   let error;
   if(attached){
    error=target.distanceTo(d.anchor);
    w.setEntityActive(hook,false);tick(w);
   }
   const released=!attached||p.state!=='swing'&&!p.model._lash.mesh.visible;
   const damage=foe?hp-loot.hp:0;
   const expected=mode==='near'?attached&&reach<9&&error<.001:
    mode==='far'?!attached&&reach>9:foe?!attached&&(blocked?damage===0:damage>0):!attached&&coins===(blocked?0:1);
   return {reach:round(reach),attached,coins,damage,geometry,scale:p.scale,error:error===undefined?null:round(error),released,
    ok:expected&&geometry&&p.scale===scale&&released};
  });
 }]);
}
await suite(cases);
