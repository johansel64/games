# Cómo agregar un juego a Game Hub

Hay dos caminos según el juego necesite sala o funcione al instante. Antes de empezar decide cuál aplica; no mezcles ambos sin necesidad.

## 1. Juego de sala (React + motor PHP)

Es el camino de los 16 juegos existentes: turnos, equipos, torneo, liga, IA o resultado compartido necesitan estado autoritativo.

1. **Motor PHP:** crea `backend/src/Games/MiJuegoEngine.php` extendiendo `AbstractGame` e implementando `GameEngine` (`initState`, `sanitizeState`, `handleAction`, `advance`, `results`, etc.). No debe depender de HTTP.
2. **Registro:** añade el motor a `GameRegistry` y, si corresponde, a `GameModes` (`BOT_GAMES`, `TEAMS_GAMES`, `TOURNAMENT_GAMES`, `LEAGUE_GAMES`).
3. **Catálogo:** agrega la fila en `backend/database/schema.sql` y crea una migración incremental en `backend/database/migrations/`. No hace falta añadir `play_mode`: si el motor está en `GameRegistry`, el catálogo lo marca como `room`.
4. **Pantalla:** crea `frontend/src/games/<slug>/<Juego>.tsx` y registra el import dinámico en `frontend/src/games/GameStage.tsx`.
5. **Catálogo visual:** si el juego tiene icono o portada nuevos, actualiza `lib/games.ts`, `GameArt.tsx`, `CategoryArt.tsx` y `lib/gameModules.ts` (etiquetas, controles, instrucciones de ayuda).
6. **Pruebas:** añade pruebas unitarias PHP, integración en `tests/api-*.ts`, y un E2E en `tests/e2e-*.ts`. Actualiza los recuentos del catálogo en las pruebas existentes.

## 2. Juego instantáneo 2D (Phaser 4)

Los juegos instantáneos no tienen motor de sala. Se ejecutan en el navegador, usan el perfil local y guardan sus marcas por dispositivo. Ejemplos actuales en `frontend/src/games/arcade/`: **Carrera Nube** (arcade de carrera), **Memoria Galáctica** (puzzle de memoria 4×4 con 60 s) y **Saltarín Estelar** (plataformas con Arcade Physics, salto variable, coyote time, buffer, plataformas de una vía y cámara vertical).

### Estructura recomendada

```text
frontend/src/games/arcade/<slug>/
├── <Juego>.tsx        Componente React: monta/desmonta Phaser y controles HTML accesibles
└── <Juego>Scene.ts    Escena Phaser, texturas procedurales y reglas locales
```

1. **Migración y catálogo:** inserta la fila en `backend/database/schema.sql` y en `backend/database/migrations/YYYYMMDD_<slug>.sql` con `min_players = 1`, `max_players = 1`, categoría adecuada (por ejemplo `Arcade`) y `status = 'available'`. Usa un icono existente o añádelo a `GAME_ICONS` en `lib/games.ts`. El backend marcará `play_mode = instant` porque no existe un motor de sala con ese slug.
2. **Contrato:** implementa `InstantGameProps` de `frontend/src/games/instant.ts`:
   ```ts
   ({
     profile,       // perfil local (apodo/avatar) para la tabla de marcas
     paused,        // el anfitrión controla la pausa
     fullscreen,    // opcional: el módulo puede ocupar el escenario completo
     restartToken,  // cambia para reiniciar la partida
     onProgress,    // { score, detail? } como máximo ~10 veces/s
     onFinish,      // resultado final { score, metricLabel?, title?, details? }
   }: InstantGameProps)
   ```
   Para controles táctiles sobre el canvas usa botones circulares grandes con `onPointerDown/Up/Cancel`, `setPointerCapture`, `touch-action: none`, `aria-label` y `navigator.vibrate?.(8)` opcional. Comprueba que funcionen también con teclado y en pantalla completa (`fullscreen` cambia el tamaño del contenedor; Phaser necesita `game.scale.refresh()` y Three.js un `ResizeObserver`).
3. **Registro dinámico:** añade el componente a `INSTANT_GAME_COMPONENTS` en `frontend/src/games/instantRegistry.ts`:
   ```ts
   mi-juego: lazy(() =>
     import('./arcade/mi-juego/MiJuego').then(({ MiJuego }) => ({ default: MiJuego })),
   ),
   ```
4. **Metadatos:** añade la entrada en `GAME_MODULES` de `frontend/src/lib/gameModules.ts` con `engine: 'phaser'`, `dimension: '2D'`, controles (`touch`, `keyboard` o `mouse`) y `instructions`. Opcionalmente define `badge` (por ejemplo `Arcade 2D` o `Memoria 2D`) para la etiqueta de motor de la tarjeta. La búsqueda y las tarjetas lo usarán automáticamente.
5. **Montaje de Phaser:** en el componente React:
   - Crea un `<div>` con tamaño estable (`aspect-video`) y un host hijo propio antes de `new Phaser.Game(...)`.
   - Configura `scale.mode = Phaser.Scale.FIT`, `autoCenter = Phaser.Scale.CENTER_BOTH` y un tamaño lógico fijo (por ejemplo 960×540).
   - En el cleanup llama `game.destroy(true)`, elimina el host y vacía el contenedor. Esto evita canvas duplicados con `StrictMode`.
   - Propaga `paused` al registry/escena y consume `restartToken` recreando la partida.
   - Registra listeners sobre `this.game.events` o `window` solo si los retiras en `SHUTDOWN`/cleanup.
   - Usa las APIs de Phaser 4 (`Phaser.Scale.Events`, `Phaser.Input.Keyboard.JustDown`, `this.add.particles(0,0,'spark', config)`); no uses `Phaser.Geom.Point`, `setTintFill`, `preFX`/`postFX` ni `Mesh`.
   - Facilita controles HTML grandes y accesibles (`aria-label`, `touch-action: none`) para móvil; evita depender solo de swipe.
6. **Arte:** prioriza texturas procedurales propias (`graphics.generateTexture`) o recursos locales con licencia CC0/Kenney/Poly Haven. Nada de hotlinks. Añade una portada en `GameArt.tsx` (SVG/CSS) y, si creas una categoría nueva, un dibujo en `CategoryArt.tsx`.
7. **Pruebas:** añade un E2E que compruebe búsqueda en catálogo, apertura de `/jugar/<slug>`, canvas visible, controles, pausa/reinicio, pantalla completa, resultado, marca local y ausencia de errores de consola/scroll horizontal en móvil. Actualiza los recuentos del catálogo en API/E2E existentes y registra el nuevo archivo en `package.json` (`test:e2e`).
8. **Retos familiares:** cualquier juego instantáneo participa automáticamente en `/reto/CODIGO` si `onFinish` devuelve un `score` numérico (y opcionalmente `details` con valores escalares). No requiere cambios de backend ni tablas; el anfitrión envía la marca con `POST /challenges/{code}/scores` y la mejor marca de cada participante aparece en la clasificación. Si el juego necesita otro tipo de resultado (por ejemplo tiempo), inclúyelo en `details` como cadena o número.

### Buenas prácticas de rendimiento

- El motor se importa solo dentro del módulo diferido; nunca en `HomePage`, `InstantGamePage` ni en el registro principal.
- No cargues imágenes/videos pesados; genera partículas y sprites con texturas pequeñas o atlas optimizados.
- Limita partículas y actualiza el HUD de React a ~10 Hz, no en cada frame.
- Prueba con `prefers-reduced-motion`: evita sacudidas fuertes de cámara si está activo.
- Comprueba el build: el chunk de la app debe seguir por debajo de 500 KB; el chunk del motor se permite explícitamente en `vite.config.ts` si es un import diferido.

## 2b. Juego de cartas o tablero instantáneo solo con React

Si el juego no necesita motor gráfico (como `frontend/src/games/cards/veintiuno/Veintiuno.tsx`), usa `engine: 'react'`, `dimension: 'cartas'` y el mismo contrato `InstantGameProps`. Todo su estado se calcula de forma local, los botones son HTML accesibles y el anfitrión se encarga de la pantalla completa, la pausa, el resultado y las marcas. No requiere chunk de motor adicional.

## 3. Juego instantáneo 3D (Three.js + Rapier)

Ya está instalado y sirven como referencia `frontend/src/games/three/circuito-neon/` (Circuito Neón 3D) y `frontend/src/games/three/diana-cosmica/` (Diana Cósmica 3D, con puntería por puntero/táctil y proyectiles Rapier contra dianas sensor). Se usa el mismo contrato instantáneo y estas reglas:

- Dependencias instaladas: `three@0.188.0`, `@types/three@0.188.0` y `@dimforge/rapier3d-compat@0.21.0`. Importa Rapier dentro del módulo diferido y llama `await RAPIER.init()` una sola vez (promesa compartida) antes de crear el mundo.
- `engine: 'three'` y `dimension: '3D'` en `GAME_MODULES`.
- El componente React monta un canvas WebGL dentro de un `div` con tamaño responsive; el chunk debe ser dinámico (`import('./three/...')`).
- Ajustar `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`, sombras y postprocesado según gama del dispositivo; ofrecer calidad baja/automática en móvil.
- Pausar el bucle y liberar geometrías, materiales, texturas, listeners y el `WebGLRenderer` en cleanup; manejar `webglcontextlost` si aplica.
- Controles táctiles (joystick/botones HTML) y teclado; no depender de hover.
- Rapier solo si la jugabilidad lo necesita; para colisiones simples puede bastar con detección propia. Si usas proyectiles, activa CCD y gravedad cero en el cuerpo dinámico, marca las dianas como sensores cinemáticos con `ActiveEvents.COLLISION_EVENTS` y procesa los impactos después de `drainCollisionEvents` (ver `dianaCosmicaEngine.ts`).
- Sin hotlinks de recursos externos: modelos `.glb` optimizados o geometrías procedurales, con licencia documentada en [CREDITOS-RECURSOS.md](CREDITOS-RECURSOS.md) si se añaden terceros.

## 4. Lista de verificación antes de integrar

- [ ] La fila del catálogo está en `schema.sql` y en una migración incremental.
- [ ] El juego aparece en el buscador y en su categoría; no aparece en “Crear sala” si es instantáneo.
- [ ] `POST /rooms` y `POST /rooms/{code}/game` rechazan juegos instantáneos con `422 GAME_NOT_ROOM`.
- [ ] `npm run typecheck --workspace frontend` y el build pasan sin advertencias inesperadas.
- [ ] `php tests/*.php` y las suites API/E2E aplicables pasan.
- [ ] El chunk del juego se descarga solo al abrirlo (revisar `dist/assets/` o la pestaña Red).
- [ ] No hay errores de consola, scroll horizontal en 390×844 ni canvas duplicados.
- [ ] La documentación (`README`, `docs/ARQUITECTURA.md`, `docs/API.md`, `docs/PRUEBAS.md`) refleja el nuevo juego.
