// Derive tickets from best medals. Improving Bronze to Gold pays the difference,
// replaying the same win pays nothing, and old saves get credit automatically.
export const goals = {
  brick_bopper:[60,160,350], hop_lane:[4,9,18], star_shoo:[180,400,950],
  wiggle:[26,80,210], beat_tapper:[500,1600,5000], sky_stacker:[5,15,40],
  kite_mail:[30,90,210], parcel_pop:[45,120,300],
};
export const medals = ['','Bronze','Silver','Gold'];
export function rank(id,score) { return goals[id]?.filter(x=>score>=x).length || 0; }
const goods = [
  {key:'berry',name:'Berry Soda',category:'skin',price:1,colour:'#ff498a'},
  {key:'fizz',name:'Mint Fizz',category:'skin',price:3,colour:'#28e7bd'},
  {key:'sun',name:'Honeycomb',category:'skin',price:6,colour:'#ffb632'},
  {key:'orbit',name:'Orbit rings',category:'decor',price:2,colour:'#92e7ff'},
  {key:'gems',name:'Crystal lights',category:'decor',price:4,colour:'#cf96ff'},
  {key:'crown',name:'Golden crowns',category:'decor',price:8,colour:'#ffd94b'},
];
// One medal per game, even if the maker gives every room its own scoreboard.
// Practice keys use a different prefix and are intentionally excluded.
function rankedBest(save, id) {
  const scores = save?.data?.arcadeBest;
  if (!scores) return 0;
  let best = scores[id] || 0;
  const prefix = id + '|board:';
  for (const name of Object.keys(scores)) if (name.startsWith(prefix)) best = Math.max(best, scores[name] || 0);
  return best;
}
export function wallet(save) {
  const d=save?.data || {};
  const held=d.arcadePrizes || {};
  let earned=Object.values(d.medals || {}).reduce((n,m)=>n+({Bronze:1,Silver:2,Gold:3,Maker:4}[m]||0),0);
  for(const id of Object.keys(goals)) earned+=rank(id,rankedBest(save,id));
  const spent=goods.reduce((n,item)=>n+(held[item.key]?item.price:0),0);
  return {held,earned,left:Math.max(0,earned-spent)};
}
export function redeem(save,i) {
  const item=goods[i];
  if(!item || !save?.data) return false;
  const {held,left}=wallet(save);
  if(!held[item.key] && left<item.price) return false;
  held[item.key]=true;
  held[item.category]=held[item.category]===item.key?'':item.key;
  save.data.arcadePrizes=held;
  save.commit();
  return true;
}
export const paintFor = key => goods.find(x=>x.key===key)?.colour;
export function counter(save,games) {
  return {
    id:'prize_desk',title:'PRIZE DESK',color:'#ffd76b',blurb:'MEDALS EARN TICKETS. JUMP TO OPEN',
    init:()=>({page:0,i:0,error:0}),
    update(s,dt,p,a) {
      if(p.demo) return;
      s.error=Math.max(0,s.error-dt);
      if(p.right || p.left || p.b) {s.page=1-s.page;s.error=0;a.note(7);}
      if(s.page) return;
      if(p.down||p.up) {s.i=(s.i+(p.down?1:-1)+goods.length)%goods.length;s.error=0;a.note(4);}
      if(p.a) {
        if(redeem(save,s.i)) {a.sfx('powerup');s.error=0;}
        else {s.error=1.4;a.sfx('bump');}
      }
    },
    draw(s,g,a) {
      const {held,left}=wallet(save), {rect,text}=a;
      rect(g,0,0,160,144,'#191536');
      rect(g,0,0,160,22,'#383166');
      text(g,s.page?'RECORDS':'PRIZES',6,6,'#fff',2);
      text(g,left+' TICKETS',154,9,'#ffde76',1,'right');
      if(s.page) {
        games.forEach((game,i)=>{
          const y=26+i*12, score=rankedBest(save,game.id);
          rect(g,3,y,154,10,i%2?'#282449':'#332c5d');
          text(g,game.title,6,y+2,game.color);
          text(g,''+score,113,y+2,'#fff',1,'right');
          text(g,medals[rank(game.id,score)]||'-',153,y+2,'#ffda88',1,'right');
        });
      } else {
        goods.forEach((item,i)=>{
          const y=34+i*12+(i>=3?12:0), active=held[item.category]===item.key;
          if(i===0||i===3) text(g,i?'SHELF DECOR':'CABINET SKINS',6,y-9,'#b9afe6');
          rect(g,4,y,152,11,s.i===i?'#6853b8':'#342d5e');
          rect(g,7,y+2,7,7,item.colour);
          text(g,item.name,18,y+3,'#fff');
          text(g,active?'ON':held[item.key]?'OWNED':item.price+' TIX',151,y+3,'#ffde76',1,'right');
        });
        text(g,s.error?'WIN MORE MEDALS':'UP/DOWN CHOOSE   JUMP BUY/TOGGLE',80,122,s.error?'#ff8066':'#fff',1,'center');
      }
      text(g,s.page?'< PRIZES >':'< RECORDS >',80,134,'#80f9d8',1,'center');
    },
  };
}
