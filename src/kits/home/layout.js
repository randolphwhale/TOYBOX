// One geometric model for keyboard, pointer, arrangement previews, moving
// several objects and checking a saved layout against a resized shell.
import { furn } from '../../parts/kit_home.js';

const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const precise=x=>+x.toFixed(5);
export const wrap=a=>precise(((a%360)+360)%360);
const idScale=[1,1,1];
export function measure(f,meta){
  const scale=Array.isArray(meta?.scale)?meta.scale:idScale;
  const [w,h,d]=f.size.map((n,i)=>n*(Number.isFinite(scale[i])&&scale[i]>0?scale[i]:1));
  const shelf=f.slot==='shelf'||f.builder==='shelf';
  return {w,h,d,top:shelf?h:(f.top||0)*h/f.size[1],shelf};
}
function footprint(w,d,yaw){
  const c=Math.abs(Math.cos(yaw*rad)),s=Math.abs(Math.sin(yaw*rad));
  return {w:w*c+d*s,d:w*s+d*c};
}
export function fp(f,yaw,meta){
  const {w,d}=measure(f,meta);return footprint(w,d,yaw);
}
function box(x,y,z,w,h,d,yaw=0){
  const half=footprint(w,d,yaw),c=Math.cos(yaw*rad),s=Math.sin(yaw*rad);
  return {x0:x-half.w/2,x1:x+half.w/2,z0:z-half.d/2,z1:z+half.d/2,y0:y,y1:y+h,x,z,w:w/2,d:d/2,c,s};
}
export function recBox(rec){
  const f=furn(rec[0]);if(!f)return null;
  const {w,h,d,top,shelf}=measure(f,rec[8]);
  return {...box(rec[1],rec[2],rec[3],w,h,d,rec[4]||0),top,shelf,f,r:rec};
}
function local(b,x,z){
  const dx=x-b.x,dz=z-b.z;
  return {x:dx*b.c-dz*b.s,z:dx*b.s+dz*b.c};
}
export function contains(b,x,z,slop=.0001){
  const p=local(b,x,z);return Math.abs(p.x)<b.w+slop&&Math.abs(p.z)<b.d+slop;
}
function alongAxes(a,b,m){
  const p=local(a,b.x,b.z),c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.c*b.s-a.s*b.c);
  return Math.abs(p.x)<a.w+b.w*c+b.d*s-m&&Math.abs(p.z)<a.d+b.d*c+b.w*s-m;
}
export function intersects(a,b,m=.012){
  return a.x0<b.x1-m&&a.x1>b.x0+m&&a.z0<b.z1-m&&a.z1>b.z0+m&&alongAxes(a,b,m)&&alongAxes(b,a,m);
}
function wallSide(z,x,d){
  const faces=[['back',z.D/2+d,0],['left',z.W/2+x,90],['right',z.W/2-x,270]];
  if(z.kind==='room'&&!z.cut)faces.push(['front',z.D/2-d,180]);
  return faces.sort((a,b)=>a[1]-b[1])[0];
}
function doorBox(z,entry,outer=false){
  const cross=entry.side==='left'||entry.side==='right';
  const edge=(cross?z.W:z.D)/2;
  const sign=entry.side==='left'||entry.side==='back'?-1:1;
  const w=entry.half+.22,d=entry.swing?1.42:1.2;
  const mid=sign*(edge+(outer?.4+d*.5:-d*.5));
  return cross?box(mid,0,entry.at,d,2.35,2*w):box(entry.at,0,mid,2*w,2.35,d);
}
function bounds(z,b){
  const wall=b.f.layer==='wall',margin=wall&&z.kind==='plot'?.11:.005;
  if(b.x0< -z.W/2-margin||b.x1>z.W/2+margin||b.z0< -z.D/2-margin||b.z1>z.D/2+margin)
    return 'Too wide for this space';
  if(z.kind==='room'&&b.y1>z.floorY+z.H+.005)return 'Too tall for this room';
  if(b.y0<z.floorY-.025)return 'Below the floor';
  if(wall){
    if(z.kind==='plot'&&!z.fence)return 'Hang it on a wall or a fence';
    const [side,away]=wallSide(z,b.x,b.z);
    if(away>b.d+.04)return 'Wall moved away';
    const at=side==='left'||side==='right'?b.z:b.x;
    if((z.windows||[]).some(w=>w.side===side&&Math.abs(at-w.at)<w.half+b.w+.025&&b.y1>w.bottom&&b.y0<w.top))return 'Keep the window clear';
  }
  if(z.kind==='plot'&&b.f.layer==='ceiling')return 'A ceiling piece needs a room';
  if(b.f.layer!=='rug'&&b.y0<z.floorY+2.13){
    for(const entry of z.openings||[])if(intersects(b,doorBox(z,entry)))return 'Leave room for the door and landing';
  }
  return '';
}

function outside(z,b,zones){
  if(z.kind!=='plot')return '';
  for(const o of zones){
    if(o.kind!=='room'||o.ent.inactive||o.ent.alive===false)continue;
    if(o.ent.pos.y>z.ent.pos.y+b.y1+.03||o.ent.pos.y+o.floorY+o.H<z.ent.pos.y+b.y0)continue;
    const l=z.toLocal(o.ent.pos),a=(o.yaw-z.yaw)/rad;
    if(intersects(b,box(l.x,0,l.z,o.W+.4,o.H,o.D+.4,a)))return 'A room is in the way';
    for(const entry of o.openings||[]){
      const rect=doorBox(o,entry,true);
      const mid=z.toLocal(o.toWorld(rect.x,0,rect.z));
      if(b.f.layer!=='rug'&&intersects(b,box(mid.x,0,mid.z,rect.w*2,2.35,rect.d*2,a)))return 'Leave the front step clear';
    }
  }
  return '';
}
function placementError(z,b,boxes,zones,host){
  const issue=bounds(z,b)||outside(z,b,zones);
  if(issue||b.f.layer==='rug')return issue;
  for(const other of boxes){
    if(other===host||other.f.layer==='rug'||b.y0>=other.y1-.018||b.y1<=other.y0+.018)continue;
    if(intersects(b,other))return other.f.label+' is in the way';
  }
  return '';
}
function onTop(b,s){
  return b.f.layer==='surface'&&s.top>0&&Math.abs(b.y0-s.y0-s.top)<.035&&contains(s,b.x,b.z);
}
export function supports(z,rec){
  const host=recBox(rec);
  if(!host||!(host.top>0))return [];
  return z.data().items.filter(r=>{const b=r!==rec&&recBox(r);return b&&onTop(b,host);});
}
export function groupRecords(z,rec,marks){
  const result=new Set([rec]);
  for(const r of marks||[])if(z.data().items.includes(r))result.add(r);
  for(const r of result)for(const item of supports(z,r))result.add(item);
  return [...result];
}
function adjustGroup(moved,first){
  const [old,...rest]=moved;
  if(!old)return [first];
  const delta=first[4]-old[4],c=Math.cos(delta*rad),s=Math.sin(delta*rad);
  return [first,...rest.map(r=>{
    const x=r[1]-old[1],d=r[3]-old[3];
    return [r[0],precise(first[1]+c*x+s*d),precise(first[2]+r[2]-old[2]),
      precise(first[3]-s*x+c*d),wrap(r[4]+delta),...r.slice(5)];
  })];
}
export function makeRecord(f,x,y,z,yaw,hand={}){
  const r=[f.id,precise(x),precise(y),precise(z),wrap(yaw),f.layer,hand.variant|0,hand.song||''];
  if(hand.meta)r[8]=hand.meta;
  return r;
}
export function solve(z,f,cx,cz,yaw=0,opts={}){
  const {items=z.data().items,under,hand={},zones=[],height=1.55,slot='auto'}=opts;
  const size=measure(f,hand.meta),ext=fp(f,yaw,hand.meta),layer=f.layer;
  const boxes=items.filter(r=>r!==under).map(recBox).filter(Boolean);
  const W=z.W/2,D=z.D/2;
  let x=clamp(cx,-W+ext.w/2,W-ext.w/2),d=clamp(cz,-D+ext.d/2,D-ext.d/2),y=z.floorY;
  let side,host,slotName;
  const result=(why='',records=[])=>({ok:!why,why,x,y,z:d,yaw,layer,side,host:host?.r,records,slot:slotName});
  if(layer==='wall'){
    [side,,yaw]=wallSide(z,cx,cz);
    const cross=side==='left'||side==='right',sign=side==='left'||side==='back'?-1:1;
    const bound=(cross?D:W)-size.w/2;
    const offset=sign*((cross?W:D)-size.d/2+(z.kind==='plot'?.1:0));
    x=cross?offset:clamp(cx,-bound,bound);
    d=cross?clamp(cz,-bound,bound):offset;
    if(z.kind==='plot'&&size.h>1.05)return result('Too tall for this fence');
    y+=z.kind==='room'?clamp(height-size.h/2,.04,z.H-size.h-.04):clamp(.75-size.h/2,.04,1.05-size.h);
  }else if(layer==='ceiling'){
    if(z.kind==='room')y+=z.H-size.h;
  }else if(layer==='rug'){
    const rug=box(x,y,d,size.w,size.h,size.d,yaw);
    // Use the highest overlapping layer, rather than counting overlaps.
    // A long rug bridging two separate stacks must clear both.
    for(const b of boxes)if(b.f.layer==='rug'&&intersects(rug,b))y=Math.max(y,b.y0);
    y+=.004;
  }else if(layer==='surface'){
    // Test in the supporting piece's local frame. A rotated shelf's
    // enclosing world box includes corners with no wood under them.
    for(const b of boxes)if(b.top>0&&contains(b,cx,cz)&&(!host||b.top+b.y0>host.top+host.y0))host=b;
    if(host){
      y=host.y0+host.top;
      const half=footprint(size.w,size.d,yaw-host.r[4]);
      const sx=host.w-half.w/2,sz=host.d-half.d/2;
      if(sx<-.001||sz<-.001)return result('Too large for this top');
      const cursor=local(host,cx,cz);
      let u=clamp(cursor.x,-sx,sx),v=clamp(cursor.z,-sz,sz);
      if(host.shelf&&slot!=='free'){
        const count=clamp(Math.floor((2*host.w+.005)/(half.w+.025)),1,3);
        const slots=Array.from({length:count},(_,i)=>({i,x:host.w*((2*i+1)/count-1)}));
        if(slot==='auto')slots.sort((a,b)=>Math.abs(a.x-cursor.x)-Math.abs(b.x-cursor.x));
        else slots.sort((a,b)=>Math.abs(a.i-slot)-Math.abs(b.i-slot));
        for(const target of slots){
          u=clamp(target.x,-sx,sx);v=0;
          slotName='Shelf '+(target.i+1)+' of '+count;
          const candidate={...box(host.x+u*host.c,y,host.z-u*host.s,size.w,size.h,size.d,yaw),f};
          if(slot!=='auto'||!placementError(z,candidate,boxes,zones,host))break;
        }
      }
      x=host.x+u*host.c+v*host.s;d=host.z-u*host.s+v*host.c;
    }
  }
  const first=makeRecord(f,x,y,d,yaw,hand);
  const records=adjustGroup(hand.records||[],first);
  for(const r of records){
    const b=recBox(r);
    if(!b)return result('A piece in this group is unavailable');
    const why=placementError(z,b,boxes,zones,r===first?host:null);
    if(why)return result(r===first?why:b.f.label+' • '+why,records);
  }
  return result('',records);
}
export function currentBounds(z){
  const doors=(z.openings||[]).map(q=>[q.side,+q.at.toFixed(3),q.half,q.swing]);
  const windows=(z.windows||[]).map(q=>['pane',q.side,+q.at.toFixed(3),q.half,+q.bottom.toFixed(3),+q.top.toFixed(3)]);
  return JSON.stringify([z.W,z.D,z.H,z.cut,z.fence,...doors,...windows]);
}
export function displaced(z){
  const data=z.data();
  if(!data.bounds||data.bounds===currentBounds(z))return [];
  const rejected=new Set();
  for(const r of data.items){
    const b=recBox(r);
    if(!b||bounds(z,b))rejected.add(r);
  }
  for(const r of rejected)for(const top of supports(z,r))rejected.add(top);
  return [...rejected];
}
