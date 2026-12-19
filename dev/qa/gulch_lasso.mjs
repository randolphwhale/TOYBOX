import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput} from './lib.mjs';
const {registry,THREE}=await engine();
await registry.ensureAll?.();
const part=(id,type,pos,scale=[1,1,1])=>({id,type,pos,scale,yaw:0,props:{}});
async function run(kind,options={}) {
  const hz=options.hz??60;
  const parts=[part('p','start',[0,1,0]),part('floor','ground_slab',[0,0,9],[4,1,6])];
  if(kind) parts.push(part('t',kind,[0,1,options.z??9]));
  if(options.wall)parts.push(part('barrier','block',[0,1,4],[4,5,1]));
  const w=await makeWorld({name:'Rope test',version:1,settings:{killY:-20},parts});
  const i=stubInput(); setInput(w,i);
  const p=w.player,lo=p.loadout;
  w.ctx.equipment.give(options.grapple?'base_grappling_hook':'gulch_lasso');
  const e=w.byId.get('t');
  if(e?.isEnemy && !options.live) {e.think=()=>{};if(options.heavy)e.heavy=true;}
  const frames=n=>{for(let j=0;j<n;j++)w.update(1/hz)};
  frames(5);
  assert.equal(lo.activeRec.tool,options.grapple?'grapple':'lasso');
  const start=p.pos.clone();
  const initial=e?.pos.clone();
  i.attack.pressed=true;
  frames(2);
  if(options.grapple) {
    assert(lo.grapple);
    const m=lo.rope;
    const socket=new THREE.Vector3(0,-m.scale.y/2,0).applyQuaternion(m.quaternion).add(m.position);
    assert(socket.distanceTo(p.model.sockets.handR.getWorldPosition(new THREE.Vector3()))<0.01,'grapple starts at glove');
  }
  else {
    assert(lo.lasso); assert(!lo.grapple);
    const rig=lo._lassoRig;
    assert(rig?.root.visible);
    const hand=p.model.sockets.handR.getWorldPosition(new THREE.Vector3());
    const m=rig.links[0];
    const socket=new THREE.Vector3(0,-(m.scale.y-0.012)/2,0).applyQuaternion(m.quaternion).add(m.position);
    assert(hand.distanceTo(socket)<0.01,'rope starts at glove');
    if(options.post) {
      frames(Math.round(0.38*hz));
      assert(lo.grapple?.anchor === e && p.pos.z>0.5, 'tagged post pulls Pip');
      w.dispose(); return;
    }
    if(options.swap){
      frames(Math.round(0.38*hz));
      assert(lo.lasso.reel>0);
      w.ctx.equipment.give('base_grappling_hook');
      frames(2);
      assert(!lo.lasso && !rig.root.visible && e.body.vel.z===0);
      w.dispose(); return;
    }
    if(options.cancel)lo.onRespawn();
    frames(Math.round(1.1*hz));
    console.log(kind,hz,options,lo.carry.item?.part.id,e?.pos.toArray(),e?.knockT,p.pos.toArray());
    assert(start.distanceTo(p.pos)<0.1,'Pip must stay put');
    if(options.wall||options.heavy||options.cancel||options.z>18)assert(initial.distanceTo(e.pos)<0.15);
    else if(e?.isProp)assert.equal(lo.carry.item?.part.id,'t');
    else if(e?.isEnemy)assert(e.pos.z<3 && e.pos.z>1 && e.knockT>0);
    assert(!lo.lasso && !rig.root.visible);
  }
  w.dispose();
}
for (const hz of [30,60,144]){
  await run('gulch_tumbleweed',{hz});
  await run('gulch_tumble_rustler',{hz,live:true});
  await run('enemy_walker',{hz});
}
for(const opts of [{wall:true},{heavy:true},{z:21},{cancel:true},{swap:true}])await run('enemy_walker',opts);
await run('gulch_hitch_post',{post:true});
await run(null,{wall:true,grapple:true});
console.log('PASS lasso retrieval, stun, blocked casts, range, cancel, hand position and separate grapple');
