// The editor can inspect quest keys without loading the RPG engine. Use one
// interpretation of map- and array-shaped definitions everywhere. Older
// unnamed quests received a process-wide serial on every normalization. The
// first pass remains compatible and the keys now survive later visits.
export function questRows(source) {
  const rows = Array.isArray(source) ? source :
    Object.entries(source || {}).map(([id,q]) => q && typeof q === 'object' ? {id,...q} : null);
  const names = new Set(rows.filter(q=>q?.id).map(q=>String(q.id)));
  let missing = 0;
  return rows.flatMap((q,i)=>{
    if (!q || typeof q !== 'object' || Array.isArray(q)) return [];
    if (q.id) return [{...q,id:String(q.id)}];
    let id = 'quest' + (i+1) + '_' + (++missing);
    while (names.has(id)) id += '_';
    names.add(id);
    return [{...q,id}];
  });
}

// The Rules and Game Board pickers can suggest flags that decisions turn on.
// A clear-only effect cannot open a gate, so exclude it from the suggestions.
export function rewardFlags(book, quests) {
  const out = new Set(), rows = list => Array.isArray(list) ? list : [];
  function add(effect) {
    if (typeof effect?.flag === 'string' && effect.flag && !effect.clear && effect.on !== false)
      out.add(effect.flag);
  }
  for (const scene of rows(book?.scenes)) for (const reply of rows(scene?.answers)) add(reply);
  for (const q of questRows(quests)) {
    add(q.rewards);
    for (const step of rows(q.steps)) for (const reply of rows(step?.options)) {
      for (const effect of [].concat(reply?.set || [])) add(effect);
      add(reply?.story);
    }
  }
  return out;
}
