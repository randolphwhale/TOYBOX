// Movement hooks for suits whose special action originally had little effect on
// an ordinary jump or run. State belongs to one wearing of the suit. Changes
// to tuning are local to this physics tick, including in slow motion.
import { divePressed } from '../../input/diveButton.js';
const groundStates = new Set(['idle','land','run','skid','pivot','tiptoe','crouch','crouchslide']);
const airStates = new Set(['jump','jump2','jump3','fall','backflip','sideflip','bounce','airjump','poundjump']);
const onFoot = p => p.grounded && groundStates.has(p.state);
const aloft = p => !p.grounded && airStates.has(p.state) && !p.water;
const ring = (p,size=1.1) => p._burst?.('ring',p.pos,{color:p.suit.def.accent,count:1,size});
const tap = (p,name,pitch=1) => {p._move_?.(name);p._audio?.('jump2',{pitch,volume:.42});ring(p)};
const gain = (p,amount) => {
  const sp=Math.hypot(p.vel.x,p.vel.z);
  if(sp>.1) {const k=1+amount/sp;p.vel.x*=k;p.vel.z*=k;}
};
const modes = {
  meadow_sproutling:{
    hint:'Stand still on one of your leaves to bud. Jump when the flower opens for a tall launch.',
    meter:d=>d.bud||0,
    tick(p,d,dt){
      const root=p.groundCollider?.owner?.spec?.type==='meadow_leaf_step';
      const prev=d.bud||0;
      d.bud=root&&onFoot(p)&&p.hSpeed<1?Math.min(1,prev+dt*1.6):0;
      if(d.bud===1&&prev<1)tap(p,'flowerOpen');
    },
    jump(p,d){if(d.bud===1){p.vel.y=Math.max(p.vel.y,21);p.jumpCutDone=true;d.bud=0;tap(p,'flowerLeap')}}
  },
  fold_popup:{
    hint:'Run off the edge of a card to unfold a paper plane. Steer while you skim.',
    tick(p,d,dt,i,w,t){
      if(p.grounded){d.paperEdge=p.groundCollider?.owner?.spec?.type==='fold_popup_step';d.plane=0}
      else if(d.paperEdge){
        if(aloft(p)&&p.vel.y<=0&&p.hSpeed>3){d.plane=.76;gain(p,3);tap(p,'paperPlane')}
        d.paperEdge=false;
      }
      if(d.plane>0){d.plane-=dt;if(aloft(p)){t.terminal=1.6;t.airDecel=0;t.airAccel*=.4;}}
    }
  },
  meadow_bumble:{
    hint:'Bank your dash into a honey wall to recharge it. Tap Jump against the wall to kick away.',
    tick(p,d,dt,i,w,t,tagged){
      if(p.grounded)d.honeyLatch=false;
      if(aloft(p)&&p.wallT<.08&&tagged(p.body?.wallCollider,'honey')){
        if(!d.honeyLatch){d.dashed=false;tap(p,'nectarCatch')}
        d.honeyLatch=true;
        if(i.jump?.pressed&&p.body.wallNormal){const n=p.body.wallNormal;p.vel.set(n.x*9,12,n.z*9);p.bufferT=0;p.controlLock=.13;d.honeyLatch=false;}
      }else d.honeyLatch=false;
    }
  },
  fern_raptor_hide:{
    hint:'Sprint then release the stick for a sliding turn. Jump during the skid to pounce forward.',
    tick(p,d,dt,i,w,t){
      d.skidLeap=Math.max(0,(d.skidLeap||0)-dt);
      if(onFoot(p)&&p.hSpeed>6&&Math.hypot(i.move.x,i.move.z)<.15)d.skidLeap=.24;
      if(d.skidLeap>0&&onFoot(p)){t.groundGrip*=.32;t.skidAccel*=1.5;}
    },
    jump(p,d){if(d.skidLeap>0){p.vel.x=14*Math.sin(p.yaw);p.vel.z=14*Math.cos(p.yaw);d.skidLeap=0;tap(p,'raptorLeap')}}
  },
  fern_frond_glider:{
    hint:'Fold the frond by releasing Jump to dive. Reopen it at speed for a single swoop up.',
    tick(p,d,dt,i){
      if(p.grounded){d.swooped=false;d.fallSpeed=0}
      else if(aloft(p)&&!d.swooped){
        if(!i.jump?.held)d.fallSpeed=-p.vel.y;
        else if(i.jump.pressed&&d.fallSpeed>10){p.vel.y=Math.min(9,d.fallSpeed*.48);gain(p,3);d.swooped=true;p.jumpCutDone=true;tap(p,'swoop')}
      }
    }
  },
  crumb_jelly:{
    hint:'Compress with Crouch. Jump at full squash to fire yourself sideways.',
    meter:d=>d.squash||0,
    tick(p,d,dt,i){d.squash=onFoot(p)&&i.crouch?.held?Math.min(1,(d.squash||0)+dt*2.2):0},
    jump(p,d){if(d.squash>=1){p.vel.x=17*Math.sin(p.yaw);p.vel.z=17*Math.cos(p.yaw);p.vel.y=8;d.squash=0;p.controlLock=.2;tap(p,'jellySkip')}}
  },
  crumb_hot_sauce:{
    hint:'Run to build heat. Stop and jump into your own updraft before the steam fades.',
    tick(p,d,dt){
      const was=d.pepper||0;
      d.pepper=Math.max(0,Math.min(1,was+(onFoot(p)&&p.hSpeed>5?dt:-dt*.75)));
      if(was<1&&d.pepper===1)tap(p,'simmer');
    },
    jump(p,d){if(d.pepper>.54&&p.hSpeed<2){p.vel.y=20;p.jumpCutDone=true;d.pepper=0;tap(p,'boilOver')}}
  },
  fold_crane:{
    hint:'Let go of the stick to fold the wings into an air brake. Hold Jump to hover briefly.',
    tick(p,d,dt,i,w,t){
      if(p.grounded)d.fan=.55;
      d.brake=aloft(p)&&d.fan>0&&i.jump?.held&&p.vel.y<0&&Math.hypot(i.move.x,i.move.z)<.15;
      if(d.brake){d.fan-=dt;t.airDecel=50;t.gravityDown=0;p.vel.y=-.34}
    }
  },
  sunmirror:{
    hint:'Stay still to align the mirror. Jump with the flash to stun nearby foes.',
    meter:d=>d.glint||0,
    tick(p,d,dt){const a=d.glint||0;d.glint=onFoot(p)&&p.hSpeed<.3?Math.min(1,a+dt):0;if(a<1&&d.glint===1)tap(p,'glint')},
    jump(p,d){if(d.glint>=1){p.suitHitAround?.(4,'stun',{damage:0,knock:3,status:{id:'stun',t:1.6}});ring(p,4);d.glint=0}}
  },
  dunecaller:{
    hint:'Run on sand to store a tailwind. Carry it into a long jump for extra range.',
    tick(p,d,dt,i,w,t,tagged){
      const c=p.groundCollider,sand=tagged(c,'sand')||/sand|dune/.test(c?.owner?.part?.type||'')||c?.owner?.part?.props?.style==='sand';
      if(onFoot(p)&&sand&&p.hSpeed>4)d.sandWind=1;
      else d.sandWind=Math.max(0,(d.sandWind||0)-dt*.94);
      if(d.sandWind&&p.state==='longjump'){t.airDecel=0;t.gravityDown*=.55;}
    }
  },
  cloud_galecape:{
    hint:'Glide in a tight circle to recover one tack before touching down.',
    tick(p,d,dt,i){
      if(p.grounded){d.turnSum=0;d.reclaimed=false}
      else if(aloft(p)&&i.jump?.held&&p.hSpeed>2&&!d.reclaimed&&d.tacks<2){
        d.turnSum=(d.turnSum||0)+Math.atan2(Math.sin(p.yaw-(d.airYaw??p.yaw)),Math.cos(p.yaw-(d.airYaw??p.yaw)));
        if(Math.abs(d.turnSum)>5.6){d.tacks++;d.reclaimed=true;tap(p,'catchWind')}
      }
      d.airYaw=p.yaw;
    }
  },
  cloud_stormcaller:{
    hint:'A long fall stores thunder. Jump as you land to discharge it in a rising shock wave.',
    tick(p,d,dt){if(aloft(p)&&p.vel.y< -13)d.staticCharge=.32;else d.staticCharge=Math.max(0,(d.staticCharge||0)-dt);},
    jump(p,d){if(d.staticCharge>0){p.vel.y=Math.max(19,p.vel.y);p.jumpCutDone=true;d.staticCharge=0;tap(p,'thunderRise');p.suitHitAround?.(3,'stun',{damage:1,knock:6})}}
  },
  realm_mage: {
    hint:'Hold Jump near the apex to stand on a rune for up to a second. Steer, then blink through grates.',
    meter:d=>d.rune??1,
    tick(p,d,dt,i,w,t){
      if(p.grounded)d.rune=1;
      d.hovering=aloft(p)&&i.jump?.held&&p.vel.y<=0&&p.vel.y>-6&&(d.rune??1)>0&&!d.blinked;
      if(!d.hovering)return;
      if(d.rune===1)tap(p,'runeStand',1.6);
      d.rune=Math.max(0,(d.rune??1)-dt);
      p.vel.y=0;t.gravityDown=0;t.airDecel*=3;t.airAccel*=1.35;
    }
  },
  realm_knight:{
    hint:'Crouch to block frontal hits. A block stores a counter. Jump with it to spring over an attacker.',
    meter:d=>d.counter>0?1:0,
    tick(p,d,dt,i,w,t){
      d.counter=Math.max(0,(d.counter||0)-dt);
      d.guarding=onFoot(p)&&i.crouch?.held;
      if(d.guarding){t.groundGrip*=2;t.skidAccel*=2;}
    },
    jump(p,d){if(d.counter>0){d.counter=0;p.vel.y=Math.max(17,p.vel.y);p.jumpCutDone=true;tap(p,'shieldVault');}}
  },
  gulch_steamjack:{
    hint:'Run to build pressure. After your air burst, hold Jump to vent it gradually and hover over a gap.',
    meter:d=>d.psi??.4,
    tick(p,d,dt,i,w,t){
      d.psi??=.4;
      if(onFoot(p))d.psi=Math.min(1,d.psi+dt*Math.min(1,p.hSpeed/8));
      d.venting=aloft(p)&&d.burst&&i.jump?.held&&p.vel.y<0&&d.psi>0;
      if(d.venting){d.psi=Math.max(0,d.psi-dt/.95);t.terminal=1.1;t.airAccel*=1.3;}
    }
  },
  gulch_marshal:{
    hint:'Stand still to steady your aim. After a bola throw, Jump to kick back out of danger. Your hat absorbs one hit.',
    meter:d=>d.focus||0,
    tick(p,d,dt,i,w,t){
      d.focus=Math.min(1,Math.max(0,(d.focus||0)+dt*(onFoot(p)&&w.mag<.1&&!(d.cd>0)?1.65:-.55)));
      d.recoil=Math.max(0,(d.recoil||0)-dt);
      if(d.recoil>0)t.turnRate*=.4;
    },
    jump(p,d){
      if(!(d.recoil>0))return;
      p.vel.x=-Math.sin(d.shotYaw)*9;p.vel.z=-Math.cos(d.shotYaw)*9;
      p.controlLock=.16;d.recoil=0;tap(p,'outlawRetreat');
    }
  },
  star_moonwalk:{
    hint:'Coast in low gravity. Release the stick to keep drifting, or hold Jump to fire the boot brakes.',
    tick(p,d,dt,i,w,t){
      d.braking=aloft(p)&&i.jump?.held&&w.mag<.1;
      if(!aloft(p))return;
      t.airDecel=d.braking?46:0;t.airAccel*=.65;
    }
  },
  star_comet:{
    hint:'Run to heat the tail. Jump at full heat to coast farther. Hitting a foe during a dash restores the dash.',
    tick(p,d,dt,i,w,t){
      if(onFoot(p))d.heat=Math.max(0,Math.min(1,(d.heat||0)+dt*(p.hSpeed>5&&w.mag>.5?1.2:-2.5)));
      if(d.coast>0){d.coast-=dt;if(aloft(p)){t.airDecel=0;t.airAccel*=.45;}}
    },
    jump(p,d){if(d.heat>=1){gain(p,4);d.coast=.64;d.heat=0;tap(p,'cometTrail',1.3);}}
  },
  snowsmith:{
    hint:'Build steps from snow. Crouch on one to pack it, then Jump to burst it into a powerful launch.',
    meter:d=>d.pack||0,
    tick(p,d,dt,i){
      const q=p.groundCollider?.owner;
      if(onFoot(p)&&q?.spec?.type==='snowsmith_step'&&q.alive&&i.crouch?.held){
        d.step=q;d.pack=Math.min(1,(d.pack||0)+dt*2);
      }else if(!i.jump?.pressed){d.step=null;d.pack=0;}
      if(d.pack>=1&&i.jump?.pressed&&q===d.step&&q?.alive&&onFoot(p)&&!p._ceilingLow()){
        d.step.remove();d.step=null;d.pack=0;
        p.vel.y=18;p.jumpCutDone=true;p.bufferT=0;p.grounded=p.body.grounded=false;p.coyoteT=1;
        p.setState('jump3');p._burst('poof',p.pos,{count:10,color:0xe4fcff});tap(p,'powderBurst');
      }
    }
  },
  penguin:{
    hint:'Belly-slide and steer. Jump while sliding fast to skim low and carry the speed across a gap.',
    tick(p,d,dt,i,w,t){
      if(p.grounded&&p.state==='slide'&&p.hSpeed>5&&i.jump?.pressed&&!p._ceilingLow()){
        p.vel.y=t.jumpVel*.73;p.bufferT=0;p.jumpCutDone=true;p.grounded=p.body.grounded=false;p.coyoteT=1;
        p.setState('jump');d.skim=.48;tap(p,'flipperSkip',1.4);
      }
      if(d.skim>0){d.skim-=dt;t.airDecel=0;}
    }
  },
  gloom_lamplighter:{
    hint:'Crouch to spread the light over a wider patch of dark floor. Run to carry a smaller flame.',
    meter:d=>d.flame??0,
    tick(p,d,dt,i){
      d.flame=Math.min(1,Math.max(0,(d.flame||0)+dt*(onFoot(p)&&i.crouch?.held?1.4:-.7)));
      if(d.L)d.L.lightRadius=3.5+2.7*d.flame;
    }
  },
  gloom_ghost_sheet:{
    hint:'Stand still to vanish. Jump from hiding to float straight up, then hold Jump to drift down.',
    meter:d=>d.haunt||0,
    tick(p,d,dt,i,w){
      if(onFoot(p))d.haunt=Math.max(0,Math.min(1,(d.haunt||0)+dt*(w.mag<.1&&p.hSpeed<.6?1.25:-4)));
      else d.haunt=0;
    },
    jump(p,d){if(d.haunt>=1){d.haunt=0;p.vel.y*=1.28;p.vel.x=p.vel.z=0;tap(p,'spiritRise',.6);}}
  },
  pearl_diver:{
    hint:'Unlimited air. Release Jump and Crouch to hold depth. Dive or rise to choose a new depth.',
    tick(p,d,dt,i,w,t){
      d.ballast=p.state==='swim'&&!i.jump?.held&&!i.crouch?.held&&!(d.jet>0);
      if(d.ballast){p._floatUp=false;t.swimGravity=0;p.vel.y*=Math.exp(-dt*14);}
    }
  },
  gullwing:{
    hint:'Three flaps per flight. Glide close to water for a tailwind. Dive to collect a vertical trail of coins.',
    tick(p,d,dt,i,w,t){
      d.skimSea=false;
      if(p.state!=='glide')return;
      const wet=p.ctx.world?.waterAt?.(p.pos,1.8);
      if(wet){d.skimSea=true;t.glideSpeed*=1.45;t.glideFall=.2;}
    }
  },
  volt_skater:{
    hint:'Weave left and right at speed to pump the skates. Carry the boost into a jump.',
    meter:d=>d.pump||0,
    tick(p,d,dt,i,w,t){
      d.pump=Math.max(0,(d.pump||0)-dt*.32);d.pumpCD=Math.max(0,(d.pumpCD||0)-dt);
      if(onFoot(p)&&p.hSpeed>4&&w.mag>.3){
        const turn=(w.x*p.vel.z-w.z*p.vel.x)/p.hSpeed;
        if(Math.abs(turn)>.3&&!d.pumpCD){
          if(d.side===-Math.sign(turn)){d.pump=Math.min(1,d.pump+.44);d.pumpCD=.2;ring(p,.6);}
          d.side=Math.sign(turn);
        }
        t.runSpeed*=1+d.pump*.48;
      }else if(onFoot(p))d.side=0;
      if(aloft(p)&&d.pump>.15)t.airDecel*=.1;
    }
  },
  volt_circuit:{
    hint:'Dash between walls. A new wall restores one dash. Touch a hackable device to take control.',
    tick(p,d,dt){
      if(p.grounded)d.lastWall=null;
      const col=p.body?.wallCollider;
      if(!p.grounded&&col&&col!==d.lastWall&&(p.state==='wallrun'||p.state==='wallslide')){
        d.lastWall=col;
        if(d.dashed){d.dashed=false;p._audio('zap',{pitch:1.6,volume:.28});ring(p);}
      }
    }
  },
  stomp_pocket:{
    hint:'Shrink to fit pipes. Tiny feet can cling to wall slides. Hold Jump to slow your descent.',
    tick(p,d,dt,i,w,t){
      d.pin=p._stompPocket&&p.state==='wallslide'&&i.jump?.held;
      if(d.pin)t.wallSlideCap=.35;
    }
  },
  stomp_kaijuling:{
    hint:'Run without stopping to build a stride rhythm. Every third heavy step shakes nearby foes.',
    meter:d=>(d.stride||0)/6,
    tick(p,d,dt){
      if(!onFoot(p)||p.hSpeed<4){d.stride=0;return;}
      const before=d.stride||0;d.stride=before+p.hSpeed*dt;
      if(Math.floor(before/2)!==Math.floor(d.stride/2))p._dust?.(3,1);
      if(d.stride>=6){d.stride-=6;ring(p,2);p.suitHitAround?.(1.85,'stun',{damage:0,knock:3,status:{id:'stun',t:.55}});}
    }
  },
  champ_pole_vaulter:{
    hint:'Build a run-up. Vault, then hold Jump to tuck and extend your flight at the apex.',
    tick(p,d,dt,i,w,t){
      d.tuck=d.vault>0&&p.vel.y<1&&i.jump?.held&&!p.grounded;
      if(d.tuck){t.gravityDown*=.32;t.airDecel=0;}
    }
  },
  champ_goalkeeper:{
    hint:'Hold Action to catch a shot. Jump with a catch for a high throw over a defender.',
    jump(p,d){if(d.held){p.vel.y*=1.22;tap(p,'keeperRise');}}
  },
  carni_mainspring:{
    hint:'Wind with Action, release to zoom. Jump during a zoom to trade forward speed for height.',
    jump(p,d){if(d.zoom>0){p.vel.y+=Math.min(7,d.zoom*8);d.zoom=0;p.vel.x*=.6;p.vel.z*=.6;tap(p,'springVault');}}
  },
  carni_acrobat:{
    hint:'Jump to the beat. Chain stomps, then land running and jump immediately to carry the chain into a high flip.',
    tick(p,d,dt){d.encore=Math.max(0,(d.encore||0)-dt);},
    jump(p,d){if(d.encore>0&&p.hSpeed>2){p.vel.y+=d.bonus||0;d.encore=0;tap(p,'encore',1.65);}}
  },
  nimbus:{
    hint:'Tap Jump while falling to catch yourself on a cloud. Up to three per flight, refilled on real ground.',
    tick(p,d,dt,i,w,t){
      if(aloft(p)&&p.vel.y<0&&i.jump?.pressed&&!divePressed(i)&&!(p.airJumpsLeft>0)&&p.wallT>t.wallGrace&&(d.puffs??3)>0){
        if(p._suitAction(i,t))p.bufferT=0;
      }
    }
  },
  echobell:{
    hint:'Hidden paths chime every three seconds. Jump on a chime for a higher leap. Ring to reveal platforms.',
    tick(p,d,dt){d.resonance=Math.max(0,(d.resonance||0)-dt);},
    jump(p,d){if(d.resonance>0||(d.pingT??1)<.14){p.vel.y*=1.24;d.resonance=0;tap(p,'chimeJump',1.85);}}
  },
  thornvine:{
    hint:'Root while crouching on soil, then Jump for a flower launch. Climb brambles and grow vine ladders.',
    tick(p,d,dt,i){if(onFoot(p)&&i.crouch?.held&&d.soil)d.root=Math.min(1,(d.root||0)+dt*1.6);
      else if(!i.jump?.pressed)d.root=0;},
    jump(p,d){if(d.root>=1){d.root=0;p.vel.y=Math.max(18,p.vel.y);tap(p,'bloomLaunch');}}
  }
};
export function dressMode(def,hasTag){
  const mode=modes[def.id];if(!mode)return;
  // Preserve the full original move list in maker descriptions and use the
  // concise handling tip for the in-game chip.
  def.modeHint=mode.hint;
  def.verb=def.verb.replace(/[. ]+$/,'')+'. '+mode.hint.replace(/[. ]+$/,'');
  if(!def.gauge&&mode.meter)def.gauge=p=>mode.meter(p.suit.data);
  if(mode.tick){
    const main=def.step;
    def.step=function(p,dt,i,w,t){
      if(p.suit&&i&&w&&t&&!p.dead&&!p.stunT&&!p.mounted&&p.state!=='hurt')mode.tick(p,p.suit.data,dt,i,w,t,hasTag);
      return main?.call(this,p,dt,i,w,t)??false;
    };
  }
  if(mode.jump){
    const jump=def.jump;
    def.jump=function(p,kind,t){jump?.call(this,p,kind,t);if(p.suit)mode.jump(p,p.suit.data,kind,t);};
  }
}
