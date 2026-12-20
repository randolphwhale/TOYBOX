import { partYaw } from '../core/math.js';
import { partGroups } from '../core/LevelStore.js';
import { MAX_PARTS } from '../core/share/index.js';
import { HOME_STYLES, HOME_TRIMS, HOME_FACES, buildHouseParts, buildingPlan, homeStyle, isHouse, isArchitecture, newHomeId, roomDims, homeOffset, stiltParts, STILT_RISE } from '../parts/homePlan.js';
import { AddParts, PatchParts, SetExt, Batch, xform } from './History.js';
import { node, select, button } from './AreaStudio.js';

function patch(rows,label){
  const before=rows.map(([p])=>({id:p.id,patch:xform(p)}));
  const after=rows.map(([p,props,pos=p.pos])=>({id:p.id,patch:{...xform(p),pos,props:{...p.props,...props}}}));
  return new PatchParts(before,after,label);
}
function inside(h,p){
  if(!p.type.startsWith('home_f_')||p.props?.$hidden||p.props?.$motion)return false;
  const a=partYaw(h),s=Math.sin(a),c=Math.cos(a);
  const dx=p.pos[0]-h.pos[0],dz=p.pos[2]-h.pos[2],dy=p.pos[1]-h.pos[1];
  const {W,D,H}=roomDims(h);
  return Math.abs(dx*c-dz*s)<=W/2-.2 && Math.abs(dx*s+dz*c)<=D/2-.2 && dy>=-.04 && dy<H+.2;
}
export function expandHome(ed,h,includeFurniture=true,stilts=false){
  if(!isHouse(h.type)||h.props?.$modular||ed.isLockedPart(h))return;
  const used=new Set(ed.store.parts.map(p=>p.props?.$homeId).filter(Boolean));
  const id=h.props?.$homeId||newHomeId(used);
  const name=h.props?.name || HOME_STYLES[homeStyle(h)][0];
  const groups=new Set(ed.groupNames());
  let group=name,j=2;
  while(groups.has(group))group=name+' '+j++;
  const append=p=>partGroups(p).length?[...partGroups(p),group]:group;
  const lift=p=>stilts?homeOffset(p,0,STILT_RISE,0):p.pos;
  const [root,...modules]=buildHouseParts({...h,pos:lift(h)},id,append(h));
  if(stilts)modules.push(...stiltParts(root,id,append(h)));
  if(modules.length+ed.store.parts.length>MAX_PARTS)return;
  const furniture=includeFurniture?ed.store.parts.filter(p=>inside(h,p)&&!ed.isLockedPart(p)):[];
  const rows=[[h,root.props,root.pos],...furniture.map(p=>[p,{$group:append(p)},lift(p)])];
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
// Use a standard Level Door, so entrances, progress, carry policy, saved
// levels and game returns use the same controls and rules as any other door.
function doorPlacement(wall){
  const house=isHouse(wall.type),eave=house?roomDims(wall).D/2-.1:0;
  if(!house&&wall.type!=='home_build_door'||wall.props?.doorLeaf!=='facade'||wall.props?.$modular)return null;
  // Keep the back of the arch beyond the default striped awning. A split
  // doorway's anchor is on top of a 20 cm slab. A loose wall sits on grade.
  return homeOffset(wall,0,!house&&wall.props?.$homeAnchor?-.2:0,eave+1.64);
}
function existingDoor(ed,pos){
  return ed.store.parts.find(p=>p.type==='progress_door'&&p.pos.every((a,i)=>Math.abs(a-pos[i])<.02));
}
export function addLevelDoor(ed,wall){
  const pos=doorPlacement(wall);
  if(!pos||ed.isLockedPart(wall))return;
  const found=existingDoor(ed,pos);
  if(found){
    if(!ed.isLockedPart(found))ed.setSelection([found.id]);
    else ed.ui.toast('A locked Level Door is already here.','warn',2400);
    return found;
  }
  if(ed.store.parts.length>=MAX_PARTS||ed.def&&!ed.def('progress_door'))return;
  const props={target:'',carry:true};
  for(const key of ['$group','$layer','$hidden'])if(wall.props?.[key]!=null)props[key]=wall.props[key];
  const door={type:'progress_door',pos,rot:wall.rot||0,yaw:wall.yaw||0,scale:[1,1,1],props};
  let added;
  if(partGroups(wall).length){
    [added]=ed.addParts([door],'Place Level Door');
  }else{
    // A duplicate of a new facade takes its level link along with it.
    const groups=new Set(ed.groupNames?.()||[]);
    let group='Linked facade',n=2;
    while(groups.has(group))group='Linked facade '+n++;
    props.$group=group;
    const old=ed.store.getLevel().ext?.editor,meta=structuredClone(old||{});
    meta.groups={...meta.groups,[group]:{stick:true,color:ed.groupColor?.(group)||'#bf8658'}};
    [added]=ed.history.push(new Batch([
      patch([[wall,{$group:group}]]),new AddParts([door]),new SetExt('editor',old,meta)
    ],'Build linked facade'));
  }
  if(!added)return;
  ed.setSelection([added.id]);ed.olDirty=true;ed.sound('stamp');
  ed.ui.toast('Choose where the Level Door leads. Keep its approach clear.','good',3300);
  return added;
}
function styleParts(ed,parts,key,v,label=key==='trim'?'Paint street trim':'Change building style'){
  const rows=parts.filter(p=>!ed.isLockedPart(p)&&ed.store.get(p.id)===p).map(p=>[p,{[key]:v}]);
  if(!rows.length)return;
  ed.history.push(patch(rows,label));
  ed.onSelectionChanged();
  ed.ui.toast('Changed '+rows.length+' building pieces','good',1700);
}
function members(ed,root){
  const id=root.props?.$homeId;
  return ed.store.parts.filter(p=>p===root||id&&isArchitecture(p.type)&&p.props?.$homeAnchor===id);
}
export function paintHouseFace(ed,root,side,inside){
  if(!isHouse(root.type)||!root.props?.$modular||!HOME_FACES.includes(side))return;
  const rows=members(ed,root).filter(p=>!ed.isLockedPart(p)&&
      (p===root||p.props?.$homeSide===side&&['home_build_window','home_build_wall','home_build_door'].includes(p.type)))
    .map(p=>[p,p===root?{['wall_'+side]:inside==='none'?'inherit':inside}:{inside}]);
  if(!rows.length)return;
  ed.history.push(patch(rows,'Paper '+side+' wall'));ed.onSelectionChanged();
  ed.ui.toast('Updated the '+side+' face. Locked pieces stay as they were.','good',2200);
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
      if(root.props?.doorLeaf!=='facade'){
        const count=n+stiltParts(root,'','').length;
        box.append(node('div','Stilts raise this floor and grouped furniture by '+STILT_RISE+' m. Leave 5.2 m clear in front for the porch and stairs.'));
        add('Build on stilts • '+count+' new pieces',()=>expandHome(ed,root,toggle.checked,true)).disabled=ed.store.parts.length+count>MAX_PARTS;
      }
    }else if(root.props?.$modular){
      const all=members(ed,root);
      box.append(node('strong','House • '+all.length+' pieces'),node('div','Apply one style to unlocked pieces. Keep their openings, paper and furniture.'));
      const menu=pick(Object.entries(HOME_STYLES).map(([id,row])=>[id,row[0]]),style,'Style for this house');
      add('Apply to house',()=>styleParts(ed,all,'style',menu.value),true);
      const finishes=ed.def('home_build_wall')?.props?.inside?.options||[];
      if(finishes.length&&all.length>1){
        const details=node('details'),summary=node('summary','Walls and windows');
        summary.style.cursor='pointer';details.append(summary);box.append(details);
        const side=pick([['back','Back (−Z)'],['left','Left (−X)'],['right','Right (+X)'],['front','Front (+Z)']],'back','Wall facing');
        const palette=pick(finishes.map(o=>[o.value,o.label]),'none','Paper for this face');
        side.onchange=()=>{
          const panel=all.find(p=>p.props?.$homeSide===side.value&&p.props.inside);
          palette.value=panel?.props.inside||'none';
        };
        side.onchange();
        const apply=add('Paper this face',()=>paintHouseFace(ed,root,side.value,palette.value));
        const panes=all.filter(p=>p.type==='home_build_window'||p.type==='home_build_skylight'||p.type==='home_build_roof');
        const glass=pick(['automatic','clear','frosted','solid'].map(v=>[v,v]),panes[0]?.props?.glazing||'automatic','Window and roof glass');
        const setGlass=add('Change glass',()=>styleParts(ed,panes,'glazing',glass.value,'Change glass'));
        setGlass.disabled=!panes.length;
        details.append(node('p','Names follow the local axes of the house. Change the starting paper on one side, or the glass throughout.'),side,palette,apply,glass,setGlass);
      }
      if(parts.length===1 && all.length>1)add('Select building',()=>ed.setSelection(all.filter(p=>!ed.isLockedPart(p)).map(p=>p.id)));
      if(parts.length>1 && ed.ui.openSaveStamp)add('Save as blueprint',()=>ed.ui.openSaveStamp());
    }
  }
  const wall=one||root||parts.find(p=>p.type==='home_build_door');
  const placement=wall&&doorPlacement(wall);
  if(placement&&ed.def?.('progress_door')){
    const found=existingDoor(ed,placement);
    box.append(node('strong','Linked facade'),node('div','A separate Level Door can lead to a saved interior or game level. Its arch sits outside the wall. Leave 5 m for the approach.'));
    add(found?'Select Level Door':'Add Level Door',()=>addLevelDoor(ed,wall)).disabled=ed.isLockedPart(wall)||!found&&ed.store.parts.length>=MAX_PARTS;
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
