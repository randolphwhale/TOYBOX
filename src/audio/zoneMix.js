// The in-world listener and the editor map share identical zone geometry.
import {partYaw} from '../core/math.js';
const unit=v=>Math.max(0,Math.min(1,v));
export function zoneFromPart(part){
 const [x,y,z]=part.pos,[w,h,d]=part.scale||[1,1,1];
 return {part,pos:{x,y,z},scale:{x:w,y:h,z:d},round:part.props?.shape==='round',yaw:partYaw(part)};
}
export function edgeOf(zone,p){
 const {pos,scale,yaw,round}=zone;
 const x=p.x-pos.x,z=p.z-pos.z,c=Math.cos(yaw),s=Math.sin(yaw);
 const u=Math.abs(c*x-s*z),v=Math.abs(s*x+c*z);
 const w=2*scale.x,h=2*scale.z;
 return round?(1-Math.hypot(u/w,v/h))*Math.min(w,h):Math.min(w-u,h-v);
}
// Half-extents of the interior full-level contour. An ellipse's edge
// distance is normalized by the smaller radius (see edgeOf). Subtracting
// a fixed distance on both axes would miss that contour on stretched zones.
export function listeningBand(round,halfX,halfZ,props){
 const short=Math.min(halfX,halfZ);
 const inset=props.musicSpatial?short*.5:+props.musicFeather;
 if(!(inset>0&&inset<short))return null;
 if(!round)return [halfX-inset,halfZ-inset];
 const factor=1-inset/short;
 return [halfX*factor,halfZ*factor];
}
export function speakerAt(zone,p,matrix){
 const o=zone.part.props;
 const dx=zone.pos.x-p.x,dz=zone.pos.z-p.z;
 const edge=edgeOf(zone,p);
 const radius=2*Math.min(zone.scale.x,zone.scale.z);
 const amp=unit(edge/radius);
 const gain=amp*amp*(3-2*amp)*unit(+(o.speakerGain??.7));
 const pan=(dx*(matrix?.[0]??1)+dz*(matrix?.[2]??0))/Math.max(1,Math.hypot(dx,dz));
 return {gain,pan:Math.max(-1,Math.min(1,pan)),zone};
}
// Keep only the loudest four simultaneous sources. Prioritize explicitly
// ranked speakers to let makers reserve a voice for an important cue.
export function strongest(list){
 return list.sort((a,b)=>(+b.zone.part.props.musicPriority||0)-(+a.zone.part.props.musicPriority||0)||b.gain-a.gain).slice(0,4);
}
