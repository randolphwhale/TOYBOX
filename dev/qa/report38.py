from pathlib import Path
import csv
from collections import Counter
d=Path('docs/qa/release/build38')
def log(n):return [l.split() for l in (d/(n+'.log')).read_text().splitlines() if l.strip()]
names={s.split('|')[1].strip() for s in (d.parent/'build37/boss-matrix.md').read_text().splitlines() if s.startswith('| ') and s.split('|')[1].strip()!='Enemy'}
assert len(names)==67
results={};phases={}
for n in ['arena33','clock35','giants36','replay36','duel37','finalmoon','finalcolumn','lanemoon','lanecolumn']:
 for t in log(n):
  assert t[0]!='ERROR'
  if len(t)<4 or t[1] not in ['moon','column']:continue
  key=t[2],t[1]
  if t[0]=='win' and n.startswith('final'):phases[key]=t[-1]
  if t[0] not in ['goal','realm_token','gulch_token','volt_token','crumb_golden_spoon','pickup','pair']:continue
  if t[2] in ('gulch_boiler_twin_b','volt_power_node'):continue
  assert t[3]=='true',t
  if t[0]=='pair':assert t[2]=='star_twin_tugs' and float(t[4])<=0
  results[key]=(n,t[4] if t[0]=='pickup' else 'both defeated' if t[0]=='pair' else 'goal_star' if t[0]=='goal' else t[0])
assert set(results)=={(i,k) for i in names for k in ['moon','column']}
print(Counter(v for n,v in results.values()))
with (d/'encounters.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['type','surface','test log','verified outcome','additional roster states observed'])
 for (i,k),(n,v) in sorted(results.items()):w.writerow([i,k,n,v,phases.get((i,k),'')])
skips={t[1] for t in log('contact37') if t[0]=='skip'}
attempted=set(); spawned=set();active=set()
for mode in ['foot','kart']:
 rows=list(csv.DictReader((d/(mode+'.csv')).open()))
 assert len(rows)==116 and {r['type'] for r in rows}==skips
 for r in rows:
  if int(r['requests']):attempted.add(r['type'])
  if r['spawns']:spawned.add(r['type'])
  if int(r['activeBody']):active.add(r['type'])
 print(mode, {col:sum(bool(int(r[col])) for r in rows) for col in ['requests','accepted','mounted','activeBody']},'spawns',sum(bool(r['spawns']) for r in rows))
print('combined',len(attempted),len(spawned),len(active),'no observed signals',len(skips-attempted-spawned-active))
(d/'follow-up.txt').write_text('No contact-active parent, hurt calls or spawned entities during these short approaches. Check triggers, supporting pieces and non-damaging interactions.\n'+'\n'.join(sorted(skips-attempted-spawned-active))+'\n')
