// Original eight-bar Music Room example. No recordings or external samples.
// The two melodic lanes share a beat. The greenhouse crossfade leaves the
// walking bass and drum bus untouched.
import {freshScore,lane,cleanScore} from '../../audio/score.js';

export function gardenScore(){
  const s=freshScore('Clockwork Garden');
  s.credit='Toybox · Music Room';
  s.bpm=112;s.swing=.06;s.order=[0,1,0,2];
  const instrument=(voice,title,volume,settings={})=>({...lane(voice),title,volume,...settings});
  const lead=instrument('marimba','Footpath',.85,{role:'area',layer:'Glasshouse',invert:true,pan:-.16,room:.18});
  const glass=instrument('celesta','Glass bells',.63,{role:'area',layer:'Glasshouse',pan:.18,echo:.15,room:.27});
  const bass=instrument('sub','Walking bass',.74,{filter:1900});
  const drums=instrument('drum','Hand drums',.55,{role:'intensity',pan:.06,room:.12});
  const strings=instrument('pizz','Plucked chords',.43,{pan:.25,room:.25});
  const night=instrument('custom','Night garden',.35,{
    role:'night',shape:'triangle',attack:.17,release:.5,detune:-6,vibrato:.19,filter:2600,noise:.07,room:.3
  });
  s.tracks=[lead,glass,bass,drums,strings,night];
  const melody=[
    [[0,4,3],[3,7,1],[4,9,2],[6,7,2],[8,4,3],[11,2,1],[12,0,2],[14,2,1.5],
     [16,4,4],[21,7,1],[22,9,2],[24,12,3],[27,9,1],[28,7,3]],
    [[0,9,3],[4,12,2],[6,9,2],[8,7,2],[10,4,2],[12,5,3],[15,4,1],
     [16,2,3],[20,7,4/3],[21+1/3,9,4/3],[22+2/3,7,4/3],[24,4,2],[26,2,2],[28,-1,2],[30,2,2]],
    [[0,9,3],[3,7,1],[4,5,3],[7,4,1],[8,2,3],[12,7,3],
     [16,4,2],[18,2,2],[20,0,6],[27,-5,1],[28,0,5]]
  ];
  const harmony=[
    [[-24,0,4,7],[-15,-3,0,4],[-19,5,9,12],[-17,2,7,11]],
    [[-15,-3,0,4],[-19,5,9,12],[-22,2,5,9],[-17,2,7,11]],
    [[-19,5,9,12],[-17,2,7,11],[-24,0,4,7],[-24,0,4,7]]
  ];
  for(let p=0;p<melody.length;p++){
    const put=(l,t,pitch,length,velocity=1)=>{
      const step=Math.floor(t);l.notes.push({pattern:p,pitch,step,length,velocity,delay:t-step});
    };
    for(const [step,key,length] of melody[p]){
      put(lead,step,key,length,step%4===0?1:.77);
      put(glass,step,key+12,length*.88,step%4===0?.85:.67);
    }
    for(const [k,[root,...chord]] of harmony[p].entries()){
      const step=k*8;
      put(bass,step,root,5.5,.95);
      put(bass,step+6,root+7,1.4,.65);
      put(night,step,root+12,7,.6);
      for(const n of chord)put(strings,step+2,n,2,.64);
      put(glass,step+5.5,chord[2],1.5,.46);
      put(drums,step,0,1,.8);
      put(drums,step+2,k%2?3:2,1,.55);
      put(drums,step+4+1/12,1,1,.64);
      put(drums,step+6,k%2?5:6,1,.46);
      if(k===3)put(drums,step+7,3,1,.62);
    }
    strings.gainMap.push({pattern:p,step:0,value:.84},{pattern:p,step:16,value:1.18},{pattern:p,step:30,value:.76});
  }
  s.markers=[
    {id:'door',pattern:0,step:0,name:'Garden gate',channel:''},
    {id:'window',pattern:1,step:0,name:'Window',channel:''},
    {id:'return',pattern:2,step:16,name:'Home',channel:''}
  ];
  drums.id=s.tapLane='drums';
  return cleanScore(s);
}
