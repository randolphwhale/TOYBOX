import { LevelBuilder } from '../../_shared/build.js';

const stage = (title, sky = 'day') => new LevelBuilder(title, { sky, killY: -10, bpm: 108 });
function tile(b, x, z, w, d, y = 1, style = 'sandstone', h = 1) {
  b.block('shape_block', x, z, y, w / 2, d / 2, h, { props: { style } });
}
const tip = (b, x, z, text, y = 1) => b.sign(text, [x, y, z], { yaw: 180 });
function buttons(b, n, pts) {
  pts.forEach(([x, z, y = 1], i) => b.add('meadow_medal', [x, y, z], { pid: 'w4-c' + n + '-button-' + ['papyrus', 'quill', 'ink'][i], props: { $kind: 'w4buttons' } }));
}
function show(b, when, group, text) {
  b.rule(when, [{ do: 'appear', group }, { do: 'toast', text }], { name: text, once: true });
}
const doors = [['c1', 0, 15, 180], ['c2', -10, 13, 145], ['c3', -16, 5, 90], ['c4', -15, -8, 60], ['c5', 10, 13, 210], ['boss', 16, 5, 270], ['secret', 15, -8, 300]];
function bridge(b,x,z,channel,autoBack=0) {
  b.add('fold_fold_bridge',[x,1,z],{props:{length:8,width:4,channel,autoBack,pressE:true}});
}
function lens(b,x,z,channel,angle=-90) {
  b.add('dune_sun_altar',[x-10,1,z],{yaw:90,props:{eclipse:false}});
  b.add('dune_sun_mirror',[x,1,z],{props:{angle}});
  b.add('dune_glyph_receiver',[x,1,z+5],{yaw:180,props:{channel,latch:true}});
}
function oasis(){
  const b=stage('Scriptorium Oasis');
  tile(b,0,0,48,48,1,'sand',2);
  b.start([0,1,-11]);
  b.door('attic',[0,1,-20],{label:'Attic Landing',entrance:'from-w4-hub'});
  for(const [key,x,z,yaw] of doors){
    b.door('w4-'+key,[x,1,z],{yaw,color:key==='boss'?0xd57928:0x258b9b});
    b.entrance('from-w4-'+key,[x*0.8,1,z*0.8],{yaw});
  }
  for(const x of [-21,21]) for(const z of [-18,0,18]) b.add('dune_obelisk',[x,1,z]);
  for(const [type,x,z,who,say] of [
    ['fold_master_crease',-6,-4,'Crease','Press the tab by my book and a new town will grow out of this one.'],
    ['fold_inkwell_scribe',-8,4,'Quill','I wrote eight little puzzles for the tomb. Undo a push whenever you like.'],
    ['fold_lady_vellum',-4,10,'Vellum','Watch for a flash before a slab strikes. There is time to run through between the flashes.'],
    ['dune_npc_tomb_keeper',4,-8,'Silt','Turn the mirror until the golden eye lights. Look on top of the sundial!'],
    ['dune_npc_well_keeper',7,3,'Mica','My sand clock leaks. Climb the tower before the sand slows you down.'],
    ['dune_npc_lens_grinder',12,0,'Jasper','An altar beam breaks Solstice’s armour. Stand across from the altar and he will drift right through it.']
  ]){
    b.dialogue(type,{nodes:[{id:'chat',who,say}]});
    b.npc(type,[x,1,z],type,{yaw:180});
  }
  b.add('fold_popup_spread',[-6,1,1],{props:{channel:'A'}});
  b.add('fold_crease_switch',[-3,1,-3],{props:{channel:'A',mode:'plate'}});
  b.star('w4-hub-atlas','A city in a page',[-3,1,5],{group:'atlas',hidden:true});
  show(b,{on:'channelOn',channel:'A'},'atlas','Follow the margin to the back of the book.');
  lens(b,14,-16,'B');
  b.add('dune_sundial',[7,1,-14]);
  b.star('w4-hub-noon','High noon',[7,3.6,-14],{group:'noon',hidden:true});
  show(b,{on:'channelOn',channel:'B'},'noon','Noon on the sundial!');
  b.note('A plate turns the page. The reward stays after it springs back.',[-3,2,-3]);
  b.note('The mirror sends light north on its first click.',[14,3,-16]);
  return b.level();
}
function dunes(){
  const b=stage('Pop-Up Dunes');
  b.start([0,1,0]);
  b.add('fold_suit_crane',[0,1,3]);
  tip(b,-3,1,'Step on each tab to turn the page. Hold Jump to glide from the roof.');
  for(let i=0;i<3;i++){
    const z=i*24,channel='ABC'[i];
    tile(b,0,z+4,24,16,1,i===1?'paper':'sand');
    b.add('fold_popup_spread',[i===1?6:-6,1,z+5],{props:{channel}});
    b.add('fold_crease_switch',[0,1,z+6],{props:{channel,mode:'plate'}});
    bridge(b,0,z+12,'DEF'[i]);
    b.rule({on:'channelOn',channel},{do:'setChannel',channel:'DEF'[i],value:true},{once:true,name:'Lock page '+(i+1)});
    if(i===1)b.checkpoint([0,1,z]);
  }
  tile(b,0,74,16,12);
  b.star('w4-c1-roof','Over the first crease',[-6,5,6]);
  b.star('w4-c1-page','Both sides',[0,1,70],{hidden:true,group:'turned'});
  show(b,{on:'channelOn',channel:'C'},'turned','The last page has a gold edge!');
  buttons(b,1,[[5,8],[-5,32],[6,55]]);
  b.goal([0,1,77]);
  b.note('Each page shares its tab with the next bridge.',[0,3,6]);
  b.note('Keep an eight metre gap for each unfolded leaf.',[0,3,16]);
  return b.level();
}
function slabs(){
  const b=stage('Nine Slab Walk','sunset');
  tile(b,0,42,10,94);
  for(const x of [-5.5,5.5]) tile(b,x,42,1,94,3,'sandstone',2);
  b.start([0,1,0]);
  tip(b,-3,3,'Run on the rest. A glowing lamp warns of a slam!');
  for(let i=0;i<9;i++){
    const s=i%2?1:-1,z=10+8*i;
    b.add('dune_glyph_crusher',[s*4.5,1,z],{yaw:s>0?180:0,props:{reach:4.25,pattern:['X...','X..','XX...'][Math.floor(i/3)],sync:'beat',beats:4,phase:(i%3)/3}});
    if(i%3===2)b.add('fold_paper_samurai',[-s*3,1,z+4],{props:{patrol:3}});
  }
  b.checkpoint([0,1,38]);
  b.star('w4-c2-perch','Ride a slab',[-4,4.6,42]);
  b.star('w4-c2-run','In eighteen seconds',[0,1,81],{group:'fast'});
  b.rule({on:'timer',value:18},{do:'vanish',group:'fast'},{name:'Close the sprint window'});
  buttons(b,2,[[3,14],[-3,46],[3,70]]);
  b.goal([0,1,85]);
  b.note('The side of the corridor alternates with each strike.',[0,3,10]);
  b.note('Listen for the double strike in the final three bars.',[0,3,58]);
  return b.level();
}
function reading(){
  const b=stage('Light Reading');
  b.start([0,1,0]);
  tip(b,-3,2,'Turn the brass disc with Action. Aim for the tall eye. Light all three eyes for the index star.');
  for(let i=0;i<3;i++){
    const z=i*28,channel='ABC'[i];
    tile(b,0,z+6,24,20);
    lens(b,5,z+6,channel,[-90,-135,-180][i]);
    bridge(b,0,z+16,channel);
    if(i===1)b.checkpoint([0,1,z]);
    b.rule({on:'channelOn',channel},{do:'addVar',var:'Eyes',value:1},{once:true,name:'Read page '+(i+1)});
  }
  tile(b,0,86,20,12);
  b.star('w4-c3-light','Between rays',[-8,1,34]);
  b.vars({Eyes:0});
  b.star('w4-c3-index','Three mirrors',[0,1,84],{hidden:true,group:'index'});
  show(b,{on:'varCompare',op:'>=',var:'Eyes',value:3},'index','You found the index!');
  buttons(b,3,[[7,12],[-9,39],[5,59]]);
  b.goal([0,1,89]);
  b.note('Receivers latch so the player can move on safely.',[5,3,11]);
  b.note('Count each eye only once, even after another mirror turn.',[0,3,84]);
  return b.level();
}
function tomb(){
  const b=stage('Tomb of Turns','night');
  tile(b,0,59,12,126,0.94);
  b.start([0,0.94,-2]);
  tip(b,-3,-2,'Push each block onto the glowing square. Tap Swap to undo. Hold it to reset the room.',0.94);
  const names=['Push','Crate','Long shove','Slide','Stopper','Double','Iron pair','Final seal'];
  for(let i=0;i<8;i++){
    const z=8+i*14;
    b.add('pz_room',[0,1,z],{props:{name:names[i],cols:5,rows:5,cell:2,par:i<5?1:2,entrance:'N',exit:'S',lockExit:true,undo:true}});
    const add=(type,d,side)=>{
      b.add('pz_'+type,[0,1,z+d]);
      b.add('pz_goal',[side*(type==='ice_block'&&i!==4?4:2),1,z+d]);
    };
    if(i<5)add(['block','crate','heavy_block','ice_block','ice_block'][i],0,i%2?-1:1);
    else{
      add(i===6?'heavy_block':'crate',-2,1);
      add(i===7?'ice_block':'block',2,-1);
    }
    if(i===4)b.add('pz_wall',[4,1,z]);
    if(i===7)b.add('pz_wall',[-2,1,z]);
  }
  b.checkpoint([0,0.94,57]);
  b.star('w4-c4-alcove','The ice cellar',[4,1,48]);
  b.star('w4-c4-par','Two exact pushes',[0,0.94,117],{group:'par',hidden:true});
  show(b,{on:'puzzleUnderPar',group:'Final seal'},'par','The last seal broke at par!');
  buttons(b,4,[[4,10],[-4,38],[4,78]]);
  b.goal([0,0.94,120]);
  b.note('All rooms share a two metre grid. The passage lines up with the centre cell.',[0,4,8]);
  b.note('An ice block stops one cell before the wall.',[4,4,64]);
  return b.level();
}
function spire(){
  const b=stage('Sandfall Spire','sunset');
  tile(b,0,0,12,10);
  b.start([0,1,0]);
  tip(b,-3,2,'The sand is rising! Cut behind the Shogun when his blades stop spinning.');
  b.add('dune_sand_body',[0,-1,23],{scale:[5,1,10],props:{name:'Court',marks:'0, 3, 6, 9',start:0,mode:'step',channel:'W',rate:1.2}});
  for(const sec of [5,10,15])b.rule({on:'timer',value:sec},{do:'pulse',channel:'W'},{name:'Raise the sand at '+sec});
  for(let i=0;i<8;i++){
    const x=[-2,0,2,0][i%4],z=7+5*i,y=2.5+i*1.5;
    tile(b,x,z,7,5,y,'sandstone',y+1);
    if(i===4)b.checkpoint([x,y,z]);
    for(const s of [-1,1])b.add('dune_obelisk',[s*8,y-5,z]);
  }
  tile(b,0,55,22,21,13,'paper',3);
  b.star('w4-c5-spur','Outside the stair',[5,5.5,17]);
  b.star('w4-c5-race','Beat the sand',[0,13,46],{group:'race'});
  b.rule({on:'timer',value:17},{do:'vanish',group:'race'},{name:'Close the hourglass'});
  b.add('fold_shredder_shogun',[0,13,55],{group:'guard',props:{hp:3,loot:'none'}});
  b.add('goal_star',[0,13,62],{group:'finish',hidden:true});
  show(b,{on:'defeatedAll',group:'guard'},'finish','The paper crown is yours.');
  buttons(b,5,[[-5,7,2.5],[4,37,11.5],[-6,58,13]]);
  b.note('Three pulses fill the narrow court.',[0,2,12]);
  b.note('Defeating the Shogun reveals a fixed goal above the sand.',[0,15,62]);
  return b.level();
}
function pharaoh(){
  const b=stage('Pharaoh Solstice','sunset');
  tile(b,0,0,36,36,1,'sand',2);
  b.start([0,1,-14]);
  tip(b,-3,-12,'Lead the pharaoh across the sunbeam to break his shield. Strike before he can recover!');
  b.add('dune_sun_altar',[-14,1,0],{yaw:90,props:{eclipse:false}});
  b.add('dune_pharaoh_solstice',[0,1,0],{group:'king',props:{hp:3,altitude:1,loot:'goal_star'}});
  b.add('dune_sundial',[0,1,10]);
  for(const x of [-10,10]){
    for(const z of [-8,8])b.add('dune_obelisk',[x,1,z]);
    b.add('heart',[x,1,12]);
  }
  b.note('Place the altar on the plane of the floating shield.',[-14,3,0]);
  b.note('The obelisks leave cover outside the sweep.',[10,3,8]);
  return b.level();
}
function origami(){
  const b=stage('Origami Gauntlet','night');
  b.start([0,1,0]);
  tip(b,-2,1,'Press Action at the crease and run before it folds back up.');
  for(let i=0;i<6;i++){
    const z=i*16;
    tile(b,0,z,8,8,1,'paper');
    bridge(b,0,z+4,'',3-i*0.25);
    if(i===3)b.checkpoint([0,1,z]);
    if(i===4)b.star('w4-secret-margin','In the margin',[1.5,1.3,z+8]);
  }
  tile(b,0,96,8,8);
  b.goal([0,1,98]);
  b.note('Every crease is local. The fold timer starts on Action.',[0,2,4]);
  b.note('The last leaf stays down for less than two seconds.',[0,2,84]);
  return b.level();
}
export const world={
  n:4,id:'w4',name:'Paper Sands',hub:'w4-hub',need:30,color:0xeeb451,
  map:{style:'island',nodes:{}},
  levels:{'w4-hub':oasis(),'w4-c1':dunes(),'w4-c2':slabs(),'w4-c3':reading(),'w4-c4':tomb(),'w4-c5':spire(),'w4-boss':pharaoh(),'w4-secret':origami()},
  missions:{
    'w4-hub':{blurb:'Turn the town map and set the sundial.'},
    'w4-c1':{blurb:'Step on the tabs to fold the dunes into bridges.'},
    'w4-c2':{blurb:'Learn the three rhythms of the nine slabs.'},
    'w4-c3':{blurb:'Turn the mirrors toward the eyes.'},
    'w4-c4':{blurb:'Break eight seals in the tomb.'},
    'w4-c5':{blurb:'Climb above the sand to meet the Shogun.'},
    'w4-boss':{blurb:'Lure Solstice into the altar beam.'},
    'w4-secret':{blurb:'Race across the six folding pages.'}
  }
};
