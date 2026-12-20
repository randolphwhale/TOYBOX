// Serving pieces, the window piano and the basket are also useful on
// their own outside the bakery. Dimensions stay within the original slots.
const ivory=0xfff4d9,gold=0xe6a843,brass=0xb9773e,chestnut=0x724429;
const cherry=0xa32f46,crust=0xd67937,sugar=0xffcc77,blue=0x58a2aa;

function piano(C){
  const {k,S}=C,ink=0x31243a,edge=0x62343b;
  const B=C.box,T=C.cyl;
  // Rounded tail and waist of a baby grand, from one reusable outline.
  function plate(y,h,color,lid=false){
    const q=new k.THREE.Shape();
    q.moveTo(-.72,.18);q.lineTo(.72,.18);q.lineTo(.72,-.06);
    q.bezierCurveTo(.71,-.30,.49,-.5,.02,-.5);
    q.bezierCurveTo(-.33,-.5,-.16,-.24,-.54,-.26);
    q.quadraticCurveTo(-.73,-.28,-.72,-.03);q.closePath();
    const g=new k.THREE.ExtrudeGeometry(q,{depth:h,curveSegments:10,bevelThickness:.012,bevelSize:.013,bevelSegments:2});
    g.rotateX(Math.PI/2);g.translate(0,h,0);
    const mesh=k.mesh(g,color);
    if(lid){g.translate(.72,0,0);C.add(mesh,-.72,y,0,0,0,.62);}
    else C.add(mesh,0,y,0);
  }
  for(const [x,z] of [[-.65,.34],[.65,.34],[.14,-.36]]){
    T(.069,.047,.72,ink,x,.04,z,10);
    T(.063,.065,.075,gold,x,0,z,10);
    T(.085,.068,.115,edge,x,.58,z,10);
  }
  B(.17,.39,.12,ink,0,.24,.18);
  B(.27,.085,.21,edge,0,.17,.25);
  for(const sign of [-1,0,1])B(.056,.05,.19,gold,sign*.081,.19,.37);
  plate(.69,.35,ink);plate(1.045,.026,gold);
  plate(1.084,.036,edge);plate(1.115,.057,ink,true);
  // Raised lid stay, bridge and strings.
  B(.035,.704,.035,gold,.31,1.11,.117).rotation.z=.05;
  B(1.12,.038,.041,gold,.057,1.114,.113);
  for(let i=0;i<12;i++){
    const x=i*.09-.434,d=i<4?.26:i>9?.35:.495;
    C.sharp(.011,.012,d,i%2?gold:brass,x,1.129,.107-d/2);
  }
  B(1.57,.106,.42,ink,0,.727,.311);
  for(const s of [-1,1]){
    B(.075,.157,.41,ink,s*.751,.774,.311);
    B(.049,.034,.4,gold,s*.752,.925,.311);
  }
  B(1.35,.048,.055,S.acc,0,.873,.212);
  const notes=[0,2,4,5,7,9,11];
  for(let i=0;i<15;i++){
    const n=notes[i%7]+12*Math.floor(i/7),x=(i-7)*.094;
    const key=C.named('animKey:'+n);key.position.set(x,.833,.219);
    C.sharp(.091,.058,.309,ivory,0,0,.155,0,key);
    if(i!==14&&![4,11].includes(n%12)){
      const black=C.named('animKey:'+(n+1));black.position.set(x+.047,.889,.222);
      C.sharp(.048,.044,.175,ink,0,0,.087,0,black);
    }
  }
  // Open book. Notes sit on two engraved staves.
  B(.42,.238,.031,ivory,0,1.11,.166);
  B(.018,.238,.035,brass,0,1.11,.168);
  for(const s of [-1,1]){
    for(let i=0;i<3;i++)C.sharp(.144,.006,.007,brass,s*.104,1.173+i*.04,.186);
    for(const i of [-1,0,1])C.sharp(.024,.021,.009,ink,s*.104+i*.048,1.19+(i===0?.035:0),.189);
  }
}

function display(C,loaf){
  const {W,D,S}=C,B=C.box,T=C.cyl;
  const wood=S.wood,dark=S.wood2;
  for(const i of [-1,1])for(const j of [-1,1])B(.117,.16,.117,dark,i*.514,0,j*.25);
  B(W-.09,.59,D-.13,wood,0,.12,0);
  B(W-.05,.061,D-.091,dark,0,.123,0);
  B(W,.1,D,ivory,0,.697,0);
  B(W,.046,D,dark,0,.659,0);
  for(let i=0;i<7;i++){
    const x=(i-3)*.165;
    B(.163,.377,.036,i%2?ivory:S.acc,x,.228,.353);
    if(i%2===0)B(.074,.02,.041,gold,x,.541,.358);
  }
  if(loaf){
    // Open wicker basket, scored buns and one long loaf.
    for(const s of [-1,1])B(.041,.154,.555,chestnut,.546*s,.802,-.022);
    for(let j=0;j<2;j++)B(1.12,.048,.039,brass,0,.813+j*.078,-.28);
    for(const j of [-1,1])B(1.12,.068,.041,chestnut,0,.793,j*.254);
    for(let i=0;i<3;i++){
      const x=i*.345-.345;
      B(.301,.215,.27,crust,x,.817,.092);
      B(.275,.104,.237,sugar,x,.965,.092);
      for(const j of [-1,1])B(.037,.016,.167,ivory,x+j*.065,1.064,.092,-.38);
    }
    B(.952,.149,.178,chestnut,0,.921,-.178);
    B(.938,.109,.164,crust,0,1.032,-.178);
    for(let i=-3;i<=3;i++)B(.049,.015,.116,sugar,i*.12,1.137,-.178,.46);
  }else{
    // Raised cherry pie with a fluted crust and a woven lattice.
    T(.26,.302,.044,blue,0,.802,0,24);T(.112,.117,.075,blue,0,.843,0);
    T(.343,.264,.048,ivory,0,.91,0,24);
    T(.31,.268,.089,chestnut,0,.948,0,20);T(.29,.303,.056,cherry,0,1.034,0,24);
    for(let i=0;i<16;i++)B(.115,.057,.062,crust,.286*Math.sin(i*Math.PI/8),1.051,.286*Math.cos(i*Math.PI/8),i*Math.PI/8);
    for(let i=-2;i<=2;i++)for(const s of [-1,1]){
      const x=.094*i;
      B(.036,.024,2*Math.sqrt(.28*.28-x*x),sugar,x*.707,1.084+(s>0?.014:0),-.707*s*x,s*Math.PI/4);
    }
    for(const j of [-1,1]){
      T(.115,.088,.21,ivory,j*.479,.799,.015);T(.115,.115,.03,S.acc,j*.479,1.01,.015);T(.038,.044,.041,gold,j*.479,1.038,.015);
    }
  }
}
function sink(C){
  const {W,D,S}=C,B=C.box,T=C.cyl;
  B(W-.06,.124,D-.093,S.wood2);
  B(W-.11,.491,D-.15,S.wood,0,.122,0);
  B(W,.096,D,ivory,0,.603,0);
  for(const j of [-1,1]){
    B(.495,.38,.042,blue,.274*j,.173,.329);C.sph(.04,gold,.123*j,.47,.359);
    B(.89,.034,.043,S.wood2,-.11,.708,.256*j);
  }
  for(let i=0;i<6;i++){
    const x=-.46+i*.127;
    B(.044,.094,.55,brass,x,.689,0);
    const dish=T(.199,.202,.028,i%2?ivory:blue,x+.032,.919,0,20);dish.rotation.z=-1.38;
    const rim=T(.142,.143,.023,i%2?blue:ivory,x+.053,.922,0,20);rim.rotation.z=-1.38;
  }
  for(let i=0;i<3;i++){
    T(.108,.085,.12,[S.acc,ivory,blue][i],.411,.71+i*.079,-.092);
    B(.126,.045,.071,gold,.509,.756+i*.079,-.092);
  }
  B(.227,.389,.05,S.fab,.416,.33,.355);
  for(let i=0;i<3;i++)B(.23,.023,.05,ivory,.416,.366+i*.037,.361);
}
function bins(C){
  const {W,D,S}=C,B=C.box,T=C.cyl;
  B(W,.156,D,S.wood2);B(W-.03,.087,D-.15,S.wood,0,.148,0);
  for(const [i,h] of [[-1,.805],[1,.681]]){
    const x=.302*i;
    T(.238,.272,h,ivory,x,.166,-.018,12);
    T(.203,.247,.09,S.fab2,x,.117+h,-.018,12);
    T(.211,.216,.052,ivory,x,h+.196,-.018,12);
    B(.265,.211,.057,chestnut,x,.438,.229);
    for(let j=-1;j<=1;j++)B(.033,.145,.019,sugar,x+j*.066,.476,.257).rotation.z=-j*.145;
  }
  B(.368,.095,.258,ivory,-.298,1.033,-.018);
  B(.123,.062,.231,brass,.302,1.002,.108).rotation.z=-.34;
  T(.084,.068,.111,gold,.302,.938,-.031);
  B(W,.086,.058,S.wood2,0,.28,.335);
}
function basket(C,cat){
  const {S}=C,B=C.box,T=C.cyl;
  const oval=(a,b,y,h,color)=>{const v=T(a,b,h,color,0,y,0,20);v.scale.z=.746;};
  if(!cat){
    // Soft rectangular puppy cot with a rolled lip, catch toy and brass tag.
    B(1.18,.18,.913,S.wood2,0,0,0);
    const cushion=C.named('animPillow');
    C.cushion(.991,.198,.728,S.fab,0,.127,.018,cushion);
    for(const i of [-1,1]){
      B(.163,.308,.936,S.wood,i*.526,.113,0);
      B(.163,.096,.911,S.acc,i*.524,.336,-.013);
      B(.163,.059,.152,S.fab2,i*.526,.403,.197);
      for(const j of [-1,1])C.sph(.06,ivory,.181*i,.408+j*.049,-.338);
    }
    B(.929,.297,.146,S.wood,0,.137,-.376);
    B(.386,.123,.118,ivory,0,.351,-.338);
    B(.195,.179,.069,S.acc,0,.079,.435);
    B(.081,.058,.032,gold,0,.149,.457);
    C.sph(.103,S.acc,.309,.348,.174,cushion);
    return;
  }
  oval(.575,.49,0,.138,S.wood2);
  oval(.604,.57,.138,.122,S.wood);
  oval(.604,.61,.258,.063,brass);
  const cushion=C.named('animPillow');
  const p=T(.49,.5,.151,S.fab,0,.196,0,20,cushion);p.scale.z=.708;
  for(const x of [-1,1]){
    B(.103,.185,.495,S.acc,.515*x,.244,-.043);
    B(.12,.092,.174,S.fab2,.399*x,.33,-.193).rotation.y=x*.55;
  }
  B(.418,.154,.113,S.acc,0,.292,-.356);
  for(const i of [-1,1])T(.006,.094,.144,S.acc,i*.147,.384,-.356,4);
  B(.052,.039,.055,gold,0,.379,-.307);
  for(const i of [-1,1])B(.043,.017,.031,chestnut,i*.102,.4,-.305);
}
export function hero(C,f){
  switch(f.id){
    case 'luxury_piano':piano(C);break;
    case 'village_loaf':display(C,true);break;
    case 'village_pie':display(C,false);break;
    case 'village_rack':sink(C);break;
    case 'village_flour':bins(C);break;
    case 'everyday_cat_pet':basket(C,true);break;
    case 'everyday_dog_pet':basket(C,false);break;
    default:return false;
  }
  return true;
}
