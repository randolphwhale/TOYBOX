// Six playable chambers. The floor, ceiling and obstruction use actual block
// colliders. The free-flight move uses known coordinates to compare the same
// distance in all frames. Pickup, release, throw and run use gameplay inputs.
import {carryOffset} from '../../src/play/player/sockets.js';
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from './lib.mjs';
const {registry, THREE}=await engine();await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE;
const up=new V(0,1,0);
const vectors={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const fmt=v=>v.toArray().map(n=>+n.toFixed(3)).join('/');
let n=0;
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+ ++n,type,pos,scale,props,yaw:0,rot:0});
const close=(a,b,eps=.025,label='near')=>assert.ok(Math.abs(a-b)<eps,label+' '+a+' vs '+b+' (±'+eps+')');
let total=0,failures=0;
for(const [name,axis] of Object.entries(vectors))for(const angle of [90,37])for(const mode of ['foot','carry','ride']){
  const normal=new V(...axis),q=new Q().setFromUnitVectors(up,normal),inv=q.clone().invert();
  const yaw=angle*Math.PI/180,s=Math.sin(yaw),c=Math.cos(yaw);
  const at=(along,y,depth)=>new V(s*along-c*depth,y,c*along+s*depth).applyQuaternion(q);
  const along=at(1,0,0),across=at(0,0,1);
  const pos=(...args)=>at(...args).toArray();
  const slab=(x,y,z,halfWidth,h,halfDepth)=>{
    const size=new V(halfWidth*2,h,halfDepth*2).applyQuaternion(q).toArray().map(Math.abs);
    const center=at(x,y+h/2,z);center.y-=size[1]/2;
    return part('block',center.toArray(),[size[0]/2,size[1],size[2]/2]);
  };
  const parts=[
    part('start',pos(0,2.25,0)),
    slab(0,-1,0,24,1,24),
    part('gravity_field',[0,-24,0],[6,5,6],{direction:name,enemies:true}),
    slab(5,mode==='carry'?2:mode==='ride'?2.1:0,0,.7,.68,.7)
  ];
  if(mode==='carry')parts.push(slab(5.85,0,0,.08,2,.3),slab(4.15,0,0,.08,2,.3));
  if(mode==='carry')parts.push(part('base_crate',pos(1.45,.01,0),[1,1,1],{localGravity:true}));
  if(mode==='ride')parts.push(part('travel_trotter',pos(1.6,1.65,0)));
  const w=await makeWorld({name:name+' '+mode,version:1,parts,settings:{killY:-60},ext:{view:{preset:'side',side:{axis:angle,flip:true,rideFlip:true}}}});
  const p=w.player, i=stubInput(), view=w.ctx.kits.view;setInput(w,i);i.flipView={pressed:false};
  const item=w.entities.find(e=>e.isProp),ride=w.entities.find(e=>e.isMount);
  const tick=(n=1)=>{while(n-->0){w.update(1/60);i.clearEdges();i.flipView.pressed=false}};
  const inspect=(label)=>console.log(label,'p',fmt(p.pos),p.state,'item',item&&fmt(item.pos),'ride',ride&&fmt(ride.pos),'camera',fmt(w.camera.camera.position));
  const press=action=>{i[action].pressed=true;tick()};
  total++;
  try {
    tick(105);
    if(process.env.DEBUG_FLIP)inspect('ready');
    assert.equal(view.key,'side');
    assert(p.grounded,'initial ground');
    assert(Math.abs(p.pos.dot(across))<.04,'initial depth '+fmt(p.pos));
    if(mode!=='foot'){
      press('action');tick(24);
      if(mode==='carry')assert.equal(p.loadout.carry.item?.part?.type,'base_crate','interact pickup');
      if(mode==='ride')assert.equal(p.mounted?.part?.type,'travel_trotter','interact ride');
    }
    press('flipView');assert.equal(view.key,'excursion');
    const target=at(5,.015,4);
    if(ride){ride.pos.copy(target);ride.yaw=yaw;ride.body.vel.set(0,0,0)}
    else p.teleport(target,yaw,true);
    tick(61);
    const m=(w.ctx.root || w.root || w.ctx.scene).getObjectByName('Return to lane');
    assert(m?.visible);assert.equal(m.userData.returnStatus,'nearby');assert.equal(m.userData.airborne,false);
    close(m.position.dot(normal),.06,.04,'return height');close(m.position.dot(across),0,.05,'depth');
    const dest=m.position.dot(along), lens=w.camera.camera;
    const report={move:0,rotation:0,deviation:0};
    const prev=lens.position.clone(), old=lens.quaternion.clone(), errors=[];
    i.flipView.pressed=true;
    for(let j=0;j<75;j++){
      tick();
      const base=ride||p;
      const displacement=prev.distanceTo(lens.position),turn=old.angleTo(lens.quaternion);
      report.move=Math.max(report.move,displacement);report.rotation=Math.max(report.rotation,turn);
      if(j===0){report.firstMove=displacement;report.firstTurn=turn}
      assert(Number.isFinite(displacement+turn));
      prev.copy(lens.position);old.copy(lens.quaternion);
      close(base.pos.dot(along),dest,.08,'commit follows preview');
      close(base.pos.dot(across),0,.07,'returned depth');
      assert(!p.dead);
      if(ride||item){
        const object=(ride||item).object3D;
        const gap=object.position.clone().sub(p.model.root.position);
        // At his chest, on his hat, or on the way between them. It leans with
        // his body, so it has a little more play than a saddle.
        const near=at=>Math.min(...[0,.2,.4,.6,.8,1].map(k=>carryOffset(p,item,0,0,new V(),k).distanceTo(at)));
        const error=ride ? gap.add(new V(0,1.45,-.05).applyAxisAngle(up,ride.yaw).applyQuaternion(q)).length() :
          near(gap.applyQuaternion(p.model.root.quaternion.clone().invert()));
        report.deviation=Math.max(report.deviation,error);
        if(error>(ride ? .08 : .25))errors.push([j,error]);
      }
    }
    assert.equal(view.key,'side');assert(!p._laneOffset);assert(p.grounded);
    assert(!errors.length,'visual separation '+JSON.stringify(errors.slice(0,2)));
    const localCamera=lens.position.clone().sub(p.pos).applyQuaternion(inv);
    if (mode==='carry') {
      assert.equal(item.carriedBy,p);
      i.attack.pressed=i.attack.held=true;tick(10);i.attack.held=false;i.attack.released=true;tick(2);
      assert(!item.carriedBy,'throw');assert(item.body.vel.dot(normal)>0,'local launch');
      tick(160);assert.equal(item.alive,true);assert(item.body.grounded,'local landing');
      close(item.pos.dot(normal),0,.14,'settled object');
    }
    i.move.x=-1;
    const before=(ride||p).pos.dot(along);
    tick(45);assert(before-(ride||p).pos.dot(along)>1.5,'negative run');
    close((ride||p).pos.dot(across),0,.1,'running depth');
    assert(!p.dead);
    for(const k in report)report[k]=+report[k].toFixed(4);
    console.log('TRACE',name,angle,mode,JSON.stringify(report));
    assert(report.firstMove<.15 && report.firstTurn<.03,'first lens step');
    assert(report.rotation<.13,'peak lens rotation');
  }catch(error){
    failures++;
    console.error('FAIL',name,angle,mode,error.message.replaceAll('\n',' ').slice(0,260));
    inspect('at failure');
    if(process.env.DEBUG_FLIP)console.error(error.stack.slice(0,500));
  }finally{w.dispose()}
}
console.log(total-failures,'passed,',failures,'failed');
if(failures)process.exitCode=1;
