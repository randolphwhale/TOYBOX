import {pipeDefs,pipeSockets} from '../parts/glassPipes.js';
import {node,select,button} from './AreaStudio.js';
const types=new Set(pipeDefs.map(d=>d.id));
const equal=(a,b)=>a.distanceToSquared(b)<.000025;
export function pipeBuilder(ed,p){
 const panel=node('div');panel.style.cssText='display:grid;gap:7px;padding:10px;background:#e6f6ff;border-radius:14px';
 panel.append(node('strong','Connect a pipe'));
 const others=ed.store.parts.filter(q=>q.id!==p.id&&types.has(q.type));
 const r=pipeReport([p,...others],p);
 panel.append(node("small",r.pieces+" connected · "+r.open+" open ends · "+r.loops+" loops"));
 if(r.bad)panel.append(node("strong","Check "+r.bad+" conflicting sockets"));
 if(!r.entrances)panel.append(node("strong","Add an entrance dock"));
 if(!r.open&&!r.exits)panel.append(node("strong","No reachable exit socket"));
 const sockets=others.flatMap(pipeSockets);
 for(const s of pipeSockets(p)){
  const hits=sockets.filter(t=>equal(t.at,s.at));
  const name=s.name[0].toUpperCase()+s.name.slice(1);
  if(hits.length){
   const connected=hits.length===1&&s.axis.dot(hits[0].axis)<-.999;
   panel.append(node('small',name+(connected?' · Connected':' · Conflicting rings')));
   continue;
  }
  const choices=[];
  for(const def of pipeDefs){
   const presets=[];
   for(let rot=0;rot<4;rot++){
    const piece={type:def.id,pos:[0,0,0],rot,yaw:p.yaw||0,scale:[1,1,1],props:ed.defaultProps(def,{trim:p.props.trim||'lagoon'})};
    for(const t of pipeSockets(piece)){
     if(s.axis.dot(t.axis)>-.999)continue;
     const candidate={...piece,pos:s.at.clone().sub(t.at).toArray().map(v=>+v.toFixed(5))};
     const exits=pipeSockets(candidate).filter(x=>x.name!==t.name);
     const directions=exits.map(x=>x.axis.y>.99?'up':x.axis.y<-.99?'down':Math.abs(x.axis.x)>Math.abs(x.axis.z)?(x.axis.x>0?'+X':'−X'):(x.axis.z>0?'+Z':'−Z')).sort().join(' / ');
     if(presets.includes(directions))continue;
     presets.push(directions);
     const label=def.label.split('• ')[1]+(directions?' → '+directions:'');
     choices.push({candidate,label});
    }
   }
  }
  let idx=Math.max(0,choices.findIndex(x=>['glass_tube','glass_shaft'].includes(x.candidate.type)));
  const list=select(choices.map(({label},j)=>[String(j),label]),String(idx),v=>idx=+v);
  list.className='tb-select';list.style.cssText='width:100%;min-width:0';list.setAttribute('aria-label',name+' extension');
  const add=button('Add at '+name.toLowerCase(),()=>{
   const piece=choices[idx].candidate;
   if(others.some(q=>q.pos.every((v,i)=>Math.abs(v-piece.pos[i])<.01)))return ed.ui.toast('A pipe is already here. Rotate it to match the ring.','info');
   const [added]=ed.addParts([piece],'Extend glass pipe');
   if(added)ed.setSelection([added.id]);
  },'tb-btn');
  panel.append(list,add);
 }
 return panel;
}

// Count only the connected component of the selection, including remote errors.
export function pipeReport(parts,selected){
 const bins=new Map(),graph=new Map();
 for(const p of parts){
  graph.set(p,{links:[],open:0,bad:0});
  for(const socket of pipeSockets(p)){
   const key=socket.at.toArray().map(x=>Math.round(100*x)).join(',');
   if(!bins.has(key))bins.set(key,[]);bins.get(key).push({p,socket});
  }
 }
 for(const group of bins.values()){
  if(group.length===1){graph.get(group[0].p).open++;continue}
  if(group.length===2&&group[0].socket.axis.dot(group[1].socket.axis)<-.999){
   const [a,b]=group;graph.get(a.p).links.push(b.p);graph.get(b.p).links.push(a.p);
  }else for(const a of group)graph.get(a.p).bad++;
 }
 let open=0,bad=0,entrances=0,exits=0,edges=0;
 const seen=new Set([selected]);
 for(const p of seen){
  const info=graph.get(p);open+=info.open;bad+=info.bad;edges+=info.links.length;
  if(p.type==='glass_mouth'){if(p.props?.mode!=='exit')entrances++;if(p.props?.mode!=='entrance')exits++}
  for(const next of info.links)seen.add(next);
 }
 return {pieces:seen.size,open,bad,entrances,exits,loops:edges/2-seen.size+1};
}
