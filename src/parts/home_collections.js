// Each line pairs a hand-built centrepiece with three or four functional
// structures. The three colourways are applied separately to every model.
export const COLLECTIONS={
  spring:['Rain Garden',0xeb8ba6,'clover'],
  summer:['Beach Club',0x399fd3,'cabin'],
  autumn:['Harvest Fair',0xcc6536,'ember'],
  winter:['Snow Market',0x80bfdd,'chalet'],
  everyday:['Everyday Living',0x819f7d,'base'],
  luxury:['Grand Hotel',0xc29846,'brass'],
  odd:['Curiosity Shop',0xa471de,'manor'],
  village:['High Street',0xcf5851,'nook'],
};
const themes={
  spring:'Blossom:flowers Seedling:sprout Duckling:duck Tulip:tulip Dewdrop:drop Lilypond:lily Rabbit:rabbit Ladybird:bug',
  summer:'Melon:melon Lemon:lemon Pineapple:pineapple Sunburst:sun Beach:parasol Lighthouse:beacon Sundae:ice Sailboat:boat',
  autumn:'Pumpkin:pumpkin Maple:leaf Acorn:acorn Cider:apple Corn:corn Fox:fox Morel:mushroom Chestnut:nut',
  winter:'Snowman:snowman Gingerbread:house Spruce:tree Parcel:gift Cocoa:mug Penguin:penguin Snowflake:flake Bell:bell',
  everyday:'Tea:pot Laundry:laundry Biscuit:cookie Library:book Wool:yarn Sketch:pencil Tomato:tomato Daisy:daisy Radio:radio Pup:dog Cat:cat Cheese:cheese Breakfast:egg Rain:cloud Garden:cactus Cherry:cherry',
  luxury:'Royal:crown Opera:piano Sapphire:gem Champagne:glass Orchid:orchid Porcelain:vase Perfume:perfume Velvet:bow',
  odd:'Lunar:moon Cyclops:eye Tentacle:octo Saturn:planet Alien:alien UFO:saucer Volcano:lava Jellyfish:jelly',
  village:'Pie:pie Bread:loaf Flour:flour Dish:rack Honey:honey Produce:crate Post:mail Pretzel:pretzel'
};
const forms={
  stand:['Counter',1.28,1.16,.82,'floor','cook'],
  lamp:['Lantern',.64,1.78,.64,'floor','light'],
  toy:['Music Box',.58,.60,.58,'surface','music'],
  cart:['Market Cart',1.8,2.08,1.04,'floor','daily'],
  cupboard:['Cupboard',1.3,1.95,.65,'floor','store'],
  sign:['Wall Sign',1.35,.9,.24,'wall','forecast'],
  bench:['Settee',2,1.18,.9,'floor','sit'],
  shelf:['Shelves',1.32,1.65,.65,'floor','display'],
  swing:['Mobile',1.25,.9,1.25,'ceiling','toy'],
  spring:['Jump Pad',1.44,.53,1.44,'floor','bounce'],
  bath:['Soaking Tub',1.95,1.1,1.3,'floor','bath'],
  table:['Side Table',1.04,.8,.82,'floor','',.8],
  mailbox:['Letterbox',.78,1.46,.62,'floor','mail'],
  tiny:['Keepsake',.6,.5,.6,'surface','save'],
  round:['Footstool',.8,.7,.8,'floor','sit'],
  clock:['Mantel Clock',.98,.91,.54,'surface','clock'],
  fountain:['Fountain',1.3,1.5,1.3,'floor','bath'],
  pet:['Pet Bed',1.24,.53,.95,'floor','petcare'],
  trellis:['Trellis',1.44,2.18,.48,'floor','grow'],
  record:['Listening Booth',1.58,2.18,1.1,'floor','music'],
};
const ranges={
  spring:['trellis','lamp','tiny'], summer:['cart','bench','toy'],autumn:['stand','sign','lamp'],winter:['clock','toy','swing'],
  everyday:['cupboard','table','round'], luxury:['record','bath','clock','lamp'],odd:['spring','swing','fountain','toy'],village:['stand','cart','shelf','mailbox'],
};
// Alternate names are searchable, so an older plan can still be found
// by its original label. Keep the original verb available on each station.
const stations={
  spring_drop:['Rain Chain Basin','Fill watering can','Recharge a wider watering sweep or grow crops','water'],
  spring_sprout:['Seed Library','Choose seeds','Pick one seed packet or grow crops each day','seeds'],
  summer_ice:['Shaved Ice Cart','Shave fruit','Use harvested fruit to make an ice or take daily toast','cook'],
  summer_parasol_bench:['Beach Hammock','Rest in hammock','Sit or take a three-hour nap','nap'],
  autumn_apple:['Cider Press','Press apples','Press two apples into cider or cook a meal','craft'],
  autumn_leaf_sign:['Maple Curtains','Read forecast','Read the forecast on the leaf print','forecast'],
  winter_bell:['Midnight Countdown','Check countdown','Check the time left to midnight and the forecast','forecast'],
  everyday_laundry:['Laundry Line','Spin cloth','Make two cloth from a cotton puff or open storage','craft'],
  odd_moon_fountain:['Moon Bath','Check moon','Read the moon phase and restore hearts','phase'],
  village_honey_cart:['Honey Cart','Collect honey','Choose a honey jar or toast each day'],
  village_crate_cart:['Produce Cart','Collect a crop','Choose a carrot or toast each day'],
  village_flour_cart:['Miller’s Cart','Collect wheat','Choose wheat or toast each day'],
};
export function collectionFurniture(verbs){
  const result=[];
  for(const [set,[collection,accent,style]] of Object.entries(COLLECTIONS)){
    for(const entry of themes[set].split(' ')){
      const [noun,model]=entry.split(':');
      const series=ranges[set].slice();
      if(model==='dog'||model==='cat')series[2]='pet';
      if(['laundry','book','pencil','radio'].includes(model))series[2]='shelf';
      if(model==='pot'||model==='tomato'||model==='cheese'||model==='egg')series[1]='stand';
      series.forEach((form,i)=>{
        const [name,w,h,d,layer,action,top=0]=forms[form];
        const id=set+'_'+model+(i?'_'+form:'');
        const verb = set==='village' && i===0 ? ({pie:'daily',loaf:'daily',rack:'store',flour:'store',mail:'mail'}[model]||action):action;
        const previous=({village_flour:'Flour Bin',village_rack:'Dish Drying Rack',village_loaf:'Bread Display',village_mail:'Post Office Desk',luxury_piano:'Grand Piano',everyday_dog_pet:'Puppy Basket',everyday_cat_pet:'Cat Nest'})[id]||noun+' '+name;
        const [label=previous,use,description,also]=stations[id]||[];
        const price=Math.round((set==='luxury'?1.9:1)*(layer==='surface'?210:350+w*h*230)/10)*10;
        const what=description||(verb==='petcare'?'Rest your lead battle pet':verbs[verb]||'Place small objects on top');
        result.push({id,set,fr:'meadow',style,label,builder:'collection',model,form,slot:form,size:[w,h,d],layer,verb,top,price,group:set,accent,...(use?{use,also,previous}:{}),
          desc:collection+' • '+what+' • '+layer+' • '+price+' sparks at the furniture shop'});
      });
    }
  }
  return result;
}
