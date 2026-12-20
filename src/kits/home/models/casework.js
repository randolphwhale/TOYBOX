// Freestanding casework. Decorative cut-outs, recessed bays and drawer
// pedestals all finish below the specified continuous support plane.
import {family,inlay,disc,crest,ell} from './joinery.js';
import {MILESTONES,milestoneKey} from '../data/museum.js';
import {mergeByMaterial} from '../../../parts/homeMerge.js';
const sides=[-1,1],PI=Math.PI;

function beam(C,c,x0,y0,x1,y1,z,w=.051,d=.029){
  const dx=x1-x0,dy=y1-y0;
  return inlay(C,c,(x0+x1)/2,(y0+y1)/2,z,w,Math.hypot(dx,dy),d,-Math.atan2(dx,dy));
}

function drawers(C,x,width,y,top,n){
  const {S,D}=C,z=D/2-.021,dy=(top-y)/n;
  C.box(width,top-y,D-.078,S.wood,x,y,-.014);
  for(let i=0;i<n;i++){
    const h=y+i*dy;
    C.sharp(width-.036,dy-.033,.026,S.wood2,x,h+.017,z-.026);
    if(n<3||width>.51){
      C.sharp(width*.46,.019,.041,S.metal,x,h+.5*dy,z-.009);
    }else disc(C,S.metal,x,h+dy*.57,z-.024,.024,.042,12);
  }
}

export function desk(C){
  const {W,D,S}=C,H=.78,style=family(C)[4],type=family(C)[0];
  const z=D/2-.082;
  C.box(W,.055,D,S.wood,0,H-.055);
  C.sharp(W-.104,.07,D-.1,S.wood2,0,H-.122);
  const side=W*.418;
  const table=['wire','wing','cross','frame','steel','twig'].includes(style);
  if(table){
    const box=style==='frame';
    for(const sign of sides){
      const x=side*sign;
      if(style==='cross'||style==='wire'){
        // Side frames rotate around their midpoints, never around a leg end.
        for(const end of sides){
          const strut=inlay(C,style==='cross'?S.wood:S.metal,x,.343,0,.043,.778,.046);
          strut.rotation.x=end*.548;
        }
        C.rod(.031,D-.084,S.wood2,x,.03,0,'z',8);
        C.rod(.032,.074,S.metal,x,.347,0);
      }else if(style==='wing'){
        ell(C,S.wood2,x,.091,0,.153,.182,D-.062);
        ell(C,S.wood,x,.354,0,.082,.687,D-.155);
      }else if(style==='twig'){
        for(const a of sides)C.cyl(.037,.061,.686,S.wood2,x,0,z*a,9);
        beam(C,S.wood2,x,.287,sign*.237,.675,-z,.062,.067);
      }else{
        if(box){
          C.sharp(.069,.047,D-.057,S.wood2,x,0,0);
          for(const a of sides)C.sharp(.054,.658,.067,S.wood2,x,.025,z*a);
        }else{
          C.rod(.064,D-.058,S.metal,x,.064,0,'z',12);
          C.cyl(.047,.063,.644,S.metal,x,.036,0,12);
        }
      }
    }
    const skip=style==='steel'||style==='wire';
    const double=style==='frame'||style==='cross';
    if(double)drawers(C,0,W-.264,.502,.661,1);
    else if(!skip)drawers(C,.247,.418,.422,.665,1);
    else C.sharp(W-.207,.236,.033,S.acc,0,.43,-z);
  }else{
    // Raised pedestal drawers free up a shoe cubby or a row of book boxes.
    const raised=type==='bloom'||type==='step'||type==='bun'||type==='pine';
    const support=type==='fan'||type==='city'||type==='castle';
    const height=raised?(type==='step'?.272:.186):0;
    const x=W*.297;
    if(type==='city'){
      for(const a of sides){
        drawers(C,a*.394,.296,.164,.68,3);
        C.sharp(.256,.166,D-.14,S.wood2,a*.394,0);
      }
    }else{
      drawers(C,x,W*.334,height,.68,raised||support?2:3);
      if(raised){
        if(type==='step'){
          for(const a of sides)C.sharp(.049,.284,D-.116,S.metal,x+a*.169,0);
          C.sharp(.341,.068,D-.161,S.wood2,x,.037);
        }else{
          for(const a of sides)for(const b of sides)C.leg(x+a*.137,b*z,height+.014);
        }
      }
      if(support){
        C.sharp(.075,.676,D-.088,S.wood,-side);
        C.sharp(.17,.066,D-.029,S.wood2,-side);
        if(type==='fan')C.sharp(.103,.176,D-.056,S.metal,-side,.016);
      }else for(const a of sides)C.leg(-side,a*z,.689);
      if(type==='step'||type==='pine'){
        C.rod(.036,D-.056,S.wood2,-side,.051,0,'z',10);
        C.sharp(.712,.052,.042,S.wood2,-.146,.112,0);
      }
      if(type==='spire')for(const a of sides){
        beam(C,S.wood2,-side,.368,-.297,.682,a*z,.04,.047);
        C.sharp(.121,.075,.13,S.wood2,-side,0,a*z);
      }
      if(type==='pennant'){
        C.sharp(.694,.27,.043,S.acc,-.146,.394,-z);
        C.sharp(.702,.044,.045,S.wood,-.144,.425,-z);
      }
    }
  }
  const center=table||type==='city'?0:-W*.17;
  C.sharp(W*.498,.003,D*.64,S.fab2,center,H-.002);
  C.sharp(.026,.002,D*.64,S.acc,center-W*.203,H+.001);
}

// A real opening reads from both sides. When a case has an open back, tie
// its shelves to stiles and braces instead of floating the books.
function bookFrame(C,type,tiers){
  const {S,W,H,D}=C;
  const z=-D/2+.026,a=.416*W,dh=(H-.115)/tiers;
  for(const sign of sides){
    const x=sign*(W/2-.046);
    if(['rail','bow','frond','bloom','pine','slope','fan','circus'].includes(type)){
      for(const end of sides){
        if(type==='circus'||type==='pine'||type==='frond'){
          C.cyl(.031,.044,H-.087,S.wood2,x,.041,end*(D/2-.05),9);
          if(type==='circus')for(let i=0;i<tiers;i++){
            C.cyl(.043,.039,.125,S.acc,x,.092+i*dh,end*(D/2-.05),9);
          }
        }else C.sharp(.053,H-.063,.06,S.wood,x,.03,end*(D/2-.05));
      }
    }else if(type==='bubble'){
      for(let j=0;j<tiers;j++){
        const y=.092+j*dh;
        C.cushion(.071,dh*.613,D-.013,S.wood,x,y,0);
        C.cyl(.019,.032,dh*.51,S.metal,x,y+dh*.55,0,9);
      }
    }else if(type==='cloud'||type==='bun'){
      for(let j=0;j<tiers;j++){
        const y=.085+(j+.5)*dh;
        ell(C,S.wood,x,y,0,.092,dh*1.09,D-.023);
        if(type==='bun')ell(C,S.acc,x,y,.013,.099,.064,.064);
      }
    }else C.box(.058,H-.055,D-.03,S.wood,x,.025);
  }
  switch(type){
    case 'bow':
      for(const sign of sides)beam(C,S.acc,-a*sign,.079,a*sign,H-.055,z,.037,.029);
      disc(C,S.metal,0,H/2,z+.025,.058,.033,10);break;
    case 'bloom':
      C.sharp(.072,H-.083,.031,S.wood2,0,.042,z);
      for(let j=0;j<tiers;j++)for(const sign of sides){
        const y=.132+dh*j;
        ell(C,S.acc,sign*.15,y+dh*.394,z,.439,.126,.039).rotation.z=sign*.614;
      }
      break;
    case 'rail':
      for(const sign of sides)C.sharp(.083,H-.127,.04,S.wood2,sign*W*.268,.073,z);
      break;
    case 'pine':
      for(let j=0;j<tiers;j+=2)for(const sign of sides){
        const y=.091+j*dh;
        beam(C,S.wood2,sign*a,y,0,y+dh-.013,z,.061,.031);
      }
      break;
    case 'frond':
      C.sharp(.072,H-.086,.031,S.wood2,0,.043,z);
      for(let j=0;j<tiers;j++){
        const y=.096+j*dh;
        beam(C,S.wood2,0,y,(j%2?-a:a),y+dh-.019,z,.059,.034);
      }
      break;
    case 'fan':
      for(let j=-2;j<=2;j++)beam(C,S.metal,j*.055,.094,j*.217,H-.065,z,.052,.03);
      break;
    case 'slope':
      for(let j=0;j<tiers;j++){
        const y=.096+j*dh;
        beam(C,S.wood2,j%2?a:-a,y,j%2?-a:a,y+dh-.018,z,.048,.03);
      }
      break;
    case 'fold':case 'step':case 'cloud':
      for(let j=0;j<tiers;j++){
        const width=(type==='step'?.286+.151*j:type==='cloud'?.39:.57)*W;
        C.sharp(width,dh,.031,S.wood2,(W*.452-width/2)*(j%2?1:-1),.084+j*dh,z);
      }
      break;
    case 'city':
      for(let j=-2;j<=2;j++){
        const h=H-.123-Math.abs(j)*.351;
        C.sharp(W*.18,h,.033,S.wood2,W*.18*j,.082,z);
      }
      break;
    case 'circus':
      for(let i=-3;i<=3;i+=2)C.sharp(.129,H-.095,.032,i>0?S.acc:S.fab2,i*.112,.039,z);
      break;
    case 'bubble':
      for(let j=0;j<tiers;j++){
        const y=.09+dh*j;
        C.sharp(W-.133,.138,.04,S.wood2,0,y,z);
      }
      break;
    case 'castle':
      C.sharp(W*.916,H-.541,.032,S.wood2,0,.07,z);
      for(let j=-2;j<=2;j++)C.sharp(W*.096,.312,.032,S.wood2,j*.186,.07+H-.541,z);
      break;
    case 'spire':
      for(const sign of sides){
        C.sharp(.186,H-.139,.033,S.wood2,sign*.346,.07,z);
        beam(C,S.wood2,sign*.265,H-.464,0,H-.085,z,.103,.036);
      }
      break;
    case 'bun':
      for(let i=0;i<tiers;i++){
        C.sharp(W*.87,dh*.603,.029,S.wood2,0,.082+dh*i,z);
        for(let j=-2;j<=2;j++)ell(C,S.wood2,W*.173*j,.082+dh*(i+.597),z,W*.174,.163,.028);
      }
      break;
    default:C.sharp(W-.109,H-.154,.033,S.wood2,0,.082,z);
  }
}

// Preview every tier in the editor. The play instance selects earned cups
// from the same keys that gate museum grants, including old profiles.
function award(C,i,x,y){
  const {S}=C;
  const metal=[0xbc7044,0xc0ccdb,0xf0bf3d][i>>1];
  const cup=C.named('animAward:'+MILESTONES[i][0]);
  cup.userData.milestone=milestoneKey(MILESTONES[i][0]);
  cup.position.set(x,y,0);
  const stem=.085+i*.013;
  C.cyl(.063,.073,stem,metal,0,0,0,8,cup);
  C.cyl(.023,.047,.11,metal,0,stem,0,12,cup);
  const bowl=stem+.09;
  C.cyl(.12,.035,.133,metal,0,bowl,0,16,cup);
  C.cyl(.126,.126,.024,metal,0,bowl+.125,0,16,cup);
  for(const side of sides){
    C.rod(.016,.149,metal,side*.088,bowl+.11,0,'x',8,cup);
    C.cyl(.016,.011,.096,metal,side*.143,bowl+.016,0,8,cup);
    C.rod(.013,.114,metal,side*.096,bowl+.021,0,'x',8,cup);
  }
  mergeByMaterial(cup);
  C.sharp(.264,.036,.249,S.wood2,x,y-.035,0);
}
function bookRow(C,type,t,y){
  const {W,S}=C;
  if(type==='rail')return C.books(W-.165,y,0,t===0?9:7);
  const upright=['pennant','bubble','step','slope'].includes(type);
  const scroll=['pine','fan','bow','castle'].includes(type);
  const colours=[S.fab,S.acc,S.wood2,S.fab2];
  const side=t===2?-1:1,count=t===4?4:upright?6:7;
  for(let i=0;i<count;i++){
    const w=upright?.078:.059,h=upright?.216:.179+.021*((i+t)%4);
    const x=(-.368+i*(w+.009))*side;
    C.sharp(w,h,.173,colours[(i+t)%4],x,y,0);
    C.sharp(w-.016,.023,.008,colours[(i+t+1)%4],x,y+h*.67,.087);
  }
  if(t===4)return;
  const x=.258*side;
  if(scroll){
    for(const i of [-1,0,1]){
      const h=y+(i===0?.129:.046);
      C.rod(.046,.211,S.fab2,x+i*.045,h,0,'z',10);
      C.rod(.052,.028,S.metal,x+i*.045,h,.047,'z',10);
    }
  }else if(upright){
    C.sharp(.199,.182,.191,S.wood2,x,y,0);
    C.sharp(.146,.078,.02,S.fab2,x,y+.076,.087);
    C.sharp(.191,.029,.032,S.acc,x,y+.043,.094);
  }else{
    for(let i=0;i<3;i++)C.sharp(.246,.052,.173,colours[(t+i)%4],x,y+.052*i,0,.132*(i-1));
  }
}

export function shelf(C){
  const {W,H,D,S}=C,type=family(C)[0],city=type==='city';
  const display=C.f.builder==='trophycase';
  const tiers=display?3:city?6:['bubble','cloud','bloom','step','bow','rail','fan'].includes(type)?4:5;
  const z=D/2-.055;
  bookFrame(C,type,tiers);
  switch(type){
    case 'castle':
      for(const a of sides)C.box(.191,.087,D,S.wood2,a*(W/2-.119));break;
    case 'pine':
      for(const a of sides)C.rod(.059,D,S.wood2,a*(W/2-.099),.057,0,'z',12);break;
    case 'circus':
      for(const a of sides)for(const b of sides)ell(C,S.metal,a*(W*.417),.067,b*(D*.303),.157,.145,.133);
      break;
    case 'step':case 'city':
      C.sharp(W,.078,D,S.wood2);
      C.sharp(W-.038,.038,D-.018,S.metal,0,.079);
      if(type==='city')for(const a of sides)C.sharp(.046,H-.078,.065,S.acc,a*(W/2-.023),.029,z);
      break;
    case 'rail':C.sharp(W-.142,.077,D-.079,S.wood2);break;
    case 'bubble':
      // Polished runners and a recessed plinth match the cabin lockers.
      for(const x of [-.33,.33])C.rod(.049,D-.023,S.metal,x*W,.049,0,'z',10);
      C.sharp(.63*W,.058,.15,S.wood2,0,.034);break;
    case 'cloud':
      for(const a of sides)ell(C,S.wood2,a*.29*W,.069,0,W*.409,.138,D-.018);
      break;
    case 'bun':
      for(const a of sides){
        C.cyl(.076,.097,.084,S.wood2,a*.392*W,0,0,12);
        C.cyl(.081,.081,.035,S.acc,a*.392*W,.035,0,12);
      }
      break;
    case 'fan':
      C.sharp(W-.015,.029,D-.01,S.wood2);C.sharp(W-.104,.072,D-.089,S.metal,0,.026);
      for(const a of sides)C.sharp(.079,.166,D-.018,S.wood2,a*(W/2-.049),.021);
      break;
    default:C.legs(W-.022,D,.1,.057);
  }
  for(let t=0;t<=tiers;t++){
    const y=.063+t*(H-.115)/tiers;
    C.sharp(W-.066,.049,D-.035,S.wood,0,y);
    if(t===tiers)continue;
    if(display){
      for(let i=0;i<2;i++)award(C,t*2+i,(i-.5)*W*.428,y+.08);
    }else if(city||t%2){
      const x=(t%2?-.26:.26)*W;
      C.sharp(.024,(H-.115)/tiers,D-.076,S.wood,x,y+.025);
      if(city||t===1){
        C.sharp(W*.27,.166,D-.115,S.fab,0,y+.05);
        C.sharp(W*.118,.036,.014,S.fab2,0,y+.144,z);
      }
    }else{
      bookRow(C,type,t,y+.049);
    }
  }
  C.box(W,.065,D,S.wood2,0,H-.065,0);
  // Lower arch hangs from the top stile. No crest above the usable surface.
  const trim=C.k.group();
  const arch={...C,box:(w,h,d,c,x,y,z)=>C.box(w,h,d,c,x,y,z,0,trim),
    sharp:(w,h,d,c,x,y,z)=>C.sharp(w,h,d,c,x,y,z,0,trim),
    add:(m,x,y,z)=>C.add(m,x,y,z,0,0,0,trim)};
  crest(arch,W*.9,.123,z+.021,.123,.028,S.wood);
  // Round arches rise on both sides of their pivot. Keep the upper
  // lobe inside the board so a lamp still touches the usable plane.
  const round=['bloom','bubble','frond','bun','fan','cloud'].includes(type);
  trim.position.y=H-(round?.126:.043);
  if(round)trim.scale.y=.73;
  trim.rotation.z=PI;C.g.add(trim);
}
// The wardrobe slot is a one-metre-wide armoire. Keep the same outer
// envelope and clear its roof at 2 m even on the tall, open-frame styles.
function pull(C,x,y,z){
  const {S}=C;
  for(const sign of sides)C.rod(.019,.068,S.metal,x,y+sign*.056,z-.031,'z',9);
  C.cyl(.016,.016,.149,S.metal,x,y-.074,z,10);
}

function tunic(C,x,rail,w,c){
  const {S}=C;
  const neck=rail-.202;
  C.cyl(.01,.01,.173,S.metal,x,neck+.042,0,8);
  for(const s of sides){
    beam(C,S.wood2,x,neck+.067,x+s*w*.429,neck-.024,0,.023,.038);
    beam(C,c,x+s*w*.202,neck+.011,x+s*w*.421,neck-.265,0,w*.186,.141);
  }
  C.cushion(w*.58,.716,.177,c,x,neck-.697,0);
  C.sharp(.024,.697,.016,S.fab2,x,neck-.687,.086);
  for(const s of sides)beam(C,S.fab2,x+s*w*.175,neck+.004,x,neck-.124,.087,.037,.015);
  C.sharp(w*.593,.064,.194,S.wood2,x,neck-.558,0);
}

function coatStand(C,type){
  const {S,W,D,H}=C;
  const pine=type==='frond'||type==='bow';
  const rail=type==='frond'?1.623:1.704;
  const x=W/2-.067,z=D/2-.086;
  const timber=pine?S.wood2:S.wood;
  const plinth=type==='fold'?.059:.086;
  C.sharp(W-.023,.055,D-.027,timber,0,plinth);
  for(const sign of sides){
    for(const end of sides){
      if(pine)C.cyl(.035,.057,H-.045,timber,sign*x,0,end*z,9);
      else C.sharp(.064,H-.038,.064,timber,sign*x,0,end*z);
    }
    C.rod(.038,D-.114,S.wood2,sign*x,rail,0,'z',9);
    C.sharp(.073,.071,D-.087,timber,sign*x,.375);
  }
  C.rod(.019,x*2,S.metal,0,rail,0);
  C.sharp(W-.026,.045,D-.066,S.wood,0,.374);
  C.sharp(W-.069,.109,.043,timber,0,1.835,z);
  if(type==='frond'){
    for(const side of sides){
      tunic(C,.187*side,rail,.33,side===-1?S.fab:S.acc);
      beam(C,timber,x*side,1.402,.172*side,1.827,-z,.059,.064);
      for(const i of [0,1,2]){
        const leaf=ell(C,i===1?S.fab:S.acc,side*(.067+.139*i),1.827,z+.031,.201,.113,.034,null,10);
        leaf.rotation.z=side*.407;
      }
    }
    C.sharp(.533,.162,D-.192,S.fab2,0,.124);
    C.sharp(.154,.044,.018,S.wood2,0,.192,.206);
  }else if(type==='circus'){
    tunic(C,0,rail,.439,S.fab);
    for(const s of sides){
      const edge=s*.392;
      for(let i=0;i<3;i++){
        const pivot=edge-i*s*.033,rim=edge-i*s*.168;
        beam(C,i===1?S.fab2:S.fab,pivot,.988,rim,1.873,.184,.18,.095);
        beam(C,i===1?S.fab2:S.fab,pivot,.988,edge-i*s*.096,.444,.184,.134,.093);
      }
      C.cushion(.214,.094,.133,S.metal,s*.361,.974,.193);
    }
    for(let j=-3;j<=3;j++)ell(C,j%2?S.fab:S.fab2,j*.13,1.856,z+.015,.138,.147,.103);
    drawers(C,0,W-.219,.096,.386,1);
  }else if(type==='pennant'){
    C.sharp(W-.106,1.482,.037,S.wood2,0,.43,-z);
    for(let i=-1;i<=1;i++){
      const x=i*.286;
      C.sharp(.279,1.446,.038,i===0?S.fab:S.acc,x,.422,z);
      for(let j=0;j<4;j++)C.sharp(.172,.023,.019,S.wood2,x,1.43+j*.067,z+.024);
      C.sharp(.123,.063,.019,S.fab2,x,1.716,z+.024);
      pull(C,x+.082,1.11,z+.067);
      if(i===0)continue;
      C.sharp(.046,1.479,D-.156,S.wood2,x/2,.42);
      // Boots occupy a separate open cubby below each outside locker.
      for(const s of sides){
        const u=x+s*.06;
        C.cushion(.102,.092,.23,S.wood2,u,.139,.059);
        C.cyl(.051,.051,.131,S.fab,u,.169,.012,9);
      }
    }
  }else{
    const screen=type==='fold',panel=screen?-.173:.21;
    tunic(C,screen?.272:-.206,rail,screen?.216:.363,S.fab);
    const width=screen?.541:.408;
    C.sharp(width,1.421,.036,S.fab2,panel,.416,z);
    if(screen){
      for(const u of [-1,0,1])C.sharp(.023,1.442,.031,S.wood2,panel+.248*u,.411,z+.027);
      for(let j=0;j<6;j++)C.sharp(width,.024,.033,S.wood2,panel,.453+j*.256,z+.021);
      drawers(C,0,W-.21,.089,.384,1);
    }else{
      for(const s of sides)beam(C,S.wood2,panel+s*.149,.471,panel-s*.149,.956,z+.031,.04,.027);
      C.motif(panel,1.434,z+.027,.188);
      for(const x of [-.227,.227])C.sharp(.299,.134,.366,S.wood2,x,.121);
      for(const a of sides)C.sharp(.044,1.427,.046,S.wood2,panel+a*.179,.413,z+.026);
    }
    pull(C,screen?.039:.082,1.164,z+.066);
  }
}

function panels(C,type,width,low,high,count=2){
  const {S}=C,z=.221;
  const span=width/count,h=high-low;
  const vents=['slope','step','city'].includes(type);
  for(let i=0;i<count;i++){
    const x=(i-(count-1)/2)*span;
    const material=type==='city'&&i===1?S.fab:S.fab2;
    C.sharp(span-.009,h,.071,S.wood2,x,low,z-.029);
    C.sharp(span-.058,h-.073,.021,material,x,low+.036,z+.013);
    if(vents){
      for(let j=0;j<3;j++)C.sharp(span*.669,.018,.016,S.wood2,x,high-.344+j*.069,z+.026);
      if(type==='slope')C.sharp(span*.075,h-.38,.013,C.glow(S.acc),x-span*.236,low+.098,z+.023);
    }else if(type==='castle'){
      for(const s of sides)beam(C,S.wood,x+s*span*.298,low+.061,x-s*span*.298,low+h*.391,z+.036,.031,.023);
      C.motif(x,low+h*.689,z+.032,span*.532);
    }else if(type==='bun'){
      C.motif(x,low+h*.674,z+.02,.282);
    }else if(type==='fan'){
      for(let n=-1;n<=1;n++)beam(C,S.metal,x,low+.065,x+n*span*.286,high-.144,z+.026,.037,.022);
    }else{
      for(const side of sides)C.sharp(.021,h-.126,.019,S.wood,x+side*span*.305,low+.065,z+.026);
      C.sharp(span-.079,.036,.017,S.wood,x,low+h*.244,z+.026);
      if(type!=='rail')C.motif(x,low+h*.684,z+.031,Math.min(.207,span*.494));
    }
    const hand=x+span*(count===3?.237:i?-.338:.338),y=low+h*.459;
    if(vents||type==='pine'||type==='fan')pull(C,hand,y,z+.056);
    else disc(C,S.metal,hand,y,z+.018,.026,.053,12);
  }
}

export function wardrobe(C){
  const {W,H,D,S}=C,type=family(C)[0],x=W*.408;
  C.box(W,.065,D,S.wood2,0,H-.065);
  if(['bow','fold','circus','pennant','frond'].includes(type)){
    coatStand(C,type);return;
  }
  function body(width,low,top=1.952){
    C.box(width,top-low,D-.122,S.wood,0,low,-.049);
  }
  switch(type){
    case 'bubble':
      for(const side of sides){
        C.rod(.061,D-.059,S.metal,side*.314,.061,0,'z',10);
        C.cyl(.029,.051,1.886,S.wood2,side*.317,.075,0,10);
        for(const y of [.24,1.576])C.cushion(.929,.142,.338,S.metal,0,y,0);
      }
      C.cushion(.809,1.664,D-.128,S.wood,0,.102,-.043);
      C.cushion(.711,1.54,.083,S.wood2,0,.166,.194);
      C.cushion(.608,1.381,.053,S.fab2,0,.25,.224);
      C.motif(0,1.214,.257,.371);
      pull(C,.241,.798,.282);
      C.sharp(.371,.051,.023,S.metal,0,.419,.25);
      break;
    case 'castle':case 'spire':
      body(.811,.065,type==='spire'?1.519:1.872);
      for(const side of sides){
        C.sharp(.191,.185,D-.061,S.wood2,side*.397,0);
        C.sharp(.128,1.824,D-.108,S.wood,side*.416,.118);
        C.sharp(.19,.163,D-.057,S.wood2,side*.399,1.793);
        C.sharp(.127,.074,.035,S.metal,side*.416,.283,.239);
      }
      if(type==='castle'){
        panels(C,type,.729,.124,1.575);
        for(let j=-2;j<=2;j++)C.sharp(.086,.191,D-.063,S.wood2,j*.137,1.561);
        C.sharp(.759,.064,D-.052,S.wood2,0,1.552);
      }else{
        panels(C,type,.714,.107,1.431);
        for(const side of sides){
          beam(C,S.wood2,side*.361,1.457,0,1.868,0,.096,.429);
          beam(C,S.acc,side*.337,1.476,0,1.852,.228,.021,.027);
        }
      }
      break;
    case 'bloom':case 'bun':case 'cloud':{
      const foot=type==='bun'?.179:type==='cloud'?.229:.116;
      if(type==='bloom')C.legs(W,D,foot+.023,.108);
      else for(const s of sides){
        const w=type==='bun'?.25:.469;
        ell(C,S.wood2,s*.231,foot*.51,0,w,foot*1.025,D-.037);
      }
      const top=type==='bun'?1.793:type==='bloom'?1.712:1.575;
      body(.883,foot,top);
      const base=type==='bloom'?.481:foot+.04;
      if(type==='bloom')drawers(C,0,.892,foot,base,2);
      panels(C,type,.81,base,top-.045);
      for(const s of sides)C.cyl(.034,.037,1.954-top,S.wood2,s*.387,top,0,10);
      if(type==='cloud'){
        for(const j of [-1,0,1])ell(C,j===0?S.fab:S.fab2,j*.268,1.704,0,.396,j===0?.393:.244,.447);
      }else if(type==='bloom')C.motif(0,1.803,.155,.177);
      else for(let j=-2;j<=2;j++)ell(C,j%2?S.fab:S.acc,j*.169,1.847,.157,.177,.174,.138);
      break;
    }
    case 'step':case 'fan':case 'pine':{
      const plinth=type==='fan'?.281:type==='pine'?.168:.421;
      const width=type==='fan'?.764:.841;
      body(width,plinth);
      if(type==='step'){
        drawers(C,0,.867,.069,plinth,2);
        for(const s of sides){
          C.cyl(.041,.041,1.946,S.metal,s*.447,0,.046,12);
          for(const y of [.367,1.577])C.rod(.046,D-.165,S.metal,s*.447,y,0,'z',10);
        }
        C.motif(0,.241,.25,.178);
      }else if(type==='pine'){
        for(const s of sides){
          C.rod(.073,D-.036,S.wood2,s*.327,.073,0,'z',12);
          C.cyl(.047,.067,1.732,S.wood2,s*.428,.145,.194,8);
        }
        C.sharp(.918,.067,D-.082,S.wood2,0,.119);
        for(const s of sides)beam(C,S.wood2,0,1.859,s*.379,1.52,.243,.048,.052);
      }else{
        C.box(.949,.073,D-.024,S.wood2,0,0);
        C.box(.808,.095,D-.064,S.metal,0,.072);
        C.box(.699,.145,D-.134,S.wood2,0,.153);
        C.sharp(.875,.102,D-.044,S.metal,0,1.821);
      }
      panels(C,type,width-.045,plinth+.052,type==='pine'?1.502:1.787);
      break;
    }
    case 'slope':
      body(.691,.235);
      panels(C,type,.636,.313,1.833);
      for(const side of sides){
        beam(C,S.metal,side*.437,.052,side*.302,1.897,.071,.063,.248);
        C.rod(.042,D-.013,S.wood2,side*.436,.042,0,'z');
      }
      C.sharp(.856,.045,.446,S.acc,0,.214);
      break;
    case 'city':
      C.sharp(.928,.138,D-.119,S.wood2);
      for(const i of [-1,0,1]){
        const height=[1.418,1.908,1.625][i+1];
        const u=i*.307;
        C.sharp(.298,height-.103,D-.129,S.wood,u,.094,-.049);
        C.sharp(.302,.042,D-.108,S.wood2,u,height-.028,-.032);
        if(i)C.sharp(.052,1.94-height,D-.188,S.wood2,u*1.338,height,0);
      }
      panels(C,type,.905,.161,1.335,3);
      for(const y of [1.435,1.574,1.713])C.sharp(.219,.07,.077,S.acc,0,y,.172);
      break;
    default:
      C.legs(W,D,.132,.076);
      body(.954,.115);
      panels(C,type,.878,.158,1.823);
  }
}

// A full-width tray supports both edge slots. Two round tins below retain
// the silhouette of the old cookie jar without floating surface items.
export function tin(C){
  const {S,W,H,D}=C,lip=.073,r=Math.min(W/4-.015,D/2-.036);
  C.box(W-.059,.054,D-.06,S.wood2,0,0);
  for(const hand of sides){
    const x=hand*W*.229;
    C.cyl(r,r-.006,H-lip-.032,hand===1?S.acc:S.fab,x,.038,0,24);
    for(const y of [.048,H-lip-.092])C.cyl(r+.006,r+.006,.043,S.metal,x,y,0,24);
    C.motif(x,H*.442,r-.014,.22);
  }
  const lid=C.named('animLid');
  lid.position.y=H-lip;
  C.box(W,lip,D,S.metal,0,0,0,0,lid);
  C.sharp(W-.056,.003,D-.055,S.fab2,0,lip-.002,0,0,lid);
  for(const hand of sides){
    C.cyl(.114,.114,.003,S.acc,hand*W*.229,lip-.001,0,16,lid);
  }
  mergeByMaterial(lid);
}
