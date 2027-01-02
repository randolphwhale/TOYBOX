// One list for the opening controls, the context strip and Pause. Each row
// refers to actions, so device changes and per-context bindings stay live.
import { glyphInfo } from '../../input/glyphs.js';

const four = ['up','left','down','right'];
const titles = { ladder:'Ladder', net:'Net', pole:'Pole', bars:'Overhead bars', rope:'Rope' };
const vertical = ['up','down'], across = ['left','right'];

export function movementGuide(p) {
  if (!p || p.dead || p.mounted) return null;
  if (p.state==='climb') return {context:'climb',title:'Pulling up',rows:[],hints:[]};
  const ledge = p.state === 'ledge', climb = p.isClimbing;
  const swim = p.stateClass === 'swim' || p.isSwimming;
  if (!ledge && !climb && !swim) return null;
  const context = swim ? 'swim' : 'climb', rows = [], hints = [];
  const enabled = name => p.moveEnabled?.(name) !== false;
  const bound = key => !glyphInfo(key,{context}).unbound;
  const move = (label,keys) => rows.push([label,keys]);
  const button = (key,label,hint=true) => {
    if (!bound(key)) return;
    rows.push([label,[key]]);
    if (hint) hints.push([key,label.toLowerCase()]);
  };
  let title;
  if (swim) {
    const sub = p.swimSub || 'surface', deep = sub !== 'surface', edge = p.swimEdge;
    title = sub === 'blob' ? 'Floating water' : deep ? 'Underwater' : 'Swimming';
    move('Swim',four);
    // what a press would do right now
    if (p.swimHop && enabled('waterJump')) button('jump','Hop out');
    else if (edge !== 'top') button('jump','Rise');
    button('crouch',edge === 'under' ? 'Drop out' : edge === 'top' ? 'Dive under' : 'Sink');
    if (p._unarmed?.() === false) button('attack',p.loadout?.carry?.item ? 'Put down' : 'Attack',false);
    if (enabled('swimDash')) button('spin','Swim dash');
    button('action','Interact',false);
  } else if (ledge) {
    title = 'Ledge';
    move('Shimmy',across);
    if (enabled('jump')) button('jump','Pull up');
    button('dive','Let go');
    button('crouch','Drop');
  } else {
    const C = p.climb, k = C?.kind, bars = k === 'bars';
    const perch = p.state === 'polePerch', over = p.state === 'climbUp';
    title = perch ? 'Pole top' : titles[k] || 'Climbing';
    if (perch) {
      move('Turn',across); move('Climb down',['down']);
    } else if (bars) move('Traverse',four);
    else if (!over) {
      move('Climb',vertical);
      if (k !== 'ladder') move(k === 'pole' ? 'Turn' : k === 'rope' ? 'Pump' : 'Traverse',across);
      else if (enabled('climbLeap')) move('Aim leap',across);
    }
    if (enabled('climbLeap') && (!over || (C?.top?.pole && !C.top.down))) {
      button('jump',bars ? 'Swing off' : perch || over ? 'Pole jump' : C?.canHop ? 'Hop up' : 'Jump off');
    }
    if (!over) button('crouch',bars ? 'Drop' : 'Slide down',!bars);
    button('dive','Let go');
    if (k === 'net' && !over && enabled('spin')) button('spin',C.crossable ? 'Spin through' : 'Spin');
  }
  return { title, context, rows, hints };
}
