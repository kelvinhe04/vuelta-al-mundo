# Vuelta al mundo

Un globo terráqueo realista para explorar los países: https://kelvinhe04.github.io/vuelta-al-mundo/

La Tierra se ve con imágenes reales de satélite, relieve, nubes, atmósfera y luces de noche. Al tocar un país, o al acercarse a él, se abre una hoja con sus lugares, su historia, lo que produce, sus artistas y sus inventores.

## Qué se puede hacer

- Girar el globo, inclinar la cámara y bajar desde el espacio hasta ver las montañas en 3D.
- Abrir 235 países y territorios, con más de 1.300 lugares.
- Volar a cada lugar y verlo en fotos, en panorámicas de 360° y en la vista de calle de Google, donde existen.
- Buscar un país o un lugar por su nombre.
- Ver el sol en su posición real, quitar las nubes o dejar que la página elija un lugar al azar.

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
| `src/visor.js` | Fotos, panorámicas y calle a pantalla completa |
| `src/commons.js` | Fotos adicionales de Wikimedia Commons |
| `src/main.js` | Rótulos, pines, búsqueda, botones y direcciones |
| `datos/` | Contenido de los países, en texto |
| `tools/` | Programas que preparan las texturas, los mapas y las fichas |

### Cambiar el contenido

Cada país está en `datos/*.txt`: lugares, historia, productos, artistas e inventores. Después de editar, `npm run datos` completa coordenadas, textos y fotos desde Wikidata, Wikipedia y Wikimedia Commons, y `npm run miniaturas` baja las fotos pequeñas. La primera vez tarda, porque respeta el límite de consultas de Wikimedia; las respuestas quedan en `.cache/`.

| Archivo | Para qué |
| --- | --- |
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
| Población, superficie, idiomas y fechas | Wikidata | CC0 |
| Fotos y panorámicas | Wikimedia Commons, con autor y licencia en cada foto y en la [lista de créditos](https://kelvinhe04.github.io/vuelta-al-mundo/creditos.html) | Según cada foto |
| Vista de calle | Google | Condiciones de Google |
| Letra Georama | Sus autores en Google Fonts | OFL |
