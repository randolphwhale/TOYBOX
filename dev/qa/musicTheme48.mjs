// A raw built-in may share its spelling with a local asset. Cue placement,
// cabinet input and tempo advisories must all use the runtime's selection.
import assert from 'node:assert/strict';
import {clockImpact} from '../../src/editor/MusicEntry.js';
import {linkedSong} from '../../src/editor/SongShelf.js';
import {lane,freshScore,publishScore} from '../../src/audio/score.js';
import {cueTimes} from '../../src/audio/songFile.js';
import {cabinetChart} from '../../src/audio/tapChart.js';
import {pickTrack} from '../../src/audio/director.js';
import {registerSongs,TRACKS} from '../../src/audio/musicEngine.js';

const source=freshScore('Bell on the path');
source.bpm=103;source.sig=3;
source.tracks=[{...lane('bell'),id:'bell',notes:[{pattern:0,step:2,pitch:4,length:1,velocity:1}]}];
source.tapLane='bell';
source.markers=[{id:'cue1',pattern:0,step:4,name:'Ring'}];
const song=publishScore(source);
const level={
  name:'Two tracks',version:1,settings:{},parts:[],
  ext:{songs:{meadow:song,home:song,old:song},music:{track:'song:old',extension:{text:'Keep me'}}}
};
const expectCue=bpm=>assert.deepEqual(cueTimes(level),[{name:'Ring',sec:Math.round(60000/bpm)/1000}]);
registerSongs(level.ext.songs);
assert.equal(pickTrack(level).id,'song:old');
expectCue(103);
assert.equal(cabinetChart(level,'@level').chart.notes.length,1);
level.settings.track='song:meadow';level.settings.bpm=120;
for(const [raw,id] of [['meadow','meadow'],['Meadow','meadow'],['home','cosy'],['HOME','cosy']]){
  level.settings.musicTrack=raw;
  assert.equal(pickTrack(level).id,id);
  assert.deepEqual(cueTimes(level),[],raw);
  assert.equal(cabinetChart(level,'@level').chart,null);
  assert.equal(clockImpact(level).sig,TRACKS[id].sig);
  assert.equal(cabinetChart(level,'song:home').chart.notes.length,1);
}
level.settings.musicTrack='Song:meadow';
assert.equal(pickTrack(level).id,'song:meadow');expectCue(120);
delete level.settings.musicTrack;
assert.equal(pickTrack(level).id,'song:meadow');
expectCue(120);assert.equal(clockImpact(level).sig,3);
level.settings.track='old';level.settings.bpm=0;
assert.equal(pickTrack(level).id,'song:old');expectCue(103);
const clock=(id,bpm)=>({type:'ch_beat_conductor',id,props:{bpm}});
level.parts=[clock('one',92),clock('two',156),clock('off',0)];
assert.equal(clockImpact(level).bpm,156);expectCue(156);
console.log('PASS three theme fields, bare, prefixed and conflicting built-in names, alias precedence and cue snap at conductor tempo');

const foreign={name:'Archive',ext:{songs:['recording',{foreign:1}]}};
const entry={id:'shelf/file/theme',key:'theme',score:song};
assert.throws(()=>linkedSong(foreign,entry.id,[entry]),/shelf|collection/);
assert.deepEqual(foreign.ext.songs,['recording',{foreign:1}]);
console.log('PASS unsupported collection kept intact on copy');
