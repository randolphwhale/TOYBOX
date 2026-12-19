import {node,button,studio,field} from '../AreaStudio.js';
import {groups,balance} from '../../game/Balance.js';
export function balanceStudio(game,save){
 const draft=balance(game.options.balance);
 const {main,nav}=studio('Game balance',()=>{
  const values=balance(draft);
  if(Object.keys(values).length)game.options.balance=values;
  else delete game.options.balance;
  save();
 });
 const first=node('p','These settings affect this game only. Multipliers apply to the usual values. Changes to growth affect future level gains.');
 function draw(){
  main.replaceChildren(first);
  for(const [label,rows] of groups){
   const d=node('details'),title=node('summary',label+'  ·  '+rows.filter(([k])=>k in draft).length+' changed');
   d.append(title);d.open=rows.some(([k])=>k in draft);
   for(const [id,name,def,min,max,step] of rows){
    const n=node('input');Object.assign(n,{type:'number',value:draft[id]??def,min,max,step});
    n.oninput=()=>{draft[id]=n.value===''?def:+n.value;title.textContent=label+'  ·  '+rows.filter(([k])=>k in balance(draft)).length+' changed'};
    n.onchange=()=>{n.value=balance(draft)[id]??def;title.textContent=label+'  ·  '+rows.filter(([k])=>k in balance(draft)).length+' changed'};
    d.append(field(name,'Default '+def+' · '+min+' to '+max,n));
   }
   d.append(button('Reset '+label.toLowerCase(),()=>{for(const [k]of rows)delete draft[k];draw()}));main.append(d);
  }
 }
 nav.append(button('Restore defaults',()=>{for(const k in draft)delete draft[k];draw()}));draw();
}
