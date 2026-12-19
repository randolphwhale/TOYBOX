// Model the results of three foraging days. Tool timing is tested separately in w3_home.
import { api, wait, go } from '../../gamebot/dsl.mjs';
const catchOne = (id) => api('kits.home.gotCatch',id,0,id.split('_')[0]);
const donate = api('kits.home.village.donateAll');
const sleep = api('kits.home.newDay','sleep');
const routes = {
  green: {
    steps:[wait(0.2),go([4,1,19]),
      catchOne('fish_dapple_minnow'),catchOne('bug_buttercup_flit'),donate,sleep,
      catchOne('bug_clover_hopper'),catchOne('find_thunderjaw_skull'),donate,sleep,
      catchOne('fish_clover_carp'),catchOne('find_thunderjaw_ribs'),donate,
      go([-2,1,26]),api('kits.home.town.celebrate')],
    expect:{cleared:true},
  },
};
for(const id of ['beach','wood','hill','market','garden','pippa','bramble','tock','juniper','dash','marigold','nimbus','wren','cobble','fennel','quill','sprocket','cottage','loft','longhouse','hall','shop']) {
  routes[id+':visit']={steps:[wait(0.2),go([0,1,3])],expect:{}};
}
export default routes;
