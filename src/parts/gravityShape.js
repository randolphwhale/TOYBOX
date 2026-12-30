// Gravity Shape: a planet's pull as a piece of its own, with nothing solid in it. Put it round anything that is solid, or turn it
// outward to walk on the inside of something hollow. "Uncouple gravity fields" (play/uncouple.js) makes one from a planet.
import {GravityPart} from './gravity.js';
import {terrainOrbit} from './orbitSettings.js';
import {FIELD_SHAPES,FLAT_WAYS,canTurnOutward,fieldShape} from '../play/fieldShapes.js';
import {planetShape} from '../play/planetShapes.js';
import {planetSize} from '../play/surfaceMoon.js';
import {partYaw} from '../core/math.js';
import {BENDS,PIPE_SETTINGS} from '../play/bends.js';
import {GROUND_SETTINGS} from '../play/groundShapes.js';
import {followShapes} from '../play/followField.js';
import {fieldLook} from '../gfx/fieldLook.js';

export const FIELD_SIZE=8; // metres at normal size, on every side
const size=[FIELD_SIZE,FIELD_SIZE,FIELD_SIZE];
const flat=p=>p.props?.shape==='flat',hollow=p=>canTurnOutward(p.props?.shape||'ball')&&!!p.props?.outward;
const pull=k=>{const {showIf,...spec}=terrainOrbit[k];return spec};
const props={
 shape:{type:'select',label:'Shape',default:'ball',options:FIELD_SHAPES.map(([value,label])=>({value,label})),tip:'Lad is pulled toward the nearest part of this shape. "Follow the piece" takes the shape of whatever solid pieces lie inside it, and moves along with them. With none inside, it is a ball.'},
 toward:{type:'select',label:'Pull toward',default:'down',options:Object.keys(FLAT_WAYS),tip:'In the piece\'s own directions, so it turns with the piece.',showIf:flat},
 outward:{type:'bool',label:'Pull outward',default:false,tip:'For walking on the inside of something: Lad is pulled away from the middle, against the nearest wall. It works inside the shape only. A Log is an open pipe: its round wall pulls and its ends do not.',showIf:p=>canTurnOutward(p.props?.shape||'ball')},
 open:{type:'bool',label:'Open ends',default:false,tip:'For a square tunnel: its floor, sides and ceiling pull, and its front and back do not.',showIf:p=>p.props?.shape==='block'&&!!p.props?.outward},
 edge:{type:'number',label:'Edge rounding (m)',default:0,min:0,max:32,step:.1,tip:'How gently the pull turns round an edge. Zero picks it from the size.',showIf:p=>p.props?.shape==='block'&&!p.props?.outward},
 thickness:{type:'number',label:'Thickness (m)',default:0,min:0,max:32,step:.1,tip:'How thick the bent strip is. Zero picks it from the size.',showIf:p=>BENDS.includes(p.props?.shape)},
 holds:{type:'select',label:'Pulls',default:'all',options:[{value:'all',label:'All round'},{value:'inside',label:'Round the inside'}],tip:'All round: Lad can stand on every side of the loop. Round the inside: he is only held where he runs through it, as on a Loop that was just placed.',showIf:p=>p.props?.shape==='loop'},
 ...Object.fromEntries(Object.entries(PIPE_SETTINGS).map(([k,s])=>[k,{...s,showIf:p=>p.props?.shape==='pipe'}])),
 ...Object.fromEntries(Object.entries(GROUND_SETTINGS).flatMap(([kind,all])=>Object.entries(all).map(([k,s])=>[k,s.hidden?s:{...s,showIf:p=>p.props?.shape===kind}]))),
 reach:{...pull('reach'),default:10,showIf:p=>!flat(p)&&!hollow(p)},
 strength:pull('strength'),enemies:{...pull('enemies'),default:true},kartOnly:pull('kartOnly'),priority:pull('priority'),enable:pull('enable'),
 blend:pull('blend'),falloff:{...pull('falloff'),default:.2,showIf:p=>!flat(p)&&!hollow(p)},drift:pull('drift'),shots:pull('shots'),entered:pull('entered')
};

// What the maker sees: gfx/fieldLook.js
// around: the level's other pieces (the editor), for a field that follows some of them
function guide(part,kit,around,getDef){
 const on=around?followShapes(part,around,getDef):[];
 if(on.length){
  // In metres and in the world's directions, whatever the size and the turn of the field piece itself
  const g=kit.group(),flat=kit.group(),turn=kit.group();g.add(flat);flat.add(turn);
  flat.scale.set(...(part.scale||[1,1,1]).map(v=>1/(Math.abs(+v)||1)));turn.rotation.y=-partYaw(part);
  for(const {part:p,shape} of on){
   const one=fieldLook(shape,[1,1,1],{reach:part.props?.reach??10});
   one.position.set(...p.pos.map((v,i)=>v-part.pos[i]));one.rotation.y=partYaw(p);turn.add(one);
  }
  g.userData.editorOnly=true;return g;
 }
 const g=kit.group(),k=(part.scale||[1,1,1]).map(v=>Math.abs(+v)||1),real=planetSize({size},part),field=fieldShape(part,real);
 const round=field.hollow&&['ball','donut','acorn'].includes(field.kind)?planetShape(field.kind,real):null; // a hollow ball, ring or acorn has the skin of the plain one
 g.add(fieldLook(field,k,{reach:part.props?.reach??10,body:round}));g.userData.editorOnly=true;return g;
}

export default [{
 id:'gravity_shape',label:'Gravity Shape',category:'contraptions',tier:0,size,scaleMode:'xyz',scaleLimits:[.1,60],isVolume:true,
 description:'A pull with nothing solid in it: flat, or shaped like a piece it is put round, a ball, block, log, ring, cone, disc, acorn, arch, tunnel, half-pipe or loop. Put it round something solid and it takes that shape by itself, so that Lad can walk all the way round it, inside and out. Pick a shape for a pull of your own, or turn it outward to walk on the inside of a room, a pipe or a hollow ball. It can move, turn and be switched like any other piece.',
 tags:['gravity','planet','field','orbit','magnet','inside','hollow'],props,buildMesh:guide,colliders:()=>[],create:(p,c)=>new GravityPart(p,c)
}];
