# Makes a playground page: python3 mksite.py DIST LEVEL.json START-SCREEN.html OUT "Page title"
# DIST is a fresh `npx vite build --outDir DIST --emptyOutDir`. Edit the words in the start screen for your own page.
import json,shutil,sys,os
dist,level,screen,out,title=sys.argv[1:6];second=sys.argv[6] if len(sys.argv)>6 else None  # a second level, for a start screen that uses `second`
t=open(screen).read();css,rest=t.split('<!--BODY-->');mark=rest.index('<!--TAIL');body=rest[:mark];tail=rest[rest.index('-->',mark)+3:]
if os.path.exists(out):
    if not os.path.exists(out+'/assets/app.js'):sys.exit(out+' exists and is not a playground folder; choose another')
    shutil.rmtree(out)
shutil.copytree(dist,out)
# the title screen is skipped by the page itself, as ?notitle does
p=out+'/assets/app.js';s=open(p).read();assert s.count('e.has("notitle")')==1,'the minified name changed: find has("notitle") in app.js';open(p,'w').write(s.replace('e.has("notitle")','e.has("notitle")||window.playground'))
p=out+'/index.html';s=open(p).read();s=s.replace('<title>Toybox Builder</title>','<title>'+title+'</title>').replace('</head>',css+'</head>')
assert '<script>window.app = null;' in s
s=s.replace('<script>window.app = null;',body.rstrip()+'window.app = null;')
s=s.replace('</body>','<script type="module">\nconst level='+json.dumps(json.load(open(level)))+';\n'+('const second='+json.dumps(json.load(open(second)))+';\n' if second else '')+tail.strip()+'</body>')
open(p,'w').write(s)
