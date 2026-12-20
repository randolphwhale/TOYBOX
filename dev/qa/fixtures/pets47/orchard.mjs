// Original one-level lesson on encounter conditions. No custom code runs in
// play. Two floor switches, a Weather Machine, a patch of grass and rules.
export function signalOrchard(){
  const parts=[];
  function put(type,x,z,props={},scale=[1,1,1],y=1,yaw=0){
    parts.push({type,id:'orchard-'+parts.length,pos:[x,y,z],yaw,rot:0,scale,props});
  }
  put('ground_slab',0,0,{},[3.5,1,4],0);
  put('start',0,12,{},[1,1,1],1,180);
  put('bt_starter',0,7.8,{level:6,autoOffer:true,pet1:'Tumblet',pet2:'Heximp',pet3:'Flitwing'});
  put('signpost',-3.8,10.8,{text:'Pick a friend, then step on both switches. Walk through the grass and offer a Deckcrab a Golden Treat.'});
  put('bt_healer',8.8,9.4,{name:'The wishing well'},[1,1,1],1,-45);
  put('bt_storage',-9.4,9.4,{},[1,1,1],1,45);
  put('weather_machine',-8,3,{channel:'A',onKind:'rain',offKind:'level',intensity:.8});
  put('switch',-5,3,{channel:'A',mode:'toggle',trigger:'step'});
  put('switch',5,3,{channel:'B',mode:'toggle',trigger:'step'});
  put('signpost',7.5,3,{text:'This bell calls only Deckcrabs in the rain. On dry days it sends everyone home.'});
  put('bt_zone',0,-7,{name:'Lantern grass',style:'hidden',pets:'Tumblet 3, Heximp 1',levels:'3-4',
    schedule:'dusk > multiply > Heximp 3; rain > add > Deckcrab 2; signal:B !rain > close; signal:B rain > replace > Deckcrab 1 3-4',
    encounterOrder:'listed',rate:100,befriend:'easy',shimmer:6},[2.25,1,1.5]);
  for(const side of [-1,1]){
    for(const z of [12,6,0,-5,-10,-14]){
      put('tree',12*side,z,{},[1.1,1.1,1.1]);
      put('flowers',10.7*side,z-.35);
    }
    put('banner',3.4*side,1.1,{color:side<0?'#4fa7ee':'#fa9669'});
    put('lamp_post',8.6*side,-.6);
    put('lamp_post',8.6*side,-13.8);
    put('rock',11*side,3.2);
    for(const x of [1.5,4.5,7.5,10.5])put('fence',x*side,-15,{},[1.45,1,1]);
    for(const [x,z] of [[3.7,7.8],[4.5,5.5],[2,3],[3.6,3]])put('coin',x*side,z,{},[1,1,1],1.36);
  }
  for(let z=0;z>=-12;z-=2)put('coin',0,z,{},[1,1,1],1.5);
  const flag='orchard_crab';
  const label='Befriend a Deckcrab in Lantern grass';
  const note=(id,channel,on,text)=>({id,name:text,when:{on:on?'channelOn':'channelOff',channel},then:[{do:'toast',text}]});
  return {version:1,name:'Signal Orchard',franchise:'meadow',
    settings:{sky:'sunset',timeLimit:0,killY:-20,seed:'orchard',
      calendar:{source:'story',date:'2026-09-04',start:18},weather:{kind:'clear'},
      objectiveMode:'all',objectives:[{type:'flag',tag:flag,group:'Lantern grass',label,optional:false}]},
    ext:{battle:{v:1,tools:{golden:12,treat:12},bag:{potion:3},rules:{levelCap:10}},
      rules:[note('rain','A',true,'Rain! Deckcrabs have arrived.'),
        note('dry','A',false,'The sun is back. Deckcrabs head home.'),
        note('ring','B',true,'Bell on. Only Deckcrabs will answer. They need rain.'),
        note('quiet','B',false,'Bell off. The meadow is open again.'),
        {id:'deckhand',name:label,when:{on:'petBefriended',group:'Deckcrab'},then:[{do:'setGameFlag',flag},{do:'win'}]}]},
    parts};
}
