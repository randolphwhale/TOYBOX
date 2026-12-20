// A stored room can appear in several places. They share the same record.
// Check all of their openings before changing any collider or the save.
import {springPad,modelTown} from './springs.js';
import {prepareRecord} from './storage.js';
import {towers} from './models/mechanisms.js';

const clamp=t=>Math.max(0,Math.min(t,1));
const smooth=t=>t*t*(3-2*t);
const calm=()=>globalThis.document?.documentElement?.dataset?.tbReduceMotion!=null;
function hinges(H,D,c,ent,bed){
  const ctx=H.ctx,props=ent.part.props;
  const gate=ent.colliders?.find(b=>b.flags.homeLeaf);
  let elapsed=0,moving=false,open=!!props?.homeOpen,output;
  c.fold=open?1:0;
  const block=()=>{if(gate&&!ent.inactive)gate.enabled=c.fold!==1||!open;};
  block();
  function state(on){
    if(output===on||!props?.homeOutput)return;
    output=on;
    ctx.signals?.set?.(props.homeOutput,on);
  }
  function inWay(e){
    if(!e?.pos||e.dead||e.alive===false||e.inactive)return false;
    const body=e.body||e,pos=body.pos||e.pos;
    const radius=body.radius??e.radius??e.rec?.radius??.35;
    const h=body.height??e.height??radius*2;
    const top=bed?ent.pos.y+ent.scale.y*1.42:gate.maxY;
    if(pos.y>=top-.004||pos.y+h<=gate.minY+.004)return false;
    return gate.cylOverlap(pos.x,pos.z,Math.max(.01,radius-.004),Math.min(pos.y,gate.maxY-.01),pos.y+h);
  }
  function occupied(){
    if(!gate||!ent.alive||ent.inactive||props?.$look?.passage)return false;
    if(inWay(ctx.player)||inWay(ctx.player?.loadout?.carry?.item))return true;
    for(const e of ctx.worldRef?.entities||[]){
      if(e!==ent&&e.body&&inWay(e))return true;
    }
    return false;
  }
  function mirrors(){
    const list=[c.hinge];
    if(c.record)for(const z of D.zones())if(z.storageKey===c.zone.storageKey){
      for(const l of z.live)if(l.rec===c.record&&l.ent.c?.hinge&&l.ent.c!==c)list.push(l.ent.c.hinge);
    }
    return list;
  }
  function start(next){
    elapsed=0;open=next;moving=true;block();
    if(ent.inactive){c.fold=open?1:0;moving=false;}
  }
  function toggle(){
    const hinges=mirrors();
    if(hinges.some(h=>h.moving))return;
    if((open||bed)&&hinges.some(h=>h.occupied())){
      H.toast(bed?'Leave space around the bed':'Step clear of the passage');return;
    }
    const next=!open;
    for(const h of hinges)h.start(next);
    if(c.record){
      const meta=prepareRecord(H.home,c.record);
      (meta.props||={}).homeOpen=next;
      H.commit();
    }
    H.sfx('ui',{pitch:next?1.26:.84,volume:.48});
    H.emit('homeFold',{id:c.f.id,open:next});
  }
  return {
    get moving(){return moving;},get open(){return open;},
    start,occupied,toggle,
    label(){
      if(moving)return bed?'Folding the bed':'Moving the shelves';
      return bed?(open?'Lower bed':'Sleep or fold away'):(open?'Close passage':'Pull the gold book');
    },
    tick(dt){
      if(ent.inactive){state(false);return;}
      if(moving){
        elapsed+=dt;
        const pull=!bed&&open ? .36 : 0;
        const u=calm()?1:clamp((elapsed-pull)/.65);
        c.bookPull=pull&&!calm()?clamp(Math.min(elapsed/.14,(pull-elapsed)/.095)):0;
        c.fold=open?smooth(u):1-smooth(u);
        if(u===1){
          moving=false;H.sfx('ui',{pitch:open?.77:1.22,volume:.29});
        }
      }
      block();
      state(c.fold===1&&open);
    },
    dispose(){if(!H.disposed&&output)state(false);}
  };
}

function city(H,c,ent){
  const ctx=H.ctx;
  const down=towers.map(()=>false),fall=towers.map(()=>0);
  c.fall=fall;
  let armed=false,total=0,last=-1;
  function target(landing){
    const p=ctx.player;
    if(!p||p.dead||p.mounted||p._holds?.size||p.gravityFrame||ent.inactive)return -1;
    const dx=p.pos.x-ent.pos.x,dz=p.pos.z-ent.pos.z;
    const co=Math.cos(ent.yaw),si=Math.sin(ent.yaw);
    const x=(dx*co-dz*si)/ent.scale.x,z=(dx*si+dz*co)/ent.scale.z;
    if(landing&&Math.abs(p.pos.y-ent.pos.y)>.11+.06*ent.scale.y)return -1;
    let best=-1,distance=landing ? .142+p.radius/ent.scale.x : Infinity;
    for(const [i,[u,v]] of towers.entries()){
      if(down[i])continue;
      const d=Math.hypot(x-u,z-v);
      if(distance>d){distance=d;best=i;}
    }
    return best;
  }
  function topple(i){
    if(i<0||down[i])return;
    down[i]=true;total++;last=c.t;
    const [x,z]=towers[i];
    const co=Math.cos(ent.yaw),si=Math.sin(ent.yaw);
    const point=ent.pos.clone().add({
      x:ent.scale.x*x*co+ent.scale.z*z*si,
      y:ent.scale.y*.156,z:ent.scale.z*z*co-ent.scale.x*x*si
    });
    const full=total===towers.length;
    if(!calm())H.fx('sparkle',point,{count:full?9:3});
    H.sfx(full?'star':'ui',{pitch:.72+total*.136,volume:.43});
    if(full){
      H.toast('All five down! Use the mat to rebuild.');
      H.emit('homeTowers',{id:c.f.id});
      const key=ent.part.props?.targetSignal;
      if(key)ctx.signals?.pulse?.(key);
    }
  }
  return {
    label:()=>total===towers.length?'Rebuild the city':'Topple a tower • '+total+' / '+towers.length,
    use(){
      if(c.t-last<.14)return;
      if(total===towers.length){
        total=0;down.fill(false);last=c.t;H.sfx('ui',{pitch:1.4});return;
      }
      topple(target(false));
    },
    tick(dt){
      const p=ctx.player;
      if(!p||ent.inactive||p.dead||p.mounted||p._holds?.size||H.busy())armed=false;
      else if(!p.grounded){
        const dy=p.pos.y-ent.pos.y;
        if(p.vel.y<0&&dy>.19)armed=true;
      }else if(armed){
        armed=false;topple(target(true));
      }
      for(let i=0;i<fall.length;i++){
        const goal=down[i]?1:0;
        if(fall[i]===goal)continue;
        const step=calm()?1:dt*(goal?4.3:3.5);
        fall[i]=clamp(fall[i]+(goal?step:-step));
      }
    }
  };
}

export function mechanism(H,D,c,ent){
  const id=c.f.id;
  if(c.f.verb==='bounce')return c.spring=springPad(H,c,ent);
  if(id==='stomp_city_model_table')return c.city=modelTown(H,c,ent);
  if(id==='tinytown_playmat')return c.city=city(H,c,ent);
  if(id==='studio_foldbed'||id==='ember_secretcase')return c.hinge=hinges(H,D,c,ent,id==='studio_foldbed');
  return null;
}
