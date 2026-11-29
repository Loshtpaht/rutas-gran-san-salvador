import json,math,re
from pathlib import Path
from html.parser import HTMLParser
root=Path(__file__).resolve().parents[1]/'dist'
r=json.loads((root/'routes.json').read_text())
assert {x['id'] for x in r}=={'MB44','34B','101A-1','101A-2','101B-1','101B-2','42A','42B','42C'}
def dist(a,b):return math.hypot((a[0]-b[0])*108000,(a[1]-b[1])*111000)
for x in r:
 assert len(x['lines'])==len(x['animationPaths'])==len(x['partialPaths'])==len(x['outbound'])==2
 for i,(f,path) in enumerate(zip(x['lines'],x['animationPaths'])):
  g=f['geometry'];parts=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
  vertices={tuple(p) for part in parts for p in part}
  assert all(tuple(p) in vertices for p in path),x['id']
  assert all(-89.5<p[0]<-89 and 13.5<p[1]<14 for p in path)
  originalEdges={(tuple(a),tuple(b)) for part in parts for a,b in zip(part,part[1:])}
  for a,b in zip(path,path[1:]):
   assert dist(a,b)<2 or (tuple(a),tuple(b)) in originalEdges or (tuple(b),tuple(a)) in originalEdges,(x['id'],'invented segment')
 for f in x['stops']:
  assert f['properties'].get('Ruta',x['code'])==x['code']
  assert f['geometry']['type']=='Point' and f['properties']['NOMBRE']
 print(x['id'],len(x['stops']),'paradas; 2 sentidos válidos')
class Html(HTMLParser):
 def __init__(self):super().__init__();self.ids=set()
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if 'id' in a:self.ids.add(a['id'])
  for key in ['src','href']:
   val=a.get(key,'')
   if val.startswith(('app.js','style.css','vendor/')):assert (root/val.split('?')[0]).exists()
h=Html();h.feed((root/'index.html').read_text())
js=(root/'app.js').read_text()
assert set(re.findall(r"\$\('([^']+)'\)",js))<=h.ids
print('Total:',sum(len(x['stops']) for x in r),'registros de paradas')
print('Integridad del trazado, códigos de ruta e identificadores HTML verificados.')
