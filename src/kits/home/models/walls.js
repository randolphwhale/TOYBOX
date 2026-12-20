// Shallow relief for catalogue hangings. All details face +Z and the back
// edge is flush with the room. These windows are decorative panes.
const PI=Math.PI;
const pair=[-1,1];
function badge(C,x,y,z,r,c,n=16){
  const m=C.cyl(r,r,.005,c,x,y,z,n);m.rotation.x=PI/2;return m;
}
function stroke(C,x,y,z,w,h,c,ang=0){
  const m=C.sharp(w,h,.005,c,x,y,z);
  m.geometry.translate(0,-h/2,0);m.rotation.z=ang;return m;
}
function triangle(C,x,y,z,w,h,c,ang=0){
  const k=C.k,{THREE}=k;
  const shape=new THREE.Shape();
  shape.moveTo(-w/2,0);shape.lineTo(0,h);shape.lineTo(w/2,0);shape.closePath();
  const m=k.mesh(new THREE.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:false}),c);
  return C.add(m,x,y,z,0,0,ang);
}
function blossom(C,x,y,z,r,a,b){
  for(let j=0;j<5;j++)badge(C,x+Math.cos(j*1.257)*r*.58,y+Math.sin(j*1.257)*r*.58,z,r*.41,a,9);
  badge(C,x,y,z+.004,r*.4,b,12);
}
function star(C,x,y,z,r,c){
  stroke(C,x,y,z,r,.016,c);stroke(C,x,y,z+.001,.016,r,c);
}
export function artwork(C){
  const {W,H,D,S}=C,z=-D/2,t=C.f.set;
  const night=['bunk9','manor','bigtop'].includes(t);
  const paper=night?0x293462:t==='nook'||t==='studio'?0xfff1ca:0xbbe7f2;
  const ink=night?0xfbe693:S.wood2,cream=0xfdf2d5;
  C.box(W,H,.029,S.wood2,0,0,z+.0145);
  C.sharp(W-.062,H-.062,.006,S.wood,0,.031,z+.029);
  C.sharp(W-.117,H-.117,.004,paper,0,.0585,z+.034);
  switch(t){
    case 'clover':
      stroke(C,0,.169,.013,.006,.211,S.acc);
      for(const a of pair){
        stroke(C,.069*a,.206,.013,.007,.214,S.acc,-a*.785);
        blossom(C,.142*a,.282,.018,.071,S.fab,cream);
      }
      blossom(C,0,.394,.019,.101,cream,S.acc);
      break;
    case 'bunk9':
      for(const [x,y] of [[-.25,.16],[.10,.451],[.244,.302],[-.134,.397],[-.036,.239],[.175,.16]])star(C,x,y,.019,.038,ink);
      stroke(C,-.069,.201,.011,.172,.006,S.acc,.94);
      badge(C,.10,.24,.017,.075,S.fab2);
      stroke(C,.10,.24,.022,.254,.012,S.acc,-.33);
      break;
    case 'cabin':
      stroke(C,0,.126,.011,.652,.11,0x498bb6);
      stroke(C,0,.183,.015,.386,.069,ink);
      stroke(C,-.049,.321,.016,.017,.268,S.wood2);
      triangle(C,.048,.235,.02,.163,.191,cream);
      triangle(C,-.15,.238,.02,.147,.142,S.fab2);
      badge(C,.211,.413,.018,.057,S.metal);
      break;
    case 'manor':
      badge(C,.204,.393,.014,.084,cream);
      badge(C,.165,.41,.018,.073,paper);
      for(const [x,w,h] of [[-.13,.408,.219],[.095,.359,.122],[.229,.211,.136]])triangle(C,x,.072,.021,w,h,S.wood);
      stroke(C,-.11,.273,.022,.111,.136,S.wood2);
      triangle(C,-.11,.341,.024,.164,.113,S.fab);
      badge(C,-.11,.302,.025,.022,cream,8);
      break;
    case 'nook':
      for(let j=0;j<4;j++)stroke(C,.113,.405-j*.062,.012,.28-j*.021,.012,S.wood2);
      stroke(C,-.179,.267,.014,.21,.114,S.fab);
      badge(C,-.179,.33,.016,.11,S.fab2);
      badge(C,-.179,.436,.022,.031,S.acc);
      stroke(C,-.179,.186,.02,.233,.019,ink);
      break;
    case 'studio':
      badge(C,.186,.412,.016,.076,S.acc);
      for(const [x,w,h] of [[-.129,.402,.286],[.108,.323,.145]])triangle(C,x,.078,.013,w,h,S.wood2);
      triangle(C,-.129,.281,.018,.116,.084,cream);
      for(let i=0;i<4;i++)stroke(C,.174,.08+i*.044,.02,.287-i*.037,.011,S.fab2);
      break;
    case 'tinytown':
      for(const a of [-.219,0,.229]){
        stroke(C,a,.307,.013,.042,.44,cream);
        stroke(C,a*.31,.30+a*.74,.014,.452,.04,cream);
      }
      for(const [x,y,c] of [[-.125,.36,S.acc],[.132,.211,S.fab2],[-.135,.212,0x60bd74],[.133,.388,S.fab]]){
        stroke(C,x,y,.017,.119,.088,c);
      }
      badge(C,0,.298,.023,.045,S.wood2);
      break;
    case 'bigtop':
      triangle(C,0,.261,.014,.503,.215,S.fab2);
      triangle(C,0,.261,.019,.247,.215,S.acc);
      stroke(C,0,.179,.016,.431,.161,S.fab);
      triangle(C,0,.099,.022,.18,.156,paper);
      for(const a of pair)star(C,a*.215,.408,.019,.057,ink);
      break;
    case 'cadet':
      for(const [x,y,r] of [[-.245,.158,.07],[-.145,.212,.09],[.248,.414,.072],[.167,.38,.046]]){
        badge(C,x,y,.014,r,cream);
      }
      for(let j=0;j<9;j++)badge(C,-.21+j*.05,.163+j*.034+Math.sin(j*.81)*.072,.019,.012,S.wood2,8);
      triangle(C,.191,.417,.024,.106,.114,S.acc,-1.069);
      break;
  }
}
export function banner(C){
  const {W,H,S}=C;
  C.rod(.018,W-.025,S.wood2,0,H-.024,0);
  stroke(C,0,.384,-.013,.52,.373,S.fab);
  triangle(C,0,.207,-.015,.52,.207,S.fab,PI);
  triangle(C,0,.316,.004,.289,.177,S.fab2,PI);
  stroke(C,0,.382,.006,.285,.14,S.fab2);
  star(C,0,.327,.014,.117,S.acc);
  for(const a of pair)stroke(C,a*.22,.392,.002,.023,.35,S.metal);
}
export function pennant(C){
  const {H,S}=C;
  C.rod(.018,H,S.wood2,-.34,H*.5,0,'y');
  triangle(C,-.335,.335,.002,.388,.717,S.fab,-PI/2);
  triangle(C,-.305,.335,.008,.289,.542,S.fab2,-PI/2);
  badge(C,-.175,.336,.013,.065,S.acc,5);
  star(C,-.175,.336,.018,.081,S.wood2);
}
export function windowPane(C){
  const {W,H,D,S}=C,t=C.f.set,z=-D/2;
  const moon=t==='manor',bright=t==='cadet'||t==='clover',pink=t==='nook';
  const shade=moon?0x485586:t==='chalet'?0xacf0ff:t==='neon'?0x307499:0xcfeaff;
  const curtain=['clover','nook','bigtop','chalet','suite','cadet'].includes(t);
  const sill=moon?.68:pink?.93:t==='bigtop'?.851:t==='brass'?.757:W-.092;
  const sep=t==='club'?.071:t==='chalet'?.107:moon?.157:t==='tinytown'?.041:.09;
  const span=H-sep*2;
  C.sharp(sill,span,.026,S.wood2,0,sep,z+.013);
  C.sharp(sill-.079,span-.077,.01,C.glow(shade),0,sep+.04,z+.027);
  if(t==='neon'||t==='tinytown'){
    const n=t==='neon'?4:3;
    for(let i=1;i<n;i++){
      stroke(C,i*sill/n-sill/2,.5,.002,.024,span,S.wood);
      stroke(C,0,i*span/n+sep,.002,sill,.024,S.wood);
    }
    if(t==='neon')for(let i=0;i<4;i++)stroke(C,(i-1.5)*.23,.806,.012,.135,.024,S.fab2);
  }else{
    const offset=bright?.574:t==='club'?.402:.499;
    if(moon){
      badge(C,.132,.684,-.004,.091,0xffefc0);
      badge(C,.09,.701,.001,.078,C.glow(shade));
      for(const a of pair)star(C,a*.18,.329,.006,.048,S.fab2);
    }
    C.sharp(.034,span,.022,S.wood,0,sep,.002);
    C.sharp(sill,.04,.022,S.wood,0,offset,.003);
  }
  if(curtain){
    const x=sill*.421;
    const swag=t==='clover'||t==='bigtop'||t==='nook';
    for(const side of pair){
      if(swag){
        const m=C.sharp(.166,span*.6,.014,S.fab,x*side,sep+.03,.02);
        m.rotation.z=-side*.111;
        stroke(C,side*x,.723,.023,.157,span*.48,S.fab,-side*.118);
        stroke(C,side*x,.565,.029,.179,.024,S.acc);
      }else C.sharp(.123,span,.023,S.fab,x*side,sep,.017);
    }
    if(pink||t==='bigtop'){
      for(let i=-3;i<=3;i++)badge(C,sill*i*.134,1-sep,.02,.066,i%2?S.fab2:S.fab);
    }
  }
  if(bright){
    if(t==='clover')blossom(C,.217,.283,.018,.084,S.fab,S.metal);
    else for(const a of [-.18,-.116,-.05])badge(C,a,.329,.008,a===-.116?.086:.051,0xffffff);
  }
  const width=t==='chalet'?W-.082:W-.042;
  C.box(width,.054,D,S.wood2,0,sep-.028,0);
  if(moon)triangle(C,0,1-sep-.012,-.005,sill,.148,S.wood2);
  else if(t==='suite'){
    for(let i=-2;i<=2;i++)badge(C,i*.154,.922,-.004,.056,S.metal,6);
  }else if(t==='brass'||t==='club'||t==='tinytown'){
    C.sharp(width,.045,.063,S.wood,0,H-sep-.015,.005);
  }
}
export function porthole(C){
  const {S,W,H}=C,ship=C.f.set==='cabin',r=W*.486;
  const n=ship?32:12;
  badge(C,0,H/2,-.032,r,S.wood2,n);
  discRing(C,r,n,S.metal);
  badge(C,0,H/2,.005,r*.809,C.glow(ship?0xa1e3f7:0x214379),n);
  if(ship){
    for(let j=0;j<3;j++)stroke(C,0,.34-j*.044,.013,.621-j*.061,.021,[0x28a2bd,S.fab2,S.fab][j]);
    badge(C,.161,.591,.013,.085,0xffdc86);
  }else{
    badge(C,.124,.521,.012,.128,S.fab2);
    stroke(C,.124,.522,.019,.423,.016,S.acc,.417);
    for(const [x,y] of [[-.218,.59],[-.085,.742],[-.154,.287]])star(C,x,y,.018,.057,S.metal);
  }
}
function discRing(C,r,n,c){
  const m=C.cyl(r*.956,r,.029,c,0,C.H/2,-.03,n);
  m.rotation.x=PI/2;
  // Window disc and studs are shallow enough to sit in the wall layer.
  for(let i=0;i<8;i++)badge(C,Math.sin(i*PI/4)*r*.908,C.H/2+Math.cos(i*PI/4)*r*.908,.001,.017,C.S.wood2,8);
}
