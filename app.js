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
const endpoints={'MB44':['Santa Elena','Santísima Trinidad · Zacamil'],'34B':['Santa Elena','San Salvador · Terminal de Oriente'],'101A-1':['Las Delicias · Santa Tecla','Centro de San Salvador'],'101A-2':['Las Delicias · vía Utila','San Salvador'],'101B-1':['ACOVIT · Santa Tecla','Centro de San Salvador'],'101B-2':['Alpes Suizos · Santa Tecla','Centro de San Salvador'],'42A':['Ciudad Merliot · Santa Tecla','San Salvador'],'42B':['Santa Tecla','Centro de San Salvador'],'42C':['La Sabana · Santa Tecla','San Salvador']};
const shortTitles={'MB44':'Zacamil / Santa Elena','34B':'Santa Elena / San Salvador','101A-1':'Las Delicias / San Salvador','101A-2':'Santa Tecla / vía Utila','101B-1':'ACOVIT / San Salvador','101B-2':'Alpes Suizos / San Salvador','42A':'Ciudad Merliot / San Salvador','42B':'Santa Tecla / San Salvador','42C':'La Sabana / San Salvador'};
const toLL=c=>[c[1],c[0]];
const dist=(a,b)=>L.latLng(toLL(a)).distanceTo(L.latLng(toLL(b)));
const geometryParts=f=>f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
function names(route,index){
 const pair=endpoints[route.id];const f=route.lines[index];
 const outward=route.outbound[index];
 return outward?pair:[pair[1],pair[0]];
}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function stop(){playing=false;cancelAnimationFrame(frame);$('play').innerHTML='<span>▶</span> Reproducir';lastTime=0}
function renderList(){
 $('routes').innerHTML=routes.map(r=>`<button class="route-option ${active?.id===r.id?'selected':''}" style="--route:${r.color}" data-route="${r.id}" aria-pressed="${active?.id===r.id}"><span class="route-pill">${r.id}</span><span class="route-info"><strong>${shortTitles[r.id]}</strong><small>${r.kind} · ${r.stops.length ? r.stops.length+' paradas' : 'sin paradas registradas'}</small></span><span class="selected-check">${active?.id===r.id?'✓':''}</span></button>`).join('');
 $('routes').querySelectorAll('button').forEach(b=>b.onclick=()=>select(b.dataset.route));
}
function bounds(){const ll=geometryParts(active.lines[variant]).flat().map(toLL);if($('compare').checked)routes.forEach(r=>geometryParts(r.lines[0]).flat().forEach(c=>ll.push(toLL(c))));return L.latLngBounds(ll)}
function fit(){
 if(!active)return;
 map.stop();map.invalidateSize({pan:false,animate:false});
 const mobile=matchMedia('(max-width:760px)').matches;
 const height=map.getSize().y;
 const cardHidden=$('route-panel').hidden;
 const cardHeight=cardHidden?0:$('route-panel').getBoundingClientRect().height;
 map.fitBounds(bounds(),{paddingTopLeft:[24,118],paddingBottomRight:[48,mobile?35:(cardHidden?80:Math.min(cardHeight+52,height*.55))],maxZoom:14,animate:false});
}
// iOS browser bars, font loading and orientation changes can resize the map after initial layout.
let fitFrame;
function scheduleFit(){cancelAnimationFrame(fitFrame);fitFrame=requestAnimationFrame(fit)}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleFit).observe($('map'));
if(document.fonts)document.fonts.ready.then(scheduleFit);

// Collapse desktop panels independently without stopping playback or resetting a route.
const desktopLayout=matchMedia('(min-width:761px)');
let controlsCollapsed=false,sidebarCollapsed=false;
function applyPanelVisibility(){
 const cardHidden=desktopLayout.matches&&controlsCollapsed;
 const sideHidden=desktopLayout.matches&&sidebarCollapsed;
 $('route-panel').hidden=cardHidden;
 $('routes-sidebar').hidden=sideHidden;
 $('show-controls').hidden=!cardHidden;
 $('hide-controls').setAttribute('aria-expanded',String(!cardHidden));
 $('show-controls').setAttribute('aria-expanded',String(!cardHidden));
 $('toggle-sidebar').setAttribute('aria-expanded',String(!sideHidden));
 $('toggle-sidebar').textContent=sideHidden?'Mostrar rutas':'Ocultar lista';
 document.body.classList.toggle('controls-collapsed',cardHidden);
 document.body.classList.toggle('sidebar-collapsed',sideHidden);
 requestAnimationFrame(()=>map.invalidateSize({pan:false,animate:false}));
}
$('hide-controls').onclick=()=>{controlsCollapsed=true;applyPanelVisibility();$('show-controls').focus()};
$('show-controls').onclick=()=>{controlsCollapsed=false;applyPanelVisibility();$('hide-controls').focus()};
$('toggle-sidebar').onclick=()=>{sidebarCollapsed=!sidebarCollapsed;applyPanelVisibility()};
desktopLayout.addEventListener('change',()=>{applyPanelVisibility();scheduleFit()});
applyPanelVisibility();


function drawLines(){
 linesLayer.clearLayers();
 if($('compare').checked)routes.filter(r=>r.id!==active.id).forEach(r=>geometryParts(r.lines[0]).forEach(part=>L.polyline(part.map(toLL),{color:r.color,weight:5,opacity:.85}).bindTooltip(r.id+' · '+r.title).on('click',()=>select(r.id)).addTo(linesLayer)));
 // Render original segments independently, so disconnected data never creates fake links.
 geometryParts(active.lines[variant]).forEach(part=>{
  L.polyline(part.map(toLL),{color:'#172c29',weight:11,opacity:.6,interactive:false}).addTo(linesLayer);
  L.polyline(part.map(toLL),{color:'#fff',weight:8,opacity:.95,lineJoin:'round',interactive:false}).addTo(linesLayer);
  L.polyline(part.map(toLL),{color:active.color,weight:5,opacity:1,lineJoin:'round'}).addTo(linesLayer);
 });
}
let stopMarkers=[];
function stopPopup(f){return '<strong>'+safe(f.properties.NOMBRE||'Parada del registro VMT')+'</strong><br>Ruta '+safe(active.id)+'<br><small>Parada registrada por el VMT. Datos de '+active.stopsDatasetYear+'. Puede corresponder a cualquiera de los dos sentidos; vigencia por verificar.</small>'}
function drawStops(){
 stopsLayer.clearLayers();stopMarkers=[];
 if(!$('stops').checked||!active)return;
 active.stops.forEach((f,i)=>{
  stopMarkers[i]=L.circleMarker(toLL(f.geometry.coordinates),{radius:6,color:active.color,fillColor:'#fff',fillOpacity:1,weight:3}).bindTooltip(f.properties.NOMBRE||'Parada VMT').bindPopup(stopPopup(f)).addTo(stopsLayer);
 });
}
function renderStops(){
 const count=active.stops.length;
 $('stops-count').textContent=count?count+' paradas registradas':'Sin paradas registradas';
 $('stops-note').textContent=count?'Paradas de ambos sentidos · Registro VMT '+active.stopsDatasetYear+'. Tocá un nombre para ubicarlo. La lista no indica el orden del viaje.':'No encontramos paradas asociadas al código '+active.code+' en las bases del VMT consultadas. El recorrido sigue disponible; no se agregaron paradas sin una fuente.';
 $('stops-list').innerHTML=active.stops.map((f,i)=>'<button class="stop-item" data-stop="'+i+'"><span class="stop-dot"></span><span>'+safe(f.properties.NOMBRE||'Parada sin nombre')+'</span><span class="locate-stop">Ubicar</span></button>').join('');
 $('stops-list').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const i=Number(b.dataset.stop);$('stops').checked=true;drawStops();
  $('map').scrollIntoView({block:'start',behavior:'instant'});
  map.invalidateSize({pan:false});map.setView(toLL(active.stops[i].geometry.coordinates),17,{animate:false});stopMarkers[i].openPopup();
 });
 $('stop-source').hidden=!active.stopsSource;
 $('stop-source').href=active.stopsSource||'#';
}
function select(id,dir=0){
 stop();active=routes.find(r=>r.id===id)||routes[0];variant=dir;points=active.paths[variant];progress=0;
 total=0;lengths=[0];for(let i=1;i<points.length;i++){total+=dist(points[i-1],points[i]);lengths.push(total)}
 document.documentElement.style.setProperty('--accent',active.color);
 $('key-id').textContent=active.id;$('route-badge').textContent=active.id;$('route-kind').textContent=active.kind;
 const n=names(active,variant);$('direction-text').textContent=n[0]+' → '+n[1];
 const fullDistance=geometryParts(active.lines[variant]).reduce((sum,p)=>sum+p.slice(1).reduce((d,c,i)=>d+dist(p[i],c),0),0);
 $('distance').textContent=(fullDistance/1000).toLocaleString('es-SV',{maximumFractionDigits:1});
 const notes=[];if(active.partialPaths[variant])notes.push('El registro tiene tramos separados o ramales. La animación cubre solo el tramo continuo principal.');
 if(active.id==='42B')notes.push('Variante de autobús VMT; no verificada como la 42B «Directo» actual.');
 $('route-note').textContent=notes.join(' ');$('route-note').hidden=!notes.length;
 $('stops').disabled=!active.stops.length;
 $('stops').parentElement.title=active.stops.length?'Paradas de ambos sentidos según el registro VMT':'No hay paradas registradas para esta ruta';
 markersLayer.clearLayers();
 [0,points.length-1].forEach((i,k)=>L.marker(toLL(points[i]),{icon:L.divIcon({className:'',html:'<div class="endpoint"></div>',iconSize:[15,15],iconAnchor:[7,7]})}).bindTooltip((k?'Llegada: ':'Salida: ')+n[k]).addTo(markersLayer));
 bus=L.marker(toLL(points[0]),{zIndexOffset:1000,icon:L.divIcon({className:'',html:'<div class="bus-pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="3" width="14" height="17" rx="3"/><path d="M5 11h14M9 3v8M5 16h14M7 20v2m10-2v2"/><circle cx="8" cy="15" r=".8" fill="currentColor"/><circle cx="16" cy="15" r=".8" fill="currentColor"/></svg></div>',iconSize:[38,38],iconAnchor:[19,19]})}).bindTooltip('Ruta '+active.id+' · animación ilustrativa').addTo(markersLayer);
 drawLines();drawStops();renderStops();renderList();updatePosition();fit();
 const url=new URL(location.href);url.hash=active.id+'/'+variant;history.replaceState(null,'',url);
}
function updatePosition(){
 $('progress').value=Math.round(progress*1000);const distance=total*progress;
 let i=1;while(i<lengths.length-1&&lengths[i]<distance)i++;
 const span=lengths[i]-lengths[i-1],t=span?(distance-lengths[i-1])/span:0,a=points[i-1],b=points[i];
 bus.setLatLng([a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t]);
 $('progress').setAttribute('aria-valuetext',Math.round(progress*100)+'% del recorrido');
}
// A full-route overview takes at least four minutes at 1×. At close zoom,
// cap movement in screen pixels so the marker remains easy to follow.
function playbackStep(elapsedMs,routeMeters,latitude,zoom,multiplier){
 if(routeMeters<=0)return 0;
 const metersPerPixel=40075016.686*Math.cos(latitude*Math.PI/180)/(256*2**zoom);
 const metersPerSecond=Math.min(routeMeters/240,24*metersPerPixel)*multiplier;
 return Math.max(0,Math.min(elapsedMs,100))/1000*metersPerSecond/routeMeters;
}
let zooming=false;
map.on('zoomstart',()=>{zooming=true;lastTime=0});
map.on('zoomend',()=>{zooming=false;lastTime=0});
document.addEventListener('visibilitychange',()=>{lastTime=0});
function tick(now){
 if(!playing)return;
 if(lastTime&&!zooming&&!document.hidden){
  progress=Math.min(1,progress+playbackStep(now-lastTime,total,bus.getLatLng().lat,map.getZoom(),Number($('speed').value)));
 }
 lastTime=now;updatePosition();
 if(progress===1){stop();toast('Llegaste al final del recorrido');return}
 frame=requestAnimationFrame(tick);
}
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
fetch('routes.json?v=20261129-nine').then(r=>{if(!r.ok)throw Error('datos');return r.json()}).then(data=>{
 routes=data;routes.forEach(r=>r.paths=r.animationPaths);
 $('route-total').textContent=routes.length+' disponibles';$('compare-label').textContent='Ver las '+routes.length+' rutas';
 $('sources').innerHTML=routes.map(r=>`<a href="${r.source}" target="_blank" rel="noopener noreferrer">${r.id} · trazado VMT</a>`).join('');
 const [id,d]=decodeURIComponent(location.hash.slice(1)).split('/');select(id,d==='1'?1:0);
}).catch(error=>{console.error(error);$('routes').innerHTML='<p>No pudimos cargar los recorridos. <button onclick="location.reload()">Volver a intentar</button></p>';toast('No se pudieron cargar las rutas. Revisa tu conexión.')});
