// Sections multiply geometry even when render batching shares a draw.
// Spend the part's existing triangle limit across the full authored run.
// Scales, section count, distances and collision shapes never depend on it.
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {TRI_BUDGET} from '../core/constants.js';

export function sectionBudget(part) {
  const count=Math.min(16,Math.max(1,Math.floor(+part.props?.sectionCount||1)));
  return Math.floor(TRI_BUDGET.max/count);
}

// An edge with two segments costs 300 triangles, one with one segment
// costs 108. Use planar faces only on closely repeated small details.
export function trimBox(kit,budget,w,h,d,r,c) {
  if (budget>=300) return kit.roundedBox(w,h,d,r,c);
  if (budget<108) return kit.box(w,h,d,c);
  r=Math.min(r,w/2-.001,h/2-.001,d/2-.001);
  if (r<=0) return kit.box(w,h,d,c);
  const geo=new RoundedBoxGeometry(w,h,d,1,r).translate(0,h/2,0);
  geo.userData.rounded={w,h,d,r,segments:1};
  return kit.mesh(geo,c);
}
