// Simulation-time patterns shared with the Music Room ruler. The meter
// groups beats into bars. It never restarts a block or hazard mid-pattern.
const mod=(n,size)=>(n%size+size)%size;
export const beatNumber=b=>Math.floor(b+1e-9);
export const laneBeats=lane=>lane==='red'||lane==='blue'?2:1;
export function laneSolid(lane,n){
  const first=mod(Math.floor(n/laneBeats(lane)),2)===0;
  return lane==='red'||lane==='yellow'?first:!first;
}
export const beatsLeft=(lane,n)=>laneBeats(lane)-mod(n,laneBeats(lane));
export const cleanPattern=text=>String(text??'').replace(/\s+/g,'');
export const patternAt=(pattern,n)=>pattern.length?pattern[mod(n,pattern.length)]:'';
// Earlier width and depth sliders went up to 16 m, but
// the floor, pins and hurt region all stopped at 12 m. A fresh placement
// can use all 16. Opening or copying an old course must not widen a trap.
export function spikeDimension(props,key){
  const raw=props?.[key],value=raw==null||raw===''||!Number.isFinite(+raw)?2:+raw;
  return Math.max(.5,Math.min(props?.wideGrate===true?16:12,value));
}
// Quarter-beat units also correspond to single piano roll cells.
export function warningSteps(props){
  const lead=props?.warnBeats;
  return typeof lead==='number'&&Number.isFinite(lead)?Math.max(1,Math.min(4,Math.round(lead*4))):2;
}
export function hazardBeat(beat,pattern,lead,flame,result={}){
  const n=beatNumber(beat),f=Math.max(0,beat-n);
  const on=patternAt(pattern,n)==='x';
  // Preserve the two parts' original first damage conditions, with the
  // clock's epsilon at exact boundaries after a tempo change.
  result.hot=on&&(flame?f>.05+1e-9:f>=.05-1e-9);
  result.active=on;
  result.rise=on?Math.min(1,f/.05):0;
  result.warn=!on&&patternAt(pattern,n+1)==='x'&&f>=1-lead-1e-9;
  result.progress=result.warn?Math.max(0,1-(1-f)/lead):0;
  return result;
}
