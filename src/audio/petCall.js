import {lane} from './score.js';

// Four notes are enough to quote a starter in another tune. The shelf
// remembers only the most recent call this session. No save is touched.
let latest=null;
const valid=notes=>Array.isArray(notes)&&notes.length===4&&
  notes.every(n=>Number.isInteger(n)&&n>=-36&&n<=48);
export function petCall(rec,battle) {
  if(!rec?.species)return null;
  const chosen=valid(rec.call)?rec.call:battle?.training?.call?.(rec.species);
  if(valid(chosen))return chosen.slice();
  const tones=[0,2,4,7,9,12,14];
  let hash=0;
  for(const char of String(rec.species))hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0;
  const first=hash%3;
  return [tones[first],tones[3+((hash>>>5)%3)],tones[2+((hash>>>11)%5)],tones[first]];
}
export function callScore(rec,battle,bpm=112,sig=4){
  const notes=petCall(rec,battle);
  if(!notes)return null;
  const lane1=lane('vibes');
  lane1.room=.15;
  lane1.notes=notes.map((pitch,i)=>({
    pattern:0,pitch,step:[0,2,3,6][i],velocity:[.8,.5,.65,.92][i],length:[1.9,1,2.25,4][i]
  }));
  return {version:2,name:String(rec.nickname||rec.species).slice(0,29)+' · Pet call',
    bpm,sig,tracks:[lane1],order:[0],markers:[]};
}
export function rememberCall(rec,battle,bpm,sig){
  const score=callScore(rec,battle,bpm,sig);
  if(score)latest=score;
  return score;
}
export const capturedCall=()=>latest?JSON.parse(JSON.stringify(latest)):null;
