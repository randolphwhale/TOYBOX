// Piece definitions load before the actors, so this option must be usable without the ride registry.
const TIP='Only pulls a kart while somebody is driving it, whatever the other settings say. On foot, on a mount or in any other vehicle it is as if this gravity were not there. Hop out on a wall or a ceiling, and Lad and the kart both fall.';
export const kartOnlySetting={type:'bool',label:'Kart-only',default:false,tip:TIP};
