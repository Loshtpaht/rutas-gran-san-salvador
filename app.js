'use strict';
const $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const map=L.map('map',{zoomControl:false,scrollWheelZoom:true}).setView([13.700,-89.247],12);
L.control.zoom({position:'bottomright'}).addTo(map);
// Public raster services: no CARTO key required. Routes render above both basemaps.
const imagery=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Imagery &copy; Esri, Vantor, Earthstar Geographics, GIS User Community',maxZoom:19,maxNativeZoom:19});
const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19});
let baseLayer,baseType='satellite',tileErrors=0;
function setBasemap(type,remember=true){
 if(baseLayer)map.removeLayer(baseLayer);
 baseType=type;tileErrors=0;$('map-error').hidden=true;
 baseLayer=type==='satellite'?imagery:streets;baseLayer.addTo(map);
 document.querySelectorAll('[data-basemap]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.basemap===type)));
 if(remember){try{localStorage.setItem('rutas-basemap',type)}catch{}}
}
[imagery,streets].forEach(layer=>{
 layer.on('tileerror',()=>{
  if(baseLayer!==layer||++tileErrors<4)return;
  if(baseType==='satellite'){
   setBasemap('streets',false);toast('No cargó la vista satelital. Cambiamos al mapa de calles.');
  }else $('map-error').hidden=false;
 });
 layer.on('tileload',()=>{if(baseLayer===layer)$('map-error').hidden=true});
});
document.querySelectorAll('[data-basemap]').forEach(b=>b.onclick=()=>setBasemap(b.dataset.basemap));
let initialBasemap='satellite';try{if(localStorage.getItem('rutas-basemap')==='streets')initialBasemap='streets'}catch{}
setBasemap(initialBasemap,false);
const linesLayer=L.layerGroup().addTo(map),stopsLayer=L.layerGroup().addTo(map),markersLayer=L.layerGroup().addTo(map);
let routes=[],active,variant=0,points=[],lengths=[],total=0,progress=0,playing=false,lastTime=0,bus,frame=0;
const endpoints={'MB44':['Santa Elena','Santísima Trinidad · Zacamil'],'34B':['Santa Elena','San Salvador · Terminal de Oriente'],'101A-1':['Las Delicias · Santa Tecla','Centro de San Salvador'],'101A-2':['Las Delicias · vía Utila','San Salvador'],'101B-1':['ACOVIT · Santa Tecla','Centro de San Salvador'],'101B-2':['Alpes Suizos · Santa Tecla','Centro de San Salvador']};
const shortTitles={'MB44':'Zacamil / Santa Elena','34B':'Santa Elena / San Salvador','101A-1':'Las Delicias / San Salvador','101A-2':'Santa Tecla / vía Utila','101B-1':'ACOVIT / San Salvador','101B-2':'Alpes Suizos / San Salvador'};
const toLL=c=>[c[1],c[0]];
const dist=(a,b)=>L.latLng(toLL(a)).distanceTo(L.latLng(toLL(b)));
// Preserve individual road vertices. Join unordered multipart records by their endpoints.
function orderedPath(feature,route){
 const g=feature.geometry;let parts=(g.type==='LineString'?[g.coordinates]:g.coordinates).map(p=>p.slice());
 const all=parts.flat();const west=all.reduce((a,b)=>a[0]<b[0]?a:b),east=all.reduce((a,b)=>a[0]>b[0]?a:b);
 let target;
 if(route.id==='MB44')target=feature.properties.RECORRIDO==='01'?[ -89.2498,13.66237]:[-89.20383,13.75107];
 else if(route.id==='34B')target=feature.properties.ORIGEN==='SAN SALVADOR'?[-89.18075,13.69792]:[-89.2498,13.66237];
 else target=feature.properties.ORIGEN==='SAN SALVADOR'?east:west;
 const path=[];
 while(parts.length){
  let best=0,reverse=false,min=Infinity;
  parts.forEach((p,i)=>{const loopBonus=dist(p[0],p.at(-1))<1?.01:0;const a=dist(target,p[0])-loopBonus,b=dist(target,p.at(-1))-loopBonus;if(a<min){best=i;reverse=false;min=a}if(b<min){best=i;reverse=true;min=b}});
  const part=parts.splice(best,1)[0];if(reverse)part.reverse();
  path.push(...part);target=part.at(-1);
 }
 return path;
}
function names(route,index){
 const pair=endpoints[route.id];const f=route.lines[index];
 const outward=route.id==='MB44'?f.properties.RECORRIDO==='01':f.properties.ORIGEN!=='SAN SALVADOR';
 return outward?pair:[pair[1],pair[0]];
}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function stop(){playing=false;cancelAnimationFrame(frame);$('play').innerHTML='<span>▶</span> Reproducir';lastTime=0}
function renderList(){
 $('routes').innerHTML=routes.map(r=>`<button class="route-option ${active?.id===r.id?'selected':''}" style="--route:${r.color}" data-route="${r.id}" aria-pressed="${active?.id===r.id}"><span class="route-pill">${r.id}</span><span class="route-info"><strong>${shortTitles[r.id]}</strong><small>${r.kind} · 2 sentidos</small></span><span class="selected-check">${active?.id===r.id?'✓':''}</span></button>`).join('');
 $('routes').querySelectorAll('button').forEach(b=>b.onclick=()=>select(b.dataset.route));
}
function bounds(){const ll=points.map(toLL);if($('compare').checked)routes.forEach(r=>r.paths[0].forEach(c=>ll.push(toLL(c))));return L.latLngBounds(ll)}
function fit(){
 if(!active)return;
 map.stop();map.invalidateSize({pan:false,animate:false});
 const mobile=matchMedia('(max-width:760px)').matches;
 const height=map.getSize().y;
 const cardHeight=document.querySelector('.route-card').getBoundingClientRect().height;
 map.fitBounds(bounds(),{paddingTopLeft:[24,118],paddingBottomRight:[48,mobile?35:Math.min(cardHeight+52,height*.55)],maxZoom:14,animate:false});
}
// iOS browser bars, font loading and orientation changes can resize the map after initial layout.
let fitFrame;
function scheduleFit(){cancelAnimationFrame(fitFrame);fitFrame=requestAnimationFrame(fit)}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleFit).observe($('map'));
if(document.fonts)document.fonts.ready.then(scheduleFit);

function drawLines(){linesLayer.clearLayers();if($('compare').checked)routes.filter(r=>r.id!==active.id).forEach(r=>L.polyline(r.paths[0].map(toLL),{color:r.color,weight:5,opacity:.85}).bindTooltip(r.id+' · '+r.title).on('click',()=>select(r.id)).addTo(linesLayer));
 L.polyline(points.map(toLL),{color:'#172c29',weight:11,opacity:.6,interactive:false}).addTo(linesLayer);
 L.polyline(points.map(toLL),{color:'#fff',weight:8,opacity:.95,lineJoin:'round'}).addTo(linesLayer);
 L.polyline(points.map(toLL),{color:active.color,weight:5,opacity:1,lineJoin:'round'}).addTo(linesLayer);
}
function drawStops(){stopsLayer.clearLayers();if(!$('stops').checked)return;active.stops.forEach(f=>{const p=f.properties;L.circleMarker(toLL(f.geometry.coordinates),{radius:5,color:active.color,fillColor:'#fff',fillOpacity:1,weight:2}).bindPopup('<strong>'+safe(p.NOMBRE||'Parada del registro VMT')+'</strong><br>Ruta '+safe(active.id)+'<br><small>Parada publicada por el VMT. Puede corresponder a cualquiera de los dos sentidos; vigencia por verificar.</small>').addTo(stopsLayer)})}
function select(id,dir=0){
 stop();active=routes.find(r=>r.id===id)||routes[0];variant=dir;points=active.paths[variant];progress=0;
 total=0;lengths=[0];for(let i=1;i<points.length;i++){total+=dist(points[i-1],points[i]);lengths.push(total)}
 document.documentElement.style.setProperty('--accent',active.color);
 $('key-id').textContent=active.id;$('route-badge').textContent=active.id;$('route-kind').textContent=active.kind;
 const n=names(active,variant);$('direction-text').textContent=n[0]+' → '+n[1];
 $('distance').textContent=(total/1000).toLocaleString('es-SV',{maximumFractionDigits:1});
 $('stops').disabled=!active.stops.length;if(!active.stops.length)$('stops').checked=false;
 $('stops').parentElement.title=active.stops.length?'Paradas de ambos sentidos según el registro VMT':'El registro de MB44 no incluye paradas';
 markersLayer.clearLayers();
 [0,points.length-1].forEach((i,k)=>L.marker(toLL(points[i]),{icon:L.divIcon({className:'',html:'<div class="endpoint"></div>',iconSize:[15,15],iconAnchor:[7,7]})}).bindTooltip((k?'Llegada: ':'Salida: ')+n[k]).addTo(markersLayer));
 bus=L.marker(toLL(points[0]),{zIndexOffset:1000,icon:L.divIcon({className:'',html:'<div class="bus-pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="3" width="14" height="17" rx="3"/><path d="M5 11h14M9 3v8M5 16h14M7 20v2m10-2v2"/><circle cx="8" cy="15" r=".8" fill="currentColor"/><circle cx="16" cy="15" r=".8" fill="currentColor"/></svg></div>',iconSize:[38,38],iconAnchor:[19,19]})}).bindTooltip('Ruta '+active.id+' · animación ilustrativa').addTo(markersLayer);
 drawLines();drawStops();renderList();updatePosition();fit();
 const url=new URL(location.href);url.hash=active.id+'/'+variant;history.replaceState(null,'',url);
}
function updatePosition(){
 $('progress').value=Math.round(progress*1000);const distance=total*progress;
 let i=1;while(i<lengths.length-1&&lengths[i]<distance)i++;
 const span=lengths[i]-lengths[i-1],t=span?(distance-lengths[i-1])/span:0,a=points[i-1],b=points[i];
 bus.setLatLng([a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t]);
 $('progress').setAttribute('aria-valuetext',Math.round(progress*100)+'% del recorrido');
}
function tick(now){if(!playing)return;if(lastTime)progress=Math.min(1,progress+(now-lastTime)/60000*Number($('speed').value));lastTime=now;updatePosition();if(progress===1){stop();toast('Llegaste al final del recorrido');return}frame=requestAnimationFrame(tick)}
$('play').onclick=()=>{if(!active)return;if(playing){stop();return}if(progress===1)progress=0;playing=true;lastTime=0;$('play').innerHTML='<span>Ⅱ</span> Pausar';frame=requestAnimationFrame(tick)};
$('progress').oninput=e=>{if(!active)return;progress=Number(e.target.value)/1000;updatePosition()};
$('reset').onclick=()=>{if(!active)return;stop();progress=0;updatePosition()};
$('reverse').onclick=()=>{if(active)select(active.id,1-variant)};
$('fit').onclick=()=>{if(active)fit()};$('compare').onchange=()=>{if(active){drawLines();fit()}};$('stops').onchange=drawStops;
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('Enlace de esta ruta copiado')}catch{toast('Copia el enlace desde la barra de tu navegador')}};
$('about').onclick=$('source-info').onclick=()=>$('info').showModal();$('close-info').onclick=()=>$('info').close();
$('info').onclick=e=>{if(e.target===$('info')){const r=$('info').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('info').close()}};
window.addEventListener('resize',scheduleFit);
window.addEventListener('orientationchange',scheduleFit);
window.addEventListener('hashchange',()=>{const [id,d]=decodeURIComponent(location.hash.slice(1)).split('/');if(routes.some(r=>r.id===id))select(id,d==='1'?1:0)});
fetch('routes.json').then(r=>{if(!r.ok)throw Error('datos');return r.json()}).then(data=>{
 routes=data;routes.forEach(r=>r.paths=r.lines.map(f=>orderedPath(f,r)));
 $('sources').innerHTML=routes.map(r=>`<a href="${r.source}" target="_blank" rel="noopener noreferrer">${r.id} · VMT ↗</a>`).join('');
 const [id,d]=decodeURIComponent(location.hash.slice(1)).split('/');select(id,d==='1'?1:0);
}).catch(()=>{$('routes').innerHTML='<p>No pudimos cargar los recorridos. <button onclick="location.reload()">Volver a intentar</button></p>';toast('No se pudieron cargar las rutas. Revisa tu conexión.')});
