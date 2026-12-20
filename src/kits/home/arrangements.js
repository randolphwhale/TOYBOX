// A layout is an ordered list so that a tabletop is resolved after its
// support. At both first entry and preview use the normal placement solver,
// including its oriented footprints, windows, door approaches and room below.
import {furn} from '../../parts/kit_home.js';
import {makeRecord,solve} from './layout.js';
import {recordHand} from './storage.js';

// Second floor plans for shallow houses and short plots. Keep the same
// inventory and a walkable aisle between service and preparation counters.
const shallow={
  bakery:[[-3.14,.72],[-1.81,.72],[-3.22,-1.21],[-2.03,-1.22],[-.62,-1.22],[2.22,0],[2.22,1],[2.22,-1],[3.2,1.19]],
  lounge:[[0,0],[0,-1.28],[0,-.14],[0,-.14],[3,-1.31],[-2,-1.32],[2.32,.15]],
  workshop:[[-2.1,-1.29],[-2.1,-.37],[.89,-1.39],[2.34,-1.27],[2.87,.61]],
  starter:[[-3.09,-1.7],[0,-1.98],[.8,-1.98],[0,-1.98],[3.12,-2.28],[0,.54],[3,1.5]],
  cosy:[[-3.09,-1.72],[-1.98,-2.35],[-1.98,-2.35],[0,-.51],[0,-2.28],[0,-.51],
    [.4,-.51],[-1.2,-.51],[1.2,-.51],[3.38,-2.36],[3.09,-.76],[3.13,1.86],[-2.67,1.96]]
};
export function planLayout(z,name,rows,{zones,limit,source}){
  const outside=name==='starter'||name==='cosy';
  const fit=outside?z.D<8.5||z.W<9:z.D<5;
  const records=[],picks=[],storage=[];
  for(const [i,[id,u,v,yaw,top]] of (rows||[]).entries()){
    const f=furn(id);
    if(!f)return {why:'Missing furniture • '+id};
    const [x,d]=fit&&shallow[name]?.[i]||[u,v];
    const row=source?.(f);
    if(row?.why)return row;
    const hand=row?.rec?recordHand(row.rec):{};
    const s=solve(z,f,x,d,yaw,{items:records,zones,hand});
    const why=records.length>=limit?'This arrangement exceeds the piece limit':
      !s.ok?f.label+' • '+s.why:
      top&&!s.host?f.label+' needs its table':
      Math.abs(x-s.x)>.25||Math.abs(d-s.z)>.25?f.label+' needs a larger space':'';
    if(why){
      // Previews must fit in full. A maker can begin with an even smaller
      // room. Keep every unplaced gift in that room's storage in that case.
      if(source)return {why};
      storage.push(makeRecord(f,x,z.floorY,d,yaw));continue;
    }
    records.push(s.records[0]);picks.push(row);
  }
  return {records,picks,storage};
}
