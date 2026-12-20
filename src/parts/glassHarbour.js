// A small, fully editable routing challenge. One gently rocking loop has two
// routes to the lighthouse. Either bank lights the star, so the player can take
// the safe route, race the courier or stay on the loop and visit both banks.
export function glassHarbour() {
  const parts = [];
  const add = (type, x, y, z, props = {}, rot = 0, scale = [1,1,1]) =>
    parts.push({id:'bay' + parts.length, type, pos:[x,y,z], rot, yaw:0, scale, props});
  const grass = (x,z,w,d,top=0) => add('grass_block',x,top-3,z,{},0,[w/2,3,d/2]);
  const pipe = (type,x,z,rot,trim,props) =>
    add('glass_' + type,x,0,z,{$group:'Harbour',trim,...props},rot);

  // The inlet has low shelves on both quays so an accidental swim is recoverable.
  add('water',0,-4.3,1,{tint:'#45c8dc',surface:'ripple'},0,[15,2,14]);
  for (const z of [-8,13]) {
    const step = z < 0 ? 1 : -1;
    for (let j=0;j<3;j++) grass(0,z+step*(.75+j*1.5),10,1.5,-.55-.62*j);
  }
  grass(0,-13,14,10);
  grass(0,18,15,10);
  add('start',0,.08,-14);
  add('signpost',-2.4,0,-12,{title:'Passing bell',text:'Hold Jump to shelter.',read:'always'},2);
  for (const sign of [-1,1]) {
    add('tree',sign*5.7,0,-10,{variant:'palm'});
    add('tree',sign*6,0,20,{variant:'palm'});
    add('bush',sign*5.3,0,-11.4);
    add('lamp_post',sign*3,0,15);
    for (let j=0;j<3;j++) {
      add('fence',sign*6.6,0,-12-j*2,{},1);
      add('fence',sign*7.1,0,15+j*2,{},1);
    }
    grass(sign*17,2,7,8,-1.4);
    add('rock',sign*16,-1.4,.8);
    add('tree',sign*18,-1.4,3,{variant:'palm'});
    add('tree',sign*17,-1.4,4.5,{variant:'palm'},0,[.75,.75,.75]);
  }

  pipe('mouth',0,-8,0,'lagoon',{mode:'entrance'});
  pipe('coin',0,-4,0,'honey',{value:3});
  pipe('fork',0,0,0,'iris',{
    pocket:true,wait:1.6,prefer:'left',courier:'back',
    $motion:{kind:'swing',axis:'z',amp:5,period:8,rigid:'Harbour'},
  });
  pipe('coin',-4,0,3,'sky',{value:5,output:'A'});
  pipe('bend',-8,0,3,'sky');
  pipe('gate',-8,4,0,'sky',{period:6,phase:.18,active:.48,response:'wait',disable:'D'});
  pipe('bend',-8,8,0,'sky');
  pipe('tube',-4,8,1,'sky');
  pipe('boost',4,0,1,'berry',{speed:13});
  pipe('patrol',8,0,3,'berry',{speed:3.25,limit:12,disable:'C'});
  pipe('bend',12,0,2,'berry');
  pipe('coin',12,4,0,'honey',{value:10,output:'B'});
  pipe('bend',12,8,1,'berry');
  pipe('tube',6,8,3,'berry',{length:8});
  pipe('fork',0,8,2,'iris',{prefer:'back',wait:1.25});
  pipe('mouth',0,12,2,'lagoon',{mode:'exit',launch:3});

  // One bank lulls the courier, the other opens the shutter. Either lights the prize.
  for (const sign of [-1,1]) {
    const channel = sign < 0 ? 'C' : 'D';
    add('logic_latch',sign*4,0,17,{set:sign<0?'A':'B',reset:'Z',out:channel});
    add('logic_bulb',sign*4,0,18,{channel});
  }
  // A beacon behind the prize gives a distant landmark while the bridge banks.
  grass(-8,23,6,6,-.6);
  const tower = (type,y,style,xz,h) => add(type,-8,y,23,{style},0,[xz,h,xz]);
  tower('shape_cylinder',-.6,'stone',1.9,.45);
  for (let j=0;j<4;j++) tower('shape_cylinder',.3+j*1.25,j%2?'paper':'brick',1.5-.1*j,.625);
  tower('shape_disc',5.3,'metal',1.09,.8);
  tower('shape_cylinder',5.7,'crystal',.9,.7);
  tower('shape_cone',7.1,'brick',1,.51);
  add('logic_or',0,0,21,{inA:'C',inB:'D',inputs:2,out:'E'});
  add('signpost',2.6,0,19,{title:'Star pier',text:'Light one beacon.',read:'always'},2);
  add('coin',0,.38,16);
  add('coin',0,.38,17);
  add('goal_star',0,.16,18.6,{collectSignal:'E'});
  return {name:'Glassworks • Bell Harbour',version:1,parts,settings:{sky:'day',killY:-18}};
}
