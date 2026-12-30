// "Kart-only" on a gravity field (w, 30 Dec 2026): it pulls a kart with somebody driving it, and nothing else. Whoever hops out is in
// a world without that field, and so is the kart that he leaves behind, so that it comes down with him and he can get back in.
import {rideGroup} from '../systems/rideGroups.js';

export const isKart=e=>!!e&&(e.isKart===true||e.vehicleClass==='kart'||rideGroup(e.def)==='kart');
// Is it a kart that is being driven, or whoever drives one? A shot belongs with whoever fired it, as he was when he fired
export function inKart(e){
 if(e.inKart!==undefined)return e.inKart; // a look ahead on somebody's behalf (gravity.js, laneReturn.js)
 if(e.mounted)return isKart(e.mounted);
 if(e.isProjectile||e._gravityProjectile){const by=e.owner||e.spawner;return e._fromKart??=!!by&&by!==e&&!by.isProjectile&&inKart(by)}
 return !!e.isKartRacer||isKart(e)&&!!e.ridden;
}
// Everything a field of that kind has nothing to do with
export const holds=(settings,e)=>!settings.kartOnly||inKart(e);

export const TIP='Only pulls a kart while somebody is driving it, whatever the other settings say. On foot, on a mount or in any other vehicle it is as if this gravity were not there. Hop out on a wall or a ceiling, and Lad and the kart both fall.';
export const kartOnlySetting={type:'bool',label:'Kart-only',default:false,tip:TIP};
