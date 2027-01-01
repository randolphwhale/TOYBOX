// "Uncouple gravity fields": takes the pull out of a planet and makes it a Gravity Shape piece of its own, in the same place, with
// the same settings and the same motion. The planet stays as solid and as round as it was, and stops pulling.
import {PIPE_PROPS} from './bends.js';
import {planetShape} from './planetShapes.js';
import {GROUND_SETTINGS} from './groundShapes.js';
import {middleOf} from './followField.js';
import {isPlanetoid,planetOf,planetSize,rides,uncoupled} from './surfaceMoon.js';

const FIELD=8; // the Gravity Shape's normal size (parts/gravityShape.js)
const kept=['reach','strength','enemies','kartOnly','priority','enable','blend','falloff','drift','shots','entered'];
// How a planet's own usual values differ from the Gravity Shape's
const moon={falloff:.55,enemies:false};

export const canUncouple=(part,def)=>!!part&&!uncoupled(part)&&(isPlanetoid(part.type)?!part.props?.coreOnly:rides(part)&&!!def?.planetKind||!!part.props?.planet&&!!planetOf(def,part));

// Drawn Land and Path Land as a Gravity Shape: the outline goes along, lying round its own middle, and so does the climb, as shares of the
// whole height. -> {shape, size, off: how far its middle lies from where the piece stands, set: its settings}, null for other pieces
export function drawnField(part,def){
 if(def.planetKind!=='drawn')return null;
 const how=planetOf(def,part)?true:'sharp',s=def.planetShape?def.planetShape(part,how):planetShape('drawn',planetSize(def,part),{set:part.props,planet:how});
 const [x,z]=s.at,r=v=>+v.toFixed(3),to=p=>[r(p[0]-x),r(p[1]-z)],{poly,spine,round}=s.drawn;
 return {shape:'drawn',size:s.size,off:middleOf(def,part),set:{cornerR:round,poly:poly.map(to),...(spine?{spine:spine.map(p=>[...to(p),+(p[2]/s.size[1]).toFixed(5)])}:{})}};
}

// -> {piece: the planet's new props, field: the new part without an id}, or null when the piece is no planet of this kind
export function uncouple(part,def){
 if(!canUncouple(part,def))return null;
 const p=part.props||{},ball=isPlanetoid(part.type),own=ball?null:drawnField(part,def),size=own?.size||planetSize(def,part),props={shape:ball?'sphere':own?own.shape:def.planetKind,...own?.set};
 for(const k of kept){const v=p[k]??(ball?moon[k]:undefined);if(v!==undefined)props[k]=structuredClone(v)}
 if(props.shape==='block'&&+p.planetEdge)props.edge=+p.planetEdge;
 if(rides(part))props.holds='inside';
 if(+p.thickness)props.thickness=+p.thickness;
 for(const k of props.shape==='pipe'?PIPE_PROPS:Object.keys(GROUND_SETTINGS[props.shape]||{}))if(p[k]!==undefined&&!own)props[k]=p[k];
 // A group that moves as one piece has one leader. The field joins the group, and is carried like its other members
 if(p.$group)props.$group=structuredClone(p.$group);
 if(p.$motion&&!(p.$motion.rigid&&p.$group)){props.$motion=structuredClone(p.$motion);delete props.$motion.rigid}
 const field={type:'gravity_shape',pos:part.pos.map((v,i)=>own&&i!==1?+(v+own.off[i/2]).toFixed(4):v),scale:size.map(v=>+(v/FIELD).toFixed(5)),props};
 for(const k of ['rot','yaw'])if(part[k]!==undefined)field[k]=part[k];
 return {piece:{...p,gravityUncoupled:true},field};
}
