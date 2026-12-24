// Gravity Shape: a planet's pull as a piece of its own, with nothing solid in it. Put it round anything that is solid, or turn it
// outward to walk on the inside of something hollow. "Uncouple gravity fields" (play/uncouple.js) makes one from a planet.
import {GravityPart} from './gravity.js';
import {terrainOrbit} from './orbitSettings.js';
import {FIELD_SHAPES,FLAT_WAYS,canTurnOutward,fieldShape} from '../play/fieldShapes.js';
import {planetShape} from '../play/planetShapes.js';
import {planetSize} from '../play/surfaceMoon.js';
import {fieldLook} from '../gfx/fieldLook.js';

export const FIELD_SIZE=8; // metres at normal size, on every side
const size=[FIELD_SIZE,FIELD_SIZE,FIELD_SIZE];
const flat=p=>p.props?.shape==='flat',hollow=p=>canTurnOutward(p.props?.shape||'ball')&&!!p.props?.outward;
const pull=k=>{const {showIf,...spec}=terrainOrbit[k];return spec};
const props={
 shape:{type:'select',label:'Shape',default:'ball',options:FIELD_SHAPES.map(([value,label])=>({value,label})),tip:'Lad is pulled toward the nearest part of this shape. Pick the one closest to what he walks on. Round shapes use the shorter of their two sides.'},
 toward:{type:'select',label:'Pull toward',default:'down',options:Object.keys(FLAT_WAYS),tip:'In the piece\'s own directions, so it turns with the piece.',showIf:flat},
 outward:{type:'bool',label:'Pull outward',default:false,tip:'For walking on the inside of something: Lad is pulled away from the middle, against the nearest wall. It works inside the shape only. A Log is an open pipe: its round wall pulls and its ends do not.',showIf:p=>canTurnOutward(p.props?.shape||'ball')},
 open:{type:'bool',label:'Open ends',default:false,tip:'For a square tunnel: its floor, sides and ceiling pull, and its front and back do not.',showIf:p=>p.props?.shape==='block'&&!!p.props?.outward},
 edge:{type:'number',label:'Edge rounding (m)',default:0,min:0,max:32,step:.1,tip:'How gently the pull turns round an edge. Zero picks it from the size.',showIf:p=>p.props?.shape==='block'&&!p.props?.outward},
 reach:{...pull('reach'),default:10,showIf:p=>!flat(p)&&!hollow(p)},
 strength:pull('strength'),enemies:{...pull('enemies'),default:true},priority:pull('priority'),enable:pull('enable'),
 blend:pull('blend'),falloff:{...pull('falloff'),default:.2,showIf:p=>!flat(p)&&!hollow(p)},drift:pull('drift'),shots:pull('shots'),entered:pull('entered')
};

// What the maker sees: gfx/fieldLook.js
function guide(part,kit){
 const g=kit.group(),k=(part.scale||[1,1,1]).map(v=>Math.abs(+v)||1),real=planetSize({size},part),field=fieldShape(part,real);
 const round=field.hollow&&['ball','donut','acorn'].includes(field.kind)?planetShape(field.kind,real):null; // a hollow ball, ring or acorn has the skin of the plain one
 g.add(fieldLook(field,k,{reach:part.props?.reach??10,body:round}));g.userData.editorOnly=true;return g;
}

export default [{
 id:'gravity_shape',label:'Gravity Shape',category:'contraptions',tier:0,size,scaleMode:'xyz',scaleLimits:[.1,60],isVolume:true,
 description:'A pull with nothing solid in it: flat, or shaped like a ball, block, log, ring, cone, disc, acorn, arch, tunnel, half-pipe or loop. Put it round something solid to walk all the way round that, or turn it outward to walk on the inside of a room, a pipe or a hollow ball. It can move, turn and be switched like any other piece.',
 tags:['gravity','planet','field','orbit','magnet','inside','hollow'],props,buildMesh:guide,colliders:()=>[],create:(p,c)=>new GravityPart(p,c)
}];
