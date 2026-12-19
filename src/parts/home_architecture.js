// A voxel-built townhouse and its independent construction modules.
// Structural courses go through the same visitor for collision and drawing.
import { box } from '../collision/shapes.js';

const styles = {
  bakery: ['Timber Bakery', 0xffeac4,0x704330,0xb74641,0x327675],
  patio: ['Courtyard Villa', 0xffe6b6,0xc28042,0xd96138,0x248ab5],
  coast: ['Harbour Cottage', 0x97d7e0,0xfff3db,0x325477,0xf35854],
  brick: ['Brick Townhouse', 0xbb614d,0xffdba6,0x454058,0x3b6459],
  glass: ['Palm Conservatory', 0xb0e9e1,0x336763,0x459686,0xefbc5b],
  cap: ['Toadstool Lodge', 0xffe1bd,0x7d4841,0xc53b48,0xf8c857],
};
const modules = {
  wall:['Plaster Wall',3,3,.2], window:['Shutter Window Wall',3,3,.2], door:['Open Door Wall',3,3,.2],
  chimney:['Chimney Stack',.8,2.3,.8], porch:['Porch Deck',4,.2,2], roof:['Ridged Roof',8.6,1.62,6.6],
  steps:['Porch Steps',2,1,2], fence:['Balustrade',3,1,.18], beam:['Porch Column',.46,3,.46],
  awning:['Striped Awning',3,.32,1], base:['House Foundation',8,.2,6], shutter:['Timber Shutter',.45,1.3,.12],
  sill:['Flower Box',1.4,.58,.32], eave:['Roof Trim',3,.26,.24], skylight:['Glass Roof Tile',2,.18,2],
};
const house = type => type.startsWith('home_house_');
const select = (label,options,value) => ({type:'select',label,options,default:value,tip:'Choose '+label.toLowerCase()+' for this building'});
const styleOption = style => select('Architecture',Object.entries(styles).map(([value,[label]])=>({value,label})),style);
export function architectureDefs({meshFor,make,ROOM,wallOpts}){
  const independent = {type:'bool',label:'Independent layout',default:true,tip:'Use this building’s own storage layout even when another building has the same name.'};
  return [
    ...Object.entries(modules).map(([id,[label,...size]])=>({
      id:'home_build_'+id, category:'land', label, size, kit:'home',scaleMode:'xyz', tags:['village','building','architecture','terrain',id],
      description:'A standalone village building piece. Match the architecture to neighbouring houses.',
      props:{style:styleOption('bakery'),...(id==='steps'?{
        treadCount:{type:'number',label:'Steps',default:0,min:0,max:512,step:1,tip:'Zero adds steps as the staircase grows. A fixed count can require jumping.'},
        reverseSteps:{type:'bool',label:'Reverse climb',default:false,tip:'Swap the high and low ends of the stairs without turning the whole piece.'}
      }:id==='fence'?{
        railCount:{type:'number',label:'Uprights',default:0,min:0,max:512,step:1,tip:'Zero keeps roughly the original spacing when stretched.'}
      }:{})}, buildMesh:meshFor(()=>size),colliders:architectureCols,
    })),
    ...Object.entries(styles).map(([id,[label]])=>{
      const {floor,wall,decorate,adopt}=ROOM.props;
      const faces = Object.fromEntries(['back','left','right','front'].map(side=>['wall_'+side,select(side[0].toUpperCase()+side.slice(1)+' paper',[{value:'inherit',label:'Match wallpaper'},...wallOpts],'inherit')]));
      return { ...ROOM, id:'home_house_'+id, category:'land', label, tags:['house','building','architecture','terrain','village','walk-in','home',id],
        size:[8.6,4.82,6.6], sizeFor:()=>[8.6,4.82,6.6],
        description:'Walk in through the front opening. The roof and near wall lift out of view inside. Decorate, save and revisit.',
        editorHint:'Place flush with the ground. The doorway faces the front (+Z).',
        props:{ name:{type:'text',label:'Name',default:label,tip:'Shown in decoration mode'},style:styleOption(id),floor,wall,...faces,
          layout:select('Starting furniture',['empty','bakery','lounge','workshop'],id==='bakery'?'bakery':'empty'),
          furniture:select('Decorating',['free','owned'],'free'),independent,decorate,adopt,
          cutRoof:{type:'bool',label:'Lift roof when inside',default:true,tip:'Remove the roof and front wall from view while inside'}},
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
  const type=part.type, p=part.props||{}, preset=type.slice('home_house_'.length);
  const style=Object.hasOwn(styles,p.style)?p.style:Object.hasOwn(styles,preset)?preset:'bakery';
  const [,wall,trim,roof,accent]=styles[style], pane=0xa5e3ef, cream=0xfff3d1;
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
        if(side) add(w-.005,h,.008,null,x,y,-.103,false,'wall');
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
          for(const s of [-1,1])module('shutter',ox+(cross?.17*dir:s*1.02),oy+.89,oz+(cross?s*1.02:.17*dir),side);
        }
        const frame=id==='door' ? add : detail;
        for(const s of [-1,1]) frame(.12,top-bottom,.09,trim,s*(aperture/2+.06),bottom,.14);
        frame(aperture+.36,.15,.12,trim,0,top,.15);
      }
      for(const s of [-1,1])(id==='door'?add:detail)(.12,3,.08,trim,s*(wide/2-.065),0,.136);
      (id==='door'?add:detail)(wide,.16,.095,trim,0,2.82,.14);
      if(style==='bakery'||style==='glass') for(let i=1;i<wide-1;i++)detail(.09,.48,.08,trim,-wide/2+i,2.34,.135);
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
  if(!house(type)){module(type.slice('home_build_'.length));return;}
  module('base',0,0,0,'base');
  for(const s of [-1,1]){
    module('window',s*2.75,.2,2.9,'front',2.5);
    module('window',s*3.9,.2,0,s===1?'right':'left',5.6);
    module('sill',s*2.75,.63,3.16,'front');
  }
  module('wall',0,.2,-2.9,'back',8);
  module('door',0,.2,2.9,'front');
  if(style==='bakery'||style==='patio')module('awning',0,2.75,3.46,'front');
  module('roof',0,3.2,0,'roof');
  if(style==='bakery'||style==='brick')module('chimney',-2.15,2.8,-1.65,'roof');
}
