# Rutas · Gran San Salvador

Mapa adaptable para computadora y celular con seis rutas: MB44, 34B, 101A-1, 101A-2, 101B-1 y 101B-2.

- Selección de ruta, consulta de ambos sentidos, vista de conjunto y paradas.
- Animación ilustrativa con reproducción, pausa, reinicio, avance y velocidad.
- Enlaces compartibles por ruta y sentido.
- Leaflet 1.9.4 incluido localmente; vista satelital Esri y mapa de calles OpenStreetMap.

## Consultar localmente

Sirve la carpeta `dist` desde un servidor HTTP, por ejemplo `python -m http.server 8000 --directory dist`, y abre http://localhost:8000.

## Datos y límites

Geometrías y paradas descargadas el 29 de noviembre de 2026 de los servicios públicos ArcGIS del VMT: https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/.

Los seis videos proporcionados por el usuario sirven como referencias de los corredores. La geometría procede de los registros del VMT; no se afirma que estos registros históricos reproduzcan exactamente los videos ni el servicio actual. Los sentidos se orientan usando el origen/destino y los extremos de la geometría, ya que algunas líneas de la fuente vienen invertidas o divididas.

Las paradas se presentan como registros de ambos sentidos, sin atribuirlas automáticamente al sentido activo. El servicio MB044X0 no contiene una capa de paradas. No se muestran tarifas, horarios ni tiempos de viaje como vigentes. La animación es ilustrativa, sin seguimiento real.

`python scripts/fetch-data.py` actualiza `dist/routes.json` a partir de los servicios geográficos. No requiere dependencias externas.

GitHub Pages sirve el contenido de `dist` desde la rama `gh-pages`. Para actualizar, publica los archivos de `dist` en la raíz de esa rama.

La vista satelital es la opción inicial. El selector permite cambiar a calles; la preferencia se guarda en el navegador. Si fallan las imágenes satelitales, se intenta el mapa de calles. Las rutas se dibujan de forma independiente de las imágenes del fondo.
