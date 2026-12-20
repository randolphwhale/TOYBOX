// Resolve level-local names without registering a song or changing the
// current world's tracks. Older files used settings.track or ext.music.track.
// Gameplay prefers built-ins and their aliases before a bare local key.
// A song: prefix always selects the producer's local asset.
import {TRACK_DATA,TRACK_ALIASES} from './tracks.js';

const builtins=new Set(TRACK_DATA.map(t=>t.id));
export function trackReference(level,raw){
  const settings=level?.settings;
  const name=String(raw??settings?.musicTrack??settings?.track??level?.ext?.music?.track??'').trim();
  if(!name)return '';
  const songs=level?.ext?.songs;
  const lower=name.toLowerCase();
  if(lower.startsWith('song:')){
    if(songs&&name.startsWith('song:')&&Object.hasOwn(songs,name.slice(5)))return name;
    if(songs&&Object.hasOwn(songs,lower.slice(5)))return lower;
    return name;
  }
  if(builtins.has(lower))return lower;
  if(Object.hasOwn(TRACK_ALIASES,lower))return TRACK_ALIASES[lower];
  if(songs&&Object.hasOwn(songs,name))return 'song:'+name;
  return TRACK_DATA.find(track=>track.label.toLowerCase()===lower)?.id||name;
}
export const songKey=track=>track.startsWith('song:')?track.slice(5):'';
export function levelTempo(level,fallback){
  const conductors=(level?.parts||[]).filter(p=>p?.type==='ch_beat_conductor'&&Number.isFinite(+p.props?.bpm)&&+p.props?.bpm>0);
  const explicit=+level?.settings?.bpm;
  const effective=conductors.length?+conductors.at(-1).props.bpm:
    explicit>=60&&explicit<=200?explicit:fallback;
  return {conductors,bpm:Math.max(60,Math.min(200,effective))};
}
export const writableSongs=songs=>songs==null||
  (typeof songs==='object'&&!Array.isArray(songs));
