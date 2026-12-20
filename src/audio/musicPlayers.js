// A listener can turn around halfway through a long fade. Keep the source
// running at its original phase until the fade finishes. Re-entry recalls
// that same player, without starting another oscillator graph for the zone.
export function musicPlayers(limit){
  const active=new Map(),tails=new Map();
  let starts=0,returns=0;
  function stop(key,player){
    clearTimeout(player.timer);
    active.delete(key);tails.delete(key);
    player.end();
  }
  return {
    get size(){return active.size+tails.size},
    stats(){
      return {active:active.size,fading:tails.size,starts,returns};
    },
    take(key,id,start){
      let player=active.get(key)||tails.get(key);
      if(player&&player.id!==id){
        stop(key,player);
        player=null;
      }
      if(!player){
        player=start();
        if(!player)return null;
        player.id=id;starts++;
      }else if(tails.delete(key)){
        clearTimeout(player.timer);
        player.level=null;returns++;
      }
      active.set(key,player);
      return player;
    },
    keep(keys,duration,power=false){
      for(const [key,player] of active){
        if(keys.has(key))continue;
        const seconds=duration(key,player);
        if(!(seconds>0)||!player.end.place){stop(key,player);continue}
        active.delete(key);
        player.end.place(0,player.pan,seconds,power);
        player.timer=setTimeout(()=>{
          if(tails.get(key)===player)stop(key,player);
        },seconds*1000+12);
        tails.set(key,player);
        // At most one outgoing theme or four outgoing positional sources.
        // A third, unrelated destination retires the oldest previous player.
        if(tails.size>limit)stop(...tails.entries().next().value);
      }
    },
    clear(){
      for(const [key,player] of active)stop(key,player);
      for(const [key,player] of tails)stop(key,player);
    }
  };
}
