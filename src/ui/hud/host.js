import {h} from '../../editor/dom.js';
import {sizedName} from '../../parts/sizes.js';
import {glyphHTML,glyphInfo} from '../../input/glyphs.js';
import {mirror,units} from '../handheld/mirror.js';

const CSS=`
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.hb-all{position:absolute;inset:0;pointer-events:none;color:#5b3a2b;font-size:14.5u}
.hud.has-host :is(.hud-controls,.hx-hints,.hx-spells,.hx-weapon,.hx-wardrobe,.hx-knack){display:none}
.hx-host[hidden],.hx-borrow[hidden],.hb-hint[hidden]{display:none}
.hx-host{position:absolute;left:8u;bottom:var(--hz-host,8u);width:176u;padding:6u 10u 10u;--hh:card #fffaf0 paper 9}
.hx-host.hb-eye{top:var(--hz-eye-host,8u);right:8u;bottom:auto;left:auto}
.hx-borrow{position:absolute;left:50%;bottom:25%;transform:translateX(-50%);display:flex;align-items:center;gap:5u;white-space:nowrap;padding:5u 11u 9u;font-size:16u;--hh:card #fffaf0 paper 8}
.hb-head,.hb-row,.hb-hint,.hb-key{display:flex;align-items:center;gap:4u}
.hb-head{justify-content:space-between;gap:8u} .hb-head b{font-size:17u;font-weight:800;line-height:1} .hb-mode{font-size:13u;color:#8f6d5b;text-align:right}
.hb-row{margin-top:5u;gap:7u} .hb-row .hb-key{min-width:22u;justify-content:center} .hb-verb{flex:1;min-width:0} .hb-verb b{font-weight:400;line-height:1}
.hb-meter{height:8u;margin-top:2u;--hh:sunk #ecd8ae 4} .hb-meter i{display:block;height:100%;width:0;--hh:plain gold 4} .hb-aim .hb-meter i{--hh:plain teal 4} .hb-state{display:none}
.hb-chain{display:flex;flex-wrap:wrap;gap:1u 5u;margin-top:4u;font-size:13u;color:#8f6d5b} .hb-chain i{display:none} .hb-chain .now{color:#c4283f} .hb-chain .past{color:#cbb58f}
.hb-moves{display:flex;flex-wrap:wrap;gap:3u 9u;margin-top:6u;padding-top:5u;font-size:13.5u;--hh:line} .hb-steer{gap:1u}
.hud.has-host .hb-warning{bottom:auto!important;top:calc(50% + 42px);white-space:nowrap}
`;
function style(){if(document.getElementById('hb-css'))return;const s=document.createElement('style');s.id='hb-css';s.textContent=units(CSS);document.head.append(s)}

const modes={
 walk:'Walk',waddle:'Waddle',creep:'Crawl',run:'Run',sidle:'Scuttle',tread:'Drive',
 roller:'Roll',roll:'Roll',skate:'Glide',shell:'Walk',guard:'March',heavy:'March',
 hop:'Hop',spring:'Spring',fly:'Fly',jet:'Fly',hover:'Hover',climb:'Climb',
 swim:'Swim',rope:'Reel',fixed:'Turn',root:'Turn'
};
const key=action=>h('span',{class:'hb-key',html:glyphHTML(action,{context:'foot',size:'inline'})});
const tag=(action,text)=>h('span',{class:'hb-hint'},key(action),text);
function steer(b){
 const look=b.w.ctx.firstPerson?.active&&b.speed===0;
 const controls=look?['lookLeft','lookRight']:['up','left','down','right'];
 const seen=new Set(),nodes=[];
 for(const id of controls){
  const glyph=glyphInfo(id),index=glyph.code||glyph.label;
  if(seen.has(index))continue;
  seen.add(index);nodes.push(key(id));
 }
 return h('span',{class:'hb-hint hb-steer'},...nodes,b.speed?'Move':'Turn');
}
const write=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const time=t=>Math.max(.1,t).toFixed(1)+' s';
const box=cls=>h('div',{class:cls});
function row(action,cls){
 const fill=h('i'),name=h('b'),state=h('span',{class:'hb-state'});
 const el=h('div',{class:'hb-row '+cls},key(action),
  h('div',{class:'hb-verb'},name,h('div',{class:'hb-meter'},fill)),state);
 return {el,fill,name,state};
}
function meter(row,label,status,amount){
 write(row.name,label);write(row.state,status);
 const percent=Math.round(Math.max(0,Math.min(1,amount))*100);
 if(row.done!==percent){
  row.fill.style.width=percent+'%';
  row.el.classList.toggle('ready',percent===100);
  row.done=percent;
 }
}

export class HostCard{
 constructor(root){
  this.root=root;this.el=box('hx-host');this.el.hidden=true;
  this.invite=box('hx-borrow');
  this.invite.hidden=true;
  this.all=box('hb-all');this.all.append(this.el,this.invite);root.append(this.all);
  if(!document.__qaStub){style();this.drawn=mirror(this.all,{hud:true})}
 }
 detach(){
  this.target=this.built=this.current=null;
  this.root.classList.remove('has-host');
  this.el.hidden=this.invite.hidden=true;
 }
 build(b){
  this.current=b.host;
  this.title=h('b',{},b.name);
  this.note=h('span',{class:'hb-mode'});
  const head=h('div',{class:'hb-head'},this.title,this.note);
  this.attack=row('attack','hb-attack');
  this.aim=row('aim','hb-aim');
  const foot=box('hb-moves');
  if(!b.speed||b.jump===0&&b.mode!=='guard'&&b.mode!=='shell')foot.append(steer(b));
  if(b.jump==='climb')foot.append(tag('jump','Wall climb'));
  if(b.jump==='swim'||b.jump==='fly'||b.jump==='rope'){
   this.up=tag('jump','Rise');this.down=tag('crouch','Dive');foot.append(this.up,this.down);
  }
  if(b.jump>0)foot.append(tag('jump','Jump'));
  if(['guard','shell'].includes(b.mode))foot.append(tag('crouch','Brace'));
  foot.append(tag('action','Hop out'));
  this.el.replaceChildren(head,this.attack.el);
  if(b.sequence){
   const chain=box('hb-chain');
   this.steps=b.phrases.map(word=>h('span',{},word));
   this.steps.forEach((el,i)=>{if(i)chain.append(h('i',{},'›'));chain.append(el)});
   this.el.append(this.aim.el,chain);
  }
  this.el.append(foot);
 }
 update(ctx,dirty){
  const b=ctx.borrow,e=b?.host,candidate=b?.candidate;
  if(this.current!==e){
   this.current=e;
   this.root.classList.toggle('has-host',!!e);
   this.el.hidden=!e;
  }
  if(this.target!==candidate||dirty||e&&!this.invite.hidden){
   this.target=candidate;this.invite.hidden=!candidate||!!e;
   if(candidate&&!e){
    const name=sizedName(ctx.registry.getDef(candidate.part.type),candidate.part)||'foe';
    this.invite.replaceChildren(key('action'),' Borrow '+name);
   }
  }
  if(!e)return;
  if(this.built!==e||this.entry!==b.entryTime||this.fp!==ctx.firstPerson?.active||dirty){
   this.fp=ctx.firstPerson?.active;
   this.el.classList.toggle('hb-eye',!!this.fp);
   this.build(b);this.built=e;this.entry=b.entryTime;this.stage=-1;
  }
  const dry=b.jump==='swim'&&!e.body.water;
  if(b.jump==='swim'){
   write(this.up.lastChild,dry?'Flop':'Rise');this.down.hidden=dry;
  }
  const note=b.blockedUntil>ctx.time||b.stuck?'Find headroom':b.locked?'Asleep':b.stun?'Stunned':
    b.reflect?'Reflecting':b.guard?'Guarding':dry?'On land':modes[b.mode];
  write(this.note,note);
  const locked=b.locked||b.stuck,active=b.stage>=0;
  let state=locked?'Locked':b.wind?'Winding up':b.rush||b.jet?'Active':b.quake?'Landing':b.focus>=1?'Charged':
   b.focus?time((1-b.focus)*b.focusTime):b.stun?time(b.stun):b.cool?time(b.cool):active?'Combo':'Ready';
  meter(this.attack,b.primary,state,locked?0:b.focus||1-b.cool/b.baseCool);
  if(b.sequence){
   const busy=locked||b.wind||b.rush||b.quake||b.stun||b.cool;
   state=active?b.stage+' / '+b.sequence.length:b.charge?time(b.charge):busy?'Wait':'Ready';
   meter(this.aim,b.moveName,state,locked?0:b.charge?1-b.charge/b.fullCharge:1);
   if(this.stage!==b.stage){
    this.stage=b.stage;
    this.steps.forEach((el,j)=>{el.className=j===b.stage-1?'now':j<b.stage?'past':''});
   }
  }
 }
}
