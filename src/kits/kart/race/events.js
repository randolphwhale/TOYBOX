import * as THREE from 'three';

// A mission belongs to one play copy. Only its medal crosses the finish line.
export class Mission {
  constructor(race, spec) {
    this.spec=spec;
    this.race=race;
    this.gates=[];
    this.count=0;
    const T=race.track;
    if(spec.kind!=='gates'||!T)return;
    const n=Math.min(16,spec.count+2);
    this.ring=new THREE.TorusGeometry(2.7,.16,6,32);
    this.gold=new THREE.MeshBasicMaterial({color:0xffc328});
    for(let i=0;i<n;i++) {
      const s=(i+1)*T.L/(n+1), u=Math.min(T.halfWidth(s)*.35,2.3)*(i%2?-1:1);
      const mesh=new THREE.Mesh(this.ring,this.gold);
      T.world(s,u,mesh.position);
      mesh.position.y+=1.2;
      const aim=T.world(s+1,u);
      aim.y+=1.2;
      mesh.lookAt(aim);
      race.ctx.root?.add(mesh);
      this.gates.push({s,u,mesh});
    }
  }
  update() {
    const p=this.race.playerRec;
    if(p.ent?.drifting||p.handle?.driftTier) this.drift=true;
    if(p.handle?.driftTier && !this.charged)this.count++;
    this.charged=!!p.handle?.driftTier;
    if(this.spec.kind==='gates') {
      for(const g of this.gates) {
        if(!g.mesh.visible||Math.abs(g.s-p.dist)>1.3||Math.abs(g.u-p.u)>2.65)continue;
        if(!p.handle?.pos || p.handle.pos.distanceToSquared(g.mesh.position)>19)continue;
        this.passed=(this.passed||0)+1;
        g.mesh.visible=false;
        this.race.ctx.audio?.play?.('checkpoint',{pitch:1+this.passed*.05});
      }
    }
    if(p.ent?.kb?.mode==='crane')this.towed=true;
  }
  get value() {
    const p=this.race.playerRec;
    switch(this.spec.kind) {
      case 'fire':return p.itemsUsed;
      case 'hit':return p.hitsDealt;
      case 'gates':return this.passed||0;
      case 'boost':return +(p.startTiming==='good'||p.startTiming==='perfect');
      case 'sparks':return this.count;
      case 'clean':return this.drift?-1:0;
      case 'unused':return -p.itemsUsed;
      case 'tow':return this.towed?-1:-(p.recoveries||0);
      default:return 0;
    }
  }
  get label(){
    const n=this.spec.count;
    return this.spec.text+(n?' · '+Math.min(n,this.value)+'/'+n:this.value<0?' · missed':'');
  }
  finish(result) {
    result.won=this.value>=this.spec.count && result.place<=this.spec.place;
    if(result.won) {
      const {save,level}=this.race.ctx;
      save?.setFlag?.('kart.mission.'+level.id,true);
      save?.commit?.();
    }
  }
  dispose(){
    for(const g of this.gates) g.mesh.removeFromParent();
    this.ring?.dispose(); this.gold?.dispose();
  }
}

// Crown tag awards possession time. One transfer per contact and a short
// immunity period give a successful challenger a chance to break away.
export class Crown {
  constructor(race) {
    this.race=race;
    this.owner=race.racers[1]||race.playerRec;
    this.lock=0;
    for(const r of race.racers) r.hold=0;
    this.star = new THREE.Mesh(new THREE.OctahedronGeometry(.85),new THREE.MeshBasicMaterial({color:0xffca19}));
    this.star.scale.y=1.4;
    race.ctx.root?.add(this.star);
  }
  tick(dt) {
    const h=this.owner.handle;
    if(!h)return;
    this.owner.hold+=dt;
    this.lock-=dt;
    this.star.position.copy(h.pos);
    this.star.position.y+=3+.2*Math.sin(this.owner.hold*4);
    this.star.rotation.y+=dt*3;
  }
  touch(a,b) {
    if(this.lock>0 || (a!==this.owner&&b!==this.owner))return;
    this.owner=this.owner===a?b:a;
    this.lock=1.8;
    this.race.flashPlayer(this.owner.isPlayer?'Your crown!':this.owner.name+' has the crown','lap',1);
  }
  target(r) {
    if(this.owner!==r) return this.owner.handle?.pos;
    const p=this.race.ctrl.pos, a=this.race.raceT*.8+r.gridSlot;
    return {x:p.x+17*Math.sin(a),z:p.z+17*Math.cos(a)};
  }
  dispose(){this.star.removeFromParent();this.star.geometry.dispose();this.star.material.dispose();}
}
