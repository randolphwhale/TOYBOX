// Both input paths through paired doors, including local vertical and
// horizontal boundaries of the trigger. No injected door interactions.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE,Y=new V(0,1,0);
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const part=(id,type,pos,scale=[1,1,1],props={},yaw=0)=>({id,type,pos,scale,props,rot:0,yaw});
let n=0,fails=0;
for (const [direction,axis] of Object.entries(axes))for (const degrees of [90,37])for(const upFirst of [false,true]){
 const label=direction+' '+degrees+' '+(upFirst?'Up':'Interact');n++;
 const normal=new V(...axis),q=new Q().setFromUnitVectors(Y,normal);
 const a=degrees*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
 const at=(x,y,z)=>new V(x*s-z*c,y,x*c+z*s).applyQuaternion(q);
 const across=at(0,0,1),along=at(1,0,0);
 const slab=at(0,-.5,0),size=new V(46,1,46).applyQuaternion(q).toArray().map(Math.abs);slab.y-=size[1]/2;
 const level={version:1,name:label,settings:{killY:-55},
  ext:{view:{preset:'side',side:{layers:2,spacing:6,axis:degrees,flip:true}}},
  parts:[
    part('start','start',at(0,.08,0).toArray()),
    part('block','block',slab.toArray(),[size[0]/2,size[1],size[2]/2]),
    part('field','gravity_field',[0,-38,0],[7,8,7],{direction}),
    part('front','vw_layer_door',at(.42,.01,0).toArray(),[1,1,1],{},degrees-90),
    part('back','vw_layer_door',at(.42,.01,-6).toArray(),[1,1,1],{},degrees-90),
    part('crate','base_crate',at(1.72,.02,0).toArray(),[1,1,1],{localGravity:true})
  ]};
 const w=await makeWorld(level),p=w.player,i=stubInput(),view=w.ctx.kits.view;
 const door=w.byId.get('front'),other=w.byId.get('back'),crate=w.byId.get('crate');
 setInput(w,i);
 const tick=(m=1)=>{while(m-->0){w.update(1/60);i.clearEdges()}};
 const pass=up=>{if(up)i.move.z=1;else i.action.pressed=true;tick(56);i.move.z=0;tick(3)};
 const failures=[];
 const expect=(b,msg)=>{if(!b)failures.push(msg)};
 try{
  tick(80);assert(!p.dead);expect(p.grounded,'settled');expect(w.ctx._npcHub?.near===door,'prompt');
  const dot=Y.clone().applyQuaternion(door.object3D.quaternion).dot(normal);
  expect(dot>.9999,'frame '+dot.toFixed(2));
  const v=door.object3D.userData.refs.pane.getWorldPosition(new V()).sub(door.pos);
  expect(Math.abs(v.dot(across)+1.03)<.015&&Math.abs(v.dot(normal)-1.3)<.015,'pane');
  const open=w.gravity.run(p,()=>w.ctx.world.canStand(p.pos,.4,1.6,{ignore:p}));
  expect(open,'frame outside lane');
  expect(p.loadout.carry.pickUp(crate),'pick up');tick(10);
  pass(upFirst);
  expect(view.layer===1,'back arrival');
  expect(Math.abs(p.pos.dot(across)+6)<.07,'back at door');
  expect(p.loadout.carry.item===crate,'still carrying');
  expect(!p.dead&&!p.held&&p.grounded,'back control');
  expect(w.ctx._npcHub?.near===other,'back prompt');
  pass(!upFirst);
  expect(view.layer===0,'front arrival');
  expect(!p.dead&&!p.held&&p.grounded,'front control');
  expect(Math.abs(p.pos.dot(across))<.07,'front at door');
  expect(p.loadout.carry.item===crate,'returned with crate');
  // hugged at his chest: off the floor, and upright in his own gravity
  expect(crate.pos.clone().sub(p.pos).dot(normal)>.15&&new V(0,1,0).applyQuaternion(crate.object3D.quaternion).dot(normal)>.95,'carried upright');
  const x=p.pos.dot(along);i.move.x=-1;tick(28);
  expect(x-p.pos.dot(along)>1.6,'departure');
  expect(!w.entities.some(e=>e._errd)&&!w._pErr,'world errors');
  if (failures.length)throw Error(failures.join(', '));
  console.log('PASS',label,'return with crate');
 }catch(err){fails++;console.error('FAIL',label,err.message.slice(0,320));if(process.env.DEBUG_FLIP)console.error(err.stack.slice(0,500))}
 finally{w.dispose()}
}
console.log(n-fails,'passed,',fails,'failed');if(fails)process.exitCode=1;
