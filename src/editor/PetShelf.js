import * as THREE from 'three';
import {kit} from '../gfx/meshkit.js';
import {SPECIES_LIST} from '../kits/battle/data/species.js';
import {buildPet,disposePet} from '../kits/battle/world/petModel.js';
import {TYPE_LOOK} from '../kits/battle/world/look.js';

// One thumbnail renderer per open shelf. Keep only the displayed page alive.
export function petShelf(value,commit){
 const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 const dlg=el('dialog');dlg.className='petShelf';dlg.setAttribute('aria-label','Pet catalogue');
 const css=el('style',`
 .petShelf{width:min(756px,94vw);max-height:88vh;border:0;border-radius:22px;padding:18px;background:#eff7ff;color:#242b50;font:700 15px var(--font);box-sizing:border-box}
 .petShelf::backdrop{background:#151c40ac}
 .petShelf header,.petShelf footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 .petShelf button,.petShelf input,.petShelf select{font:inherit;color:inherit;background:white;border:2px solid #d4def0;border-radius:13px;padding:8px;min-width:0;cursor:pointer}
 .petShelf input{flex:1;min-width:120px;cursor:text}
 .petShelf button:disabled{opacity:.45}
 .petShelf button:hover,.petShelf button[aria-pressed=true]{border-color:#366cf6;background:#e2efff}
 .petShelf :focus-visible{outline:3px solid #1658df}
 .petShelf section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(128px,100%),1fr));gap:8px;max-height:calc(88vh - 150px);overflow:auto;margin:12px 0;padding:4px}
 .petShelf section button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px;overflow-wrap:anywhere}
 .petShelf img{width:100%;height:clamp(48px,calc(29vh - 119px),96px);object-fit:contain}
 .petShelf small{font-size:12px;color:#465279;text-transform:capitalize}
 .petShelf footer{justify-content:space-between}`);
 const head=el('header'),grid=el('section'),foot=el('footer'),search=el('input'),type=el('select'),status=el('span');
 status.setAttribute('aria-live','polite');search.placeholder='Name, number or role';search.setAttribute('aria-label','Find a pet');
 type.setAttribute('aria-label','Pet type');type.add(new Option('All types',''));
 for(const [key,t] of Object.entries(TYPE_LOOK))type.add(new Option(t.label,key));
 const close=el('button','Close'),prev=el('button','← Previous'),next=el('button','Next →');
 head.append(el('strong','Pets'),search,type,close);foot.append(prev,status,next);dlg.append(css,head,grid,foot);
 document.body.append(dlg);
 let page=0,renderer,frame;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,1.4,.01,100);
 const sun=new THREE.DirectionalLight(0xfff5ec,1.65);sun.position.set(4,7,5);scene.add(new THREE.HemisphereLight(0xffffff,0xb0c8ff,1.5),sun);
 try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setSize(196,140,false)}catch{}
 const show=()=>{
   cancelAnimationFrame(frame);grid.replaceChildren();grid.scrollTop=0;
   const q=search.value.toLowerCase().trim(),rows=SPECIES_LIST.filter(s=>(!type.value||s.types.includes(type.value))&&[s.name,s.num,s.fr,s.archetype,...s.types].join(' ').toLowerCase().includes(q));
   const start=page*15,entries=rows.slice(start,start+15);
   prev.disabled=!page;next.disabled=start+15>=rows.length;
   status.textContent=rows.length?(start+1)+'–'+(start+entries.length)+' of '+rows.length:'No matching pets';
   const jobs=[];
   for(const sp of entries){
     const card=el('button'),img=el('img');img.alt='';
     card.setAttribute('aria-pressed',String(value===sp.name||value===sp.id));
     card.append(img,el('strong',sp.name),el('small',sp.types.join(' · ')));
     card.title='#'+sp.num+' · '+sp.archetype;
     card.onclick=()=>{dlg.close();commit(sp.name)};grid.append(card);
     jobs.push(()=>{
       const pet=buildPet(kit,sp);scene.add(pet);
       try{
         const box=new THREE.Box3().setFromObject(pet),c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3());
         camera.position.set(.38,.25,1).normalize().multiplyScalar(Math.max(s.y,s.x*.85,s.z*.85)*2.38).add(c);
         camera.lookAt(c);renderer.render(scene,camera);img.src=renderer.domElement.toDataURL();
       }finally{disposePet(pet)}
     });
   }
   const draw=()=>{if(!dlg.open||!renderer)return;for(let i=0;i<2&&jobs.length;i++)jobs.shift()();if(jobs.length)frame=requestAnimationFrame(draw)};
   frame=requestAnimationFrame(draw);
 };
 search.oninput=type.onchange=()=>{page=0;show()};prev.onclick=()=>{page--;show()};next.onclick=()=>{page++;show()};
 close.onclick=()=>dlg.close();dlg.onkeydown=e=>e.stopPropagation();
 dlg.onclose=()=>{cancelAnimationFrame(frame);renderer?.dispose();renderer?.forceContextLoss();dlg.remove()};
 dlg.showModal();search.focus();show();
}
