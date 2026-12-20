// Compact channels for the named, independently moving parts of Home objects.
// The fixed silhouette (notably a floor, clock case or tabletop) never spins
// when the verb needs to move just one child or change an indicator.
import {poseLeaf,towers} from './models/mechanisms.js';
import {clockDigits} from './models/joinery.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const PI=Math.PI;

export function furnitureMotion(H,ctx,ent,f,parts){
  if(!parts.length)return null;
  const disco=f.id==='neon_discofloor';
  const motion=parts.filter(a=>!/^anim(Key:|Tank)/.test(a.name));
  if(!motion.length)return null;
  for(const a of motion)if(a.userData.milestone){
    a.visible=!!H.home?.given?.[a.userData.milestone];
  }
  const anchors=motion.map(a=>a.position.clone());
  const tiles=disco?motion.find(a=>a.name==='animDisco')?.children:null;
  const palette=tiles?.slice(0,4).map(t=>t.material);
  let beat=-1,minute=-1;
  return (c,dt)=>{
    const calm=globalThis.document?.documentElement?.dataset?.tbReduceMotion!=null;
    const speed=c.spin>0?3:.6;
    if(c.spin>0)c.spin=Math.max(0,c.spin-dt);
    if(c.pulse>0)c.pulse=Math.max(0,c.pulse-dt);
    if(c.openT>0)c.openT=Math.max(0,c.openT-dt);
    const progress=1-(c.pulse||0)/.38;
    for(let n=0;n<motion.length;n++){
      const a=motion[n],origin=anchors[n];
      if(a.userData.milestone){
        a.visible=!!H.home?.given?.[a.userData.milestone];
        continue;
      }
      switch(a.name){
        case 'animMinute':case 'animHour':case 'animClock':{
          const cycle=a.name==='animMinute'?1:12;
          a.rotation.z=-(H.hour%cycle)/cycle*2*PI;break;
        }
        case 'animDigits':{
          const time=Math.floor(H.hour*60+1e-6)%1440;
          if(minute!==time){clockDigits(a,time);minute=time;}
          break;
        }
        case 'animSwingL':case 'animSwingR':case 'animSwing':{
          const vine=a.name==='animSwing';
          const hit=vine||c.left===(a.name==='animSwingL');
          const length=Math.max(.1,(origin.y-.569)*(ent.scale?.y||1));
          const time=c.t-(c.launchAt??-20);
          const angle=calm||!hit||time>7?0:(vine?.117:.247)*Math.sin(time*Math.sqrt(9.81/length))*Math.exp(-.77*time);
          a.rotation.x=angle;break;
        }
        case 'animManhole':
          a.position.y=origin.y+(calm?0:.062*Math.sin(progress*PI));
          break;
        case 'animBatL':case 'animBatR':
          a.rotation.z=calm?0:(a.name==='animBatL'?-1:1)*.066*Math.abs(Math.sin(progress*PI*2));
          break;
        case 'animTown':{
          const wave=c.wave;
          const travel=wave?Math.hypot(wave.x-origin.x,wave.z-origin.z)*.19:0;
          const t=wave?c.t-wave.at-travel:-1;
          if(!wave||t<=0||t>=.61||calm){a.scale.y=1;break;}
          if(t<.175)a.scale.y=1-.849*Math.sin(t/.175*PI*.5);
          else{
            const elapsed=t-.175;
            a.scale.y=1-.849*Math.sin((1-Math.min(1,elapsed/.435))*PI*.5)*Math.cos(elapsed*14)*Math.exp(-elapsed*10.9);
          }
          break;
        }
        case 'animFoam':
          a.scale.y=calm?1:1-.516*Math.sin(progress*PI*3)*Math.exp(-progress*3.5);
          break;
        case 'animJump':case 'animPad':
          a.position.y=origin.y-(a.name==='animPad'?.069:.145)*Math.sin(progress*PI*3)*Math.exp(-progress*3.5);
          break;
        case 'animPillow':
          a.position.y=origin.y+Math.abs(Math.sin(c.spin*8))*c.spin*.065;break;
        case 'animTile':
          if(c.music&&!calm)a.rotation.y+=dt*1.15;break;
        case 'animBook':
          a.position.z=origin.z+(c.bookPull||0)*.079;break;
        case 'animLeafL':case 'animLeafR':case 'animInnerL':case 'animInnerR':
        case 'animFoldHead':case 'animFoldEnd':case 'animFoldFoot':
          poseLeaf(a,c.fold||0);break;
        case 'animTower0':case 'animTower1':case 'animTower2':case 'animTower3':case 'animTower4':{
          const i=+a.name.slice(-1);
          a.rotation.x=Math.sign(towers[i][1])*PI*.5*(c.fall?.[i]||0);
          break;
        }
        case 'animRock':
          a.rotation.x=calm?0:.119*Math.sin((c.rideStart==null?c.spin:c.t-c.rideStart)*2*PI)*Math.min(1,c.spin);
          // The rocker has a circular bearing near the floor. Raise the
          // pivot slightly to keep the runners in contact as it pitches.
          a.position.y=origin.y+.121*a.rotation.x*a.rotation.x;
          break;
        case 'animDisco':
          if(disco){
            const i=Math.floor(c.t/(c.spin>0?.792:1.67));
            if(beat!==i&&tiles?.length&&!calm){
              beat=i;
              for(let j=0;j<tiles.length;j++)tiles[j].material=palette[(i+j+(j>>2))%4];
            }
          }else if(!calm)a.rotation.y+=speed*dt;
          break;
        case 'animScope':case 'animEyes':{
          const p=ctx.player?.pos;
          if(!p)break;
          const x=(p.x-ent.pos.x)*Math.cos(ent.yaw)-(p.z-ent.pos.z)*Math.sin(ent.yaw);
          if(a.name==='animScope')a.rotation.y=clamp(x*.18,-.47,.47);
          else a.position.x=origin.x+clamp(x*.008,-.017,.017);
          break;
        }
        case 'animLid':
          if(f.verb==='store')a.position.y=origin.y+.052*Math.sin(PI*(c.openT||0));
          break;
        case 'animBucket':case 'animToast':case 'animCake':{
          const distance=a.name==='animBucket'?.292:a.name==='animToast'?.068:.03;
          a.position.y=origin.y+distance*Math.sin(PI*(c.openT||0));
          break;
        }
        case 'animLights':{
          const signal=Math.floor(c.t/1.5)%4;
          for(let i=0;i<a.children.length;i++)a.children[i].visible=i===(signal===3?1:signal);
          break;
        }
        case 'animDeck':
          if(c.music&&!calm)a.rotation.y-=dt*3.49;break;
        case 'animSnack':
          a.position.y=origin.y+.128*Math.sin(PI*(c.openT||0));break;
        case 'animCrystal':
          if(!calm)a.rotation.y+=speed*dt;break;
        case 'animBlink':
          {
            const p=ctx.player,dx=ent.pos.x-p.pos.x,dz=ent.pos.z-p.pos.z;
            const watching=dx*Math.sin(p.yaw||0)+dz*Math.cos(p.yaw||0)>Math.hypot(dx,dz)*.76;
            a.scale.y=calm||watching?1:1-.924*Math.pow(Math.max(0,Math.sin(c.t*1.733)),138);break;
          }
        case 'animRail':
          if(!calm)a.position.x=origin.x+Math.sin(c.t*1.439)*.376;
          break;
        case 'animRide':
          if(!calm)a.rotation.y+=dt*(c.spin>0?1.96:.43);
          a.position.y=origin.y+(calm||c.spin<=0?0:.027*Math.sin(c.t*4.909)*Math.min(1,c.spin*2));
          break;
        case 'animBees':case 'animGlobe':case 'animMobile':case 'animTrain':
          if(!calm)a.rotation.y+=speed*dt;break;
      }
    }
  };
}
