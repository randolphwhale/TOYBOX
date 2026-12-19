import csv
from pathlib import Path
from collections import Counter
d=Path('docs/qa/release/build37')
def logs(name):return [s.split() for s in (d/(name+'.log')).read_text().splitlines() if s.strip()]
def data(name):return {r['type']:r for r in csv.DictReader((d/(name+'.csv')).open())}
review,skip=({s[1] for s in logs('contact37') if s[0]==k} for k in ('review','skip'))
assert 'failed: 0' in (d/'contact37.log').read_text()
m,c=data('moon'),data('cylinder')
assert m.keys()==c.keys() and len(m)==552 and len(review)==20
ordinary=m.keys()-review
print('ordinary, tested, skipped',len(ordinary),len(ordinary-skip),len(ordinary&skip))
for a in [m,c]:
 print(Counter(a[i]['mode'] for i in ordinary),Counter(a[i]['actor'] for i in ordinary),sum(float(a[i]['size'])>1 for i in ordinary),sum(int(a[i]['field'])>0 for i in ordinary))
for names in [('beforeMoon','beforeCylinder'),('moon','cylinder')]:
 jumps=[(i,k,r['maxStep']) for k in names for i,r in data(k).items() if float(r['maxStep'])>2]
 print(names,len(jumps),len([i for i,k,x in jumps if i in ordinary]),jumps[:4])
with (d/'ordinary.csv').open('w') as f:
 w=csv.writer(f)
 w.writerow(['type','boundary tests','sphere field ticks','cylinder field ticks','cylinder size','actual mode','sphere states','cylinder states','sphere largest step','cylinder largest step'])
 for i in sorted(ordinary):
  w.writerow([i,0 if i in skip else 36,m[i]['field'],c[i]['field'],c[i]['size'],c[i]['mode'],m[i]['states'],c[i]['states'],m[i]['maxStep'],c[i]['maxStep']])
prior=set()
for l in (d.parent/'build36/boss-matrix.md').read_text().splitlines():
 if l.startswith('| '):
  i,s=map(str.strip,l.split('|')[1:3])
  if s in ('Sphere','Cylinder') and i not in ('gulch_boiler_twin_b','volt_power_node'):prior.add((i, 'moon' if s=='Sphere' else 'column'))
print(len(prior),review&{k[0] for k in prior})
if not (d/'duel37.log').exists():quit()
found={}; extra={}
for n in ['replay36','arena33','clock35','giants36','duel37','extramoon','extracolumn']:
 for t in logs(n):
  if len(t)<4 or t[1] not in ['moon','column']:continue
  key=t[2],t[1]
  if t[0] in ['goal','realm_token','gulch_token','volt_token','crumb_golden_spoon']:
   if t[3]=='true':found[key]=(n,t[0])
   else:extra[key]='Defeat logged, reward unverified'
  elif t[0]=='open':extra[key]='Open'
print('missing',prior-found.keys(),Counter(found[k][1] for k in prior if k in found))
assert len(prior)==94 and prior<=found.keys()
with (d/'boss-matrix.md').open('w') as f:
 for ids,title in [({i for i,s in prior},'Original encounters'),(review,'Additional bosses and mini-bosses')]:
  print('# '+title+'\n\n|Enemy|Sphere|Cylinder|\n|---|---|---|',file=f)
  for i in sorted(ids):
   row=[i]
   for s in ('moon','column'):
    k=i,s
    row.append(' • '.join(found[k]) if k in found else extra[k])
   print('| '+' | '.join(row)+' |',file=f)
  print(file=f)
  print(Counter('collected' if k in found else extra.get(k) for k in [(i,s) for i in ids for s in ['moon','column']]))
