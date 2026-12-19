import * as T from 'three';
import {node,button,select,studio} from './AreaStudio.js';
import {fitOutline,cleanArt,decorMesh,validOutline,designs,layer,flower} from '../parts/polygonDecor.js';
import {PatchParts,xform} from './History.js';

const KEY='toybox.polygon.v1';
function shelf(){
 try{const list=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(list))return list.map(cleanArt)}catch{}
 return [];
}
export function polygonStudio(ed,part){
 const saved=shelf(),original=part.props.$art?.id;
 const linked=ed.store.parts.filter(p=>p.type===part.type&&original&&p.props.$art?.id===original);
 let art=cleanArt(part.props.$art),i=0,yaw=.55,drag=-1,show=true,mode='edit';
 const undo=[],redo=[];
 const {main,nav,note}=studio('Polygon Studio',()=>{
  if(!art.layers.every(q=>validOutline(q.pts)))throw Error('Each outline needs at least three corners and no crossings.');
  if(!art.name.trim())throw Error('Name your piece first.');
  const update=scope.value==='linked',copy=scope.value==='copy';
  art.id=copy||!art.id?crypto.randomUUID():art.id;
  const targets=update?linked:[part];
  const before=targets.map(p=>({id:p.id,patch:xform(p)}));
  const after=structuredClone(before);
  for(const item of after)item.patch.props.$art=structuredClone(art);
  ed.history.push(new PatchParts(before,after,'Design '+art.name));
  try{localStorage.setItem(KEY,JSON.stringify([art,...saved.filter(a=>a.id!==art.id)]))}catch{ed.ui.toast('Design saved in this level. Browser shelf is full.','info')}
  ed.ui.schedulePanel(true);
 });
 const dialog=main.closest('dialog');dialog.style.width='min(940px,96vw)';
 dialog.setAttribute('aria-label','Polygon Studio');
 const name=node('input');name.maxLength=40;name.setAttribute('aria-label','Design name');name.style.width='165px';
 name.oninput=()=>art.name=name.value;
 const choices=linked.length>1?[['copy','Independent copy'],['linked','Update all '+linked.length+' in this level']]:[['single','Save design'],['copy','Save as a copy']];
 const scope=select(choices,choices[0][0],()=>{});scope.setAttribute('aria-label','Save mode');
 const all=[...designs,...saved];
 const library=select([['','Load design…'],...all.map((a,k)=>[String(k),(k<designs.length?'Example · ':'Saved · ')+a.name])],'',v=>{
  if(v==='')return;
  remember();art=cleanArt(all[+v]);i=0;scope.value='copy';library.value='';render();
 });
 nav.append(name,library,scope,button('Undo',()=>restore(undo,redo)),button('Redo',()=>restore(redo,undo)));
 const file=node('input');file.type='file';file.accept='.json,application/json';
 file.onchange=async()=>{
  const f=file.files?.[0];file.value='';if(!f)return;
  try{
   if(f.size>524288)throw Error();
   const data=JSON.parse(await f.text());
   if(data.format!=='toybox-decor-1'||!Array.isArray(data.art?.layers)||!data.art.layers.length||data.art.layers.length>24||!data.art.layers.every(q=>validOutline(q?.pts)))throw Error();
   remember();art=cleanArt(data.art);art.id='';i=0;scope.value='copy';render();
  }catch{note.textContent='Choose a Toybox design with valid outlines (up to 512 KB).'}
 };
 nav.append(button('Import design',()=>file.click()),button('Export design',()=>{
  if(!art.layers.every(q=>validOutline(q.pts))){note.textContent='Finish all outlines before exporting.';return}
  const a=node('a');a.download=(art.name||'Design')+'.toybox.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'toybox-decor-1',art})],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }));
 const views=node('div'),grid=node('canvas'),preview=node('canvas'),tools=node('div'),detail=node('div'),body=node('div');
 grid.width=grid.height=640;
 grid.style.cssText=preview.style.cssText='width:min(100%,335px);aspect-ratio:1;touch-action:none;border-radius:15px;cursor:crosshair;flex:1 1 230px;min-width:0';
 preview.style.cursor='grab';views.style.justifyContent='center';
 views.append(grid,preview);
 main.append(views,node('p','Left • Drag a dot, click an edge to insert a dot or right-click to remove one. The grid is ¼ m. Right • Drag to turn the model.'),tools,detail,body);
 const renderer=new T.WebGLRenderer({canvas:preview,antialias:true});
 renderer.setSize(640,640,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.01,60),sun=new T.DirectionalLight(0xfff5e1,2);
 scene.background=new T.Color(0xd9ebfa);sun.position.set(-3,7,4);
 scene.add(sun,new T.HemisphereLight(0xffffff,0xc5cef1,1.7),new T.GridHelper(12,24,0x7b99bd,0xb4cce4));
 let model;
 function release(obj){obj?.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}
 dialog.addEventListener('close',()=>{release(scene);renderer.dispose();renderer.forceContextLoss()},{once:true});
 const cur=()=>art.layers[i],ctx=grid.getContext('2d');
 function remember(){undo.push(structuredClone(art));if(undo.length>60)undo.shift();redo.length=0}
 function restore(a,b){if(!a.length)return;b.push(art);art=a.pop();i=Math.min(i,art.layers.length-1);render()}
 function cameraPose(){
  const sphere=new T.Box3().setFromObject(model).getBoundingSphere(new T.Sphere());
  const at=sphere.center;
  camera.zoom=2.65/Math.max(.25,sphere.radius);
  camera.updateProjectionMatrix();
  camera.position.set(18*Math.sin(yaw),6,18*Math.cos(yaw)).add(at);camera.lookAt(at);renderer.render(scene,camera);
 }
 preview.onpointerdown=e=>{preview.setPointerCapture(e.pointerId)};
 preview.onpointermove=e=>{if(preview.hasPointerCapture(e.pointerId)){yaw+=e.movementX*.015;cameraPose()}};
 function draw(){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,640,640);
  for(let n=0;n<=20;n++){
   ctx.fillStyle=n===10?'#9eb6d8':'#e4ecf7';ctx.fillRect(n*32,0,2,640);
   ctx.fillStyle=n===18?'#6486bb':'#e4ecf7';ctx.fillRect(0,n*32,640,2);
  }
  for(const q of [...art.layers].sort((a,b)=>a.z-b.z)){
   ctx.beginPath();for(const [x,y] of q.pts)ctx.lineTo(320+x*128,576-y*128);
   ctx.closePath();ctx.fillStyle=q.color;ctx.globalAlpha=q===cur()?1:.58;ctx.fill();ctx.globalAlpha=1;
  }
  const q=cur();ctx.beginPath();for(const [x,y] of q.pts)ctx.lineTo(320+x*128,576-y*128);
  ctx.closePath();ctx.strokeStyle=validOutline(q.pts)?'#243e69':'#c64454';ctx.lineWidth=4;ctx.stroke();
  for(const [x,y] of q.pts){ctx.beginPath();ctx.arc(320+x*128,576-y*128,8,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.stroke()}
  if(model){scene.remove(model);release(model)}
  model=decorMesh(art);scene.add(model);
  const h=art.hit;
  if(show&&h.kind!=='none'){
   const g=h.kind==='box'?new T.BoxGeometry(h.w,h.h,h.d):new T.CylinderGeometry(h.w/2,h.w/2,h.h,16);
   const wire=new T.LineSegments(new T.EdgesGeometry(g),new T.LineBasicMaterial({color:0x203caa,depthTest:false}));
   g.dispose();wire.position.set(h.x,h.y+h.h/2,h.z);wire.renderOrder=4;model.add(wire);
  }
  cameraPose();
  note.textContent=validOutline(q.pts)?'Each piece stores its own artwork. The design shelf stays in this browser.':'Draw at least three corners. Avoid crossing lines.';
 }
 const point=e=>{const r=grid.getBoundingClientRect();return [(e.clientX-r.left)*5/r.width-2.5,4.5-(e.clientY-r.top)*5/r.height]};
 const snap=([x,y],e)=>[Math.max(-2.4,Math.min(2.4,x)),Math.max(-.4,Math.min(4.4,y))].map(v=>e.shiftKey?+v.toFixed(2):Math.round(v*8)/8);
 grid.oncontextmenu=e=>e.preventDefault();
 grid.onpointerdown=e=>{
  const p=cur().pts,a=point(e),at=p.findIndex(([x,y])=>Math.hypot(a[0]-x,a[1]-y)<.1);
  if(e.button===2){if(at>=0){remember();p.splice(at,1);draw()}return}
  if(at>=0){remember();drag=at}
  else{
   if(p.length>=64)return;
   let idx=p.length;
   if(mode==='edit'&&p.length>=3){
    let best=.14;
    p.forEach(([x,y],j)=>{const b=p[(j+1)%p.length],u=b[0]-x,v=b[1]-y,t=Math.max(0,Math.min(1,((a[0]-x)*u+(a[1]-y)*v)/(u*u+v*v||1))),d=Math.hypot(x+t*u-a[0],y+t*v-a[1]);if(d<best){best=d;idx=j+1}});
    if(best===.14){note.textContent='Click closer to an edge, or choose Draw polygon for a new outline.';return}
   }
   remember();p.splice(idx,0,snap(a,e));drag=idx;
  }
  grid.setPointerCapture(e.pointerId);draw();
 };
 grid.onpointermove=e=>{if(drag>=0&&grid.hasPointerCapture(e.pointerId)){cur().pts[drag]=snap(point(e),e);draw()}};
 grid.onlostpointercapture=()=>drag=-1;
 function num(label,v,set,min=-4,max=4){
  const box=node('input');box.type='number';box.min=min;box.max=max;box.step=.05;box.value=v;box.style.width='73px';box.setAttribute('aria-label',label);
  box.onchange=()=>{remember();box.value=Math.min(max,Math.max(min,+box.value||0));set(+box.value);draw()};
  return [node('small',label),box];
 }
 function render(){
  mode='edit';name.value=art.name;
  const q=cur(),h=art.hit;
  function add(value){
   if(art.layers.length>=24){note.textContent='Up to 24 layers per piece.';return}
   remember();i=art.layers.push(value)-1;render();
  }
  const next=()=>Math.min(4,+(q.z+q.depth/2+.18).toFixed(2));
  tools.replaceChildren(select(art.layers.map((l,n)=>[String(n),'Layer '+(n+1)+' · '+l.color]),String(i),v=>{i=+v;render()}),
   button('Draw polygon',()=>{add(layer([],'#ed7460',next()));mode='draw'}),
   button('Star',()=>add(layer(flower(0,2,1), '#ffc755',next()))),
   button('Square',()=>add(layer([[-1,0],[1,0],[1,2],[-1,2]],'#5b99dc',next()))),
   button('Duplicate',()=>add({...structuredClone(q),z:next()})),
   button('Delete layer',()=>{if(art.layers.length===1)return;remember();art.layers.splice(i,1);i=Math.max(0,i-1);render()},'remove'));
  if(!q.pts.length)mode='draw';
  const color=node('input');color.type='color';color.value=q.color;color.style.cssText='width:62px;height:37px;padding:3px';color.setAttribute('aria-label','Layer colour');
  color.onfocus=()=>remember();color.oninput=()=>{q.color=color.value;draw()};
  detail.replaceChildren(color,...num('Depth',q.depth,v=>q.depth=v,.04,6),...num('Front / back',q.z,v=>q.z=v),
   button('Mirror',()=>{remember();q.pts=q.pts.map(([x,y])=>[-x,y]);draw()}),button('Finish outline',()=>{if(validOutline(q.pts)){mode='edit';render()}}));
  body.replaceChildren(node('h3','Collision'),select([['none','Pass through'],['box','Box'],['cylinder','Cylinder']],h.kind,v=>{remember();h.kind=v;render()}));
  if(h.kind!=='none'){
   for(const [k,label]of Object.entries({w:h.kind==='box'?'Width':'Diameter',h:'Height',...(h.kind==='box'?{d:'Depth'}:{}),x:'X',y:'Y',z:'Z'})){
    const size='whd'.includes(k);body.append(...num(label,h[k],v=>h[k]=v,size ? .1 : -5,size?12:5));
   }
   body.append(button('Fit to drawing',()=>{remember();fitOutline(art);render()}));
   body.append(button(show?'Hide outline':'Show outline',()=>{show=!show;render()}));
  }
  draw();
 }
 render();
}
