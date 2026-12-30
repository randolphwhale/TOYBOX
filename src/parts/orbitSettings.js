import {RIDES} from '../play/bends.js';
import {kartOnlySetting} from './kartOnlySetting.js';
const number=(label,value,min,max,step=.1)=>({type:'number',label,default:value,min,max,step});
// Set by "Uncouple gravity fields" (play/uncouple.js)
export const uncoupledSetting={type:'bool',label:'Gravity uncoupled',default:false,tip:'The pull of this piece is a Gravity Shape of its own now. Switch this off to give the piece its own pull back, and delete the Gravity Shape.',showIf:p=>!!p.props?.gravityUncoupled};
export const orbitSettings={
 blend:{type:'bool',label:'Blend nearby pulls',default:true,tip:'Combine the pulls of same-priority moons in flight. A surface wins at close range.'},
 falloff:number('High altitude fade',.55,0,1,.05),
 drift:{type:'bool',label:'Coast in flight',default:true,tip:'Retain momentum between moons when you release the movement keys.'},
 shots:number('Shot curvature',1,0,3,.1),
 entered:{type:'channel',label:'On capture',default:''}
};
export const moonSettings={
 radial:{type:'bool',label:'Planetary gravity',default:false,tip:'Walk around the moon. Switch off for the original behaviour.'},
 reach:number('Atmosphere (m)',8,1,100,.5),strength:number('Surface pull ×',1,.25,3,.05),
 enemies:{type:'bool',label:'Turn enemies and villagers',default:false,tip:'Enemies, villagers and other characters stand on it as Lad does. In a level from the old game, its own planets still leave villagers alone.'},
 kartOnly:kartOnlySetting,priority:number('Priority',0,-20,20,1),enable:{type:'channel',label:'Only active while ON',default:''},
 ...orbitSettings
};
const {radial,...atmosphere}=moonSettings;
export const terrainOrbit={
 surfaceMoon:{type:'bool',label:'Walk all faces',default:false,tip:'Turn this block into a round-edged planet. Use a thickness of at least 3 m for fast movement.'},
 moonLink:{type:'text',label:'Join planet',default:'',tip:'Give touching blocks the same name, rotation and corner size. Join whole matching faces.'},
 rounding:number('Corner radius (m)',1.6,.1,12,.1),
 ...atmosphere
};

// Blocks that already had "Walk all faces" keep it wherever a level uses it. New work uses "Make into a planet"
// (planetOptions.js), which shares the same pull settings.
const own=new Set(['surfaceMoon','moonLink','rounding']);
for(const [key,spec] of Object.entries(terrainOrbit)){
 terrainOrbit[key]={...spec,showIf:p=>!p.props?.wrapGravity&&!(p.props?.sectionCount>1)&&(!!p.props?.surfaceMoon||!own.has(key)&&(!!p.props?.planet||RIDES.has(p.type))&&!p.props?.gravityUncoupled)};
}
