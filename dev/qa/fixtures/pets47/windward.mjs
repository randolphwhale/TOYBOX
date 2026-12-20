// Original two-stop playable exercise. Rebuild the downloadable game through
// the public project writer in pets47.mjs. Everything below is maker data.
const starters=['tumblet','heximp','deckcrab'];
const moves={
  tumblet:['petal_flick','pulled_punch','clover_luck','nectar_sip','tendril_lash'],
  heximp:['cinder_flick','pulled_punch','kindle','shade_poke','ember_bite'],
  deckcrab:['splash_shot','pulled_punch','shell_up','jet_dart','foam_stream']
};
const lessons=ids=>ids.map((id,i)=>({id,lv:[1,2,3,4,6][i]}));
const evolutions={tumblet:{emberoll:6,budroll:6},heximp:{scorchimp:6,charmimp:6},deckcrab:{snapclaw:6,pearlcrab:6}};

function coast(final){
  const parts=[];
  const put=(type,x,z,props={},yaw=0,scale=[1,1,1],y=1,id='club-'+parts.length)=>{
    const p={type,pos:[x,y,z],rot:0,yaw,scale,props,id};
    if(type==='bt_trainer'||type==='bt_leader'||type==='bt_static')p.$pid=id;
    parts.push(p);
    return p;
  };
  const deck=(x,z,w,d)=>put('ground_slab',x,z,{},0,[w/8,1,d/8],0);
  // Twin headlands with a landing stage and sheltered coves on either side.
  deck(0,8,28,20);
  put('plank_bridge',final?-3:3,-5,{},0,[2.34,1,1],.7);
  deck(0,-18,28,20);
  put('start',0,14,{},180);
  const side=final?-1:1;
  for(const x of [-13,13]) for(const z of [13,4,-12,-22]){
    put('rock',x,z+1.8,{},0,[1.1,.8,1.1]);
    put('tree',x-side,z,{},0,[1.25,1.25,1.25]);
    put('flowers',x-Math.sign(x)*2,z+1);
  }
  for(const x of [-8,-5,-2,1,4,7,10]){
    put('fence',x,17.2,{},0,[1.5,1,1]);
    put('fence',-x,-27.3,{},180,[1.5,1,1]);
  }
  const pennants=final?['#ffce4b','#d05263']:['#159da1','#3e63b6'];
  put('tower',side*9,-24.5,{},0,[.87,1,.87]);
  put('tower_roof',side*9,-24.5,{color:pennants[1]},0,[.87,.87,.87],6.87);
  for(const [i,x] of [.45,5.55].entries()){
    put('banner',x*side,-1.45,{color:pennants[i]},i?180:0,[.94,.94,.94]);
    put('lamp_post',x*side,-8.65,{color:'#ffe7a3'},0,[.68,.68,.68]);
  }
  put('banner',side*6.1,-22,{color:pennants[0]},0,[1.38,1.38,1.38]);
  if(final)put('banner',side*5,-23.6,{color:pennants[1]},0,[1.18,1.18,1.18]);
  for(const [x,z] of [[6,14],[-7,15],[-4,6],[9,4],[-10,-20],[8,-18],[-9,-14],[5,-23]])put('flowers',x*side,z);
  for(const [x,z] of [[2,8],[3,4],[3,.5],[3,-4],[3,-9],[2,-13]])put('coin',x*side,z,{},0,[1,1,1],1.35);
  put('bt_healer',-8*side,10,{name:final?'Beacon pool':'Skipper’s pool'},90*side);
  put('bt_storage',-8*side,6,{},90*side);
  put('bt_zone',-8*side,-12.5,{name:final?'Spindrift':'Poolside',style:'roaming',pets:final?'Flitwing 40 4-5, Tumblet 25 4-5, Deckcrab 35 4-5':'Deckcrab 45 2-3, Heximp 35 2-3, Tumblet 20 2-3',density:3,befriend:'easy'},0,[1,1,.8]);
  put('bt_arena',0,-20,{},180);
  put('signpost',4*side,12,{text:final?'Visit the pool before you meet Rue.':'Pick a pet. Follow the coins to Nix.'});
  put('bt_world_pet',9*side,10,{species:final?'Cometpup':'Flitwing',shimmer:true,watch:true});
  put('bt_world_pet',10*side,-18,{species:final?'Blazetail':'Pearlcrab',watch:true});
  let name,objective;
  const battle={v:1,tools:{treat:8,spicy_treat:3,sweet_treat:3,net:2,feast:2},bag:{potion:3,super_potion:1,revive_bell:1,tonic:2}};
  if(!final){
    put('bt_starter',0,9,{autoOffer:true,level:5,pet1:'Tumblet',pet2:'Heximp',pet3:'Deckcrab'},0);
    put('rpg_companion_recruit',-4,12,{key:'ivy',name:'Ivy',archetype:'herbalist',training:'choose',xpShare:1,wander:0});
    name='Nix';objective='Win the trial against Nix';
    put('bt_trainer',0,-12,{name,title:'Signal keeper',challenge:'talk',sight:0,cls:'star',ai:'rookie',party:'Cometpup 3',intro:'Look up. That flash is my little comet!',win:'Your first pennant! Come back for my two-pet race.',reward:10,rewardItem:'potion',rematch:true,rematchSky:'downpour',rematchParty:'Deckcrab 5, Cometpup 6',rematchPlan:'Watch the current. Deckcrab goes first, then Cometpup races home.',rematchCoins:3},0,[1,1,1],1,'windward-nix');
  }else{
    battle.rules={evolution:'manual',levelCap:9,species:{deckcrab:{levelCap:7,benchRate:1}}};
    battle.learnsets={deckcrab:lessons(['splash_shot','pulled_punch','drench','shell_up','undertow'])};
    put('signpost',-4,6,{text:'Local rules. Open Pet party to choose a form at level 6. A Deckcrab can sit out and still earn its full share.'});
    put('bt_static',-8,4,{species:'Deckcrab',level:5,befriend:'easy',shimmer:true},0,[1,1,1],1,'windward-crab');
    put('bt_healer',-9,-11,{name:'Breakwater pool'},90);
    name='Captain Rue';objective='Earn the Windward Badge from Captain Rue';
    put('bt_leader',0,-12,{name,title:'Windward captain',challenge:'talk',sight:0,ai:'clever',type:'gale',gimmick:false,party:'Flitwing 4, Cometpup 5',intro:'When the wind turns, will you take cover or fly?',win:'Two pennants! Sail with us whenever you like.',badgeName:'Windward Badge',reward:35,rematch:true,
      rematchParty:'Flitwing 6, Pearlcrab 7',rematchCoins:7,
      rematchPlan:'The sea breeze returns. Expect Flitwing and a kelp gardener.'},0,[1,1,1],1,'windward-rue');
  }
  const flag=final?'club_badge':'club_trial';
  return {version:1,name:final?'Two pennants':'First light',franchise:'meadow',
    settings:{sky:final?'sunset':'day',killY:-20,timeLimit:0,gravity:1,objectiveMode:'all',
      objectives:[{type:'flag',tag:flag,group:final?'Second pennant':'First pennant',label:objective,optional:false}]},
    ext:{battle,
      ...(final?{rpg:{advancement:{rates:{story:.5},heroes:{pip:{stats:{grit:{base:6}}}}}}}:{}),
      rules:[{id:'finish',name:objective,when:{on:'battleWon',group:name},then:[
        {do:'setGameFlag',flag},{do:'giveXp',n:80},{do:'win'}]}]},
    parts};
}

export function windward(){
  return {
    id:'windward-club-47',title:'Windward Club',author:'Toybox',start:'jetty',saveSlots:3,
    titleScreen:{logo:'Windward Club',sub:'Two pennants by the sea',style:'chunky',color:0x60ded2,color2:0x35579e,particles:'stars',pressStart:true},
    levels:{jetty:coast(false),cape:coast(true)},
    worlds:[{id:'shores',name:'The two shores',select:'order',levels:['jetty','cape']}],
    unlocks:[{target:'cape',needs:{cleared:'jetty'}}],
    systems:{battle:true,rpg:{startPoints:4,map:false,advancement:{
      companions:{mode:'choose'},rates:{quest:1.5},stats:{grit:{cost:2,limit:3},spark:{base:4}},
      heroes:{pip:{stats:{might:{base:5}}}}
    }}},
    options:{lives:0,onFinish:'credits',savesWhen:'clear+hub',
      learnsets:Object.fromEntries(starters.map(id=>[id,lessons(moves[id])])),evolutions,
      petGrowth:{evolution:'ask',recall:true,raising:true,training:true,trainerRate:3.5,curve:.75,levelCap:10,species:{cometpup:{curve:.6},tumblet:{call:[0,4,7,12]}}},
    },
    story:{quests:[{id:'signal',name:'Coins on the tide',summary:'Follow the coins to Nix. Invite Ivy by the pedestals if you want a companion.',
      autoStart:true,steps:[{type:'collect',id:'trail',item:'coin',n:3}],rewards:{xp:40,stat:1}}]},
    credits:{sections:[{title:'Two pennants',names:['Captain Rue hangs them from the mast.','Nix starts counting down to the next race.','You have a place on the team.']}]}};
}
