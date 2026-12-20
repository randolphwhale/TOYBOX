import {createZoneDirector,fadeDuration,boundary} from './zoneDirector.js';
import {openHomeCabinet} from '../ui/arcade/homeBridge.js';
import {callScore,rememberCall} from './petCall.js';
import {sequenceIndex} from './arrangement.js';
// W3-11 music director: connects a play World to the music engine and the Beat Clock.
// attachWorld(ctx) -> system {update, frameUpdate, dispose} (World registers it; see docs/HOOKS3.md "W3-11 Audio"). It:
//   - picks the level's track: settings.musicTrack > kit mood (kart race, battle, home cosy, rpg town, challenge) >
//     the level's dominant franchise > sky hint (space / neon / night) > meadow
//   - builds ctx.beat (Beat Clock; BPM = settings.bpm 60-200, else the track's tempo; settings.timeSig 3|4; settings.swing)
//   - builds ctx.music { bpm, track, level (auto track), set(name, opts), auto(), play(), stop(), sting(kind), intensity(v),
//     layers (current inputs), tracks }
//   - feeds the adaptive layers every frame: danger (hostiles near the hero, recent hits, bosses), speed (hero / vehicle
//     speed), water (hero under water: lowpass + shimmer), pause / dialogue / death ducking, boss music while a boss bar is
//     up (then a clear sting and back), a victory sting on 'win'.
// Without attachWorld (the hook not wired yet) a light fallback still reacts: speed from the listener position, danger from
// combat SFX, ducking while a pausing modal is open.
import * as E from './musicEngine.js';
import { registerTriggers } from '../logic/vocab.js';
import { createBeatClock } from './beat.js';
import { pausesSim } from '../input/uiStack.js';

registerTriggers({musicCue:{fam:'Music',label:'music marker GROUP plays',slots:['group'],
  match:(when,cue)=>!+when.occurrence||+when.occurrence===cue.occurrence}},['musicCue']);
const KIT_TRACK = { kart: 'race', battle: 'battle', home: 'cosy', rpg: 'town', challenge: 'challenge' };
const KIT_PREFIX = { kart: ['kart_', 'kt_'], battle: ['bt_'], cards: ['card_'], home: ['home_'], rpg: ['rpg_'], challenge: ['ch_'] };
const FR = ['meadow', 'star', 'realm', 'tide', 'gulch', 'gloom', 'fern', 'volt', 'champ', 'crumb', 'frost', 'fold', 'dune', 'stomp', 'carni', 'cloud'];

// ---------------------------------------------------------------- track choice (pure: also used by tests / editor)
export function pickTrack(level, { registry = null, kits = null } = {}) {
  const st = level?.settings || {};
  const explicit = E.resolveTrack(st.musicTrack ?? st.track ?? level?.ext?.music?.track);
  if (explicit) return { id: explicit, why: 'setting' };
  const parts = Array.isArray(level?.parts) ? level.parts : [];
  const kitNames = new Set(kits ? Object.keys(kits) : []);
  if (!kits) for (const p of parts) { const t = p?.type || ''; for (const k in KIT_PREFIX) if (KIT_PREFIX[k].some((x) => t.startsWith(x))) kitNames.add(k); }
  for (const k of ['kart', 'battle', 'challenge', 'rpg', 'home']) if (kitNames.has(k)) return { id: k === 'rpg' && /night|cave|dungeon/.test(String(st.sky || '')) ? 'dungeon' : KIT_TRACK[k], why: 'kit:' + k };
  const count = {}; let total = 0;
  for (const p of parts) {
    const t = p?.type; if (typeof t !== 'string') continue;
    let f = null; try { f = registry?.getDef?.(t)?.franchise || null; } catch (e) {}
    if (!f) { const pre = t.split('_')[0]; if (FR.includes(pre)) f = pre; else if (t.startsWith('gear_') || t.startsWith('spell_')) { const p2 = t.split('_')[1]; if (FR.includes(p2)) f = p2; } }
    if (!f || !FR.includes(f)) continue;
    count[f] = (count[f] || 0) + 1; total++;
  }
  let best = null, bn = 0;
  for (const f in count) if (f !== 'meadow' && count[f] > bn) { bn = count[f]; best = f; }
  if (best && bn >= Math.max(3, 0.25 * total)) return { id: best, why: 'franchise' };
  const sky = String(st.sky || '');
  if (!total || (count.meadow || 0) < 3) { if (sky === 'space') return { id: 'star', why: 'sky' }; if (sky === 'neon') return { id: 'volt', why: 'sky' }; if (sky === 'night') return { id: 'gloom', why: 'sky' }; }
  return { id: 'meadow', why: 'default' };
}

// ---------------------------------------------------------------- live state
let active = null; // the attached world's state
const loose = { speed: 0, danger: 0, lastPos: null, lastT: 0 }; // fallback (no world attached)
const clamp01 = v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;

// A player in another racer's wake. Use the native value where available.
// Reading positions never changes the race or its timer.
export function slipstream(ctx){
  const measured=ctx.player?.mounted?.draft;
  if(measured!=null)return clamp01(+measured);
  const race=ctx.race,player=race?.playerRec,kart=player?.handle;
  if(!kart?.pos||!(kart.speed>5)||player.finished)return 0;
  const fx=Math.sin(kart.yaw),fz=Math.cos(kart.yaw);
  let best=0;
  for(const rec of race.racers||[]){
    const other=rec?.handle;
    if(!other?.pos||other===kart||rec.finished||!(other.speed>4)||
      Math.cos(other.yaw-kart.yaw)<.8||Math.abs(other.pos.y-kart.pos.y)>2)continue;
    const dx=other.pos.x-kart.pos.x,dz=other.pos.z-kart.pos.z;
    const ahead=dx*fx+dz*fz, side=Math.abs(dx*fz-dz*fx);
    if(ahead>1&&ahead<13&&side<2.4)
      best=Math.max(best,clamp01((13-ahead)/8)*clamp01((2.4-side)/1.3));
  }
  return best;
}
const nowS = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000);

function poll() {
  const A = active;
  let menu = false; try { menu = pausesSim(); } catch (e) {}
  if (!A) {
    const t = nowS();
    if (t - loose.lastT > 0.5) loose.speed *= 0.9;
    loose.danger *= 0.985;
    E.setInputs({ danger: loose.danger, speed: loose.speed, water: 0 });
    E.setDuck(menu ? 0.35 : 1, menu ? 1500 : 18000);
    return;
  }
  const ctx = A.ctx;
  const dialogue = !!ctx.paused && !menu;
  let duck = 1;
  if (menu) duck = 0.35; else if (A.won) duck = 0.4; else if (A.dead) duck = 0.4; else if (dialogue) duck = 0.65; else if (ctx.cutscene) duck = 0.8;
  const w = A.inputs.water;
  const filter = menu ? 1500 : w > 0.8 ? 850 : w > 0.2 ? 3500 : 18000;
  E.setDuck(duck*A.volume, Math.min(filter,A.areaFilter));
  E.setInputs(A.inputs);
}
E.setDirector(poll);

export function attachWorld(ctx) {
  if (!ctx || typeof ctx !== 'object') return null;
  const level = ctx.level || {}, st = level.settings || {};
  try { E.registerSongs(level.ext?.songs); } catch (e) {}
  const choice = pickTrack(level, { registry: ctx.registry, kits: ctx.kits && Object.keys(ctx.kits).length ? ctx.kits : null });
  const tr = E.TRACKS[choice.id] || E.TRACKS.meadow;
  const bpmSet = +st.bpm, sigSet = +st.timeSig;
  const clock = createBeatClock(ctx, { bpm: bpmSet >= 60 && bpmSet <= 200 ? bpmSet : tr.bpm, sig: sigSet === 3 || sigSet === 4 ? sigSet : tr.sig, swing: st.swing });
  const A = {
    ctx, clock, level: choice.id, why: choice.why, prevTrack: null, boss: false, won: false, dead: false, hurtT: 0, ruleIntensity: 0,
    volume:1, areaFilter:18000, inputs: { danger: 0, speed: 0, water: 0, intensity: 0 }, lastPos: null, scanT: 0, rawDanger: 0, offs: [], disposed: false,
  };
  ctx.beat = clock;
  const music = {
    get bpm() { return clock.bpm; }, get track() { return E.currentTrack(); }, get level() { return A.level; }, get playing() { return E.isPlaying(); },
    get layers() { return { ...A.inputs }; }, tracks: E.TRACK_LIST,
    set(name, o={}) {
      if(A.disposed||active!==A)return null;
      const command=String(name??'').trim().toLowerCase();
      const release=['auto','level','release','on'].includes(command);
      const id=release?'':['silence','off','stop'].includes(command)?'silence':E.resolveTrack(name);
      if(id==null)return null;
      if(command==='release')A.ruleIntensity=0;
      if(command==='on')E.play();
      const at=release||o.now?clock.beats:boundary(o.sync,o.marker,clock,tr.score);
      rule={id,at,token:o.token,scripted:!!o.scripted,fade:o.fade,beats:Math.max(0,+o.beats||0)};
      resolveZones(0,o);
      return id||requested;
    },
    // A jukebox can give up its own request, even if the next jukebox
    // deliberately plays the same song. It cannot cancel a later command.
    claim(name,opts={}){
      const token={};
      if(!music.set(name,{...opts,token}))return null;
      return ()=>{
        if(rule?.token===token)rule=null;
        if(overrideToken!==token)return;
        override='';overrideToken=null;overrideUntil=Infinity;scripted=false;
        resolveZones(0);
      };
    },
    scene(name,opts={}){
      if(A.disposed||active!==A)return null;
      const id=name==='silence'?name:E.resolveTrack(name);
      if(!id)return null;
      const request={id};
      sceneRequest=request;resolveZones(0,opts);
      return ()=>{
        if(sceneRequest!==request)return;
        sceneRequest=null;resolveZones(0,opts);
      };
    },
    auto() { return music.set('auto'); },
    release(){return music.set('release')},
    openHomeCabinet(world,options){
      if(world!==ctx||A.disposed||active!==A)return null;
      return openHomeCabinet(ctx,options);
    },
    speaker(id,{gain=1,pan=0,fade=.2}={}){
      if(A.disposed||active!==A)return null;
      const stop=E.startSpeaker(id);
      if(!stop)return null;
      stop.place(gain,pan,fade);
      const close=fade=>{owned.delete(close);stop(fade)};
      close.place=stop.place;owned.add(close);return close;
    },
    note(pitch,options){
      if(A.disposed||active!==A)return null;
      const stop=E.playKey(pitch,options,()=>owned.delete(stop));
      if(stop)owned.add(stop);
      return stop;
    },
    play() { return E.play(); }, stop(fade) { return E.stop(fade); },
    sting(kind, o) { return E.sting(kind, o); },
    intensity(v) { A.ruleIntensity = clamp01(+v || 0); return A.ruleIntensity; },
    setBpm(b) { return clock.setBpm(b); },
  };
  ctx.music = music;
  clock.onBpm = () => E.clockBpmChanged();
  if (active && active !== A) {active.disposed = true;active.stopSpeakers?.()}
  active = A;
  E.attachClock(clock);
  E.setTrack(choice.id, { fade: 1.2 });
  // Resolve only active music volumes. Queue by world beat, never a timer:
  // leaving before the boundary cancels a pending change, including on restart.
  const zones=new Set(),speakers=new Map(),owned=new Set(),volumes=createZoneDirector();
  let heard=[],stopMotif=null,stopPet=null;
  A.stopSpeakers=()=>{
    for(const item of speakers.values())item.stop();
    speakers.clear();
    for(const close of owned)close();
    owned.clear();
    stopMotif?.();stopMotif=null;
    stopPet?.();stopPet=null;
  };
  function spatialMix(){
    const voices=E.engineState.wantPlay&&E.isRunning()?heard:[];
    for(const [z,voice] of speakers){
      if(!voices.some(v=>v.zone===z)||z.part.props.musicCue!==voice.id){
        voice.stop(E.engineState.wantPlay?fadeDuration(z.part.props,false,clock.bpm):0);speakers.delete(z);
      }
    }
    for(const {zone,gain,pan} of voices){
      const props=zone.part.props;
      let voice=speakers.get(zone);
      if(!voice){
        const stop=E.startSpeaker(props.musicCue);if(!stop)continue;
        speakers.set(zone,voice={id:props.musicCue,stop});
      }
      if(voice.gain==null||Math.abs(voice.gain-gain)>.001||Math.abs(voice.pan-pan)>.005){
        voice.stop.place(gain,pan,voice.gain==null?fadeDuration(props,true,clock.bpm):.1);
        voice.gain=gain;voice.pan=pan;
      }
    }
  }
  music.addZone=z=>{zones.add(z);return ()=>{zones.delete(z);volumes.remove(z)}};
  let overrideToken=null,sceneRequest=null;
  let inside=null,requested=A.level,override='',rule=null,overrideUntil=Infinity,scripted=false;
  let owner='level',lastSample,remembered='',offset=0,entryBeat=0,transitionFade=0;
  const memory=new Map();
  A.zoneIntensity=0;
  A.areas=null;
  function resolveZones(dt,opts={}){
    if(A.disposed||active!==A)return;
    const player=ctx.player;
    const pos=player&&!player.dead&&!A.dead?player.pos:null;
    const state=volumes.sample(zones,pos,{
      clock,theme:tr.score,time:ctx.time||0,dt,calendar:ctx.clock,weather:ctx.weather?.kind,
      releaseOutside:['battle','rule','script','victory'].includes(owner),
      save:ctx.save,matrix:ctx.camera?.camera?.matrixWorld?.elements,resolve:E.resolveTrack
    });
    lastSample=state;
    let fade=opts.fade;
    if(clock.beats+1e-7>=overrideUntil){
      override='';overrideUntil=Infinity;overrideToken=null;scripted=false;
    }
    if(rule&&clock.beats+1e-7>=rule.at){
      override=rule.id;overrideToken=rule.token;scripted=rule.scripted;fade=rule.fade;
      overrideUntil=rule.beats?rule.at+rule.beats:Infinity;
      rule=null;
    }
    const winner=state.winner,prev=inside?.part.props,next=winner?.part.props;
    if(winner!==inside){
      if(inside&&state.left.includes(inside)&&prev.musicLeave==='continue'&&!winner){
        remembered=E.resolveTrack(prev.musicCue)||'';
      }else remembered='';
    }
    const battling=ctx.battle?.active;
    const rain=battling&&['rain','storm'].includes(ctx.weather?.kind);
    const night=battling&&(ctx.clock?.phase==='night'||ctx.clock?.night>.5);
    const combat=battling?(rain&&E.resolveTrack(st.petRainTheme))||
      (night&&E.resolveTrack(st.petNightTheme))||E.resolveTrack(st.petTheme)||'battle':
      A.boss&&st.bossMusic!==false?E.resolveTrack(st.bossTheme)||'boss':'';
    const victory=A.won?E.resolveTrack(st.victoryTheme):'';
    const script=sceneRequest?.id||(scripted&&override);
    const cover=victory||script||combat||override;
    const nextOwner=victory?'victory':script?'script':combat?'battle':override?'rule':winner?'zone':remembered?'continued':'level';
    const target=String(next?.musicCue||'').trim();
    const wanted=cover||(target==='silence'?target:E.resolveTrack(target))||remembered||A.level;
    const switched=wanted!==requested||owner!==nextOwner||(nextOwner==='zone'&&winner!==inside);
    if(switched){
      const leaving=inside!==winner&&prev&&!next;
      const duration=fade==null?(leaving?fadeDuration(prev,false,clock.bpm):fadeDuration(next,true,clock.bpm)):
        Math.max(0,Math.min(12,+fade||0));
      transitionFade=duration;
      memory.set(requested,Math.max(0,Math.floor((clock.beats-entryBeat)*4+offset)));
      let position=null;
      if(nextOwner==='zone'){
        if(next.musicPosition==='restart')position=0;
        else if(next.musicPosition==='resume')position=memory.get(wanted)||0;
        else if(next.musicPosition==='marker'){
          const name=String(next.musicTo||'').trim();
          position=E.TRACKS[wanted]?.score?.cues.find(c=>c.marker.name===name||c.marker.id===name)?.index??null;
        }
      }else if(nextOwner==='level'&&leaving&&prev.musicLeave==='restart')position=0;
      entryBeat=clock.beats;
      offset=position??clock.beats*4;
      if(wanted!=='silence')E.setTrack(wanted,{now:true,fade:duration,position});
      requested=wanted;owner=nextOwner;
    }
    inside=winner;
    if(!cover){
      for(const z of state.left)motif(z.part.props.musicExitMotif);
      for(const z of state.entered)motif(z.part.props.musicEnterMotif);
    }
    const targetVolume=wanted==='silence'?0:1;
    const rise=transitionFade?Math.min(1,dt/transitionFade):1;
    A.volume+=Math.max(-rise,Math.min(rise,targetVolume-A.volume));
    const hidden=!!cover||wanted==='silence';
    heard=hidden?[]:state.speakers;
    if(heard.length||speakers.size)spatialMix();
    A.areaFilter=hidden?18000:state.filter;
    A.zoneIntensity=hidden?0:state.intensity;
    A.areas=hidden?null:state.areas;
  }
  music.source=()=>{
    const next=lastSample?.waiting?.[0];
    return {
      speakers:heard.map(s=>s.zone.part.id),zone:inside?.part.id,requested,
      beat:rule?.at??next?.at,override,owner,cue:A.lastCue,
      pending:rule?.id??next?.zone?.part.id,
      layers:{...A.areas},mix:{...mix,areas:{...A.areas}},volume:A.volume,filter:A.areaFilter,
      active:lastSample?.active.map(z=>z.part.id)||[],
      lower:lastSample?.active.filter(z=>z!==inside&&z.part.props.musicCue).map(z=>z.part.id)||[],
      missing:lastSample?.missing||[]
    };
  };
  // ---- events
  const on = (name, fn) => { try { const off = ctx.events?.on?.(name, fn); if (typeof off === 'function') A.offs.push(off); else A.offs.push(() => { try { ctx.events?.off?.(name, fn); } catch (e) {} }); } catch (e) {} };
  function motif(track){
    if(!track||A.disposed||active!==A)return;
    stopMotif?.();
    stopMotif=E.playMotif(track);
  }
  const battle=()=>ctx.kits?.battle||ctx.battle;
  function playCall(rec,gain){
    if(!st.petCalls||A.disposed||active!==A||!E.engineState.wantPlay||!E.isRunning())return;
    const score=callScore(rec,battle(),clock.bpm,clock.sig);
    if(!score)return;
    stopPet?.();
    stopPet=E.previewScore(score,null,null,null,false,false,{once:true,gain,length:12,tail:.3});
  }
  on('petBefriended',({rec,how}={})=>{
    if(how==='starter'){
      rememberCall(rec,battle(),clock.bpm,clock.sig);
      if(!st.petMotif)playCall(rec,.64);
    }
    motif(st.petMotif);
  });
  on('petFoundItem',({rec}={})=>playCall(rec||battle()?.walker?.(),.32));
  on('battleStart',({spec}={})=>{
    if(spec?.wild?.shimmer)motif(st.rareMotif);
    else if(spec?.trainer||spec?.trainerLike)
      playCall(battle()?.walker?.()||battle()?.store?.party?.[0],.48);
    resolveZones(0);
  });
  on('battleEnd',()=>{stopPet?.(.1);stopPet=null;resolveZones(0)});
  on('cards',e=>{if(e?.kind==='duelWon')motif(st.cardMotif);});
  on('kartRace',e=>{if(e?.type==='finish'&&e.who==='player')motif(st.finishMotif);});
  on('time',()=>{if(ctx.clock?.phase==='dawn')motif(st.dawnMotif);});
  const mix = {};
  let lastLap=false, leading=false, lapAt=Infinity;
  on('kartRace', e=>{
    if(e?.type==='start'||e?.type==='countdown'){lastLap=false;leading=false;lapAt=Infinity;}
    if(e?.who!=='player')return;
    if(e.type==='finalLap'){lastLap=true;lapAt=st.lapSync==='bar'?boundary('bar','',clock):clock.beats;}
    if (e.place!=null)leading=e.place===1;
    if (['finish','eliminated','battleOver'].includes(e.type)){lastLap=false;leading=false;lapAt=Infinity;}
  });
  function sceneMix() {
    const weather=ctx.weather, season=ctx.clock?.calendar?.season;
    mix.night=clamp01(ctx.clock?.night??(ctx.clock?.phase==='night'?1:0));
    mix.day=1-mix.night;
    mix.rain=weather?.kind==='rain'||weather?.kind==='storm'?weather.intensity??1:0;
    mix.snow=weather?.kind==='snow'?weather.intensity??1:0;
    for (const key of ['spring','summer','autumn','winter'])mix[key]=season===key?1:0;
    mix.areas=A.areas;
    mix.finalLap=lastLap&&clock.beats+1e-7>=lapAt?1:0;
    mix.combo=clamp01((ctx.kits?.mode?.combo?.n??ctx.game?.combo??0)/8);
    mix.draft=slipstream(ctx);
    mix.leading=leading?1:0;
    mix.pet=ctx.kits?.battle?.store?.party?.length?1:0;
    mix.health=ctx.game?.hearts>0&&ctx.game.hearts<=Math.max(1,ctx.game.maxHearts/3)?1:0;
    E.setSceneMix(mix);
  }
  // Explicit markers in the level theme follow simulation time, independently
  // of music volume, optional audio deck changes, or a paused AudioContext.
  const cues=tr.score?.markers;
  let previous=-1;
  const counts=new Map();
  function emitMarkers(){
    if(!cues?.length)return;
    const score=tr.score, through=Math.floor(clock.beats*4+1e-7);
    if(through===previous)return;
    const from=previous<0||through-previous>64||through<previous?through:previous+1;
    previous=through;
    for(let tick=from;tick<=through;tick++) {
      const index=sequenceIndex(score,tick);
      if(!index||index===score.loopFrom&&tick>=score.loopTo)counts.clear();
      const {clip,step,repeat,marker:cue}=score.positions[index];
      if(!cue)continue;
      A.lastCue=cue.name;
      const occurrence=(counts.get(cue.name)||0)+1;
      counts.set(cue.name,occurrence);
      const payload={id:cue.id,name:cue.name,group:cue.name,channel:cue.channel,clip,repeat,step,occurrence,time:clock.timeOf(tick/4)};
      if(cue.channel)ctx.signals?.pulse?.(cue.channel);
      ctx.events?.emit?.('musicCue',payload);
      ctx.rules?.fire?.('musicCue',payload);
    }
  }
  on('bossbar', (b) => {
    if (A.disposed || !b) return;
    if (b.visible && !A.boss) { A.boss=true; if (st.bossMusic!==false) E.sting('danger'); }
    else if (b.visible===false && A.boss) { A.boss=false; if (st.bossMusic!==false) E.sting('boss_clear'); }
    resolveZones(0);
  });
  on('win', () => { if (A.disposed) return; A.won = true; resolveZones(0); });
  on('playerDied', () => { A.dead=true;volumes.clear();remembered='';resolveZones(0); });
  on('respawn', () => { A.dead=false;volumes.clear();remembered='';resolveZones(0); });
  on('playerHurt', () => { A.hurtT = 3.5; });
  on('music', (m) => {
    if (A.disposed || !m) return;
    if (m.intensity != null && Number.isFinite(+m.intensity)) A.ruleIntensity = clamp01(+m.intensity);
    if(m.motif){motif(m.motif);return}
    if(m.theme)music.set(m.theme,m);
  });
  const sys = {
    name: 'music',
    update() { if (!A.disposed) { clock.update(); emitMarkers(); } },
    frameUpdate(dt) {
      if (A.disposed) return;
      dt = Math.max(1e-3, Math.min(0.1, +dt || 0.016));
      const p = ctx.player;
      // speed: position delta (covers running, vehicles, mounts, flight)
      let spd = 0;
      if (p?.pos) { if (A.lastPos) { const dx = p.pos.x - A.lastPos.x, dy = p.pos.y - A.lastPos.y, dz = p.pos.z - A.lastPos.z; spd = Math.hypot(dx, dy * 0.5, dz) / dt; if (spd > 80) spd = 0; } A.lastPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; }
      const sTarget = clamp01((spd - 7.5) / 14);
      A.inputs.speed += (sTarget - A.inputs.speed) * Math.min(1, dt / (sTarget > A.inputs.speed ? 0.6 : 1.5));
      // water
      const under = p && p.state === 'swim' ? (p.swimSub === 'surface' ? 0.3 : 1) : 0;
      A.inputs.water += (under - A.inputs.water) * Math.min(1, dt / 0.35);
      // danger: scan hostiles 4x a second
      if ((A.scanT -= dt) <= 0) { A.scanT = 0.25; A.rawDanger = scanDanger(ctx, p); }
      if (A.hurtT > 0) A.hurtT -= dt;
      const dTarget = clamp01(A.rawDanger + (A.hurtT > 0 ? 0.35 * Math.min(1, A.hurtT / 2) : 0) + (A.boss ? 0.6 : 0));
      A.inputs.danger += (dTarget - A.inputs.danger) * Math.min(1, dt / (dTarget > A.inputs.danger ? 0.5 : 3));
      resolveZones(dt);
      if(active===A)sceneMix();
      A.inputs.intensity = Math.max(A.ruleIntensity,A.zoneIntensity);
      // Turn-based battles advance on audio time while the world is frozen.
      // Seeking the music back to the same beat every few seconds stutters.
      if(!ctx.paused&&!ctx.battle?.active)E.lock();
    },
    dispose() {
      A.disposed = true;A.stopSpeakers();
      for (const off of A.offs) { try { off(); } catch (e) {} } A.offs = [];
      try { clock.dispose(); } catch (e) {}
      if (active === A) { active = null; E.setSceneMix(null); E.attachClock(null); E.setInputs({ danger: 0, speed: 0, water: 0, intensity: 0 }); E.setDuck(1, 18000); }
    },
  };
  return sys;
}

function scanDanger(ctx, p) {
  if (!p?.pos) return 0;
  const list = ctx.worldRef?.entities || ctx.entities || [];
  let sum = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || e === p || e.alive === false || e.dead || e.inactive || !e.pos) continue;
    const boss = !!(e.isBoss || e.def?.boss);
    if (!boss && e.def?.category !== 'enemies') continue;
    if (e.friendly || e.team === 'player' || e.tamed) continue;
    const d = Math.hypot(e.pos.x - p.pos.x, (e.pos.y - p.pos.y) * 0.6, e.pos.z - p.pos.z);
    const R = boss ? 28 : 15; if (d > R) continue;
    const clockwork = !!(e.behavior?.kinematic);
    sum += (1 - d / R) * (boss ? 1.2 : clockwork ? 0.12 : 0.5);
  }
  return clamp01(sum * 0.9);
}

// ---------------------------------------------------------------- fallback feeds (Sfx.js calls these)
const DANGER_SFX = { hurt: 0.5, explode: 0.25, cannon: 0.2, roar: 0.3, boss_roar: 0.6, blast: 0.2, enemy_hit: 0.12, slash: 0.08, swing: 0.05, laser: 0.08, shoot: 0.06 };
export function noteSfx(name) { if (!active) { const v = DANGER_SFX[name]; if (v) loose.danger = clamp01(loose.danger + v); } }
export function noteListener(p) {
  if (active || !p) return;
  const t = nowS();
  if (loose.lastPos && t > loose.lastT) { const dt = t - loose.lastT; if (dt < 0.25) { const spd = Math.hypot(p.x - loose.lastPos.x, p.z - loose.lastPos.z) / dt; const target = spd > 80 ? loose.speed : clamp01((spd - 7.5) / 14); loose.speed += (target - loose.speed) * Math.min(1, dt / 1); } }
  loose.lastPos = { x: p.x, z: p.z }; loose.lastT = t;
}
export const directorActive = () => !!active;
export const worldRequest = (id,o) => active?.ctx.music?.set(id,o);
export const activeLevelTrack = () => active?.level || null;
