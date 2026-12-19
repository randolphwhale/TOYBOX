// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_home.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerCommand } from '../../editor/tools/registry.js';
// one-click starter (editor command palette: "New cosy home"): plot + pond + garden + shop + villager around the camera target
export function starterParts(at = [0, 0, 0]) {
  const [x, y, z] = at; const P0 = (type, dx, dz, o = {}) => ({ type, pos: [x + dx, y, z + dz], rot: 0, yaw: o.yaw || 0, scale: [1, 1, 1], props: o.props || {} });
  return [P0('home_plot', 0, 0, { props: { layout: 'starter' } }), P0('home_mailbox', 6.5, 5.5), P0('home_garden_bed', 0, 8), P0('home_fishing_spot', 12, 3), P0('home_bug_spot', 10, -5),
    P0('home_shop', -11, 0, { yaw: 90, props: { name: 'General Store', preset: 'general' } }), P0('home_shop', -11, 6, { yaw: 90, props: { name: 'Furniture', preset: 'furniture' } }), P0('home_villager', 4, 10, { props: { name: 'Pippa' } }), P0('home_noticeboard', -6, 10)];
}
try {
  registerCommand({ id: 'home.starter', label: 'New cosy home (plot, garden, pond, shops, villager)', group: 'Build', icon: 'home', keywords: 'home cosy house plot decorate fishing garden village starter template',
    run: (ed) => { const t = ed?.cam?.target; const parts = starterParts(t ? [Math.round(t.x), Math.round(t.y), Math.round(t.z)] : [0, 0, 0]); const added = ed?.addParts?.(parts, 'New cosy home'); ed?.ui?.toast?.(added?.length ? 'A cosy home! Press play and step into the plot to decorate' : 'Could not place the starter', added?.length ? 'good' : 'bad', 2400); } });
} catch (e) { /* headless */ }
