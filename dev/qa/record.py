"""Record Toybox test executions without treating exit status as proof of gameplay.

Run from a disposable project copy after reviewing the requested scripts. Redirect
script-specific output separately. For example,
  python dev/qa/record.py ../evidence/base39 gravity attacks
  python dev/qa/record.py ../evidence/next browser
  python dev/qa/record.py ../evidence/starter view40 special40 moves40
  python dev/qa/record.py ../evidence/newcase --case dev/qa/someCase.mjs
"""
import argparse, datetime, hashlib, json, os, platform, signal, subprocess, sys, time
from pathlib import Path

# A group is a convenience for selecting work. No implicit test execution.
GROUPS = {
    'gravity': 'ribbon39 mesh39 actors39 gravity23 surface25 riders25 spin31 flip37',
    'attacks': 'pulse38 press38 windows38 contact37',
    'encounters': 'arena33 clock35 giants36 replay36 duel37',
    'roster': 'roster38-moon roster38-column',
    'browser': 'browser39 browser38',
    'view40': 'flip40 flip40Gravity flip40Areas door40Gravity aim40Gravity foe40Entry mechanisms40 view40Travel',
    'special40': 'stomp40 ride40 special40-heat special40-orbits special40-sight special40-traps',
    'moves40': 'v2_hud.test knack40 v1_rules_vocab v2_rules.test options32 v1_feel.test v1_water.test controls32 lens34',
    'power40': 'tower40',
    'edit': 'edit_audit resize24',
    'arcade': 'arcade20',
    'chunks': 'w3_chunks',
}

def utc():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds')

def fingerprint(f):
    with f.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def tracked_files(root,extra):
    selection=set(extra)
    for d in ('src','public','dev','assets'):
        selection.update(f for f in (root/d).rglob('*') if f.is_file() and 'node_modules' not in f.parts)
    for name in ('package.json','package-lock.json','index.html','vite.config.js'):
        selection.add(root/name)
    return {os.path.relpath(p,root):fingerprint(p) for p in sorted(selection) if p.is_file()}

def jobs(groups,extra,dist):
    for group in dict.fromkeys(groups):
        for key in GROUPS[group].split():
            name,shape=key,''
            if key.startswith('roster38-'):
                name,shape=key.split('-',1)
            command=['node','dev/qa/'+name+'.mjs']
            if name=='w3_chunks':
                if not dist:raise ValueError('chunks requires --dist')
                command.extend(['--dist',dist])
            yield (key,group,command,{'SHAPE':shape} if shape else {})
    for path in extra:
        yield (path.stem,'extra',['node',str(path)],{})

def run_one(key,group,cmd,overrides,root,out,timeout):
    item={'name':key,'group':group,'argv':cmd,'overrides':overrides,
          'started':utc(),'status':'not-run','review':'pending','log':key+'.log'}
    start=time.monotonic()
    with (out/item['log']).open('xb') as log:
        if not (root/cmd[1]).is_file():
            item['status']='missing-script'
            log.write(('Missing script '+cmd[1]+'\n').encode())
        else:
            try:
                proc=subprocess.Popen(cmd,cwd=root,env={**os.environ,**overrides},stdin=subprocess.DEVNULL,
                                      stdout=log,stderr=subprocess.STDOUT,start_new_session=os.name=='posix')
                try:
                    code=proc.wait(timeout=timeout)
                    item.update(status='exit-zero' if code==0 else 'exit-nonzero',returncode=code)
                except (subprocess.TimeoutExpired,KeyboardInterrupt) as error:
                    if os.name=='posix':
                        try:os.killpg(proc.pid,signal.SIGKILL)
                        except ProcessLookupError:pass
                    else:proc.kill()
                    proc.wait()
                    if isinstance(error,KeyboardInterrupt):raise
                    item['status']='timeout'
            except OSError as error:
                item['status']='start-error'
                log.write((str(error)+'\n').encode())
    item['duration_s']=round(time.monotonic()-start,3)
    item['bytes']=(out/item['log']).stat().st_size
    item['sha256']=fingerprint(out/item['log'])
    return item

def write_report(out,summary):
    pending=out/'run.tmp'
    pending.write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    pending.replace(out/'run.json')

def main():
    parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output',type=Path,help='New directory for immutable logs')
    parser.add_argument('groups',nargs='*',help=', '.join(GROUPS))
    parser.add_argument('--root',type=Path,default=Path.cwd())
    parser.add_argument('--dist')
    parser.add_argument('--timeout',type=float,default=1800,help='seconds per script')
    parser.add_argument('--case',action='append',type=Path,default=[],help='additional Node QA script, repeatable')
    parser.add_argument('--plan',action='store_true')
    args=parser.parse_args()
    if any(g not in GROUPS for g in args.groups):parser.error('unknown group')
    if not (args.timeout>0 and args.timeout<float('inf')):parser.error('bad timeout')
    root=args.root.resolve()
    out=args.output.resolve()
    if not root.is_dir():parser.error('expected a project folder')
    try:queue=list(jobs(args.groups,args.case,args.dist))
    except ValueError as error:parser.error(str(error))
    if not queue:parser.error('select one or more groups or --case')
    if len({r[0] for r in queue})!=len(queue):parser.error('script names must be unique')
    if args.plan:
        for key,group,cmd,overrides in queue:print(group,key,overrides,cmd)
        return 0
    if out.exists():parser.error('output exists, choose a new directory')
    if any(out.is_relative_to(root/name) for name in ('src','public','dev','assets')):parser.error('output under source')
    files=[(root/p).resolve() for p in args.case]
    if 'browser' in args.groups:files.append(root.parent/'Toybox-Builder.html')
    summary={'began':utc(),'node':subprocess.check_output(['node','--version'],text=True).strip(),
             'python':platform.python_version(),'platform':platform.platform(),'timeout_s':args.timeout,
             'browser_path':os.getenv('PUPPETEER_EXECUTABLE_PATH'),
             'planned':[j[0] for j in queue],'results':[],'claim':'Execution record only. Read assertions and logs before crediting coverage.'}
    try:
        summary['checkout']=subprocess.check_output(['git','rev-parse','--verify','HEAD'],cwd=root,stderr=subprocess.DEVNULL,text=True).strip()
    except (OSError,subprocess.CalledProcessError):
        pass
    out.mkdir(parents=True,exist_ok=False)
    initial=tracked_files(root,files)
    origin=out/'inputs.json'
    origin.write_text(json.dumps(initial,indent=2,sort_keys=True)+'\n')
    summary['input_manifest_sha256']=fingerprint(origin)
    write_report(out,summary)
    try:
        for job in queue:
            entry=run_one(*job,root,out,args.timeout)
            summary['results'].append(entry)
            write_report(out,summary)
            print(entry['name'],entry['status'],entry['duration_s'],'s',entry['bytes'],'bytes',flush=True)
    finally:
        after=tracked_files(root,files)
        summary['changed_inputs']=sorted(k for k in initial.keys()|after.keys() if initial.get(k)!=after.get(k))
        summary['ended']=utc()
        write_report(out,summary)
    return int(bool(summary['changed_inputs']) or len(summary['results'])!=len(queue)
               or any(row['status']!='exit-zero' for row in summary['results']))

if __name__=='__main__':sys.exit(main())
