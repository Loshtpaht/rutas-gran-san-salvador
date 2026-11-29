# Rutas · Gran San Salvador

Mapa adaptable para computadora y celular con nueve rutas: MB44, 34B, 101A-1, 101A-2, 101B-1, 101B-2, 42A, 42B y 42C.

- Selección de ruta, consulta de ambos sentidos, vista de conjunto y paradas.
- Animación ilustrativa con reproducción, pausa, reinicio, avance y velocidad.
- Enlaces compartibles por ruta y sentido.
- Leaflet 1.9.4 incluido localmente; vista satelital Esri y mapa de calles OpenStreetMap.

## Consultar localmente

Sirve la carpeta `dist` desde un servidor HTTP, por ejemplo `python -m http.server 8000 --directory dist`, y abre http://localhost:8000.

## Datos y límites

Geometrías y paradas descargadas el 29 de noviembre de 2026 de los servicios públicos ArcGIS del VMT: https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/.

La imagen inicial y los videos proporcionados por el usuario sirven como referencias de los corredores. La geometría procede de los registros del VMT; no se afirma que estos registros históricos reproduzcan exactamente los videos ni el servicio actual. Los sentidos se orientan usando el origen/destino y los extremos de la geometría, ya que algunas líneas de la fuente vienen invertidas o divididas.

Las paradas se presentan como registros de ambos sentidos, sin atribuirlas automáticamente al sentido activo. El servicio MB044X0 no contiene una capa de paradas. No se muestran tarifas, horarios ni tiempos de viaje como vigentes. La animación es ilustrativa, sin seguimiento real.

`python scripts/fetch-data.py` actualiza `dist/routes.json` a partir de los servicios geográficos. No requiere dependencias externas.

GitHub Pages sirve el contenido de `dist` desde la rama `gh-pages`. Para actualizar, publica los archivos de `dist` en la raíz de esa rama.

La vista satelital es la opción inicial. El selector permite cambiar a calles; la preferencia se guarda en el navegador. Si fallan las imágenes satelitales, se intenta el mapa de calles. Las rutas se dibujan de forma independiente de las imágenes del fondo.


## Paradas y trazados fragmentados

Las paradas se consultan por coincidencia exacta de `Ruta` con el código de cada servicio en la base general del VMT (última edición de datos de 2022). Si no hay registros, se consulta la capa individual. La MB44 (`MB044X0`) no tiene registros en esas fuentes; las paradas de `AB044X1` y `AB044X2` no se atribuyen al microbús. No se inventan ubicaciones.

La versión actual incluye 549 registros de paradas asociados a ocho rutas (no son 549 ubicaciones únicas). Se muestran en el mapa y en una lista que permite centrar cada ubicación. Los marcadores incluyen ambos sentidos y no prometen orden de viaje.

Los servicios 42A, 42B y 42C contienen fragmentos o ramales. El mapa conserva la geometría original y no une fragmentos separados con líneas inventadas. La animación usa el recorrido continuo de mayor longitud que se puede formar desde el origen sin repetir segmentos; cuando no incluye todos los fragmentos, la interfaz informa que es parcial. Los datos originales permanecen en `lines` y los recorridos de animación en `animationPaths`.

La 42B añadida es el autobús `AB042B0`. No se presenta como una verificación de la variante «Directo» del TikTok. El microbús `MB042B0` es un registro distinto.
