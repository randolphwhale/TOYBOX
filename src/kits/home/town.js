// Optional town progression. Each board reads the same home save.
const tasks = [
  ['fish','Land a fish'], ['bugs','Net a bug'], ['dug','Dig up a find'],
  ['sold','Sell an item'], ['chat','Chat with a neighbour'], ['harvested','Pick a crop'],
  ['gift','Give a gift'], ['placed','Place furniture'],
];
const fairs = [
  ['fish','Minnow Derby · Land three fish',3], ['bugs','Flutter Fair · Net four bugs',4],
  ['dug','Fossil Hunt · Unearth three finds',3], ['harvested','Harvest Supper · Pick six crops',6],
];
export function startTown(H, board) {
  const opt = board?.ent.part.props;
  if (!opt?.town) return;
  const { home, ctx } = H;
  const cycle = Math.max(1,Math.round(+opt.festivalDays || 7));
  if (!H.first('plot')) {
    if (!ctx.sky?.owns) ctx.clock?.configure?.({start:home.hour,dayLength:(+opt.dayMinutes || 20) * 60});
    if (home.wxToday && !ctx.sky?.ownsWeather) ctx.weather?.set?.(home.wxToday);
    for (const tool of ['home_rod','home_net','home_shovel','home_can']) {
      if (!ctx.equipment?.has?.(tool)) ctx.equipment?.give?.(tool);
    }
  }
  function dawn() {
    if (home.today?.day !== H.day) home.today = {day:H.day, base:{ ...home.stats }, paid:{}};
  }
  dawn(); H.onDay.push(dawn);
  H.town = {
    report() {
      const residents = Object.values(home.friends).filter(f => f.met).length;
      const decor = home.stats.placed || 0, donations = home.stats.donated || 0;
      const score = residents * 2 + donations * 3 + Math.min(12,decor);
      const ranks = [5,18,50,100], rank = 1 + ranks.filter(n => score >= n).length;
      const goals = Array.from({length:5},(_,i) => [...tasks[(H.day-1+i)%tasks.length],1,+opt.reward || 50]);
      if (H.day % cycle === 0) goals.unshift([...fairs[(H.day/cycle-1)%fairs.length],500]);
      return {rank, residents, decor, donations, score, next:ranks[rank-1],
        celebrate:rank >= 3 && opt.ceremony && !ctx.save?.data?.finished,
        goals:goals.map(([key,label,n,prize]) => {
          const count = (home.stats[key] || 0) - (home.today.base[key] || 0);
          return {label,count,n,prize,paid:!!home.today.paid[label]};
        })};
    },
    claim(i) {
      const g = this.report().goals[i];
      if (!g || g.paid || g.count < g.n) return false;
      home.today.paid[g.label] = true; H.addSparks(g.prize,'noticeboard'); H.sfx('coin'); H.commit();
      return true;
    },
    celebrate() { if (!this.report().celebrate) return false; H.commit(); ctx.game.win(); return true; },
  };
}
