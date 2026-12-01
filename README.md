# Magnolia Links · Golf (PWA)

App web instalable: tarjeta, hándicap WHS, GPS por hoyo con mapa de satélite, campos de OpenStreetMap, jugadores y bolsa.
Sin build ni dependencias: son archivos estáticos. Necesita HTTPS (GPS y «instalar en pantalla de inicio»).

## Publicar (GitHub Pages)
1. Sube esta carpeta a un repositorio.  2. Settings → Pages → «Deploy from branch» → `main` / root.
3. Abre la URL en el móvil → compartir → «Añadir a pantalla de inicio».

## Datos
- Campos y hoyos: OpenStreetMap (Overpass/Nominatim), guardados en el dispositivo tras la primera carga.
- Mapa: Esri World Imagery y OpenStreetMap.  CR/slope: se introducen una vez por campo y barras.
- Todo se guarda en el navegador (localStorage); copia de seguridad en la pestaña Jugadores.

`node test.js` prueba la lógica (geometría, WHS, lectura OSM).
