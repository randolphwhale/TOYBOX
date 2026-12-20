import { hero } from './bakery.js';
import { carve,tools } from './carvings.js';
const ivory=0xfff4db,brass=0xe4a23f,ink=0x382337,water=0x6bcddd,
  iceBlue=0x99dfe7,toastWood=0xb25d38,red=0xcb4f41,pine=0x39865c,leaf=0x80b65b,both=[-1,1],pi=Math.PI;

export function collection(C,f){
  if(hero(C,f))return;
  const {W,H,D,S}=C,{wood,wood2:dark,acc:a,fab}=S;
  const {B,E,T,ring,beam,foot,cup,cone,cut}=tools(C);
  const m=f.model,sculpt=(...args)=>carve(C,m,...args);
  const legs=(w=W,h=.22,d=D,wid=.094)=>{
    for(const i of both)for(const j of both)B(i*(w/2-.08),h/2,j*(d/2-.08),wid,h,wid,dark);
  };
  const disk=(x,y,z,r,t,c)=>T(x,y,z,2*r,t,2*r,c,0,0,pi/2);
  const pillar=(x,y,z,h,w=.072,c=dark)=>T(x,y+h/2,z,w,h,w,c);
  const bloom=(x,y,z,s)=>carve(C,'daisy',x,y,z,s,s*1.4,s*.58);

  if(f.form==='toy'||f.form==='tiny'){
    // A moving turntable needs clearance at every angle.
    const music=f.form==='toy';
    foot(0,.053,0,W*.93,.106,D*.93,wood);
    T(0,.1,0,W*.85,.045,D*.85,a);
    T(0,.135,0,W*.78,.035,D*.78,brass);
    if(music){
      disk(.227,.067,0,.038,.021,dark).rotation.y=pi/2;
      beam([.22,.072,0],[.278,.072,0],.027,brass);E(.27,.098,0,.037,.061,.048,dark);
      sculpt(0,.143,0,.478,H-.143,.29,C.named('animTile'));
    }else sculpt(0,.143,0,.54,H-.143,.36);
    return;
  }

  switch(f.form){
    case 'trellis':{
      if(m==='drop'){
        // Copper rain chain with a spillway at its base.
        for(const i of both)B(i*.58,1.16,-.12,.095,2.04,.094,dark);
        B(0,2.11,-.12,W,.14,.18,wood);E(0,.22,0,1.39,.44,.47,wood);
        cup(0,.39,0,1.29,.27,.46,a);T(0,.53,0,1.13,.03,.4,water);
        B(0,2.11,.045,.12,.09,.38,brass);
        for(let i=0;i<5;i++){
          ring(0,1.91-i*.242,.133,.19,.31,.71,brass,0,i%2*.79);
          if(i%2===0)cup(0,1.86-i*.242,.115,.3,.12,.2,a);
        }
        sculpt(0,.53,.13,.27,.33,.18);bloom(.44,.33,.08,.3);bloom(-.43,.32,.04,.38);break;
      }
      if(m==='sprout'){
        // Glass-fronted drawers for the seed library.
        legs(1.14,.35,D);
        B(0,.84,-.06,1.14,1.12,.31,wood);
        for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
          B(.36*i,.85+j*.347,.14,.31,.28,.128,i%2?a:pine);
          B(.36*i,.87+j*.347,.204,.19,.087,.023,ivory);
          E(.36*i,.793+j*.347,.206,.098,.075,.065,brass);
        }
        B(0,1.47,0,W,.13,D,dark);
        sculpt(0,1.535,0,.84,.645,.42);break;
      }
      const peak=m==='rabbit'||m==='tulip';
      const high=m==='flowers'||m==='bug',postH=peak?1.48:high?1.81:1.2;
      B(0,.196,0,W-.14,.39,D-.12,wood);B(0,.36,0,W,.11,D,dark);
      for(const i of both){
        B(i*.56,postH/2+.12,-.135,.12,postH,.11,dark);
        if(peak)beam([i*.68,1.53,-.144],[0,2.12,-.144],.123,wood);
      }
      if(!peak)B(0,.1+postH,-.13,W,.093,.13,wood);
      for(const i of both)beam([i*.53,.38,-.13],[-i*.53,postH,-.13],.073,wood);
      for(let i=-2;i<=2;i++)E(.24*i,.47,.043,.35,.36,.28,i%2?pine:leaf);
      if(m==='lily'||m==='duck'){
        T(0,.61,.043,1.17,.09,.34,water);sculpt(0,.65,.052,1.27,1.34,.31);
      }else{
        sculpt(0,peak?.65:.88,.047,peak?.92:1.11,peak?1.18:1.3,.29);
        for(const i of both)bloom(i*.47,.46,.1,.38);
      }
      break;
    }
    case 'lamp':{
      // An exposed frosted diffuser reads clearly with the switch off.
      const tall=['drop','rabbit','corn','vase','perfume','orchid','gem'].includes(m);
      const bow=['flowers','tulip','sprout','leaf','lily','orchid'].includes(m);
      const height=tall?.89:.72;
      foot(0,.083,0,.62,.166,.62,wood);T(0,.172,0,.45,.056,.45,a);
      if(bow){
        for(const i of both){
          beam([0,.141,0],[.2*i,.72,0],.065,dark);
          E(.17*i,.46,0,.32,.13,.24,leaf,.58*i);
        }
      }else pillar(0,.16,0,.65,.106,dark);
      const glowY=H-height-.097;
      T(0,glowY-.14,0,.34,.054,.34,brass);
      pillar(0,.661,0,glowY-.691,.112,wood);
      T(0,glowY-.016,0,.32,.228,.32,ivory);
      T(0,glowY+.1,0,.51,.063,.51,a);
      const lit=tools(C,C.named('glowLight'));
      lit.T(0,glowY-.016,0,.346,.23,.346,C.glow());
      const width=tall?.53:.626;
      sculpt(0,glowY+.093,0,width,height,.59);
      break;
    }
    case 'bench':{
      if(m==='parasol'){
        // Rope hammock. The flat centre keeps seated actors over the sling.
        for(const i of both){
          B(i*.87,.069,0,.25,.138,.88,dark);
          beam([i*.83,.09,0],[i*.94,1.126,0],.115,wood);
          for(const j of both)beam([i*.96,1.07,0],[i*.56,.45,j*.37],.055,brass);
          E(.932*i,1.11,0,.135,.139,.135,brass);
        }
        for(let i=-2;i<=2;i++)B(0,.44,i*.16,1.2,.13,.16,i%2?ivory:a);
        for(const i of both)B(.58*i,.569,0,.39,.14,.77,a,i*.7);
        break;
      }
      const soft=['lemon','melon','ice'].includes(m);
      legs(1.88,.28,.8);
      B(0,.299,0,W,.138,D,dark);C.cushion(1.84,.16,.778,fab,0,.35,0);
      for(const i of both){
        if(soft)E(i*.875,.526,0,.25,.33,.86,wood);
        else B(i*.935,.472,0,.13,.39,.875,wood);
        B(i*.73,.575,-.38,.085,.54,.132,dark);
      }
      if(m==='boat'){
        cut([[-.97,1.074],[.98,1.074],[.65,.46],[-.65,.46]],.11,a,-.37);
        for(let i=-1;i<=1;i++){
          disk(i*.46,.79,-.303,.146,.07,brass);disk(i*.46,.79,-.268,.097,.053,ink);
        }
      }else if(soft){
        B(0,.552,-.36,1.61,.19,.18,wood);
        for(const i of both)sculpt(i*.397,.49,-.296,.76,.69,.26);
      }else{
        for(const i of both){
          B(i*.598,.68,-.36,.55,.162,.148,wood);B(i*.598,.93,-.36,.55,.162,.148,wood);
        }
        sculpt(0,.49,-.314,.89,.69,.25);
      }
      break;
    }
    case 'stand':case 'cart':{
      const cart=f.form==='cart',w=cart?1.48:W,base=cart?.76:.68;
      if(cart){
        for(const i of both){
          disk(i*.593,.24,.345,.24,.127,dark);
          disk(i*.593,.24,.426,.183,.061,wood);
          disk(i*.593,.24,.467,.084,.07,brass);
          B(.5*i,.187,-.305,.084,.374,.099,dark);
        }
      }else legs(w,.28,.81);
      const press=m==='apple'&&!cart,pantry=['crate','mail','tomato','pot','cheese'].includes(m);
      if(!cart&&!press&&!pantry){
        for(const i of both)B(i*.51,base/2,0,.121,base,.7,wood);
        B(0,.198,0,1.14,.11,.69,wood);B(0,base-.074,-.24,1.14,.15,.19,a);
        for(let i=-1;i<=1;i++)T(i*.27,.377,.054,.21,.26,.24,i%2?ivory:a);
      }else{
        B(0,(base+.19)/2,-.083,w-.12,base-.19,.547,wood);
        for(const i of both){
          B(i*w*.214,base-.155,.218,.48,.224,.116,a);
          E(i*w*.214,base-.145,.281,.107,.092,.093,brass);
        }
        B(0,.244,.113,w-.098,.092,.315,dark);
      }
      B(0,base-.004,0,w,.117,.802,dark);
      const y=base+.054;
      if(press){
        for(const i of both)B(.27*i,.68,0,.118,.813,.13,brass);
        T(0,.619,.207,.52,.478,.35,toastWood);
        B(0,1.043,0,.91,.08,.228,wood);T(0,.966,0,.07,.25,.078,ink);
        B(0,1.122,0,.65,.07,.09,brass);T(0,.861,0,.55,.102,.48,dark);
        for(const i of both)sculpt(.459*i,.736,.092,.277,.297,.29);
      }else if(!cart){
        if(pantry){
          sculpt(-.183,y,0,.8,H-y,.671);
          pillar(.42,y,0,.29,.226,ivory);T(.42,y+.298,0,.239,.067,.243,brass);
        }else{
          if(m==='nut'){
            for(const i of both){
              cup(i*.273,.779,.011,.531,.524,.555,toastWood);
              T(i*.273,.972,.011,.548,.076,.57,brass);
              sculpt(i*.273,.967,.011,.339,.193,.334);
            }
          }else if(m==='corn'||m==='mushroom'){
            for(const i of [-1,0,1])sculpt(i*.349,y,.038,i?.328:.416,i?.332:H-y,.424);
          }else if(m==='leaf'){
            for(const i of both)sculpt(i*.274,y,.037,.57,H-y,.318);
          }else sculpt(0,y,.034,.798,H-y,.557);
        }
      }else{
        const peak=['beacon','boat','mail','flour'].includes(m);
        const sun=['sun','parasol','honey','pie'].includes(m);
        // High awnings, open beach parasols, peaked postal stalls, striped
        // fabric with scalloped valances and low refrigerated carts.
        if(sun){
          pillar(-.12,y,-.35,1.118,.095);
          cone(-.09,1.85,-.043,1.62,.45,.95,a);
          for(let i=-2;i<=2;i++)E(-.087+.286*i,1.632,.296-.041*i*i,.31,.177,.251,i%2?ivory:a);
        }else if(m==='loaf'){
          // Sloping open bread trolley with a raised second tray.
          B(0,.942,-.246,1.467,.204,.411,wood);
          for(const i of both){
            B(i*.69,1.327,-.341,.092,1.225,.088,dark);
            sculpt(i*.308,1.047,-.237,.54,.298,.423);
          }
          B(0,1.66,-.347,1.644,.332,.095,a);
          sculpt(0,1.41,-.228,.889,.45,.21);
          for(let j=-1;j<=1;j++)sculpt(j*.42,y,.185,.44,.241,.434);
          B(0,.85,.397,1.489,.126,.11,wood);
        }else if(m==='ice'){
          B(0,.884,0,1.56,.131,.88,iceBlue);
          for(let i=-1;i<=1;i++){
            T(i*.39,1.067,.04,.32,.259,.32,ivory);
            E(i*.39,1.22,.04,.322,.27,.32,[leaf,red,brass][i+1]);
          }
          B(.56,1.254,-.311,.084,1.07,.083,brass);
          sculpt(.52,1.39,-.19,.671,.69,.6);
        }else{
          const post=peak?.93:1.088;
          for(const i of both)pillar(i*.66,y,-.304,post,.081);
          if(peak){
            for(const i of both)B(i*.415,1.86,0,.926,.11,1.03,i===1?a:wood,-i*.36);
            B(0,1.57,-.309,1.62,.133,.15,dark);
          }else{
            for(let i=-4;i<=4;i++){
              B(i*.2,1.931,.013,.197,.133,1.01,i%2?a:ivory,0,0,.159);
              if(i%2===0)E(i*.196,1.796,.441,.214,.221,.131,a);
            }
          }
        }
        if(m!=='ice'&&m!=='loaf'){
          if(['lemon','melon','crate','pie'].includes(m)){
            for(const i of both)sculpt(i*.345,y,.015,.673,.52,.674);
            B(0,.885,.352,1.36,.14,.074,wood);
          }else {
            const tall=['beacon','flour','honey'].includes(m);
            sculpt(0,y,.079,tall?.715:1.076,peak?.724:sun?.716:.838,.658);
            if(tall)for(const i of both){
              T(.47*i,y+.116,.08,.155,.232,.163,ivory);
              T(.47*i,y+.244,.08,.176,.047,.18,brass);
            }
          }
        }
      }
      break;
    }
    case 'sign':{
      // Open-backed wall hangings keep a strong profile even in silhouette.
      const rail=m==='leaf'||m==='corn';
      B(0,.847,-.058,rail?W:.492,.093,.107,wood);
      for(const i of both)beam([i*.14,.851,-.059],[i*.44,.432,-.057],.045,brass);
      if(rail){
        for(const i of both)for(let j=-1;j<=1;j++)
          B(.432*i+j*.082,.412,-.031,.109,.742-.081*j,.093,j%2?a:ivory,-i*.069);
      }
      sculpt(0,0,.02,rail?.809:['nut','acorn','apple'].includes(m)?.934:W,.771,.2);break;
    }
    case 'clock':{
      foot(0,.061,0,W,.122,D,wood);B(0,.114,0,W,.056,D,dark);
      const centred=['tree','house','gift','crown','vase'].includes(m);
      const dx=centred?0:-.181,dy=centred?.346:.408,r=centred?.202:.266;
      if(centred)sculpt(0,.132,-.078,.906,H-.132,.366);
      else sculpt(.152,.111,-.054,.658,H-.111,.42);
      disk(dx,dy,.081,r+.043,.251,a);
      disk(dx,dy,.183,r,.083,ivory);
      for(let j=0;j<12;j++){
        const b=pi*j/6;
        B(dx+r*.838*Math.sin(b),dy+r*.838*Math.cos(b),.227,.019,j%3?.026:.048,.015,dark,-b);
      }
      for(const [name,l,c,depth] of [['animHour',.57,ink,.237],['animMinute',.78,red,.249]]){
        const pivot=C.named(name);pivot.position.set(dx,dy,depth);
        tools(C,pivot).B(0,l*r*.5,0,.021,l*r,.015,c);
      }
      E(dx,dy,.25,.041,.041,.034,brass);break;
    }
    case 'swing':{
      T(0,.859,0,.261,.082,.26,wood);pillar(0,.672,0,.16,.029);
      const mobile=C.named('animMobile'),u=tools(C,mobile);
      if(['planet','lava','jelly','flake','gift'].includes(m)){
        u.ring(0,.704,0,1,.932,.311,a,0,0,pi/2);
        for(const i of both)u.beam([0,.687,0],[.412*i,.704,0],.051,a);
        sculpt(0,.043,0,.782,.652,.728,mobile);
        for(let i=0;i<5;i++){
          const x=.53*Math.sin(2*i*pi/5),z=.53*Math.cos(2*i*pi/5);
          u.T(x,.559,z,.018,.361,.018,dark);u.gem(x,.369,z,.148,.196,.157,brass);
        }
      }else{
        u.B(0,.715,0,1.01,.067,.062,wood,.09);
        for(let i=-1;i<=1;i++){
          const low=i===0;
          const top=.714+.038*i,bot=low?.358:.43+.085*i;
          u.T(i*.426,(top+bot)/2,0,.024,top-bot,.024,brass);
          sculpt(i*.426,low?0:.19+.085*i,0,low?.389:.341,low?.433:.323,.243,mobile);
        }
      }
      break;
    }
    case 'table':case 'round':{
      const table=f.form==='table',height=table?.706:.468;
      if(['radio','laundry','book','pencil'].includes(m)){
        for(const i of both)B(.288*i,.067,0,.15,.134,.684,dark);
        B(0,.086,0,table?.903:.699,.097,.482,wood);
      }else if(['cherry','pot','yarn','cat'].includes(m)){
        for(const i of both)for(const j of both)E(.228*i,.086,.202*j,.278,.172,.227,dark);
        T(0,.113,0,table?.841:.697,.061,.677,wood);
      }else T(0,.058,0,table?.793:.688,.116,.699,dark);
      const stand=['book','pot','egg','cloud','cookie','radio','laundry'].includes(m);
      if(stand)for(const i of both)beam([.25*i,.049,-.179],[.318*i,height,-.179],.07,wood);
      else pillar(0,.1,-.164,height-.09,.16,brass);
      sculpt(0,.095,.023,table?.91:.703,height-.077,.62);
      if(table){
        B(0,.712,0,.96,.082,.77,a);C.box(W,.092,D,wood,0,H-.092,0);
        if(m==='pencil'){
          B(0,.606,.19,.664,.179,.328,wood);E(0,.591,.353,.173,.087,.106,brass);
        }
        if(m==='book'||m==='pencil'||m==='radio')
          for(const i of both)B(.478*i,.489,0,.081,.449,.714,dark);
      }else{
        T(0,.487,0,.768,.072,.769,wood);
        if(m==='cherry'||m==='yarn'||m==='daisy'){
          for(let i=0;i<6;i++)E(.227*Math.cos(i*pi/3),.558,.227*Math.sin(i*pi/3),.337,.222,.341,fab);
          E(0,.596,0,.544,.208,.547,a);
        }else if(m==='tomato'||m==='pot'||m==='cheese')C.cushion(.79,.196,.789,fab,0,.503,0);
        else E(0,.588,0,.798,.224,.798,fab);
      }break;
    }
    case 'spring':{
      // Leave the launch plate exposed at centre. The trim carries the
      // silhouette even when the pad is viewed from above.
      const plate=C.named('animJump');
      const u=tools(C,plate),wide=m==='moon'||m==='saucer';
      if(m==='eye'||m==='alien'){
        E(0,.114,0,1.37,.214,.946,wood);
        for(let i=-2;i<=2;i++)beam([i*.21,.125,-.299],[i*.311,.313,-.666+.041*i*i],.058,brass);
      }else if(m==='octo'||m==='jelly'){
        T(0,.065,0,.887,.13,.883,dark);
        for(let i=0;i<8;i++){
          const x=.508*Math.sin(i*pi/4),z=.508*Math.cos(i*pi/4);
          E(x,m==='octo'?.123:.219,z,.41,m==='octo'?.245:.438,.41,i%2?wood:a);
        }
      }else if(m==='lava'){
        cup(0,.075,0,1.28,.151,1.263,ink);
        for(let i=0;i<7;i++){
          const x=.577*Math.sin(i*2*pi/7),z=.577*Math.cos(i*2*pi/7);
          E(x,.179,z,.284,.358,.283,i%2?red:brass);
        }
      }else if(m==='planet'){
        ring(0,.107,0,1.425,1.418,.658,a,0,0,pi/2);
        T(0,.081,0,.787,.162,.789,wood);
        for(const i of both)u.E(i*.562,.352,.117,.269,.269,.272,brass);
      }else{
        for(const i of both)for(const j of both)
          beam([i*.219,.319,.239*j],[i*.463,.052,.463*j],.119,wood);
      }
      for(let j=0;j<4;j++)T(0,.149+j*.059,0,.715,.047,.719,j%2?brass:dark);
      const size=wide?1.38:1.062;
      u.T(0,.368,0,size,.088,size,a);u.T(0,.41,0,size-.143,.068,size-.143,fab);
      const badge=C.k.group();badge.rotation.x=-pi/2;badge.position.set(0,.479,.42);
      plate.add(badge);sculpt(0,0,0,.886,.84,.1,badge);break;
    }
    case 'bath':{
      const round=['gem','perfume','vase','glass'].includes(m);
      if(round){
        E(0,.321,.02,W,.57,D-.05,ivory);T(0,.478,.028,W-.24,.095,D-.29,wood);
        T(0,.588,.043,W-.534,.033,D-.441,water);
        T(0,.563,.043,W-.445,.051,D-.399,brass);
        B(0,.581,-.433,1.25,.09,.29,wood);
      }else{
        legs(W-.24,.21,D-.24,.137);
        C.box(W,.443,D-.1,ivory,0,.118,.047);
        C.box(W-.21,.05,D-.34,water,0,.549,.062);
        for(const i of both)B(.889*i,.55,.047,.171,.191,D-.095,a);
      }
      if(m==='bow'||m==='orchid'){
        for(const i of both)sculpt(.49*i,.531,-.468,.816,.569,.363);
      }else sculpt(0,round?.614:.543,-.465,1.025,round?.486:.557,.37);
      for(const i of both)T(.651*i,.588,-.323,.112,.12,.112,brass);
      break;
    }
    case 'fountain':{
      cup(0,.16,0,W,.32,D,wood);T(0,.337,0,1.177,.064,1.176,water);
      foot(0,.531,0,.493,.382,.489,brass);
      const upper=['moon','jelly','saucer','eye'].includes(m);
      const level=upper?.731:.563;
      if(upper)T(0,.704,0,.781,.09,.781,a);
      sculpt(0,level,0,upper?1.149:.89,H-level,.877);
      for(const i of both)for(const j of both){
        const start=[.18*i,level,.185*j],mid=[.328*i,level+.08,.322*j],end=[.41*i,.36,.414*j];
        beam(start,mid,.062,iceBlue);beam(mid,end,.062,water);
        E(.413*i,.366,.423*j,.124,.091,.125,iceBlue);
      }
      break;
    }
    case 'mailbox':{
      foot(0,.083,0,.52,.166,.51,wood);pillar(0,.11,0,.731,.165,dark);
      T(0,.577,0,.262,.188,.26,brass);
      if(m==='mail'){
        B(0,.957,0,.64,.599,.6,a);
        for(const i of both)B(.183*i,1.315,0,.407,.09,.613,wood,-i*.399);
        B(0,1.102,.298,.421,.063,.023,ink);
        sculpt(0,.711,.291,.48,.297,.047);
        pillar(-.359,.71,-.07,.567,.038,brass);
        B(-.358,1.201,.038,.052,.149,.245,red);
      }else{
        B(0,.786,0,.749,.292,D-.039,a);B(0,.8,.283,.538,.059,.051,ink);
        if(m==='honey'){
          foot(0,.941,0,W,.14,D,ivory);
          sculpt(0,1.008,0,.596,H-1.008,.531);
          for(const i of both)E(i*.358,.97,0,.061,.27,.083,brass);
        }else if(m==='flour'){
          sculpt(0,.913,0,.511,H-.913,.584);
          sculpt(.263,.911,.007,.241,.328,.36);
        }else sculpt(0,.901,0,.769,H-.901,.47);
      }
      break;
    }
    case 'record':{
      // Vinyl turntable under a carved bandstand. No clipping of the record
      // arm or centre spindle into the backboard.
      legs(1.4,.3,.94);
      B(0,.477,-.038,1.43,.684,.836,wood);
      for(const i of both){
        B(.451*i,.47,.372,.461,.511,.107,dark);
        disk(.451*i,.469,.421,.201,.051,brass);disk(.451*i,.469,.46,.169,.049,ink);
        disk(.451*i,.469,.496,.069,.027,brass);
      }
      B(0,.831,0,W,.14,D,dark);T(-.102,.931,.004,.853,.071,.849,brass);
      T(-.102,.981,.004,.804,.039,.804,ink);T(-.102,1.01,.004,.276,.021,.274,a);
      beam([.512,1.008,-.28],[.184,1.038,.026],.058,brass);
      for(const i of both){
        const x=.587*i;
        pillar(x,.893,-.399,1.166,.089);
        E(x,2.054,-.393,.169,.236,.172,brass);
      }
      B(0,1.223,-.472,1.284,.112,.122,dark);
      if(m==='bow'||m==='orchid'){
        B(0,2.043,-.302,1.542,.136,.421,a);
        for(const i of both)sculpt(.335*i,1.197,-.291,.62,.838,.422);
      }else{
        B(0,1.098,-.283,1.293,.172,.509,wood);
        B(0,1.195,-.251,1.373,.05,.532,brass);
        sculpt(0,1.19,-.299,1.214,H-1.19,.49);
      }
      break;
    }
    case 'shelf':case 'cupboard':{
      const enclosed=f.form==='cupboard';
      const post=['radio','egg','cat','book','cheese','laundry','cherry','mail'].includes(m);
      // Every shelf has a flat, completely unobstructed top at the declared
      // placement height. Cut-out supports go underneath that surface.
      const lowCup=['cat','dog','cloud','cheese','pot','egg','tomato'].includes(m);
      const base=enclosed?(lowCup?.765:.996):.739;
      if(enclosed){
        if(m==='radio'||m==='pencil'||m==='book'||m==='laundry'){
          legs(1.141,.294,.63);
          for(let j=0;j<3;j++){
            B(0,.323+j*.219,-.033,1.204,.219,.546,wood);
            B(0,.323+j*.219,.239,1.129,.165,.068,j%2?a:dark);
            for(const i of both)E(i*.302,.323+j*.219,.283,.11,.092,.079,brass);
          }
        }else if(lowCup){
          for(const i of both)B(i*.557,.318,-.037,.125,.636,.546,dark);
          B(0,.085,0,1.217,.17,.61,wood);B(0,.377,-.172,1.134,.431,.204,a);
          for(const i of both){
            B(i*.242,.373,.002,.445,.362,.279,wood);
            B(i*.242,.362,.159,.335,.234,.063,dark);
            E(i*.242,.394,.203,.157,.077,.069,brass);
          }
        }else{
          B(0,.457,-.11,W-.1,.914,.431,wood);
          for(const i of both){
            B(.301*i,.446,.151,.577,.791,.17,wood);
            B(.301*i,.443,.233,.459,.622,.047,a);
            E(.091*i,.519,.273,.099,.107,.102,brass);
          }
        }
      }else{
        for(const i of both)B(i*.568,.318,0,.112,.636,.56,wood);
        B(0,.073,0,W-.08,.146,D,dark);
        if(m==='mail'){
          for(const i of [-1,0,1]){
            B(.336*i,.329,-.051,.283,.365,.26,a);
            B(.336*i,.469,.036,.212,.218,.21,ivory);
            for(const j of both)B(.144*j+.336*i,.35,0,.035,.543,.52,dark);
          }
        }else if(['pie','loaf','crate','honey'].includes(m)){
          for(const i of both)sculpt(i*.265,.142,0,.484,.41,.5);
        }else{
          for(let i=-2;i<=2;i++)B(i*.166,.35,0,.131,.432,.44,i%2?ivory:a,-.12);
        }
      }
      B(0,base-.092,0,W,.153,D,dark);
      if(post){
        for(const i of both)B(i*.552,(H+base)/2,-.19,.125,H-base,.15,wood);
      }else{
        for(const i of both)beam([.317*i,base,-.199],[.558*i,H-.054,-.193],.084,dark);
      }
      if(m==='mail'){
        B(0,.91,-.11,1.15,.136,.379,wood);
        for(const i of both)sculpt(.264*i,.926,.052,.527,.503,.264);
        B(0,1.42,-.094,1.22,.092,.45,dark);
      }else sculpt(0,base-.022,.024,post?1.029:1.181,H-base-.051,.582);
      B(0,H-.048,0,W,.096,D,wood);
      break;
    }
    default:throw Error('No collection structure for '+f.id);
  }
}
