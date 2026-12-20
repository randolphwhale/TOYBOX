// Standalone keyboard cabinet for a furnishing or local rehearsal. It has
// its own paused-modal input because the player never mounts a world part.
import {getBindings} from '../../input/Bindings.js';
import {isTop} from '../../input/uiStack.js';
import {suppressScore} from '../../audio/musicEngine.js';
import {cabinetChart} from '../../audio/tapChart.js';
import {sfx} from '../../audio/Sfx.js';
import {ArcadeMachine} from './engine.js';
import {beatTapper} from './games.js';
import {cabinetDay} from './sessions.js';
import {arcadeOpen,openArcade,closeArcade,syncArcade} from './overlay.js';

export function openHomeCabinet(ctx,opts={}){
  if(!ctx||typeof window==='undefined'||arcadeOpen())return null;
  const {chart,key,error}=cabinetChart(ctx.level,opts.song);
  if(error)return null;
  const m=new ArcadeMachine([beatTapper],{
    chart,chartKey:key,save:opts.practiceOnly?{active:true,data:{},commit(){}}:ctx.save,
    practiceOnly:!!opts.practiceOnly,
    board:opts.board,practicePercent:opts.practicePercent,tapOffset:opts.tapOffset,
    medals:opts.medals!==false,target:Math.max(0,Number(opts.target)||0),
    tournament:opts.tournament,today:()=>cabinetDay(ctx),onTarget:opts.onTarget
  });
  if(!m.canvas||!m.g)return null;
  let running=true,raf=0,last=0,pad={};
  const bindings=ctx.input?.bindings||getBindings();
  const mapping={left:'left',right:'right',up:'up',down:'down',jump:'a',crouch:'b'};
  const clear=()=>{last=0;pad={}};
  function keydown(e){
    if(!running||!isTop('arcade')||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    const actions=bindings.actionsFor(e.code,'vehicle');
    for(const action of actions){
      if(!mapping[action]&&action!=='action')continue;
      e.preventDefault();e.stopImmediatePropagation();
      if(action==='action'){stop();return}
      pad[mapping[action]]=true;
    }
  }
  function tick(t){
    if(!running)return;
    if(ctx.worldRef?._disposed){stop();return}
    syncArcade();
    if(!isTop('arcade')||document.hidden){clear();raf=requestAnimationFrame(tick);return}
    const dt=last?Math.max(0,Math.min(.1,(t-last)/1000)):0;
    last=t;
    // Consume input edges once. Keep the same 50 ms ceiling as a mounted
    // machine without slowing rehearsal on a single missed frame.
    if(dt>.05)m.update(dt-.05,{});
    m.update(Math.min(dt,.05),pad);pad={};m.draw();
    raf=requestAnimationFrame(tick);
  }
  let release;
  function stop(){
    if(!running)return;
    running=false;cancelAnimationFrame(raf);
    window.removeEventListener('keydown',keydown,true);
    window.removeEventListener('blur',clear);
    document.removeEventListener('visibilitychange',clear);
    if(m.mode==='play'&&m.score>0&&!opts.practiceOnly)m._over();
    m.audible=false;
    closeArcade(m);
    release?.();
    opts.onClose?.();
  }
  const ok=openArcade(m,{title:beatTapper.title,color:beatTapper.color,target:m.target,onBack:stop,standalone:true});
  if(!ok)return null;
  sfx.unlock();
  release=suppressScore();m.audible=true;
  window.addEventListener('keydown',keydown,true);
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  raf=requestAnimationFrame(tick);
  return stop;
}
