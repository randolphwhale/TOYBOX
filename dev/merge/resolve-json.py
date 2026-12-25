# Resolves merge conflicts in JSON lists (approved.json, combosLooked.json, pieceRules.known.json): keeps both sides of new entries, and for
# the known-fault lists keeps faults both sides still have plus any new one. usage: python3 dev/merge/resolve-json.py FILE...
import re,json,subprocess,sys
def show(st,f): return subprocess.run(['git','show',f':{st}:{f}'],capture_output=True,text=True).stdout
for f in sys.argv[1:]:
  s=open(f).read(); base=json.loads(show(1,f))
  def fix(m):
    a,b=m[1],m[2]
    la,lb=a.rstrip('\n').split('\n'),b.rstrip('\n').split('\n')
    if 'known' in f:
      out=[]
      assert len(la)==len(lb),(len(la),len(lb))
      for x,y in zip(la,lb):
        k=re.match(r'\s*"(\w+)": ',x)[1]; X=json.loads(x[x.index('['):x.rindex(']')+1]); Y=json.loads(y[y.index('['):y.rindex(']')+1]); B=next((v[k] for v in [base]+[q for q in base.values() if isinstance(q,dict)] if k in v),[])
        r=sorted((set(X)&set(Y))|(set(X)-set(B))|(set(Y)-set(B))); print(f,k,len(X),len(Y),len(B),len(r)); out.append(x[:x.index('[')]+json.dumps(r)+x[x.rindex(']')+1:])
      return '\n'.join(out)+'\n'
    # union of object entries: the block after is a shared closing brace
    a=a.rstrip('\n'); b=b.rstrip('\n'); 
    ind=re.match(r'\s*',b)[0]
    return a+'\n'+ind+'},\n'+b+'\n'
  s=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',fix,s,flags=re.S)
  d=json.loads(s,object_pairs_hook=lambda p:(_ for _ in ()).throw(ValueError('dup '+str([k for k,_ in p if [q for q,_ in p].count(k)>1]))) if len({k for k,_ in p})<len(p) else dict(p)); open(f,'w').write(s); print(f,'ok')
