// Costume details move with the model's sockets. All attachments use the
// tracked look builder so their geometry is reclaimed on a wardrobe change.
const tau=Math.PI*2;
const sides=[-1,1];
const cap=(x)=>Math.max(0,Math.min(1,x));
export const townLooks={
  stomp_kaijuling:{
    colors:{shirt:0x69d250,hat:0x69d250,hatDark:0x286c4a,shorts:0x286c4a,boot:0x26614e,scarf:0xee8558,mitten:0x99eb6e,pom:0x9652cb,badge:0xffdd58},
    hat(B,g,L){
      B.hemi(.413,L.hat,g,0,0,0);B.tor(.391,.047,L.hatDark,g,0,.035,0);
      B.sph(.195,L.hat,g,0,.113,.33,1.45,.62,1.04);
      for(const s of sides){
        B.sph(.105,0xffffff,g,s*.168,.256,.248);
        B.sph(.049,0x2b1547,g,s*.168,.27,.332);
        B.sph(.028,L.hatDark,g,s*.091,.165,.49);
        B.cone(.045,.12,0xfffdd2,g,s*.173,.015,.406).rotation.x=Math.PI;
        B.cone(.086,.23,0xffecaa,g,s*.303,.31,-.07).rotation.z=-s*.6;
      }
      for(let n=0;n<3;n++)B.cone(.105,.23,L.pom,g,0,.46-n*n*.06,-n*.194,5).rotation.x=-n*.55;
    },
    back(B,g,L){
      const tail=B.group(g,0,-.45,.06);tail.name='townTail';
      for(let n=0;n<6;n++){
        const size=.18-n*.022;
        B.sph(size,L.hat,tail,0,.016*n*n,-.16*n,1,.94,1.4);
        B.cone(size*.57,size*1.27,L.pom,tail,0,.016*n*n+size,-.16*n,5);
      }
    }
  },
  stomp_pocket:{
    colors:{shirt:0xf96094,hat:0xf96094,hatDark:0xb92462,shorts:0x622250,boot:0x622250,scarf:0xffcf3e,mitten:0xffce54,pom:0xffce54,badge:0xffce54},
    hat(B,g,L){
      B.hemi(.41,L.hat,g,0,0,0);B.tor(.382,.05,L.hatDark,g,0,.025,0);
      for(const s of sides){
        const ear=B.group(g,s*.286,.295,-.04);ear.name='pocketEar'+s;
        B.sph(.2,L.hatDark,ear,0,0,0,1,1,.44);
        B.sph(.158,0xffc3b0,ear,0,0,.049,1,1,.38);
      }
      B.sph(.09,L.pom,g,0,.11,.388);
    },
    back(B,g,L){
      B.box(.445,.36,.133,L.hatDark,g,0,-.2,-.068);
      B.box(.455,.148,.153,L.hat,g,0,-.104,-.092);
      B.sph(.048,L.pom,g,0,-.172,-.191);
      for(let j=0;j<5;j++)B.box(.04,.016,.015,0xffdf97,g,j*.076-.15,-.326,-.138);
    }
  }
};
export function suitDetail(B,m,id){
  const root=m.root,back=m.sockets.back;
  switch(id){
    case 'stomp_kaijuling':{
      for(const foot of m.boots)for(const s of [-1,0,1])B.cone(.041,.1,0xffecaa,foot,s*.082,-.05,.22).rotation.x=1.4;
      return (p,d,t)=>{const tail=m._suitObjs.townTail;if(tail)tail.rotation.set(.12*Math.sin(t*6),.45*Math.sin(t*5)+.6*(d.spin>0),0);};
    }
    case 'stomp_pocket':return(p,d,t)=>{for(const s of sides){const ear=m._suitObjs['pocketEar'+s];if(ear)ear.rotation.z=s*(d.pin?.8:.11*Math.sin(t*5));}};
    case 'realm_mage':{
      const disc=B.group(root,0,.035,0);
      B.tor(.54,.024,B.glow(0xfbce54),disc,0,0,0);B.tor(.43,.012,B.glow(0xa180f0),disc,0,0,0);
      for(let j=0;j<6;j++){const a=j*tau/6;B.box(.084,.03,.084,B.glow(0xffeda9),disc,.54*Math.cos(a),0,.54*Math.sin(a)).rotation.y=.78-a;}
      return(p,d,t)=>{disc.visible=!!d.hovering;disc.rotation.y=t*2;disc.scale.setScalar(.5+(d.rune??1)*.5);};
    }
    case 'realm_knight':{
      const shield=B.group(m.mittens[0],0,0,.14);
      B.cyl(.34,.34,.065,0x898eae,shield,0,0,0,8).rotation.x=Math.PI/2;
      B.cyl(.295,.295,.069,0x4d2d88,shield,0,0,0,8).rotation.x=Math.PI/2;
      B.box(.38,.046,.04,0xf2c14e,shield,0,0,.05);B.box(.046,.38,.04,0xf2c14e,shield,0,0,.05);
      const boss=B.sph(.078,B.glow(0xffed82),shield,0,0,.073);
      return(p,d,t)=>{const on=d.guarding||d.charge>0;shield.rotation.x=on?1.55:.48;shield.scale.setScalar(on?1.27:.75);boss.scale.setScalar(d.counter>0?1.4+Math.sin(14*t)*.18:.74);};
    }
    case 'gulch_steamjack':{
      const dial=B.group(back,0,-.172,-.296);
      B.sph(.13,0xffefc4,dial,0,0,0,1,1,.29);B.tor(.13,.021,0x614842,dial,0,0,0).rotation.x=0;
      const hub=B.group(dial,0,0,-.043);B.box(.019,.108,.018,0xc73b1d,hub,0,.049,0);
      const jets=sides.map(s=>B.sph(.067,0xe7fcff,back,s*.1,.3,-.12));
      return(p,d,t)=>{hub.rotation.z=-1.9+3.8*(d.psi??.4);jets.forEach((j,k)=>{j.visible=!!d.venting;j.position.y=.3+((t*1.45+k*.17)%.24);j.scale.setScalar(.7+Math.sin(t*26+k)*.22);});};
    }
    case 'gulch_marshal':{
      const rope=B.group(m.mittens[1],0,-.095,0);
      B.tor(.158,.017,0xffe0a2,rope,0,0,0);
      for(let k=0;k<3;k++){const a=k*tau/3;B.sph(.049,0x5f433a,rope,.158*Math.cos(a),0,.158*Math.sin(a));}
      return(p,d,t)=>{if(m.hatObj)m.hatObj.visible=!d.kept;rope.visible=!(d.cd>0);rope.rotation.set(.6,t*(3+(d.focus||0)*9),0);};
    }
    case 'gullwing':return(p,d,t)=>{for(const s of sides){const wing=m._suitObjs['seawing'+s];if(!wing)continue;
      wing.scale.x=p.state==='glide'?2.15:p.grounded?.8:1.55;
      wing.rotation.z=s*(p.grounded?-1.28:p.state==='airjump'?.86*Math.sin(t*25):.145*Math.sin(t*5));
    }};
    case 'gloom_lamplighter':{
      const lamp=B.group(back,.18,.342,-.14);
      B.cyl(.12,.13,.186,B.glow(0xffd864),lamp,0,0,0,6);
      B.cone(.17,.11,0x37304b,lamp,0,.137,0,6);B.cyl(.148,.115,.06,0x37304b,lamp,0,-.109,0,6);
      for(const s of sides)B.box(.025,.188,.028,0x37304b,lamp,.092*s,0,-.078);
      return(p,d,t)=>lamp.scale.setScalar(1+.52*(d.flame||0)+.046*Math.sin(t*15));
    }
    case 'gloom_ghost_sheet':{
      const wisps=sides.map(s=>B.sph(.079,B.glow(0xd7b2ff),root,s*.4,.38,0));
      return(p,d,t)=>{wisps.forEach((o,k)=>{const a=k*Math.PI+t*2;o.position.set(Math.cos(a)*.55,.67+Math.sin(a*3)*.17,Math.sin(a)*.55);o.scale.setScalar(d.ph>0?1.35:d.haunt||0);});};
    }
    case 'star_moonwalk':case 'volt_circuit':case 'pearl_diver':case 'volt_skater':{
      const jets=m.boots.map(b=>B.cone(.075,.28,B.glow(id==='volt_skater'?0xe8ff3a:0x75f8ff),b,0,0,-.22,8));
      return(p,d,t)=>{const charge=id==='star_moonwalk'?+!!d.braking:id==='pearl_diver'?+(d.jet>0):id==='volt_circuit'?+(d.dash>0):d.pump||0;
        for(const jet of jets){jet.visible=charge>.02;jet.rotation.x=-1.62;jet.scale.y=charge*(1.3+.3*Math.sin(30*t));jet.position.z=-.127-.14*jet.scale.y;}};
    }
    case 'star_comet':{
      const flame=sides.map(s=>B.cone(.103,.55,B.glow(s<0?0xff6c33:0xffde42),back,s*.103,-.18,-.18));
      return(p,d,t)=>{const hot=p.state==='rocket'?1.7:d.heat||0;
        flame.forEach((o,k)=>{o.rotation.x=-1.64;o.visible=hot>.05;o.scale.y=hot*(.9+.1*Math.sin(t*27+k));o.position.z=-.15-o.scale.y*.275;});};
    }
    case 'thornvine':case 'snowsmith':case 'nimbus':case 'echobell':{
      const buds=[];
      for(let k=0;k<3;k++)buds.push(B.sph(.065,B.glow(id==='thornvine'?0xff73b7:id==='echobell'?0xfeda70:0xe7faff),back,(k-1)*.163,-.175,-.275));
      return(p,d,t)=>{const energy=id==='nimbus'?(d.puffs??3)/3:id==='thornvine'?d.root||0:id==='snowsmith'?d.pack||0:d.resonance>0?1:cap(1-(d.pingT??1)/.72);
        buds.forEach((b,k)=>{b.scale.setScalar(.42+.79*cap(energy*3-k));b.position.y=-.17+.024*Math.sin(t*4+k);});};
    }
  }
}
export function modePose(T,p,m){
  const s=p.suit;if(!s||p.dead||p.mounted||p.state==='hurt')return;
  const d=s.data,sw=Math.sin(m.time*7);
  switch(s.id){
    case 'meadow_sproutling':if(d.bud>0){T.armLZ=-d.bud*1.7;T.armRZ=-T.armLZ;T.bodyY=.05*sw;T.headX=-.22*d.bud}break;
    case 'meadow_bumble':if(d.honeyLatch){T.armLX=T.armRX=-1.5;T.legLX=-.8;T.legRX=-.42}break;
    case 'fold_popup':if(d.plane>0){T.armLZ=-1.57;T.armRZ=1.57;T.torsoX=.7;T.headX=-.42}break;
    case 'fern_raptor_hide':if(d.skidLeap>0&&p.grounded){T.torsoX=.5;T.armLX=T.armRX=.9;T.legLX=-1.08;T.bodyY=-.12}break;
    case 'fern_frond_glider':if(!p.grounded&&d.swooped&&p.vel.y>1){T.armLX=T.armRX=-2.7;T.torsoX=-.25;T.legRX=.86}break;
    case 'crumb_jelly':if(d.squash>0){T.bodyY=-.18*d.squash;T.torsoX=.39*d.squash;T.armLZ=-.65*d.squash;T.armRZ=-T.armLZ}break;
    case 'crumb_hot_sauce':if(d.pepper>.5&&p.grounded){T.torsoX=.45*d.pepper;T.armLZ=-.25;T.armRZ=.25}break;
    case 'fold_crane':if(d.brake){T.armLZ=-1.32+.24*sw;T.armRZ=-T.armLZ;T.legLX=T.legRX=-.82}break;
    case 'sunmirror':if(d.glint>.15){T.armRX=-1.38*d.glint;T.headX=-.24*d.glint}break;
    case 'dunecaller':if(d.sandWind&&p.state==='longjump'){T.armRX=-2.36;T.armLX=.84;T.torsoZ=.21}break;
    case 'cloud_galecape':if(!p.grounded&&d.turnSum){T.torsoZ=Math.sin(d.turnSum)*.19;T.armLZ=-1.24;T.armRZ=1.24}break;
    case 'cloud_stormcaller':if(d.staticCharge>0){T.armLX=T.armRX=-.84;T.legLX=T.legRX=-.59}break;
    case 'champ_goalkeeper':
      if(p.state==='champKeep'||d.held){T.armLX=T.armRX=-1.46;T.armLZ=d.held?-.05:-.68;T.armRZ=-T.armLZ;T.bodyY=-.096;T.torsoX=.14;}break;
    case 'champ_pole_vaulter':if(d.tuck){T.legLX=T.legRX=-1.8;T.armLX=T.armRX=-2.7;T.torsoX=.26;}break;
    case 'realm_knight':if(d.guarding||d.charge>0){T.armLX=-1.55;T.armLZ=.14;T.torsoX=.2;T.armRX=.43;}break;
    case 'gulch_marshal':if(d.cd>.47){T.armRX=-1.51;T.armRZ=.22;T.torsoZ=-.15;}break;
    case 'gullwing':case 'gloom_ghost_sheet':case 'gulch_steamjack':case 'realm_mage':
      if(p.state==='glide'||d.hovering||d.venting||(d.ph>0&&!p.grounded)){T.armLZ=-1.27+.105*sw;T.armRZ=-T.armLZ;T.legLX=-.62;T.legRX=.18;T.torsoZ=.06*sw;}break;
    case 'volt_skater':if(p.grounded&&p.state==='run'){T.armLZ=-.97;T.armRZ=.97;T.torsoX=.38;T.legLX=-.6+.23*sw;T.legRX=-.6-.23*sw;T.torsoZ=.16*sw;}break;
    case 'penguin':if(d.skim>0){T.flipX=1.4;T.armLZ=-1.35;T.armRZ=1.35;T.headX=-1.17;}break;
    case 'star_moonwalk':if(d.braking){T.legLX=T.legRX=-.95;T.armLX=T.armRX=.74;T.headX=.18;}break;
    case 'carni_mainspring':if(d.winding){T.torsoZ=.11*Math.sin(m.time*14);T.bodyY=-.09;T.armLX=T.armRX=-.9;}break;
    case 'carni_acrobat':if(d.kick>0){T.legLX=-1.9;T.legRX=.65;T.armLX=-2.7;T.armRX=.7;}break;
  }
}
