// Keep only live Web Audio sources. Ending, seeking or replacing a deck
// releases its own sources, including notes that were scheduled ahead.
const destinations=new WeakMap();
export function voiceBank(){
  const live=new Map();
  return {
    get size(){return live.size},
    bind(node){destinations.set(node,live);return node},
    cancel(at,fade=0,upcomingOnly=false){
      for(const [node,start] of live){
        if(upcomingOnly&&start<at)continue;
        try{node.stop(start<at?at+fade:at)}catch{}
        try{if(!fade||start>=at)node.disconnect()}catch{}
        live.delete(node);
      }
    }
  };
}

export function rememberVoice(out,node,start){
  const live=destinations.get(out);
  if(!live)return;
  live.set(node,start);
  node.onended=()=>{live.delete(node);node.onended=null};
}

// Segmented ramps are interruptible on every supported browser, including
// implementations without cancelAndHoldAtTime. A new target samples the live
// value before cancelling. Equal power is for unrelated sources only.
export function rideGain(param,now,at,end,seconds,power=false){
  const initial=Number.isFinite(param.value)?param.value:0;
  param.cancelScheduledValues(now);
  param.setValueAtTime(initial,now);
  if(at>now)param.setValueAtTime(initial,at);
  const n=power?16:1;
  for(let k=1;k<=n;k++){
    const progress=k/n;
    const p=power?(end>initial?Math.sin(progress*Math.PI*.5):1-Math.cos(progress*Math.PI*.5)):progress;
    param.linearRampToValueAtTime(initial+(end-initial)*p,at+Math.max(.008,seconds)*progress);
  }
}

export function laneMix(lane,inputs){
  if(!inputs||lane.role==='always')return 1;
  const raw=lane.role==='area'?
    inputs.areas?.[lane.layer||'Garden']:inputs[lane.role];
  const level=Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):0;
  return lane.invert?1-level:level;
}
