
import * as T from 'three';
import {partYaw} from '../core/math.js';
import {decorProxy,drawingBounds,layerGeometry,layerMesh,validOutline} from '../parts/polygonDecor.js';
import {displayColour} from './PolygonThumbnail.js';

const sizeOf=(v,scale)=>v.map((n,i)=>n*scale[i]);
const fmt=n=>+n.toFixed(n<.1?4:2);
export const metres=v=>v.map(fmt).join(' × ')+' m';

// Follow Collider.updateTransform, including the legacy ROUND cylinder on
// unequal X/Z scales. The oval uses the very same polygon vertices as play.
export function proxyOutline(art,scale){
 const proxy=decorProxy(art);
 if(!proxy)return null;
 const [x,y,z]=sizeOf(proxy.offset,scale),[sx,sy,sz]=scale;
 const height=proxy.h*sy;
 let ring;
 if(proxy.shape==='box'){
  const a=proxy.half[0]*sx,b=proxy.half[1]*sz;
  ring=[[-a,-b],[-a,b],[a,b],[a,-b]];
 }else if(proxy.shape==='poly')ring=proxy.poly.map(([u,v])=>[u*sx,v*sz]);
 else{
  const r=Math.max(.001,proxy.radius*Math.max(sx,sz));
  ring=Array.from({length:48},(_,i)=>[r*Math.cos(i*Math.PI/24),r*Math.sin(i*Math.PI/24)]);
 }
 const width=2*Math.max(...ring.map(p=>p[0])),depth=2*Math.max(...ring.map(p=>p[1]));
 return {size:[width,height,depth],bottom:ring.map(([u,v])=>[x+u,y,z+v]),top:ring.map(([u,v])=>[x+u,y+height,z+v])};
}

export function pivotMark(ctx,[x,y]){
 ctx.save();ctx.translate(x,y);
 ctx.beginPath();ctx.arc(0,0,8,0,2*Math.PI);
 ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=2;ctx.strokeStyle='#a22755';ctx.stroke();
 ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(12,0);ctx.moveTo(0,-12);ctx.lineTo(0,12);ctx.stroke();
 ctx.restore();
}
function release(mesh){
 mesh.geometry.dispose();mesh.material.dispose();mesh.removeFromParent();
}
function scaleBar(span){
 const unit=10**Math.floor(Math.log10(span));
 return unit*(span/unit>=5?5:span/unit>=2?2:1);
}

// Continuous orbit changes just the camera. Point moves replace a single
// layer. Colour, depth offset, pivot and collision edits need no retriangulation.
export function modelPreview(canvas,overlay,part,schedule){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
 const ctx=overlay.getContext('2d'),camera=new T.OrthographicCamera(),scene=new T.Scene();
 const sun=new T.DirectionalLight(0xffeccf,2.25),rim=new T.DirectionalLight(0xd0f0ff,1.5);
 sun.position.set(-3,7,5);rim.position.set(4,2,-3);
 const model=new T.Group(),grid=new T.GridHelper(40,40,0x83a6ba,0x9bb7c9);
 grid.material.transparent=true;grid.material.opacity=.4;
 // A soft contact shadow keeps the model grounded in the preview. The
 // floor sits below the design even when the pivot is at the top.
 const ink=document.createElement('canvas');ink.width=ink.height=96;
 const brush=ink.getContext('2d'),fade=brush.createRadialGradient(48,48,0,48,48,48);
 fade.addColorStop(0,'#22355755');fade.addColorStop(.58,'#283a6621');fade.addColorStop(1,'#283a6600');
 brush.fillStyle=fade;brush.fillRect(0,0,96,96);
 const shadow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({map:new T.CanvasTexture(ink),transparent:true,depthWrite:false}));
 scene.add(shadow);
 scene.add(model,sun,rim,new T.HemisphereLight(0xffffff,0xb2c0df,1.72),grid);
 const placed=partYaw(part),look=part.props?.$look;
 const records=new Map();
 let yaw=placed+.46,pitch=.29,zoom=1,grab;
 const gl=renderer.getContext();
 let fence=null,last=null;
 function restored(){fence=last=null;schedule()}
 canvas.addEventListener('webglcontextrestored',restored);
 function update(art,atScale,turn){
  const facing=Math.cos(yaw-turn)>=0?1:-1;
  const alive=new Set(art.layers);
  for(const [q,rec] of records)if(!alive.has(q)){release(rec.mesh);records.delete(q)}
  for(const [i,q] of art.layers.entries()){
   let rec=records.get(q);
   if(!rec||rec.pts!==q.pts||rec.depth!==q.depth||rec.finish!==q.finish){
    if(!validOutline(q.pts)){
     if(rec){release(rec.mesh);records.delete(q)}
     continue;
    }
    if(rec&&rec.finish===q.finish){
     // Keep the material and its compiled program through a point drag.
     rec.mesh.geometry.dispose();rec.mesh.geometry=layerGeometry(q);
     rec.pts=q.pts;rec.depth=q.depth;
    }else{
     if(rec)release(rec.mesh);
     const mesh=layerMesh(q,i);model.add(mesh);
     records.set(q,rec={mesh,pts:q.pts,depth:q.depth,finish:q.finish});
    }
   }
   const {mesh}=rec,m=mesh.material;
   // Draw opaque faces nearest first. Deep stacks otherwise shade many
   // hidden faces per pixel on software and integrated graphics.
   mesh.renderOrder=-(facing*q.z+q.depth/2);
   m.polygonOffsetUnits=-i;m.color.set(displayColour(q,atScale?look:null));
   if(q.finish==='glow'||q.finish==='alloy')m.emissive.copy(m.color);
   const [px,py,pz]=art.pivot;
   mesh.position.set(-px,-py,q.z-q.depth/2-pz);
  }
 }
 function draw(art,{atScale=true,show=true,pivot=false}={}){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(2,window.devicePixelRatio||1),rw=Math.round(w*dpr),rh=Math.round(h*dpr);
  // A changed selection, cursor or name leaves the model untouched. During a
  // fast drag submit only the newest pose once the GPU finishes the last one.
  // Never block the drawing grid on a software renderer or a busy GPU.
  const key=[w,h,rw,rh,yaw,pitch,zoom,atScale,show,pivot,...art.pivot,...Object.values(art.hit)];
  for(const q of art.layers)key.push(q.pts,q.color,q.z,q.depth,q.finish);
  if((last&&last.length===key.length&&key.every((v,i)=>v===last[i]))||gl.isContextLost())return;
  if(fence){
   if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){schedule();return}
   gl.deleteSync(fence);fence=null;
  }
  if(canvas.width!==rw||canvas.height!==rh)renderer.setSize(rw,rh,false);
  if(overlay.width!==rw||overlay.height!==rh){overlay.width=rw;overlay.height=rh}
  ctx.setTransform(rw/w,0,0,rh/h,0,0);ctx.clearRect(0,0,w,h);
  const scale=(atScale&&part.scale)||[1,1,1],turn=atScale?placed:0;
  model.scale.set(...scale);model.rotation.y=turn;
  update(art,atScale,turn);
  const wire=show?proxyOutline(art,scale):null;
  const bounds=drawingBounds(art),corners=[];
  if(bounds){
   const {min,max}=bounds;
   for(const x of [min[0],max[0]])for(const y of [min[1],max[1]])for(const z of [min[2],max[2]]){
    corners.push(sizeOf([x,y,z].map((n,i)=>n-art.pivot[i]),scale));
   }
  }
  if(wire)corners.push(...wire.top,...wire.bottom);
  if(pivot||!corners.length)corners.push([0,0,0]);

  // Fit the projected bounds, with a fresh depth range even for a toothpick
  // scaled to a skyscraper. Keep the aspect ratio of the actual pane.
  const dir=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  camera.position.copy(dir);camera.lookAt(0,0,0);
  const inv=camera.quaternion.clone().invert();
  const world=v=>new T.Vector3(...v).applyQuaternion(model.quaternion);
  const box=new T.Box3().setFromPoints(corners.map(v=>world(v).applyQuaternion(inv)));
  const centre=box.getCenter(new T.Vector3()).applyQuaternion(camera.quaternion),size=box.getSize(new T.Vector3());
  const half=Math.max(.05,size.y/2,size.x*h/(2*w))*1.22/zoom,dist=Math.max(5,half*4+size.z);
  camera.position.copy(centre).addScaledVector(dir,dist);
  Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half,near:.01,far:dist*3});
  camera.updateProjectionMatrix();
  const step=scaleBar(half*.85);
  grid.scale.setScalar(step);
  const floor=bounds?(bounds.base[1]-art.pivot[1])*scale[1]:0;
  grid.position.set(Math.round(centre.x/step)*step,floor-.002,Math.round(centre.z/step)*step);
  shadow.visible=!!bounds&&pitch>=0;
  if(shadow.visible){
   shadow.position.copy(world(sizeOf(bounds.base.map((n,i)=>n-art.pivot[i]),scale)));
   shadow.position.y-=.001;shadow.rotation.y=turn;
   shadow.scale.set(Math.max(.1,bounds.size[0]*scale[0]*1.25),1,Math.max(step,bounds.size[2]*scale[2]*1.4));
  }
  renderer.render(scene,camera);
  fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);last=key;

  const pixel=v=>{const p=world(v).project(camera);return [(p.x+1)*w/2,(1-p.y)*h/2]};
  if(wire){
   const disabled=atScale&&(look?.passage||part.props?.$hidden);
   const bottom=wire.bottom.map(pixel),top=wire.top.map(pixel);
   ctx.save();ctx.strokeStyle=disabled?'#674a65':'#3b389e';ctx.fillStyle=disabled?'#6c476418':'#6854e622';
   ctx.lineWidth=1.6;ctx.lineJoin='round';
   const loop=points=>{ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.closePath();ctx.stroke()};
   ctx.setLineDash([4,3]);loop(bottom);
   if(!disabled)ctx.setLineDash([]);
   loop(top);ctx.fill();
   ctx.beginPath();
   for(let i=0;i<bottom.length;i+=bottom.length===4?1:6){
    ctx.moveTo(...bottom[i]);ctx.lineTo(...top[i]);
   }
   ctx.stroke();ctx.restore();
  }
  if(pivot)pivotMark(ctx,pixel([0,0,0]));
  const metres=scaleBar(.24*w*(2*half/h)),bar=metres*h/(2*half);
  ctx.fillStyle=ctx.strokeStyle='#304c71';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(12,h-16);ctx.lineTo(12,h-10);ctx.lineTo(12+bar,h-10);ctx.lineTo(12+bar,h-16);ctx.stroke();
  ctx.font='bold 12px system-ui';ctx.fillText(+metres.toPrecision(3)+' m',18+bar,h-9);
 }
 function angle(x,y,factor=1){
  yaw+=x;pitch=T.MathUtils.clamp(pitch+y,-1.569,1.569);zoom=T.MathUtils.clamp(zoom*factor,.4,8);schedule();
 }
 function view(name,atScale){
  yaw=atScale?placed:0;pitch=0;zoom=1;
  if(name==='Side')yaw+=Math.PI/2;
  if(name==='Top')pitch=1.569;
  if(name==='Orbit'){yaw+=.46;pitch=.29}
  if(name==='Level'){yaw=.46;pitch=.29}
  schedule();
 }
 canvas.onpointerdown=e=>{
  if(e.button)return;
  canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);grab=[e.clientX,e.clientY];
 };
 canvas.onpointermove=e=>{
  if(!grab||!canvas.hasPointerCapture(e.pointerId))return;
  angle((grab[0]-e.clientX)*.012,(e.clientY-grab[1])*.012);grab=[e.clientX,e.clientY];
 };
 canvas.onlostpointercapture=()=>grab=null;
 canvas.onwheel=e=>{e.preventDefault();angle(0,0,e.deltaY<0?1.12:1/1.12)};
 canvas.onkeydown=e=>{
  const a={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,.12],ArrowDown:[0,-.12],'+':[0,0,1.12],'=':[0,0,1.12],'-':[0,0,1/1.12]}[e.key];
  if(a){e.preventDefault();angle(...a)}
 };
 return {draw,view,dispose(){
  canvas.removeEventListener('webglcontextrestored',restored);
  if(fence)gl.deleteSync(fence);
  for(const {mesh} of records.values())release(mesh);
  records.clear();release(grid);shadow.material.map.dispose();release(shadow);renderer.dispose();renderer.forceContextLoss();
 }};
}
