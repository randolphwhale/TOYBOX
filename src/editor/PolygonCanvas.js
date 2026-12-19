
import {drawingBounds,LIMITS,validOutline} from '../parts/polygonDecor.js';
import {pivotMark} from './PolygonPreview.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const round=n=>+n.toFixed(5);
const inSheet=n=>clamp(n,...LIMITS.xy);
const snap=(v,step)=>round(inSheet(Math.round(v/step)*step));
const near=([x,y],[u,v])=>Math.hypot(x-u,y-v);
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const depth=q=>q.z+q.depth/2;
const order=layers=>[...layers].sort((a,b)=>depth(a)-depth(b));

export function translate(pts,dx,dy){
 const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
 const mx=clamp(dx,-8-Math.min(...x),8-Math.max(...x));
 const my=clamp(dy,-8-Math.min(...y),8-Math.max(...y));
 return pts.map(([x,y])=>[round(x+mx),round(y+my)]);
}
// One invertible transform for drawing, hit tests and wheel zoom. Local
// coordinates stay independent of viewport size and placement scale.
export function drawingView(){
 let x=0,y=0,w=1,h=1,s=1;
 return {
  resize(width,height){
   s*=Math.min(width,height)/Math.min(w,h);
   w=width;h=height;
  },
  frame(art,all=false,pivot=false,collision=false){
   const box=all?null:drawingBounds(art);
   let [a,b]=box?.min||(all?[-8,-8]:[-2.5,-.5]),[c,d]=box?.max||(all?[8,8]:[2.5,4.5]);
   if(pivot){
    const [u,v]=art.pivot;
    a=Math.min(a,u);c=Math.max(c,u);b=Math.min(b,v);d=Math.max(d,v);
   }
   if(collision&&!all&&art.hit.kind!=='none'){
    const {x,y,w,h}=art.hit;
    a=Math.min(a,x-w/2);c=Math.max(c,x+w/2);b=Math.min(b,y);d=Math.max(d,y+h);
   }
   x=(a+c)/2;y=(b+d)/2;
   s=Math.max(1,Math.min((w-48)/Math.max(.3,c-a),(h-48)/Math.max(.3,d-b))*.94);
  },
  pixel:([u,v])=>[w/2+(u-x)*s,h/2-(v-y)*s],
  local:([u,v])=>[x+(u-w/2)/s,y-(v-h/2)/s],
  pan(dx,dy){x=inSheet(x-dx/s);y=inSheet(y+dy/s)},
  zoom(factor,p=[w/2,h/2]){
   const [a,b]=this.local(p);
   s=clamp(s*factor,Math.min(w,h)/26,Math.min(w,h)*12);
   const [c,d]=this.local(p);
   x=inSheet(x+a-c);y=inSheet(y+b-d);
  },
  get scale(){return s}
 };
}

function edgeAt(p,pts){
 let best=10,index=-1;
 pts.forEach(([x,y],i)=>{
  const b=pts[(i+1)%pts.length],u=b[0]-x,v=b[1]-y;
  const t=clamp(((p[0]-x)*u+(p[1]-y)*v)/(u*u+v*v||1),0,1);
  const d=near(p,[x+t*u,y+t*v]);
  if(d<best){best=d;index=i}
 });
 return index;
}
function cornerAt(p,pts){
 let best=11,index=-1;
 pts.forEach((q,i)=>{const d=near(p,q);if(d<best){best=d;index=i}});
 return index;
}
function path(pts,project){
 const p=new Path2D();for(const point of pts)p.lineTo(...project(point));p.closePath();return p;
}
function dot(ctx,[x,y],r,fill,stroke){
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
 ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();
}

export function outlineCanvas(canvas,{get,step,remember,changed,refresh,finish,notify,redraw,wireVisible}){
 const ctx=canvas.getContext('2d'),view=drawingView();
 const current=()=>get().art.layers[get().layer];
 const pivot=()=>get().panel==='Pivot';
 const mode=()=>get().tool==='pan'?'pan':pivot()?'pivot':get().tool;
 let w=0,h=0,reframe='fit',drag=null,hover=null,cursor=[0,0];
 const project=view.pixel;
 const pixels=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
 const pinned=(xy,e)=>xy.map(v=>snap(v,e.shiftKey ? .01 : step()));

 function frame(all=false){
  reframe=all?'all':'fit';hover=null;
  const b=drawingBounds(get().art);
  cursor=b?[b.base[0],b.base[1]+b.size[1]/2].map(x=>snap(x,step())):[0,0];
  redraw();
 }
 function grid(ctx){
  ctx.fillStyle='#e7edf7';ctx.fillRect(0,0,w,h);
  const [l,t]=project([-8,8]),[r,b]=project([8,-8]);
  ctx.fillStyle='#fcfdff';ctx.fillRect(l,t,r-l,b-t);
  ctx.strokeStyle='#7896ae';ctx.lineWidth=1;ctx.setLineDash([4,4]);ctx.strokeRect(l,t,r-l,b-t);ctx.setLineDash([]);
  const min=view.local([0,h]),max=view.local([w,0]);
  const gap=[.01,.025,.05,.125,.25,.5,1,2,4,8].find(n=>n*view.scale>=12)||8;
  const major=[.1,.25,.5,1,2,4,8].find(n=>n*view.scale>=48&&Math.abs(n/gap-Math.round(n/gap))<.01)||8;
  ctx.font='bold 11px system-ui';ctx.fillStyle='#5d7391';
  for(const axis of [0,1]){
   const end=Math.floor(Math.min(8,max[axis])/gap);
   for(let i=Math.ceil(Math.max(-8,min[axis])/gap);i<=end;i++){
    const n=round(i*gap),v=Math.round(project([n,n])[axis])+.5;
    const main=Math.abs(n/major-Math.round(n/major))<1e-5;
    ctx.lineWidth=i?1:1.6;ctx.strokeStyle=!i?'#8aa3be':main?'#c2d5e8':'#e1eaf5';
    ctx.beginPath();
    if(axis===0){ctx.moveTo(v,t);ctx.lineTo(v,b);if(main&&v>23&&v<w-20)ctx.fillText(n,v+3,h-5)}
    else{ctx.moveTo(l,v);ctx.lineTo(r,v);if(main&&v>16&&v<h-24)ctx.fillText(n,4,v-3)}
    ctx.stroke();
   }
  }
 }
 // A multilayer drawing is mostly stationary during a point edit. Split
 // it around the active face, preserving depth order and translucency while
 // rasterising unchanged layers only once per view. Both buffers are local
 // to this dialog and are discarded with its canvas.
 let cached=null;
 function fill(target,layer,alpha){
  target.globalAlpha=alpha;target.fillStyle=layer.color;target.fill(path(layer.pts,project));
 }
 function sheet(layers,active,dim){
  const sorted=order(layers),alpha=dim ? .57 : .96;
  if(sorted.length<5){
   grid(ctx);
   for(const layer of sorted)fill(ctx,layer,layer===active ? .96 : alpha);
   ctx.globalAlpha=1;return;
  }
  const key=[canvas.width,canvas.height,view.scale,...project([0,0]),active,dim];
  for(const q of sorted)key.push(q===active?active:q.pts,q===active?'':q.color);
  if(!cached||cached.key.length!==key.length||!key.every((v,i)=>v===cached.key[i])){
   const buffers=cached?.buffers||[document.createElement('canvas'),document.createElement('canvas')];
   const [under,over]=buffers.map(buffer=>{
    if(buffer.width!==canvas.width||buffer.height!==canvas.height){buffer.width=canvas.width;buffer.height=canvas.height}
    const target=buffer.getContext('2d');
    target.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);target.clearRect(0,0,w,h);target.globalAlpha=1;
    return target;
   });
   grid(under);
   let target=under;
   for(const q of sorted){if(q===active)target=over;else fill(target,q,alpha)}
   cached={key,buffers};
  }
  ctx.drawImage(cached.buffers[0],0,0,w,h);fill(ctx,active,.96);
  ctx.globalAlpha=1;ctx.drawImage(cached.buffers[1],0,0,w,h);
 }
 function paint(){
  const cw=canvas.clientWidth,ch=canvas.clientHeight;
  if(!cw||!ch)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  if(w!==cw||h!==ch||Math.round(cw*ratio)!==canvas.width){
   w=cw;h=ch;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
   view.resize(w,h);
  }
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  const d=get(),{art,adding}=d,q=current();
  if(reframe){view.frame(art,reframe==='all',pivot(),d.panel==='Collision'&&wireVisible());reframe=null}
  canvas.style.cursor=mode()==='pan'?(drag?'grabbing':'grab'):mode()==='move'?'move':'crosshair';
  const points=mode()==='points';
  sheet(art.layers,q,points&&d.panel==='Layers');
  if(pivot())pivotMark(ctx,project(art.pivot));
  if(d.panel==='Collision'&&wireVisible()&&art.hit.kind!=='none'){
   const {x,y,w,h}=art.hit,[left,top]=project([x-w/2,y+h]);
   ctx.strokeStyle='#463eac';ctx.lineWidth=2;ctx.setLineDash([6,4]);
   ctx.strokeRect(left,top,w*view.scale,h*view.scale);ctx.setLineDash([]);
  }
  if(!pivot()&&mode()!=='pan'&&d.panel==='Layers'){
   const dots=q.pts.map(project);
   const ink=validOutline(q.pts)?'#233858':'#c63853';
   ctx.lineJoin='round';ctx.strokeStyle=ink;ctx.lineWidth=2.4;
   ctx.beginPath();for(const p of dots)ctx.lineTo(...p);
   if(!adding)ctx.closePath();
   ctx.stroke();
   if(adding){
    const u=project(hover||cursor);
    if(dots.length){
     ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(...dots.at(-1));ctx.lineTo(...u);ctx.lineTo(...dots[0]);ctx.stroke();ctx.setLineDash([]);
    }
    dot(ctx,u,4,'#ffe69b','#684521');
   }
   if(points){
    for(const [i,p] of dots.entries())if(i!==d.point)dot(ctx,p,4.4,'#fff',ink);
    if(dots[d.point]){
     dot(ctx,dots[d.point],7.2,'#2859b7','#fff');
     dot(ctx,dots[d.point],2.5,'#fff','#2859b7');
    }
   }
  }
 }
 function remove(i){
  const q=current(),d=get();
  if(!q.pts[i])return;
  remember();q.pts=q.pts.filter((_,n)=>n!==i);
  d.point=Math.max(0,Math.min(i,q.pts.length-1));d.adding=q.pts.length<3;refresh();
 }
 function insert(a,i){
  const d=get(),q=current();
  if(q.pts.length>=LIMITS.points){notify('Use at most 64 corners per layer.');return false}
  remember();q.pts=[...q.pts.slice(0,i),a,...q.pts.slice(i)];d.point=i;cursor=a;
  return true;
 }
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onwheel=e=>{
  e.preventDefault();view.zoom(e.deltaY<0?1.2:1/1.2,pixels(e));hover=null;redraw();
 };
 canvas.onpointerdown=e=>{
  if(drag)return;
  const d=get(),q=current(),p=pixels(e),local=view.local(p),a=pinned(local,e),dots=q.pts.map(project),i=cornerAt(p,dots);
  canvas.focus({preventScroll:true});
  function start(what,edited=false){
   drag={what,id:e.pointerId,p,local,pts:q.pts,pivot:d.art.pivot,edited};
   canvas.setPointerCapture(e.pointerId);changed();
  }
  if(e.button===2){if(mode()==='points'&&d.panel==='Layers'&&i>=0)remove(i);return}
  if(e.button===1||mode()==='pan'||d.panel==='Collision'||d.panel==='Designs'){start('pan');return}
  if(e.button!==0)return;
  if(pivot()){
   const edited=!equal(d.art.pivot,a);
   if(edited){remember();d.art.pivot=[...a,d.art.pivot[2]]}
   start('pivot',edited);return;
  }
  if(mode()==='move'){start('move');return}
  if(i>=0){
   if(d.adding&&i===0&&q.pts.length>=3){finish();return}
   d.point=i;start('point');return;
  }
  const edge=d.adding?-1:edgeAt(p,dots);
  if(d.adding||edge>=0){
   if(insert(a,d.adding?q.pts.length:edge+1))start('point',true);
   return;
  }
  const layer=order(d.art.layers).reverse().find(l=>{
   const u=path(l.pts,project);return ctx.isPointInPath(u,p[0]*canvas.width/w,p[1]*canvas.height/h);
  });
  if(layer){
   if(q!==layer){d.layer=d.art.layers.indexOf(layer);d.point=0;refresh()}
   start('move');
  }else notify('Click a face or edge. Use Draw polygon to add a layer.');
 };
 canvas.onpointermove=e=>{
  if(!drag){
   if(get().adding){hover=pinned(view.local(pixels(e)),e);redraw()}
   return;
  }
  if(drag.id!==e.pointerId)return;
  const d=get(),q=current(),p=pixels(e),a=view.local(p);
  if(drag.what==='pan'){view.pan(p[0]-drag.p[0],p[1]-drag.p[1]);drag.p=p;redraw();return}
  if(!drag.edited&&near(p,drag.p)<2)return;
  if(!drag.edited){
   const inc=e.shiftKey ? .01 : step();
   if(drag.what==='point'&&equal(q.pts[d.point],pinned(a,e)))return;
   if(drag.what==='move'&&a.every((v,i)=>Math.abs(v-drag.local[i])<inc/2))return;
   remember();drag.edited=true;
  }
  if(drag.what==='pivot')d.art.pivot=[...pinned(a,e),d.art.pivot[2]];
  if(drag.what==='point'){
   cursor=pinned(a,e);hover=cursor;
   if(equal(q.pts[d.point],cursor))return;
   q.pts=q.pts.map((v,i)=>i===d.point?cursor:v);
  }
  if(drag.what==='move'){
   const inc=e.shiftKey ? .01 : step();
   const [dx,dy]=a.map((v,i)=>Math.round((v-drag.local[i])/inc)*inc);
   if(drag.dx===dx&&drag.dy===dy)return;
   drag.dx=dx;drag.dy=dy;q.pts=translate(drag.pts,dx,dy);
  }
  changed();
 };
 canvas.onpointerleave=()=>{hover=null;if(!drag)redraw()};
 canvas.onlostpointercapture=()=>{if(!drag)return;drag=null;refresh()};
 canvas.onkeydown=e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||drag)return;
  const d=get(),q=current(),k=e.key,delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[k];
  if(!delta&&!['+','=','-','f','F','[',']','Enter','Delete','Backspace'].includes(k))return;
  e.preventDefault();hover=null;
  if(k==='f'||k==='F'){frame();return}
  if(['+','=','-'].includes(k)){view.zoom(k==='-'?1/1.2:1.2);redraw();return}
  if(d.panel==='Layers'&&q.pts.length&&(k==='['||k===']')){
   d.point=(d.point+(k===']'?1:-1)+q.pts.length)%q.pts.length;refresh();return;
  }
  if(d.panel==='Layers'&&(k==='Delete'||k==='Backspace')){remove(d.point);return}
  if(d.panel==='Layers'&&k==='Enter'&&d.adding){
   if((e.shiftKey||q.pts.length>=3&&equal(cursor,q.pts[0]))&&q.pts.length>=3){finish();return}
   if(!q.pts.some(p=>equal(p,cursor))&&insert(cursor,q.pts.length))refresh();
   return;
  }
  if(!delta)return;
  if(mode()==='pan'||d.panel==='Collision'||d.panel==='Designs'){
   view.pan(-delta[0]*24,delta[1]*24);redraw();return;
  }
  const [dx,dy]=delta.map(n=>n*(e.shiftKey ? .01 : step()));
  const move=([x,y])=>[round(inSheet(x+dx)),round(inSheet(y+dy))];
  if(!pivot()&&mode()==='points'&&d.adding){cursor=move(cursor);redraw();return}
  if(!e.repeat)remember();
  if(pivot())d.art.pivot=[...move(d.art.pivot),d.art.pivot[2]];
  else if(mode()==='move')q.pts=translate(q.pts,dx,dy);
  else q.pts=q.pts.map((p,i)=>i===d.point?move(p):p);
  changed();
 };
 return {paint,frame,zoom(factor){view.zoom(factor);redraw()},remove,stop(){drag=null;hover=null}};
}
