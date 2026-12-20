// Common cushion and support heights match the seated rig. The woodwork,
// arms and backrests follow each suite rather than changing the sit pose.
import {family,crest,disc,ell,inlay} from './joinery.js';
const sides=[-1,1];

function base(C,type){
  const {W,D,S}=C;
  const beam=(w,h,d,x,y,z,c)=>C.sharp(w,h,d,c,x,y,z);
  switch(type){
    case 'slope':case 'fold':
      for(const side of sides){
        const x=side*(W/2-.216);
        beam(.069,.278,D-.088,x,0,0,S.metal);
        if(type==='slope')beam(.068,.048,D-.061,x,.048,0,S.acc);
      }
      C.cushion(W-.124,.164,D-.046,S.fab,0,.236,0);
      break;
    case 'bubble':case 'pennant':case 'city':
      C.cushion(W-.47,.196,D-.165,S.wood2,0,0,0);
      C.cushion(W,.249,D-.038,S.fab,0,.151,0);
      beam(W-.167,.049,.031,0,.229,D/2-.016,S.acc);
      if(type==='city')for(const i of [-1,0,1]){
        C.sharp(W*.259,.169,.04,i===0?S.fab2:S.wood,i*W*.278,.196,D/2-.024);
        C.sharp(.106,.037,.036,S.wood2,i*W*.278,.282,D/2-.019);
      }
      break;
    case 'bow':case 'pine':case 'castle':case 'frond':
      for(const s of sides){
        const x=s*(W/2-.107);
        if(type==='pine')C.rod(.074,D-.03,S.wood2,x,.074,0,'z');
        else beam(.135,.154,D-.053,x,0,0,S.wood2);
        beam(.103,.232,D-.112,x,.102,0,S.wood);
      }
      beam(W,.088,D-.031,0,.172,0,S.wood2);
      for(let j=-3;j<=3;j++){
        C.sharp(W*.134,.129,D-.029,S.wood,j*W/7.3,.253,0);
      }
      C.cushion(W-.04,.048,D-.021,S.fab,0,.352,0);
      break;
    case 'cloud':case 'bun':
      for(const s of sides)ell(C,S.wood2,s*.314*W,.084,0,.274*W,.168,D*.868);
      C.cushion(W,.267,D,S.fab,0,.133,0);
      break;
    case 'circus':
      C.legs(W,D,.163,.125);
      C.cushion(W,.267,D-.073,S.fab,0,.133,0);
      for(let j=-4;j<=4;j++){
        const x=j*W/9.33;
        C.sharp(W/9.5,.144,.08,j%2?S.fab2:S.fab,x,.194,D/2-.043);
        ell(C,j%2?S.fab2:S.fab,x,.194,D/2-.043,W/9.5,.144,.079);
      }
      break;
    default:
      C.legs(W,D,.116,.115);
      C.cushion(W,.294,D-.037,S.fab,0,.106,0);
      if(type==='fan'||type==='step')beam(W-.091,.024,D-.018,0,.154,0,S.metal);
  }
}

function arms(C,type){
  const {S,W,D}=C;
  for(const side of sides){
    const x=side*(W/2-.09),front=D/2;
    switch(type){
      case 'bow':case 'pine':case 'frond':case 'fold':
        for(const end of sides){
          const z=end*(front-.12);
          if(type==='pine')C.cyl(.044,.056,.437,S.wood2,x,.235,z,9);
          else C.box(.088,.341,.087,S.wood,x,.318,z);
          if(type==='bow')C.cyl(.054,.054,.047,S.fab2,x,.478,z,12);
        }
        if(type==='frond')for(let i=-1;i<=1;i++)C.cyl(.013,.018,.287,S.wood2,x,.387,i*.14,6);
        C.box(.174,.084,D-.05,S.wood2,x,.636,0);
        if(type==='fold')C.sharp(.134,.009,D-.167,S.fab,x,.709,0);
        break;
      case 'bloom':case 'bun':case 'step':case 'fan':case 'spire':
        C.cushion(.158,.27,D-.04,S.fab,x,.313,0);
        C.rod(.089,D-.042,type==='step'?S.wood2:S.fab,x,.631,0,'z',12);
        disc(C,type==='fan'?S.metal:S.acc,x,.631,front-.025,.069,.023,12);
        disc(C,type==='spire'?S.wood2:S.fab2,x,.631,front-.006,.03,.005,10);
        break;
      case 'castle':
        C.sharp(.171,.281,D-.055,S.wood,x,.361,0);
        for(let i=-2;i<=2;i++)C.sharp(.176,.096,.109,S.wood2,x,.624,.172*i);
        C.sharp(.048,.206,D-.022,S.metal,x,.397,0);
        break;
      case 'cloud':
        C.cushion(.179,.234,D-.02,S.fab,x,.309,0);
        for(let i=-1;i<=1;i++)ell(C,S.fab2,x,.546,.244*i,.176,.348,.356);
        break;
      case 'slope':
        C.cushion(.144,.313,D-.105,S.wood2,x,.349,0);
        C.sharp(.16,.048,D-.088,S.acc,x,.558,0);
        C.cushion(.171,.061,D-.023,S.fab,x,.658,0);
        break;
      default:
        C.cushion(.176,.432,D-.04,S.fab,x,.289,0);
        if(type==='bubble'||type==='pennant'||type==='city'){
          C.sharp(.157,.097,.027,S.wood2,x,.483,front-.019);
          disc(C,S.acc,x,.531,front-.014,.03,.012,12);
        }
    }
  }
}

function back(C,type){
  const {S,W,H,D}=C,w=W-.352,z=-D/2+.111;
  if(type==='rail'||type==='fold'){
    const n=W<1?1:type==='fold'?3:2;
    for(let i=0;i<n;i++)C.cushion(w/n-.016,H-.324,.221,S.fab,(i-(n-1)/2)*w/n,.317,z);
    if(type==='rail'&&W>1)C.cushion(.325,.254,.103,S.acc,-.543,.519,z+.146);
    return;
  }
  if(type==='bubble'||type==='cloud'||type==='bloom'){
    const n=type==='bloom'?5:type==='bubble'?2:3;
    const span=w/n;
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*span;
      const h=H-(type==='bubble'?.008:type==='cloud'?[.065,0,.152][i]:.062*Math.abs(i-2));
      C.cushion(span-.008,h-.43,.22,S.fab,x,.352,z);
      ell(C,S.fab,x,h-.083,z,span-.008,.16,.212);
      if(type==='bubble'){
        disc(C,S.metal,x,.718,z+.101,.137,.015);
        disc(C,S.fab2,x,.718,z+.113,.087,.009);
      }else disc(C,S.acc,x,.694,z+.105,.031,.015,10);
    }
    if(type==='bloom')C.motif(0,.799,z+.116,.097);
    return;
  }
  const rolled=['spire','bun','fan','step'].includes(type);
  const foot=type==='castle'?.103:type==='spire'?.225:rolled?.197:.156;
  C.cushion(w,H-foot-.317,.211,S.fab,0,.34,z);
  crest(C,w-.039,H-.018,z,foot,.196,rolled?S.fab:S.wood2);
  if(type==='pennant'||type==='slope'){
    for(const s of sides)C.sharp(.067,.208,.02,S.acc,s*w*.367,.538,z+.103);
  }
  if(type==='pine'||type==='frond'||type==='bow'){
    for(const i of [-2,-1,1,2])inlay(C,S.wood2,i*.276,.657,z+.102,.028,.22,.021,i*.103);
  }
  if(rolled)for(const i of [-2,-1,1,2]){
    disc(C,S.metal,i*.327,.683,z+.101,.022,.014,10);
  }
  C.motif(0,.659,z+.111,.128);
}
function launchBase(C){
  const {S,W,D}=C;
  C.box(W-.126,.094,D-.059,S.wood2,0,0,0);
  for(let j=-2;j<=2;j++){
    const x=.376*j;
    for(let i=0;i<4;i++){
      inlay(C,S.metal,x,.124+.051*i,D/2-.134,.197,.038,.055,(i%2?1:-1)*.283);
    }
    C.cyl(.038,.04,.285,S.wood,x,.061,-.182,8);
  }
  C.cushion(W,.097,D,S.fab,0,.303,0);
}
export function sofa(C){
  const {W,D,S}=C,type=family(C)[0],spring=C.f.builder==='springsofa';
  if(spring)launchBase(C);else base(C,type);
  const surface=spring?C.named('animFoam'):C.g;
  if(spring)surface.position.y=.4;
  const seats=W<1||spring||type==='slope'?1:['city','pennant','fan'].includes(type)?3:2;
  const each=(W-.37)/seats;
  for(let i=0;i<seats;i++){
    const x=(i-(seats-1)/2)*each;
    const color=seats===3&&i===1?S.acc:S.fab2;
    C.cushion(each-.014,.14,D-.278,color,x,spring?0:.4,.075,surface);
  }
  arms(C,type);back(C,type);
  if(spring)C.motif(0,.362,D/2-.008,.136);
}
