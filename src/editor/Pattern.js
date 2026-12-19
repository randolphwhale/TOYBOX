// One operation on real level pieces. The first point is always the existing selection.
const rad=Math.PI/180, round=v=>Math.round(v*1000)/1000;
export function pattern(parts,{count,shape,heading,spacing,rise,turn,swing,orient,columns,plane="Top",radius=8}){
 const x0=parts.reduce((a,p)=>a+p.pos[0],0)/parts.length;
 const z0=parts.reduce((a,p)=>a+p.pos[2],0)/parts.length;
 const out=[];
 let x=0,z=0;
 for(let i=0;i<count;i++){
   const orbit=shape==='Orbit';
   const angle=orbit||shape==='Ring'?360/count:shape==='Arc'?turn:0;
   const a=(heading+angle*(i-.5))*rad;
   if(i){
    if(orbit){
     const theta=i*angle*rad,h=heading*rad;
     x=radius*(Math.sin(theta+h)-Math.sin(h));
     z=radius*(Math.cos(theta+h)-Math.cos(h));
    }else if(shape==='Grid'){x=(i%columns)*spacing;z=Math.floor(i/columns)*swing}
    else if(shape==='Wave'||shape==='Zigzag'){x=i*spacing;z=swing*(shape==='Wave'?Math.sin(i*Math.PI/3):i%2)}
    else {x+=Math.cos(a)*spacing;z-=Math.sin(a)*spacing}
   }
   const local=['Grid','Wave','Zigzag'].includes(shape),cos=Math.cos(heading*rad),sin=Math.sin(heading*rad);
   const dx=local?cos*x+sin*z:x,dz=local?-sin*x+cos*z:z;
   const yaw=orient&&plane==='Top'?angle*i:0,c=Math.cos(yaw*rad),s=Math.sin(yaw*rad);
   for(const p of parts){
    const [u,y,v]=p.pos,deg=(p.rot||0)*90+(p.yaw||0)+yaw,q=Math.round(deg/90);
    const lift=i*rise;
    if(plane!=='Top'){
     const delta=plane==='Front'?[dx,dz,lift]:[lift,dz,dx];
     out.push({...p,pos:p.pos.map((v,k)=>round(v+delta[k]))});
     continue;
    }
    out.push({...p,rot:((q%4)+4)%4,yaw:round(deg-q*90),
      pos:[round(x0+dx+(u-x0)*c+(v-z0)*s),round(y+i*rise),round(z0+dz+(v-z0)*c-(u-x0)*s)]});
   }
 }
 return out;
}
export function patternEditor(ed,parts){
 const dialog=document.createElement('dialog');
 dialog.className='makerPattern';dialog.setAttribute('aria-label','Repeat selection');
 dialog.innerHTML=`<style>
 .makerPattern{box-sizing:border-box;max-height:92vh;width:min(560px,95vw);background:#f4f9ff;color:#1d3158;font:700 15px var(--font);border:0;border-radius:20px;padding:20px}
 .makerPattern::backdrop{background:#19294d99}
 .makerPattern h2{margin:0 0 10px;font-size:21px}
 .makerPattern section{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:9px}
 .makerPattern label{display:grid;gap:4px;align-content:start;font-size:13px}
 .makerPattern input,.makerPattern select,.makerPattern button{font:inherit;color:inherit;border-radius:10px;background:white;border:2px solid #cadef9;padding:8px;min-width:0}
 .makerPattern button{cursor:pointer}.makerPattern button[type=submit]{background:#316cee;color:white;border-color:#316cee}
 .makerPattern canvas{width:100%;background:#dfeeff;border-radius:14px;margin:14px 0 4px}
 .makerPattern footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
 .makerPattern p{font-size:13px;line-height:1.35}.makerPattern [hidden]{display:none}
 </style><form><h2>Repeat selection</h2><section></section><canvas width="900" height="290"></canvas>
 <p>Orange marks the original. For an orbit, start at the top of the planet in Front or Side view. Set the radius to the distance from its centre. Copies keep the same groups and signals. Each copy stays editable.</p>
 <footer><button type="button">Cancel</button><output></output><button type="submit">Place copies</button></footer></form>`;
 const form=dialog.querySelector('form'),inputs={},section=form.querySelector('section'),canvas=form.querySelector('canvas'),ctx=canvas.getContext('2d');
 const field=(key,label,value,min,max,step)=>{
  const row=document.createElement('label');row.textContent=label;
  const node=inputs[key]=document.createElement(Array.isArray(value)?'select':'input');
  if(Array.isArray(value))for(const item of value)node.add(new Option(item,item));
  else Object.assign(node,{type:'number',min,max,step,value,required:true});
  node.name=key;row.append(node);section.append(row)
 };
 const size=ed.scene3d.sizeOf(parts[0]),base=Math.max(.1,Math.round((parts[0].rot%2?size[2]:size[0])*100)/100);
 field('shape','Arrangement',['Line','Arc','Ring','Grid','Wave','Zigzag','Orbit']);
 field('plane','View plane',['Top','Front','Side']);
 field('radius','Orbit radius (m)',8,.1,2000,'any');
 field('count','Total including original',6,2,512,1);
 field('heading','Direction (°)',0,-360,360,'any');
 field('spacing','Centre spacing (m)',base,.01,2000,'any');
 field('rise','Rise per copy (m)',0,-500,500,'any');
 field('swing','Side spacing (m)',base,.01,2000,'any');
 field('turn','Bend per copy (°)',30,-180,180,'any');
 field('columns','Columns',4,1,512,1);
 field('orient','Facing',['Follow curve','Keep original']);
 const show=(key,on)=>{inputs[key].parentNode.hidden=inputs[key].disabled=!on};
 const values=()=>Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,k==='orient'?e.selectedIndex===0:k==='shape'||k==='plane'?e.value:e.valueAsNumber]));
 function draw(){
  const v=values();
  show('spacing',v.shape!=='Orbit');show('radius',v.shape==='Orbit');
  inputs.rise.parentNode.firstChild.textContent=v.plane==='Top'?'Rise per copy (m)':'Depth per copy (m)';
  show('turn',v.shape==='Arc');show('columns',v.shape==='Grid');show('swing',['Grid','Wave','Zigzag'].includes(v.shape));show('orient',v.plane==='Top'&&['Arc','Ring','Orbit'].includes(v.shape));
  ctx.clearRect(0,0,900,290);
  if(!form.checkValidity()){form.querySelector('output').textContent='Check values';return}
  const pts=pattern(parts.length>128?[parts[0]]:parts,v).map(p=>{
   const [x,y,z]=p.pos;
   return {pos:v.plane==='Front'?[x,0,-y]:v.plane==='Side'?[z,0,-y]:p.pos};
  });
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const {pos:[x,,z]}of pts){left=Math.min(x,left);right=Math.max(x,right);top=Math.min(z,top);bottom=Math.max(z,bottom)}
  const zoom=Math.min(836/Math.max(.01,right-left),232/Math.max(.01,bottom-top));
  pts.forEach(({pos:[x,,z]},i)=>{
   ctx.fillStyle=i<(parts.length>128?1:parts.length)?'#ff9226':'#3567cf';
   ctx.beginPath();ctx.arc(450+(x-(left+right)/2)*zoom,145+(z-(top+bottom)/2)*zoom,Math.max(3,Math.min(12,zoom*(v.shape==='Orbit'?v.radius/v.count:v.spacing)*.26)),0,Math.PI*2);ctx.fill();
  });
  form.querySelector('output').textContent='+'+((v.count-1)*parts.length)+' pieces';
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const v=values(),tally=new Map();
  for(const p of parts)tally.set(p.type,(tally.get(p.type)||0)+v.count-1);
  for(const [type,n]of tally)if(ed.maxReached(type,n)){
   form.querySelector('output').textContent=(ed.def(type)?.label||type)+' limit reached';return;
  }
  const copies=pattern(parts,v).slice(parts.length);
  const made=ed.addParts(copies,'Repeat selection');
  dialog.close();ed.setSelection(made.map(p=>p.id));
 };
 form.oninput=draw;form.querySelector('button').onclick=()=>dialog.close();
 dialog.onkeydown=e=>e.stopPropagation();dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();draw();
}
