// Hold a numbered hand slot to keep it. Tap to cast. On a fixed bar
// numbered presses still cast immediately. A charge belongs to the card
// that started it. Never cast its replacement on a delayed release.
export function spellInput(S, ctx, sparkle) {
  let press=null, epoch=null;
  const cancel=()=>{
    press=null;
    S.charge=0; S.keeping=null;
  };
  S.cancelCast=cancel;
  return dt=>{
    const i=ctx.input,p=ctx.player;
    if (!i || !p || p.dead || i.enabled===false || !S.deck.length ||
        (p.mounted&&!p.mounted.allowLoadout) || p.isHeldBy?.('borrow')) {
      cancel();return;
    }
    if (i.spellEpoch!==epoch || (press && S.deck[press.slot]!==press.card)) cancel();
    epoch=i.spellEpoch;
    const arm=(slot,keep)=>{
      cancel();
      const card=S.deck[slot];
      if (!card || card.drawing) {S.cast(slot);return}
      press={slot,card,keep,t:0};
    };
    const slot=i.spellSel;
    if (slot>=0 && slot<S.deck.length) {
      cancel();S.select(slot);
      if (S.mode==='deck' && (i.spellHeld & (1<<slot))) arm(slot,true);
      else S.cast(slot);
    }
    if (i.spellCycle) {
      cancel();
      S.select((S.selected+i.spellCycle+S.deck.length)%S.deck.length);
    }
    if (i.cast?.pressed && !(slot>=0)) {
      if (S.overcastOn) arm(S.selected,false);
      else {cancel();S.cast(S.selected)}
    }
    if (!press) return;
    const a=press;
    if (a.slot!==S.selected || a.card!==S.current) {cancel();return}
    const held=a.keep ? (i.spellHeld & (1<<a.slot)) : (i.cast?.held || i.cast?.down);
    if (!held) {cancel();S.cast(a.slot);return}
    a.t+=dt;
    if (a.keep) {
      if (a.t>=.4-1e-8) {cancel();S.keep(a.slot)}
      else S.keeping={index:a.slot,frac:a.t/.4};
    } else {
      if (a.t>=1-1e-8) {cancel();S.cast(a.slot,{overcast:true})}
      else {
        S.charge=a.t;
        if (a.t>.3 && Math.floor(a.t*15)!==Math.floor((a.t-dt)*15)) sparkle(p,a.t);
      }
    }
  };
}
