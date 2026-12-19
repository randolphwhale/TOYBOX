// A circuit of paired captains. Every encounter, reward and exit is authored as maker data.
import { LevelBuilder } from '../_shared/build.js';
import { battleRoute, rpgQuest, cardClub, viewPreset } from '../_shared/kitblocks.js';
import { dialogue } from '../_shared/story.js';
export const meta = { id:'tb-palbound', title:'Palbound: the Sixteen Rings' };

// Town, road, colours, card rivals, landmarks, field reports.
const RINGS = [
  ['Thimblewick','Clover Mile','#81c969','#efac64','nan_thimble','dame_hollis','Apple Bell','Baker’s Lamp','The oven grew flowers this morning. Someone switched the sacks of flour and seeds.'],
  ['Copper Quay','Rainrail Crossing','#54accd','#ffda62','scupper_jo','zed9','Fog Beacon','Lightning Rod','At low tide the streetlights blink in time with the boats. Try counting the flashes.'],
  ['Glaze Top','Ribbon Glacier','#a8dce9','#7997dc','yorrin','cadet_wren','Ice Needle','Weather Vane','The wind has carried our mail uphill for years. Nobody knows how to send a reply.'],
  ['Sandwheel','Sundial Canyon','#e5b668','#c97743','keeper_anhet','tock_maldoon','Sun Dial','Mine Lantern','We mend clocks here. You would be amazed how much sand fits in a watch.'],
  ['Mosslight','The Fossil Walk','#65ae99','#a482cd','miss_wickery','gran_raptor','Ghost Lantern','Amber Egg','The fossils leave tracks at night. Our museum has had to learn to take attendance.'],
  ['Pepper Park','Sugar Rush Run','#e88e99','#ffcc8b','coach_bellweather','chef_ladle','Cup Stand','Toffee Kiln','They held the relay with a stick of toffee. Nobody could let go.'],
  ['Paper Heights','Folded Flyover','#a9b3ca','#ed755b','crease','big_marla','Paper Crane','Tower Light','The city plan blew off a desk. We built the streets where the creases landed.'],
  ['Starcall','Moonlit Midway','#8577bd','#f29cce','fandango','ensign_quill','Lucky Star','Observatory','Our last carousel horse bolted into the sky. Look up and you can still see it running.'],
];
// Trainer, speciality, franchise, field species, partner, technique. Species are plain editable names.
const crews = [
  ['Rosalind','bloom','meadow','Tumblet Digby Flitwing','Budroll','Root weave'],
  ['Pyre','ember','realm','Heximp Slimelet Gobbin','Scorchimp','Kindle'],
  ['Marisol','brine','tide','Deckcrab Dartle Urchlet','Pearlcrab','Ferry'],
  ['Volta','spark','volt','Volthound Courierbot Dataleech','Glowhound','Charge'],
  ['Borealis','frost','frost','Nipfox Snowkit Cragmot','Fangfox','Ice bridge'],
  ['Zephyrine','gale','cloud','Puffling Propimp Gustsprite','Squallpuff','Gust'],
  ['Sahir','sand','dune','Canopip Sunwisp Lapisbat','Lotusurn','Tunnel'],
  ['Cogsworth','gear','gulch','Rattlecoil Minebat Tumblethorn','Boilercoil','Wind up'],
  ['Nocturne','gloam','gloom','Pumpkhop Waxwick Shylight','Polterwick','Ghost light'],
  ['Talon','primal','fern','Compy Fernling Sabrecub','Frondraptor','Vine swing'],
  ['Brawna','grit','champ','Puckpup Hurdlet Birdie','Hattrick','Heave'],
  ['Bonbon','sugar','crumb','Sugarmite Wobblet Peapod','Nectarmite','Sugar stitch'],
  ['Origa','paper','fold','Crumplet Inkblot Cranelet','Shurikrump','Origami'],
  ['Colossa','titan','stomp','Conehop Gulpling Windmech','Drilltank','Lift'],
  ['Jester','trick','carni','Balloonpup Jugglejack Ropetabby','Hooplion','Disguise'],
  ['Celestia','astral','star','Cometpup Swarmlet Gravijel','Halotail','Star path'],
];
const keepers=[
  ['Keeper Ada','volt','mainframe_prime telespider riotbot aurorafox hivemind','A strong team has a backup plan. What happens when I interrupt yours?'],
  ['Keeper Morrow','gloom','duskess lanternyokai polterwick glacierfang lampmoth','The lights go down. Which friend do you call for first?'],
  ['Keeper Ironside','stomp','quintitan drilltank linebrute gulpgantua snowgolem','Weight wins the first exchange. Footwork wins the next.'],
  ['Keeper Calliope','carni','overwind carilloncoil mirrormime cannonclown rainbowhound','The trick is to know when the music will stop.'],
  ['Champion Solenne','champ','laurelord pyroraptor reefcrab stormpuff aurorafox shurikrump','A ring is a promise to come back. Show me the friends you kept.'],
];
const sky = ['day','sunset','day','sunset','night','day','sunset','night'];
const lv = [5,9,14,19,24,29,34,39,44];
function place(name,i=0) {
  const L=new LevelBuilder(name,{sky:sky[i%8],killY:-12});
  battleRoute(L,{ v:1,rules:{levelCap:50,benchXp:true,anim:'fast'},
    bag:{potion:10,super_potion:6,full_potion:3,tonic:6,revive_bell:5},
    tools:{treat:40,sweet_treat:16,spicy_treat:16,feast:8,net:1} });
  L.start([0,1,0]);
  // Travel after a loss returns to the last rest coordinates. The square and fountain align on every map.
  ground(L,0,0,20,12,RINGS[i%8][2]);
  L.add('bt_healer',[-6,1,0],{yaw:90,props:{name:'Wayfarer Spring',price:0,summary:false}});
  L.add('bt_storage',[6,1,0],{yaw:-90});
  L.note('Every spring stands on the same square so returning after a loss always lands on safe ground.',[-6,3,0],{title:'Rest stop'});
  L.note('The exit star starts hidden. The Rules panel lists the flags that make it appear again on a return visit.',[0,3,3],{title:'Saved progress'});
  return L;
}
function ground(L,x,z,w,d,color,y=1,h=1,pattern='checker'){
  return L.block('block',x,z,y,w/2,d/2,h,{props:{color,pattern}});
}
function sign(L,x,z,text){L.sign(text,[x,1,z],{yaw:180});}
function at(L,type,x,z,props={},yaw=180){return L.add(type,[x,1,z],{props,yaw});}
function remember(L,event,group,flag){
  L.rule({on:event,group},{do:'setGameFlag',flag},{name:'Remember '+group});
}
function reveal(L,group,flags) {
  const actions=[{do:'appear',group}];
  for(const flag of flags) L.rule({on:'gameFlag',flag},actions,{name:'Check '+group+' after '+flag,if:flags.map(f=>({flag:f}))});
}
function exit(L,z,flags){
  L.add('goal_star',[0,1,z],{hidden:true,group:'finish'});
  reveal(L,'finish',flags);
}
function home(){
  const L=place('Button Lane Lab');
  ground(L,0,16,20,20,'#e8c77a');
  at(L,'bt_starter',0,9,{$group:'starter',pet1:'Tumblet',pet2:'Heximp',pet3:'Deckcrab',col1:'bloom',col2:'ember',col3:'brine',level:5});
  sign(L,2,3,'Walk up to a pedestal and press {action}. Choose the same pet twice to confirm. Touch the star past the lab to unlock Clover Mile.');
  L.dialogue('letter',dialogue('Honora: Every year sixteen captains send us a ring for the spring fair. This year we got an empty envelope.\nHonora: Solenne wants someone to walk the whole circuit and bring the rings home. I wrote down your name.'));
  L.npc('npc_meadow_beekeeper',[-4,1,5],'letter',{yaw:135});
  for(const s of [-1,1]) for(const z of [8,14,20]) at(L,'tree',s*8,z);
  at(L,'card_binder',4,15);at(L,'card_duelist',-4,15,{duelist:'burr'});
  remember(L,'petBefriended','starter','first_pal');
  exit(L,21,['first_pal']);
  return L.level();
}
function road(i){
  const [town,title,grass,accent]=RINGS[i%8];
  const L=place(i===8?'All Roads Rise':title,i);
  const n=lv[i], bend=[0,5,-4,6,-6,3,5,-3,0][i];
  const crew=i===8?[crews[1],crews[14]]:crews.slice(2*i,2*i+2);
  // Pebbles mark distance from the lab. More pairs mean a tougher route.
  for(let k=0;k<=i;k++) for(const dir of [-1,1]) at(L,'flowers',dir*8,-4+k);
  const name=['Hollis','Nova','Lark','Clem','Mabel','Penny','Kiri','Velvet','Juno'][i];
  const flag='pass_'+i;
  at(L,'bt_trainer',bend+3,32,{name,title:'Route guide',cls:crew[0][2],sight:5,challenge:'sight',level:n,
    party:crew.map((c,j)=>(i<2?c[3].split(' ')[1]:c[4])+' '+Math.max(3,n-2+j)).join(', '),
    ai:i<3?'rookie':'clever',rematch:true,flag,rewardItem:'super_potion',intro:'Heading up the trail? Let me see who is travelling with you.',win:'Your pass is stamped. Take the bright bridge!'},-90);
  ground(L,0,15,26,18,grass);
  ground(L,bend,32,18,16,accent);
  ground(L,bend,45,6,10,grass);
  ground(L,bend/2,55,18,10,accent);
  ground(L,0,65,14,10,grass);
  sign(L,-2,4,'Beat '+name+' past the grass to light the star. Rest or change partners here. Revisit the guide for practice.');
  crew.forEach((c,j)=>{
    const s=j?1:-1, x=8*s, names=c[3].split(' ').concat(c[4]);
    const pets=names.map((a,k)=>a+' '+[35,25,20,20][k]+' '+Math.max(3,n-1)+'-'+(n+2)).join(', ');
    at(L,'bt_zone',x,15,{$group:names[0],name:c[1]+' grove',style:(i+j)%2?'rustle':'roaming',density:4,pets});
    if(i===8)return;
    const f='field_'+c[1], group=c[1]+'_bridge';
    sign(L,s*4,10,'Befriend '+names[0]+' here to use '+c[5]+' and reach the island.');
    remember(L,'petBefriended',names[0],f);
    L.block('block',20*s,15,1,7,2,1,{hidden:true,group,props:{color:accent,pattern:'dots'}});
    reveal(L,group,[f]);
    ground(L,30*s,15,6,8,grass);
    L.star('field-'+c[1],c[5],[30*s,1,15]);
  });
  for(let k=0;k<5;k++) at(L,'coin',bend,41+2*k);
  for(let k=0;k<4;k++) at(L,i%2?'crystal_cluster':'tree',bend+(k%2?7:-7),27+Math.floor(k/2)*10,{color:grass});
  sign(L,3,63,i===8?'The four Keepers guard the Stair. Take a full party.':'Next stop, '+town+'. Defeat both captains there in either order.');
  exit(L,66,[flag]);return L.level();
}
function town(i){
  const [title,road,grass,accent,a,b,farm,tower,tale]=RINGS[i];
  const L=place(title,i);cardClub(L,{});
  ground(L,0,24,48,36,grass);
  ground(L,0,48,20,12,accent);
  // Each pair of lamps records one town on the circuit.
  for(let k=0;k<=i;k++) for(const dir of [-1,1]) at(L,'lamp_post',dir*21,9+k*4,{color:accent});
  for (const s of [-1,1]) L.row("fence",[s*11,1,41.5],[s*23,1,41.5],7);
  for(const s of [-1,1])at(L,'tree',s*19,7);
  const flags=[];
  for(const j of [0,1]){
    const s=j?1:-1, [captain,type,fr,pool,partner]=crews[2*i+j];
    const [other,otherType,,,guest]=crews[2*i+1-j];
    const flag='ring_'+type;
    flags.push(flag);
    const level=lv[i]+3;
    const party=i<2?pool.split(' ').slice(0,1+i).map(x=>x+' '+(level-2)).concat(partner+' '+level).join(', '):'';
    at(L,'bt_leader',s*11,35,{name:'Captain '+captain,title:title+' captain',type,badgeName:type+' ring',party,count:3+Math.floor(i/3),level,
      gimmick:i>=3,ai:i<2?'rookie':i<6?'clever':'champion',challenge:'talk',flag,rematch:true,
      rematchGate:'badge:'+otherType+'_ring',rematchLead:guest,rematchCoins:5+i,
      rematchPlan:other+' lent me '+guest+' to open our rematch. Have you packed answers for both '+otherType+' and '+type+'?',
      intro:'I keep the '+type+' ring of '+title+'. Have you found a way around my team?',win:'This ring belongs to you. Take it all the way to Solenne.'});
  }
  for(const j of [0,1]){
    const s=j?1:-1, type=crews[2*i+j][1];
    at(L,'bt_arena',s*11,26);
    at(L,'card_duelist',s*6,14,{duelist:j?b:a,flag:'club_'+type});
    at(L,'card_figurine',s*15,10,{});
    const landmark=j?tower:farm;
    at(L,'rpg_map_marker',s*17,39,{name:type+'_post',label:landmark,color:accent});
    at(L,j?'lamp_post':'crystal_cluster',s*18,40,{color:accent});
  }
  at(L,'card_table',0,14);at(L,'card_swap_board',4,9);at(L,'card_binder',-4,9);
  sign(L,2,4,'Two captains wait past the card tables. Win both rings to light the star at the far end of town.');
  sign(L,-2,19,tale);
  const who=['Lumi','Marl','Bee','Cato','Violet','Honey','Finn','Stella'][i];
  const [aType,bType]=crews.slice(2*i,2*i+2).map(c=>c[1]);
  const tasks=[
    ['Find the '+farm,'Follow the western lamps to the '+farm+'. I left a sketch there.',[{type:'goto',where:aType+'_post',radius:4}]],
    ['Light the '+tower,'The '+tower+' behind the other captain went dark. Will you relight it?',[{type:'useAt',where:bType+'_post',verb:'Relight'}]],
    ['The '+title+' postal run','Carry the signal from '+farm+' to '+tower+' and come back for your pay.',[{type:'useAt',where:aType+'_post',verb:'Stamp'},{type:'goto',where:bType+'_post',radius:4}]]
  ];
  tasks.forEach(([name,offer,steps],j)=>{
    const id='errand_'+i+'_'+j, giver=who+' '+['the Scout','the Smith','the Postmaster'][j];
    at(L,'rpg_quest_giver',-16+j*16,j===1?24:15,{name:giver,look:['child','smith','elder'][j],quest:id,lines:tale});
    rpgQuest(L,{id,name,giver,summary:offer,offer,thanks:'Here is your pay. Safe travels!',steps:steps.concat({type:'talk',who:giver}),rewards:{xp:40+20*i+10*j,sparks:20+5*j}});
  });
  exit(L,48,flags);return L.level();
}

function vault(i){
  const species=['Maelkraken','Goldgolem','Fridgeyeti','Voidlure'][i];
  const L=place(['Salt Cavern','Gold Cavern','Cold Pantry','The Empty Sky'][i],i*2+1);
  if(i%2===0)viewPreset(L,'top',{top:{dist:18,pitch:53,jump:true}});
  const color=RINGS[i*2+1][3];
  sign(L,2,3,'Follow the crystals. Defeat or befriend '+species+' at the last ring. It returns on your next visit.');
  let x=0;
  for(let k=0;k<5+i;k++){
    const z=10+8*k;
    x=Math.round(Math.sin((k+i)*1.3)*4);
    ground(L,x,z,12,8,'#585d81',1,2,'stone');
    at(L,'crystal_cluster',x+(k%2?4:-4),z,{color});
    at(L,'coin',x,z);
    if(k%2)at(L,'spikes',x,z+2);
  }
  const end=14+8*(5+i);
  ground(L,0,end,20,16,color);
  at(L,'bt_static',0,end,{$group:species,species,level:[15,25,35,45][i],surface:'cave',befriend:'easy',respawn:'always'});
  const flag='legend_'+i;
  remember(L,'battleWon',species,flag);
  exit(L,end+6,[flag]);
  return L.level();
}

function stair(rematch=false){
  const L=place(rematch?'The Midnight Circuit':'The Keepers’ Stair',7);
  const order=rematch?[keepers[3],keepers[2],keepers[1],keepers[0],keepers[4]]:keepers;
  sign(L,2,3,'Win each match to reveal the next opponent. The spring at the entrance is always free.');
  for(let j=0;j<20;j++) for(const s of [-1,1]) at(L,'lamp_post',s*9,8+5*j,{color:rematch?'#f8aace':'#b1f6ea'});
  const flags=[];
  if(rematch) for(const s of [-1,1])L.row('fence',[s*2,1,-4],[s*8,1,-4],4);
  order.forEach(([name,cls,team,intro],j)=>{
    const z=16+20*j, level=rematch?50:46+j;
    ground(L,0,z,20,20,j%2?'#bda2ba':'#8181b8',1,1,'metal');
    const flag=(rematch?'midnight_':'stair_')+j;
    const party=team.split(' ').map((sp,k)=>sp+' '+(level-(k<2?1:0))).join(', ');
    const group='opponent_'+j;
    const props={name,cls,party,flag,challenge:'talk',ai:'champion',title:j===4?'Champion':'Keeper',intro,
      win:j===4?'Look at those rings. Every one shines brighter than it did in my case.':'Your next opponent is waiting.',rewardItem:'full_potion',rematch:true};
    L.add('bt_trainer',[0,1,z+5],{props,yaw:180,group,hidden:j>0});
    if(j>0)reveal(L,group,[flags[j-1]]);
    flags.push(flag);
    at(L,'bt_arena',0,z-3);
  });
  ground(L,0,111,16,10,'#ffd05c');
  exit(L,111,flags);
  return L.level();
}
function legends(){
  const L=place('The Last Menagerie',7);
  const flags=[];
  sign(L,2,3,'Follow the four spokes. Win or befriend each legend, then claim the star at the centre.');
  ground(L,0,21,10,30,'#8484cc');
  for(const [k,species] of ['Mainframe Prime','Duskess','Quintitan','Overwind'].entries()){
    const x=k%2?-1:1, z=k<2?12:30;
    ground(L,11*x,z,12,4,'#ffcca0');
    ground(L,24*x,z,14,14,RINGS[k*2][2]);
    at(L,'bt_static',24*x,z,{species,$group:species,level:50,respawn:'always',befriend:'easy'});
    for (const side of [-1,1]) at(L,'crystal_cluster',29*x,z+side*5,{color:RINGS[k*2][3]});
    flags.push('menagerie_'+k);
    remember(L,'battleWon',species,flags[k]);
  }
  exit(L,21,flags);return L.level();
}

function club(){
  const L=place('The Top Shelf',5);cardClub(L,{});
  ground(L,0,23,22,34,'#f7b69c');
  sign(L,2,4,'Win three duels on the club floor to claim the final cup. Build a deck at the binder first.');
  at(L,'card_binder',-5,10);at(L,'card_shop',5,10);at(L,'card_swap_board',-5,16);
  const flags=['hob_nob','curator_vesper','lady_topshelf'].map((duelist,k)=>{
    const flag='final_'+duelist;
    at(L,'card_duelist',0,15+k*8,{duelist,flag});at(L,'card_table',3,15+k*8);
    return flag;
  });
  exit(L,37,flags);return L.level();
}

export function buildGame({makeGame}){
  const levels={}, worlds=[], unlocks=[], blurbs={};
  function chapter(id,name,color){
    worlds.push({id,name,color,levels:[],select:'map',chain:false});
  }
  function add(id,level,needs,blurb){
    levels[id]=level; worlds.at(-1).levels.push(id); blurbs[id]=blurb;
    if(needs) unlocks.push({target:id,needs:{cleared:needs}});
  }
  let prev='lab';
  for(let i=0;i<8;i++){
    if(i%2===0)chapter('act'+i,['The first post','', 'Winter mail','', 'Return address','', 'Special delivery'][i],[0x82bd5f,0,0x68beda,0,0xfa8f67,0,0xb090ff][i]);
    if(i===0)add('lab',home(),null,'Choose a first friend and take the empty envelope.');
    add('road'+i,road(i),prev,'Win a route pass and find two field bridges in the grass.');
    add('ring'+i,town(i),'road'+i,RINGS[i][8]);
    prev='ring'+i;
    if(i%2)add('vault'+i,vault((i-1)/2),prev,'Optional legend hunt. Pack treats and follow the crystal trail.');
  }
  chapter('summit','The return post',0xffc757);
  add('lastroad',road(8),prev,'Recruit partners before the final climb.');
  add('stair',stair(),'lastroad','Defeat the four Keepers, then challenge Solenne.');
  add('midnight',stair(true),'stair','A rematch tour at the maximum level.');
  add('club',club(),'stair','Challenge the final three card rivals.');
  add('legends',legends(),'stair','Find the four legendary partners of the Keepers.');
  const game=makeGame({...meta,rev:2,author:'Toybox',start:'lab',saveSlots:3,worlds,levels,unlocks,
    options:{savesWhen:'always'},titleScreen:{logo:'Palbound',sub:'The Sixteen Rings',bg:'lab',color:0xef744e,color2:0xffdb64,particles:'leaves'},
    story:{intro:[{who:'Honora',text:'An empty envelope arrived from Champion Solenne. Help me fill it. Sixteen captains have a ring apiece for the fair.'}],
      outro:[{who:'Solenne',text:'You brought sixteen rings home and a whole party to wear them. The springs stay open after midnight. Fancy a rematch?'}]},
    credits:{after:'stair',sections:[{title:'The circuit',names:RINGS.map(r=>r[0])},{title:'The Keepers',names:keepers.map(r=>r[0])}]}
  });
  for(const id in levels)game.levels[id].blurb=blurbs[id];
  return game;
}
