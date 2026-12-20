// Temporary equipment belongs to its grant, even if a later pickup has
// the same weapon id. Keep the identity local to the live equipment set.
export function gearLoans(ctx,eq){
  const loans=new WeakMap();
  const current=()=>!ctx.worldRef?._disposed&&(!ctx.equipment||ctx.equipment===eq);
  const held=id=>loans.get(eq.receipt(id));
  function expire(id){
    if(held(id)?.owners!==0||eq.isLocked(id))return false;
    eq.remove(id);
    return true;
  }
  function canLoan(id){
    return current()&&!!id&&!eq.has(id)&&!eq.isLocked(id)&&!eq.refusal(id,true)&&!eq.recovery.has(id);
  }
  function loan(id,{share=false}={}){
    let item=held(id),token=eq.receipt(id);
    if(item){
      // A new hero may also provide the currently timed weapon.
      // A second item box cannot refill it or extend its timer.
      if(!share||item.owners===0||eq.isLocked(id))return null;
      item.owners++;
    }else{
      if(!canLoan(id))return null;
      const before=eq.active;
      item={owners:1,previous:before?[before,...(held(before)?.previous??[])]:[]};
      token={};
      // Install before give emits anything. An equip listener may collect
      // a permanent copy or request a snapshot in that very event.
      loans.set(token,item);
      if(!eq.give(id,{receipt:token,keep:true,quiet:true}))return null;
    }
    let done=false;
    return ()=>{
      if(done||!current()||eq.receipt(id)!==token)return false;
      done=true;
      item.owners--;
      return expire(id);
    };
  }
  function previous(id,eligible=eq.list){
    return held(id)?.previous.find(other=>eligible.includes(other));
  }
  function portable(){
    const list=eq.list.filter(id=>!held(id));
    const active=held(eq.active)?previous(eq.active,list):eq.active;
    return {list,active:Math.max(0,list.indexOf(active)),back:held(eq.back)?null:eq.back};
  }
  // A permanent item arriving via a link or theft recovery takes priority
  // over a temporary grant. Neither can evict a permanent item this way.
  function replaceable(id){
    if(eq.has(id))return;
    if(eq.record(id)?.slot==='back')return held(eq.back)&&!eq.isLocked(eq.back)?eq.back:null;
    if(eq.list.length>=eq.slots)return eq.list.find(old=>held(old)&&!eq.isLocked(old));
  }
  return {loan,canLoan,isLoan:id=>!!held(id),portable,previous,replaceable,expire};
}
