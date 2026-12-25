# Vuelta al mundo

Un globo terráqueo realista para explorar los países: https://kelvinhe04.github.io/vuelta-al-mundo/

La Tierra se ve con imágenes reales de satélite, relieve, nubes, atmósfera y luces de noche. Al tocar un país, o al acercarse a él, se abre una hoja con sus cifras, su hora, sus lugares, su historia, lo que produce, sus artistas y sus inventores. Al tocar cualquier otro punto, en tierra o en el mar, se ve qué hay ahí.

## Qué se puede hacer

- Girar el globo, inclinar la cámara y bajar desde el espacio hasta ver las montañas en 3D.
- Abrir 235 países y territorios, con más de 1.300 lugares.
- Tocar cualquier punto del mundo: nombre, fotos tomadas cerca, hora local, altura o profundidad y qué hay alrededor. Hay más de 23.000 sitios marcados.
- Ver la capital de cada país, marcada con una estrella en el globo y con foto en su ficha.
- Comparar países en un ranking por superficie, población, densidad, economía y esperanza de vida.
- Ver la hora y las zonas horarias de cada país, y la diferencia con la del visitante.
- Volar a cada lugar y verlo en fotos, en panorámicas de 360° y en la vista de calle de Google, donde existen.
- Buscar un país o un lugar por su nombre, también en todo el mapa.
- Ver dónde es de día y de noche en este momento, quitar las nubes o dejar que la página elija un lugar al azar.

Con el mouse: arrastrar gira, la rueda acerca y el botón derecho inclina. En el celular: un dedo gira y dos dedos acercan e inclinan. Con el teclado: flechas, `+`, `-`, `Enter` y `Escape`.

## Desarrollo

```
npm install
npm run dev
npm run publicar
```

`npm run publicar` compila y sube `dist/` a la rama `gh-pages`.

| Archivo | Qué hace |
| --- | --- |
| `src/globo.js` | Escena: Tierra, cielo, sol, nubes y calidad según el equipo |
| `src/sombreado.js` | Superficie, océano, atmósfera, nubes y estrellas |
| `src/losas.js` | Imágenes satelitales y relieve que se cargan al acercarse |
| `src/camara.js` | Mouse, dedos, teclado y vuelos |
| `src/paises.js` | Fronteras y país que hay bajo cada punto |
| `src/hoja.js` | Hoja de cada país y ficha de cada lugar |
| `src/puntos.js` | Los miles de sitios tocables: carga, dibujo y búsqueda |
| `src/punto.js` | Ficha de un punto cualquiera y lo que hay cerca |
| `src/ranking.js` | Ranking de países y puesto de cada uno |
| `src/hora.js`, `src/mares.js` | Zonas horarias; nombre de cada mar |
| `src/visor.js` | Fotos, panorámicas y calle a pantalla completa |
| `src/commons.js` | Fotos adicionales de Wikimedia Commons |
| `src/main.js` | Rótulos, pines, búsqueda, botones y direcciones |
| `datos/` | Contenido de los países, en texto |
| `tools/` | Programas que preparan las texturas, los mapas y las fichas |

### Cambiar el contenido

Cada país está en `datos/*.txt`: lugares, historia, productos, artistas e inventores. Después de editar, `npm run datos` completa coordenadas, textos y fotos desde Wikidata, Wikipedia y Wikimedia Commons, y `npm run miniaturas` baja las fotos pequeñas. La primera vez tarda, porque respeta el límite de consultas de Wikimedia; las respuestas quedan en `.cache/`.

`node tools/puntos.mjs` rehace la lista de sitios tocables y `node tools/cifras.mjs` actualiza las cifras del ranking.

| Archivo | Para qué |
| --- | --- |
| `datos/cifras.json` | Población, economía y esperanza de vida, del Banco Mundial |
| `datos/capitales.json` | Países con más de una capital, y casos especiales |
| `datos/zonas.json` | Zonas horarias de los países que tienen varias |
| `datos/fijos.json` | Elemento de Wikidata correcto cuando un nombre es ambiguo |
| `datos/coordenadas.json` | Coordenadas escritas a mano |
| `datos/ajustes.json` | Capital, idiomas, moneda o población corregidos |
| `datos/textos.json` | Descripciones propias de lugares sin artículo en español |
| `datos/fotos.json` | Foto elegida a mano cuando la automática no sirve |
| `datos/miradores.json` | Punto y dirección desde donde se abre la vista de calle |
| `datos/calle.json` | Lugares con vista de calle, según `npm run calle` |

## Límites

- Las imágenes de cerca vienen de los servidores de Esri y el relieve de AWS: hace falta internet, y el detalle cambia según la zona.
- La historia, los productos y las personas son una selección breve, no una lista completa.
- Al tocar un punto, el navegador envía sus coordenadas a OpenStreetMap, Wikipedia y Wikimedia Commons para saber qué hay ahí. En zonas muy remotas puede no haber fotos: se muestra la vista de satélite.
- El ranking numera 197 países: los miembros y observadores de la ONU, más Kosovo y Taiwán. Los territorios aparecen aparte, sin número.
- Las fronteras vienen de Natural Earth. Crimea se dibuja como parte de Ucrania y el Sahara Occidental como un territorio aparte, según las Naciones Unidas. No expresan una posición sobre territorios en disputa.

## Créditos y licencias

| Recurso | Autor | Licencia |
| --- | --- | --- |
| Tierra de día y de noche | [NASA Earth Observatory](https://earthobservatory.nasa.gov/), servido por GIBS | Dominio público |
| Imágenes de cerca | [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9): Esri, Maxar, Earthstar Geographics y la comunidad de usuarios de GIS | Condiciones de Esri |
| Relieve | [Terrain Tiles en AWS](https://registry.opendata.aws/terrain-tiles/) | Datos abiertos, según cada fuente |
| Nubes y Vía Láctea | [Solar System Scope](https://www.solarsystemscope.com/textures/) | CC BY 4.0 |
| Estrellas | [d3-celestial](https://github.com/ofrohn/d3-celestial) | BSD |
| Fronteras | [Natural Earth](https://www.naturalearthdata.com/) | Dominio público |
| Banderas | [flag-icons](https://github.com/lipis/flag-icons) | MIT |
| Descripciones de los lugares | Wikipedia en español | CC BY-SA 4.0 |
| Superficie, idiomas, fechas y sitios tocables | Wikidata | CC0 |
| Población, economía y esperanza de vida | [Banco Mundial](https://data.worldbank.org/) | CC BY 4.0 |
| Nombre de cada punto | [OpenStreetMap](https://www.openstreetmap.org/copyright), con Nominatim | ODbL |
| Zonas horarias por coordenadas | [tz-lookup](https://github.com/photostructure/tz-lookup) | CC0 |
| Fotos y panorámicas | Wikimedia Commons, con autor y licencia en cada foto y en la [lista de créditos](https://kelvinhe04.github.io/vuelta-al-mundo/creditos.html) | Según cada foto |
| Vista de calle | Google | Condiciones de Google |
| Letra Georama | Sus autores en Google Fonts | OFL |
