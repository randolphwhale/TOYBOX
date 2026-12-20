// Build 49 · Original suites. A theme is a family of joinery and textile
// patterns. A shelf, bed, window and table from one house share a profile.
// The top of every usable work surface stays clear for player arrangements.
const PI=Math.PI,TAU=2*PI;

// [back profile, shade, clock case, rug, supports]
const trim={
  none:['rail','linen','round','border','tapered'],
  daisy:['bloom','petal','petal','garden','turned'],
  porthole:['bubble','beacon','port','orbit','steel'],
  shield:['castle','torch','tower','shield','trestle'],
  rope:['bow','buoy','helm','wave','cross'],
  gear:['step','gas','gauge','wheel','bronze'],
  candle:['spire','gothic','gothic','point','arch'],
  leaf:['frond','leaf','leaf','vine','twig'],
  neon:['slope','tube','digital','stripe','wire'],
  pennant:['pennant','flood','stadium','pitch','pipe'],
  biscuit:['bun','drop','biscuit','cookie','bun'],
  snowflake:['pine','winter','pine','snow','log'],
  fold:['fold','paper','fold','paper','frame'],
  sun:['fan','oil','sun','sun','plinth'],
  block:['city','street','city','street','brick'],
  stripe:['circus','bulb','circus','tent','cane'],
  cloud:['cloud','cloud','cloud','cloud','wing'],
};
const family=C=>trim[C.S.motif]||trim.none;
const sides=[-1,1];
function ell(C,c,x,y,z,w,h,d,group,steps=12){
  const g=new C.k.THREE.SphereGeometry(.5,steps,Math.max(5,steps/2|0));
  g.scale(w,h,d);
  return C.add(C.k.mesh(g,c),x,y,z,0,0,0,group);
}
function disc(C,c,x,y,z,r,d=.018,n=16,group){
  const m=C.cyl(r,r,d,c,x,y,z,n,group);
  m.rotation.x=PI/2;
  return m;
}
function inlay(C,c,x,y,z,w,h,d,angle=0,parent){
  // Centre-mounted on the X/Y plane so slats meet at their ends.
  const m=C.sharp(w,h,d,c,x,y,z,0,parent);
  m.geometry.translate(0,-h/2,0);m.rotation.z=angle;
  return m;
}
function crest(C,w,h,z,foot,thick,colour){
  const {S}=C,type=family(C)[0],y=h-foot,r=foot*.9;
  const beam=(x,width,height,mat=colour)=>C.box(width,height,thick,mat,x,y,z);
  const disclet=(x,width,height,mat=colour)=>ell(C,mat,x,y,z,width,height*2,thick);
  const fin=(x,width,height,mat=colour)=>C.add(C.k.cone(width*.5,height,mat,4),x,y,z).scale.z=thick/width;
  const cap=(n,fn)=>{for(let i=0;i<n;i++)fn((i-(n-1)*.5)*w/n,i)};
  switch(type){
    case 'bloom':
      cap(5,(x,i)=>disclet(x,w*.23,foot*(i===2?1:i%2?.8:.56)));break;
    case 'bubble':
      beam(0,.82*w,.56*foot);disclet(0,.65*w,foot,S.metal);
      for(const sx of sides)disclet(sx*.41*w,w*.18,.83*foot);break;
    case 'castle':
      beam(0,w,.28*foot);cap(5,x=>beam(x,.128*w,foot));break;
    case 'bow':
      for(const sx of sides){
        inlay(C,colour,sx*.235*w,y+.44*foot,z,w*.49,foot*.47,thick,sx*Math.atan2(.95*foot,w*.5));
        beam(sx*.46*w,.08*w,foot,S.wood2);
      }
      break;
    case 'step':
      beam(0,w,.36*foot);beam(0,w*.8,.62*foot,S.metal);beam(0,w*.56,foot);break;
    case 'spire':
      cap(5,(x,i)=>fin(x,.21*w,i%2?foot*.65:foot));break;
    case 'frond':
      cap(5,(x,i)=>{const o=disclet(x,w*.2,foot*(i===2?1:.73),i%2?colour:S.wood2);o.rotation.z=x/w*.95;});break;
    case 'slope':
      inlay(C,S.metal,0,y+.45*foot,z,w,.28*foot,thick,Math.atan2(.68*foot,w));
      beam(-.39*w,.19*w,.4*foot);beam(.33*w,.32*w,.82*foot,S.acc);break;
    case 'pennant':
      beam(0,.72*w,.58*foot);for(const sx of sides)beam(sx*.43*w,.14*w,foot,S.metal);break;
    case 'bun':
      disclet(0,w*.8,foot);
      for(const sx of sides)disclet(sx*.4*w,w*.2,foot*.8,S.acc);break;
    case 'pine':
      fin(0,w,foot);for(const sx of sides)fin(sx*.33*w,.33*w,foot*.67);break;
    case 'fold':
      cap(4,x=>fin(x,w*.25,foot));break;
    case 'fan':
      cap(7,(x,i)=>disclet(x,w*.155,foot*(1-.055*(3-i)**2),i%2?colour:S.metal));break;
    case 'city':
      cap(5,(x,i)=>beam(x,.18*w,foot*[.55,.86,.44,1,.68][i],i===3?S.metal:colour));break;
    case 'circus':
      fin(0,w,foot);cap(5,x=>disclet(x,w*.16,foot*.3,S.fab2));break;
    case 'cloud':
      for(const [x,l,a] of [[-.36,.27,.48],[-.14,.35,.81],[.16,.44,1],[.39,.22,.45]])disclet(w*x,w*l,foot*a);break;
    default:beam(0,w,r);
  }
}
function supports(C,w,d,h){
  const {S}=C,leg=family(C)[4],x=w*.366,z=d*.365;
  switch(leg){
    case 'trestle':
    case 'arch':
    case 'frame':
    case 'plinth':
    case 'wing':
      for(const a of sides){
        const x0=x*a;
        C.sharp(.15,.05,d*.84,S.wood2,x0,0);
        C.sharp(.12,.055,d*.84,S.wood2,x0,h-.055);
        if(leg==='trestle'){
          C.box(.09,h,d*.38,S.wood,x0);
          C.sharp(.16,.07,d*.61,S.wood2,x0,.09);
        }else if(leg==='plinth'){
          C.cyl(d*.105,d*.16,h,S.wood,x0,0,0,8);
          C.cyl(d*.18,d*.18,h*.18,S.metal,x0,.04,0,8);
        }else for(const side of sides){
          const r=leg==='wing'?-.25:leg==='arch'?.29:0;
          const slat=C.sharp(.075,h/Math.cos(r),leg==='wing'?.14:.055,S.wood,x0,0,side*(z-.036));
          slat.rotation.x=-side*r;
          if(leg==='wing')slat.position.z*=.52;
        }
      }
      if(leg!=='frame')C.sharp(x*2,.074,.078,S.wood2,0,h*.32);
      return;
    case 'cross':
    case 'log':
    case 'twig':
      for(const a of sides){
        const angle=Math.atan2(2*z,h);
        for(const side of sides){
          const log=C.cyl(.034,.045,Math.hypot(2*z,h),S.wood2,a*x+side*.034,.013,z*side,8);
          log.rotation.x=-side*angle;
        }
      }
      C.rod(.034,2*x+.16,S.wood,0,h*.5,0);
      if(leg==='log')for(const a of sides)C.sharp(.183,.061,.81*d,S.wood2,a*x);
      if(leg==='twig')for(const a of sides)C.rod(.024,2*x+.22,S.wood2,0,.151,a*z*.62);
      return;
    default: C.legs(w,d,h,.10);
  }
}
export function table(C){
  const {W,H,D,S}=C,leg=family(C)[4];
  C.box(W,.066,D,S.wood,0,H-.066);
  C.sharp(W-.132,.078,D-.132,S.wood2,0,H-.142);
  supports(C,W,D,H-.112);
  if(leg==='steel'||leg==='bronze'||leg==='pipe'||leg==='wire'){
    for(const sx of sides)C.rod(.019,D-.18,S.metal,sx*(W/2-.1),H*.28,0,'z');
  }
  if(leg==='cane'||leg==='bun'||leg==='turned'){
    for(const sx of sides)C.rod(.02,W-.18,S.wood2,0,H*.32,sx*(D/2-.1));
  }
  if(leg==='cane'){
    for(let i=-3;i<=3;i++)ell(C,i%2?S.fab:S.fab2,i*.174,H-.144,.42,.137,.067,.089);
  }
  // Recessed runner, no vase embedded in a lamp or book placed on the top.
  const rw=leg==='wire'||leg==='pipe'||leg==='frame'?.19:.32;
  C.sharp(W*rw,.003,D-.058,S.fab2,0,H-.001);
  for(const a of sides)C.sharp(.018,.003,D-.066,S.acc,a*W*rw*.42,H);
}
export function bed(C){
  const {W,H,D,S}=C;
  C.box(W,.29,D,S.wood,0,.12);
  C.legs(W,D,.14,.08);
  C.cushion(W-.10,.21,D-.2,0xf8f6f0,0,.405,.02);
  C.cushion(W-.08,.125,D*.62,S.fab,0,.56,D*.155);
  C.sharp(W-.14,.026,.115,S.fab2,0,.66,-D*.12);
  const motif=family(C)[3];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const z=D*(.015+j*.16),x=W*(i-1)*.255;
    if(motif==='snow'||motif==='cookie'||motif==='paper'){
      C.sharp(W*.136,.008,D*.093,(i+j)%2?S.fab2:S.acc,x,.683,z,PI/4);
    }else if(motif==='street'||motif==='stripe'||motif==='pitch'||motif==='tent'){
      if(!j)C.sharp(.052,.008,D*.46,S.fab2,x,.683,D*.17);
    }else if((i+j)%2===0)ell(C,S.fab2,x,.685,z,.075,.017,.075);
  }
  for(const a of sides)C.cushion(W*.37,.125,.32,0xfffcf4,a*W*.215,.61,-D/2+.30);
  C.box(W,H-.18,.105,S.wood,0,0,-D/2+.055);
  crest(C,W,H,-D/2+.063,.19,.096,S.wood);
  C.box(W,.49,.08,S.wood,0,0,D/2-.04);
  C.sharp(W-.14,.07,.02,S.wood2,0,.35,D/2-.01);
  C.motif(0,H-.26,-D/2+.11,.135);
}
export function chair(C){
  const {W,H,D,S}=C;
  C.legs(W,D,.41,.064);
  C.box(W,.06,D,S.wood,0,.40);
  C.cushion(W-.075,.06,D-.11,S.fab,0,.46,.01);
  const z=-D/2+.042;
  for(const a of sides)C.sharp(.048,H-.47,.048,S.wood,a*(W/2-.05),.4,z);
  C.box(W-.06,.17,.055,S.wood,0,H-.24,z);
  crest(C,W-.052,H,z,.086,.058,S.wood);
  if(['cross','log','trestle','wire','wing','frame','twig'].includes(family(C)[4])){
    for(const a of sides)inlay(C,S.wood2,0,.628,z+a*.007,W*.76,.026,.018,a*.56);
  }
  C.motif(0,H-.165,z+.034,.109);
}
export function side(C){
  const {W,H,D,S}=C;
  C.box(W,.055,D,S.wood,0,H-.055);
  C.box(W-.08,H*.4,D-.09,S.wood,0,H*.522);
  C.legs(W,D,H*.54,.075);
  if(S.motif==='gear'||S.motif==='candle'){
    const height=S.motif==='gear'?.042:.145;
    C.box(W-.087,.065,D-.101,S.wood2,0,height);
    C.sharp(W-.116,.022,D-.112,S.metal,0,height+.058);
  }
  C.sharp(W-.15,.16,.017,S.wood2,0,H*.59,D/2-.04);
  C.sharp(W-.18,.13,.012,S.fab2,0,H*.617,D/2-.027);
  disc(C,S.metal,0,H*.72,D/2-.03,.026,.03,10);
  if(['frame','steel','plinth','bun','pipe','brick','turned'].includes(family(C)[4])){
    const y=family(C)[4]==='brick'?.08:.12;
    C.sharp(W-.09,.025,D-.093,S.wood,0,y);
  }
}
export function desk(C){
  const {W,D,S}=C,H=.78;
  C.box(W,.055,D,S.wood,0,H-.055);
  C.sharp(W-.11,.07,D-.11,S.wood2,0,H-.122);
  C.box(W*.34,H-.05,D-.075,S.wood,W*.297,0,-.01);
  for(const z of sides)C.leg(-W*.42,z*(D/2-.068),H-.065);
  const count=['frame','wire','wing','steel'].includes(family(C)[4])?2:3;
  const step=(H-.124)/count;
  for(let i=0;i<count;i++){
    C.sharp(W*.29,step-.025,.024,S.wood2,W*.297,.042+i*step,D/2-.045);
    if(count===2)C.sharp(.133,.015,.046,S.metal,W*.297,.134+i*step,D/2-.024);
    else disc(C,S.metal,W*.297,.12+i*step,D/2-.04,.022,.039,10);
  }
  if(S.motif==='gear'){
    C.rod(.033,D-.074,S.metal,-W*.42,.108,0,'z');
    C.sharp(.721,.057,.063,S.wood2,-.136,.11,0);
  }
  if(S.motif==='candle')C.sharp(.126,.069,D-.036,S.wood2,-W*.42,0);
  C.sharp(W*.5,.003,D*.64,S.fab2,-W*.17,H-.002);
  C.sharp(.025,.002,D*.64,S.acc,-W*.38,H+.001);
}
export function shelf(C){
  const {W,H,D,S}=C,type=family(C)[0],city=type==='city';
  const tiers=city?6:['bubble','cloud','bloom','step','bow','rail','fan'].includes(type)?4:5;
  const display=C.f.builder==='trophycase';
  const secret=C.f.builder==='secretcase';
  const z=D/2-.055;
  C.sharp(W-.109,H-.154,.033,S.wood2,0,.082,-D/2+.025);
  for(const a of sides)C.box(.057,H-.055,D-.03,S.wood,a*(W/2-.046),.025);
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
      if(t%2===0)for(const a of [-1,0,1]){
        const x=a*W*.29,v=y+.049;
        C.cyl(.041,.067,.031,S.wood2,x,v,0,8);
        const metal=[0xc79265,S.metal,0xf1c431][(a+t+3)%3];
        C.cyl(.018,.022,.082,metal,x,v+.031,0,8);
        C.cyl(.072,.032,.087,metal,x,v+.109,0,12);
      }
    }else if(city||t%2){
      const x=(t%2?-.26:.26)*W;
      C.sharp(.024,(H-.115)/tiers,D-.076,S.wood,x,y+.025);
      if(city||t===1){
        C.sharp(W*.27,.166,D-.115,S.fab,0,y+.05);
        C.sharp(W*.118,.036,.014,S.fab2,0,y+.144,z);
      }
    }else{
      C.books(W-.165,y+.05,0,t===0?9:7);
      if(secret&&t===2){
        const hidden=C.named('animBook');
        C.sharp(.057,.229,.167,S.metal,W*.17,y+.049,.03,0,hidden);
        C.sharp(.049,.035,.013,S.acc,W*.17,y+.194,.111,0,hidden);
      }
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
export function wardrobe(C){
  const {W,H,D,S}=C,type=family(C)[0],z=D/2;
  const bottom=['bubble','city','cloud','castle','bun'].includes(type)?.026:.115;
  C.box(W-.046,H-bottom-.044,D-.1,S.wood,0,bottom,-.03);
  if(bottom>.05)C.legs(W,D,bottom+.022,.076);
  else C.sharp(W-.103,bottom+.007,D-.136,S.wood2,0,0,-.031);
  C.box(W,.062,D,S.wood2,0,H-.062);
  const doors=['pennant','bubble','step','city','slope'].includes(type)?3:2;
  const w=(W-.122)/doors,panelH=H-bottom-.22;
  for(let i=0;i<doors;i++){
    const x=(i-(doors-1)/2)*w;
    C.sharp(w-.012,panelH,.025,S.wood2,x,bottom+.043,z-.079);
    C.sharp(w-.056,panelH-.1,.024,S.fab2,x,bottom+.092,z-.061);
    if(doors===3){
      for(let j=0;j<3;j++)C.sharp(w*.6,.019,.014,S.wood2,x,H*.712+j*.056,z-.04);
    }else{
      for(const side of sides)C.sharp(.018,panelH-.131,.018,S.wood,x+side*w*.307,bottom+.108,z-.04);
      C.sharp(w-.063,.035,.014,S.wood,x,H*.332,z-.04);
      C.motif(x,H*.63,z-.044,w*.409);
    }
    const hand=x+(doors===3?.066:(i?-.137:.137));
    disc(C,S.metal,hand,H*.45,z-.047,.025,.044,12);
  }
}

function light(C,small){
  const {H,S,W}=C,style=family(C)[1];
  const gl=C.named('glowLamp'),shine=C.glow(S.glow);
  const r=small?.149:W*.462,top=small?.196:.344;
  const y=H-top,stem=small?.014:.022;
  const rounded=['drop','buoy','bulb','cloud','petal'].includes(style);
  const skinny=['tube','torch','gas','oil'].includes(style);
  const corners=['flood','gothic','tube','winter','paper'].includes(style)?(style==='paper'?6:4):16;
  const base=small?.096:r*.788;
  C.cyl(base*.88,base,.038,S.wood2,0,0,0,corners);
  C.cyl(base*.88,base*.88,.015,S.metal,0,.038,0,corners);
  C.cyl(stem,stem,y-.034,S.metal,0,.05,0,10);
  if(rounded)ell(C,S.acc,0,small?.141:.314,0,base*1.56,small?.201:.58,base*1.56);
  else if(skinny){
    C.cyl(stem*1.6,base*.68,small?.14:.39,S.wood,0,.05,0,8);
    C.cyl(stem*2,stem*2,.026,S.acc,0,y*.75,0,8);
  }else if(!small){
    for(const side of sides){
      const strut=C.cyl(.013,.017,y*.514,S.wood,side*base*.67,.05,0,7);
      strut.rotation.z=side*Math.atan2(base*.67,y*.51);
    }
  }else C.cyl(.048,.073,.133,S.wood,0,.053,0,8);
  if(style==='gas'){
    C.cyl(.066,.093,.062,S.metal,0,y*.571,0,10);
    C.rod(.014,r*1.65,S.metal,0,y*.575,0);
    ell(C,S.acc,r*.819,y*.575,0,r*.392,r*.534,r*.392);
  }
  if(style==='oil'){
    ell(C,S.wood2,0,y*.624,0,r*1.502,r*.702,r*1.502);
    C.cyl(r*.44,r*.749,.024,S.metal,0,y*.624,0,12);
  }
  if(!small&&style==='tube'){
    C.cyl(.05,.05,H-.176,S.wood2,0,.06,0,10);
    C.cyl(.052,.052,H-.26,shine,0,.11,0,10,gl);
    C.cyl(.084,.084,.094,S.metal,0,H-.181,0,10);
    ell(C,S.acc,0,H-.087,0,.174,.174,.174);
    return;
  }
  C.cyl(stem*2.4,stem*2.2,.039,S.acc,0,y-.032,0,10);
  const body=(width,height=1)=>ell(C,S.fab2,0,y+top*.5,0,r*width,top*height,r*width);
  if(rounded){
    body(style==='bulb'?1.49:1.69);
    if(style==='cloud'||style==='petal'){
      const count=style==='cloud'?3:6;
      for(let i=0;i<count;i++){
        const a=TAU*i/count;
        ell(C,S.fab2,Math.sin(a)*r*.55,y+top*.42,Math.cos(a)*r*.55,r*.89,top*.66,r*.89);
      }
    }
    C.cyl(r*.527,r*.41,top*.12,S.acc,0,y,0,14);
    // A lit stripe remains visible outside the opaque ceramic shade.
    C.cyl(r*.87,r*.847,top*.09,shine,0,y+top*.425,0,18,gl);
    if(style==='drop')ell(C,shine,0,H-top*.13,0,r*.59,top*.266,r*.59,gl);
    return;
  }
  if(style==='flood'){
    C.box(r*1.71,top*.86,r*.82,S.wood2,0,y+.011,0);
    for(let i=0;i<3;i++)for(const a of sides){
      const x=r*(i-1)*.49,f=y+top*(.48+a*.194);
      disc(C,S.metal,x,f,r*.4,r*.225,.008,10);
      disc(C,shine,x,f,r*.4+.009,r*.19,.01,10,gl);
    }
    C.sharp(r*1.779,top*.095,r*1.05,S.metal,0,H-top*.116,r*.05);
    return;
  }
  if(style==='torch'){
    C.cyl(r*.807,r*.196,top*.309,S.wood2,0,y,0,12);
    C.cyl(r*.818,r*.818,top*.081,S.metal,0,y+top*.277,0,12);
    C.cyl(.001,r*.391,top*.643,shine,0,y+top*.356,0,9,gl);
    return;
  }
  if(skinny||style==='street'||style==='winter'||style==='gothic'){
    const l=skinny?.606:.807;
    C.cyl(r*l,r*l*.86,top*.154,S.wood2,0,y,0,corners);
    C.cyl(r*l*.889,r*l*.685,top*.572,S.fab2,0,y+top*.15,0,corners);
    C.cyl(r*l*.91,r*l*.709,top*.542,shine,0,y+top*.166,0,corners,gl);
    C.cyl(r*.12,r*l*1.157,top*.279,S.wood2,0,y+top*.721,0,corners);
    for(const a of sides)C.cyl(stem*.65,stem*.65,top*.63,S.metal,a*l*r*.68,y+top*.127,0,6);
    if(style==='winter')C.box(1.86*r,top*.101,r*1.81,S.fab2,0,y+top*.714,0);
    return;
  }
  const slope=style==='paper'?.98:style==='leaf'?.44:style==='beacon'?.9:.70;
  C.cyl(r*.62,r*.48,top*.12,S.fab2,0,y,0,corners);
  C.cyl(r*.676,r*.509,top*.107,shine,0,y+.002,0,corners,gl);
  C.cyl(r*slope,r,top*.822,S.fab2,0,y+top*.103,0,corners);
  C.cyl(r*slope,r*slope,top*.075,S.acc,0,y+top*.925,0,corners);
  C.cyl(r,r,top*.052,S.acc,0,y+top*.106,0,corners);
  if(style==='paper'||style==='beacon')C.cyl(r*.968,r*.973,top*.142,shine,0,y+top*.432,0,corners,gl);
}
export const lamp=C=>light(C,false);
export const tlamp=C=>light(C,true);

export function clock(C){
  const {W,H,D,S}=C,shape=family(C)[2],r=Math.min(W,H)/2,y=H/2,z=-D/2;
  const glint=C.k.mat(S.fab2);
  const ornate=['petal','helm','sun','leaf','biscuit','gauge','cloud'].includes(shape);
  const odd=['tower','gothic','pine','fold','city','circus','stadium'].includes(shape);
  const u=ornate?r*.757:odd?r*.764:r*.957;
  if(odd){
    const type=family(C)[0],foot=type==='city'?.12:.104;
    C.box(W-.063,H-foot,D*.64,S.wood2,0,0,z+D*.32);
    crest(C,W-.012,H,z+D*.29,foot+.01,D*.57,S.wood);
    for(const a of sides)C.sharp(.024,H*.706,.029,S.metal,a*(r-.027),.012,z+.016);
  }
  if(ornate){
    const leaves=shape==='leaf',rays=shape==='sun'||shape==='helm';
    const n=rays?(shape==='sun'?12:8):leaves?6:shape==='cloud'?5:shape==='biscuit'?16:8;
    for(let j=0;j<n;j++){
      const a=j*TAU/n,w=r*(leaves?.41:rays?.134:shape==='gauge'?.274:.326);
      const x=.804*r*Math.sin(a),v=y+.804*r*Math.cos(a);
      if(rays||shape==='gauge')inlay(C,j%2?S.metal:S.wood2,x,v,z+.022,w,r*.343,.034,-a);
      else ell(C,j%2?S.fab:S.wood,x,v,z+.025,w,r*.357,.044).rotation.z=-a+(leaves?.44:0);
    }
  }
  const seg=shape==='port'?12:shape==='fold'?8:28;
  disc(C,S.wood2,0,y,z,u,D*.706,seg);
  disc(C,S.wood,0,y,z+D*.70,u*.94,.006,seg);
  disc(C,glint,0,y,z+D*.76,u*.843,.005,seg);
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    inlay(C,S.wood2,u*.709*Math.sin(a),y+u*.709*Math.cos(a),z+.068,.009,i%3?.017:.037,.003,-a);
  }
  const h=C.named('animHour'),m=C.named('animMinute');
  h.position.set(0,y,z+.07);m.position.set(0,y,z+.074);
  C.sharp(.018,u*.457,.003,S.wood2,0,0,0,0,h);
  C.sharp(.011,u*.68,.003,S.wood2,0,0,0,0,m);
  disc(C,S.acc,0,y,z+.075,.014,.005,10);
}

// A single indexed buffer for the lit LED segments. Change the visible indices
// only when the displayed minute changes, leaving all other clocks untouched.
const digits=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
export function clockDigits(mesh,minute){
  const h=Math.floor(minute/60),m=minute%60;
  const index=mesh.geometry.index.array;
  let n=0,k=0;
  for(const d of [h/10|0,h%10,m/10|0,m%10]){
    for(let b=1;b<=64;b*=2,k+=4){
      if(!(digits[d]&b))continue;
      index[n++]=k;index[n++]=k+1;index[n++]=k+2;
      index[n++]=k;index[n++]=k+2;index[n++]=k+3;
    }
  }
  mesh.geometry.setDrawRange(0,n);
  mesh.geometry.index.needsUpdate=true;
}
export function digital(C){
  const {S,W,H,D}=C;
  C.box(W,H*.566,D*.8,S.wood,0,H*.217,-D*.095);
  C.sharp(W-.04,H*.386,.016,S.wood2,0,H*.307,D*.34);
  for(const y of [.447,.553])disc(C,C.glow(S.glow),0,H*y,D*.45,.008,.003,7);
  const {THREE}=C.k,point=[];
  for(const i of [-3,-1,1,3]){
    const x=i*.045+Math.sign(i)*.007;
    for(const [a,b] of [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]]){
      const X=x+a*.03,Y=H/2+b*.065,u=a?.006:.027,v=a?.027:.006;
      for(const [j,k] of [[-1,-1],[1,-1],[1,1],[-1,1]])point.push(X+u*j,Y+v*k,D*.493);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(point,3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(4*7*6),1));
  const face=new THREE.Mesh(geo,C.glow(S.glow));face.name='animDigits';
  clockDigits(face,485);C.g.add(face);
}

export function rug(C){
  const {W,D,S}=C,type=family(C)[3],round=['orbit','wheel','cookie','sun','garden','cloud'].includes(type);
  const paint=(x,z,w,d,c,h=.022,a=0)=>{
    const m=C.sharp(w,.004,d,c,x,h-.004,z,a);
    m.castShadow=false;return m;
  };
  const ellipse=(x,z,w,d,c,h=.022,segments=24)=>{
    const m=C.cyl(.5,.5,.003,c,x,h-.003,z,segments);m.scale.set(w,1,d);m.castShadow=false;
  };
  if(round){
    const n=type==='wheel'?10:type==='sun'?8:28;
    const r=type==='cloud'||type==='garden'?.735:.956;
    const body=C.cyl(.5,.5,.016,S.fab,0,0,0,n);body.scale.set(W*r,1,D*r);body.castShadow=false;
    ellipse(0,0,(r-.086)*W,(r-.086)*D,S.fab2,.017,n);
    ellipse(0,0,(r-.137)*W,(r-.137)*D,S.fab,.019,n);
    if(type==='garden'||type==='cloud'){
      for(let j=0;j<10;j++){
        const a=j*TAU/10,s=type==='garden'?.256:j%2?.196:.315;
        ellipse(W*.338*Math.sin(a),D*.338*Math.cos(a),W*s,D*s,S.fab,.014,12);
      }
    }
    if(type==='orbit'){
      for(let i=0;i<3;i++){
        const n=i*.22+.225;
        ellipse(0,0,W*n,D*n,S.fab2,.024-.002*i);
        ellipse(0,0,W*n-.051,D*n-.051,S.fab,.025-.002*i);
      }
      for(const [x,z,s] of [[0,0,.168],[.1,.05,.082],[-.218,.041,.114],[.06,-.32,.144]])ellipse(W*x,D*z,s,s,S.acc,.029,12);
    }else if(type==='cookie'){
      for(let i=0;i<11;i++){
        const a=TAU*i/11,r=i%2?.332:.225;
        ellipse(W*r*Math.sin(a),D*r*Math.cos(a),.108,.108,S.wood2,.023,9);
      }
      ellipse(0,0,.43,.43,S.fab2,.026);
      ellipse(0,0,.25,.25,S.acc,.029);
    }else{
      const n=type==='sun'?8:type==='wheel'?10:type==='garden'?6:4;
      for(let j=0;j<n;j++){
        const a=j*TAU/n;
        paint(.295*Math.sin(a),.295*Math.cos(a),.093,.305,S.fab2,.023,a);
      }
      ellipse(0,0,.339,.339,S.acc,.026);ellipse(0,0,.21,.21,S.fab2,.029);
    }
    return;
  }
  const edge=type==='wave'||type==='vine'?.12:type==='snow'||type==='stripe'?.071:.087;
  const fringe=type==='shield'||type==='tent'||type==='vine'?10:type==='paper'?16:type==='pitch'?0:12;
  const length=D-2*edge;
  const m=C.box(W,.013,length,S.fab);m.castShadow=false;
  paint(0,0,W-.096,length-.081,S.fab2,.016);
  paint(0,0,W-.138,length-.126,S.fab,.019);
  for(const side of sides)for(let i=0;i<fringe;i++){
    const l=type==='shield'||type==='wave'?(.5+.5*(i%2)):1;
    paint((i+.5)*W/fringe-W/2,side*(length*.5+edge*l*.5-.007),W/fringe*.592,edge*l+.004,S.fab2,.008);
  }
  if(type==='street'){
    for(const side of sides){
      paint(side*W*.282,0,.227,length-.151,S.wood2,.022);
      paint(0,side*D*.23,W-.139,.218,S.wood2,.023);
      for(let i=-3;i<=3;i++)paint(.256*i,side*D*.23,.135,.026,S.fab2,.027);
    }
    ellipse(0,0,.384,.384,S.acc,.029);
  }else if(type==='pitch'){
    paint(0,0,.033,length-.081,S.fab2,.022);
    ellipse(0,0,.459,.459,S.fab2,.024);
    ellipse(0,0,.402,.402,S.fab,.026);
    for(const a of sides){
      paint(a*W*.402,0,.026,.51,S.fab2,.022);
      for(const b of sides)paint(a*W*.432,b*.25,.159,.026,S.fab2,.022);
    }
    ellipse(0,0,.065,.065,S.fab2,.029,8);
  }else if(type==='stripe'||type==='tent'){
    for(let i=-3;i<=3;i++)paint(i*.225,0,.109,length-.154,i%2?S.fab2:S.acc,.025,type==='stripe'?.147:0);
  }else if(type==='wave'||type==='vine'){
    const n=12,step=W*.846/n;
    for(let j=-1;j<=1;j++)for(let i=0;i<n;i++){
      paint((i+.5-n/2)*step,j*.269,.171,.051,j?S.fab2:S.acc,.023,(i%2?.5:-.5));
    }
  }else{
    const n=type==='snow'?6:type==='point'?5:type==='shield'?3:4;
    for(let i=0;i<n;i++)for(let j=0;j<2;j++){
      const s=type==='snow'?.166:.26;
      paint((i+.5-n/2)*1.568/n,(j-.5)*.442,s,s,(i+j)%2?S.fab2:S.acc,.024,PI*.25);
    }
  }
}
