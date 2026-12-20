// The editor copies a referenced song into the level at the point of use.
// No project IDs escape into level settings, rules, scenes or trigger props.
import {writableSongs} from '../audio/trackReference.js';
import {projectSongs,roomSongs} from '../audio/songFile.js';
import {inspectScore} from '../audio/scoreImport.js';
import {MUSIC_VOICES} from '../audio/musicEngine.js';
import {SetExt} from './History.js';

export function availableSongs(level,board=globalThis.window?.__tbGameBoard){
  const editing=board?.editingLevel?.();
  const entries=editing?projectSongs(board.currentGame()).filter(s=>s.levelId!==editing):[];
  const current=level.ext?.atlas?.current||'main';
  return [
    ...roomSongs(level.ext,editing||'_','This level').filter(s=>s.area!==current),
    ...entries
  ];
}
export const shelfOptions=entries=>entries.map(s=>[s.id,'Copy · '+s.label]);
export function linkedSong(level,key,entries){
  if(!key?.startsWith('shelf/'))return {track:key};
  const entry=entries.find(s=>s.id===key);
  if(!entry)throw Error('This project song is no longer available.');
  const result=inspectScore(entry.score,MUSIC_VOICES);
  if(!writableSongs(level.ext?.songs))throw Error('The existing song collection uses a different format. No songs changed.');
  const songs=level.ext?.songs||{};
  const signature=JSON.stringify(entry.score);
  for(const [id,score] of Object.entries(songs)){
    if(score?.version===2&&JSON.stringify(score)===signature)return {track:'song:'+id};
  }
  let id=entry.key;
  if(!/^[a-z0-9_.-]{1,48}$/i.test(id)||id in songs){
    let i=1;while('tune'+i in songs)i++;
    id='tune'+i;
  }
  const next={...songs,[id]:structuredClone(entry.score)};
  return {track:'song:'+id,score:entry.score,songs:next,warnings:result.warnings,
    update:new SetExt('songs',level.ext?.songs,next)};
}
export function chooseLocal(ed,key,entries,accept){
  let chosen;
  try{chosen=linkedSong(ed.store.getLevel(),key,entries)}
  catch(e){ed.ui?.toast?.(e.message,'bad');return}
  accept(chosen);
  if(chosen.warnings?.length)ed.ui?.toast?.(chosen.warnings.join(' '),'info');
}
