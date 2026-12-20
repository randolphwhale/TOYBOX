// stomp Wave 4 cards + cosy data (src/systems/kitdata.js registries; kits read them lazily):
//   six Legendary cards for the cards kit (appended to the stomp set), six signature "Toy City" furniture pieces that join the home kit's
//   20-piece Tiny Town set (kit_home.js 'tinytown'), and the stomp loot tables (registered for every level by the index).
// The home kit already has the stomp fish (Gutter Guppy, Hydrant Trout, Sewer Gar, Harbour Titan) and bugs (Pavement Ant, Taxi Wasp,
// Skyscraper Spider, Kaiju Moth); one extra of each is added here.
import { defineLegendCard, defineFurniture, defineFish, defineBug } from '../../systems/kitdata.js';
import {mergeByMaterial} from '../../parts/homeMerge.js';
import { C, ball, cylC, coneC, at, windows } from './models.js';

export const LEGENDS = [
  defineLegendCard('stomp', { id: 'stomp_legend_titan_bot_five', name: 'Titan-Bot Five', cost: 9, power: 9, hp: 12, keyword: 'Combine', text: 'Costs 1 less for each Corps vehicle toy you have in play. When played, those vehicles join it (+1 power each).', art: 'stomp_titan_bot_five', kw: { armour: 1 }, flavour: 'Five vehicles, one terrible idea.' }),
  defineLegendCard('stomp', { id: 'stomp_legend_crankshaft', name: 'Colonel Crankshaft', cost: 6, power: 5, hp: 8, keyword: 'Mobilise', text: 'When played, summons a 1/1 Corps Trooper in every empty slot of your row.', art: 'stomp_crank_walker', flavour: 'He has a plan. The plan is tanks.' }),
  defineLegendCard('stomp', { id: 'stomp_legend_mega_mungo', name: 'Mega Mungo', cost: 8, power: 8, hp: 10, keyword: 'Rampage', text: 'Each time an enemy toy is defeated, Mega Mungo gains +1 power for the rest of the game.', art: 'stomp_boss_mega_mungo', kw: { trample: 1 }, flavour: 'Wind him up and stand well back.' }),
  defineLegendCard('stomp', { id: 'stomp_legend_gridlock', name: 'Gridlock', cost: 5, power: 3, hp: 9, keyword: 'Jam', text: 'Enemy toys cannot move to another slot while Gridlock is in play.', art: 'stomp_boss_gridlock', kw: { guard: 1 }, flavour: 'Honk all you like. Nobody is going anywhere.' }),
  defineLegendCard('stomp', { id: 'stomp_legend_minim', name: 'Professor Minim', cost: 4, power: 2, hp: 5, keyword: 'Shrink', text: 'When played, set an enemy toy\'s power to 1 until your next turn.', art: 'stomp_boss_minim', kw: { zap: 1 }, flavour: 'Size is a state of mind. Mostly hers.' }),
  defineLegendCard('stomp', { id: 'stomp_legend_key_to_the_city', name: 'Key to the City', cost: 3, power: 0, hp: 6, keyword: 'Evacuate', text: 'Return one of your damaged toys to your hand, fully healed. Draw a card.', art: 'stomp_city_seal', flavour: 'The Mayor hands it to whoever stops the stomping. Or does the most of it.' }),
].filter(Boolean);

// ------------------------------------------------------------------ "Toy City" signature furniture (joins the Tiny Town set)
const F = (o) => defineFurniture('stomp', { set: 'tinytown', accent: 0xe84a4a, ...o, tags: ['stomp', 'toy city', ...(o.tags || [])] });
// Mattress on the upper deck. Double doors and a brass ladder stay on
// opposite sides, with a divided windscreen and a striped radiator up front.
function busBed(kit){
  const g=kit.group();
  function panel(w,h,d,color,x,y,z,r=0){
    g.add(at(r?kit.roundedBox(w,h,d,r,color):kit.box(w,h,d,color),x,y,z));
  }
  panel(1.431,.874,2.265,C.red,0,.201,0,.096);
  panel(1.389,.071,2.292,C.cream,0,.203,0,.026);
  panel(1.462,.071,2.266,C.ink,0,.434,0,.025);
  panel(1.451,.047,2.282,C.lemon,0,.917,0,.021);
  panel(1.429,.115,2.193,C.cream,0,1.046,0,.051);
  panel(1.367,.062,1.538,C.mint,0,1.143,.311,.024);
  panel(1.247,.116,.451,C.white,0,1.142,-.785,.054);
  for(const z of [-.264,.663,.753])panel(1.329,.011,.046,C.cream,0,1.198,z);
  for(const side of [-1,1]){
    for(const z of [-.721,.721]){
      g.add(at(cylC(kit,.216,.216,.13,C.ink,14),.716*side,.216,z,0,0,Math.PI/2));
      g.add(at(cylC(kit,.107,.107,.133,C.cream,10),.724*side,.216,z,0,0,Math.PI/2));
      g.add(at(cylC(kit,.053,.053,.138,C.red,10),.728*side,.216,z,0,0,Math.PI/2));
    }
    panel(.018,.367,2.053,C.ink,.715*side,.498,0);
    for(let j=0;j<5;j++)panel(.022,.303,.352,C.glass,.719*side,.531,(j-2)*.397);
    panel(.596,.366,.043,C.ink,.31*side,.492,1.119);
    panel(.531,.299,.026,C.glass,.307*side,.526,1.139);
    panel(.112,.031,.019,C.white,.464*side,.747,1.148);
    g.add(at(cylC(kit,.093,.093,.052,C.ink,14),.512*side,.374,1.125,Math.PI/2));
    g.add(at(cylC(kit,.064,.064,.057,C.lemon,12),.512*side,.374,1.147,Math.PI/2));
    panel(.127,.018,.022,C.hazard,.512*side,.319,-1.126);
    panel(.056,.625,.064,C.hazard,-.753,.418,.191*side);
    panel(.041,.688,.261,C.ink,.716,.234,.169*side);
    panel(.047,.581,.218,C.glass,.717,.273,.17*side);
  }
  for(let j=0;j<3;j++){
    panel(.064,.042,.377,C.lemon,-.757,.481+.217*j,0);
    panel(.472,.028,.048,C.ink,0,.304+.044*j,1.134);
  }
  panel(.684,.161,.063,C.ink,0,.887,1.131,.025);
  panel(.397,.044,.062,C.hazard,.061,.948,1.14);
  panel(.079,.084,.056,C.hazard,-.241,.924,1.147);
  panel(1.381,.085,.122,C.steel,0,.192,1.127,.034);
  return mergeByMaterial(g);
}
function manhole(kit){
  const g=kit.group(),lid=kit.group();lid.name='animManhole';g.add(lid);
  g.add(kit.cyl(.696,.699,.018,C.hazard,32));
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6;
    g.add(at(kit.box(.123,.003,.074,C.ink),.646*Math.sin(a),.017,.646*Math.cos(a),0,a));
  }
  lid.add(at(kit.cyl(.594,.605,.021,C.ink,24),0,.009,0));
  lid.add(at(kit.cyl(.532,.545,.008,C.steelDark,24),0,.028,0));
  for(let i=-2;i<=2;i++){
    lid.add(at(kit.box(.931-.074*i*i,.005,.053,C.ink),0,.034,i*.158));
  }
  for(const a of [-1,1])lid.add(at(kit.box(.038,.005,.741,C.steel),a*.175,.0343,0));
  mergeByMaterial(lid);return mergeByMaterial(g);
}

function modelCity(kit){
  const g=kit.group();
  g.add(at(kit.roundedBox(1.6,.082,1.1,.031,C.trunk),0,.72,0));
  for(const x of [-.72,.72])for(const z of [-.47,.47]){
    g.add(at(kit.box(.082,.724,.082,C.trunk),x,0,z));
    g.add(at(kit.box(.112,.074,.112,C.steelDark),x,0,z));
  }
  g.add(at(kit.box(1.488,.022,.996,C.grass),0,.802,0));
  for(const side of [-1,1]){
    g.add(at(kit.box(1.479,.005,.092,C.asphalt),0,.823,side*.163));
    g.add(at(kit.box(.13,.004,.989,C.asphalt),side*.248,.823,0));
    for(let i=-5;i<=5;i++)g.add(at(kit.box(.069,.003,.009,C.cream),.133*i,.828,side*.163));
  }
  const cols=[C.pink,C.mint,C.sky,C.lemon,C.lilac];
  for(let i=0;i<9;i++){
    const tower=kit.group();tower.name='animTown';
    const x=(i%3-1)*.476,z=((i/3|0)-1)*.314;
    tower.position.set(x,.825,z);
    const h=.092+(i*7%5)*.032;
    tower.add(kit.box(.228,h,.177,cols[i%5]));
    tower.add(at(kit.box(.194,.023,.142,C.steelDark),0,h,0));
    if(i%2)tower.add(at(kit.box(.103,.019,.056,C.cream),.026,h+.023,0));
    for(let j=0;j<2;j++)tower.add(at(kit.box(.15,.019,.179,C.cream),0,h-.051*j-.028,0));
    mergeByMaterial(tower);g.add(tower);
  }
  return mergeByMaterial(g);
}

function kaiju(kit){
  const g=kit.group();
  const shape=(x,y,z,w,h,d,c)=>{
    const a=ball(kit,.5,c,undefined,10);
    a.scale.set(w,h,d);g.add(at(a,x,y,z));return a;
  };
  shape(0,.185,0,.54,.37,.532,C.green);
  shape(0,.288,.066,.416,.14,.431,C.belly);
  shape(0,.445,-.172,.482,.482,.211,C.green);
  shape(0,.594,-.122,.384,.305,.265,C.green);
  shape(0,.56,-.006,.239,.091,.139,C.belly);
  for(const side of [-1,1]){
    shape(side*.225,.283,.03,.14,.236,.202,C.greenDark).rotation.x=-.545;
    shape(side*.159,.066,.178,.166,.123,.166,C.greenDark);
    shape(side*.076,.636,-.009,.086,.094,.036,C.cream);
    shape(side*.076,.639,.009,.04,.054,.028,C.ink);
    shape(side*.037,.571,.056,.018,.013,.011,C.ink);
    g.add(at(coneC(kit,.043,.103,C.purple,6),side*.139,.691,-.144,0,0,-side*.393));
    for(let j=-1;j<=1;j++)shape(side*.159+.047*j,.067,.247,.029,.026,.045,C.cream);
  }
  g.add(at(coneC(kit,.064,.116,C.purple,6),0,.734,-.182,-.157));
  return mergeByMaterial(g);
}
export const FURNITURE = [
  F({ id: 'stomp_bus_bed', label: 'Bus Bed', size: [1.6, 1.3, 2.4], layer: 'floor', verb: 'sleep', price: 2200, desc: 'Sleep on the quilted top deck of this double-decker city bus.',
    build:busBed }),
  F({ id: 'stomp_traffic_light_lamp', label: 'Traffic-Light Lamp', size: [0.5, 1.8, 0.5], layer: 'floor', verb: 'light', price: 900, desc: 'A floor lamp that cycles red, amber and green. Switch it on for a cosy glow',
    build: (kit) => { const g = kit.group(); g.add(cylC(kit, 0.25, 0.25, 0.08, C.ink, 14)); g.add(at(kit.box(0.08, 1.1, 0.08, C.ink), 0, 0, 0)); g.add(at(kit.roundedBox(0.35, 0.7, 0.3, 0.06, C.hazard), 0, 1.1, 0));
      const lit=kit.group(),signals=kit.group();lit.name='glowLamp';signals.name='animLights';
      lit.add(signals);g.add(lit);
      [0xff3b3b,0xffc61a,0x45e06a].forEach((c,i)=>{
        const y=1.68-i*.21;
        g.add(at(ball(kit,.087,C.ink),0,y,.145));
        const bulb=at(ball(kit,.074,c,{emissive:c,emissiveIntensity:.9}),0,y,.169);
        bulb.visible=i===0;signals.add(bulb);
      });
      return g; } }),
  F({ id: 'stomp_monorail_shelf', label: 'Monorail Shelf Train', size: [1.8, 1.4, 0.4], layer: 'floor', verb: 'display', price: 1600, top: 1.28, desc: 'A toy monorail shuttles under the top shelf. Use the clear surface for small keepsakes',
    build: (kit) => { const g = kit.group(); for (const y of [0, 0.6, 1.2]) g.add(at(kit.box(1.8, 0.08, 0.4, C.steel), 0, y, 0)); for (const sx of [-1, 1]) g.add(at(kit.box(0.06, 1.28, 0.4, C.steelDark), sx * 0.87, 0, 0));
      g.add(at(kit.box(1.7,.04,.06,C.ink),0,1.16,0));
      const train=kit.group();train.name='animRail';g.add(train);
      for(let i=-1;i<=1;i++){
        const x=i*.286;
        train.add(at(kit.box(.046,.031,.046,C.ink),x,1.13,0));
        train.add(at(kit.roundedBox(.271,.147,.128,.034,i?C.red:C.sky),x,.987,0));
        train.add(at(kit.box(.219,.038,.136,C.glass),x,1.054,0));
      }
      return g; } }),
  F({ id: 'stomp_manhole_rug', label: 'Manhole Trapdoor Rug', size: [1.4, 0.04, 1.4], layer: 'rug', verb: 'bounce', price: 1200, desc: 'A striped springboard. Use the lid to launch, or set it to pop on step or landing.',
    build:manhole }),
  F({ id: 'stomp_city_model_table', label: 'City Model Table', size: [1.6, 1.1, 1.1], layer: 'floor', verb: 'toy', price: 2600, desc: 'An architect\'s table with a whole tiny Big Stomp Boulevard on it. Land on the towers to send a ripple down the streets.',
    build:modelCity }),
  F({ id: 'stomp_kaiju_plush', label: 'Kaiju Plush', size: [0.6, 0.8, 0.6], layer: 'floor', verb: 'sit', price: 700, desc: 'A squishy green kaiju beanbag with felt spikes. Flop into it',
    build:kaiju }),
].filter(Boolean);

// ------------------------------------------------------------------ one more fish and bug for the home kit
export const CRITTERS = [
  defineFish('stomp', { name: 'Fountain Carp', hab: 'pond', when: 'day', pat: 'tugger', size: 3, cm: [25, 60], color: 0xffa040, value: 70, fact: 'Lives in the Fountain Plaza and eats the coins people throw in for luck.' }),
  defineBug('stomp', { name: 'Neon Firefly', cls: 'flutter', host: 'lamp', when: 'night', color: 0xd08cff, value: 90, fact: 'Flashes in time with the shop signs. Nobody knows who copied whom.' }),
].filter(Boolean);

// ------------------------------------------------------------------ loot tables (rpg kit lookup: level.ext.rpg.loot, then these)
export const LOOT = {
  stomp_crate: { label: 'Supply crate', rolls: 2, guaranteed: [{ give: 'heart_tonic', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 40, n: [5, 12] }, { give: 'fuse_bomb', w: 20, n: [1, 2] }, { give: 'gear:@stomp', w: 15 }, { give: 'table:pantry', w: 25 }] },
  stomp_vault: { label: 'City Hall vault', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@stomp', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [15, 30] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@stomp', w: 20 }, { give: 'table:potions', w: 15 }] },
  stomp_rubble: { label: 'Rubble pile', rolls: 1, entries: [{ give: 'sparks', w: 60, n: [2, 6] }, { give: 'heart_tonic', w: 30, n: [1, 1] }, { give: 'table:potions', w: 10 }] },
};
