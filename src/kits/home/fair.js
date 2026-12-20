import { COLLECTIONS } from '../../parts/home_collections.js';

// The grant belongs to the save, so an earned festival finish survives a
// change of seasons, moving the item, a shop sale, and decoration undo.
export function attachFair(H,D){
  const premium=f=>f?.builder==='collection'&&Object.hasOwn(COLLECTIONS,f.set);
  const owned=set=>H.home.fair?.[set]===true;
  D.awardFinish=(set='village',{quiet=false}={})=>{
    const sets=set==='all'?Object.keys(COLLECTIONS):Object.hasOwn(COLLECTIONS,set)?[set]:[];
    const fresh=sets.filter(s=>!owned(s));
    if(!fresh.length)return false;
    H.home.fair||={};
    for(const s of fresh)H.home.fair[s]=true;
    H.commit();D.ui?.render();
    if(!quiet){
      H.sfx('star');
      H.toast('Fair finish earned • '+(fresh.length===1?COLLECTIONS[fresh[0]][0]:'all collections'));
    }
    H.emit('homeFinish',{sets:fresh});return true;
  };
  D.colours=f=>premium(f)?4:3;
  D.finishLocked=h=>!!(h&&premium(h.f)&&h.variant===3&&h.original!==3&&!owned(h.f.set));
  D.colourName=h=>{
    if(!h?.f)return '';
    if(D.finishLocked(h))return 'Fair · preview only';
    return ['Classic','Alt colour','Bright','Fair'][h.variant|0]||'Classic';
  };
  D.lockReason=h=>'Earn the '+COLLECTIONS[h.f.set][0]+' fair finish, or choose another colour.';
}
