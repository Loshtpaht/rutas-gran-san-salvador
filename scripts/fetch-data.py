import urllib.request, json, pathlib, concurrent.futures
root=pathlib.Path(__file__).resolve().parents[1]
base='https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/'
specs=[('MB44','MB044X0','#dc4d36','Microbús','Zacamil / Santa Elena'),('34B','AB034B0','#2563a6','Autobús','Santa Elena / San Salvador'),('101A-1','AB101A1','#087e8b','Autobús','Las Delicias / San Salvador'),('101A-2','AB101A2','#25845d','Autobús','Santa Tecla / San Salvador'),('101B-1','AB101B1','#c07916','Autobús','ACOVIT / San Salvador'),('101B-2','AB101B2','#8551af','Autobús','Alpes Suizos / San Salvador')]
def get(url):
 return json.load(urllib.request.urlopen(url,timeout=40))
def fetch(spec):
 id,code,color,kind,title=spec
 url=base+code+'/FeatureServer'
 meta=get(url+'?f=json'); lines=[]; stops=[]
 for layer in meta['layers']:
  data=get(url+'/'+str(layer['id'])+'/query?where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&f=geojson')
  if layer['geometryType']=='esriGeometryPolyline':lines=data['features']
  else:stops=data['features']
 for line in lines:
  print(id,line['properties'])
 return dict(id=id,code=code,color=color,kind=kind,title=title,source=url,lines=lines,stops=stops)
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: routes=list(pool.map(fetch,specs))
(root/'dist'/'routes.json').write_text(json.dumps(routes,ensure_ascii=False,separators=(',',':')))
