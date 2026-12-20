// Secondary uses preserve the old verbs, daily ledger and maker-authored
// piece IDs. Menus choose exactly one operation and verify supplies again
// when confirmed. A missing, lifted or shut-down station cannot pay out.
const fruit=['strawberry','peach_tree','plum_tree','apple_tree','frostberry','cactus_pear'];
const seeds=['turnip','honey_clover','wheat','carrot','sunflower','strawberry'];
const label=s=>s.replace(/_/g,' ').replace(/^./,x=>x.toUpperCase());
const prop=c=>c.ent?.part?.props||{};
const countdown=h=>{
  const mins=Math.max(1,Math.ceil((24-h)*60-1e-8));
  return Math.floor(mins/60)+'h '+String(mins%60).padStart(2,'0')+'m';
};
export function lunarPhase(H){
  // Rounded phase of the mean lunar cycle. 2000-01-06 is day 10962.
  // A standalone Home day has no civil date, so begins at a new moon.
  const d=H.ctx.clock?.calendar?.day;
  const age=Number.isFinite(d)?d-10962:H.day-1;
  const i=((Math.round(age*8/29.5305889)%8)+8)%8;
  return ['New moon','Waxing crescent','First quarter','Waxing gibbous',
    'Full moon','Waning gibbous','Last quarter','Waning crescent'][i];
}

export function stations(H,{daily,itemKey,primary}){
  const {ctx,bag,home}=H;
  function active(c){return !H.disposed&&c.ent?.alive!==false&&!c.ent?.inactive&&H.ctl.get(c.ent)===c;}
  const fresh=c=>home.daily[itemKey(c)]!==H.day;
  function choice(c,buttons,fn){
    const opened=H.day;
    const allowed=new Set(buttons.map(row=>row[0]));
    let done=false;
    H.panels?.choose?.(c.f.label,buttons,id=>{
      if(done||!allowed.has(id)||!active(c))return;
      done=true;
      if(opened!==H.day){H.toast('A new day started. Check again.');return;}
      if(id==='usual')primary(c,c.ent);else fn(id);
    });
  }
  function grant(c,id,n=1){
    if(!daily(itemKey(c))){H.toast('Back after the next daily reset');return;}
    bag.add(id,n);H.sfx('coin');H.toast(H.nameOf(id)+(n>1?' × '+n:'')+' added to storage');
    H.emit('homeServe',{id,n,stand:c.f.id});H.commit();
  }
  function craft(c,id,n,out,amount=1){
    if(bag.count(id)<n||!bag.take(id,n)){H.toast('Bring '+n+' × '+H.nameOf(id));return;}
    bag.add(out,amount);H.stat('crafted',amount);H.sfx('star');
    H.toast('Made '+H.nameOf(out)+(amount>1?' × '+amount:'')+'. Find it in Storage.');
    H.fx('sparkle',c.ent.pos,{count:6});H.emit('homeCraft',{id:out,n:amount,source:c.f.id});
    H.commit();
  }
  function rain(c){
    if(home.rainCan){H.toast('Your watering can is charged. Water a bed to spread the rain.');return;}
    if(!ctx.equipment?.has?.('home_can')){H.toast('Bring a watering can from a general shop');return;}
    const wet=H.weatherKind==='rain'||H.weatherKind==='storm';
    if(!wet&&!daily(itemKey(c))){H.toast('The basin refills next day or in rain');return;}
    home.rainCan=1;H.commit();H.fx('splash',c.ent.pos,{count:9});H.sfx('splash');
    H.toast('Rainwater ready. Water a bed to soak a 3 × 3 patch.');
  }
  function cabinet(c){
    const p=prop(c),raw=String(p.song||'').trim();
    const needle=raw.toLowerCase().replace(/^song:/,'');
    const songs=ctx.level?.ext?.songs||{};
    const id=Object.keys(songs).find(k=>k.toLowerCase()===needle||String(songs[k]?.name||'').toLowerCase()===needle);
    const song=raw&&raw!=='@level'&&id?'song:'+id:raw;
    const onClose=()=>{
      c.endCabinet=null;
      if(H.panelOpen==='homeCabinet')H.panelOpen=null;
      H.hud?.dirty();
    };
    if(H.panelOpen||c.endCabinet)return;
    H.panelOpen='homeCabinet';
    let stop;
    try{
      stop=ctx.music?.openHomeCabinet?.(ctx,{
        song,board:p.board,practicePercent:p.practicePercent,tapOffset:p.tapOffset,
        medals:p.medals!==false,target:p.target,tournament:p.tournament,
        onClose,onTarget:()=>{
          if(!active(c))return;
          if(p.targetSignal)ctx.signals?.pulse?.(p.targetSignal);
          H.emit('homeBeatTarget',{id:c.f.id,board:p.board,target:p.target});
        }
      });
    }catch(e){
      console.warn('[home] Cabinet unavailable',e);
    }
    if(typeof stop==='function'){c.endCabinet=stop;return;}
    onClose();
    H.toast(raw?'Beat lane unavailable. Try Spark Stack.':'Beat Tapper unavailable. Try Spark Stack.');
    primary(c,c.ent);
  }
  function prompt(c){
    if(H.decor.seat?.c===c)return 'Stand up';
    if(c.f.id==='clover_springsofa')return 'Bounce, sit or nap';
    if(c.f.id==='gloom_crystal_ball_table')return 'See tomorrow';
    if(c.hinge)return c.hinge.label();
    if(c.city)return c.city.label();
    const id=c.f.id;
    if(c.f.verb==='arcade'&&prop(c).cabinet==='Beat Tapper')return 'Play Beat Tapper';
    if(id==='volt_vending_buddy')return fresh(c)?'Get a free snack':'Snacks return tomorrow';
    if(id==='volt_turntable_deck')return c.music?'Stop the turntables':'Spin a record';
    if(id==='winter_bell')return countdown(H.hour)+' to midnight';
    if(id==='odd_moon_fountain')return 'Moon bath • '+lunarPhase(H);
    if(id==='spring_drop'&&home.rainCan)return 'Rainwater ready';
    if(c.f.form==='cart'&&c.f.set==='village'&&!fresh(c))return 'Come back tomorrow';
    if(id==='spring_sprout'&&!fresh(c))return 'New seeds next day';
    if(id==='summer_parasol_bench'&&H.decor.seat?.c===c)return 'Stand up';
    return c.f.use;
  }
  function use(c,ent){
    if(!active(c))return;
    if(H.decor.seat?.c===c){primary(c,ent);return;}
    if(c.city){c.city.use();return;}
    if(c.f.id==='clover_springsofa'&&H.panels?.choose){
      choice(c,[['usual','Bounce'],['sit','Rest a moment'],['nap','Nap for three hours']],id=>{
        if(id==='nap')H.sleep({hours:3});else H.decor.sit(c);
      });
      return;
    }
    if(c.f.id==='gloom_crystal_ball_table'){
      c.spin=2.6;
      H.toast(H.forecastLine());H.sfx('star',{pitch:.86,volume:.44});return;
    }
    if(c.hinge){
      if(c.hinge.moving)return;
      if(c.f.id==='studio_foldbed'&&!c.hinge.open){
        if(!H.panels?.choose){primary(c,ent);return;}
        choice(c,[['usual','Sleep'],['away','Fold bed away']],()=>c.hinge.toggle());return;
      }
      c.hinge.toggle();return;
    }
    if(c.f.verb==='arcade'&&prop(c).cabinet==='Beat Tapper'){cabinet(c);return;}
    switch(c.f.id){
      case 'volt_vending_buddy':
        if(fresh(c))c.openT=1;
        grant(c,'good_toast');return;
      case 'volt_turntable_deck':{
        const count=()=>Math.max(0,Math.min(3,Number(ctx.rules?.vars?.get?.('mixtapes'))||0))|0;
        if(c.music||!count()||!H.panels?.choose){primary(c,ent);return;}
        const sets=['Skate park','Tram stop','Last train'];
        const buttons=[['song','Saved song or music box'],...sets.slice(0,count()).map((name,i)=>[String(i+1),name])];
        choice(c,buttons,id=>{
          const tape=id==='song'?0:+id;
          if(tape>count()){H.toast('Find the Mixtape again');return;}
          c.tape=tape;primary(c,ent);
        });
        return;
      }
      case 'spring_drop':
        choice(c,[['water',home.rainCan?'Check rainwater':'Fill watering can'],['usual','Grow crops']],()=>rain(c));return;
      case 'spring_sprout':{
        if(!fresh(c)){H.toast('Come back after the daily reset');return;}
        const buttons=seeds.map(id=>['seed_'+id,label(id)+' seeds']);
        buttons.push(['usual','Grow crops instead']);
        choice(c,buttons,id=>grant(c,id));return;
      }
      case 'summer_parasol_bench':
        if(H.decor.seat?.c===c)break;
        choice(c,[['usual','Sit'],['nap',ctx.clock?.calendar?.source==='computer'?'Rest and recover':'Nap for 3 hours']],
          ()=>H.sleep({hours:3}));return;
      case 'summer_ice':{
        const buttons=fruit.map(k=>'crop_'+k).filter(id=>bag.count(id)>0)
          .map(id=>[id,'Use 1 '+label(id.slice(5).replace(/_tree$/,''))+' • '+bag.count(id)+' left']);
        if(!buttons.length)buttons.push(['how','Which fruit can I use?']);
        if(fresh(c))buttons.push(['usual','Daily toast']);
        choice(c,buttons,id=>{
          if(id==='how'){H.toast('Bring a strawberry, peach, plum, apple, frostberry or cactus pear');return;}
          craft(c,id,1,'good_ice');
        });return;
      }
      case 'autumn_apple':
        choice(c,[['juice','Press 2 apples • '+bag.count('crop_apple_tree')+' in storage'],['usual','Cook a meal']],
          ()=>craft(c,'crop_apple_tree',2,'good_cider'));return;
      case 'village_honey_cart':case 'village_crate_cart':case 'village_flour_cart':{
        if(!fresh(c))break;
        const good=({honey:'good_honey',crate:'crop_carrot',flour:'crop_wheat'})[c.f.model];
        choice(c,[['pick','Collect '+H.nameOf(good)],['usual','Daily toast instead']],()=>grant(c,good));return;
      }
      case 'everyday_laundry':
        choice(c,[['usual','Open storage'],['spin','Spin 1 cotton puff into 2 cloth • '+bag.count('crop_cotton_puff')+' in storage']],
          ()=>craft(c,'crop_cotton_puff',1,'good_cloth',2));return;
      case 'winter_bell':
        H.sfx('star',{pitch:1.3});H.toast(countdown(H.hour)+' to midnight. '+H.forecastLine());return;
      case 'odd_moon_fountain':
        H.heal(99);H.fx('splash',ent.pos,{count:14});H.toast(lunarPhase(H)+' • Restored at the moon bath');return;
    }
    primary(c,ent);
  }
  return {use,prompt};
}
