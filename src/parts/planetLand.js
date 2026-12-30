// Round land: an acorn, a log, a donut and a cone. Each has its own inner shape (play/planetShapes.js), and its model,
// hitbox and pull are all made from that one shape, whether it stands as ordinary land or has been made into a planet.
import {planetShape} from '../play/planetShapes.js';
import {canBePlanet,planetSize} from '../play/surfaceMoon.js';
import {planetColliders} from './planetOptions.js';
import {acornModel,logModel,donutModel,coneModel} from '../gfx/planetModels.js';
import {bareFace,usualThickness,PIPE_SETTINGS,PIPE_PROPS} from '../play/bends.js';
import {landGroup} from '../gfx/landBuilder.js';
import {placeAll} from '../terrain/landShapes.js';
import {fillSolids} from '../terrain/pipeLand.js';
import {scaleOf} from '../gfx/planetMesh.js';
import {JOIN} from './joinOption.js';
import {bentLand} from '../gfx/bentLand.js';
import {GRASS_DESIGN,EARTH_DESIGN} from '../gfx/terrainBlock.js';

const grass=[{key:'grass',label:'Grass',design:()=>GRASS_DESIGN}];
const piece=(id,kind,label,description,size,model,extra={})=>{
 const solid=part=>planetShape(kind,planetSize({size},part),{planet:!!part?.props?.planet&&canBePlanet(part.props),props:part?.props});
 const def={id,category:'land',label,description,size,scaleMode:extra.scaleTies?'xyz':'uniform',planetKind:kind,props:{},tags:['planet','round'],...extra};
 const kept=new WeakMap();
 def.buildMesh=(part,kit,joined)=>joined?.[0]?.land?landGroup(joined.map(b=>b.land),{sides:part.props?.sides==='strata'?'v1':'v2',scale:scaleOf(part),palette:part.props?.$look?.palette,peak:joined.like?.peak}):model(solid(part),part);
 def.colliders=part=>{
  const s=solid(part),bare=bareFace(s,part?.props),key=s.size.join()+'|'+s.r+'|'+s.thick+'|'+(bare?bare.side+':'+bare.in:0);let made=part&&kept.get(part);
  if(made?.key!==key){made={key,list:planetColliders(s,planetSize({size:[1,1,1]},part),{},bare)};if(part)kept.set(part,made)}
  return made.list.map(c=>({...c,flags:{...c.flags}}));
 };
 return def;
};
const looks={props:{sides:{type:'select',hidden:true,options:['covered','stepped','strata'],default:'stepped'}},
 appearanceOptions:[{key:'sides',label:'Sides',options:[['covered','Covered'],['stepped','Stepped'],['strata','Strata']],tip:'Covered: grass all over. Stepped: chunky stepped layers. Strata: soft painted bands.'}],
 palette:[...grass,{key:'earth',label:'Earth',design:()=>EARTH_DESIGN.v2}]};
// How thick a bent strip of land is: its own measure, which its width, height and depth leave alone. fresh: that of a newly placed one
const bent=(id,kind,label,description,size,fresh,extra)=>{
 const usual=part=>+usualThickness(kind,planetSize({size},part)).toFixed(2);
 return piece(id,kind,label,description,size,bentLand,{scaleMode:'xyz',...looks,hideWash:true,measures:{also:['thickness']},...extra,
  props:{...looks.props,...extra.props,thickness:{type:'number',label:'Thickness (m)',default:fresh,defaultFor:usual,min:.2,max:32,soft:[.2,8],hard:[.2,32],step:.1,unit:'m',
   tip:'How thick the land itself is. It stays the same when you change the other sizes, as long as there is room for a way through.'}},
  // A piece from before this was a setting got its thickness from its size. Write that down, so that it looks as it did and stays so when resized
  settle:part=>{part.props=part.props||{};if(!(+part.props.thickness>0))part.props.thickness=usual(part)}});
};
export default [
 piece('land_acorn','acorn','Acorn','A smooth acorn with a scaled cap. Make it as big as a hill, or into a planet to walk all the way round.',[5,6.2,5],acornModel,
  {palette:[{key:'nut',label:'Nut',design:()=>'#eba454'},{key:'cap',label:'Cap',design:()=>'#a06a40'}]}),
 piece('land_log','log','Log','A solid log lying on its side, with cut ends. Make it into a planet to run round the bark and across the rings.',[3,3,8],logModel,
  {scaleTies:[0,1],scaleFit:([x,y,z])=>[x,y,Math.max(z,x*.3)], // never flatter than a slice
   palette:[{key:'bark',label:'Bark',design:()=>'#b27a4c'},{key:'wood',label:'Cut wood',design:()=>'#f7d99c'}]}),
 piece('land_donut','donut','Donut','A fat ring with a hole Lad can run through. As a planet, the pull follows the ring, inside and out.',[10,3.2,10],donutModel,
  {scaleTies:[0,2],scaleFit:([x,y,z])=>[x,Math.min(y,x*1.4),z], // fatter than this and the hole closes
   props:{coat:{type:'select',hidden:true,options:['iced','grass'],default:'iced'}},
   appearanceOptions:[{key:'coat',label:'Coat',options:[['iced','Iced'],['grass','Grass']],tip:'Iced: dough, icing and sprinkles. Grass: a green ring.'}],
   palette:[{key:'icing',label:'Icing',design:()=>'#ff8fb8'},{key:'dough',label:'Dough',design:()=>'#f2ba70'},...grass]}),
 piece('land_cone','cone','Cone Hill','A steep hill, in the same looks as the Terrain Block. Its sides are too steep to climb: Lad slides down them. As a planet, he can run up the slope, over the rim and across the flat base.',[8,8,8],coneModel,
  {scaleTies:[0,2],...looks}),
 // Bent strips (play/bends.js)
 // One piece for every arch, tunnel and half-pipe
 bent('land_pipe','pipe','Pipe','A pipe of land. Closed it is a tunnel. Open it downward for an arch, or upward for a half-pipe. As a planet, Lad can run all the way round it, inside and out.',[14,14,16],2,
  {sizeNames:{2:'Length'},tags:['planet','round','arch','tunnel','half-pipe','halfpipe','bridge','tube'],props:{
   ...PIPE_SETTINGS,
   join:{type:'select',hidden:true,options:['on','off'],default:'on'},
   grassOn:{type:'select',hidden:true,options:['outside','inside','both'],default:'outside'}},
  appearanceOptions:[...looks.appearanceOptions,{key:'grassOn',label:'Grass',options:[['outside','Outside'],['inside','Inside'],['both','Both']],tip:'Which faces have grass. A planet has it on both.'},{...JOIN,tip:'Join: land that touches and looks the same is drawn as one shape, at any angle, and the groove beside a round rim is filled up. Separate: this piece keeps its own edges. Land that can move or vanish by itself always stays separate.'}],
   // Touching land (terrain/joins.js). What it looks like among other land, and what is solid there besides the Pipe itself
   joins:true,joinsAs:'terrain_block',landShape:part=>({kind:'pipe',props:Object.fromEntries(['thickness','grassOn',...PIPE_PROPS].map(k=>[k,part?.props?.[k]]).filter(([,v])=>v!==undefined))}),
   joinSolids:(part,list,i,flags)=>{const p=placeAll(list)[i];return p.fills.length?fillSolids(p,scaleOf(part),flags):[]}}),
 // The three it replaced. Old levels keep them, and makers are not offered them any more
 bent('land_arch','arch','Arch','A strip of land bent into an arch. Walk over it or under it. As a planet, Lad can also run up its legs and along its underside.',[18,10,8],2.2,
  {hidden:true}),
 bent('land_tunnel','tunnel','Tunnel','A wide round tunnel, open at both ends. As a planet, Lad can run right round the inside, over the rim and round the outside.',[14,14,16],2,
  {hidden:true,scaleTies:[0,1],sizeNames:{0:'Width',2:'Length'}}),
 bent('land_half_pipe','halfpipe','Half-pipe','A long trough with curved walls. As a planet, Lad can run up either wall, over the edge and underneath.',[20,9,16],2.2,
  {hidden:true,sizeNames:{2:'Length'}}),
 bent('land_loop','loop','Loop','A strip of land that goes once round in a loop and comes out beside where it went in. It has its own gravity: run in at one end and it carries Lad once round and out at the other. Its ends fit flush against other ground. As a planet, Lad can walk on every side of it.',[22,16,14],1.7,
  {scaleFit:([x,y,z])=>[Math.max(x,y*.77),y,Math.max(z,y*.4)],props:{join:{type:'select',hidden:true,options:['on','off'],default:'on'}},appearanceOptions:[...looks.appearanceOptions,JOIN],
   joins:true,joinsAs:'terrain_block',landShape:part=>({kind:'loop',props:part?.props?.thickness===undefined?{}:{thickness:part.props.thickness}})}) // never too short for the ring, or too narrow for two lanes side by side
];
