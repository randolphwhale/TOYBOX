import largeFit from './largeFit.json' with {type:'json'};
const enlarged=new Set(largeFit);
// Fitted static sections on older pieces. Leave original actor handles first
// wherever a controller animates, enables or otherwise refers to their index.
import { fitSolids } from './scenery.js';
import { box, cyl } from './shapes.js';

const rigid=new Set(`arena_spectator_booth crystal_cluster hub_lamp kart_cup_kiosk kart_lap_board lamp_post night_lamp snowy_pine
circuit_finish finish_line`.split(/\s+/));
const supports=new Set(`collapse_bridge ch_time_gate mv_elevator grind_rail swing_hammer swing_rope wrecking_ball pendulum_axe
zipline ferris_wheel sneak_sentry_tower cannon campfire mg_windmill mg_loop`.split(/\s+/));
// These have contact triggers or animated effects instead of a physical body.
const effects=new Map([
  ['flowers','flower patch'],['firefly_swarm','particles'],['race_ring','checkpoint light'],
  ['kart_item_box','drive-through pickup'],['kart_item_double','drive-through pickup'],
  ['circuit_item_box','drive-through pickup'],['vw_backdrop','parallax background'],
  ['rising_liquid','liquid volume'],['make_trap_boom','proximity trigger'],['make_trap_decoy','temporary lure']
]);
export function coreScenery(part,root,original) {
  const id=part.type;
  if(enlarged.has(id)&&Math.max(...(part.scale||[1]))>2&&(!part.props?.solidity||part.props.solidity==="automatic")&&original?.length&&original.every(c=>c.flags?.solid&&Object.keys(c.flags).length===1)){
    const exact=fitSolids(root);if(exact.length&&exact.length<=96)return exact;
  }
  if(effects.has(id))root.userData.passable=effects.get(id);
  const refs=root.userData.refs;
  if(refs){
    // Arrays in the contact-driven mechanisms contain independently moving
    // blades, bars, dropping boards and cars. Never pin them to frame zero.
    for(const key of ['rots','blades','spins','doms','cars','planks']){
      if(Array.isArray(refs[key]))for(const object of refs[key])
        if(object?.isObject3D)object.userData.passable='moving contact body';
    }
  }
  if(rigid.has(id)||supports.has(id)){
    const add=fitSolids(root);
    if(add.length)return rigid.has(id)?add:[...(original||[]),...add];
  }
  if(id==='rain_cloud') {
    const puffs=fitSolids(root,{bouncy:15});
    if(puffs.length)return puffs;
  }
  if(id==='ch_beat_lift'){
    const w=part.props?.width??2.4, h=(part.props?.steps??4)*(part.props?.step??.8)+.8;
    return [...original,...[-1,1].map(s=>box(.24,h,.24,[s*(w/2+.15),0,0]))];
  }
  if(id==='ch_crusher'||id==='ch_spike_press'){
    const w=part.props?.size??2.4, y=(part.props?.height??4)+w*.66;
    return [...original,box(w*.6,.3,w*.6,[0,y+.6,0]),cyl(.22,.5,[0,y+.2,0])];
  }
  return original;
}
