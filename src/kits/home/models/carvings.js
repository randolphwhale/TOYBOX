// Turned, carved and cast parts of the seasonal collections. All primitives
// in this file are centred. The outer piece builder uses bottom-centre feet.
import * as THREE from 'three';
const unit={
  block:new THREE.BoxGeometry(),bead:new THREE.SphereGeometry(.5,10,6),
  bar:new THREE.CylinderGeometry(.5,.5,1,12),
  cone:new THREE.CylinderGeometry(0,.5,1,10),
  foot:new THREE.CylinderGeometry(.29,.5,1,10),
  cup:new THREE.CylinderGeometry(.5,.29,1,10),
  ring:new THREE.TorusGeometry(.43,.07,6,18),
  stone:new THREE.OctahedronGeometry(.5),
};
for(const g of Object.values(unit))g.userData.shared=true;
const axis=new THREE.Vector3(0,1,0);
export function tools(C,group=C.g){
  function put(shape,x,y,z,w,h,d,col,rz=0,ry=0,rx=0){
    const o=C.k.mesh(shape,col);
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);
    group.add(o);return o;
  }
  function beam(a,b,r,col){
    const v=new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a));
    const m=put(unit.bar,a[0]+v.x/2,a[1]+v.y/2,a[2]+v.z/2,r,v.length(),r,col);
    m.quaternion.setFromUnitVectors(axis,v.normalize());return m;
  }
  // Fretwork with thickness, cut on the XY face.
  function cut(pts,d,col,z=0){
    const s=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y)));
    const geo=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});
    return put(geo,0,0,z-d/2,1,1,1,col);
  }
  return {B:put.bind(null,unit.block),E:put.bind(null,unit.bead),T:put.bind(null,unit.bar),
    cone:put.bind(null,unit.cone),foot:put.bind(null,unit.foot),cup:put.bind(null,unit.cup),
    ring:put.bind(null,unit.ring),gem:put.bind(null,unit.stone),beam,cut};
}
const white=0xfff4dc,ink=0x342339,toast=0x995237,bark=0x633930,brass=0xe4a030,
  yolk=0xffd85c,orange=0xff8934,red=0xd73843,pink=0xfa87a6,plum=0xbb4c7c,
  blue=0x2b7299,ice=0x90ddf0,teal=0x20767a,leaf=0x76b846,pine=0x2a7b53;
const both=[-1,1],pi=Math.PI;
function around(n,fn,offset=0){
  for(let i=0;i<n;i++){const a=2*pi*i/n+offset;fn(Math.sin(a),Math.cos(a),-a,i);}
}
export function carve(C,model,x,y,z,w,h,d,parent=C.g){
  const g=C.k.group(),{B,E,T,cone,foot,cup,ring,gem,beam,cut}=tools(C,g);
  const bloom=(x,y,z,s,n,col)=>{
    around(n,(u,v,a)=>E(x+s*u*.32,y+s*v*.32,z,s*.35,s*.46,s*.25,col,a));
    E(x,y,z+.09*s,s*.43,s*.43,s*.24,yolk);
  };
  const eyes=(x,y,z,wide=.4,r=.12)=>{
    for(const i of both)E(x+i*wide/2,y,z,r,r*1.23,r*.72,ink);
  };
  const curl=(x,y,z,c)=>E(x,y,z,.51,.24,.25,c,.53);
  const ray=(n,outer,inner,col)=>{
    const p=[];
    around(n*2,(u,v,a,i)=>{const r=i%2?inner:outer;p.push([u*r,v*r]);});
    cut(p,.23,col);
  };
  switch(model){
    // Rain garden
    case 'flowers':
      for(const i of both){
        beam([0,-.64,0],[i*.48,.11,0],.08,pine);
        E(i*.42,-.35,.03,.68,.26,.2,leaf,i*.33);
        bloom(i*.48,.08,0,.78,5,i<0?pink:plum);
      }
      beam([0,-.7,.08],[0,.48,.08],.11,pine);bloom(0,.45,.13,1,6,white);break;
    case 'sprout':
      E(0,-.34,0,1,.64,.87,toast);E(-.18,-.18,.33,.4,.16,.17,brass,.58);
      beam([0,-.22,0],[.12,.39,0],.1,pine);
      E(-.29,.33,.01,.84,.42,.37,leaf,-.48);E(.42,.5,0,.85,.52,.33,pine,.59);break;
    case 'duck':
      E(0,-.26,0,1.2,.78,.9,yolk);E(-.17,.31,.08,.79,.76,.75,yolk);
      E(-.29,.23,.47,.47,.16,.54,orange);eyes(-.25,.38,.405,.33,.09);
      E(.48,-.09,-.16,.66,.28,.39,yolk,.76);E(.17,-.2,.33,.71,.36,.24,brass,.34);
      E(-.04,.66,.08,.14,.33,.17,brass,-.6);break;
    case 'tulip':
      beam([0,-.86,0],[0,0,0],.11,pine);
      for(const i of both){
        E(i*.32,-.44,0,.31,1.03,.38,i<0?leaf:pine,-i*.72);
        E(i*.23,.43,0,.52,.98,.6,plum,-i*.35);
      }
      E(0,.42,.19,.56,.98,.47,pink);break;
    case 'drop':
      E(0,-.28,0,1.12,1,1.05,blue);
      cone(0,.24,0,1.06,1.29,1,blue);E(-.18,-.17,.44,.32,.61,.22,ice,-.39);
      E(.21,-.51,.47,.14,.12,.11,white);break;
    case 'lily':
      for(const i of both)E(.43*i,-.22,-.08,1.02,.25,1.15,i<0?leaf:pine,i*.15);
      around(7,(u,v,a,i)=>E(u*.34,.13,v*.32,.35,.65,.34,i%2?white:pink,a*.09,a,.72));
      E(0,.31,0,.38,.34,.38,yolk);break;
    case 'rabbit':
      E(0,-.12,0,1.09,.92,.83,white);
      for(const i of both){
        E(.27*i,.61,0,.34,1.07,.41,white,-i*.18);
        E(.29*i,.66,.14,.18,.79,.17,pink,-i*.18);
      }
      eyes(0,-.09,.383);E(0,-.24,.42,.14,.12,.14,pink);break;
    case 'bug':
      E(0,-.04,0,1.17,1.27,.78,ink);E(0,.51,.05,.77,.65,.67,ink);
      for(const i of both){
        E(i*.32,-.12,.25,.65,1.09,.56,red,i*.24);
        for(const k of both)E(i*(.34-.065*k),-.12+.23*k,.49,.18,.18,.1,ink);
        beam([i*.13,.72,0],[i*.38,1,0],.044,ink);E(i*.38,1,0,.13,.13,.13,yolk);
        E(i*.14,.58,.37,.13,.19,.08,white);
      }break;
    // Beach club
    case 'melon':
      for(const [r,z,c] of [[.7,0,pine],[.63,.04,white],[.56,.07,red]]){
        const p=Array.from({length:13},(_,i)=>[r*Math.cos(i*pi/12),-r*Math.sin(i*pi/12)]);
        cut(p,.26,c,z);
      }
      for(const i of [-2,-1,0,1,2])E(i*.2,-.32+.052*i*i,.202,.065,.13,.042,ink,i*.36);
      break;
    case 'lemon':
      E(0,0,0,1.22,.85,.86,yolk,.39);
      for(const i of both)E(i*.56,i*.23,0,.29,.23,.23,yolk,.34);
      E(.21,.55,0,.64,.27,.27,leaf,-.24);
      for(const i of both)E(.1+i*.08,.14+i*.04,.4,.095,.08,.065,white);
      break;
    case 'pineapple':
      E(0,-.17,0,.98,1.14,.95,brass);
      for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
        const a=j*.68+(i%2)*.32;
        gem(.43*Math.sin(a),-.15+i*.17,.43*Math.cos(a),.27,.32,.18,yolk,0,a);
      }
      for(let i=-2;i<=2;i++)E(i*.16,.61,-.06*i*i,.26,.85,.27,i%2?leaf:pine,-i*.43);
      break;
    case 'sun':
      ray(9,.81,.43,orange);E(0,0,.1,.98,.98,.54,yolk);eyes(0,.04,.35);
      E(0,-.15,.36,.15,.095,.09,red);break;
    case 'parasol':
      for(let i=-2;i<=2;i++){
        B(i*.28,.28-.065*i*i,0,.32,.2,.91,i%2?white:red,-i*.34);
        E(i*.29,.19-.07*i*i,.37,.31,.34,.23,i%2?white:red);
      }
      T(0,-.2,0,.075,1.36,.075,toast);E(0,.49,0,.14,.14,.14,brass);break;
    case 'beacon':
      T(0,-.73,0,.94,.15,.94,bark);foot(0,-.2,0,.84,1.02,.84,white);
      foot(0,-.29,0,.78,.25,.78,red);T(0,.33,0,.77,.13,.77,ink);
      T(0,.57,0,.51,.38,.51,yolk);cone(0,.91,0,.86,.36,.86,red);
      for(const i of both)B(i*.22,.55,.15,.065,.37,.075,bark);
      B(0,-.53,.368,.25,.32,.08,blue);break;
    case 'ice':
      T(0,-.65,0,.53,.09,.53,blue);T(0,-.46,0,.12,.38,.12,ice);
      cup(0,-.16,0,1.02,.4,1.02,teal);
      for(const i of both)E(i*.23,.17,0,.62,.58,.67,i<0?pink:white);
      E(-.02,.48,.03,.47,.45,.48,white);E(0,.69,.1,.2,.2,.21,red);
      B(.36,.54,-.07,.12,.72,.1,brass,-.42);break;
    case 'boat':
      cut([[-.81,-.31],[.8,-.31],[.47,-.68],[-.54,-.68]],.56,blue);
      B(0,.24,0,.064,1.18,.07,toast);
      cut([[.08,.68],[.64,-.19],[.08,-.19]],.085,white);
      cut([[-.08,.45],[-.69,-.19],[-.08,-.19]],.1,red);
      B(0,-.31,0,1.63,.09,.63,brass);break;
    // Harvest fair
    case 'pumpkin':
      around(7,(u,v)=>E(.37*u,-.06,.37*v,.61,1.04,.62,orange));
      T(0,.51,0,.17,.39,.2,pine,-.24);curl(.25,.55,0,leaf);
      for(const i of both)gem(.25*i,.02,.61,.22,.24,.14,bark);
      E(0,-.2,.66,.24,.13,.14,bark);break;
    case 'leaf':
      for(let i=-2;i<=2;i++){
        const a=.7*i;
        E(Math.sin(a)*.46,Math.cos(a)*.43,0,.39,.98,.24,i%2?orange:red,-a);
        beam([0,0,.1],[Math.sin(a)*.68,Math.cos(a)*.69,.12],.052,yolk);
      }
      beam([0,.27,.12],[-.16,-.52,.07],.082,toast);break;
    case 'acorn':
      E(0,-.08,0,.98,1.09,.98,toast);cone(0,-.58,0,.36,.36,.36,toast,pi);
      E(0,.28,0,1.23,.54,1.23,bark);T(0,.59,0,.13,.4,.13,bark,-.46);
      around(9,(u,v)=>E(.47*u,.32,.47*v,.31,.34,.31,bark));break;
    case 'apple':
      for(const i of both)E(i*.2,0,0,.8,1.04,1,red,-i*.16);
      T(0,.51,0,.098,.5,.12,toast,-.34);curl(.28,.6,0,pine);
      E(-.26,.21,.46,.13,.24,.09,white,-.43);break;
    case 'corn':
      E(0,0,0,.72,1.49,.72,yolk);
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        const a=i*.56;
        E(.325*Math.sin(a),j*.23,.325*Math.cos(a),.18,.24,.18,j%2?yolk:brass);
      }
      for(const i of both)E(i*.38,-.26,.05,.32,1.31,.47,i<0?pine:leaf,-i*.47);break;
    case 'fox':
      for(const i of both){
        cone(i*.46,.48,0,.57,.87,.38,orange,-i*.24);
        cone(i*.48,.58,.09,.29,.43,.27,plum,-i*.24);
      }
      E(0,.05,0,1.4,1.03,.87,orange);eyes(0,.13,.39,.53,.145);
      for(const i of both)E(i*.28,-.23,.21,.84,.48,.47,white,i*.43);
      E(0,-.31,.46,.31,.22,.23,ink);break;
    case 'mushroom':
      foot(0,-.32,0,.66,1.02,.66,white);E(0,.27,0,1.43,.75,1.34,red);
      for(const [x,y,z] of [[-.36,.43,.43],[.08,.29,.63],[.42,.46,.33],[-.13,.63,.06]])
        E(x,y,z,.26,.19,.23,white);
      eyes(0,-.36,.25,.26,.081);break;
    case 'nut':
      cup(0,-.14,0,1.21,.74,1.21,toast);foot(0,.39,0,1.22,.34,1.22,toast);
      cone(0,.67,0,.71,.31,.71,bark);T(0,-.51,0,.71,.12,.71,brass);
      for(let i=-1;i<=1;i++)E(i*.18,-.14,.5,.09,.43,.09,brass,-i*.17);break;
    // Snow market
    case 'snowman':
      E(0,-.33,0,1.12,.96,1.12,white);E(0,.32,0,.85,.85,.85,white);
      T(0,.04,0,.86,.16,.86,red);B(.23,-.16,.46,.19,.53,.11,red,.33);
      T(0,.65,0,1.03,.09,1.03,ink);T(0,.84,0,.65,.38,.65,ink);
      eyes(0,.46,.36,.34,.09);cone(-.06,.31,.59,.22,.52,.22,orange,.21,0,pi/2);
      for(const i of both)beam([i*.39,-.23,0],[i*.79,.18,0],.085,bark);break;
    case 'house':
      B(0,-.23,0,1.1,.89,.84,toast);B(.34,.49,0,.22,.58,.3,toast);
      cut([[-.72,.15],[0,.78],[.72,.15]],1,red);
      for(const i of both){
        B(i*.34,.49,0,.12,.99,1.11,white,i*.85);
        B(i*.32,-.14,.43,.25,.26,.08,yolk);
        B(i*.32,-.14,.475,.042,.26,.031,red);
      }
      B(0,-.43,.44,.27,.49,.09,bark);B(0,-.65,0,1.34,.12,1.02,white);break;
    case 'tree':
      T(0,-.69,0,.29,.39,.29,bark);
      for(let i=0;i<3;i++)cone(0,-.23+i*.35,0,1.31-i*.24,.91,1.31-i*.24,i%2?leaf:pine);
      for(let i=-2;i<=2;i++)E(i*.23,-.41+.14*i,.43-i*.11,.16,.16,.16,i%2?red:yolk);
      gem(0,.97,0,.32,.46,.31,brass);break;
    case 'gift':
      B(0,-.15,0,1.1,.91,.97,red);B(0,.19,0,1.2,.28,1.04,plum);
      B(0,-.136,0,.22,.98,1.093,yolk);B(0,-.136,0,1.23,.98,.22,yolk);
      for(const i of both)ring(i*.24,.53,0,.63,.34,1.19,yolk,i*.53);
      E(0,.41,0,.24,.24,.24,brass);break;
    case 'mug':
      ring(.52,0,0,.67,.76,1.56,red);
      cup(0,-.06,0,1.07,1.01,1.07,red);T(0,.452,0,.96,.047,.96,bark);
      for(let i=-1;i<=1;i++){
        E(i*.22,.55,.02,.28,.19,.29,white);E(i*.24,.88,0,.09,.43,.085,ice,-.32);
      }
      E(0,-.06,.39,.47,.51,.2,white);gem(0,-.05,.52,.27,.28,.15,brass);break;
    case 'penguin':
      E(0,0,0,1,1.5,.91,ink);E(0,-.22,.27,.83,.99,.48,white);
      for(const i of both){
        E(i*.17,.33,.31,.42,.4,.28,white);E(i*.27,-.65,.17,.49,.2,.62,orange);
        E(.52*i,-.09,.04,.24,.83,.32,ink,-i*.51);
      }
      eyes(0,.36,.44,.35,.107);E(0,.19,.49,.31,.17,.21,orange);break;
    case 'flake':
      around(6,(u,v,a)=>{
        B(u*.39,v*.39,0,.13,.83,.14,ice,a);
        for(const i of both)beam([u*.39,v*.39,0],[u*.64+v*i*.19,v*.64-u*i*.19,0],.082,white);
        E(u*.82,v*.82,0,.2,.2,.19,blue);
      });gem(0,0,.02,.53,.62,.43,white);break;
    case 'bell':
      ring(0,.69,0,.35,.48,.96,toast);
      E(0,.23,0,.93,.87,.93,brass);foot(0,-.03,0,1.31,.81,1.31,brass);
      T(0,-.42,0,1.39,.17,1.39,yolk);E(0,-.59,0,.34,.34,.34,toast);
      for(const i of both)E(i*.19,.61,.2,.49,.3,.27,red,i*.49);break;
    // Everyday
    case 'pot':
      ring(.53,.02,0,.66,.71,1.18,teal);
      beam([-.37,-.24,0],[-.9,.32,0],.26,teal);E(0,-.14,0,1.21,.99,1,white);
      T(0,.24,0,.85,.13,.84,teal);E(0,.34,0,.74,.17,.74,ice);E(0,.48,0,.24,.21,.24,teal);
      bloom(0,-.14,.45,.42,5,pink);break;
    case 'laundry':
      B(0,.49,0,1.81,.065,.08,toast,.06);
      for(const i of both){
        const x=i*.42,col=i<0?ice:white;
        B(x,.37,.026,.66,.14,.1,col);
        for(const j of both){
          B(x+j*.24,.47,.08,.061,.25,.082,brass);
          if(i<0)B(x+j*.16,-.04,.018,.25,.82,.12,col,j*.12);
        }
        if(i>0){
          B(x,.01,.02,.58,.64,.12,col);B(x,.21,0,.88,.28,.12,col);
          E(x,.04,.09,.26,.25,.08,pink);
        }
      }break;
    case 'cookie':
      T(0,0,0,1.26,.34,1.26,brass,0,0,pi/2);
      around(7,(u,v,a,i)=>E(.42*u,.42*v,.171,.19,.21,.12,i%3?bark:toast,a));
      E(-.04,.064,.17,.26,.23,.13,bark);break;
    case 'book':
      for(const i of both){
        B(.41*i,0,0,.86,1.13,.19,teal,0,i*.41);B(.4*i,.015,.07,.72,1.04,.16,white,0,i*.41);
        for(let j=0;j<4;j++)B(.44*i,.34-j*.16,.157,.56,.035,.065,toast,0,i*.41);
      }
      T(0,0,.13,.13,1.21,.13,teal);B(.14,-.46,.227,.105,.49,.07,red);break;
    case 'yarn':
      E(0,-.18,0,1.12,1.03,1.06,plum);
      for(let i=-2;i<=2;i++)ring(i*.091,-.18-i*.07,.1,1.07-i*i*.053,1.01,1.64,pink,0,.86);
      for(const i of both){
        beam([0,.09,0],[i*.46,.79,0],.066,toast);E(i*.46,.79,0,.16,.16,.16,brass);
      }break;
    case 'pencil':
      for(let i=-1;i<=1;i++){
        const x=i*.38,top=.66-.2*i*i;
        beam([0,-.7,0],[x,top,0],.24,[blue,yolk,red][i+1]);
        cone(x*1.08,top+.14,0,.26,.38,.24,white,-i*.32);
        cone(x*1.2,top+.26,0,.12,.17,.12,ink,-i*.32);
      }
      cup(0,-.49,0,.93,.68,.91,teal);T(0,-.15,0,.99,.09,.97,brass);break;
    case 'tomato':
      E(0,-.16,0,1.24,.97,1.16,red);
      around(6,(u,v,a)=>E(u*.22,.29,v*.22,.17,.15,.52,pine,0,a));
      T(0,.52,0,.12,.49,.12,pine,-.31);E(-.24,.08,.47,.21,.11,.11,white,-.61);break;
    case 'daisy':
      beam([0,-1,0],[0,-.1,0],.09,pine);
      for(const i of both)E(.27*i,-.73,0,.78,.25,.31,leaf,i*.52);
      bloom(0,.03,.1,1.45,10,white);break;
    case 'radio':
      B(0,0,0,1.47,1,.66,teal);B(0,0,.34,1.31,.8,.07,ice);
      T(-.25,0,.38,.66,.16,.66,ink,0,0,pi/2);
      ring(-.25,0,.43,.51,.51,.72,brass);
      for(const i of both)T(.41,i*.17,.41,.21,.14,.21,red,0,0,pi/2);
      beam([-.23,.33,0],[.49,1.02,0],.066,ink);E(.49,1.02,0,.12,.12,.12,red);break;
    case 'dog':
      E(0,0,0,1.21,1.18,.93,toast);E(0,-.23,.28,.91,.63,.69,white);
      for(const i of both)E(.51*i,.06,.11,.48,.96,.54,bark,i*.29);
      eyes(0,.12,.457,.51);E(0,-.11,.63,.32,.22,.14,ink);E(0,-.49,.53,.19,.29,.12,pink);break;
    case 'cat':
      for(const i of both){
        cone(.41*i,.41,0,.56,.86,.43,brass,-i*.19);
        cone(.435*i,.49,.085,.29,.41,.32,pink,-i*.19);
      }
      E(0,0,0,1.36,1.02,1,brass);eyes(0,.05,.47,.54,.136);
      E(0,-.14,.5,.17,.14,.12,pink);
      for(const i of both)for(const j of both)B(.59*i,-.17+.06*j,.29,.49,.035,.065,ink,.21*i*j);break;
    case 'cheese':
      cut([[-.74,-.43],[-.74,.37],[.8,-.23],[.8,-.43]],.88,yolk);
      for(const [x,y,r] of [[-.44,.02,.3],[-.06,-.16,.22],[.44,-.27,.17],[-.47,-.32,.12]])
        E(x,y,.44,r,r,r*.44,orange);
      E(-.44,.24,-.19,.23,.09,.24,orange,-.38);break;
    case 'egg':
      around(7,(u,v,a,i)=>E(.44*u,.32*v,0,.64+i*.07,.63,.44,white,a));
      E(-.03,0,.13,1.31,.91,.44,white);E(.03,0,.31,.79,.72,.58,yolk);
      E(-.13,.14,.55,.18,.09,.07,white,-.54);break;
    case 'cloud':
      for(const i of both)E(i*.5,.12,0,.89,.7,.8,white);
      E(-.05,.35,0,1.01,1.05,.98,white);
      for(let i=-1;i<=1;i++)E(i*.47,-.45-i*.11,.04,.19,.36,.19,blue,-.38);break;
    case 'cactus':
      E(0,.13,0,.53,1.44,.51,pine);
      for(const i of both){
        E(i*.34,.07*i,0,.57,.26,.29,leaf,i*.28);
        E(.55*i,.24+.09*i,0,.28,.76,.28,leaf);
      }
      cup(0,-.7,0,.84,.53,.81,toast);T(0,-.46,0,.91,.14,.9,orange);
      bloom(-.19,.8,.09,.43,5,pink);break;
    case 'cherry':
      for(const i of both){
        E(i*.37,-.31+.09*i,0,.76,.77,.73,red);
        beam([i*.37,-.13,0],[.1,.71,0],.065,pine);E(i*.37-.13,-.17+.09*i,.31,.13,.11,.11,white);
      }
      curl(.29,.66,0,leaf);E(-.15,.71,0,.61,.25,.23,pine,-.3);break;
    // Grand hotel
    case 'crown':
      cut([[-.72,.64],[-.35,.13],[0,.69],[.35,.13],[.72,.64],[.51,-.42],[-.51,-.42]],.46,brass);
      for(let i=-1;i<=1;i++)E(i*.71,.65,0,.21,.23,.22,yolk);
      B(0,-.39,0,1.18,.16,.57,yolk);gem(0,-.03,.23,.48,.54,.33,red);break;
    case 'piano':
      for(const i of both)B(.56*i,-.44,0,.14,.76,.19,ink);
      B(.09,.05,0,1.32,.39,.81,ink);B(-.37,.33,-.14,.86,.78,.53,ink,.31);
      for(let i=-3;i<=3;i++){
        B(i*.17,.09,.44,.16,.24,.42,white);
        if(i!==-1&&i<3)B(i*.17+.08,.17,.37,.091,.17,.35,ink);
      }
      B(-.04,.86,-.06,1.42,.11,.77,ink,-.27);break;
    case 'gem':
      foot(0,.25,0,1.33,.46,1.33,ice);cone(0,-.42,0,1.33,.87,1.33,blue,pi);
      for(const i of both)gem(i*.33,.19,.46,.25,.39,.22,i<0?white:teal,-i*.4);break;
    case 'glass':
      T(0,-.71,0,.72,.09,.72,ice);T(0,-.28,0,.09,.89,.09,ice);
      cup(0,.39,0,.76,.76,.76,ice);cup(0,.32,0,.79,.56,.79,brass);
      for(let i=-1;i<=1;i++)E(i*.17,.57+i*.16,.38,.11,.14,.08,white);break;
    case 'orchid':
      for(const i of both)E(i*.31,-.51,0,.84,.28,.35,pine,i*.53);
      beam([0,-.69,0],[-.17,.18,0],.087,pine);beam([-.17,.18,0],[.39,.69,0],.072,pine);
      bloom(-.3,.14,.05,.91,4,pink);bloom(.27,.53,-.07,.78,4,plum);
      E(.68,.58,0,.36,.27,.29,pink,.48);break;
    case 'vase':
      T(0,.39,0,.47,.64,.47,white);E(0,-.1,0,1.13,1.13,1.13,white);
      T(0,-.63,0,.74,.13,.74,teal);T(0,.73,0,.69,.105,.69,teal);
      for(const i of both)ring(i*.5,.23,0,.6,.73,.88,brass,-i*.19);
      bloom(0,-.07,.53,.61,5,blue);break;
    case 'perfume':
      B(0,-.24,0,1.19,.81,.74,pink);B(0,-.23,.39,.71,.44,.03,white);
      T(0,.26,0,.55,.25,.55,brass);gem(0,.57,0,.91,.63,.81,plum);gem(0,-.2,.43,.23,.34,.08,brass);
      ring(.26,.27,.13,.69,.27,.76,plum,-.45);break;
    case 'bow':
      for(const i of both){
        E(i*.46,.13,0,.79,.61,.48,red,i*.32);
        E(i*.45,.18,.16,.53,.34,.26,plum,i*.3);
        B(i*.29,-.31,-.07,.32,.85,.11,red,i*.47);
      }
      gem(0,0,.21,.62,.63,.61,brass);break;
    // Curiosity shop
    case 'moon':{
      const p=[];
      for(let j=0;j<=18;j++){
        const a=pi*(.22+j*1.56/18);
        p.push([.76*Math.cos(a),.76*Math.sin(a)]);
      }
      for(let j=0;j<=18;j++){
        const a=pi*(1.5-j/18);
        p.push([.57+.76*Math.cos(a),.47*Math.sin(a)]);
      }
      cut(p,.48,yolk);gem(.39,.18,0,.52,.63,.53,ice);gem(.12,-.26,0,.19,.31,.39,white);break;}
    case 'eye':
      E(0,0,0,1.45,.91,.82,white);E(.07,.02,.32,.78,.86,.35,teal);
      E(.07,.02,.45,.33,.61,.25,ink);E(-.03,.18,.54,.18,.21,.12,white);
      for(let i=-2;i<=2;i++)B(.27*i,.58-.055*i*i,0,.071,.34,.09,ink,-i*.41);
      break;
    case 'octo':
      E(0,.19,0,1.13,1.21,1.04,plum);eyes(0,.21,.47,.43,.17);ring(0,.02,.53,.23,.23,.63,pink);
      around(8,(u,v,a,i)=>{
        E(.51*u,-.32,.51*v,.36,.32,.88,i%2?pink:plum,0,a);
        E(.79*u,-.21,.79*v,.24,.43,.24,i%2?pink:plum,0,a);
      });break;
    case 'planet':
      E(0,0,0,1.03,.99,1,plum);ring(0,0,0,1.98,1.31,.89,yolk,.41,0,1.02);
      E(-.59,.52,0,.29,.29,.29,ice);E(.19,.11,.45,.34,.36,.22,pink);break;
    case 'alien':
      E(0,.23,0,1.38,.97,.92,leaf);cone(0,-.36,0,1.12,.94,.86,leaf,pi);
      for(const i of both){
        E(.31*i,.16,.37,.28,.48,.23,ink,-i*.53);
        beam([i*.23,.58,0],[i*.52,.91,0],.061,pine);E(i*.52,.91,0,.23,.23,.24,leaf);
      }
      E(0,-.37,.27,.18,.082,.11,pine);break;
    case 'saucer':
      E(0,.19,0,.97,.94,.97,ice);E(0,-.13,0,1.83,.49,1.83,plum);
      around(10,(u,v,a,i)=>E(u*.81,-.15,v*.81,.18,.18,.18,i%2?white:yolk));
      for(const i of both)beam([i*.32,-.27,0],[i*.66,-.61,.23],.077,ink);
      break;
    case 'lava':
      foot(0,-.34,0,1.61,.89,1.61,bark);foot(0,.08,0,1.03,.29,1.03,red);
      for(let i=-2;i<=2;i++){
        const a=.57*i;
        beam([.39*Math.sin(a),.19,.39*Math.cos(a)],[.71*Math.sin(a),-.46+.07*i,.71*Math.cos(a)],.105,orange);
        E(.23*i,.81-.09*i*i,0,.22,.31,.24,i%2?red:orange,-i*.38);
      }break;
    case 'jelly':
      E(0,.39,0,1.36,.96,1.31,pink);T(0,.18,0,1.4,.23,1.39,plum);
      for(let i=-2;i<=2;i++)E(i*.23,-.35-.11*(i%2),.12,.15,1.16,.23,i%2?ice:pink,-.17);
      eyes(0,.49,.61,.52,.13);break;
    // High street
    case 'pie':
      cup(0,-.18,0,1.43,.49,1.43,toast);E(0,.03,0,1.36,.5,1.36,red);
      for(const i of both)for(let j=-2;j<=2;j++)B(j*.17,.22-.024*j*j,j*.14*i,.12,.13,1.28-.13*j*j,brass,-.17*j,-i*.76);
      for(const i of both)E(i*.19,.51,0,.13,.37,.11,white,-.31);
      break;
    case 'loaf':
      E(0,0,0,1.64,.9,.89,brass);
      for(let i=-2;i<=2;i++)E(.24*i,.28-.036*i*i,.18,.16,.28,.53,white,.34,.36,.73);break;
    case 'flour':
      E(0,-.14,0,1.07,1.18,.86,white);
      cup(0,.52,0,.89,.52,.63,white);T(0,.39,0,.74,.14,.58,red);
      for(let i=-1;i<=1;i++)E(.14*i,-.13,.43,.13,.34,.11,brass,-i*.53);break;
    case 'rack':
      for(let i=-2;i<=2;i++)T(i*.25,.12,0,.92,.116,.92,i%2?white:ice,1.26);
      for(const i of both)B(0,-.19,.36*i,1.51,.19,.15,toast);
      for(let i=-3;i<=3;i++)B(i*.233,-.32,0,.101,.14,1.06,bark);
      break;
    case 'honey':
      E(0,-.16,0,1.21,1.17,1.21,brass);T(0,.42,0,.87,.18,.87,toast);
      T(0,.52,0,.97,.21,.96,red);T(0,-.17,0,1.24,.42,1.24,white);
      E(0,-.15,.6,.43,.31,.24,yolk);B(0,-.15,.72,.093,.28,.08,ink);
      for(const i of both)E(i*.11,.024,.63,.17,.22,.17,ice,-i*.48);break;
    case 'crate':
      for(let i=-2;i<=2;i++)E(i*.28,.14+(i%2)*.084,0,.48,.55,.57,[orange,red,leaf,red,yolk][i+2]);
      for(const i of both){
        B(0,-.13,.31*i,1.72,.19,.09,toast);B(0,-.39,.31*i,1.72,.19,.09,toast);
        B(.71*i,-.26,0,.18,.67,.86,bark);
      }break;
    case 'mail':
      B(0,0,0,1.42,.94,.37,white);
      cut([[-.75,.49],[0,-.15],[.75,.49]],.097,red,.19);
      for(const i of both)B(.42*i,-.26,.18,.72,.069,.11,red,-.71*i);
      E(0,0,.25,.42,.44,.24,brass);break;
    case 'pretzel':
      for(const i of both){
        ring(i*.36,.22,0,.98,.87,1.89,toast,-i*.47);
        beam([.51*i,.07,.11],[-.5*i,-.5,.13],.17,toast);
      }
      ring(0,-.17,0,1.41,.87,1.73,toast);
      for(let i=-3;i<=3;i++)B(.22*i,.67-.025*i*i,.099,.085,.068,.082,white,i*.41);
      break;
    default:throw Error('No carving for '+model);
  }
  const bounds=new THREE.Box3().setFromObject(g,true);
  const centre=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  g.scale.set(w/size.x,h/size.y,d/size.z);
  g.position.set(x-centre.x*g.scale.x,y-bounds.min.y*g.scale.y,z-centre.z*g.scale.z);
  parent.add(g);return g;
}
