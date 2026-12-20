// Fitted originals. Coordinates are in metres relative to the base of the
// object. Link endpoints stay put when the diagonal is changed.
const pair=[-1,1],PI=Math.PI;
export function link(C,x0,y0,z0,x1,y1,z1,r,c,group){
  const {THREE}=C.k;
  const axis=new THREE.Vector3(x1-x0,y1-y0,z1-z0);
  const o=C.cyl(r,r,axis.length(),c,x0,y0,z0,7,group);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  return o;
}
function shell(C,w,h,d,c,x,y,z,p){
  const geo=new C.k.THREE.SphereGeometry(.5,12,7);
  geo.scale(w,h,d);
  return C.add(C.k.mesh(geo,c),x,y,z,0,0,0,p);
}
function knob(C,r,c,x,y,z,d=.02,g){
  const cap=C.cyl(r,r,d,c,x,y,z,12,g);cap.rotation.x=PI/2;return cap;
}
function band(C,r,h,c,y,group){
  return C.cyl(r,r,h,c,0,y,0,18,group);
}
export function stove(C){
  const {W,S,f}=C,H=f.top;
  const z=.24,t=f.set,industrial=['brass','bunk9','neon','tinytown'].includes(t);
  const deck=industrial?.02:.094;
  C.box(W-.046,H-deck-.045,.537,S.wood,0,deck,-.026);
  C.box(W,.058,.598,S.metal,0,H-.058);
  if(deck>.05)C.legs(W,.48,.096,.093);
  else C.sharp(W-.092,deck+.005,.468,S.wood2,0,0,-.032);
  const radius=t==='brass'?.198:.154;
  if(t==='brass'||t==='cabin'||t==='bunk9'){
    knob(C,radius+.032,S.metal,0,.457,z,.018);
    knob(C,radius,S.wood2,0,.457,z+.013,.015);
    knob(C,radius*.736,C.glow(0xf19339),0,.457,z+.025,.008);
    for(let i=0;i<5;i++){
      const a=PI*(.2+i*.15);
      knob(C,.012,S.wood2,(radius+.016)*Math.cos(a),.457+(radius+.016)*Math.sin(a),z+.018,.006);
    }
  }else{
    C.sharp(W*.709,H*.461,.023,S.wood2,0,.174,z);
    C.sharp(W*.604,H*.339,.03,C.glow(0xf8a54c),0,.219,z+.005);
    for(const a of pair)C.sharp(W*.589,.011,.015,S.wood2,0,.392+a*.053,z+.018);
  }
  const knobs=industrial?4:3;
  for(let i=0;i<knobs;i++){
    const x=(i-(knobs-1)*.5)*.619/knobs;
    knob(C,.037,S.wood2,x,.799,z,.018);
    knob(C,.027,S.acc,x,.799,z+.011,.017);
  }
  for(const a of pair)C.sharp(.027,.027,.046,S.metal,.235*a,.674,z+.018);
  C.rod(.014,.496,S.metal,0,.685,z+.041);
  for(const a of pair){
    const r=industrial?.103:.115;
    C.cyl(r,r,.004,0x2a2a34,.182*a,H-.003,0,18);
    C.cyl(r*.76,r*.76,.003,S.metal,.182*a,H-.001,0,16);
    C.cyl(r*.63,r*.63,.003,S.wood2,.182*a,H,0,16);
  }
}
export function chest(C){
  const {W,H,D,S,f}=C,top=f.top||H,z=D/2;
  const t=f.set,feet=['brass','ember','manor','chalet','suite'].includes(t),toe=feet?.079:0;
  const mid=top*.682;
  if(feet)C.legs(W,D,.09,.089);
  C.box(W-.042,mid-toe,D-.052,S.wood,0,toe,-.011);
  C.sharp(W-.028,.035,D-.025,S.wood2,0,toe,-.008);
  const lid=C.named('animLid');lid.position.set(0,mid,0);
  C.box(W,top-mid,D-.032,S.wood,0,0,-.009,0,lid);
  const wide=['cabin','ember','bigtop'].includes(t);
  const strip=wide?.080:.049,space=wide?.286:.353;
  for(const a of pair){
    C.sharp(strip,mid-toe,D-.033,S.metal,a*W*space,toe,-.012);
    C.sharp(strip,top-mid,D-.017,S.metal,a*W*space,0,-.008,0,lid);
    if(wide)for(const y of [.108,.317,.501])knob(C,.017,S.wood2,a*W*space,y,z-.036,.016);
  }
  if(t==='bigtop'||t==='suite'||f.builder==='toychest'){
    const count=t==='suite'?4:3;
    for(let j=0;j<count;j++){
      const x=(j-(count-1)/2)*.115;
      knob(C,.046,j%2?S.fab2:S.acc,x,.199,z-.042,.018);
    }
  }else C.motif(0,.193,z-.036,.157);
  C.box(.132,.124,.041,S.metal,0,mid-.095,z-.024);
  knob(C,.022,S.wood2,0,mid-.042,z-.009,.009);
}
export function roundtable(C){
  const {W,H,S}=C,r=W*.5;
  C.cyl(r,r-.02,.062,S.wood,0,H-.062,0,28);
  C.cyl(r-.043,r-.071,.052,S.wood2,0,H-.097,0,28);
  C.cyl(.079,.055,H-.123,S.wood2,0,.048,0,14);
  C.cyl(.155,.069,.113,S.wood,0,H-.204,0,16);
  C.cyl(.181,.273,.078,S.wood2,0,0,0,20);
  C.cyl(.126,.146,.031,S.wood,0,.076,0,16);
  band(C,.214,.004,S.fab,H-.002);
  band(C,.178,.004,S.fab2,H-.001);
  band(C,.162,.004,S.fab,H);
}
export function dresser(C){
  const {W,H,D,S}=C,z=D/2;
  C.legs(W,D,.107,.082);
  C.box(W-.038,H-.115,D-.05,S.wood,0,.082,-.019);
  C.box(W,.056,D,S.wood2,0,H-.056);
  for(let j=0;j<3;j++)for(const a of pair){
    const y=.113+j*.239,x=a*.272;
    C.sharp(.523,.224,.019,S.wood2,x,y,z-.04);
    C.sharp(.487,.185,.012,S.wood,x,y+.02,z-.026);
    knob(C,.026,S.metal,x,y+.097,z-.023,.023);
  }
}
export function workbench(C){
  const {W,H,D,S}=C;
  for(const a of pair)for(const b of pair){
    C.sharp(.088,H-.051,.088,S.wood2,a*(W/2-.106),0,b*(D/2-.091));
    C.sharp(.106,.071,.107,S.metal,a*(W/2-.106),0,b*(D/2-.091));
  }
  C.box(W,.084,D,S.wood,0,H-.084);
  C.sharp(W-.209,.041,D-.18,S.wood,0,.164);
  C.sharp(W-.118,.181,D-.159,S.wood2,0,H-.242);
  C.box(.59,.132,.049,S.wood,0,.728,.278);
  C.sharp(.171,.051,.049,S.metal,0,.769,.305);
  // Tools have their own rack under the working surface.
  C.sharp(.335,.231,.199,S.acc,-.264,.207,.023);
  C.sharp(.353,.033,.211,S.wood2,-.264,.39,.023);
  for(const x of [.095,.245,.395]){
    C.cyl(.054,.066,.194,S.metal,x,.205,0,10);
    C.cyl(.057,.057,.025,S.acc,x,.399,0,10);
  }
  for(const sx of pair)C.sharp(.013,.002,D-.052,S.wood2,.624*sx,H);
}
export function island(C){
  const {W,H,D,S}=C;
  C.box(W-.15,H-.056,.606,S.wood2,0,0,-.126);
  C.box(W,.061,D,S.fab,0,H-.061);
  for(let j=0;j<3;j++){
    C.sharp(.436,H-.136,.036,S.wood,(j-1)*.47,.063,-.431);
    C.sharp(.11,.024,.023,S.metal,(j-1)*.47,H-.192,-.438);
  }
  for(const a of pair){
    const x=a*.399,z=.306;
    C.cyl(.118,.118,.038,S.wood2,x,0,z,16);
    C.cyl(.02,.025,.57,S.metal,x,.03,z,10);
    C.cyl(.127,.117,.063,S.wood,x,.594,z,16);
    C.cyl(.115,.12,.034,S.fab,x,.653,z,16);
  }
}
export function sink(C){
  const {W,H,D,S}=C;
  C.box(W-.071,H-.05,D-.061,S.wood2,0,0,-.01);
  C.box(W,.063,D,S.fab,0,H-.063);
  C.sharp(.614,.007,.396,S.metal,0,H-.005);
  C.sharp(.529,.005,.318,0x617785,0,H-.002);
  knob(C,.048,S.metal,0,.802,.239,.036);
  for(const a of pair){
    C.sharp(.411,.602,.032,S.wood,a*.218,.104,.263);
    knob(C,.022,S.metal,a*.064,.592,.271,.026);
  }
}
export function basin(C){
  const {W,H,S}=C;
  C.cyl(.127,.137,.063,S.fab2,0,0,0,16);
  C.cyl(.094,.072,.724,S.fab2,0,.041,0,16);
  C.box(W,.162,.431,0xf1f5f2,0,.742,0);
  C.box(W*.703,.016,.262,0x86c8d1,0,.892,.029);
  C.sharp(.248,.419,.037,S.metal,0,.898,-.169);
  C.cyl(.022,.022,.145,S.metal,0,.841,-.117,10);
  C.rod(.019,.177,S.metal,0,.976,-.038,'z',8);
  C.box(.484,.482,.067,S.wood2,0,H-.482,-.19);
  C.sharp(.401,.412,.024,0xa9d8e8,0,H-.452,-.141);
  for(const x of [-.11,-.047]){
    const glint=C.sharp(.024,.132,.008,0xe6f7ff,x,H-.235,-.127);
    glint.rotation.z=-.531;
  }
}
export function towelrail(C){
  const {H,W,S}=C;
  for(const a of pair){
    const x=a*(W/2-.079);
    C.cyl(.076,.078,.041,S.metal,x,0,0,12);
    C.cyl(.019,.019,H-.035,S.metal,x,.02,0,8);
  }
  for(const y of [.348,H-.027])C.rod(.019,W-.096,S.metal,0,y,0);
  for(const a of pair){
    const x=a*.141,h=a<0?.391:.538;
    C.box(.239,h,.069,a<0?S.fab:S.fab2,x,H-.005-h,0);
    C.sharp(.218,.024,.008,S.wood2,x,H+.044-h,.033);
  }
}
export function floorLight(C){
  const {W,H,S,f}=C;
  const ceiling=f.builder==='ceilinglamp',ball=f.builder==='discoball',lamp=f.builder==='lamppost';
  const shade=ball?.494:ceiling?.291:.311,base=H-shade;
  if(!lamp){
    C.cyl(.101,.088,.059,S.metal,0,H-.059,0,10);
    C.cyl(.011,.011,H-.049-shade,S.wood2,0,shade-.006,0,6);
  }
  if(ball){
    const g=C.named('animDisco');g.position.y=.247;
    const orb=new C.k.THREE.IcosahedronGeometry(.246,1);
    const m=C.k.mesh(orb,0xbbc8df);g.add(m);
    for(let i=0;i<8;i++){
      const a=i*PI*.25;
      C.sharp(.053,.048,.009,i%2?S.acc:S.fab,Math.sin(a)*.243,-.024,Math.cos(a)*.243,a,g);
    }
    return;
  }
  const glow=C.named('glowLamp');
  if(ceiling){
    C.cyl(.036,W*.494,shade*.656,S.fab2,0,shade*.232,0,20);
    C.cyl(W*.494,W*.46,.028,S.wood2,0,shade*.156,0,20);
    C.cyl(.043,.073,.053,S.metal,0,shade-.049,0,10);
    C.cyl(.147,.144,.009,S.fab,0,.044,0,16);
    shell(C,.145,.156,.145,C.glow(),0,.08,0,glow);
    return;
  }
  C.cyl(.113,.168,.209,S.wood2,0,0,0,12);
  C.cyl(.037,.055,base-.35,S.wood2,0,.18,0,10);
  C.cyl(.092,.043,.128,S.metal,0,base-.207,0,10);
  C.cyl(.176,.126,.049,S.wood2,0,base-.093,0,8);
  C.cyl(.127,.108,.224,S.fab,0,base-.046,0,8);
  C.cyl(.13,.112,.203,C.glow(),0,base-.037,0,8,glow);
  for(const x of pair)for(const z of pair)C.sharp(.015,.26,.015,S.wood2,x*.087,base-.05,z*.087);
  C.cyl(.018,.207,.116,S.wood2,0,H-.139,0,8);
  C.sph(.027,S.metal,0,H-.027,0);
}
export function counter(C){
  const {W,H,D,S}=C;
  C.box(W-.066,H-.047,D-.054,S.wood2,0,0,-.017);
  C.box(W,.052,D,S.fab,0,H-.052);
  for(const a of pair){
    C.sharp(W*.431,H-.184,.039,S.wood,a*W*.223,.069,D*.5-.045);
    C.sharp(.102,.023,.03,S.metal,a*W*.224,H-.21,D*.5-.017);
  }
}

export function gate(C){
  const {W,H,S}=C;
  for(const a of pair){
    const x=a*(W*.5-.068);
    C.box(.132,H-.099,.149,S.wood2,x,0,0);
    C.box(.136,.065,.164,S.wood,x,H-.157,0);
    C.sph(.066,S.wood2,x,H-.067,0);
    for(const y of [.261,.793])C.sharp(.191,.058,.025,S.metal,x-a*.084,y,.056);
  }
  for(let i=-3;i<=3;i++){
    const h=1.01-Math.abs(i)*.054;
    C.box(.134,h-.108,.045,S.fab,i*.167,.068,0);
    C.add(C.k.cone(.087,.076,S.fab,4),i*.167,h-.049,0).scale.z=.263;
  }
  for(const y of [.235,.739])C.sharp(W-.271,.069,.058,S.wood2,0,y,-.044);
  link(C,-.513,.29,-.073,.516,.756,-.073,.026,S.wood2);
  C.sharp(.144,.051,.031,S.wood2,.471,.568,.048);
  knob(C,.046,S.metal,.468,.595,.062,.032);
}
export function swings(C){
  const {W,H,D,S,f}=C,vine=f.builder==='vineswing',beam=vine?S.wood2:S.metal;
  const y=H-.079,z=vine?.24:D*.416;
  C.rod(.056,W,beam,0,y,0,'x',12);
  for(const a of pair){
    const x=(W/2-.104)*a;
    for(const b of pair){
      link(C,x,.021,b*z,x,y,0,vine?.052:.035,beam);
      C.cyl(.078,.08,.053,beam,x,0,b*z,10);
    }
    C.rod(.023,z*1.31,beam,x,y*.36,0,'z',8);
  }
  for(const mid of vine?[0]:[-.54,.54]){
    const w=vine?.831:.61;
    C.box(w,.091,.344,S.wood,mid,.504,0);
    C.sharp(w-.079,.018,.293,S.fab2,mid,.593,0);
    for(const a of pair){
      const x=mid+a*(w/2-.043);
      C.cyl(.018,.018,y-.532,vine?0x618330:0x876247,x,.54,0,6);
      C.sph(.044,S.metal,x,.55,0);
      if(vine){
        for(let i=0;i<7;i++){
          const b=i%2?1:-1;
          shell(C,.172,.082,.068,i%3?0x90be55:0x469750,x+b*.067,.836+i*.265,0).rotation.z=.489*b;
        }
      }
    }
  }
}
export function hammock(C){
  const {W,H,D,S}=C;
  for(const a of pair){
    const x=a*(W/2-.095);
    C.box(.133,.081,D*.806,S.wood2,x);
    C.box(.087,H-.12,.087,S.wood,x,.073,0);
    C.sph(.056,S.metal,x,H-.059);
    for(const b of pair)link(C,x,H-.176,0,a*.706,.853,b*.357,.014,S.fab2);
  }
  C.rod(.036,W-.13,S.wood2,0,.084,0);
  for(let j=-3;j<=3;j++){
    const x=.201*j;
    const plank=C.box(.237,.067,.77,j%2?S.fab2:S.fab,x,.44+j*j*.031,0);
    plank.rotation.z=Math.atan(.274*j);
  }
  C.cushion(.281,.109,.624,S.acc,-.485,.666,0).rotation.z=-.534;
}
export function slide(C){
  const {D,W,H,S}=C;
  const top=H-.257;
  const steps=6,rear=-D/2+.124;
  for(const a of pair){
    const x=a*.344;
    C.cyl(.028,.028,H-.045,S.metal,x,0,rear,10);
    C.cyl(.028,.028,H-.047,S.metal,x,0,-.609,10);
    C.rod(.027,.514,S.metal,x,H-.033,-.877,'z');
  }
  for(let j=0;j<steps;j++)C.rod(.028,.68,S.metal,0,.172+j*.202,rear);
  C.box(W,.079,.637,S.fab2,0,top-.077,-.861);
  const ramp=Math.atan2(top-.095,1.421);
  const deck=(x,y,w,h,c)=>{
    const piece=C.sharp(w,h,Math.hypot(top-.095,1.421),c,x,y,.124);
    piece.geometry.translate(0,-h/2,0);piece.rotation.x=ramp;
  };
  deck(0,top*.5,.694,.074,S.acc);
  C.box(.694,.074,.393,S.acc,0,.031,1.041);
  for(const a of pair){
    deck(a*.337,top*.5+.076,.059,.17,S.fab2);
    C.box(.06,.142,.411,S.fab2,a*.337,.026,1.038);
  }
}
export function horse(C){
  const {S}=C;
  const seat=C.named('animRock');seat.position.y=.451;
  for(const side of pair){
    const x=side*.166;
    const runner=z=>z*z*.743-.414;
    for(let j=0;j<8;j++){
      const z=(j-4)*.137;
      link(C,x,runner(z),z,x,runner(z+.137),z+.137,.033,S.wood2,seat);
    }
    for(const z of [-.247,.247])link(C,x,runner(z),z,x*.5,0,z*.82,.032,S.wood,seat);
  }
  for(const z of pair)C.rod(.026,.332,S.wood2,0,-.365,z*.248,'x',8,seat);
  shell(C,.283,.303,.78,S.wood,0,.028,0,seat);
  link(C,0,.081,.184,0,.332,.363,.103,S.wood,seat);
  shell(C,.191,.201,.283,S.wood,0,.342,.404,seat);
  shell(C,.126,.122,.179,S.wood2,0,.301,.475,seat);
  for(const a of pair){
    C.add(C.k.cone(.034,.11,S.wood,6),a*.049,.418,.337,0,0,0,seat);
    C.sph(.015,S.wood2,a*.091,.365,.423,seat);
  }
  shell(C,.102,.283,.097,S.wood2,0,.274,.264,seat).rotation.x=.451;
  shell(C,.119,.303,.096,S.wood2,0,-.03,-.377,seat).rotation.x=.53;
  C.rod(.014,.383,S.metal,0,.241,.328,'x',7,seat);
  C.box(.268,.069,.337,S.fab2,0,.13,-.068,0,seat);
  C.named('animSaddle',seat).position.set(0,.203,-.068);
}
export function telescope(C){
  const {S}=C;
  for(let j=0;j<3;j++){
    const a=j*PI*2/3,x=.356*Math.cos(a),z=.356*Math.sin(a);
    link(C,x,.011,z,0,1.04,0,.031,S.wood2);
    C.cyl(.041,.047,.033,S.metal,x,0,z,8);
  }
  band(C,.11,.069,S.wood,.97);
  C.cyl(.033,.041,.175,S.metal,0,1.012,0,10);
  const g=C.named('animScope');g.position.y=1.201;
  C.sph(.08,S.metal,0,-.061,0,g);
  const glass=(r0,r1,length,t,c)=>{
    const o=C.cyl(r0,r1,length,c,0,t*Math.sin(.47),t*Math.cos(.47),16,g);
    o.rotation.x=PI/2-.47;
  };
  glass(.056,.039,.119,-.362,S.wood2);
  glass(.106,.066,.541,-.249,S.metal);
  glass(.115,.114,.081,.25,S.wood2);
  glass(.089,.089,.013,.33,C.glow());
  glass(.097,.097,.041,.001,S.wood);
}
export function well(C){
  const {S}=C;
  band(C,.66,.634,0x969488,0);
  band(C,.696,.092,0xbab6ad,.614);
  band(C,.542,.022,0x446270,.694);
  for(const a of pair){
    C.sharp(.093,1.191,.093,S.wood2,a*.583,.626,0);
    const panel=C.sharp(1.324,.071,.839,S.fab2,0,1.945,a*.296);
    panel.geometry.translate(0,-.036,0);panel.rotation.x=a*.551;
  }
  C.rod(.045,1.37,S.wood,0,2.144,0);
  C.rod(.033,1.362,S.wood2,0,1.455,0);
  C.cyl(.014,.014,.496,S.fab2,0,.966,0,6);
  C.rod(.039,.181,S.wood,0,1.455,0);
  const bucket=C.named('animBucket');
  C.cyl(.133,.09,.223,S.wood,0,.77,0,12,bucket);
  C.cyl(.128,.128,.024,S.metal,0,.943,0,12,bucket);
}
export function scarecrow(C){
  const {W,H,S}=C;
  C.cyl(.036,.039,H*.78,S.wood2,0,0,0,8);
  C.rod(.028,W,S.wood2,0,1.173,0);
  shell(C,.365,.452,.252,S.fab2,0,1.028,0);
  for(const a of pair){
    C.rod(.086,.178,S.fab2,a*.212,1.178,0,'x',8);
    C.rod(.092,.041,S.fab,a*.316,1.178,0);
  }
  shell(C,.299,.313,.276,S.fab,0,1.475,0);
  for(const a of pair)C.sph(.016,S.wood2,a*.063,1.496,.122);
  C.add(C.k.cone(.035,.084,0xcf6c39,6),0,1.462,.111,0,PI/2);
  C.rod(.061,.225,S.acc,0,1.282,0);
  const brim=C.cyl(.234,.237,.042,S.wood,0,1.612,0,14);brim.scale.z=.82;
  C.cyl(.09,.143,.163,S.wood,0,1.639,0,12);
  C.cyl(.138,.148,.032,S.wood2,0,1.66,0,12);
}

export function planter(C){
  const {S,H,f}=C,t=f.set;
  const hydro=t==='bunk9',candy=t==='nook',neon=t==='neon',square=t==='tinytown';
  const colour=t==='manor'?0x6c598c:neon?0x29dfe8:t==='ember'?0xbe7545:0x468c55;
  const pot=hydro?.458:square?.318:neon?.293:.36;
  if(square){
    C.box(.406,pot,.401,S.acc);
    for(const y of [.071,.241])C.sharp(.416,.036,.412,S.wood2,0,y);
  }else{
    C.cyl(.197,.148,pot,S.wood,0,0,0,hydro?8:16);
    C.cyl(.217,.209,.051,S.acc,0,pot-.06,0,hydro?8:16);
    if(hydro||neon)band(C,.195,.021,C.glow(),pot*.512);
  }
  band(C,.178,.021,hydro?0x75bad4:S.wood2,pot-.018);
  const bloom=candy||t==='clover'||t==='manor';
  const n=hydro?3:t==='manor'?4:bloom?5:t==='brass'?6:7;
  for(let i=0;i<n;i++){
    const a=i*2.399,r=i===0?0:.149;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const y=i===0?H-.105:pot+(H-pot)*(.694-.122*(i%3));
    const stemY=bloom?y:y-.136;
    link(C,0,pot,0,x,stemY,z,.009,colour);
    const leaf=shell(C,.086,y-pot-.087,.053,i%2?colour:0x72b966,x*.57,(pot+stemY)*.5,z*.57);
    leaf.rotation.order='YXZ';leaf.rotation.y=-a;leaf.rotation.z=-Math.atan2(r,stemY-pot);
    if(candy||t==='brass'||square){
      C.sph(.078,i%2?S.fab2:S.acc,x,y,z);
      if(candy)knob(C,.031,S.fab2,x,y,z+.062,.019);
    }else if(bloom){
      C.sph(.053,i%2?S.fab:S.fab2,x,y,z);
      C.sph(.024,S.metal,x,y,z+.042);
    }else{
      const blade=shell(C,.094,.252,.059,colour,x,y-.034,z);
      blade.rotation.order='YXZ';blade.rotation.y=-a;blade.rotation.z=-.24;
    }
  }
}
export function folding(C,bed){
  const {W,D,H,S}=C;
  bed(C);
  for(const a of pair){
    C.box(.074,H-.01,.189,S.wood2,a*(W/2-.04),0,-D/2+.13);
    for(let i=0;i<4;i++)C.sharp(.077,.032,.209,S.fab2,a*(W/2-.036),.644+i*.221,-D/2+.13);
  }
}
export function gravpad(C){
  const {S,W,H}=C,r=W/2;
  C.cyl(r-.025,r,.109,S.metal,0,0,0,24);
  band(C,r-.064,.049,S.wood2,.09);
  const g=C.named('animPad');
  band(C,r-.121,.082,S.acc,.126,g);
  band(C,r-.172,.047,S.wood2,.185,g);
  for(let i=0;i<3;i++)for(const a of pair){
    C.sharp(.283,.013,.086,C.glow(S.glow),a*.111,.231,i*.188-.181,a*-.489,g);
  }
}
export function mobile(C){
  const {W,H,D,S}=C,r=Math.min(W,D)/2;
  const hanger=H*.642;
  C.cyl(.041,.046,.037,S.wood2,0,H-.039,0,10);
  C.cyl(.007,.007,H-hanger,S.metal,0,hanger,0,6);
  const g=C.named('animMobile');g.position.y=hanger;
  for(let i=0;i<4;i++){
    const a=i*PI/2,x=.767*r*Math.cos(a),z=.767*r*Math.sin(a),h=.171+(i%3)*.092;
    link(C,0,0,0,x,0,z,.009,S.wood2,g);
    C.cyl(.006,.006,h,S.metal,x,-h,z,6,g);
    C.add(C.k.cone(.078,.126,[S.fab,S.fab2,S.acc,S.metal][i],4),x,.008-h,z,0,PI,0,g);
    C.sph(.018,S.metal,x,-h-.131,z,g);
  }
}
export function radio(C){
  const {W,H,D,S}=C,boombox=C.f.set==='tinytown';
  const y=boombox?.336:.291;
  C.box(W,y,D-.038,S.wood,0,0,-.017);
  if(boombox){
    for(const a of pair){
      knob(C,.107,S.wood2,a*.129,y*.5,D/2-.046,.03);
      knob(C,.068,S.metal,a*.129,y*.5,D/2-.027,.022);
      C.sharp(.024,H-y-.022,.036,S.wood2,a*.136,y-.012);
    }
    C.box(.294,.031,.043,S.wood2,0,H-.034);
  }else{
    C.sharp(.258,.194,.018,S.fab2,-.078,.05,.12);
    for(let i=0;i<4;i++)C.sharp(.211,.014,.015,S.wood2,-.078,.082+i*.043,.136);
    for(const v of [.101,.201])knob(C,.036,S.acc,.129,v,D/2-.042,.036);
    link(C,.146,y,-.068,.217,H-.02,-.068,.011,S.metal);
    C.sph(.019,S.acc,.217,H-.02,-.068);
  }
}
export function cot(C){
  const {W,H,D,S}=C;
  for(const side of pair){
    const z=side*D*.335;
    for(const a of pair)link(C,a*.368,.014,z,a*-.368,.306,z+.025*a,.019,S.metal);
    C.rod(.02,D-.06,S.metal,side*.395,.28,0,'z');
  }
  C.cushion(W-.102,.101,D-.061,S.fab,0,.284,0);
  C.cushion(W-.33,.108,D*.152,S.fab2,0,.381,-.713);
  C.sharp(W-.144,.009,.168,S.wood2,0,.38,.279);
}
export function mannequin(C){
  const {S}=C;
  band(C,.207,.061,S.wood2,0);
  C.cyl(.023,.032,1.56,S.wood2,0,.033,0,8);
  shell(C,.448,.694,.309,S.fab,0,1.086,0);
  shell(C,.561,.195,.268,S.fab,0,1.318,0);
  shell(C,.203,.259,.211,S.fab,0,1.579,0);
  C.cyl(.206,.208,.046,S.fab2,0,.944,0,14).scale.z=.715;
  knob(C,.054,S.metal,0,.961,.127,.031);
  C.sph(.052,S.wood2,0,1.741,0);
}
export function globe(C){
  const {S,W,H}=C,r=Math.min(W*.384,H*.314);
  band(C,W*.36,.051,S.wood2,0);
  C.cyl(.021,.033,H-.051-2*r-.082,S.wood2,0,.048,0,9);
  const centre=H-r-.056;
  const ring=C.k.mesh(new C.k.THREE.TorusGeometry(r+.033,.014,6,24),S.metal);
  C.add(ring,0,centre,0);
  const g=C.named('animGlobe');g.position.y=centre;
  C.sph(r,0x377ed6,0,0,0,g);
  for(const [a,b] of [[-.347,.371],[.141,-.173],[1.728,.294],[-1.487,-.388],[2.904,.075]]){
    const y=r*Math.sin(b),v=r*Math.cos(b);
    const land=shell(C,.797*r,r*.619,r*.159,0x67ae5a,v*Math.sin(a),y,v*Math.cos(a),g);
    land.rotation.order='YXZ';land.rotation.y=a;land.rotation.x=-b;
  }
}

export function armour(C){
  const {W,H,S}=C;
  band(C,W*.357,.109,S.wood2,0);
  C.cyl(.045,.036,1.117,S.wood2,0,.106,0,9);
  C.box(.291,.249,.244,S.wood2,0,.638,0);
  C.cyl(.269,.184,.557,S.metal,0,.768,0,8).scale.z=.64;
  C.cyl(.199,.232,.109,S.wood2,0,.815,0,8).scale.z=.68;
  C.motif(0,1.111,.154,.192);
  for(const a of pair){
    shell(C,.227,.213,.263,S.metal,.264*a,1.231,0);
    C.cyl(.067,.055,.412,S.metal,.294*a,.839,0,8);
    C.cyl(.081,.062,.123,S.wood2,.294*a,.773,0,8);
    C.sph(.067,S.metal,.294*a,.755,0);
  }
  C.cyl(.099,.107,.141,S.wood2,0,1.289,0,12);
  shell(C,.365,.389,.346,S.metal,0,1.541,0);
  C.sharp(.274,.048,.073,S.wood2,0,1.559,.128);
  C.sharp(.022,.121,.029,S.metal,0,1.477,.166);
  C.cyl(.022,.068,.198,S.acc,0,H-.314,0,7);
  shell(C,.142,.189,.097,S.acc,.032,H-.125,0).rotation.z=.344;
}
export function chimes(C){
  const {S,H,W,D}=C,wind=C.f.set==='cadet',n=wind?5:4;
  C.box(W*.884,.041,D*.81,S.wood2);
  for(const a of pair)C.cyl(.012,.016,H-.051,S.wood2,a*W*.366,.017,0,8);
  C.rod(.017,W*.891,S.wood,0,H-.053,0);
  for(let i=0;i<n;i++){
    const x=(i-(n-1)*.5)*.066,len=H*(.383+(i%3)*.093);
    C.cyl(.004,.004,.068,S.wood2,x,H-.117,0,5);
    if(wind)C.cyl(.018,.018,len,S.metal,x,H-.114-len,0,10);
    else C.sharp(.047,len,.019,i%2?S.fab2:S.fab,x,H-.114-len,0);
  }
  if(wind)for(const x of [-.051,0,.051])C.sph(.04,S.fab2,x,H-.058,0);
}
export function lute(C){
  const {W,H,S}=C,fiddle=C.f.set==='chalet';
  C.box(W*.625,.038,.229,S.wood2);
  C.cyl(.016,.02,H*.641,S.wood2,0,.03,-.072,8);
  C.rod(.017,W*.504,S.metal,0,.085,-.014);
  const r=fiddle?.136:.229;
  shell(C,r,fiddle?.138:.237,.103,S.wood,0,fiddle?.123:.168,0);
  if(fiddle){
    shell(C,.121,.103,.106,S.wood,0,.207,0);
    link(C,.104,.038,.006,.171,.381,.013,.008,S.fab2);
    link(C,.121,.042,.006,.186,.365,.013,.0018,S.metal);
  }
  C.sharp(.044,.211,.039,S.wood2,0,.193,.023);
  C.sharp(.067,.046,.05,S.wood2,0,H-.048,.019);
  knob(C,.029,S.wood2,0,.165,.041,.022);
  for(const a of pair)C.cyl(.002,.002,.311,S.fab2,a*.01,.087,.065,4);
}
export function oven(C){
  const {W,D,S,f}=C;
  const stone=f.set==='canopy',ice=f.set==='chalet';
  const body=stone?0x878775:ice?0x4d5059:0xa69c87;
  const y=ice?.146:.032,z=D/2-.097;
  if(ice)C.legs(W,D,.17,.113);
  else C.sharp(W-.094,y+.008,D-.12,body,0,0,-.036);
  C.box(W-.058,.889-y,D-.086,body,0,y,-.036);
  C.box(W,.065,D,S.wood2,0,.885);
  C.sharp(W*.642,.501,.026,0x291f20,0,.215,z);
  for(let i=0;i<3;i++){
    const h=i===1?.343:.229;
    const flame=C.add(C.k.cone(.094,h,C.glow(i%2?0xffc24d:0xe87535),8),(i-1)*.119,.287,z+.032);
    flame.scale.z=.267;
  }
  C.rod(.036,.421,S.wood2,0,.265,z+.044);
  if(ice){
    for(let i=-2;i<=2;i++)C.sharp(.019,.475,.031,S.metal,i*.084,.228,z+.079);
    C.rod(.021,W*.691,S.metal,0,.768,z+.041);
  }else{
    for(const a of pair)for(let i=0;i<4;i++)C.box(.095,.172,.079,body,a*.301,.147+i*.18,z+.032);
    if(stone)C.sharp(W-.117,.096,.082,S.wood2,0,.751,z+.037);
    else C.motif(0,.79,z+.041,.086);
  }
}
export function mapdesk(C,table){
  const {W,H,D,S}=C;
  table(C);
  C.sharp(W*.773,.004,D*.694,0xf2e2b8,0,H+.003);
  for(const [x,z,r] of [[-.201,0,.141],[.221,-.044,.098],[.11,.10,.044]]){
    C.cyl(r,r,.004,0x7fb469,x,H+.006,z,9);
  }
  for(let j=0;j<6;j++)C.cyl(.021,.021,.002,S.wood2,-.15+j*.072,H+.01,.112*Math.sin(j),7);
}
export function shed(C){
  const {W,D,H,S}=C;
  const y=H*.72,rise=H-y-.066;
  C.box(W-.164,y,D-.146,S.wood);
  for(let i=-3;i<=3;i++)C.sharp(.017,y,.017,S.wood2,W*.131*i,0,D*.5-.071);
  C.sharp(W*.432,y*.852,.034,S.wood2,0,0,D*.5-.054);
  C.sharp(W*.364,y*.8,.027,S.wood,0,0,D*.5-.026);
  knob(C,.029,S.metal,W*.126,y*.431,D*.5-.031,.027);
  const w=W-.169,d=D-.151;
  // Clipped gable under two pitched leaves, including the front and back.
  const shape=new C.k.THREE.Shape();
  shape.moveTo(-w*.5,0);shape.lineTo(0,rise);shape.lineTo(w*.5,0);shape.closePath();
  const block=new C.k.THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
  C.add(C.k.mesh(block,S.wood),0,y-.022,-d*.5);
  for(const a of pair){
    const panel=C.sharp(Math.hypot(W/2,rise),.067,D,S.fab2,a*W*.242,y+rise*.51,0);
    panel.geometry.translate(0,-.033,0);panel.rotation.z=-a*Math.atan2(rise,W/2);
  }
}

export function musicbox(C){
  const {W,H,D,S}=C,bottom=.185;
  C.box(W*.829,bottom,D-.041,S.wood,0,0,.015);
  C.box(W*.836,H-bottom,D*.118,S.wood2,0,bottom,-.117);
  C.sharp(W*.726,H-bottom-.042,.009,S.fab2,0,bottom+.021,-.095);
  C.rod(.012,.048,S.metal,.221,.082,.004);
  C.sharp(.021,.069,.027,S.metal,.238,.069,.004);
  C.motif(0,.082,D/2-.006,.087);
  const platform=C.named('animTile');
  platform.position.set(0,bottom,.024);
  C.cyl(.104,.112,.016,S.metal,0,0,0,18,platform);
  C.cyl(.009,.009,.149,S.wood2,0,.015,0,7,platform);
  C.sph(.027,S.acc,0,.169,0,platform);
  for(const side of pair){
    const x=.066*side;
    shell(C,.048,.051,.068,S.fab2,x,.044,0,platform);
    C.sph(.024,S.fab2,x,.078,.019*side,platform);
    C.sph(.013,S.acc,x,.075,.041*side,platform);
    C.sph(.008,S.wood2,x+.021*side,.083,.027*side,platform);
  }
}

// A back column through the saddle would also run through its rider. Mount
// the spindle in the mane, leaving the whole centre of the horse usable.
export function merry(C){
  const {S,H}=C,gold=0xf1ba51,cream=0xfff4d4,deep=0x8e3841;
  band(C,.492,.089,S.wood2,0);
  band(C,.462,.023,gold,.087);
  const horse=C.named('animRide');horse.position.y=.385;
  C.cyl(.038,.038,1.91,gold,0,-.328,.414,10,horse);
  for(const y of [.37,.41,1.282,1.324])C.cyl(.048,.048,.022,deep,0,y,.414,12,horse);
  for(const side of pair){
    for(const z of [-.186,.182]){
      const end=z*1.44,x=side*.08;
      link(C,x,-.032,z,x,-.142,end,.034,cream,horse);
      link(C,x,-.142,end,x,-.217,end+.022,.026,cream,horse);
      C.cyl(.027,.038,.037,deep,x,-.233,end+.022,8,horse);
    }
  }
  shell(C,.287,.236,.609,cream,0,.019,0,horse);
  shell(C,.134,.228,.101,S.acc,0,.014,-.299,horse).rotation.x=.616;
  link(C,0,.02,.17,0,.254,.299,.084,cream,horse);
  shell(C,.163,.173,.206,cream,0,.25,.321,horse);
  shell(C,.126,.098,.131,deep,0,.219,.391,horse);
  shell(C,.082,.257,.101,S.acc,0,.192,.176,horse).rotation.x=.58;
  for(const a of pair){
    C.sph(.014,deep,a*.077,.27,.333,horse);
    C.add(C.k.cone(.032,.079,cream,5),a*.038,.309,.294,0,0,0,horse);
    C.sharp(.019,.126,.166,S.acc,a*.14,.051,-.021,0,horse);
    C.sph(.019,gold,a*.147,.083,-.021,horse);
  }
  C.rod(.015,.34,gold,0,.179,.253,'x',8,horse);
  C.box(.271,.067,.284,S.fab,0,.116,-.036,0,horse);
  C.named('animSaddle',horse).position.set(0,.187,-.036);
  band(C,.477,.084,S.fab2,H-.271);
  C.add(C.k.cone(.49,.188,S.acc,14),0,H-.188);
  for(let j=0;j<14;j++){
    const a=j*Math.PI/7;
    C.sph(.031,j%2?S.fab:gold,.451*Math.cos(a),H-.258,.451*Math.sin(a));
  }
}
