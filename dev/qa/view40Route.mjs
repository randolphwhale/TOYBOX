// Keyboard-only. Each entry holds one key (or releases all keys) for a
// number of 60 Hz ticks. No warping, invulnerability, or forced outcomes.
export const postRoute=[
 ['',80,'start'],['e',1],['',8,'parcel'],['d',55],['',22,'office'],
 ['v',1],['',65,'explore'],['w',39],['',20,'corner'],['d',42,'behind'],
 ['d',56],['',22,'return'],['v',1],['',60,'drop'],
 ['d',19],['',14],['e',1],['',42,'building'],['',78,'bridge'],
 ['d',65,'crossing'],['d',75],['',23,'checkpoint'],
 ['e',1],['',15],['d',21],['',25,'trotter'],['v',1],['',50,'depth'],
 ['w',25],['',24],['d',31,'mill'],['d',25],['',23,'cargo'],
 ['v',1],['',45,'ride'],['d',19],['',45,'goal'],
];
export function readPost(w) {
  const p=w.player, get=t=>w.entities.find(e=>e.part?.type===t);
  const m=(w.ctx.root||w.root||w.ctx.scene).getObjectByName('Return to lane');
  const point=v=>v?.toArray().map(a=>+a.toFixed(2));
  return { time:+w.ctx.time.toFixed(2),at:point(p.pos),ride:!!p.mounted,
    crate:!!p.loadout.carry.item,plate:get('logic_item_plate')?.down,
    out:w.signals.get('Parcel'),deck:+get('bridge')?.prog?.toFixed(3),
    coins:w.game.coins,view:w.ctx.kits.view.key,marker:m?.visible?m.userData.returnStatus:null,
    pin:m?.visible?point(m.position):null,finish:w.game.finished,
    fault:!!(w._pErr || w.entities.some(e=>e._errd) || p.dead || p.pos.y<-.1)};
}
export const allPost=[
 ['',80],['e',1],['',8],['d',55],['',22,'office'],['v',1],['',65],['w',39],['',20],
 ['d',85],['',22],['s',34],['',20,'return'],['v',1],['',60,'drop'],
 ['d',31],['',14],['e',1],['',120,'bridge'],['d',140],['',23,'checkpoint'],
 ['d',28],['',20],['v',1],['',55],['w',30],['',20],
 ['d',59],['',18],['s',26],['',20,'cargo'],['v',1],['',60,'lane'],
 ['d',35],['',30,'goal'],
];
export const bendRoute=[
 ['',80],['d',39],['',18],['v',1],['',45],['w',28],['',20],
 ['d',57],['',20],['s',26],['',22],['v',1],['',32],['d',36],['',15,'goal'],
];
