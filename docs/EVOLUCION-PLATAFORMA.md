# Evolución de Game Hub · diagnóstico y plan técnico

Fecha de análisis: 2026-12-30. Esta etapa amplía el proyecto existente sin reemplazar React, Vite, PHP ni MySQL y sin tocar los 16 juegos de sala ya publicados.

## 1. Diagnóstico

### Estado encontrado

- **Frontend:** React 19.3.1, TypeScript 7.1.2, Vite 8.4.5, Tailwind CSS 4.3.5 y React Router 7.18.8. Las pantallas están divididas en páginas (`HomePage`, `JoinPage`, `RoomPage`, `BingoTvPage`) y componentes de juego cargados con `React.lazy`.
- **Backend:** PHP 8 (producción en 8.3.38, local/CI 8.4) con PDO, transacciones, bloqueo de sala y polling AJAX. No usa Composer ni procesos persistentes.
- **Base de datos:** MySQL 8/9 / MariaDB 10.6+. El catálogo vive en `games`; salas, invitados, jugadores, sesiones, jugadas y resultados ya están relacionados y se eliminan en cascada. Los estados de partida se guardan en `game_sessions.state` (JSON).
- **Identidad:** invitado anónimo con token aleatorio en `localStorage`; en MySQL solo se guarda su SHA-256. Apodo y avatar se recuerdan en el dispositivo.
- **Juegos existentes:** 16 juegos de sala con motores PHP autoritativos, modos individual/equipos/torneo/liga, IA en 10 juegos, revancha y resultados. Bingo familiar es recreativo, sin apuestas.
- **Catálogo:** filtros por categoría y “Con IA”, tarjetas con arte SVG propio y sección de recientes local. No tenía buscador ni metadatos de motor/modalidad.
- **Hosting:** sitio estático + API PHP + MySQL. Sin Node/Bun, WebSockets, Redis ni cron garantizado. El bundle inicial se optimizó a ~275 KB minificados (~88 KB gzip) con carga diferida de rutas y juegos.

### Limitaciones detectadas

1. Todos los juegos eran de sala: no existía un contrato para juegos instantáneos en el navegador.
2. No había registro de motor (`react`/`phaser`/`three`) ni de controles compatibles.
3. El catálogo no permitía buscar ni destacar juegos; las tarjetas no indicaban modalidad o controles.
4. Phaser, Three.js y Rapier no estaban instalados ni existía una política de carga bajo demanda para motores pesados.

### Versiones comprobadas para motores

| Paquete | Versión actual analizada | Uso previsto |
|---|---|---|
| `phaser` | 4.3.0 “Arrakis” | Juegos 2D: arcade, plataformas, carreras, habilidad, puzzle |
| `three` | 0.188.0 | Juegos 3D y escenarios interactivos |
| `@dimforge/rapier3d-compat` | 0.21.0 | Física y colisiones 3D (WASM inline, carga diferida) |

`phaser@4.3.0` se instaló para la etapa 2D (Carrera Nube, Memoria Galáctica y Saltarín Estelar). En la etapa 3D se instalaron `three@0.188.0`, `@types/three@0.188.0` y `@dimforge/rapier3d-compat@0.21.0` para Circuito Neón 3D y Diana Cósmica 3D. Todos los motores pesados se cargan en chunks diferidos; el chunk inicial no los incluye.

## 2. Arquitectura propuesta

```text
                         ┌──────────────────────────────────────────┐
  Catálogo / Salas / TV │ React + React Router + Tailwind (Vite)   │
  (UI, perfiles, admin) │  GameStage (juegos de sala, lazy)        │
                         │  InstantGamePage (juegos instantáneos)   │
                         └───────────────┬──────────────────────────┘
                                         │
              ┌──────────────────────────┴──────────────────────────┐
              ▼                                                     ▼
   Juegos de sala (16+)                                  Juegos instantáneos
   React + API PHP autoritativa                          Motor en el navegador
   polling / salas / IA / resultados                     Phaser 4 (2D) · Three.js+Rapier (3D)
   GameEngine PHP + game_sessions.state                  chunk diferido por juego
              │                                                     │
              └───────────────┬─────────────────────────────────────┘
                              ▼
                   MySQL: games, rooms, sessions,
                   moves, results, guests, rate_limits
```

### Decisiones clave

- **Dos modalidades explícitas en el catálogo:** `play_mode = "room"` para los juegos con motor PHP registrado en `GameRegistry`; `play_mode = "instant"` para los juegos que se ejecutan en el navegador y no tienen motor de sala. El campo se deriva del registro PHP, no se duplica en la base de datos.
- **Sin tablas nuevas:** las filas de juegos instantáneos se añaden a `games` mediante migración de datos. El servidor rechaza crear salas o cambiar una sala a un juego instantáneo (`422 GAME_NOT_ROOM`).
- **Contrato común de juego instantáneo:** `InstantGameProps` recibe `paused`, `fullscreen?`, `restartToken`, `onProgress` y `onFinish`. El anfitrión React gestiona pausa, reinicio, pantalla completa (Fullscreen API con fallback CSS para iOS/Safari), puntuación, resultados y tabla local; el módulo del juego solo dibuja y controla su escena. Los controles táctiles de acción son pads circulares superpuestos con captura de puntero y respuesta táctil.
- **Registro de módulos frontend:** `lib/gameModules.ts` aporta metadatos de motor, dimensión, controles, etiquetas, instrucciones y búsqueda normalizada sin acentos. `games/instantRegistry.ts` contiene imports dinámicos: Phaser solo se descarga al abrir un juego que lo usa.
- **Puntuaciones locales:** los juegos instantáneos guardan hasta 8 marcas por juego en `localStorage`, asociadas al perfil local (apodo + avatar). No se envían datos al servidor ni se inventan rankings globales. El contrato queda listo para añadir un backend de marcas más adelante.
- **Recursos:** arte vectorial propio en SVG y texturas procedurales generadas en Phaser; sin hotlinks, sin CDNs de imágenes y sin recursos de pago. Para futuros sprites/modelos se aceptan recursos CC0 compatibles (Kenney, OpenGameArt, Poly Haven) documentando licencia y origen.
- **Hosting:** los juegos 3D y los motores pesados se ejecutan en el cliente y se cargan por demanda. La sincronización multijugador de sala sigue siendo polling; no se requieren WebSockets para el alcance familiar actual.

### Límites conscientes de esta etapa

- Los juegos instantáneos se juegan de forma individual en cada dispositivo; su multijugador se resolvió con **retos asíncronos** por mejor marca usando `rooms`/`game_results` y polling, sin prometer tiempo real por frame ni WebSockets sobre PHP.
- Las marcas locales de 8 puestos siguen siendo del dispositivo; los retos guardan en el servidor solo la mejor marca de cada participante (máximo 8) mientras el reto está activo. No hay cuentas ni ranking global.
- El chunk de Three.js + Rapier ocupa ~4,9 MB minificados (~1,8 MB gzip) porque `@dimforge/rapier3d-compat` incluye el WASM inline. Solo se descarga al abrir Circuito Neón o Diana Cósmica; queda aislado del inicio y la auditoría de bundle de la etapa 7 lo registra como coste aceptado y candidato a optimización futura (WASM externo/comprimido) sin cambiar la arquitectura.

## 3. Plan por etapas

| Etapa | Alcance | Estado |
|---|---|---|
| 1. Base modular | `play_mode` en catálogo, rechazo de salas instantáneas, contrato `InstantGameProps`, registro de módulos y carga diferida | Completada |
| 2. Catálogo profesional | Buscador normalizado, categoría **Arcade**, populares, recomendados, compatibilidad en tarjetas y recientes | Completada |
| 3. Primer juego 2D | **Carrera Nube** con Phaser 4.3: salto doble, planeo, cristales, estrellas, pausa, reinicio, táctil/teclado y récord local | Completada |
| 4. Primer juego 3D | **Circuito Neón 3D** con Three.js + Rapier: tres carriles, salto, muros bajos/altos, orbes sensores, colisiones, pausa/reinicio, táctil/teclado y chunk propio | Completada |
| 5. Más juegos | **Veintiuno Familiar** (cartas), **Memoria Galáctica** (memoria 2D), **Diana Cósmica 3D** (segundo juego 3D) y **Saltarín Estelar** (plataformas 2D con Phaser 4) completados | Completada |
| 6. Multijugador instantáneo | **Retos asíncronos** completados: crear/compartir reto, unirse hasta 8 participantes, enviar mejor marca, clasificación por polling y cierre del anfitrión usando `rooms`/`game_results` sin WebSockets ni tablas nuevas | Completada |
| 7. Calidad continua | **Completada**: auditoría de bundle con presupuestos (`audit:bundle`/`check`), E2E de rendimiento, orientación, dispositivos y movimiento reducido, suite E2E completa y job `e2e` en GitHub Actions | Completada |

**Publicación:** las etapas 1 a 7 (18 etapas del proyecto) se publicaron en producción el 2026-12-28 (fuente `61f844f`, build `ee8264c`, bundle `index-CNlAH48S.js` + CSS `index-C7Mr6nK8.css`), con seis migraciones de catálogo aplicadas en `u690046906_gamehub` (`22` juegos disponibles) y verificación HTTP, API de retos y UI pública sin errores. El **pulido integral de juegos (etapa 19)** y la corrección de derrota de Buscaminas en solitario se publicaron el 2026-12-29: fuente `847c4f7` en `main`, build `252b36b` en `production` (bundle `index-CwgEn07j.js` + CSS `index-BLadpJec.css`), sin cambios de esquema. El detalle está en `docs/PRUEBAS.md` (secciones 14 y 15) y `docs/DESPLIEGUE-HOSTINGER.md`.

## 4. Criterios para las siguientes etapas

- Cualquier juego nuevo debe cargarse con `import()` y no añadir su motor al chunk inicial.
- Los juegos de sala deben conservar las reglas en PHP; los instantáneos pueden calcular física local, pero no deben tocar datos de otros juegos.
- Los recursos nuevos deben ser locales, optimizados y con licencia comprobada.
- No se añaden tablas ni relaciones sin justificar la necesidad; los estados complejos siguen en JSON.
- Antes de publicar en Hostinger: build, pruebas unitarias PHP, API, E2E y migración de catálogo correspondiente. Este documento no autoriza por sí solo cambios en producción.
