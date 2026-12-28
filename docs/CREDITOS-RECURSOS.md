# Créditos y licencias de recursos

## Recursos actuales

Todo el arte de Game Hub es propio y se genera dentro del proyecto:

- Avatares: emojis del sistema presentados en componentes propios (`Avatar`).
- Portadas de juegos y categorías: SVG/CSS originales en `GameArt.tsx` y `CategoryArt.tsx`.
- **Carrera Nube**: personaje, pista, cristales, estrellas, fondos, partículas y sonidos se generan en tiempo de ejecución con Phaser 4 y Web Audio; no hay sprites, modelos, imágenes ni audios externos.
- **Circuito Neón 3D**: pista, torres, sol, estrellas, esfera, anillos, muros, orbes y partículas se construyen con geometrías y texturas de canvas procedurales en Three.js; la física usa Rapier (Apache-2.0, WASM incluido en el bundle). No hay modelos, imágenes ni audios externos.
- **Veintiuno Familiar**: naipes dibujados con HTML/CSS y palos Unicode del sistema; sin imágenes, barajas ni fuentes externas.
- **Memoria Galáctica**: fondo estrellado, cartas, ocho símbolos espaciales (planeta, cohete, estrella, luna, cometa, satélite, marciano y cristal) y partículas se dibujan proceduralmente con Phaser Graphics; sin imágenes, sprites ni audios externos.
- **Diana Cósmica 3D**: cielo degradado, nebulosa, estrellas, planeta con anillo, luna, aros de portal, dianas toroidales, retícula, emisor, esferas de luz y fragmentos se construyen con geometrías y texturas de canvas procedurales en Three.js; la física de proyectiles y colisiones usa Rapier (Apache-2.0). Sin modelos, imágenes ni audios externos.
- **Saltarín Estelar**: plataformas de neón, estrella protagonista con rostro, estrellas coleccionables, chispas, cielo degradado, planeta y campos de estrellas tileables se dibujan proceduralmente con Phaser Graphics y Canvas; sin sprites, imágenes ni audios externos.
- Fuentes: Fredoka Variable y Nunito Variable, empaquetadas con `@fontsource-variable` bajo SIL Open Font License.
- Iconos de interfaz: Lucide React (licencia ISC).
- Motores: Phaser 4.3 (MIT), Three.js (MIT) y Rapier / `@dimforge/rapier3d-compat` (Apache-2.0).

No se usa ningún hotlink ni CDN de recursos gráficos.

## Política para recursos futuros

Antes de añadir un sprite, modelo, textura, música o efecto externo:

1. Preferir recursos **CC0** o de licencia permisiva (Kenney, Poly Haven, OpenGameArt con licencia explícita, arte propio creado con Krita/Piskel/Blender).
2. Guardar el archivo en el repositorio o en un paquete estático propio, optimizado (WebP/AVIF, atlas, `.glb` con Draco/meshopt si aplica).
3. No usar marcas, personajes con copyright ni assets de licencia dudosa.
4. Añadir aquí una fila con: recurso, autor, fuente original, licencia y archivo/localización. Conservar el texto de la licencia cuando la licencia lo exija (por ejemplo CC BY).
5. Evitar recursos pesados: hojas de sprites pequeñas, texturas POT comprimidas y modelos por debajo de ~1–2 MB cuando sea posible.

### Registro (añadir filas al incorporar recursos)

| Recurso | Autor | Fuente | Licencia | Ubicación |
|---|---|---|---|---|
| Sin recursos externos todavía | — | — | — | Todo el arte actual es procedural/propio |
