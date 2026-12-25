// Round land: an acorn, a log, a donut and a cone. Each has its own inner shape (play/planetShapes.js), and its model,
// hitbox and pull are all made from that one shape, whether it stands as ordinary land or has been made into a planet.
import {planetShape} from '../play/planetShapes.js';
import {canBePlanet,planetSize} from '../play/surfaceMoon.js';
import {planetColliders} from './planetOptions.js';
import {acornModel,logModel,donutModel,coneModel} from '../gfx/planetModels.js';
import {coverDesign,earthDesign} from '../gfx/terrainBlock.js';

const grass=[{key:'grass',label:'Grass',design:coverDesign}];
const piece=(id,kind,label,description,size,model,extra={})=>{
 const solid=part=>planetShape(kind,planetSize({size},part),{planet:!!part?.props?.planet&&canBePlanet(part.props)});
 const def={id,category:'land',label,description,size,scaleMode:extra.scaleTies?'xyz':'uniform',planetKind:kind,props:{},tags:['planet','round'],...extra};
 const kept=new WeakMap();
 def.buildMesh=part=>model(solid(part),part);
 def.colliders=part=>{
  const s=solid(part),key=s.size.join()+'|'+s.r;let made=part&&kept.get(part);
  if(made?.key!==key){made={key,list:planetColliders(s,planetSize({size:[1,1,1]},part))};if(part)kept.set(part,made)}
  return made.list.map(c=>({...c,flags:{...c.flags}}));
 };
 return def;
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
  {scaleTies:[0,2],props:{sides:{type:'select',hidden:true,options:['covered','stepped','strata'],default:'stepped'}},
   appearanceOptions:[{key:'sides',label:'Sides',options:[['covered','Covered'],['stepped','Stepped'],['strata','Strata']],tip:'Covered: grass all over. Stepped: chunky stepped layers. Strata: soft painted bands.'}],
   palette:[...grass,{key:'earth',label:'Earth',design:part=>earthDesign(part,'v2')}]})
];
