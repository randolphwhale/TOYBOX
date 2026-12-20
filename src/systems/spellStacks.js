// The library owns each physical card once. Hand, draw and discard contain
// references to those same cards. A slot awaiting a draw is just a timer.
import {getSpell} from './api.js';
import {startingSpells} from '../game/Magic.js';
function shuffle(a) {
  for (let i=a.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}
const duration = value => Number.isFinite(value) ? Math.min(3600,Math.max(0,value)) : 0;
const rank = value => Math.max(1,Math.min(3,value|0));
const own = S => S.mode === 'deck' ? S.library : S.deck;
// A hero's one gifted bar card and a found copy count as two while
// using the kit. Only the found ranks travel. A timed item-box loan
// never ranks up another loan, and in Deck mode copies are physical.
const earned=c=>c?.earned??c?.level;
function setRank(c,level) {
  if(c.heroGift){
    c.earned=level;
    c.level=Math.min(3,level+1);
  } else c.level=level;
}
const idOf = x => typeof x === 'string' ? x.replace(/^spell_/,'') : '';
function live(card, t, cd=0, pinned=false) {
  card.flash=t; card.cd=cd; card.pinned=pinned;
  return card;
}

export function installStacks(S, ctx, {now, emit, say, sound, allowed, settings}) {
  const signal = p => emit('spell',{deck:S.deck,selected:S.selected,mode:S.mode,...p});
  const levelOf = id => S.rules[id]?.level ?? 1;
  const make = (id,lv=levelOf(id)) => ({id,level:lv});
  const twist = c => {
    if (c.level===3 && !(c.id in S.twists) && S.rules[c.id]?.twist) S.twists[c.id]=S.rules[c.id].twist;
  };
  function updateOpening() {
    if (!S.library.some(c=>c.id===S.opening)) S.opening=null;
  }
  const capacity = () => S.mode==='deck' ? S.deckSize : 5;
  S.previewDeck = ids => {
    const out=[];
    if (!Array.isArray(ids)) return out;
    const copies=S.mode==='deck'?2:1;
    for (const raw of ids) {
      const id=idOf(raw);
      if (!allowed(id) || out.filter(k=>k===id).length>=copies) continue;
      out.push(id);
      if (out.length>=capacity()) break;
    }
    return out;
  };
  S.setDeck = ids => {
    if (!Array.isArray(ids)) return false;
    const legal=S.previewDeck(ids);
    if (ids.length && !legal.length) return false;
    const cards=legal.map(id=>{
      const prev=own(S).find(c=>c.id===id&&!c.loan);
      const c=make(id,earned(prev));
      twist(c); return c;
    });
    S.cancelCast?.();
    if (S.mode==='deck') {S.library=cards;S.newRun()}
    else {
      S.deck.splice(0,S.deck.length,...cards.map(c=>live(c,now())));
      S.selected=0;S._link=null;signal({hand:true});
    }
    return true;
  };
  S.setOpening = id => {
    S.opening=id||null; updateOpening(); signal({opening:S.opening});
  };
  S.keep = (i=S.selected) => {
    const d=S.deck[i]; if (!d || d.drawing || S.mode!=='deck') return false;
    d.pinned=!d.pinned;
    say(d.pinned ? getSpell(d.id).label+' kept (+50% cost)' : 'Unpinned');
    signal({keep:i}); return true;
  };
  S.newRun = () => {
    S._link=null; S.shuffleT=0;
    if (S.mode!=='deck') return;
    S.cancelCast?.();updateOpening();
    for (const c of S.library) delete c.returning;
    S.drawPile=shuffle(S.library.slice()); S.discard=[]; S.deck.length=0;
    const k=S.drawPile.findIndex(c=>c.id===S.opening);
    if (k>0) S.drawPile.unshift(...S.drawPile.splice(k,1));
    while (S.deck.length<S.handSize && S.drawPile.length) S.deck.push(live(S.drawPile.shift(),now()));
    S.selected=0;signal({hand:true});
  };
  S._discardSlot = i => {
    const d=S.deck[i]; if (!d || d.drawing || d.pinned) return;
    S.discard.push(d);
    S.deck[i]={id:d.id,level:d.level,cd:.6,drawing:true,flash:now()};
  };
  function dropSlot(i) {
    S.deck.splice(i,1);
    if (S.selected>i) S.selected--;
    S.selected=Math.min(S.selected,Math.max(0,S.deck.length-1));
  }
  S._draw = i => {
    if (!S.drawPile.length) {
      if (!S.discard.length) { dropSlot(i);signal({hand:true});return; }
      S.shuffleT=1.5;S.drawPile=shuffle(S.discard.splice(0));
      emit('deckShuffle',{n:S.drawPile.length});say('Shuffling the deck…');sound();
    }
    const c=S.drawPile.shift();S.deck[i]=live(c,now());signal({drew:c.id,hand:true});
  };
  // Gain a real card while borrowing it. Its identity stays stable even if
  // the pickup happens during a cast, while shuffled or in a full hand.
  function insert(c,select=false) {
    const list=own(S);twist(c);list.push(c);
    if (S.mode!=='deck') {live(c,now()); S.selected=list.length-1}
    else if (S.deck.length<S.handSize) {
      S.deck.push(live(c,now()));
      if (select) S.selected=S.deck.length-1;
    } else if (select) {
      const i=exchangeSlot();
      S.drawPile.unshift(S.deck[i]);
      S.deck[i]=live(c,now());S.selected=i;
    } else S.drawPile.push(c);
    signal({added:c.id,...(c.loan?{borrowed:true}:{})});
  }
  S.add = raw => {
    const id=idOf(raw);
    if (!allowed(id)) { if (getSpell(id)) say('That card is unavailable here'); return false; }
    const inDeck=S.mode==='deck', list=own(S), copies=list.filter(c=>c.id===id);
    if (copies[0]?.loan) {
      const c=copies[0];delete c.loan;
      setRank(c,c.level);twist(c);c.flash=now();
      signal({added:id,claimed:true,level:c.level});
      return true;
    }
    if (copies.length<(inDeck?2:1) && list.length<capacity()) {
      insert(make(id,copies[0]?.level));return true;
    }
    if (!copies.length) return false;
    const first=copies[0];
    if (earned(first)>=3) {
      S.addMana(S.rules[id]?.mana??getSpell(id).mana);signal({maxed:id});return true;
    }
    const level=earned(first)+1;
    for (const c of copies) {setRank(c,level);c.flash=now();twist(c)}
    signal({levelUp:id,level:first.level});return true;
  };
  const removeCard = c => {
    const list=own(S), at=list.indexOf(c);if (at<0) return false;
    if (S.mode!=='deck') dropSlot(at);
    else {
      list.splice(at,1);
      for (const a of [S.drawPile,S.discard,S.deck]) {
        const i=a.indexOf(c);if (i<0) continue;
        if (a===S.deck) S._draw(i);
        else a.splice(i,1);
        break;
      }
      // If a waiting slot lost its last possible replacement, release it.
      while (S.deck.length>list.length) {
        const i=S.deck.findIndex(d=>d.drawing); if (i<0) break;
        dropSlot(i);
      }
      updateOpening();
    }
    if (!list.some(d=>d.id===c.id)) delete S.twists[c.id];
    signal({removed:c.id});return true;
  };
  S.remove = i => !!S.deck[i] && !S.deck[i].drawing && removeCard(S.deck[i]);
  S.removeCard = i => !!own(S)[i] && removeCard(own(S)[i]);
  const exchangeSlot=()=>S.deck.findIndex(c=>!c.drawing&&!c.pinned&&!c.returning&&!c.loan&&!(c.cd>0));
  S.canLoan=(id,{select=false}={})=>{
    if (!allowed(id)) return false;
    const item=own(S).find(c=>c.id===id);
    if (item) return !!item.loan && (!select || S.deck.includes(item));
    return own(S).length<capacity() && (!select || S.mode!=='deck' || S.deck.length<S.handSize || exchangeSlot()>=0);
  };
  S.loan = (id,opts={}) => {
    if (!S.canLoan(id,opts)) return;
    let c=own(S).find(card=>card.id===id);
    const gift=opts.hero && S.mode==='bar';
    if (c) {
      if (gift) c.heroGift=(c.heroGift||0)+1;
      c.loan++;
      if(opts.select) S.select(S.deck.indexOf(c));
    } else {
      c=make(id);
      // Mark as temporary before the first listener can save this card.
      c.loan=1;if(gift)c.heroGift=1;
      insert(c,opts.select);
    }
    let returned=false;
    return () => {
      if (returned) return;
      returned=true;
      if (!own(S).includes(c)) return;
      if (gift && --c.heroGift===0) {
        delete c.heroGift;
        if (c.earned!=null) {
          c.level=c.earned; delete c.earned;
          if (c.level<3) delete S.twists[id];
          signal({returned:id,level:c.level});
        }
      }
      if (c.loan && --c.loan===0) removeCard(c);
    };
  };
  S.snapshot = () => saveCards(S);
  S.restore = saved => restoreCards(S,saved,allowed,now,signal,twist);
  S.start = () => {
    if (S._startGiven) return;
    S._startGiven=true;
    const ids=startingSpells(settings);
    if (S.mode==='deck') {
      S.opening=settings.openingSpell||null;
      S.setDeck(ids);
    } else {
      for (const raw of ids) if (allowed(idOf(raw))) S.add(raw);
      S.selected=0;
    }
  };
}

// Version one saved just the on-screen slots. Keep its id/level, mana and
// selected fields. New readers also understand the pile and hand positions.
function saveCards(S) {
  const cards=[], hand=[], isDeck=S.mode==='deck';
  const pack=c=>{
    const v={id:c.id,level:earned(c)};
    if (S.twists[c.id] && v.level>=3) v.twist=S.twists[c.id];
    return v;
  };
  for (const c of own(S)) {
    if (c.loan) continue;
    const v=pack(c), slot=S.deck.indexOf(c);
    if (slot>=0) {
      if (c.cd>0) v.cd=c.cd;
      if (isDeck && c.pinned) v.pinned=true;
      hand[slot]=cards.length;
    } else {
      const k=S.drawPile.indexOf(c);
      if (k>=0) v.draw=k;
      else v.discard=S.discard.indexOf(c);
    }
    cards.push(v);
  }
  // A pending draw owns no extra card. Only keep as many waiting slots
  // as there are actual replacement cards travelling with us.
  let free=cards.length-hand.filter(Number.isInteger).length;
  for (const [i,c] of S.deck.entries()) if (c.drawing && free-->0) hand[i]={id:c.id,cd:duration(c.cd),level:c.level};
  const selected=hand.slice(0,S.selected).filter(c=>c!=null).length;
  const out={cards,selected,mode:S.mode,hand:hand.filter(c=>c!=null),mana:S.mana,castCount:S.castCount};
  if (isDeck) {
    out.shuffle=duration(S.shuffleT);
    if (cards.some(c=>c.id===S.opening)) out.opening=S.opening;
  }
  if (S.stowed?.length) out.stowed=S.stowed.map(c=>({...c}));
  return out;
}

function restoreCards(S,saved,allowed,now,signal,twist) {
  if (!Array.isArray(saved?.cards)) return 0;
  const isDeck=S.mode==='deck', list=own(S), capacity=isDeck?S.deckSize:5;
  const current=new Set(list),mapping=new Map(),stowed=[];
  const prev=Array.isArray(saved.stowed)?saved.stowed:[];
  const seen=new Map(), cards=saved.cards.slice(0,12);
  let n=0;
  for (const [i,item] of [...cards,...prev.slice(0,1024)].entries()) {
    const id=idOf(item?.id);
    if (!id || !getSpell(id)) continue;
    const index=seen.get(id)||0; if (index>1) continue;
    seen.set(id,index+1);
    const level=rank(item.level), v={id,level};
    if (item.twist==='A'||item.twist==='B') v.twist=item.twist;
    if (!allowed(id)||(!isDeck&&index>0)) {stowed.push(v);continue}
    let c=list.filter(x=>x.id===id)[index];
    if (!c) {
      if (list.length>=capacity) {stowed.push(v);continue}
      c={id,level};list.push(c);n++;
    }
    delete c.loan;
    const best=Math.max(level,...list.filter(x=>x.id===id).map(earned));
    for (const copy of list) if (copy.id===id) setRank(copy,best);
    if (v.twist && best>=3) S.twists[id]=v.twist;
    twist(c);mapping.set(i,c);current.delete(c);
    live(c,now(),duration(item.cd),isDeck&&item.pinned===true);
  }
  S.stowed=stowed;
  const hand=Array.isArray(saved.hand)?saved.hand.slice(0,5):cards.map((_,i)=>i);
  const selected=Math.max(0,Math.min(hand.length-1,saved.selected|0));
  let focus=mapping.get(hand[selected]);
  if (isDeck) {
    const unused=new Set(list),held=[],draw=[],discard=[];
    const place=(target,c)=>{if(unused.delete(c))target.push(c)};
    // Local starting cards take precedence in a new room. If all of them
    // already travelled with us, restore the exact hand, including its timers.
    for (const c of S.deck) if (current.has(c)) place(held,c);
    const handSize=Math.min(S.handSize,list.length);
    for (const [i,key] of hand.entries()) {
      if (held.length>=handSize) break;
      if (Number.isInteger(key)) place(held,mapping.get(key));
      else if (key?.id && allowed(idOf(key.id))) {
        const pending={id:idOf(key.id),drawing:true,cd:duration(key.cd),level:rank(key.level)};
        held.push(pending);if(i===selected)focus=pending;
      }
    }
    for (const key of ['draw','discard']) {
      const order=cards.map((_,i)=>i).filter(i=>Number.isInteger(cards[i]?.[key])).sort((a,b)=>cards[a][key]-cards[b][key]);
      for (const i of order) place(key==='draw'?draw:discard,mapping.get(i));
    }
    for (const c of unused) draw.push(c);
    S.opening=list.some(c=>c.id===saved.opening)?saved.opening:S.opening;
    while (held.length<handSize) held.push(live(draw.shift()||discard.shift(),now()));
    S.drawPile=draw; S.discard=discard; S.deck.splice(0,S.deck.length,...held);
    S.shuffleT=Math.min(1.5,duration(saved.shuffle));
  }
  S.castCount=Math.max(0,saved.castCount|0);
  S.selected=Math.max(0,S.deck.indexOf(focus));
  if (Number.isFinite(saved.mana)) S.addMana(saved.mana-S.mana);
  signal({restored:true});return n;
}
