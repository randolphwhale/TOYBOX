// Replay contact and motion at fixed input intervals with real world updates.
// Save the full traces for a local bytewise comparison. The release records
// include a digest of each trace instead of thousands of poses.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {num,Pilot} from './drive.mjs';
const {registry}=await engine();await registry.ensureAll();
const option=(flag,def)=>process.argv.find(a=>a.startsWith('--'+flag+'='))?.slice(flag.length+3)||def;
const out=option('out'),baseline=option('before');
const total=Number(option('frames',210)),warm=45;
const measure=(xs)=>{
 xs.sort((a,b)=>a-b);
 const at=p=>num(xs[Math.ceil(xs.length*p)-1]);
 return {mean:num(xs.reduce((a,b)=>a+b,0)/xs.length),p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
};
const levels={small:'champ_dodge_baller',convoy:'cloud_captain_petrel',airship:'cloud_admiral_cumulo'};
const one=(name,shape)=>name+'-'+shape;
let faults=0;
async function play(name,shape){
 const id=levels[name],stamp=one(name,shape),restore=seedRandom(45);let w,proto,original;
 try{
  const {level}=mission(id,shape,{gear:'gallery_six'});
  if(name==='small')level.parts=level.parts.slice(0,4);
  w=await makeWorld(level);setInput(w,stubInput());
  const pilot=new Pilot(w,{id}),p=w.player,e=pilot.e;
  const frames=[],wall=[],cpu=[];
  let calls=0,colliders=0,peak=0,floor=0,flying=0,travel=0;
  const trans=v=>v?.toArray?.();
  const indices=new Map();
  const key=a=>a&&(indices.get(a)||indices.set(a,indices.size+1).size);
  const ref=c=>{
   if(!c)return null;
   c=c.original||c;
   return [key(c.owner),c.owner?.colliders?.indexOf(c)??-1,c.shape];
  };
  const moved=[];
  let steps=0,contacts=0;
  const receive=w._onMoveBody;
  w._onMoveBody=function(b){
   steps++;contacts+=b.contacts?.length||0;
   moved.push([w.ctx.tick,key(b.owner),trans(b.pos),trans(b.vel),b.grounded,ref(b.groundCollider),
    b.contacts?.map(k=>[k.kind,ref(k.collider),trans(k.normal)]),b.overlaps?.map(ref),b.entered?.map(ref),b.left?.map(ref),
    b.landed,b.landingSpeed,trans(b.platformVel),b.carryYaw,ref(b.climb?.collider),ref(b.water?.collider)]);
   return receive.call(this,b);
  };
  const pose=a=>{
   const b=a.body;
   return [key(a),a.part?.type,a.state,a.hp,a.alive,trans(a.pos),trans(a.vel),a.yaw,trans(a.gravityFrame?.q),
    a.grounded,ref(a.groundCollider),b?.grounded,ref(b?.groundCollider),ref(b?.wallCollider),
    ref(b?.ceilingCollider),b?.overlaps?.map(ref),trans(b?.pos),trans(b?.vel)];
  };
  for(let j=-warm;j<total;j++){
   if(!proto&&p.gravityFrame){
    proto=Object.getPrototypeOf(p.gravityFrame.space);original=proto.prepare;
    proto.prepare=function(...args){
     original.apply(this,args);calls++;colliders+=this.entries.size;peak=Math.max(peak,this.entries.size);
    };
   }
   const n=pilot.frames;
   if(p.gravityFrame&&pilot.cam.active){
    pilot.aim(e.envs?.[0]||e.engines?.[0]||e);
    pilot.strafe(e,165,.68,3,9);
    pilot.hop(100,64,9);
    pilot.fire(n>98,18);
   }
   const stamp=process.cpuUsage(),time=performance.now();
   w.update(1/60);
   const dt=performance.now()-time,t=process.cpuUsage(stamp);
   if(j>=0){wall.push(dt);cpu.push((t.user+t.system)/1000)}
   w.input.clearEdges();pilot.frames++;
   if(p.body.groundCollider&&p.grounded)floor++;else if(!p.grounded)flying++;
   travel=Math.max(travel,p.pos.distanceTo(pilot.firstPos));
   frames.push(JSON.stringify([w.game.hearts,w.game.finished,w.ctx.tick,pose(p),w.entities.map(pose),moved]));
   moved.length=0;
  }
  const src=frames.join('\n'),digest=createHash('sha256').update(src).digest('hex');
  const row={stamp,total,warm,steps,contacts,calls,colliders,peak,floor,flying,travel:num(travel),shots:pilot.children,wallMs:measure(wall),cpuMs:measure(cpu),digest};
  if(out){mkdirSync(out,{recursive:true});writeFileSync(out+'/'+stamp,src)}
  if(baseline){
   const before=readFileSync(baseline+'/'+stamp,'utf8');
   row.same=before===src;
   if(!row.same){
    const prev=before.split('\n');
    row.firstDifference=frames.findIndex((a,i)=>a!==prev[i]);
    faults++;
   }
  }
  console.log(JSON.stringify(row));
  assert(steps&&contacts&&calls&&colliders&&peak&&floor&&flying&&travel>1,'missing movement, jump or projection');
  if(name==='convoy')assert(pilot.children.cloud_convoy_sloop===3&&pilot.children.cloud_petrel_envelope===3);
  if(name==='airship')assert(pilot.children.cloud_anvilhead&&pilot.children.cloud_anvil_engine===4);
 }finally{if(proto)proto.prepare=original;w?.dispose();restore()}
}
for(const name of option('scenes',Object.keys(levels).join(',')).split(','))
 for(const shape of option('shapes','moon,column').split(','))await play(name,shape);
assert(!faults,faults+' divergent replays');
