// Only subscribe while visible. Timings use simulation time, including when the maker slows play.
export function playtestStrip(ctx, parent) {
  const root=document.createElement('aside');
  root.className='playtest-strip';
  root.style.cssText='position:absolute;left:14px;top:23%;max-width:calc(100vw - 28px);padding:12px 16px;border-radius:17px;background:#142243ed;color:#fff;border:2px solid #90f4de;font:600 13px/1.6 system-ui;pointer-events:none';
  root.innerHTML='<strong style="color:#93ffe4;letter-spacing:1px">MOVE LAB　·　F8</strong><div></div><div></div><div></div><div style="background:#48618e;border-radius:7px;height:8px;position:relative;margin:7px 0"><i style="position:absolute;top:0;bottom:0;background:#9aefba"></i><b style="position:absolute;top:-3px;height:14px;width:3px;background:white"></b></div><div style="color:#ffe28e"></div>';
  parent.append(root);
  const [,moves,info,input,bar,tip]=root.children;
  const history=[];
  let spin=-Infinity, note='',until=0,last=-1;
  const say = s=>{note=s;until=ctx.time+2.5};
  const off=ctx.events.on('playerMove',({name})=>{
    if(name==='spin'){
      if(ctx.player.state==='airspin'){name='air spin';say('For a twirl, spin on the ground first.');}
      else spin=ctx.time;
    }
    if(name==='twirl')say('Twirl! Hold Jump to float down.');
    history.push([name.replace(/([A-Z])/g,' $1').toLowerCase(),ctx.time]);
    if(history.length>3)history.shift();
    moves.textContent=history.map(([s,t],i)=>i?'+'+Math.round(1000*(t-history[i-1][1]))+' ms  '+s:s).join('  ›  ');
  });
  function sample(p,i) {
    for (const k of ['jump','spin','attack','action','dive','crouch','run']) if(i[k]?.pressed) {
      input.textContent=k.toUpperCase()+'  ·  '+ctx.time.toFixed(2)+' s';
      if(k==='jump' && ctx.time-spin<.6 && ctx.time-spin>p._t.spinActive1) say('Late jump. Press Jump in the green band.');
    }
  }
  ctx.sampleMove=sample;
  return {
    update(){
      const p=ctx.player;if(!p||!p._t)return;
      const t=p._t, active=p.state==='spin';
      if(!active && ctx.time-last<.05 && last<=ctx.time)return;
      last=ctx.time;
      const n=p.grounded?p.body.groundNormal:p.wallT<.08?p.wallN:null;
      info.textContent=p.state+'  ·  '+p.hSpeed.toFixed(1)+' m/s  ·  '+(n?'normal '+[n.x,n.y,n.z].map(v=>v.toFixed(1)).join(' / '):'air');
      bar.firstChild.style.left=(100*t.spinActive0/t.spinTime)+'%';
      bar.firstChild.style.width=(100*(t.spinActive1-t.spinActive0)/t.spinTime)+'%';
      bar.lastChild.style.left=(active?Math.min(100,100*p.stateTime/t.spinTime):0)+'%';
      tip.textContent=active?'Jump in green for a twirl':ctx.time<until?note:'Ground spin → Jump in green';
    },
    dispose(){if(ctx.sampleMove===sample)delete ctx.sampleMove;off?.();root.remove()}
  };
}
