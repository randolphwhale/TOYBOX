// "Uncouple gravity fields": takes the pull out of a planet and makes it a Gravity Shape piece of its own, in the same place, with
// the same settings and the same motion. The planet stays as solid and as round as it was, and stops pulling.
import {PIPE_PROPS} from './bends.js';
import {GROUND_SETTINGS} from './groundShapes.js';
import {isPlanetoid,planetOf,planetSize,uncoupled} from './surfaceMoon.js';

const FIELD=8; // the Gravity Shape's normal size (parts/gravityShape.js)
const kept=['reach','strength','enemies','priority','enable','blend','falloff','drift','shots','entered'];
// How a planet's own usual values differ from the Gravity Shape's
const moon={falloff:.55,enemies:false};

export const canUncouple=(part,def)=>!!part&&!uncoupled(part)&&(isPlanetoid(part.type)?!part.props?.coreOnly:!!part.props?.planet&&!!planetOf(def,part));

// -> {piece: the planet's new props, field: the new part without an id}, or null when the piece is no planet of this kind
export function uncouple(part,def){
 if(!canUncouple(part,def))return null;
 const p=part.props||{},ball=isPlanetoid(part.type),size=planetSize(def,part),props={shape:ball?'sphere':def.planetKind};
 for(const k of kept){const v=p[k]??(ball?moon[k]:undefined);if(v!==undefined)props[k]=structuredClone(v)}
 if(props.shape==='block'&&+p.planetEdge)props.edge=+p.planetEdge;
 if(+p.thickness)props.thickness=+p.thickness;
 for(const k of props.shape==='pipe'?PIPE_PROPS:Object.keys(GROUND_SETTINGS[props.shape]||{}))if(p[k]!==undefined)props[k]=p[k];
 // A group that moves as one piece has one leader. The field joins the group, and is carried like its other members
 if(p.$group)props.$group=structuredClone(p.$group);
 if(p.$motion&&!(p.$motion.rigid&&p.$group)){props.$motion=structuredClone(p.$motion);delete props.$motion.rigid}
 const field={type:'gravity_shape',pos:[...part.pos],scale:size.map(v=>+(v/FIELD).toFixed(5)),props};
 for(const k of ['rot','yaw'])if(part[k]!==undefined)field[k]=part[k];
 return {piece:{...p,gravityUncoupled:true},field};
}
