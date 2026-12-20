// Shared snowstorms for the northern arenas. Draw the warning at the
// impact site, even while the caster moves around the far side of a hill.
import * as THREE from 'three';
import {arenaPoint,clearBossShots,floorMark,impactRing,surfaceLine,surfaceSite} from '../../parts/bossPath.js';
import {arenaMark,updateMark} from '../../play/materialMark.js';
import {spawnPart} from '../../parts/mech_util.js';

export class Snowstorm {
  constructor(owner){
    this.owner=owner;
    this.marks=[];
    this.adds=[];
  }
  icicle(point,delay=.8){
    const owner=this.owner;
    let m=this.marks.find(x=>!x.alive);
    if(!m){
      const ring=impactRing(owner,0x289edd);
      m={ring,mesh:ring.mesh};
      this.marks.push(m);
    }
    Object.assign(m,{mark:floorMark(owner,point),alive:true,t:delay,shot:null});
    m.ring.draw(arenaPoint(owner,m.mark),.86,.69);
    return m;
  }
  drop(m){
    const {owner}=this,field=m.mark.field;
    const reach=field?._surface?field.part.props?.wrapReach??8:field?.part.props?.reach??10;
    // A projectile starting beyond a wrapped field is pulled by normal
    // world gravity. Keep the launch just inside that field.
    const height=Math.min(10,Math.max(.6,reach-.3));
    const from=arenaPoint(owner,m.mark,height);
    const dir=arenaPoint(owner,m.mark).sub(from).normalize();
    m.shot=owner.ctx.combat?.fire?.('frost_icicle_fall',{from,dir,owner});
  }
  step(dt){
    for(const m of this.marks){
      if(!m.alive)continue;
      m.t-=dt;
      if(m.t<=0&&!m.shot)this.drop(m);
      if(m.t<=0&&(!m.shot||m.shot.alive===false||m.shot.fromPlayer)){
        m.alive=false;m.ring.hide();m.shot=null;continue;
      }
      const pulse=.6+.29*Math.cos(m.t*16);
      m.ring.draw(arenaPoint(this.owner,m.mark),.86,m.shot?.alive ? .92 : pulse);
    }
  }
  summon(id,point,yaw,props){
    this.adds=this.adds.filter(e=>e.alive!==false&&!e.dead);
    if(this.adds.length>=6)return;
    const foe=spawnPart(this.owner.ctx,id,surfaceSite(this.owner,point,.5),yaw,props);
    if(foe)this.adds.push(foe);
  }
  hide(){
    for(const m of this.marks)m.ring.hide();
    clearBossShots(this.owner);
  }
  clear(){
    this.hide();
    for(const m of this.marks){m.alive=false;m.shot=null}
    const {ctx}=this.owner;
    if(!ctx.worldRef?._disposed&&!ctx.world?._disposed){
      for(const e of this.adds)if(e.alive!==false&&!e.dead)ctx.despawn?.(e);
    }
    this.adds.length=0;
  }
}

// A constant-width beam and a gust have different ways out. Trace the
// widening floor of the gust with the same angular limit as its hit test.
export function gustSector(owner,angle,reach){
  const geometry=new THREE.BufferGeometry(),segments=8,depth=10;
  const pos=new THREE.Float32BufferAttribute(new Float32Array((segments+1)*(depth+1)*3),3);
  const colors=[],index=[];
  for(let i=0;i<=segments;i++)for(let j=0;j<=depth;j++){
    const n=i*(depth+1)+j;
    const edge=i===0||i===segments||j===depth;
    colors.push(...(edge?[.75,1,1]:j%3===0?[.31,.78,.99]:[.04,.38,.94]));
    if(i&&j)index.push(n,n-1,n-depth-1,n-1,n-depth-2,n-depth-1);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh=owner.addFx(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,vertexColors:true,transparent:true,opacity:.5,depthWrite:false,toneMapped:false
  })));
  mesh.userData.ownMat=true;
  mesh.name='glacierGust';mesh.visible=false;mesh.material.forceSinglePass=true;
  mesh.renderOrder=2;
  const point=new THREE.Vector3();
  return {
    mesh,
    hide(){mesh.visible=false},
    draw(active){
      mesh.visible=true;mesh.material.opacity=(active ? .49 : .27)+.12*Math.sin(owner.t*12);
      const f=owner.gravityFrame;
      let n=0;
      for(let i=0;i<=segments;i++){
        const yaw=owner.yaw-angle+angle*2*i/segments;
        const path=surfaceLine(owner,yaw,reach,.093);
        for(let j=0;j<=depth;j++){
          point.copy(path[Math.min(j*2,path.length-1)]);
          if(f)point.applyQuaternion(f.q);
          pos.setXYZ(n++,point.x,point.y,point.z);
        }
      }
      pos.needsUpdate=true;geometry.computeBoundingSphere();
    }
  };
}

const up=new THREE.Vector3(0,1,0);
const normal=new THREE.Vector3(),feet=new THREE.Vector3(),gapToFoot=new THREE.Vector3();

// Each ball in the avalanche follows its own track. A straight row placed
// on a tangent would float clear of a moon at both ends and bury its gap.
export function prepareWave(owner,gap,low,delay){
  let w=owner.waves.find(item=>!item.alive);
  if(!w){
    const g=owner.addFx(new THREE.Group());
    g.name='avalanche';
    const snow=new THREE.MeshStandardMaterial({color:0xe2f6ff,roughness:.79});
    const safe=new THREE.MeshBasicMaterial({color:0x2bc6a1,toneMapped:false});
    const edge=new THREE.MeshBasicMaterial({color:0x437eae,toneMapped:false});
    const bars=[],arrows=[];
    const sphere=new THREE.SphereGeometry(1,10,8);
    const arrow=new THREE.ConeGeometry(.31,.47,3);
    const belt=new THREE.TorusGeometry(1,.043,4,16);
    for(let i=0;i<6;i++){
      const ball=new THREE.Mesh(sphere,snow);
      const stripe=new THREE.Mesh(belt,edge);stripe.rotation.z=.55;stripe.rotation.y=.31;
      ball.add(stripe);
      const sign=new THREE.Mesh(arrow,safe);
      ball.userData.ownMat=stripe.userData.ownMat=sign.userData.ownMat=true;
      g.add(ball,sign);bars.push(ball);arrows.push(sign);
    }
    w={g,bars,arrows,snow};owner.waves.push(w);
  }
  const path=surfaceLine(owner,owner.yaw,26),tracks=Array.from({length:6},()=>[]);
  const side=new THREE.Vector3(Math.cos(owner.yaw),0,-Math.sin(owner.yaw));
  const tangent=new THREE.Vector3();
  for(let j=0;j<path.length;j++){
    tangent.subVectors(path[Math.min(path.length-1,j+1)],path[Math.max(0,j-1)]).normalize();
    side.projectOnPlane(tangent).normalize();
    for(let i=0;i<6;i++){
      const point=path[j].clone().addScaledVector(side,(i-2.5)*2.6);
      tracks[i].push(arenaMark(owner,point));
    }
  }
  Object.assign(w,{alive:true,gap,low,delay,hit:false,d:1.5,tracks,
    length:1.3*(path.length-1),yaw:owner.yaw,speed:owner.phase2?9:7});
  w.g.visible=true;
  for(let i=0;i<6;i++){
    const safe=i===gap||i===gap+1;
    w.bars[i].visible=!safe;w.arrows[i].visible=safe;
    w.bars[i].scale.set(1.315,low ? .46 : 1.104,1.117);
  }
  return w;
}
export function moveWave(owner,w,dt){
  const active=(w.delay-=dt)<=0;
  if(active)w.d+=dt*w.speed;
  if(w.d>w.length){w.alive=w.g.visible=false;return}
  w.g.visible=true;
  if(w.snow.transparent===active){
    w.snow.transparent=!active;w.snow.depthWrite=active;w.snow.needsUpdate=true;
  }
  w.snow.opacity=active?1:.41+.22*Math.cos(w.delay*14);
  const p=owner.ctx.player;
  if(p){
    feet.copy(p.mounted?.pos||p.pos);
    if(owner.gravityFrame)feet.applyQuaternion(owner.gravityFrame.q);
  }
  const f=w.d/1.3,j=Math.floor(f),t=f-j;
  for(let i=0;i<6;i++){
    const ball=w.bars[i].visible,o=ball?w.bars[i]:w.arrows[i],track=w.tracks[i];
    const a=updateMark(track[j]),b=updateMark(track[Math.min(j+1,track.length-1)]);
    o.position.lerpVectors(a.pos,b.pos,t);
    o.quaternion.slerpQuaternions(a.rotation,b.rotation,t);
    normal.copy(up).applyQuaternion(o.quaternion);
    if(p&&ball&&active&&!w.hit){
      gapToFoot.subVectors(feet,o.position);
      const h=gapToFoot.dot(normal);
      if(h>-.52&&h<o.scale.y*2&&gapToFoot.lengthSq()-h*h<1.39*1.39){
        w.hit=true;
        const from=o.position.clone();
        if(owner.gravityFrame)from.applyQuaternion(owner.gravityFrame.inv);
        owner.hurtPlayer(1,2.4,from);
      }
    }
    o.position.addScaledVector(normal,ball?o.scale.y*.95:.43);
    o.rotateY(w.yaw);
    if(ball)o.children[0].rotation.x=w.d*.92;
    else o.rotateX(Math.PI);
  }
}
