import { furn } from '../../parts/kit_home.js';
import { FINISHES, finishInfo } from './finishes.js';
import { prepareRecord, recordHand } from './storage.js';
import { currentBounds, displaced, groupRecords, measure, solve, supports, wrap } from './layout.js';

const HISTORY=40;
const stored=k=>k.startsWith('f:')||k.startsWith('w:');
const season=new Set(['spring','summer','autumn','winter']);
const packedKeys=['items','storage','bounds','wall','floor','faces'];
function snapshot(z,home){
  const data=z.data(),copy={},bag={};
  for(const k of packedKeys)if(data[k]!==undefined)copy[k]=data[k];
  for(const [k,v] of Object.entries(home.bag))if(stored(k))bag[k]=v;
  return JSON.stringify({data:copy,bag,keeps:home.keeps});
}
function matches(row,q,z){
  const f=row.f;if(!f)return true;
  const size=measure(f,row.rec?.[8]),edge=Math.max(size.w,size.d);
  const footprint=edge<=.65?'small':edge<=1.5?'medium':'large';
  const height=size.h<=.65?'low':size.h<=1.4?'middle':'tall';
  if(q.search&&!(f.label+' '+f.id+' '+(f.previous||'')+' '+f.desc).toLowerCase().includes(q.search.toLowerCase().trim()))return false;
  if(q.set&&q.set!==f.set||q.layer&&q.layer!==f.layer||q.verb&&q.verb!==(f.verb||'decor')&&q.verb!==f.also)return false;
  if(q.season&&q.season!==(season.has(f.set)?f.set:'everyday'))return false;
  if(q.footprint&&q.footprint!==footprint)return false;
  if(q.height==='fits'?(z.kind==='room'&&size.h>z.H):q.height&&q.height!==height)return false;
  if(q.quantity==='missing'&&row.owned||+q.quantity>row.owned)return false;
  return !q.price || row.price<=+q.price;
}

export function attachEditing(H,D,{bag,layouts,rebuild,spawnRec,dropLive,applyFinish,setGhost,showOrder,disposeHover}){
  const home=H.home,free=()=>D.freeMode();
  D.marked=new Set();
  D.filters={};D.slot='auto';D.wallHeight=1.55;D.finishSide='all';D.groupMove=true;
  const render=()=>D.ui?.render();
  const say=text=>{D.msg=text;D.msgT=2.5;render();};
  D.say=say;
  D.price=f=>Math.max(0,Math.round(H.marketPrice?.(f.price,'homeBuy')??f.price));
  D.stock=bag.stock;
  D.owned=()=>{
    const counts=new Map();
    const add=(id,n=1)=>counts.set(id,(counts.get(id)||0)+n);
    for(const row of bag.stock())add(row.f.id,row.n);
    for(const r of D.zone?.data().items||[])add(r[0]);
    return counts;
  };
  D.stripList=()=>{
    const z=D.zone;if(!z)return [];
    if(D.tab==='finishes'){
      if(free())return FINISHES.map(fi=>({id:'w:'+fi.id,n:Infinity,fi,name:fi.name,source:'free'}));
      return H.bag.list(id=>id.startsWith('w:')).map(row=>{
        const fi=finishInfo(row.id.slice(2));return {...row,fi,name:fi?.name,source:'bag'};
      }).filter(r=>r.fi);
    }
    const all=D.tab==='catalogue'||(free()&&D.tab!=='room');
    const owned=D.owned(),stock=bag.stock();
    const store=new Map();
    for(const row of stock)if(!store.has(row.id))store.set(row.id,row);
    const list=[];
    if(all){
      for(const f of D.catalogue()){
        if(!['storage','catalogue'].includes(D.tab)&&D.tab!==f.set)continue;
        const id='f:'+f.id;
        const row=!free()&&store.get(id);
        list.push(row||{id,f,n:free()?Infinity:0,name:f.label,source:free()?'free':'buy'});
      }
    }else list.push(...stock);
    for(const row of list){
      row.owned=owned.get(row.f.id)||0;row.price=D.price(row.f);
    }
    return list.filter(r=>matches(r,D.filters,z));
  };
  D.setFilters=q=>{
    D.filters={...q};D.sel=0;
    if(D.hand?.src!=='world'){D.hand=null;setGhost();}
    render();
  };
  function push(){
    D.undo.push(snapshot(D.zone,home));if(D.undo.length>HISTORY)D.undo.shift();
    D.redo.length=0;
  }
  function sync(z){
    for(const mirror of D.zones()){
      if(mirror!==z&&mirror.storageKey===z.storageKey&&mirror.started&&!mirror.asleep)rebuild(mirror);
    }
  }
  function resetHover(){
    D.hover=null;disposeHover();D.marked.clear();
  }
  function changed(z){
    sync(z);
    H.commit();H.hud?.dirty();render();
  }
  function restore(z,state){
    const o=JSON.parse(state),data=z.data();
    for(const k of packedKeys)delete data[k];
    delete data.held;Object.assign(data,o.data);
    for(const k of Object.keys(home.bag))if(stored(k))delete home.bag[k];
    Object.assign(home.bag,o.bag);home.keeps=o.keeps||[];
    D.hand=null;resetHover();setGhost();rebuild(z);changed(z);
  }
  function step(source,dest,redo){
    const z=D.zone;if(!z||D.order)return;
    if(!source.length){say(redo?'Nothing to redo':'Nothing to undo');return;}
    putAwayHand(true);
    dest.push(snapshot(z,home));restore(z,source.pop());
    say(redo?'Redone':'Undone');H.sfx('ui',{pitch:redo?1.2:.8});
  }
  D.doUndo=()=>step(D.undo,D.redo,false);
  D.doRedo=()=>step(D.redo,D.undo,true);
  D.cancelOrder=()=>{
    if(!D.order)return;
    showOrder(null);D.order=null;setGhost();render();
  };
  function putAwayHand(silent){
    const z=D.zone,h=D.hand;
    if(!z||!h||h.src!=='world')return;
    for(const r of h.records)bag.store(z,r);
    delete z.data().held;
    D.hand=null;setGhost();changed(z);
    if(!silent)say(h.records.length>1?h.records.length+' pieces put away':h.f.label+' put away');
  }
  D.endEdit=()=>{
    D.cancelOrder();putAwayHand(true);resetHover();
    D.hand=null;D.pointer.has=false;D.marked.clear();
  };
  D.clearHand=()=>{
    putAwayHand(true);D.hand=null;setGhost();render();
  };
  D.pick=i=>{
    if(D.order||!D.zone)return;
    const list=D.stripList();
    if(!list.length){
      D.sel=0;if(D.hand?.src!=='world')D.clearHand();
      return;
    }
    putAwayHand(false);
    D.sel=((i%list.length)+list.length)%list.length;
    const row=list[D.sel];
    const data=row.rec?recordHand(row.rec):{f:row.f,variant:0};
    D.hand={...data,fin:row.fi,id:row.id,src:row.source,row};
    if(row.f?.layer==='wall')D.yaw=0;
    D.marked.clear();D.why='';setGhost();render();
  };
  D.setTab=t=>{
    if(D.order)return;
    D.tab=t;D.sel=0;
    if(D.hand?.src!=='world'){D.hand=null;setGhost();}
    render();
  };
  D.solve=(z,f,x,d,yaw,under)=>{
    const hand=D.hand?.f===f?D.hand:{};
    return solve(z,f,x,d,yaw,{hand,under,zones:z.kind==='plot'?D.zones():[],height:D.wallHeight,slot:D.slot});
  };
  D.unplaced=()=>D.zone?displaced(D.zone):[];
  D.reviewResize=()=>{
    if(D.order||!D.zone)return;
    putAwayHand(true);
    const lost=D.unplaced();
    if(!lost.length)return;
    const labels=lost.slice(0,4).map(r=>furn(r[0])?.label||r[0]).join(', ');
    D.order={kind:'resize',title:'The room changed size',records:lost,total:0,
      note:labels+(lost.length>4?' and '+(lost.length-4)+' more':'')+'. Their old places are saved until you confirm.',
      action:'Store '+lost.length+' pieces'};
    render();
  };
  D.canEdit=()=>{
    if(!D.zone||D.order)return false;
    if(D.unplaced().length){D.reviewResize();return false;}
    return true;
  };
  function reward(r){
    const id=r[0];H.stat('placed');H.emit('homePlace',{id});
    H.rule('placedFurniture',{id,count:D.placedCount()});
  }
  function place(bought=false){
    const z=D.zone,h=D.hand;
    if(!z||!h||!D.canEdit())return false;
    if(h.fin)return D.applyFinish(h);
    if(D.finishLocked(h)){say(D.lockReason(h));return false;}
    const s=D.solve(z,h.f,D.cursor.x,D.cursor.z,D.yaw);
    if(!s.ok){say(s.why);H.sfx('ui',{pitch:.6});return false;}
    const d=z.data();
    if(h.src!=='world'&&d.items.length>=D.maxItems()){say('This home holds '+D.maxItems()+' pieces');return false;}
    if(h.src==='buy'){
      const price=D.price(h.f);
      D.order={kind:'piece',title:h.f.label,note:'Buy one for '+price+' sparks. Undo will keep it in storage.',
        action:'Buy and place',total:price};
      render();return false;
    }
    if(h.src!=='world'){
      if(!bag.has(z,h.row)){say('None left in storage');return false;}
      push();
      bag.use(z,h.row);
    }else delete d.held;
    for(const r of s.records){
      const meta=prepareRecord(home,r);
      if(h.src==='free')meta.free=true;
      d.items.push(r);spawnRec(z,r);
    }
    H.sfx('pickup',{pitch:1.2});H.fx('dust',z.toWorld(s.x,s.y,s.z),{count:5});
    if(h.src!=='world'){reward(s.records[0]);H.village?.checkRequests?.();}
    if(h.src==='world'||h.src==='room'||h.row?.rec||bought||h.src==='bag'&&!bag.has(z,h.row)){
      D.hand=null;setGhost();
    }
    resetHover();changed(z);return true;
  }
  D.place=()=>place();
  D.pickUp=(rec,{group=false}={})=>{
    const z=D.zone;
    if(!z||!rec||!z.data().items.includes(rec)||!furn(rec[0])||!D.canEdit())return false;
    putAwayHand(true);
    const d=z.data();
    const records=group?groupRecords(z,rec,D.marked):[rec];
    if(records.length>1&&['wall','ceiling','surface'].includes(rec[5])){
      say('Move linked furniture by its floor piece');return false;
    }
    push();
    const remove=r=>{
      const index=d.items.indexOf(r);
      if(index>=0){d.items.splice(index,1);dropLive(z,r);}
    };
    if(!group)for(const r of supports(z,rec)){remove(r);bag.store(z,r);}
    for(const r of records)remove(r);
    // If a save is flushed mid-drag, begin() restores these exact records.
    d.held=records;
    D.hand={...recordHand(rec),records,src:'world'};
    D.yaw=rec[4]||0;D.cursor.x=rec[1];D.cursor.z=rec[3];
    if(rec[5]==='wall')D.wallHeight=rec[2]-z.floorY+measure(D.hand.f,rec[8]).h/2;
    resetHover();setGhost();sync(z);H.sfx('pickup');render();return true;
  };
  D.lift=()=>D.pickUp(D.hover,{group:D.groupMove});
  D.mark=()=>{
    if(D.hand?.src==='world'||D.order)return;
    if(D.hand)D.clearHand();
    const r=D.hover;
    if(!r||!['floor','rug'].includes(r[5])){say('Point to a floor piece or rug');return;}
    if(D.marked.has(r))D.marked.delete(r);else D.marked.add(r);
    say(D.marked.size+' linked. Lift a floor piece to move them together.');
  };
  D.store=()=>{
    if(D.order)return;
    if(D.hand?.src==='world'){putAwayHand(false);return;}
    if(D.hover&&D.pickUp(D.hover,{group:D.groupMove})){putAwayHand(false);return;}
    D.clearHand();
  };
  D.rotate=dir=>{
    if(D.hand?.f?.layer==='wall'){
      D.wallHeight= Math.max(.15,Math.min(D.zone.H||1,D.wallHeight+dir*(D.fine?.05:.25)));
    }else D.yaw=wrap(D.yaw+dir*(D.fine?15:90));
    H.sfx('ui',{pitch:1.5,volume:.3});render();
  };
  D.recolour=()=>{
    if(!D.hand?.f||D.order)return;
    D.hand.variant=((D.hand.variant|0)+1)%D.colours(D.hand.f);
    D.msg='';D.why='';setGhost();render();
  };
  function reclaim(id){
    if(id&&!free())H.bag.add('w:'+id,1);
  }
  D.applyFinish=h=>{
    const z=D.zone,fi=h.fin,d=z?.data();
    if(!z||!fi||D.order)return false;
    const wall=fi.kind==='wall',face=wall&&D.finishSide!=='all'?D.finishSide:null;
    if(wall&&z.kind!=='room'){say('Wallpaper needs a room');return false;}
    if(!free()&&H.bag.count(h.id)<1){say('None left');return false;}
    push();if(!free())H.bag.take(h.id,1);
    if(face){
      d.faces||={};reclaim(d.faces[face]);d.faces[face]=fi.id;
    }else if(wall){
      for(const id of Object.values(d.faces||{}))reclaim(id);
      delete d.faces;reclaim(d.wall);d.wall=fi.id;
    }else{reclaim(d.floor);d.floor=fi.id;}
    applyFinish(z);H.sfx('star',{volume:.4});say(fi.name+' applied');
    if(!free()&&H.bag.count(h.id)<1){D.hand=null;setGhost();}
    changed(z);return true;
  };
  D.clearFinish=key=>{
    const z=D.zone;if(!z||D.order)return;
    const d=z.data(),face=key==='wall'&&D.finishSide!=='all'?D.finishSide:null;
    if(face?!d.faces?.[face]:!d[key]&&!(key==='wall'&&d.faces))return;
    push();
    if(face){reclaim(d.faces[face]);delete d.faces[face];}
    else{
      reclaim(d[key]);d[key]=null;
      if(key==='wall'){
        for(const id of Object.values(d.faces||{}))reclaim(id);
        delete d.faces;
      }
    }
    applyFinish(z);changed(z);
  };

  D.layouts=Object.keys(layouts);
  // Quote without spending, claiming inventory or changing a live entity.
  function quote(name){
    const z=D.zone,d=z.data(),rows=bag.stock(z);
    const stock=d.items.map(rec=>({f:furn(rec[0]),rec,n:1,source:'world'})).concat(rows);
    const records=[],picks=[],missing=[];
    const allowed=new Set(D.catalogue().map(f=>f.id));
    let total=0;
    for(const [id,x,dz,yaw] of layouts[name]||[]){
      const f=furn(id);if(!f)return {why:'Missing furniture • '+id};
      const row=stock.find(r=>r.f===f&&r.n>0);
      if(!row&&!allowed.has(f.id))return {why:f.label+' is outside this catalogue'};
      if(row)row.n--;
      const hand=row?.rec?recordHand(row.rec):{};
      const s=solve(z,f,x,dz,yaw,{hand,items:records,zones:z.kind==='plot'?D.zones():[]});
      if(!s.ok)return {why:f.label+' • '+s.why};
      if(Math.abs(x-s.x)>.25||Math.abs(dz-s.z)>.25)return {why:f.label+' needs a larger space'};
      const r=s.records[0];
      if(!row){
        if(!free()){missing.push(f);total+=D.price(f);}
        else r[8]={free:true};
      }
      records.push(r);picks.push(row);
    }
    if(!records.length)return {why:'No arrangement selected'};
    if(records.length>D.maxItems())return {why:'This arrangement exceeds the piece limit'};
    const buy=missing.length?missing.length+' missing • '+total+' sparks':'All pieces available';
    return {kind:'layout',name,title:name[0].toUpperCase()+name.slice(1)+' • '+records.length+' pieces',
      note:buy+'. Unused pieces return to storage.'+(total?' Undo keeps purchases.':''),action:total?'Buy missing and arrange':'Use arrangement',
      total,records,picks,missing};
  }
  D.previewLayout=name=>{
    if(D.order?.kind==='layout')D.cancelOrder();
    if(!D.canEdit())return false;
    putAwayHand(true);
    const q=quote(name);
    if(q.why){say(q.why);return false;}
    D.order=q;showOrder(q);render();return true;
  };
  D.acceptOrder=()=>{
    const z=D.zone,o=D.order;if(!z||!o)return false;
    const d=z.data();
    if(o.kind==='resize'){
      const lost=D.unplaced();D.cancelOrder();
      if(!lost.length)return false;
      push();
      for(const r of lost)bag.store(z,r);
      d.items=d.items.filter(r=>!lost.includes(r));d.bounds=currentBounds(z);
      rebuild(z);changed(z);say(lost.length+' pieces stored');return true;
    }
    const q=o.kind==='layout'?quote(o.name):{total:D.price(D.hand.f)};
    if(q.why||q.total!==o.total){
      const msg=q.why||'The price changed. Review the new total.';
      D.cancelOrder();say(msg);return false;
    }
    if(!H.canAfford(q.total)){say('Need '+(q.total-H.sparks)+' more sparks');return false;}
    if(q.total&&!H.spend(q.total)){say('The purchase did not go through');return false;}
    D.cancelOrder();
    if(o.kind==='piece'){
      H.bag.add(D.hand.id);
      D.hand.src='bag';D.hand.row={...D.hand.row,source:'bag'};
      const ok=place(true);if(!ok)H.commit();return ok;
    }
    // First buy only the shortfall, then snapshot. Undo affects the room,
    // keeping each purchase as a normal bag item without rewinding money.
    for(const f of q.missing)H.bag.add('f:'+f.id);
    push();
    const used=new Set(q.picks.filter(row=>row?.source==='world').map(row=>row.rec));
    for(const row of q.picks)if(row&&row.source!=='world')bag.use(z,row);
    for(const f of q.missing)H.bag.take('f:'+f.id);
    for(const r of d.items)if(!used.has(r))bag.store(z,r);
    d.items=q.records;d.bounds=currentBounds(z);
    D.hand=null;resetHover();setGhost();rebuild(z);
    q.records.forEach((r,i)=>{if(q.picks[i]?.source!=='world')reward(r);});
    H.village?.checkRequests?.();changed(z);H.sfx('star');return true;
  };
}
