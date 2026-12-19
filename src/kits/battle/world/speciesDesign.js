// Each row follows a region in field-guide order. Related forms share a profile.
// A letter names the body, the rest names the signature silhouette.
const bodies={q:'quad',b:'blob',s:'shell',f:'float',w:'bird',d:'biped',l:'serpent'};
const designs=`
bseed bcoal bflame bbud bflower sdig sdig wplume wflower sbox sthorns
qears qcoal qflame qstar qhalo fwisp fhive sstone sdig fjelly flure
dhorns dcoal dflame dheart dheart bslime bslime dears dhorns shorns lfang
scrab scrab sblade spearl sreef bthorns bthorns lfin lfin fjelly fkraken
lfuse lfuse lsteam lbell lbell fbat wplume bthorns dthorns sbolt sstone
bseed bcoal bflame bbud bflower fwick fwick fwisp fbat sbox fhalo
dcrest dcoal dflame dseed dleaf qears qfang sstone sthorns bslime wcrest
qears qbolt qbolt qvisor qvisor dvisor svisor lplug sbolt fwisp dantenna
qears qcap qcap qheart qheart dcrest dhorns wplume wcrest bcap dlaurel
sbud scoal sflame shive shive bslime dcap bseed dleaf fbat dhorns
qears qfang qfang qstar qhalo sstone qhorns dears dstone wcap dhorns
bpaper bblade bblade bbud bflower fslime fwick wpaper wblade sbox dblade
sjar scoal sflame sbud sflower fwisp fwisp fbat wplume lbell dstone
bcone bbolt bbolt bseed bflower bfang bfang dvisor sdig wstar scrab
qears qcoal qflame qbud qflower dcap dvisor qears qcrest fheart dbolt
fcloud fbolt fbolt fplume fhalo dantenna dvisor fwisp wcrest lbolt dstone
dvisor fhalo dhorns fbell
`.trim().split(/\s+/);
export function design(sp){
  const token=designs[sp.num-1];
  return token?{body:bodies[token[0]],mark:token.slice(1)}:null;
}
