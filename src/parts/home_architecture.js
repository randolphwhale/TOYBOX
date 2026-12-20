// A voxel-built townhouse and its independent construction modules.
// Structural courses go through the same visitor for collision and drawing.
import { box } from '../collision/shapes.js';

import { HOME_STYLES as styles, HOME_TRIMS, buildingPlan, homeStyle, isHouse as house, roomDims, roomFaces } from './homePlan.js';

const exterior = { plaster:0xffecd0, ochre:0xf5c77a, 'clay brick':0xbd6757, 'sea blue':0x8acbdc, mint:0xb4dcc2, rose:0xefb0aa, lilac:0xbeb5df, ash:0x79859d };
const wallHeight=p=>Math.max(2.8,Math.min(8,+p.h||3));
const wallPieces = new Set(['door','wall','window']);
const span = p => Math.max(2.25, Math.min(24, +p.span || 3));
const modules = {
  corner:['Corner Post',.32,3,.32], sign:['Hanging Loaf Sign',1.48,.82,.27],
  wall:['Plaster Wall',3,3,.2], window:['Shutter Window Wall',3,3,.2], door:['Open Door Wall',3,3,.2],
  chimney:['Chimney Stack',.8,2.3,.8], porch:['Porch Deck',4,.2,2], roof:['Ridged Roof',8.6,1.62,6.6],
  steps:['Porch Steps',2,1,2], fence:['Balustrade',3,1,.18], beam:['Porch Column',.46,3,.46],
  awning:['Striped Awning',3,.32,1], base:['House Foundation',8,.2,6], shutter:['Timber Shutter',.45,1.3,.12],
  sill:['Flower Box',1.4,.58,.32], eave:['Roof Trim',3,.26,.24], skylight:['Glass Roof Tile',2,.18,2],
};

const select = (label,options,value) => ({type:'select',label,options,default:value,tip:'Choose '+label.toLowerCase()+' for this building'});
const styleOption = style => select('Architecture',Object.entries(styles).map(([value,[label]])=>({value,label})),style);
export function architectureDefs({meshFor,make,ROOM,wallOpts}){
  const trim=select('Outside trim',['automatic',...Object.keys(HOME_TRIMS)],'automatic');
  const outer=select('Outside walls',['automatic',...Object.keys(exterior)],'automatic');
  const leaf=select('Door panels',['open','swing','facade'],'open');
  leaf.tip='Swing folds the doors away as you approach. Facade closes the gap for scenery or a separate Level Door.';
  const skin={trim,exterior:outer};
  const compact=p=>!p.props?.$modular;
  const compactOnly=spec=>Object.fromEntries(Object.entries(spec).map(([key,v])=>[key,{...v,showIf:compact}]));
  const h={...ROOM.props.h,min:2.8,step:.1,label:'Wall height (m)',showIf:compact,
    tip:'Raise the ceiling without stretching the windows, doorway or decorations.'};
  const extent={
    w:{...ROOM.props.w,min:8,showIf:compact,tip:'Width of the floor under the roof. Keeps a fixed walkable doorway and two windows.'},
    d:{...ROOM.props.d,showIf:compact,tip:'Depth of the floor under the roof. Centres the side windows.'},
  };
  const glazing=select('Window glass',['automatic','clear','frosted','solid'],'automatic');
  glazing.tip='Clear and frosted panes let you see through while staying solid. Automatic uses clear glass in the conservatory and in skylights.';
  const panels={
    h,span:{type:'number',label:'Wall length (m)',min:2.25,max:24,step:.25,default:3,tip:'Grow the wall without stretching its doorway or window.'},
    inside:select('Inside paper',[{value:'none',label:'Bare plaster'},...wallOpts],'none'),
  };
  return [
    ...Object.entries(modules).map(([id,[label,...size]])=>({
      id:'home_build_'+id, category:'land', label, size, kit:'home',scaleMode:'xyz', tags:['village','building','architecture','terrain',id],
      description:'A standalone village building piece. Match the architecture to neighbouring houses.',
      ...(wallPieces.has(id)?{sizeFor:part=>[span(part.props||{}),wallHeight(part.props||{}),id==='wall'?.39:id==='window'?.56:.42]}:{}),
      ...(id==='roof'?{sizeFor:part=>{const {W,D}=roomDims(part);return [W+.6,1.62,D+.6];}}:{}),
      props:{style:styleOption('bakery'),...skin,...(wallPieces.has(id)?panels:{}),
        ...(id==='roof'?{...extent,glazing:{...glazing,showIf:p=>homeStyle(p)==='glass'}}:{}),
        ...(id==='skylight'?{glazing}:{}),
        ...(id==='window'?{glazing,shutters:{type:'bool',default:true,label:'Fixed shutters',tip:'Turn off to hang your own separate shutters.'}}:{}),
        ...(id==='door'?{doorLeaf:leaf}:{}),
        ...(id==='steps'?{
        treadCount:{type:'number',label:'Steps',default:0,min:0,max:512,step:1,tip:'Zero adds steps as the staircase grows. A fixed count can require jumping.'},
        reverseSteps:{type:'bool',label:'Reverse climb',default:false,tip:'Swap the high and low ends of the stairs without turning the whole piece.'}
      }:id==='fence'?{
        railCount:{type:'number',label:'Uprights',default:0,min:0,max:512,step:1,tip:'Zero keeps roughly the original spacing when stretched.'}
      }:{})}, buildMesh:meshFor(()=>size),colliders:architectureCols,
      create:(part,ctx)=>part.props?.$homeAnchor || (id==='door' && part.props?.doorLeaf==='swing') ? make('structure')(part,ctx) : undefined,
    })),
    ...Object.entries(styles).map(([id,[label]])=>{
      const {floor,wall,decorate,adopt,independent,shareName,sets,maxItems}=ROOM.props;
      const faces = roomFaces(wallOpts);
      return { ...ROOM, id:'home_house_'+id, category:'land', label, tags:['house','building','architecture','terrain','village','walk-in','home',id],
        size:[8.6,5.11,7.92], sizeFor:p=>{
          const {W,D,H}=roomDims(p);if(p.props?.$modular)return [W,.2,D];
          // Bounds include the chimney cap and the front edge of the awning.
          // Keep the metre footprint independent of the selected style.
          return [W+.6,H+2.11,D+1.92];
        },
        description:'Walk in and decorate. Split into editable building pieces, change the trim or paint each room face.',
        editorHint:'Place flush with the ground. The doorway faces the front (+Z).',
        props:{ name:{type:'text',label:'Name',default:label,tip:'Shown in decoration mode'},floor,
          ...compactOnly({style:styleOption(id),...skin,...extent,h,glazing,doorLeaf:leaf,wall,...faces}),
          layout:select('Starting furniture',['empty','bakery','lounge','workshop'],id==='bakery'?'bakery':'empty'),
          furniture:select('Decorating',['free','owned'],'free'),sets,maxItems,independent,shareName,decorate,adopt,
          cutRoof:{type:'bool',label:'Lift roof for camera',default:true,tip:'Fade the roof and near walls inside. Outside, reveal the street if the camera looks through a house.'}},
        buildMesh:meshFor(()=>[8,3,6]),colliders:architectureCols,create:make('room') };
    }),
  ];
}
function architectureCols(part){
  const result=[];
  visitBuilding(part,(w,h,d,x,y,z,c,face,solid)=>{ if(solid)result.push(box(w,h,d,[x,y,z])); });
  return result;
}
export function visitBuilding(part,put){
  const type=part.type, p=part.props||{};
  const style=homeStyle(part),colors=styles[style],dim=roomDims(part);
  const wall=Object.hasOwn(exterior,p.exterior)?exterior[p.exterior]:colors[1];
  const trim=Object.hasOwn(HOME_TRIMS,p.trim)?HOME_TRIMS[p.trim]:colors[2];
  const [, , ,roof,accent]=colors, pane=0xa5e3ef, cream=0xfff3d1;
  function module(id,ox=0,oy=0,oz=0,side='',wide=3){
    const cross=side==='left'||side==='right', dir=side==='left'||side==='back'?-1:1;
    const add=(w,h,d,c,x=0,y=0,z=0,solid=true,finish='',profile='')=>{
      if(id==='roof'){
        const sx=(dim.W+.6)/8.6,sz=(dim.D+.6)/6.6;
        x*=sx;w*=sx;z*=sz;d*=sz;
      }
      put(cross?d:w,h,cross?w:d,ox+(cross?z:x)*dir,oy+y,oz+(cross?-x:z)*dir,c,side,solid,finish,profile);
    };
    const detail=(...a)=>add(...a,false);
    const spot=(w,h,d,c,x,y,z)=>add(w,h,d,c,x,y,z,false,'','oval');
    const glass=(w,h,d,x,y,z,top=false)=>add(w,h,d,pane,x,y,z,true,'',top?'skylight':'pane');
    if(['wall','door','window'].includes(id)){
      const height=wallHeight(p);
      const aperture=id==='door'?1.8:id==='window'?1.4:0;
      const bottom=id==='window'?.87:0, top=id==='window'?2.23:2.5;
      function panel(w,h,x,y){
        add(w,h,.2,wall,x,y);
        if(side||p.$homeAnchor||(p.inside&&p.inside!=='none')){
          const bare=p.inside==='none'&&p.$homeAnchor;
          add(w-.005,h,.008,bare?wall:null,x,y,-.103,false,'wall',bare?'plaster':'');
        }
        if(style==='brick'||style==='coast'||style==='patio'){
          for(let i=1,yy=.25;yy<h-.05;yy+=style==='patio'?.55:.25,i++){
            detail(w,.023,.016,style==='brick'?0xe6ad89:trim,x,y+yy,.106);
            // Short alternating joints at the corners instead of a grid of brick seams.
            if(style==='brick'&&w>1.35){
              const at=w/2-(i%2?.32:.65);
              for(const s of [-1,1])detail(.025,.23,.015,0xe6ad89,x+s*at,y+yy-.22,.106);
            }
          }
        }
      }
      if(!aperture)panel(wide,height,0,0);
      else {
        for(const s of [-1,1])panel((wide-aperture)/2,height,s*(wide+aperture)/4,0);
        panel(aperture,height-top,0,top);
        if(bottom){
          panel(aperture,bottom,0,0);
          glass(aperture,top-bottom,.065,0,bottom,0);
          // Frames pass through the pane, so the sash is also visible indoors.
          detail(.075,top-bottom,.26,trim,0,bottom,0);
          detail(aperture,.07,.26,trim,0,1.56,0);
          detail(1.66,.09,.24,trim,0,.8,.16);
          detail(1.63,.095,.13,trim,0,.78,-.144);
          for(const s of [-1,1])detail(.08,top-bottom,.058,trim,s*.74,bottom,-.131);
          detail(1.61,.105,.06,trim,0,top,-.133);
          if(style==='patio'||style==='cap'){
            const tall=Math.min(.42,height-top-.17);
            add(1.88,tall,.10,style==='patio'?cream:trim,0,top+.055,.17,false,'','arch');
            spot(.17,.17,.06,accent,0,top+tall-.11,.244);
          }
          if(!side && p.shutters!==false)for(const s of [-1,1])module('shutter',ox+(cross?.17*dir:s*1.02),oy+.89,oz+(cross?s*1.02:.17*dir),side);
        }
        if(id==='door' && p.doorLeaf==='facade'){
          add(aperture,top,.12,accent);
          for(const s of [-1,1]){
            detail(.58,1,.05,trim,s*.43,1.26,.071);
            detail(.48,.89,.05,pane,s*.43,1.31,.088);
            detail(.08,.08,.09,cream,s*.15,.98,.12);
          }
        }
        const frame=id==='door' ? add : detail;
        for(const s of [-1,1]) frame(.12,top-bottom,.09,trim,s*(aperture/2+.06),bottom,.14);
        frame(aperture+.36,.15,.12,trim,0,top,.15);
      }
      for(const s of [-1,1])(id==='door'?add:detail)(.12,height,.08,trim,s*(wide/2-.065),0,.136);
      (id==='door'?add:detail)(wide,.16,.095,trim,0,height-.18,.14);
      // Cornice, skirting and a two-sided lintel anchor the inside of a wall.
      detail(wide,.105,.037,trim,0,height-.11,-.125);
      if(id==='door'){
        for(const s of [-1,1]){
          detail((wide-aperture)/2,.11,.037,trim,s*(wide+aperture)/4,0,-.125);
          detail(.095,top,.05,trim,s*.95,0,-.13);
        }
        detail(2.03,.1,.05,trim,0,top,-.13);
      }else detail(wide,.11,.037,trim,0,0,-.125);
      if(style==='bakery'||style==='glass'){
        const studs=Math.max(1,Math.ceil(wide-1)),start=aperture?top+.15:0;
        for(let i=0;i<studs;i++){
          const x=wide*((i+1)/(studs+1)-.5);
          const y=Math.abs(x)<aperture/2+.18?start:style==='glass'?.08:Math.max(.12,height-1.2);
          if(height-.18>y)detail(.095,height-.18-y,.08,trim,x,y,.135);
        }
      }
      if(id!=='door'){
        if(style==='glass'||style==='patio')detail(wide,.08,.06,accent,0,.31,.13);
        if(style==='coast')detail(wide,.17,.09,roof,0,.14,.143);
        if(style==='cap'||style==='bakery')detail(wide,.15,.09,trim,0,.12,.143);
      }
    } else if(id==='corner'){
      add(.23,3,.23,trim);
      for(const y of [0,.34,2.55,2.83])add(.32,.17,.32,accent,0,y);
    } else if(id==='sign'){
      add(1.48,.56,.15,trim,0,0);
      detail(1.37,.45,.015,accent,0,.055,.081);
      for(const s of [-1,1])add(.055,.26,.055,trim,s*.51,.56);
      detail(.83,.17,.025,0xe39a40,0,.15,.10);
      detail(.69,.11,.025,0xffda73,0,.32,.10);
      for(const x of [-.19,0,.19])detail(.07,.1,.025,cream,x,.31,.12);
    } else if(id==='roof'){
      // A continuous roof slab keeps feet, weather cover and cameras aligned.
      // The conservatory uses a single skylight rather than stacked glass.
      if(style==='glass'){
        glass(8.6,.16,6.6,0,0,0,true);
        for(const s of [-1,1]){
          detail(8.6,.175,.19,trim,0,0,s*3.19);
          detail(.19,.175,6.22,trim,s*4.185,0,0);
        }
        for(let x=-3;x<=3;x++)detail(.075,.18,6.35,trim,x,0,0);
        for(let z=-2;z<=2;z++)detail(8.45,.18,.075,trim,0,0,z);
        // A lantern roof with inset vents. Keep the vertical sides distinct
        // from its cap so the iron ribs don't interrupt the view of the sky.
        for(const s of [-1,1]){
          glass(5.56,.94,.08,0,.16,s*1.86,true);
          glass(.08,.94,3.64,s*2.74,.16,0,true);
          for(let i=-2;i<=2;i++)detail(.105,.95,.15,trim,i*1.36,.16,s*1.86);
          for(let i=-1;i<=1;i++)detail(.15,.95,.095,trim,s*2.74,.16,i*.93);
          detail(5.8,.12,.14,accent,0,1.08,s*1.92);
          detail(.14,.12,3.7,accent,s*2.84,1.08,0);
        }
        glass(5.66,.1,3.81,0,1.1,0,true);
        for(let i=-2;i<=2;i++)detail(.11,.12,3.84,trim,i*1.36,1.13,0);
        add(5.77,.125,.34,trim,0,1.25,0);
        for(const s of [-1,1])spot(.25,.25,.25,accent,s*2.72,1.37,0);
      }else if(style==='brick'){
        add(8.6,.20,6.6,roof);
        for(const s of [-1,1]){
          add(8.18,.55,.21,wall,0,.2,s*3.02);
          add(.21,.55,5.83,wall,s*3.985,.2,0);
          add(8.25,.12,.3,trim,0,.75,s*3.02);
          add(.3,.12,5.74,trim,s*3.985,.75,0);
          for(let i=-1;i<=1;i++)detail(.38,.25,.075,trim,i*3.42,.50,s*3.15);
        }
        // Six shallow treads make the lookout usable as actual terrain.
        for(let i=0;i<6;i++)add(1.55,.20*(i+1),.39,i%2?wall:trim,2,.2,1.15-i*.39);
        add(2.16,1.24,1.45,wall,2,.2,-1.72);
        add(2.35,.18,1.65,roof,2,1.44,-1.72);
        for(let i=0;i<3;i++)detail(.04,.6,.1,trim,3.1,.61,-2+i*.31);
      }else if(style==='cap'){
        // Three abutting courses per ring give the cap clipped corners.
        add(8.6,.18,6.6,trim);
        for(let i=1;i<=8;i++){
          const t=i/9,r=Math.sqrt(1-t*t),w=8.59*r,d=6.59*r,y=i*.18;
          const layer=i===8?.124:.18;
          add(w,layer,d*.62,roof,0,y,0);
          for(const s of [-1,1]){
            add(w*.76,layer,d*.19,roof,0,y,s*d*.405);
            if(i===2||i===4||i===7)spot(.74,.17,.086,cream,s*w*(i===4?.12:.26),y+.004,(d*.5-.022));
            if(i===1||i===3||i===6)spot(.62,.17,.09,cream,s*w*(i===3?.13:.25),y+.004,-d*.5+.024);
            if(i%3===1)spot(.10,.17,.56,cream,s*w*.497,y+.004,s*d*.17);
            if(i===5||i===7)spot(.42,.09,.31,cream,s*w*.44,y+.126,-d*.17);
          }
        }
        spot(1.14,.084,.74,cream,.5,1.534,-.22);
        spot(.63,.082,.41,cream,-.85,1.534,.42);
      }else if(style==='patio'){
        // Tiled hip roof carries a recessed central clerestory.
        for(let i=0;i<6;i++){
          const w=8.6-i*.7,d=6.6-i*.66,y=i*.185;
          add(w,.185,d,i===0?trim:i%2?roof:0xd95637,0,y,0);
          for(const s of [-1,1])for(let x=-Math.floor(w/2);x<=w/2;x++){
            if(i&&Math.abs(x)<w/2-.05)detail(.065,.195,.34,0xf18c4d,x,y,s*(d/2-.15));
          }
        }
        add(3.9,.3,2.4,cream,0,1.11,0);
        add(4.3,.21,2.7,roof,0,1.41,0);
        for(const s of [-1,1])for(let i=-1;i<=1;i++)detail(.86,.18,.045,accent,i*1.16,1.17,s*1.20);
      }else if(style==='coast'){
        // The harbour ridge faces across the door, with long standing seams.
        for(let i=0;i<9;i++){
          const w=8.6-i*.055,d=6.6-i*.718,y=i*.18;
          add(w,.18,d,!i?trim:roof,0,y,0);
          if(i&&i<8)for(let x=-3;x<=3;x++)for(const s of [-1,1])detail(.045,.02,.36,0x6691a1,x,y+.178,s*(d/2-.18));
        }
        for(const s of [-1,1]){
          spot(.25,.69,.69,trim,s*4.14,.46,0);
          spot(.095,.51,.51,accent,s*4.24,.55,0);
        }
      }else{
        for(let i=0;i<9;i++){
          const w=8.6-i*.83,d=i===0?6.6:6.32,y=i*.18;
          add(w,.18,d,i===0?trim:roof,0,y,0);
          if(i)for(const s of [-1,1]){
            detail(w-.3,.18,.051,wall,0,y,s*(d/2-.009));
            for(const t of [-1,1])detail(.17,.18,.079,trim,t*(w/2-.18),y,s*(d/2-.009));
          }
        }
        for(const s of [-1,1]){
          for(const t of [-1,1])detail(.14,.89,.10,trim,t*1.88,.18,s*3.191);
          detail(4.7,.115,.105,trim,0,.97,s*3.185);
          spot(1.1,1.1,.14,trim,0,.27,s*3.201);
          spot(.81,.81,.086,pane,0,.415,s*3.244);
          detail(.095,.8,.1,trim,0,.414,s*3.249);
          detail(.8,.095,.1,trim,0,.773,s*3.249);
        }
      }
    } else if(id==='base'||id==='porch'){
      const w=id==='base'&&side?dim.W:id==='base'?8:4,d=id==='base'&&side?dim.D:id==='base'?6:2;
      add(w,.2,d,trim,0,0,0,true,side?'floor':'');
      if(id==='porch')for(let j=-3;j<=3;j++)detail(w,.01,.024,wall,0,.2,j*.27);
    } else if(id==='chimney'){
      add(.65,2,.65,wall); add(.8,.30,.8,trim,0,2,0);detail(.5,.01,.5,0x554636,0,2.3,0);
    } else if(id==='steps'){
      const count=Math.min(512,Math.max(1,Math.round(+p.treadCount||Math.max(5,5*(part.scale?.[1]||1)))));
      for(let j=0;j<count;j++)add(2,(j+1)/count,2/count,j%2?wall:trim,0,0,(p.reverseSteps?-1:1)*(1-(2*j+1)/count));
    } else if(id==='fence'){
      add(3,.13,.18,trim,0,.87,0);
      const count=Math.min(512,Math.max(1,Math.round(+p.railCount||Math.max(9,8*(part.scale?.[0]||1)+1))));
      for(let i=0;i<count;i++)add(Math.min(.11,1.8/count),.87,.11,i%2?wall:trim,count===1?0:2.8*(i/(count-1)-.5),0,0);
    } else if(id==='beam'){
      add(.32,3,.32,wall);
      for(const y of [0,2.69])add(.46,.31,.46,trim,0,y,0);
    } else if(id==='awning'){
      for(let j=-4;j<=4;j++){
        add(1/3,.11,1,j%2?accent:cream,j/3,.21,0);
        add(1/3,.21,.09,j%2?accent:cream,j/3,0,.455);
      }
    } else if(id==='shutter'){
      add(.45,1.3,.095,accent);
      for(let i=0;i<6;i++)detail(.43,.035,.04,trim,0,.12+i*.2,.055);
    } else if(id==='sill'){
      add(1.4,.28,.32,trim);
      for(let j=-2;j<=2;j++){
        detail(.20,.18,.2,0x589535,j*.26,.28,0);
        detail(.14,.12,.14,j%2?accent:0xffcf32,j*.26,.46,0);
      }
    } else if(id==='eave'){
      add(3,.16,.24,trim,0,.10,0); for(let j=-3;j<=3;j++)detail(.19,.1,.16,accent,j*.45,0,0);
    } else if(id==='skylight'){
      glass(2,.14,2,0,0,0,true); for(let i=-1;i<=1;i++)detail(.07,.04,2,trim,i*.95,.14,0);
    }
  }
  if(!house(type)){module(type.slice('home_build_'.length),0,0,0,'',span(p));return;}
  module('base',0,0,0,'base');
  if(p.$modular)return;
  for(const m of buildingPlan(style,dim))module(m.id,m.x,m.y,m.z,m.side,m.wide);
}
