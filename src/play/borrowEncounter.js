// These four bodies have authored playable forms as well as an encounter.
// Keep the same actors and remaining HP. Moving a borrowed body into a pit
// must never strand the victory condition or its shared token there.
import {Quaternion} from 'three';
import {materialMark,updateMark} from './materialMark.js';

const coach='gloom_headless_coachman',countess='gloom_countess_vesper';
const faces=new Set([coach,countess,'gulch_boiler_twins','gulch_boiler_twin_b']);
export const encounterForm=type=>faces.has(type);

export function beginEncounterTurn(h,e){
 h.encounter=null;
 const type=e.part.type;
 if(!faces.has(type))return;
 const g=h.w.gravity;
 if(!e.gravityFrame)g?.select(e,true);
 const f=e.gravityFrame,ground=e.body.groundCollider;
 const support=f?.orbit?.field??(ground?.original||ground)?.owner;
 const mark=materialMark(e.pos,f?.q??new Quaternion(),support?.pos?support:null);
 h.encounter={mark,yaw:e.yaw};
 // Interrupt outstanding telegraphs. Native AI gets a fresh decision
 // after release, never an unannounced charge, teleport or fan volley.
 if(type===coach||type===countess){
  if(type===coach){
   e.stopAttacks?.();e.guide?.hide();
   e.thrown=false;e.stompBounceOnly=true;
   if(e.rig?.dizzy)e.rig.dizzy.visible=false;
  }else{
   e.dismiss?.();
   if(e.sigil)e.sigil.visible=false;
   if(e.rig?.spell)e.rig.spell.visible=false;
   if(e.rig?.spin)e.rig.spin.rotation.x=0;
   e.nextMirror=null;e.lastShot=0;e.hexClock=0;e.batted=false;
   e.alpha=1;e.setOpacity?.(1);
  }
  e.setState('idle');e.cd=Math.max(1.35,e.cd||0);
  e.stunT=0;e.stompable=false;
 }else if(e.state==='vent'){
  e.setState('walk');
  if(e.rig?.spin)e.rig.spin.rotation.z=0;
 }
}

export function endEncounterTurn(h,e,reason){
 const saved=h.encounter;h.encounter=null;
 if(!saved||e.dead||e.dying||e.alive===false)return;
 const {pos}=updateMark(saved.mark);
 const w=h.w,g=w.gravity;
 const local=g?.inFrame&&g.localVectors?.has(e.pos);
 // Voluntary exits use the same short, harmless rejoin as a patrol.
 // A death or interruption can already be below the fall plane.
 if(reason==='exit'&&!g?.inFrame&&e.pos.y>w.killY+1&&e.pos.distanceToSquared(pos)>.0784)
  e._borrowReturn={start:w.ctx.time,from:e.pos.clone(),elapsed:0};
 // The player may die inside a gravity callback. Only localise a position
 // that the callback will rotate back on unwinding.
 e.pos.copy(pos);
 if(local)e.pos.applyQuaternion(g.inFrame.inv);
 e.body.vel.set(0,0,0);e.body.grounded=false;e.body.groundCollider=null;
 e.yaw=saved.yaw;
 if(!g?.inFrame)g?.select(e,true,{keepFeet:true});
 else e._encounterReturned=true;
 w.ctx.world._refreshOwner?.(e);
 if(!e._borrowReturn){
  const point=g?.inFrame?pos.clone().applyQuaternion(g.inFrame.inv):pos;
  w.ctx.particles?.burst?.('sparkle',point,{color:0xffd578,count:8,frame:saved.mark.rotation,worldFrame:saved.mark.rotation});
 }
}
