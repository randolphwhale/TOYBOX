// Keep the hinges and impact pivots in local metres. Fit the base pose once,
// then move only the marked leaves in the preview and the live model.
const sides=[-1,1];
const halfPi=Math.PI/2;

export function secretCase(C){
  const {S,box:B,sharp:Q}=C;
  const gilt=0xe9b952;
  B(1.2,.087,.478,S.wood2,0,2.113,0);
  Q(1.174,.024,.471,gilt,0,2.129,0);
  B(.224,.076,.069,S.wood,0,2.117,.193);
  Q(.051,.055,.018,gilt,0,2.128,.235);
  for(const s of sides){
    B(.04,2.115,.435,S.wood,s*.579,0,0);
    B(.111,2.12,.074,S.wood2,s*.543,0,-.197);
    Q(.069,2.115,.051,S.wood2,s*.561,0,.184);
    for(const y of [0,.14,1.987,2.057]){
      Q(.11,.046,.061,y===0||y>2?S.wood:gilt,s*.543,y,.189);
    }
    const leaf=C.named(s<0?'animLeafL':'animLeafR');
    leaf.position.set(s*.497,0,-.085);
    const inside=C.named(s<0?'animInnerL':'animInnerR',leaf);
    inside.position.x=-s*.2485;
    for(const [i,side] of [leaf,inside].entries()){
      const x=-s*.12425;
      Q(.247,2.059,.017,S.wood2,x,.034,-.052,0,side);
      for(const y of [.037,.325,.758,1.191,1.624,2.057]){
        Q(.245,.036,.059,S.wood,x,y,-.0295,0,side);
      }
      Q(.211,.209,.034,S.wood,x,.101,-.021,0,side);
      Q(.165,.135,.014,S.wood2,x,.14,-.014,0,side);
      Q(.051,.027,.02,gilt,x,.2,-.01,0,side);
      const shades=[S.fab,gilt,0x486d60,S.wood,S.wood2];
      for(let j=0;j<4;j++)for(let k=0;k<4;k++){
        const h=.252+.037*((j+2*i+2*k+s+1)%4);
        const u=x+(.058*(k-1.5)),y=.36+.433*j;
        if(i===1&&s>0&&j===1&&k===2){
          const book=C.named('animBook',side);
          Q(.055,.363,.041,S.fab2,u,y,-.019,0,book);
          Q(.049,.127,.023,S.fab,u,y+.138,-.006,0,book);
          Q(.025,.054,.03,gilt,u,y+.172,-.002,0,book);
          continue;
        }
        Q(.053,h,.037,shades[(k+j*2+i+s+1)%5],u,y,-.0195,0,side);
        Q(.054,.019,.039,gilt,u,y+h-.065,-.0195,0,side);
        if((i*2+j+k)%3===0)Q(.031,.083,.01,S.wood2,u,y+.074,-.007,0,side);
      }
    }
  }
}

export function foldingBed(C){
  const {S,box:B,sharp:Q}=C;
  B(1.498,1.599,.06,S.wood,0,0,-.967);
  for(let i=-2;i<=2;i++){
    B(.272,1.46,.028,S.fab2,i*.291,.07,-.93);
    Q(.225,.254,.017,i%2?S.fab:S.wood2,i*.291,1.254,-.911);
    Q(.094,.061,.022,S.wood,i*.291,1.364,-.906);
  }
  for(const side of sides){
    B(.059,1.584,.395,S.wood2,.715*side,0,-.761);
    for(let j=0;j<4;j++){
      Q(.063,.084,.061,S.fab,.715*side,.189+.361*j,-.573);
    }
  }
  B(1.42,.199,.311,S.wood,0,0,-.751);
  B(1.42,.051,.316,S.wood2,0,.196,-.751);
  const first=C.named('animFoldHead');
  first.position.set(0,.487,-.725);
  const last=C.named('animFoldEnd',first);
  last.position.z=.844;
  for(const [i,panel] of [first,last].entries()){
    B(1.36,.049,.84,S.wood2,0,-.169,.422,0,panel);
    B(1.335,.088,.831,S.fab2,0,-.123,.422,0,panel);
    if(!i){
      for(const a of sides){
        B(.568,.054,.298,S.wood,.314*a,-.055,.209,0,panel);
        Q(.418,.024,.041,S.fab,.313*a,-.027,.196,0,panel);
      }
      B(1.321,.038,.342,S.fab,0,-.037,.661,0,panel);
      B(1.186,.014,.043,S.wood2,0,-.017,.558,0,panel);
    }else{
      B(1.321,.038,.821,S.fab,0,-.037,.422,0,panel);
      for(let j=0;j<3;j++)Q(1.173,.014,.041,S.fab2,0,-.012,.111+.263*j,0,panel);
      Q(1.254,.021,.181,S.wood,0,-.187,.169,0,panel);
      for(const a of sides){
        Q(.085,.038,.104,S.fab2,a*.395,-.201,.169,0,panel);
      }
    }
    for(const a of sides)C.rod(.047,.061,S.metal,.649*a,-.117,.79,'x',10,panel);
  }
  const foot=C.named('animFoldFoot',last);
  foot.position.set(0,-.165,.728);
  for(const a of sides)B(.092,.322,.078,S.wood2,.578*a,-.322,0,0,foot);
  B(1.24,.094,.066,S.wood,0,-.313,0,0,foot);
}

// Each tower tips around its lower outer edge. The shared list is also used
// for proximity checks so a rotated or rescaled mat keeps all five targets.
export const towers=[
  [-.884,-.531],[-.334,.489],[.084,-.493],[.539,.519],[.92,-.51],
];
export function city(C){
  const {S,sharp:Q}=C;
  const grass=0x7bc286,stone=0x49526b,cream=0xffeba8;
  Q(2.498,.014,1.997,grass,0,0,0);
  Q(2.475,.004,.339,stone,0,.014,0);
  for(let i=-6;i<=6;i++)Q(.089,.003,.016,cream,.198*i,.018,0);
  for(const side of sides){
    Q(.14,.004,1.945,stone,side*.669,.0145,0);
    for(let i=0;i<4;i++)Q(.018,.003,.297,cream,side*(.455+i*.042),.018,0);
    Q(.235,.004,.842,0x5cafda,side*1.047,.0145,-side*.542);
    Q(.342,.005,.109,S.wood,side*1.026,.0185,-side*.448);
  }
  for(const [i,[x,z]] of towers.entries()){
    const side=Math.sign(z),h=.077+.012*(i%3),g=C.named('animTower'+i);
    const brick=i%2?S.fab:S.fab2;
    Q(.297,.006,.429,cream,x,.015,z+side*.033);
    Q(.238,.004,.301,S.wood2,x,.021,z+side*.033);
    g.position.set(x,.025,z+side*.054);
    Q(.153,h,.108,brick,0,0,-side*.054,0,g);
    Q(.129,.029,.091,S.wood,0,h,-side*.054,0,g);
    for(const a of sides){
      Q(.036,.039,.11,stone,a*.037,.022,-side*.054,0,g);
      Q(.155,.024,.046,stone,0,.029,-side*.054+a*.021,0,g);
    }
  }
}

export function poseLeaf(a,u){
  const t=halfPi*u;
  switch(a.name){
    case 'animLeafL':a.rotation.y=-t;break;
    case 'animLeafR':a.rotation.y=t;break;
    case 'animInnerL':a.rotation.y=2*t;break;
    case 'animInnerR':a.rotation.y=-2*t;break;
    case 'animFoldHead':a.rotation.x=-t;break;
    case 'animFoldEnd':a.rotation.x=2*t;break;
    case 'animFoldFoot':a.scale.y=Math.max(.035,1-6*u);break;
  }
}
