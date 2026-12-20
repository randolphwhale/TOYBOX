
import {node,button,select,studio} from './AreaStudio.js';
import {FINISHES,LIMITS,cleanArt,designId,drawingBounds,fitOutline,flower,layer,outlineIssue,readArtwork} from '../parts/polygonDecor.js';
import {designEdit,levelDrawings,readShelf,sameDesign,saveChoices,saveShelf} from './PolygonLibrary.js';
import {designGallery} from './PolygonGallery.js';
import {outlineCanvas,translate} from './PolygonCanvas.js';
import {metres,modelPreview,proxyOutline} from './PolygonPreview.js';
import {watchStudio} from '../core/studioBackdrop.js';
import {polygonStyle} from './PolygonStyle.js';

const box=(cls,...children)=>{const el=node('div',null,cls);el.append(...children);return el};
const row=(...items)=>box('ps-row',...items);
const line=()=>node('hr',null,'ps-sep');
const title=s=>node('h3',s,'ps-section');
const named=(el,label)=>{el.setAttribute('aria-label',label);return el};
const field=(label,input)=>{const el=node('label');el.append(node('span',label),input);return el};
const choice=(label,options,run)=>named(select(options,'',run),label);
const options=(s,items,value)=>{
 const key=JSON.stringify(items);
 if(s.dataset.items!==key){s.replaceChildren(...items.map(([v,text])=>new Option(text,v)));s.dataset.items=key}
 s.value=String(value);
};
const colours=['#253752','#674263','#a6573d','#da554c','#f48555','#ffba36','#ffe78c','#f9f1db','#ccddec','#ffffff',
 '#315f69','#359567','#9bcb56','#61d7b5','#3fb5d3','#347cc4','#4c50a5','#9457ac','#e474aa','#ffa8bb'];
const format=n=>+n.toFixed(5);
function describe(el,value){if(el.textContent!==value)el.textContent=value}

// Point lists are replaced on edit. Recheck only changed outlines while dragging.
const errors=new WeakMap();
function layerError(q){
 if(!errors.has(q.pts))errors.set(q.pts,outlineIssue(q.pts));
 return errors.get(q.pts);
}
function issues(art){
 if(!art.name.trim())return 'Name your design before saving.';
 for(const [i,q] of art.layers.entries()){
  const error=layerError(q);
  if(error)return 'Layer '+(i+1)+' · '+error;
 }
 return '';
}

export function polygonStudio(ed,part){
 const level=ed.store.level,saved=readShelf(),groups=levelDrawings(level);
 const initial=readArtwork(part.props?.$art),original=initial.art.id;
 const stale=original&&saved.items.some(a=>a.id===original&&!sameDesign(a,initial.art));
 let state={
  art:initial.art,layer:0,point:0,panel:'Layers',tool:'points',adding:false,
  scope:stale?'copy':saveChoices(initial.art,part,groups)[0][0],
  recovered:initial.issue,remove:new Set()
 };
 const get=()=>state,cur=()=>state.art.layers[state.layer],hit=()=>state.art.hit;
 let atScale=true,show=true,raf=0,dirty=0,editing=null;
 const undo=[],redo=[];

 const {main,nav,note}=studio('Polygon Studio',()=>{
  if(ed.store.level!==level||ed.store.get(part.id)!==part)throw Error('Reopen this drawing from its placement.');
  const {art,command}=designEdit(level,part,state.art,state.scope);
  ed.history.push(command);
  try{saveShelf(art,state.remove)}
  catch{ed.ui.toast('Saved inside the level. Browser shelf unavailable or full.','info')}
  ed.ui.schedulePanel(true);
 });
 const dialog=main.closest('dialog'),header=dialog.querySelector('header'),footer=dialog.querySelector('footer');
 dialog.classList.add('tbPolygon');dialog.append(node('style',polygonStyle));
 main.className='ps-work';note.setAttribute('role','status');
 const name=named(node('input'),'Design name');name.maxLength=40;
 const back=button('Undo',()=>restore(undo,redo)),forward=button('Redo',()=>restore(redo,undo));
 const designName=field('Name',name);designName.className='ps-name';
 const cancel=header.lastChild;
 for(const item of [designName,button('New drawing',()=>load(null,false,true)),back,forward])header.insertBefore(item,cancel);
 const scope=choice('Save mode',[],v=>{state.scope=v;refresh()});
 footer.insertBefore(scope,footer.lastChild);
 function notify(text,error=true){describe(note,text);note.classList.toggle('ps-error',error)}
 // Pan, zoom and cursor motion on the drawing need no WebGL update.
 const SHEET=1,MODEL=2;
 function redraw(views=SHEET|MODEL){
  dirty|=views;
  if(!raf&&dialog.open)raf=requestAnimationFrame(()=>{
   raf=0;if(!dialog.open)return;
   const pending=dirty;dirty=0;
   if(pending&SHEET)outline.paint();
   if(pending&MODEL)model.draw(state.art,{atScale,show,pivot:state.panel==='Pivot'});
  });
 }
 function remember(){
  undo.push(structuredClone(state));if(undo.length>60)undo.shift();redo.length=0;editing=null;
  back.disabled=false;forward.disabled=true;
 }
 function edit(change,frame=false){remember();change(state);if(frame)outline.frame();refresh()}
 function restore(from,to){
  if(!from.length)return;
  to.push(state);state=from.pop();editing=null;outline.stop();
  name.value=state.art.name;layerName.value=cur().name||'';
  outline.frame();refresh();
 }
 function grouped(input,set){
  input.oninput=()=>{
   if(input!==editing){remember();editing=input}
   set(input.value);changed();
  };
  input.onblur=()=>{editing=null;if(input!==name)refresh()};
 }
 grouped(name,v=>state.art.name=v);
 dialog.addEventListener('keydown',e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  if(e.code==='KeyZ'||e.code==='KeyY'){
   e.preventDefault();
   if(e.code==='KeyY'||e.shiftKey)restore(redo,undo);else restore(undo,redo);
  }
 });
 const fields=[];
 function numeric(label,read,set,limits,caption=label){
  const input=named(node('input'),label),[lo,hi]=limits;
  input.type='number';input.min=lo;input.max=hi;input.step='any';input.title=lo+' to '+hi+' m';
  const reset=()=>{
   const n=read(),value=n==null?'':String(format(n));
   if(input.disabled!==(n==null))input.disabled=n==null;
   if(input.value!==value)input.value=value;
  };
  fields.push(()=>{if(input!==document.activeElement)reset()});
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  input.onchange=()=>{
   const n=input.valueAsNumber;
   if(!Number.isFinite(n)||n<lo||n>hi){reset();notify(label+' needs a number from '+lo+' to '+hi+' m.');return}
   if(n!==read())edit(()=>set(n),state.panel==='Collision');
   reset();
  };
  return field(caption,input);
 }
 function check(label,run){
  const el=node('label',null,'ps-check'),input=named(node('input'),label);
  input.type='checkbox';input.onchange=()=>run(input.checked);
  el.append(input,node('span',label));return {el,input};
 }

 // The grid always works in authored metres. The model can show the current
 // placement or the reusable asset, without writing placement overrides back.
 const grid=named(node('canvas'),'Drawing grid'),preview=named(node('canvas'),'3D preview'),overlay=node('canvas');
 grid.tabIndex=preview.tabIndex=0;overlay.setAttribute('aria-hidden','true');
 const layerTools=[['points','Edit points'],['move','Move layer'],['pan','Pan grid']];
 const tools=choice('Grid tool',layerTools,v=>{state.tool=v;refresh()});
 const snap=choice('Snap spacing',[['.5','½ m'],['.25','¼ m'],['.125','⅛ m'],['.05','5 cm'],['.01','1 cm']],()=>grid.focus());
 snap.value='.125';
 const help=node('small');help.id='tb-polygon-help';grid.setAttribute('aria-describedby',help.id);
 const fit=button('Fit',()=>outline.frame()),all=button('All',()=>outline.frame(true));
 fit.title='Frame the drawing (F)';all.title='Show the whole 16 m sheet';
 const out=named(button('−',()=>outline.zoom(.8),'ps-zoom'),'Zoom out'),into=named(button('+',()=>outline.zoom(1.25),'ps-zoom'),'Zoom in');
 const drawing=node('article',null,'ps-view');
 drawing.append(box('ps-title',node('h3','Drawing'),fit,all,out,into),box('ps-canvas',grid),box('ps-detail',row(tools,snap),help));
 const scene=node('article',null,'ps-view'),dimensions=node('strong'),hint=node('small');
 hint.id='tb-polygon-orbit';preview.setAttribute('aria-describedby',hint.id);
 const scale=button('At scale',()=>{atScale=!atScale;model.view('Orbit',atScale);view.value='Orbit';refresh()});
 scale.title='Switch between this placement and the original drawing';
 const view=choice('View model from',['Orbit','Front','Side','Top','Level'].map(s=>[s,s]),v=>model.view(v,atScale));
 view.value='Orbit';
 const wire=button('Hide outline',()=>{show=!show;outline.frame();refresh()});
 scene.append(box('ps-title',node('h3','3D'),scale,view),box('ps-canvas ps-scene',preview,overlay),
  box('ps-detail',box('ps-meta',dimensions),hint));
 const aside=node('aside'),scroll=named(box('ps-scroll'),'Studio controls'),warning=node('p',null,'ps-warning');
 scroll.tabIndex=0;scroll.setAttribute('role','region');
 nav.className='ps-tabs';aside.append(nav,scroll);scroll.append(warning);
 main.append(drawing,scene,aside);
 const outline=outlineCanvas(grid,{get,step:()=>+snap.value,remember,changed,refresh,finish,notify,redraw:()=>redraw(SHEET),wireVisible:()=>show});
 const model=modelPreview(preview,overlay,part,()=>redraw(MODEL));
 const tabs={},panels={};
 for(const key of ['Layers','Pivot','Collision','Designs']){
  tabs[key]=button(key,()=>{
   state.panel=key;state.tool='points';scroll.scrollTop=0;
   if(key==='Pivot'||key==='Collision')outline.frame();
   refresh();
  });
  nav.append(tabs[key]);panels[key]=box('ps-panel');
 }
 // Keep collision last for older workshop controls.
 scroll.append(panels.Layers,panels.Pivot,panels.Designs,panels.Collision);
 function load(art,linked=false,fresh=false){
  edit(d=>{
   d.art=fresh?{...cleanArt(),name:'New design',layers:[layer([])]}:structuredClone(art);
   d.art.id=linked?art.id:original;
   d.scope=linked?(saveChoices(d.art,part,groups).some(([mode])=>mode==='linked')?'linked':'single'):'copy';
   if(linked)d.remove.delete(art.id);
   d.layer=d.point=0;d.adding=fresh;d.panel='Layers';d.tool='points';d.recovered='';
   scroll.scrollTop=0;show=true;
  },true);
  grid.focus({preventScroll:true});
 }
 const gallery=designGallery({panel:panels.Designs,get,saved,groups,load,edit,notify});

 // Layer order breaks ties on coplanar faces. Depth and front / back position
 // remain geometric properties, so changing the order never shifts the proxy.
 function add(q){
  if(state.art.layers.length>=LIMITS.layers){notify('Up to 24 layers per design.');return}
  const front=drawingBounds(state.art)?.max[2]??-.17;
  q.z=Math.min(4,format(front+q.depth/2+.02));
  edit(d=>{d.layer=d.art.layers.push(q)-1;d.point=0;d.adding=!q.pts.length;d.tool='points'},true);
  if(!q.pts.length)grid.focus({preventScroll:true});
 }
 function finish(){
  const error=outlineIssue(cur().pts);
  if(error){notify('Layer '+(state.layer+1)+' · '+error);return}
  state.adding=false;state.tool='points';refresh();
 }
 const layerPick=choice('Layer',[],v=>{
  state.layer=+v;state.point=0;state.adding=cur().pts.length<3;state.tool='points';refresh();
 });
 const draw=button('Draw polygon',()=>add(layer([],'#ed7460')),'selected');
 const capacity=node('small','All 24 layers are in use. Remove a layer before adding another.','ps-warning');
 const star=button('Star',()=>add(layer(flower(0,2,1),'#ffbc39')));
 const square=button('Square',()=>add(layer([[-1,0],[1,0],[1,2],[-1,2]],'#559add')));
 const duplicate=button('Duplicate',()=>add(structuredClone(cur())));
 const drop=button('Delete layer',()=>edit(d=>{
  d.art.layers.splice(d.layer,1);d.layer=Math.max(0,d.layer-1);d.point=0;d.adding=cur().pts.length<3;
 }),'remove');
 const finishButton=button('Finish outline',finish,'selected');
 const colour=named(node('input'),'Layer colour');colour.type='color';
 grouped(colour,v=>cur().color=v);
 const finishPick=choice('Material finish',Object.entries(FINISHES).map(([id,f])=>[id,f.label]),v=>edit(()=>{cur().finish=v}));
 function chip(c){
  const b=named(button('',()=>{if(cur().color!==c)edit(()=>cur().color=c)}),'Paint '+c);
  b.title=c;b.style.background=c;b.dataset.colour=c;return b;
 }
 const palette=box('ps-swatches',...colours.map(chip)),used=box('ps-swatches');
 const z=numeric('Front / back',()=>cur().z,v=>cur().z=v,LIMITS.z,'Front / back (m)');
 const thickness=numeric('Depth',()=>cur().depth,v=>cur().depth=v,LIMITS.depth,'Depth (m)');
 const mirror=button('Mirror',()=>edit(()=>{cur().pts=cur().pts.map(([x,y])=>[-x,y])},true));
 const point=choice('Selected point',[],v=>{state.point=+v;changed()});
 const coords=['X','Y'].map((key,i)=>numeric('Point '+key,()=>cur().pts[state.point]?.[i],v=>{
  cur().pts=cur().pts.map((p,n)=>n===state.point?p.map((a,k)=>i===k?v:a):p);
 },LIMITS.xy,key+' (m)'));
 const removePoint=button('Remove point',()=>outline.remove(state.point),'remove');
 const layerName=named(node('input'),'Layer name');layerName.maxLength=32;layerName.placeholder='Optional name';
 grouped(layerName,v=>cur().name=v);
 function reorder(dir){
  edit(d=>{
   const q=d.art.layers.splice(d.layer,1)[0];
   d.layer+=dir;d.art.layers.splice(d.layer,0,q);
  });
 }
 const lower=button('Earlier',()=>reorder(-1)),higher=button('Later',()=>reorder(1));
 function transform(deg,ratio){
  const q=cur();if(!q.pts.length)return;
  const {base:[x,y],size:[,h]}=drawingBounds({layers:[q]});
  const cy=y+h/2,c=ratio*Math.cos(deg*Math.PI/180),s=ratio*Math.sin(deg*Math.PI/180);
  const pts=q.pts.map(([u,v])=>[format(x+c*(u-x)-s*(v-cy)),format(cy+s*(u-x)+c*(v-cy))]);
  const bounds=drawingBounds({layers:[{...q,pts}]});
  if(bounds.size[0]>16||bounds.size[1]>16){notify('This layer would be larger than the sheet.');return}
  const shifted=translate(pts,0,0);
  if(!outlineIssue(q.pts)&&outlineIssue(shifted)){notify('This change would collapse an edge.');return}
  edit(()=>q.pts=shifted,true);
 }
 const extra=node('details');
 extra.append(node('summary','Arrange & name layer'),field('Layer name',layerName),
  row(button('Turn −15°',()=>transform(-15,1)),button('Turn +15°',()=>transform(15,1))),
  row(button('Shrink 10%',()=>transform(0,.9)),button('Grow 10%',()=>transform(0,1.1))),
  row(lower,higher),node('small','Later layers win ties on flat faces. Front / back moves a layer in space.'),
  title('Colours in this design'),used);
 const shortcuts=node('details');
 shortcuts.append(node('summary','Drawing shortcuts'),node('small','Drag a corner or a face. Click an edge to insert a point. Right-click a point to remove it. Use Shift for 1 cm steps. Middle-drag to pan and scroll to zoom.'),
  node('small','On the grid, [ and ] pick corners. Arrows move the point or drawing cursor. Enter adds a point and Shift+Enter finishes. Delete removes the point. F fits the drawing. + and − zoom.'));
 panels.Layers.append(layerPick,row(draw,star,square),finishButton,capacity,line(),
  row(field('Colour',colour),field('Finish',finishPick)),palette,row(thickness,z),
  row(duplicate,mirror,drop),line(),row(point,removePoint),row(...coords),extra,shortcuts);

 // Hitboxes stay in drawing coordinates as the pivot changes, so a proxy
 // follows the artwork in the level without another Fit operation.
 const pivotFields=['X','Y','Z'].map((key,i)=>numeric('Pivot '+key,()=>state.art.pivot[i],v=>state.art.pivot[i]=v,LIMITS.xy,key+' (m)'));
 function pivotAt(t){
  const bounds=drawingBounds(state.art);if(!bounds&&t!==null){notify('Draw a layer first.');return}
  edit(d=>{
   d.art.pivot=t===null?[0,0,0]:bounds.base.map((v,i)=>i===1?v+bounds.size[1]*t:v);
  },true);
 }
 panels.Pivot.append(title('Rotation & placement'),node('p','Drag the pink cross to set the anchor, or enter coordinates. Use Z for front and back.'),
  row(...pivotFields),row(button('Base',()=>pivotAt(0)),button('Centre',()=>pivotAt(.5)),button('Top',()=>pivotAt(1))),
  button('Reset to origin',()=>pivotAt(null)),line(),node('p','The anchor stays at the level position. Changing it moves the artwork and hitbox together, including on linked copies.'),
  node('small','Use Base to stand a prop on the floor, Centre for a spinning sign or Top to hang a lantern.'));
 const collision=choice('Collision',[['none','Pass through'],['box','Box'],['cylinder','Cylinder']],v=>edit(()=>{
  const first=hit().kind==='none'&&hit().w===2&&hit().h===3&&hit().d===1&&!hit().x&&!hit().y&&!hit().z;
  hit().kind=v;if(first&&v!=='none')fitOutline(state.art);show=true;
 },true));
 const stretch=check('Stretch with X and Z',v=>edit(()=>{hit().stretch=v}));
 const measure=(key,label,caption=label)=>numeric('Collision '+label,()=>hit()[key],v=>hit()[key]=v,'whd'.includes(key)?LIMITS.size:LIMITS.xy,caption);
 const width=measure('w','Width'),depth=measure('d','Depth');
 const proxySize=node('p'),proxyHint=node('small');
 const hitFields=box('ps-panel',row(width,measure('h','Height'),depth),stretch.el,
  row(measure('x','X'),measure('y','Y','Base Y'),measure('z','Z')),
  row(button('Fit to drawing',()=>edit(()=>{fitOutline(state.art);show=true},true)),wire),proxySize,proxyHint);
 hitFields.style.padding='0';
 panels.Collision.append(title('Collision shape'),collision,hitFields,line(),node('small','Dimensions and positions use drawing metres. A single solid shape bridges gaps and holes. For an arch, leave it permeable and add separate supports.'));

 function updateScope(){
  const items=saveChoices(state.art,part,groups);
  if(!items.some(([id])=>id===state.scope))state.scope=items[0][0];
  if(state.scope!=='copy')state.remove.delete(state.art.id);
  options(scope,items,state.scope);
 }
 function changed(){
  for(const sync of fields)sync();
  const q=cur(),art=state.art,h=hit(),s=atScale?part.scale||[1,1,1]:[1,1,1];
  const b=drawingBounds(art),placed=atScale&&part.props?.$look;
  describe(dimensions,b?metres(b.size.map((n,i)=>n*s[i])):'No faces yet');
  const overrides=[];
  if(atScale&&part.props?.$hidden)overrides.push('Starts hidden');
  if(placed?.invisible)overrides.push('Invisible in play');
  if(placed?.passage)overrides.push('False terrain');
  if(placed?.colors&&Object.keys(placed.colors).length)overrides.push('Placement colours');
  describe(hint,overrides.length?overrides.join(' · '):'Drag or use arrow keys to turn. Scroll or press + and − to zoom.');
  if(state.panel==='Collision'){
   const proxy=proxyOutline(art,s);
   proxySize.textContent=proxy?(atScale?'Placed hitbox · ':'Hitbox · ')+metres(proxy.size):'';
   proxyHint.textContent=h.kind==='box'?'The outline shows the box. Its top is solid.':h.stretch?'The oval uses 48 sides and follows both horizontal scales.':'The round cylinder uses the larger horizontal scale. Enable Stretch for an oval.';
  }
  const group=groups.get(designId(art)),error=issues(art);
  const off=placed?.passage?'False terrain disables collision here.':atScale&&part.props?.$hidden?'This placement is inactive until revealed.':'';
  const linked=state.scope==='linked';
  const count=(group?.areas.size||0)+(group&&!group.areas.has(level.ext?.atlas?.current||'main')?1:0);
  const message=linked?'Shared across '+count+' '+(count===1?'area.':'areas.')+' Each placement keeps its own settings.':
   state.scope==='copy'&&group?'Only this placement changes. Other copies keep their design.':'Stored in the level and on this browser’s shelf.';
  notify(error||off||message,!!error);
  point.value=String(state.point);
  for(const b of palette.children){
   const on=String(b.dataset.colour===q.color.toLowerCase());
   if(b.getAttribute('aria-pressed')!==on)b.setAttribute('aria-pressed',on);
  }
  redraw();
 }
 function refresh(){
  const d=state,art=d.art,q=cur(),h=hit();
  if(document.activeElement!==name)name.value=art.name;
  if(document.activeElement!==layerName)layerName.value=q.name||'';
  back.disabled=!undo.length;forward.disabled=!redo.length;
  updateScope();
  warning.hidden=!d.recovered;
  warning.textContent=d.recovered?'Drawing recovered. '+d.recovered+' Cancel keeps the original data.':'';
  for(const [key,panel] of Object.entries(panels)){
   panel.hidden=d.panel!==key;tabs[key].setAttribute('aria-pressed',String(!panel.hidden));
  }
  if(d.panel==='Designs')gallery();
  const layerPage=d.panel==='Layers',pivotPage=d.panel==='Pivot';
  options(tools,layerPage?layerTools:pivotPage?[['pivot','Move pivot']]:[['pan','Pan grid']],layerPage?d.tool:pivotPage?'pivot':'pan');
  tools.disabled=!layerPage;snap.disabled=!layerPage&&!pivotPage;
  help.textContent=d.panel==='Pivot'?'Click or use arrows to set the anchor.':d.panel!=='Layers'?'Drag the grid to pan. Use Fit to frame the drawing.':
   d.tool==='pan'?'Drag the grid to pan. Scroll to zoom.':d.tool==='move'?'Drag or use arrows to move this layer. Hold Shift for 1 cm steps.':
   d.adding?'Click to draw or use arrows and Enter. Click the first dot or press Shift+Enter to finish.':
   'Drag dots or faces. Click an edge to add a dot. Right-click a dot to remove it.';
  options(layerPick,art.layers.map((l,i)=>[i,'Layer '+(i+1)+' · '+(l.name||l.pts.length+' points')+(layerError(l)?' · !':'')]),d.layer);
  for(const el of [draw,star,square,duplicate])el.disabled=art.layers.length>=LIMITS.layers;
  capacity.hidden=art.layers.length<LIMITS.layers;
  drop.disabled=art.layers.length===1;
  finishButton.hidden=!d.adding;finishButton.disabled=!!outlineIssue(q.pts);
  colour.value=q.color;finishPick.value=q.finish||'matte';
  options(point,q.pts.length?q.pts.map((_,i)=>[i,'Point '+(i+1)+' / '+q.pts.length]):[[0,'No points']],d.point);
  removePoint.disabled=point.disabled=!q.pts.length;
  lower.disabled=!d.layer;higher.disabled=d.layer===art.layers.length-1;
  used.replaceChildren(...[...new Set(art.layers.map(l=>l.color))].map(chip));
  scale.textContent=atScale?'At scale':'Original';scale.setAttribute('aria-pressed',String(atScale));
  collision.value=h.kind;hitFields.hidden=h.kind==='none';
  const cylinder=h.kind==='cylinder';
  width.firstChild.textContent=cylinder?'Diameter':'Width';depth.hidden=cylinder;
  named(width.lastChild,'Collision '+width.firstChild.textContent);
  stretch.el.hidden=!cylinder;stretch.input.checked=!!h.stretch;
  wire.textContent=show?'Hide outline':'Show outline';
  changed();
 }
 const resize=new ResizeObserver(()=>{outline.frame();redraw(MODEL)});
 resize.observe(grid);resize.observe(preview);
 const releaseView=watchStudio(ed,dialog);
 dialog.addEventListener('close',()=>{
  releaseView();
  resize.disconnect();cancelAnimationFrame(raf);model.dispose();
 },{once:true});
 refresh();grid.focus({preventScroll:true});
}
