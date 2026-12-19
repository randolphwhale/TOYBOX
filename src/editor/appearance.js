import {obstructionChoices} from '../gfx/passage.js';
import {palette} from '../gfx/appearance.js';
export const appearance = {
  id:'appearance', title:'Appearance', order:8, color:'#9656bf',
  isOn:c=>c.has('$look'),
  summary:c=>{const v=c.values('$look')[0];return v?.invisible?'Invisible in play':v?.passage?'False terrain':v?.obstruction?'Camera override':'Colours & shadows'},
  render(el,c) {
    const v=c.values('$look')[0]||{};
    const patch=(k,val)=>c.set('$look',old=>({...old,[k]:val}),'Change appearance');
    function control(title,type,val,save,opts) {
      const row=document.createElement('label'), input=document.createElement(opts?'select':'input');
      row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0;flex-wrap:wrap';
      row.append(title,input);el.append(row);
      input.style.cssText='max-width:100%;min-width:0';
      if(opts){input.className='tb-select';for(const [key,name] of opts)input.add(new Option(name,key))}
      else input.type=type;
      if(type==='checkbox')input.checked=!!val;else input.value=val;
      input.onchange=()=>save(type==='checkbox'?input.checked:input.value);
      return input;
    }
    control('Camera obstruction','select',v.obstruction||'',x=>patch('obstruction',x||undefined),[['','Use level setting'],...obstructionChoices]);
    if(c.defs.every(d=>d?.category==='land'||d?.id==='terrain_patch'||d?.id==='polygon_decor'||d?.tags?.includes('terrain'))){
      control('Terrain collision','select',v.passage||'',x=>patch('passage',x||undefined),[['','As designed'],['radius','False • reveal nearby'],['whole','False • fade whole piece']]);
      if(v.passage==='radius'){
        const field=control('Reveal radius (m)','number',v.radius??2.3,x=>patch('radius',Math.max(.5,Math.min(12,Number(x)||2.3))));
        field.min=.5;field.max=12;field.step=.1;field.style.width='78px';
      }
      const note=document.createElement('p');note.className='tb-xnote';
      note.textContent='False terrain has no collision. It looks solid until Pip enters, then reveals the path. This takes priority over camera obstruction.';
      el.append(note);
    }
    control('Invisible in play','checkbox',v.invisible,x=>patch('invisible',x));
    control('Cast shadow','select',v.shadow||'default',x=>patch('shadow',x),[['default','As designed'],['on','Always'],['off','Never']]);
    control('Invert on channel','text',v.channel||'',x=>patch('channel',x.trim())).placeholder='Optional signal name';
    const tip=document.createElement('p');tip.className='tb-xnote';
    tip.textContent='Invisible hides the model only. Its collision stays as configured. A signal reverses invisibility. Starts hidden disables the entire piece until activated.';
    el.append(tip);
    const keys=new Set(Object.keys(v.colors||{}));
    for(const p of c.parts)for(const k of palette(c.ed.scene3d.entries.get(p.id)?.model))keys.add(k);
    for(const k of keys) {
      if(!/^[a-f0-9]{6}$/i.test(k))continue;
      const picker=control('#'+k,'color',v.colors?.[k]||'#'+k,x=>c.set('$look',old=>({...old,colors:{...old?.colors,[k]:x}}),'Recolour material'));
      picker.parentNode.style.borderLeft='14px solid #'+k;
      picker.parentNode.style.paddingLeft='6px';
    }
    const reset=document.createElement('button'); reset.textContent='Reset appearance';
    reset.onclick=()=>c.set('$look',undefined,'Reset appearance');el.append(reset);
  }
};
