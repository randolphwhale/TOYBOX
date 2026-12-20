// Architectural coordinates are metres relative to the floor slab. The compact
// house and the editable stamp use exactly the same modules and openings.
import { partYaw } from '../core/math.js';

export const HOME_STYLES = {
  bakery: ['Timber Bakery', 0xffeac4,0x704330,0xb74641,0x327675],
  patio: ['Courtyard Villa', 0xffe6b6,0xc28042,0xd96138,0x248ab5],
  coast: ['Harbour Cottage', 0x97d7e0,0xfff3db,0x325477,0xf35854],
  brick: ['Brick Townhouse', 0xbb614d,0xffdba6,0x454058,0x3b6459],
  glass: ['Palm Conservatory', 0xb0e9e1,0x336763,0x459686,0xefbc5b],
  cap: ['Toadstool Lodge', 0xffe1bd,0x7d4841,0xc53b48,0xf8c857],
};
export const HOME_TRIMS = {
  'dark oak':0x634234, 'buttermilk':0xffefd1, 'slate':0x3e4966, 'forest':0x35715e,
  'sea glass':0x56a5ab, 'berry':0xa7404d, 'apricot':0xe7a34f, 'orchid':0x895786,
};
export const HOME_FACES = ['back','left','right','front'];
export const isHouse = type => type?.startsWith('home_house_');
export const isArchitecture = type => isHouse(type) || type?.startsWith('home_build_');
export const isHomeZone = type => type==='home_room' || type==='home_plot' || isHouse(type);
export function homeStyle(part){
  const fallback=part.type.slice('home_house_'.length);
  return Object.hasOwn(HOME_STYLES,part.props?.style) ? part.props.style :
    Object.hasOwn(HOME_STYLES,fallback) ? fallback : 'bakery';
}
export function roomFaces(wallOptions){
  return Object.fromEntries(HOME_FACES.map(side=>['wall_'+side,{
    type:'select',label:side[0].toUpperCase()+side.slice(1)+' paper',
    options:[{value:'inherit',label:'Match wallpaper'},...wallOptions],default:'inherit',
    tip:'Paper on the '+side+' wall. Wall names are local to the room.'
  }]));
}

export function buildingPlan(style,{W=8,H=3,D=6}={}){
  const a=[],front=D/2-.1,side=W/2-.1,bay=(W+3)/4;
  function add(id,x,y,z,side,wide=3){a.push({id,x,y,z,side,wide});}
  for(const s of [-1,1]){
    add('window',s*bay,.2,front,'front',(W-3)/2);
    add('window',s*side,.2,0,s===1?'right':'left',D-.4);
    add('sill',s*bay,.63,front+.26,'front');
    for(const n of [-1,1]){
      add('shutter',s*bay+n*1.02,1.09,front+.17,'front');
      add('shutter',s*(side+.17),1.09,n*1.02,s===1?'right':'left');
    }
  }
  add('wall',0,.2,-front,'back',W);
  add('door',0,.2,front,'front');
  if(style==='bakery'||style==='patio')add('awning',0,2.75,front+.56,'front');
  add('roof',0,H+.2,0,'roof');
  if(style==='bakery'||style==='brick')add('chimney',-2.15*W/8,H-.2,-1.65*D/6,'roof');
  return a;
}

const faceTurn={front:0,right:1,back:2,left:3,roof:0};
const precise=n=>+n.toFixed(6);
export function homeOffset(part,x,y,z){
  const a=partYaw(part),c=Math.cos(a),s=Math.sin(a);
  return [precise(part.pos[0]+x*c+z*s),precise(part.pos[1]+y),precise(part.pos[2]+z*c-x*s)];
}
export function buildHouseParts(part,id,group){
  const p=part.props||{},style=homeStyle(part);
  const dim=roomDims(part);
  const pieces=buildingPlan(style,dim).map(({id:kind,x,y,z,side,wide})=>{
    const props={style,$homeAnchor:id,$homeSide:side,$group:group};
    for(const k of ['trim','exterior','paletteWash','$layer','$hidden','$look']) if(p[k]!=null)props[k]=p[k];
    if(kind==='roof'){props.w=dim.W;props.d=dim.D;}
    if((kind==='window'||kind==='roof')&&p.glazing)props.glazing=p.glazing;
    if(['wall','door','window'].includes(kind)){
      props.span=wide;props.h=dim.H;
      const face=p['wall_'+side];
      props.inside=face&&face!=='inherit'?face:p.wall||'wall_cream';
      if(kind==='window')props.shutters=false;
      if(kind==='door')props.doorLeaf=p.doorLeaf||'open';
    }
    return {type:'home_build_'+kind,pos:homeOffset(part,x,y,z),rot:((part.rot||0)+faceTurn[side])%4,
      yaw:part.yaw||0,scale:[1,1,1],props};
  });
  const props={...p,$group:group,$homeId:id,$modular:true};
  // An old independent house used part.id. Record the old key only once
  // while unfolding the original. Copies must never re-import its save.
  if(!p.$homeId&&part.id&&p.independent!==false)props.$homeLegacy=part.id;
  return [{...part,props},...pieces];
}

// Attachments are relative to a raised floor, like every other module.
// The deck and the top tread finish at exactly the indoor floor height.
export const STILT_RISE=1.4;
export function stiltParts(raised,id,group){
  const pieces=[],p=raised.props||{},style=homeStyle(raised),{W,D}=roomDims(raised);
  function add(kind,x,y,z,scale,turn=0){
    const props={style,$homeAnchor:id,$homeSide:'base',$group:group};
    for(const k of ['trim','exterior','paletteWash','$layer','$hidden','$look'])if(p[k]!=null)props[k]=p[k];
    pieces.push({type:'home_build_'+kind,pos:homeOffset(raised,x,y,z),rot:((raised.rot||0)+turn)%4,
      yaw:raised.yaw||0,scale,props});
  }
  const front=D/2;
  for(const s of [-1,1]){
    for(const t of [-1,0,1])add('beam',s*(W/2-.34),-STILT_RISE,t*(front-.34),[1,STILT_RISE/3,1]);
    add('beam',s*1.66,-STILT_RISE,front+1.71,[1,STILT_RISE/3,1]);
    add('fence',s*1.9,.2,front+1.02,[.63,.91,1],1);
  }
  add('porch',0,0,front+1,[1,1,1]);
  add('steps',0,-STILT_RISE,front+3.6,[1.16,STILT_RISE+.2,1.6]);
  return pieces;
}

// $pid also tracks destroyed/collected parts. A room instead owns a private
// furnishings key that survives deletion of one wall and changes of name.
export function newHomeId(used){
  const stem='h'+Math.floor(Math.random()*0x10000000000).toString(36);
  let id=stem,i=2;
  while(used.has(id))id=stem+'-'+i++;
  used.add(id);
  return id;
}
export function identifyHomes(parts,existing){
  if(!parts.some(p=>isHomeZone(p.type)))return parts;
  const used=new Set(existing.map(p=>p.props?.$homeId).filter(Boolean));
  // For bulk stamps a single source anchor may occur many times. Pair
  // modules with the closest matching source foundation in the new set.
  const changed=new Map();
  const tagged=parts.map(p=>{
    if(!isHomeZone(p.type))return p;
    const props={...p.props},old=props.$homeId;
    if(old&&!used.has(old)){used.add(old);}
    else{
      props.$homeId=newHomeId(used);
      delete props.$homeLegacy;
    }
    if(old){
      if(!changed.has(old))changed.set(old,[]);
      changed.get(old).push({pos:p.pos,id:props.$homeId});
    }
    return {...p,props};
  });
  if(!changed.size)return tagged;
  return tagged.map(p=>{
    const list=changed.get(p.props?.$homeAnchor);
    if(!list)return p;
    let anchor=list[0],best=Infinity;
    for(const q of list){
      const d=(q.pos[0]-p.pos[0])**2+(q.pos[1]-p.pos[1])**2+(q.pos[2]-p.pos[2])**2;
      if(d<best){anchor=q;best=d;}
    }
    return {...p,props:{...p.props,$homeAnchor:anchor.id}};
  });
}

export const ROOM_T=.2, ROOM_DOOR=1.4, FRAME_HEIGHT=2.2;
const dimension=(v,d,max,min=4)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):d;
export function roomDims(part){
  const p=part.props||{};
  if(isHouse(part.type)||part.type==='home_build_roof')return {
    W:dimension(p.w,8,24,8),D:dimension(p.d,6,24,4),H:dimension(p.h,3,8,2.8),door:'front',cut:false};
  return {W:dimension(p.w,8,24),D:dimension(p.d,6,24),H:dimension(p.h,3,8,2.4),
    door:HOME_FACES.includes(p.door)||p.door==='none'?p.door:'front',cut:p.cutaway!==false};
}
export function roomColliders(part,box){
  const {W,D,H,door,cut}=roomDims(part);
  const t=ROOM_T, w=ROOM_DOOR/2, top=t+FRAME_HEIGHT;
  const out=[box(W,t,D,[0,0,0])];
  for(const side of HOME_FACES){
    const isX=side==='back'||side==='front';
    const half=(isX?W:D)/2, end=(isX?D:W)/2-t/2;
    const pos=side==='back'||side==='left'?-end:end;
    const hgt=t+(side==='front'&&cut?.7:H);
    const seg=(a,b,y=0,h=hgt)=>{
      if(b-a<=.01||h<=.01)return;
      const c=(a+b)/2;
      out.push(isX?box(b-a,h,t,[c,y,pos]):box(t,h,b-a,[pos,y,c]));
    };
    if(side===door){
      seg(-half,-w);seg(w,half);seg(-w,w,top,hgt-top);
    }else seg(-half,half);
  }
  return out;
}
