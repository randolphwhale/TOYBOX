import {trials,trialLevel} from '../../../src/parts/orbitTrials.js';
import {tide} from './tide.mjs';
import {star} from './star.mjs';
import {gloom} from './gloom.mjs';
import {core} from './core.mjs';
export const specs={...tide,...star,...gloom,...core};
export function mission(id,shape='moon',opts={}){
 const spec={id,shape,...specs[id],...opts};
 const trial=trials.some(([type])=>id===type)?id:'dune_pharaoh_solstice';
 const level=trialLevel(trial,shape);level.name='Extended fight '+id;
 const actor=level.parts.find(a=>a.type===trial);
 if(id!==trial){actor.type=id;actor.props={}}
 if(spec.props)Object.assign(actor.props,spec.props);
 const gear=level.parts.find(a=>a.type.startsWith('gear_'));
 if(spec.gear)gear.type='gear_'+spec.gear;
 if(spec.recovery)Object.assign(level.ext.view,{injury:true,recovery:spec.recovery});
 spec.prepare?.(level,actor,shape);
 return {spec,level};
}
