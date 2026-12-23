import { shelfBooks } from './books.js';
// Tiny marquetry patterns. One extrusion per horizontal run; merged by
// material along with the timber, turned legs and brasswork of the host.
const glyphs={
 flowers:'.p.p./ppppp/.pgp./..g.g/.ggg.',sprout:'...../gg.gg/.ggg./..g../.bbb.',duck:'.yy../.yko./.yy../yyyyy/.yyy.',tulip:'p.p.p/ppppp/.ppp./g.g.g/.ggg.',drop:'..c../.ccc./ccwcc/cwccc/.ccc.',lily:'.pwp./.wpw./gggg./gg.gg/.ggg.',rabbit:'.w.w./.w.w./wwwww/wkwkw/.wpw.',bug:'..k../.rrr./rkrkr/rrkrr/.rrr.',
 melon:'...../rkrkr/rrkrr/gwwwg/.ggg.',lemon:'...gg/.yyy./yywyy/.yyy./.....',pineapple:'g.g.g/.ggg./.yoy./.oyo./.yoy.',sun:'y.y.y/.yyy./yyoyy/.yyy./y.y.y',parasol:'..r../.rwr./rwrwr/..b../..b..',beacon:'..r../.ryr./.www./.rrr./wwwww',ice:'.ppp./ppwpp/yyyyy/.obo./..o..',boat:'..w../.wbr./wwbrr/bbbbb/.bbb.',
 pumpkin:'..g../.ooo./ookoo/okoko/.ooo.',leaf:'..r../r.r.r/ororo/.ror./..b..',acorn:'..b../bbbbb/ooooo/.ooo./..o..',apple:'..bg./.rrr./rwrrr/rrrrr/.r.r.',corn:'..y../.yyy./gyoyg/.gyg./..g..',fox:'o...o/oowoo/okoko/.www./..k..',mushroom:'.rrr./rwrwr/rrrrr/.www./.www.',nut:'..b../.bbb./bbbbb/bboob/.ooo.',
 snowman:'.kkk./.wkw./.ror./wwkww/.www.',house:'..r../.rwr./rrrrr/bybyb/bbdbb',tree:'..y../.ggg./ggrgg/.ggg./ggggg',gift:'r.r.r/.rrr./yyr yy/rrrrr/yyryy'.replace(' ',''),mug:'.w.w./...../rrr.r/rwr.r/rrrr.',penguin:'.kkk./kwkwk/kkokk/kw wwk/.ooo.'.replace(' ',''),flake:'w.w.w/.www./wwcww/.www./w.w.w',bell:'..b../.yyy./.yyy./yyyyy/..o..',
 pot:'.yyy./..w../www.w/.wwww/.www.',laundry:'wwwww/wc.cc/w.cww/wcccw/wwwww',cookie:'.ooo./okooo/oooko/okooo/.ooo.',book:'..b../wwbww/wybyw/wwbww/bbbbb',yarn:'b...b/.bpb./ppppp/pwpwp/.ppp.',pencil:'..k../.owo./.oyo./.oyo./.ppp.',tomato:'.ggg./.rgr./rrwrr/rrrrr/.rrr.',daisy:'..w../.www./wwyww/.www./..w..',radio:'...k./..k../ccccc/ckcyc/ccccc',dog:'bbobb/bokob/bowob/.oko./.oro.',cat:'p...p/opopo/okoko/wopow/.ooo.',cheese:'...y./..yyy/.yyyy/yoyoy/yyoyy',egg:'..w../.www./wwyww/wyyyw/.www.',cloud:'..ww./.wwww/wwwww/.c.c./c.c..',cactus:'..g../g.g../ggg.g/..ggg/.ooo.',cherry:'..gg./.g.g./.g.g./rr.rr/rr.rr',
 crown:'y.y.y/yryry/yyyyy/.yyy./.....',piano:'k..../kk.../kkkk./kwkwk/k...k',gem:'.ccc./cwccc/.cdc./..c../.....',glass:'.www./.yyy./.www./..w../.www.',orchid:'p..pp/.ppp./ppyp./..g.p/.ggg.',vase:'.ddd./..w../.www./dwdwd/.ddd.',perfume:'.yyy./..y../.ppp./pwwwp/.ppp.',bow:'r...r/rr.rr/rryrr/.r.r./r...r',
 moon:'.yy../yy.../yy..w/yy.../.yyy.',eye:'...../.www./wckcw/.www./.....',octo:'.ppp./ppppp/pkwkp/ppppp/p.p.p',planet:'.ppp./.pppy/.yyy./yppp./.ppp.',alien:'.ggg./ggggg/gkgkg/.ggg./..g..',saucer:'..c../.ccc./ddddd/yyryy/.....',lava:'r.o.r/.ror./.brr./bbbrb/bbbbb',jelly:'.ppp./ppppp/ccccc/p.p.p/.p.p.',
 pie:'.w.w./...../.oyo./yoyoy/.bbb.',loaf:'...../.ooo./oyoyo/ooooo/.bbb.',flour:'.ooo./..b../.www./wwyww/wwwww',rack:'.w.w./.wcwc/.wcwc/bbbbb/.b.b.',honey:'..y../.bbb./.yyy./ywwwy/.yyy.',crate:'.rgro/rorgr/bbbbb/bbobb/bbbbb',mail:'...../rrrrr/wrwrw/wwrww/wwwww',pretzel:'.o.o./o.o.o/ooooo/.o.o./..o..'
};
export function collection(C,f){
  const {W,H,D,S,k,g}=C, wood=S.wood, dark=S.wood2, gold=0xe5ac43, ivory=0xfff4d7, a=S.acc;
  const B=C.box,T=C.cyl;
  function motif(x,y,z,w,h=w,depth=.04,parent=g){
    const colors={p:0xf083b0,g:0x61ad61,y:0xffdb53,r:0xe34739,b:0x77412a,k:0x332437,w:0xfffadf,c:0x53b6d8,o:0xea8d36,d:0x454975};
    const rows=glyphs[f.model].split('/');
    for(let r=0;r<5;r++)for(let n=0;n<5;){
      const v=rows[r][n];let end=n+1;while(end<5&&rows[r][end]===v)end++;
      if(colors[v])C.sharp((end-n)*w/5,h/5,depth,colors[v],x+((n+end)/2-2.5)*w/5,y+(4-r)*h/5,z,0,parent);
      n=end;
    }
  }
  const feet=(h,w=W,d=D)=>{for(const x of [-1,1])for(const z of [-1,1])B(.09,h,.09,dark,x*(w/2-.08),0,z*(d/2-.08));};
  const disc=(x,y,z,r,c)=>{const obj=T(r,r,.07,c,x,y,z-.035);obj.rotation.x=Math.PI/2;};
  const framed=(x,y,z,w,h)=>{B(w,h,.08,dark,x,y,z);B(w-.08,h-.08,.08,ivory,x,y+.04,z+.018);motif(x,y+.09,z+.083,Math.min(w-.12,h-.18),h-.18);};
  const pie=(x,y,z,idx)=>{
    if(f.model==='loaf'){
      B(.30,.14,.29,0xc87533,x,y,z);
      for(const j of [-1,0,1])B(.044,.024,.21,0xffd17b,x+j*.085,y+.135,z,.23);
    } else if(f.model==='rack'){
      B(.31,.04,.26,dark,x,y,z);
      for(const j of [-1,0,1]){const o=T(.115,.115,.025,idx%2?ivory:a,x+j*.09,y+.125,z);o.rotation.z=-Math.PI/2;}
    } else if(f.model==='pie'||f.model==='pumpkin'){
      T(.16,.125,.09,0xad6133,x,y,z);T(.138,.15,.05,0xe8a44a,x,y+.09,z);
      for(const j of [-1,0,1])B(.018,.012,.19,0xffdc9a,x+j*.065,y+.135,z,.3);
    } else {
      T(.09,.115,.22,idx%2?a:ivory,x,y,z);T(.11,.11,.04,gold,x,y+.22,z);
    }
  };
  switch(f.form){
    case 'stand':
    case 'cart':{
      const cart=f.form==='cart',w=cart?1.45:W;
      feet(.22,w,.78);B(w-.12,.6,.70,wood,0,.19,0);B(w,.11,.82,dark,0,.79,0);
      framed(0,.21,.37,.66,.56);for(let i=-1;i<=1;i++)pie(i*.38,.9,0,i);
      if(cart){
        for(const j of [-1,1]){B(.08,1.05,.08,dark,j*.66,.9,-.27);disc(j*.61,.235,.43,.235,dark);disc(j*.61,.235,.49,.1,gold);}
        for(let i=-4;i<=4;i++){B(.2,.12,1.02,i%2?a:ivory,i*.2,1.94,0);B(.2,.15,.1,i%2?a:ivory,i*.2,1.80,.46);}
      }break;
    }
    case 'clock':
      B(W,.11,D,dark);B(.88,.71,.44,wood,0,.11,0);B(W,.09,D,a,0,.82,0);
      disc(-.17,.47,.238,.23,ivory);motif(.23,.30,.246,.34);
      {const arm=C.named('animHour');arm.position.set(-.17,.47,.287);C.sharp(.035,.17,.018,dark,0,0,0,0,arm);}break;
    case 'swing':{
      T(.14,.12,.09,gold,0,.81,0);T(.012,.012,.32,dark,0,.49,0);
      const m=C.named('animMobile');C.sharp(1.04,.04,.035,a,0,.52,0,0,m);
      for(const j of [-1,0,1]){C.sharp(.016,.19,.016,gold,j*.45,.35,0,0,m);motif(j*.45,.09,0,.29,.29,.06,m);}
      break;}
    case 'lamp':
      T(.19,.30,.16,dark);T(.045,.065,1.02,gold,0,.16,0);T(.31,.27,.08,a,0,1.12,0);
      B(.41,.47,.41,ivory,0,1.2,0);motif(0,1.26,.22,.36);T(.09,.32,.11,a,0,1.67,0);
      C.sph(.16,C.glow(),0,1.42,-.15,C.named('glowLight'));break;
    case 'toy':case 'tiny':
      T(.28,.26,.11,wood);T(.27,.28,.04,gold,0,.11,0);motif(0,.15,0,.43,H-.15,.13,C.named('animTile'));break;
    case 'trellis':
      B(W,.33,D,wood);for(let j=-2;j<=2;j++)B(.07,1.85,.075,dark,j*.32,.33,0);
      for(let j=0;j<4;j++)B(W,.07,.08,wood,0,.42+j*.54,-.04);
      for(const j of [-1,0,1])motif(j*.43,j===0?1.5:.81,.06,.46);
      for(let j=-3;j<=3;j++)C.sph(.135,0x639b53,j*.19,.42,.06);break;
    case 'bench':case 'pet':
      feet(.18);B(W,.25,D,wood,0,.16,0);B(W-.13,.12,D-.13,S.fab,0,.38,0);
      if(f.form==='bench'){B(W,.74,.11,wood,0,.44,-.38);motif(0,.55,-.306,.55);}
      else motif(0,.15,D/2,.28);
      for(const j of [-1,1])B(.16,.21,D,a,j*(W/2-.08),.32,0);break;
    case 'sign':framed(0,0,0,W,H);break;
    case 'table':case 'round':case 'spring':
      if(f.form==='table'){feet(.7);B(W,.1,D,wood,0,.7,0);B(.62,.45,.16,a,0,.25,.15);motif(0,.28,.24,.39);}
      else if(f.form==='round'){T(.32,.27,.44,wood);T(.36,.39,.22,S.fab,0,.38,0);motif(0,.04,.31,.3);}
      else {T(.68,.7,.15,dark);for(let j=0;j<4;j++)T(.43,.35,.068,j%2?gold:ivory,0,.15+j*.068,0);T(.68,.72,.11,a,0,.42,0);motif(0,.12,.49,.31);}
      break;
    case 'bath':
      B(W,.48,D,ivory);B(W-.17,.04,D-.17,0x79cfea,0,.47,0);framed(0,.49,-.59,.94,.61);
      for(const j of [-1,1])B(.14,.12,D,gold,j*.9,.48,0);break;
    case 'fountain':
      T(.65,.52,.3,wood);T(.58,.56,.05,0x7abcea,0,.3,0);T(.12,.23,.62,dark,0,.35,0);T(.42,.24,.09,gold,0,.93,0);motif(0,1.02,0,.48,.48,.17);break;
    case 'mailbox':
      T(.12,.12,.86,dark);T(.24,.3,.11,wood);B(W,.60,D,a,0,.86,0);B(.6,.07,.03,dark,0,1.32,.317);motif(0,.91,.318,.34);break;
    case 'record':
      if(f.model==='piano'){
        feet(.75);B(W,.33,.85,0x372633,0,.75,-.12);B(W,.1,.28,dark,0,.75,.39);
        for(let j=-8;j<=8;j++){B(.085,.055,.26,ivory,j*.09,.84,.39);if(j%3)B(.04,.05,.135,0x291e2a,j*.09+.046,.89,.34);}
        const lid=B(1.45,.09,.81,0x372633,0,1.37,-.12);lid.rotation.z=.53;B(.055,.67,.055,gold,.44,1,-.15);
      }else{
        B(W,.17,D,dark);for(const j of [-1,1]){B(.27,2,D,wood,j*.65,.15,0);for(const y of [.6,1.45])disc(j*.65,y,.5,.125,0x303337);}
        B(W,.1,D,gold,0,2.08,0);framed(0,1.1,-.25,.85,.89);B(1,.17,.65,wood,0,.74,0);T(.28,.28,.05,dark,0,.91,0);
      }break;
    case 'shelf':case 'cupboard':
      B(W,H,.09,dark,0,0,-.27);
      for(const j of [-1,1])B(.09,H,D,wood,j*(W/2-.045),0,0);
      for(let j=0;j<4;j++)B(W,.09,D,wood,0,j*(H-.09)/3,0);
      framed(0,H-.60,.17,.77,.51);
      if(f.form==='cupboard'){for(const j of [-1,1]){B(.55,1.13,.1,wood,j*.29,.1,.25);C.sph(.045,gold,j*.102,.75,.3);}}
      else if(C.readable&&f.model==='book')shelfBooks(C,C.readable,{w:W-.14,rows:[.61,.09],z:.05,h:.31,d:.24});
      else for(const y of [.09,.61])for(let i=-1;i<=1;i++)pie(i*.35,y,0,i);
      break;
  }
}
