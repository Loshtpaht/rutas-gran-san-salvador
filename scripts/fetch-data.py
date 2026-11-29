"""Download official route geometry and stops; retain raw geometry and stop provenance."""
import urllib.request, urllib.parse, json, pathlib, concurrent.futures, math
root=pathlib.Path(__file__).resolve().parents[1]
base='https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/'
general=base+'Recorridos_y_paradas_de_rutas_de_El_Salvador_WFL1/FeatureServer'
specs=[('MB44','MB044X0','#dc4d36','Microbús','Zacamil / Santa Elena'),('34B','AB034B0','#2563a6','Autobús','Santa Elena / San Salvador'),('101A-1','AB101A1','#087e8b','Autobús','Las Delicias / San Salvador'),('101A-2','AB101A2','#25845d','Autobús','Santa Tecla / San Salvador'),('101B-1','AB101B1','#c07916','Autobús','ACOVIT / San Salvador'),('101B-2','AB101B2','#8551af','Autobús','Alpes Suizos / San Salvador'),('42A','AB042A0','#c63d78','Autobús','Ciudad Merliot / San Salvador'),('42B','AB042B0','#627935','Autobús','Santa Tecla / San Salvador'),('42C','AB042C0','#436bcc','Autobús','La Sabana / San Salvador')]
def get(url):return json.load(urllib.request.urlopen(url,timeout=45))
def query(url,where='1=1'):
 q=urllib.parse.urlencode({'f':'geojson','where':where,'outFields':'*','outSR':'4326','resultRecordCount':2000})
 j=get(url+'/query?'+q)
 if j.get('error'):raise RuntimeError(j['error'])
 if j.get('exceededTransferLimit'):raise RuntimeError('Pagination required: '+url)
 return j['features']
def distance(a,b):return math.hypot((a[0]-b[0])*108000,(a[1]-b[1])*111000)
def prepare(feature,routeid):
 g=feature['geometry'];parts=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
 prop=feature['properties'];out=prop.get('ORIGEN')!='SAN SALVADOR'
 if routeid=='42C':out=prop['RECORRIDO']=='01'
 if routeid=='MB44':
  out=prop['RECORRIDO']=='01';target=[-89.2498,13.66237] if out else [-89.20383,13.75107]
 elif routeid=='34B':target=[-89.2498,13.66237] if out else [-89.18075,13.69792]
 else:
  endpoints=[p[k] for p in parts for k in [0,-1]]
  target=min(endpoints,key=lambda p:p[0]) if out else max(endpoints,key=lambda p:p[0])
 weights=[sum(distance(a,b) for a,b in zip(p,p[1:])) for p in parts]
 # Seek the longest continuous trail from the known origin. Detached fragments are
 # retained in the displayed raw geometry, never joined by invented straight lines.
 best=(0,[])
 def visit(at,used,score,trail):
  nonlocal best
  if score>best[0]:best=(score,trail)
  for i,p in enumerate(parts):
   if i in used:continue
   for reverse in [False,True]:
    if reverse and distance(p[0],p[-1])<1:continue
    if distance(at,p[-1] if reverse else p[0])<2:
     visit(p[0] if reverse else p[-1],used|{i},score+weights[i],trail+[(i,reverse)])
 starts=sorted([p[k] for p in parts for k in [0,-1]],key=lambda p:distance(p,target))
 visit(starts[0],set(),0,[])
 path=[]
 for i,rev in best[1]:path.extend(parts[i][::-1] if rev else parts[i])
 assert len(path)>1
 assert all(distance(a,b)<1500 for a,b in zip(path,path[1:])),routeid
 return path,len(best[1])<len(parts),out

def fetch(spec):
 id,code,color,kind,title=spec;url=base+code+'/FeatureServer'
 meta=get(url+'?f=json');lines=[];dedicated=[];dates=[]
 for layer in meta['layers']:
  data=query(url+'/'+str(layer['id']))
  lm=get(url+'/'+str(layer['id'])+'?f=json')
  dates.append(lm.get('editingInfo',{}).get('dataLastEditDate'))
  if layer['geometryType']=='esriGeometryPolyline':lines=data
  elif layer['geometryType']=='esriGeometryPoint':dedicated=data
 latest=query(general+'/0',"Ruta = '"+code+"'")
 stops=latest or dedicated;stop_source=general+'/0' if latest else (url if dedicated else None)
 for f in stops:
  p=f['properties'];p['NOMBRE']=p.get('NOMBRE') or p.get('Parada_PGO') or 'Parada sin nombre'
 r=dict(id=id,code=code,color=color,kind=kind,title=title,source=url,lines=lines,stops=stops,stopsSource=stop_source,stopsDatasetYear=2022 if latest else (2019 if dedicated else None),fetchedAt='2026-11-29',geometryEditedAt=max((x for x in dates if x),default=None))
 prep=[prepare(f,id) for f in lines];r['animationPaths']=[x[0] for x in prep];r['partialPaths']=[x[1] for x in prep];r['outbound']=[x[2] for x in prep]
 print(id,'paradas:',len(stops),'tramos parciales:',r['partialPaths'])
 return r
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:routes=list(pool.map(fetch,specs))
p=root/'dist'/'routes.json';tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(routes,ensure_ascii=False,separators=(',',':')));tmp.replace(p)
