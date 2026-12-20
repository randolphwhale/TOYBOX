// A voxel-built townhouse and its independent construction modules.
// Structural courses go through the same visitor for collision and drawing.
import { box } from '../collision/shapes.js';

import { HOME_STYLES as styles, HOME_TRIMS, buildingPlan, homeStyle, isHouse as house, roomFaces } from './homePlan.js';

const exterior = { plaster:0xffecd0, ochre:0xf5c77a, 'clay brick':0xbd6757, 'sea blue':0x8acbdc, mint:0xb4dcc2, rose:0xefb0aa, lilac:0xbeb5df, ash:0x79859d };
const wallPieces = new Set(['door','wall','window']);
const span = p => Math.max(2.25, Math.min(24, +p.span || 3));
const modules = {
  corner:['Corner Post',.32,3,.32], sign:['Hanging Loaf Sign',1.48,.82,.2],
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
  const panels={
    span:{type:'number',label:'Wall length (m)',min:2.25,max:24,step:.25,default:3,tip:'Grow the wall without stretching its doorway or window.'},
    inside:select('Inside paper',[{value:'none',label:'Bare plaster'},...wallOpts],'none'),
  };
  return [
    ...Object.entries(modules).map(([id,[label,...size]])=>({
      id:'home_build_'+id, category:'land', label, size, kit:'home',scaleMode:'xyz', tags:['village','building','architecture','terrain',id],
      description:'A standalone village building piece. Match the architecture to neighbouring houses.',
      ...(wallPieces.has(id)?{sizeFor:part=>[span(part.props||{}),3,.2]}:{}),
      props:{style:styleOption('bakery'),...skin,...(wallPieces.has(id)?panels:{}),
        ...(id==='window'?{shutters:{type:'bool',default:true,label:'Fixed shutters',tip:'Turn off to hang your own separate shutters.'}}:{}),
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
        size:[8.6,4.82,6.6], sizeFor:p=>p.props?.$modular?[8,.2,6]:[8.6,4.82,6.6],
        description:'Walk in and decorate. Split into editable building pieces, change the trim or paint each room face.',
        editorHint:'Place flush with the ground. The doorway faces the front (+Z).',
        props:{ name:{type:'text',label:'Name',default:label,tip:'Shown in decoration mode'},style:styleOption(id),...skin,doorLeaf:leaf,floor,wall,...faces,
          layout:select('Starting furniture',['empty','bakery','lounge','workshop'],id==='bakery'?'bakery':'empty'),
          furniture:select('Decorating',['free','owned'],'free'),sets,maxItems,independent,shareName,decorate,adopt,
          cutRoof:{type:'bool',label:'Lift roof when inside',default:true,tip:'Fade the roof and the walls between the camera and the player.'}},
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
  const style=homeStyle(part), colors=styles[style];
  const wall=Object.hasOwn(exterior,p.exterior)?exterior[p.exterior]:colors[1];
  const trim=Object.hasOwn(HOME_TRIMS,p.trim)?HOME_TRIMS[p.trim]:colors[2];
  const [, , ,roof,accent]=colors, pane=0xa5e3ef, cream=0xfff3d1;
  function module(id,ox=0,oy=0,oz=0,side='',wide=3){
    const cross=side==='left'||side==='right', dir=side==='left'||side==='back'?-1:1;
    const add=(w,h,d,c,x=0,y=0,z=0,solid=true,finish='')=>{
      put(cross?d:w,h,cross?w:d,ox+(cross?z*dir:x),oy+y,oz+(cross?x:z*dir),c,side,solid,finish);
    };
    const detail=(...a)=>add(...a,false);
    if(['wall','door','window'].includes(id)){
      const aperture=id==='door'?1.8:id==='window'?1.4:0;
      const bottom=id==='window'?.87:0, top=id==='window'?2.23:2.5;
      function panel(w,h,x,y){
        add(w,h,.2,wall,x,y);
        if(side || (p.inside&&p.inside!=='none')) add(w-.005,h,.008,null,x,y,-.103,false,'wall');
        if(style==='brick'||style==='coast'||style==='patio'){
          for(let yy=.25;yy<h-.05;yy+=style==='patio'?.55:.25)detail(w,.023,.016,style==='brick'?0xe6ad89:trim,x,y+yy,.106);
        }
      }
      if(!aperture)panel(wide,3,0,0);
      else {
        for(const s of [-1,1])panel((wide-aperture)/2,3,s*(wide+aperture)/4,0);
        panel(aperture,3-top,0,top);
        if(bottom){
          panel(aperture,bottom,0,0);
          add(aperture,top-bottom,.10,pane,0,bottom);
          detail(.075,top-bottom,.09,trim,0,bottom,.09);
          detail(aperture,.07,.09,trim,0,1.56,.09);
          detail(1.66,.09,.24,trim,0,.8,.16);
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
      for(const s of [-1,1])(id==='door'?add:detail)(.12,3,.08,trim,s*(wide/2-.065),0,.136);
      (id==='door'?add:detail)(wide,.16,.095,trim,0,2.82,.14);
      if(style==='bakery'||style==='glass'){
        const studs=Math.max(1,Math.ceil(wide-2));
        for(let i=0;i<studs;i++)detail(.09,.48,.08,trim,i-(studs-1)/2,2.34,.135);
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
      for(let i=0;i<9;i++){
        const width=8.6-i*(style==='brick'?.12:.83), depth=6.6-i*(style==='cap'||style==='patio'?.6:style==='glass'?.33:.035);
        add(width,.18,depth,i===0?trim:style==='glass'&&i%2?pane:roof,0,i*.18,0);
        if(style==='cap'&&i%2) for(const s of [-1,1])detail(.52,.12,.035,cream,s*width*.27,i*.18+.03,depth/2+.01);
      }
      if(style==='glass')for(const s of [-1,1])for(let j=-2;j<=2;j++)detail(.12,.04,.8,trim,s*3.25, .72,j*.9);
    } else if(id==='base'||id==='porch'){
      const w=id==='base'?8:4,d=id==='base'?6:2;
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
      add(2,.14,2,pane); for(let i=-1;i<=1;i++)detail(.07,.04,2,trim,i*.95,.14,0);
    }
  }
  if(!house(type)){module(type.slice('home_build_'.length),0,0,0,'',span(p));return;}
  module('base',0,0,0,'base');
  if(p.$modular)return;
  for(const m of buildingPlan(style))module(m.id,m.x,m.y,m.z,m.side,m.wide);
}
