import {drivers,paddock} from './paddock.js';
import garage from './garage.js';
import { mission, arenas } from './events.js';
import staff from './staff.js';
import { showcaseLevel } from '../_shared/showcase.js';
import { LevelBuilder } from '../_shared/build.js';

export const meta = { id: 'tb-grandprix', title: 'Toybox Grand Prix' };
const cups = [
  ['Acorn', 'Kart Race: Clover Loop', 'Kart Time Trial: Trophy Park', 'Picnic Run', 'Sandal Coast'],
  ['Clover', 'Kart Race: Pebble Ring', 'Wobble Meadows: Windmill Whirl', 'Crumb: Sunday Roast Raceway', "Champions' Circuit"],
  ['Brass', 'Brasswater Gulch: Canyon Run', 'Thunderfern Valley: Stampede Run', 'Brinebeard Bay: Low Tide Lap', 'Copper Kettle'],
  ['Lantern', 'Gloomwick Hollow: Midnight Manor', 'Paperfold Kingdom: Origami Overpass', 'Sunscript Dunes: Solstice Sprint', 'Emberhold: Grimgate Gauntlet'],
  ['Comet', 'Voltage City: Rush Hour Ring', 'Starhopper: Ringside Run', 'Frostfiddle Peaks: Yodelhorn Descent', 'Northlight Bend'],
  ['Crown', 'Big Stomp Boulevard: Rush Hour Rampage', 'Cogwork Carnival: Calliope Loop', 'Cloudcastle Cadets: Jetstream Jubilee', 'Bell Tower Switchbacks'],
];
const circuits = {
  'Copper Kettle': ['sunset', [[0,0.3,0],[0,0.9,42],[20,1.35,62],[52,3,60],[72,4,36],[56,2,16],[30,1.45,12],[30,1.1,-12],[60,1.1,-28],[50,1.1,-56],[12,1.1,-48]]],
  'Northlight Bend': ['night', [[0,0.35,0],[0,0.9,40],[-20,3,70],[-56,6,72],[-92,3,38],[-84,1.35,6],[-58,1.1,14],[-44,2,38],[-22,3,30],[-34,5,-14],[-60,5,-38],[-38,1.5,-68],[0,1.1,-42]]],
  'Bell Tower Switchbacks': ['day', [[0,0.3,0],[0,0.95,50],[28,3,80],[66,7,68],[82,10,40],[62,8,20],[40,5,38],[22,4,18],[48,2,-8],[86,2,-4],[104,6,-38],[78,8,-64],[52,4,-42],[34,1.45,-64],[4,1.15,-50]]],
};
function ribbon(name, sky, pts) {
  const b = new LevelBuilder(name, {sky});
  const line = 1+pts[0][1]; // the road's height at the line. He waits on the road, in front of the karts
  b.start([-2,line+.45,-2]);
  b.add('ground_slab',[0,0,0],{scale:[24,1,22]});
  b.add('terrain_ribbon',[0,1,0],{props:{name,profile:'track',preset:'custom',pts,closed:true,width:14,thick:.6,autoBank:24,supports:'fill',smooth:true}});
  b.add('kart_gp_gate',[0,line+.05,0],{props:{trackName:name}});
  b.add('kart_grandstand',[-14,1,8],{yaw:90});
  b.add('kart_lap_board',[10,1,12]);
  for (let i=1;i<pts.length;i+=2) {
    const [x,y,z]=pts[i], [u,v,w]=pts[(i+1)%pts.length];
    const yaw=Math.atan2(u-x,w-z)*180/Math.PI;
    const box=i%4===1;
    b.add(box?'kart_item_row':'kart_coin_line',[(x+u)/2,1.6+(y+v)/2,(z+w)/2],{yaw:yaw+(box?90:0),props:box?{count:4,spacing:2.6}:{count:5,shape:'zigzag'}});
  }
  return b.level();
}
async function course(name) {
  if (circuits[name]) return ribbon(name,...circuits[name]);
  if (name === 'Picnic Run' || name === 'Sandal Coast') {
    const l = await showcaseLevel('Kart Grand Prix: Acorn Cup');
    const road = l.parts.find(p=>p.type==='terrain_ribbon' && p.props.name===name);
    return ribbon(name,'day',road.props.pts);
  }
  return showcaseLevel(name);
}
export async function buildGame({makeGame}) {
  const levels = {}, worlds = [], unlocks = [], missions = {};
  for (const [i,[title,...tracks]] of cups.entries()) {
    const cup = title + ' Cup', id = title.toLowerCase();
    const ids = tracks.map((_,j)=>id+'-'+(j+1));
    worlds.push({id,name:cup,levels:ids,select:'order',chain:true});
    if (i) unlocks.push({target:id,needs:{world:worlds[i-1].id}});
    for (const [j,track] of tracks.entries()) {
      const l = await course(track);
      const gate = l.parts.find(p=>/^kart_(race_controller|time_trial_gate|gp_gate)$/.test(p.type));
      gate.type='kart_gp_gate';
      Object.assign(gate.props,{mode:'gp',cup,round:j+1,next:ids[j+1] || '',autoStart:true,racers:8,laps:i<2?2:3,difficulty:3+i,rival:''});
      l.name=gate.props.trackName;
      l.settings.objectives=[{type:'race',label:'Finish '+l.name}];
      l.settings.kits={...l.settings.kits,kart:true};
      const road = l.parts.find(p=>/^kt_|^terrain_ribbon/.test(p.type));
      const point = road.props?.pts?.find(q => Math.hypot(q[0],q[2])>20);
      const line = point ? road.pos.map((v,i)=>v+point[i]) :
        l.parts.find(p=>/^kt_/.test(p.type) && Math.hypot(p.pos[0]-gate.pos[0],p.pos[2]-gate.pos[2])>20)?.pos || road.pos;
      (l.ext??={}).editor={notes:[
        {id:'grid',title:cup,at:gate.pos,text:'The cup name joins four grids. Round '+(j+1)+(j===3?' closes the standings.':' points to '+ids[j+1]+' in Next race level.')},
        {id:'line',title:'Racing line',at:line,text:road.type==='terrain_ribbon'?'Move the ribbon handles to change the racing line. Leave a straight before the start for all eight grid slots.':'Snap the exit socket to the next road. Keep both widths equal so the outside lane stays open.'}
      ]};
      levels[ids[j]]=l;
      missions[ids[j]]=mission(4*i+j);
    }
  }
  return makeGame({...meta,author:'Toybox',rev:3,levels,worlds,unlocks,saveSlots:3,systems:{kart:{selectRace:true,paddock:paddock(worlds),drivers,garage,missions,staff,arenas:await arenas()}}});
}
