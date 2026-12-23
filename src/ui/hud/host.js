import {h} from '../../editor/dom.js';
import {sizedName} from '../../parts/sizes.js';
import {glyphHTML,glyphInfo} from '../../input/glyphs.js';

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
  row.fill.style.transform='scaleX('+percent/100+')';
  row.el.classList.toggle('ready',percent===100);
  row.done=percent;
 }
}

export class HostCard{
 constructor(root){
  this.root=root;this.el=box('hx-host');this.el.hidden=true;
  this.invite=box('hx-borrow');
  this.invite.hidden=true;
  root.append(this.el,this.invite);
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
  const head=h('div',{class:'hb-head'},h('i',{class:'hb-ring'}),this.title,this.note);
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
