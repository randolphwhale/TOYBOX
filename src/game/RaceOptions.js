// Opt-in settings on the game's kart system. Only edit the play copy of a level.
// Practice runs return to the map without clearing a cup round.
import { isKartPiece } from '../parts/ownKarts.js';
export function raceOptions(game, save) {
  if (!game?.systems?.kart?.selectRace || !save?.data) return null;
  const modes = [['gp','Grand Prix'],['timetrial','Time trial'],['race','Single race']];
  const settings=game.systems.kart;
  const arenas=Array.isArray(settings.arenas)?settings.arenas:[];
  if(settings.paddock)modes.push(['paddock','Paddock']);
  if(settings.missions) modes.push(['mission','Mission']);
  if(arenas.length) modes.push(['battle','Battle']);
  modes.push(['clean','No items'],['sprint','One lap']);
  const classes = [['brisk','Clockwork'],['breezy','Wind-up'],['blazing','Turbo']];
  if (game.worlds.every(w => save.getFlag('kart.cup.' + w.name + '.gold'))) classes.push(['mirror','Mirror']);
  const prefs = save.data.raceOptions ??= {};
  const toggle = (key, choices) => ({
    get value() { return choices.find(x => x[0] === prefs[key]) || choices[0]; },
    next(delta=1) {
      prefs[key] = choices[(choices.indexOf(this.value)+delta+choices.length)%choices.length][0];
      if (save.active) save.commit();
    },
  });
  const mode = toggle('mode', modes), speed = toggle('cls', classes);
  const fleet=Array.isArray(settings.garage)?settings.garage.filter(k=>k.body!=='gold'||classes.length>3):[];
  const kart=toggle('body',fleet.map(k=>[k.body,k.label]));
  const setup=()=>fleet.find(k=>k.body===kart.value[0]);
  const drivers=Array.isArray(settings.drivers)?settings.drivers:[];
  const driver=toggle('pilot',drivers.map(([name,type])=>[type,name]));
  const pilot=()=>drivers.find(d=>d[1]===driver.value[0])||['Lad','','middle'];
  const arena=toggle('arena',arenas.map((a,i)=>[i,a.name]));
  const variant={
    get value(){return mode.value[0]==='battle'?arena.value:speed.value;},
    next(){(mode.value[0]==='battle'?arena:speed).next();},
  };
  mode.describe=(id)=>{
    const m=settings.missions?.[id], cup=game.worlds.find(w=>w.levels.includes(id));
    switch(mode.value[0]) {
      case 'paddock': return 'Enter Pit Lane from any open grid · test loop, garage and trophy stands';
      case 'mission': return m && ((save.getFlag('kart.mission.'+id)?'★ ':'')+m.title+' · '+m.text);
      case 'battle': return 'Launch '+arena.value[1]+' from any open grid · '+['Pop balloons','Collect coins','Pop balloons','Bump the leader to steal the crown'][arena.value[0]]+' · 90 s';
      case 'timetrial': {
        const medal=['','Bronze','Silver','Gold'][save.getVar?.('kart.trial.'+id+'.'+speed.value[0])];
        return settings.staff?.[id]?(medal?'★ '+medal+' · ':'')+'Race three staff ghosts and your personal best':'Race your best ghost';
      }
      case 'gp': {
        const trophy=['gold','silver','bronze'].find(t=>save.getFlag('kart.cup.'+cup?.name+'.'+t));
        return (trophy?'Best trophy · '+trophy+'   /   ':'')+'Four races · finish the cup in the top three';
      }
      default:return 'Practice · cup points stay unchanged';
    }
  };
  const brief=mode.describe;
  if(fleet.length) mode.describe=id=>{
    const k=setup();
    const size=pilot()[2], d=size==='hefty'?1:size==='feather'?-1:0;
    const stat=x=>Math.min(10,Math.max(1,x));
    return (brief(id)||'')+' · Speed '+stat(k.speed+Math.max(d,0))+' / Accel '+stat(k.accel-d)+' / Handling '+stat(k.handling-d);
  };
  return {
    buttons: fleet.length?[mode,variant,kart,...(drivers.length?[driver]:[])]:[mode,variant],
    prepare(level) {
      const gate = level.parts.find(p => p.type === 'kart_gp_gate');
      if (!gate) return;
      const props = gate.props, cls = speed.value[0];
      props.cls = cls;
      const equip=()=>{
        if(!fleet.length)return;
        level.ext??={};
        const [,type,driver]=pilot();
        (level.ext.kart??={}).setup={...setup(),driver,type};
        // Include the chosen townsfolk model in the level's lazy part dependencies.
        if(type) level.parts.push({id:'pit-driver',type,pos:[0,-100,0],yaw:0,rot:0,scale:[1,1,1],props:{$hidden:true}});
      };
      equip();
      if (mode.value[0] === 'gp') {
        // Mid-cup starts retain the speed of the prior round, so points never disappear.
        if (props.round > 1 && !save.data.kartCups?.[props.cup+'/'+cls]?.[props.round-1]) {
          const prior = Object.keys(save.data.kartCups || {}).find(k =>
            k.startsWith(props.cup + '/') && save.data.kartCups[k][props.round-1]);
          if (prior) props.cls = prior.slice(props.cup.length+1);
        }
        return;
      }
      const choice=mode.value[0];
      Object.assign(props,{mode:choice==='timetrial'?'timetrial':'race',cup:'',next:'',round:1,ghost:true});
      if(choice==='paddock'){
        const id=level.id;
        Object.assign(level,structuredClone(settings.paddock),{id});
        equip();
        level.ext.kart.practice=true;
        const kart=level.parts.find(p=>isKartPiece(p.type));
        Object.assign(kart.props,level.ext.kart.setup,{$raceKart:true});
        level.parts=level.parts.filter(p=>!p.props?.$cup||['gold','silver','bronze'].some(t=>save.getFlag('kart.cup.'+p.props.$cup+'.'+t)));
        // Doors in Pit Lane start real cups, even when they point to this same grid.
        prefs.mode='gp';
        return;
      }
      if(choice==='battle') {
        const id=level.id;
        const a=structuredClone(arenas[arena.value[0]]);
        Object.assign(level,a,{id});
        level.settings.kits={...a.settings.kits,kart:true};
        const gate=level.parts.find(p=>p.type==='kart_battle_controller');
        if(gate) gate.props.cls='brisk';
        equip();
      }
      if(choice==='clean') props.items='none';
      if(choice==='sprint') props.laps=1;
      level.settings.objectives = [];
      level.ext ??= {};
      const cfg=level.ext.kart = {...level.ext.kart, practice:true};
      if(choice==='timetrial') cfg.staff=settings.staff?.[level.id];
      if(choice==='mission' && settings.missions?.[level.id]) {
        cfg.mission=settings.missions[level.id];
        const m=cfg.mission;
        Object.assign(props,{laps:m.solo?1:props.laps,racers:m.solo?1:8,winPlace:m.place,startBoost:true});
        if(m.solo || m.kind==='rank') props.items='none';
      }
      // Fixed pickups bypass the roulette preset. Remove those boxes as well.
      if(choice!=='battle' && (props.items==='none'||choice==='timetrial')) {
        level.parts=level.parts.filter(p=>!p.type.startsWith('kart_item_'));
      }
    },
  };
}
