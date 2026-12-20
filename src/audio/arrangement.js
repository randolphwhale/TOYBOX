// The sequencer and the game share this timing model. One step is a
// sixteenth note. Public files keep the v2 grid and an integer PPQ projection.
export const PPQ = 480;
export const STEP_TICKS = PPQ / 4;
export const MAX_CLIPS = 32;
export const MAX_LANES = 12;
export const MAX_NOTES = 4096;
export const MAX_ONSETS = 128;
export const stepTick = n => Math.round((n.step + (n.delay || 0)) * STEP_TICKS);
export const noteTicks = n => Math.round(n.length * STEP_TICKS);

// Project imports preserve the source data even if a future or damaged
// score exceeds these limits. Reject that score before trimming, allocating
// expanded clips, or replacing an editable draft.
export function scoreSizeProblem(song){
  if(!song||typeof song!=='object')return 'Missing song.';
  const over=(a,limit)=>Array.isArray(a)&&a.length>limit;
  if(over(song.order,MAX_CLIPS)||over(song.clips,MAX_CLIPS))return 'Up to 32 clips fit in an arrangement.';
  if(over(song.markers,832))return 'Up to 832 cues fit in a song.';
  if(over(song.tracks,MAX_LANES))return 'Up to 12 lanes fit in a song.';
  if(Array.isArray(song.tracks)){
    for(const [i,l] of song.tracks.entries()){
      if(over(l?.notes,MAX_NOTES))return 'Lane '+(i+1)+' exceeds 4,096 notes.';
      if(over(l?.gainMap,832))return 'Lane '+(i+1)+' exceeds 832 automation points.';
    }
  }
  if(Array.isArray(song.clips)){
    let steps=0;
    for(const c of song.clips){
      if(+c?.repeat>MAX_CLIPS)return 'A clip can repeat up to 32 times.';
      steps+=(+c?.length||8*(song.sig===3?3:4))*(+c?.repeat||1);
    }
    if(steps>MAX_CLIPS*8*(song.sig===3?3:4))return 'The arrangement exceeds 64 bars.';
  }
  return '';
}
const int = (v, a, b, fallback) => Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v))) : fallback;
const safeKey = value => typeof value === 'string' && /^[\w.-]{1,48}$/.test(value);
export function makeId(prefix, items) {
  const used = new Set(items.map(v => v.id));
  for (let i = 1; ; i++) if (!used.has(prefix + i)) return prefix + i;
}
export function stableIds(prefix, items) {
  const taken = new Set(), reserved = new Set(items.map(x => x.id));
  let next = 1;
  for (const x of items) {
    if (!safeKey(x.id) || taken.has(x.id)) {
      while (reserved.has(prefix + next)) next++;
      x.id = prefix + next++;
    }
    taken.add(x.id);
  }
}

export function cleanArrangement(raw, song) {
  const width = song.sig * 8;
  song.clips = song.order.map((_, i) => {
    const c = raw?.clips?.[i];
    const start = int(c?.start, 0, width - 1, 0);
    return {
      id:c?.id, start, length:int(c?.length, 1, width - start, width - start),
      repeat:int(c?.repeat, 1, MAX_CLIPS, 1), transpose:int(c?.transpose, -24, 24, 0)
    };
  });
  stableIds('clip', song.clips);
  if (raw?.loop) {
    const a = song.clips.findIndex(c => c.id === raw.loop.from);
    const b = song.clips.findIndex(c => c.id === raw.loop.to);
    if (a >= 0 && b >= a) song.loop = {from:song.clips[a].id, to:song.clips[b].id};
  }
}

// Bound the expanded timeline, including explicit repeats. A shortened clip
// can repeat many times without consuming more pattern slots.
export function arrangementSize(song) {
  return song.clips.reduce((sum, c) => sum + c.length * c.repeat, 0);
}
export function checkDuration(song) {
  if (arrangementSize(song) > MAX_CLIPS * song.sig * 8) {
    throw Error('That arrangement runs past 64 bars. Shorten a clip or reduce its repeats.');
  }
}
export function buildTimeline(song, patterns) {
  checkDuration(song);
  const markers = new Map(song.markers.map(m => [m.pattern * 32 + m.step, m]));
  const steps = [], positions = [], cues = [], starts = [];
  let loopFrom = 0, loopTo;
  let peak = 0;
  for (let i = 0; i < song.clips.length; i++) {
    const c = song.clips[i], pattern = song.order[i];
    starts.push(steps.length);
    if (song.loop?.from === c.id) loopFrom = steps.length;
    const source = patterns.get(pattern);
    const rows = source.slice(c.start, c.start + c.length);
    // Check before allocating a fresh note array for every transposition.
    if(rows.some(row=>row.length>MAX_ONSETS))requirePlayable({peak:MAX_ONSETS+1});
    if (c.transpose) {
      for (let j = 0; j < rows.length; j++) {
        rows[j] = rows[j].map(n => song.tracks[n.i].voice === 'drum' ? n :
          {...n,pitch:Math.max(-36,Math.min(48,n.pitch + c.transpose))});
      }
    }
    for (let repeat = 0; repeat < c.repeat; repeat++) {
      for (let j = 0; j < rows.length; j++) {
        const step = c.start + j;
        const marker = markers.get(pattern * 32 + step);
        const index = steps.length;
        if (marker) cues.push({index, marker, clip:i, repeat});
        positions.push({clip:i, repeat, pattern, step, marker});
        peak = Math.max(peak, rows[j].length);
        steps.push(rows[j]);
      }
    }
    if (song.loop?.to === c.id) loopTo = steps.length;
  }
  starts.push(steps.length);
  Object.assign(song,{steps,positions,cues,starts,loopFrom,loopTo:loopTo ?? steps.length,peak});
  return song;
}

// Play the introduction once. A rendered full arrangement also includes
// any coda after the loop. Clip playback and audition choose their own span.
export function sequenceIndex(song, tick) {
  if (tick < song.loopTo) return Math.max(0, tick);
  return song.loopFrom + (tick - song.loopFrom) % (song.loopTo - song.loopFrom);
}
export function playbackSpan(song, clip = null) {
  if (clip === 'loop') return [song.loopFrom, song.loopTo];
  if (clip == null) return [0, song.steps.length];
  if (!Number.isInteger(clip) || clip < 0 || clip >= song.order.length) throw Error('Choose a valid clip.');
  return [song.starts[clip], song.starts[clip+1]];
}
export function cueAtOrAfter(song, name, tick) {
  if (!song?.cues?.length || !name) return null;
  const loop = song.loopTo - song.loopFrom;
  let next = Infinity;
  for (const cue of song.cues) {
    if (cue.index >= song.loopTo || (cue.marker.name !== name && cue.marker.id !== name)) continue;
    const base = cue.index;
    if (base < tick && base < song.loopFrom) continue;
    next = Math.min(next, base < tick ? base + Math.ceil((tick-base)/loop) * loop : base);
  }
  return Number.isFinite(next) ? next : null;
}
export function requirePlayable(song) {
  if (song.peak > MAX_ONSETS) throw Error('Up to '+MAX_ONSETS+' simultaneous note starts fit in one step. Spread the chord or mute a lane.');
  return song;
}
