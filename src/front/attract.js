import clips from './demos.js';
import { loadBuiltinGame } from '../games/index.js';
import { getLevel } from '../game/GameProject.js';
import { top } from '../input/uiStack.js';

// A backdrop has no save, HUD or GameRunner. Advance recorded inputs only in
// that world, never via the live controls or in the maker's working level.
export function titleDemos(front) {
  const badge=document.createElement('div');
  badge.className='tbf-demo-label';
  front.root.append(badge);
  let timer, generation=0, active=false, disposed=false;
  const arm=()=>{
    clearTimeout(timer);
    if(!disposed&&!document.hidden)timer=setTimeout(start,45000);
  };
  const end=(restore=true)=>{
    ++generation;
    active=false;
    front.root.classList.remove('demo');
    const f=front.app?.front;
    if(f)f.replay=null;
    if(front.bgKey==='demo'){
      front.bgKey=null;
      if(restore&&front.visible)front.setBackdrop('title');
    }
    arm();
  };
  async function start(){
    if(disposed||active)return;
    if(!front.app||!front.app.frontBackdropLive()||document.hidden||top()?.id!=='front'||
      'tbReduceMotion' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches){arm();return;}
    const token=++generation;
    active=true;
    try {
      const game=await loadBuiltinGame('tb-school');
      if(token!==generation)return;
      clearTimeout(front.bgT);
      front.bgKey='demo';
      const next=index=>{
        if(token!==generation)return;
        if(index===clips.length){end();return;}
        const {id,rows}=clips[index], level=getLevel(game,id);
        front.app.frontBackdrop(level);
        const f=front.app.front;
        front.root.classList.add('demo');
        badge.textContent='Hero Camp  •  '+level.name+'     ∙     Press any key to return';
        let row=0,left=rows[0][0],acc=0;
        f.replay=(world,dt)=>{
          acc+=dt;
          while(acc>=1/60&&row<rows.length){
            const [,x,z,b]=rows[row];
            world.input.feed([x,z,b]);
            world.update(1/60);
            acc-=1/60;
            if(--left===0&&++row<rows.length)left=rows[row][0];
          }
          if(row>=rows.length||world.player.dead){
            f.replay=null;
            queueMicrotask(()=>next(index+1));
          }
        };
      };
      next(0);
    } catch(e){if(token===generation)end();}
  }
  const wake=e=>{
    if(active){
      if(e?.type==='keydown'||e?.type==='pointerdown'){e.preventDefault();e.stopImmediatePropagation();}
      end();
      return true;
    }
    arm();return false;
  };
  const events=['pointerdown','pointermove','wheel','visibilitychange'];
  for(const name of events)document.addEventListener(name,wake,true);
  arm();
  return {wake,dispose(){
    disposed=true;end(false);badge.remove();
    for(const name of events)document.removeEventListener(name,wake,true);
  }};
}
