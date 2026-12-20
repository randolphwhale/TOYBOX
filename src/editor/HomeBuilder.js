import { partYaw } from '../core/math.js';
import { partGroups } from '../core/LevelStore.js';
import { MAX_PARTS } from '../core/share/index.js';
import { HOME_STYLES, HOME_TRIMS, buildHouseParts, buildingPlan, homeStyle, isHouse, isArchitecture, newHomeId, roomDims } from '../parts/homePlan.js';
import { AddParts, PatchParts, SetExt, Batch, xform } from './History.js';
import { node, select, button } from './AreaStudio.js';

function patch(rows,label){
  const before=rows.map(([p])=>({id:p.id,patch:xform(p)}));
  const after=rows.map(([p,props])=>({id:p.id,patch:{...xform(p),props:{...p.props,...props}}}));
  return new PatchParts(before,after,label);
}
function inside(h,p){
  if(!p.type.startsWith('home_f_')||p.props?.$hidden||p.props?.$motion)return false;
  const a=partYaw(h),s=Math.sin(a),c=Math.cos(a);
  const dx=p.pos[0]-h.pos[0],dz=p.pos[2]-h.pos[2],dy=p.pos[1]-h.pos[1];
  const {W,D,H}=roomDims(h);
  return Math.abs(dx*c-dz*s)<=W/2-.2 && Math.abs(dx*s+dz*c)<=D/2-.2 && dy>=-.04 && dy<H+.2;
}
export function expandHome(ed,h,includeFurniture=true){
  if(!isHouse(h.type)||h.props?.$modular||ed.isLockedPart(h))return;
  const used=new Set(ed.store.parts.map(p=>p.props?.$homeId).filter(Boolean));
  const id=h.props?.$homeId||newHomeId(used);
  const name=h.props?.name || HOME_STYLES[homeStyle(h)][0];
  const groups=new Set(ed.groupNames());
  let group=name,j=2;
  while(groups.has(group))group=name+' '+j++;
  const append=p=>partGroups(p).length?[...partGroups(p),group]:group;
  const [root,...modules]=buildHouseParts(h,id,append(h));
  if(modules.length+ed.store.parts.length>MAX_PARTS)return;
  const furniture=includeFurniture?ed.store.parts.filter(p=>inside(h,p)&&!ed.isLockedPart(p)):[];
  const rows=[[h,root.props],...furniture.map(p=>[p,{$group:append(p)}])];
  const old=ed.store.getLevel().ext?.editor,meta=structuredClone(old||{});
  meta.groups={...meta.groups,[group]:{stick:true,color:ed.groupColor(group)}};
  const added=ed.history.push(new Batch([
    patch(rows),new AddParts(modules),new SetExt('editor',old,meta)
  ],'Build '+name+' from pieces'));
  const ids=[h.id,...added.map(p=>p.id),...furniture.map(p=>p.id)];
  ed.setSelection(ids);ed.olDirty=true;ed.sound('stamp');
  ed.ui.toast('Grouped '+ids.length+' pieces. Double-click a piece to edit inside the group.','good',3300);
  return ids;
}
function styleParts(ed,parts,key,v){
  const rows=parts.filter(p=>!ed.isLockedPart(p)&&ed.store.get(p.id)===p).map(p=>[p,{[key]:v}]);
  if(!rows.length)return;
  ed.history.push(patch(rows,key==='trim'?'Paint street trim':'Change building style'));
  ed.onSelectionChanged();
  ed.ui.toast('Changed '+rows.length+' building pieces','good',1700);
}

// A grouped selection still offers a single style control. Individual modules
// can always be edited independently after entering or ungrouping the stamp.
export function homePanel(ed,parts){
  const root=parts.find(p=>isHouse(p.type)),one=parts.length===1&&parts[0];
  const target=root||(one&&isArchitecture(one.type)&&one);
  if(!target || (parts.length>1 && parts.filter(p=>isHouse(p.type)).length!==1))return null;
  const style=homeStyle(target),trim=target.props?.trim||'automatic';
  const box=node('section',null,'tb-home-properties');
  box.style.cssText='display:grid;gap:7px;background:#fff2d9;padding:10px;border-radius:13px;font:600 12px/1.4 var(--font);color:#563d35';
  const add=(txt,run,primary=false)=>{
    const b=button(txt,run,'tb-btn'+(primary?' primary':''));
    b.style.cssText='height:auto;min-height:30px;padding:7px;white-space:normal;line-height:1.2;width:100%';box.append(b);return b;
  };
  const pick=(opts,value,label)=>{
    const s=select(opts,value,()=>{});s.setAttribute('aria-label',label);
    s.style.cssText='width:100%;min-width:0;border:1px solid #e3c9a8;border-radius:8px;padding:7px;color:inherit;font:inherit';box.append(s);return s;
  };
  if(root){
    if(!root.props?.$modular && one){
      const n=buildingPlan(style).length;
      box.append(node('strong','Build with pieces'),node('div',n+' walls, windows and roof pieces plus this floor. The floor keeps the room save.'));
      const f=ed.store.parts.filter(p=>inside(root,p)&&!ed.isLockedPart(p));
      const toggle=node('input');toggle.type='checkbox';toggle.checked=true;
      if(f.length){const l=node('label');l.append(toggle,' Group '+f.length+' pieces of furniture too');box.append(l);}
      const blocked=ed.store.parts.length+n>MAX_PARTS;
      add(blocked?'Level is too full':'Make editable group',()=>expandHome(ed,root,toggle.checked),true).disabled=blocked;
    }else if(root.props?.$modular){
      const id=root.props.$homeId;
      const all=ed.store.parts.filter(p=>p===root||isArchitecture(p.type)&&p.props?.$homeAnchor===id);
      box.append(node('strong','House • '+all.length+' pieces'),node('div','Apply one style to unlocked pieces. Keep their openings, paper and furniture.'));
      const menu=pick(Object.entries(HOME_STYLES).map(([id,row])=>[id,row[0]]),style,'Style for this house');
      add('Apply to house',()=>styleParts(ed,all,'style',menu.value),true);
      if(parts.length===1 && all.length>1)add('Select building',()=>ed.setSelection(all.filter(p=>!ed.isLockedPart(p)).map(p=>p.id)));
      if(parts.length>1 && ed.ui.openSaveStamp)add('Save as blueprint',()=>ed.ui.openSaveStamp());
    }
  }
  const details=node('details'),summary=node('summary','Street trim');
  summary.style.cursor='pointer';details.append(summary);box.append(details);
  const matches=ed.store.parts.filter(p=>isArchitecture(p.type)&&homeStyle(p)===style&&(p.props?.trim||'automatic')===trim&&!ed.isLockedPart(p));
  details.append(node('p',matches.length+' unlocked '+HOME_STYLES[style][0]+' style pieces with '+trim+' trim in this area.'));
  const ink=pick(['automatic',...Object.keys(HOME_TRIMS)].map(v=>[v,v]),trim,'New street trim');
  const apply=add('Paint matching trim',()=>styleParts(ed,matches,'trim',ink.value));
  details.append(ink,apply);
  return box;
}
