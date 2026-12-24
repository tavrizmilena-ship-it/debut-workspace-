#!/bin/bash
set -e
rm -rf /home/claude/pub && cp -r /home/claude/demo/out /home/claude/pub && cd /home/claude/pub && rm -f index.txt 404.html
python3 - <<'PY'
import os, re
root='/home/claude/pub'
for dp, dns, fns in os.walk(root, topdown=False):
    for n in fns+dns:
        if n.startswith('_'): os.rename(os.path.join(dp,n), os.path.join(dp,'u'+n))
for dp, _, fns in os.walk(root):
    for f in fns:
        if f.endswith(('.js','.html','.css')):
            p=os.path.join(dp,f); s=open(p,encoding='utf-8').read()
            t=s.replace('./_next/','./u_next/').replace('/_next/','/u_next/').replace('/_buildManifest.js','/u_buildManifest.js').replace('/_ssgManifest.js','/u_ssgManifest.js')
            if f.endswith('.css'): t=re.sub(r'url\((?:\./|/)?u?_next/static/media/', 'url(../media/', t)
            if t!=s: open(p,'w',encoding='utf-8').write(t)
PY
find . -type f | sed 's#^\./##' | sort | python3 -c "import sys,json;print(json.dumps([{'as':l.strip(),'path':'/home/claude/pub/'+l.strip()} for l in sys.stdin]))" > /tmp/files.json
echo packaged $(python3 -c "import json;print(len(json.load(open('/tmp/files.json'))))") files
