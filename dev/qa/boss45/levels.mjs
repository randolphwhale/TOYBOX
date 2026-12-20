import {cloud} from './cloud.mjs';
import {champ} from './champ.mjs';
import {carni} from './carni.mjs';
import {dune} from './dune.mjs';
import {frost} from "./frost.mjs";
import {trials,trialLevel} from '../../../src/parts/orbitTrials.js';
import {tide} from './tide.mjs';
import {star} from './star.mjs';
import {gloom} from './gloom.mjs';
import {core} from './core.mjs';
export const specs={...tide,...star,...gloom,...core,...frost,...dune,...carni,...champ,...cloud};
export function mission(id,shape='moon',opts={}){
 const spec={id,shape,...specs[id],...opts};
 const trial=trials.some(([type])=>id===type)?id:'dune_pharaoh_solstice';
 const level=trialLevel(trial,shape);level.name='Extended fight '+id;
 const actor=level.parts.find(a=>a.type===trial);
 if(id!==trial){actor.type=id;actor.props={}}
 if(spec.props)Object.assign(actor.props,spec.props);
 if(spec.wall)level.parts.push({id:'wall',type:'block',pos:[16,-5,-3.5],scale:[11,10,.8],props:{},yaw:0,rot:0});
 if(spec.pace)level.settings.combatPace=spec.pace;
 const gear=level.parts.find(a=>a.type.startsWith('gear_'));
 if(spec.gear)gear.type='gear_'+spec.gear;
 if(spec.recovery)Object.assign(level.ext.view,{injury:true,recovery:spec.recovery});
 spec.prepare?.(level,actor,shape);
 return {spec,level};
}
// Designer profiles use normal equipment and leave boss health unchanged.
// Defaults above remain the primary coverage for all 23 Builder presets.
const builder=(pattern,options={})=>({id:'boss_core',props:{pattern,modules:''},...options});
export const variations={
 rally:{id:'champ_grand_champion',gear:'champ_tennis_racket',counter:true},
 clinic:{id:'champ_coach_klaxon',props:{hp:9,drillCap:1}},
 stadium:{id:'champ_grand_champion',props:{hp:10,poseTime:3.2}},
 brass:{id:'carni_carousel_cavalry',props:{hp:11,charge:4},hand:true,spawns:['carni_cavalry_horse']},
 oracle:{id:'carni_madame_auguri',props:{hp:10},extended:true},
 metronome:{id:'carni_maestro_metronome',props:{gongs:4,arena:8}},
 oldbrass:{id:'carni_maestro_metronome',prepare(level){
  const tube=level.parts.find(x=>x.type==='cylinder');if(tube)delete tube.props.wrapReach;
 }},
 mirror:{id:'dune_pharaoh_solstice',gear:'dune_mirror_shield',mirror:true},
 sundown:{id:'dune_pharaoh_solstice',gear:'gallery_prism',light:true},
 noon:{id:'dune_sundial_sentinel',prepare:null,early:true},
 drain:{id:'dune_dune_leviathan',early:true},
 timeout:{id:'dune_sphinx_of_riddles',props:{time:5},timeout:true},
 wrecker:builder('arena_wrecker',{circle:true}),
 tide:builder('rising_tide',{circle:true}),
 lock:builder('element_lock',{gear:'frost_ember_lantern',circle:true,repeat:21,speed:.43,period:133}),
 device:builder('machine_tender'),
 rope:builder('tug_of_war'),
 prism:{id:'realm_vault_mimic',gear:'gloom_moon_sickle',reveal:true,repeat:44,circle:true},
 sharp:{id:'boss_core',pace:'sharp',props:{pattern:'conductor',modules:'arena_tilt, bullet_spiral, enrage'},circle:true},
 rootsnap:{id:'meadow_boss_rootsnap',wall:true},
 juggernaut:{id:'gulch_overland_juggernaut',wall:true},
 straw:{id:'meadow_boss_strawgantua',climb:true},
 mungo:{id:'stomp_boss_mega_mungo',climb:true},
 moon:{id:'star_hollow_moon',climb:true},
 dread:{id:'tide_drowned_dreadnought',climb:true},
};
