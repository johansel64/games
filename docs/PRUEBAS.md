# Pruebas y verificación

Este documento resume cómo ejecutar las pruebas y qué se verificó antes de entregar el proyecto.

## 1. Comprobación estática y build

```bash
bun run check
```

Hace:
- `php -l` sobre todos los archivos PHP de `backend/` (incluye `config.test.php` si existe).
- `tsc -b` (TypeScript estricto) y `vite build` del frontend.
- Auditoría de bundle (`bun run audit:bundle`): presupuestos de tamaño inicial, aislamiento de motores diferidos y listado de chunks más pesados.

Resultado de la entrega: **sintaxis PHP correcta, TypeScript sin errores y build de producción generado** (`frontend/dist`).

> Si `php` no está en el PATH, define `PHP_BINARY` antes de ejecutar `bun run check`.

---

## 2. Pruebas de integración de la API (`tests/api.ts`)

Cubren la API real contra PHP + MySQL, sin mocks:

- Salud y catálogo (22 juegos, todos disponibles, incluidos Bingo, Ajedrez, Buscaminas, Carrera Nube, Circuito Neón 3D, Veintiuno Familiar, Memoria Galáctica, Diana Cósmica 3D y Saltarín Estelar; `play_mode` room/instant).
- Validaciones de apodos/avatares/juegos y autenticación de invitados.
- Creación de sala, preview público, unión, sala llena, apodo duplicado.
- Permisos del anfitrión (iniciar, expulsar, cerrar, revancha, preguntas).
- Salir y volver a entrar desde el lobby.
- Tres en raya: turnos, casilla ocupada, idempotencia de jugadas, victoria, resultados, revancha, reinicio y vuelta al lobby.
- Cuatro en línea: victoria vertical, horizontal y diagonal; validaciones.
- Piedra, papel o tijera: 3 jugadores, elecciones ocultas (no se filtran en el JSON), revelado simultáneo, puntajes, paso de ronda por tiempo, salidas y final.
- Trivia: límite y permisos de preguntas personalizadas, respuesta correcta oculta, respuestas ajenas ocultas, revelado, avance por tiempo agotado (15 s reales), salida y resultados.
- Memoria: cartas ocultas (sin iconos ni mazo en el estado público), validaciones de turno, fase `resolve` (1,4 s), ausencia de historial textual `log[]`, emparejamiento completo de las 8 parejas por dos jugadores, resultados y revancha.
- Abandono en partida de 2: el rival gana por forfeit.
- Reacciones (emojis, mensajes rápidos, deduplicación por cursor e intervalo mínimo), expulsión, reingreso bloqueado del expulsado, cierre de sala y respuestas `410`.
- **`tests/api-new-games.ts`** (7 pruebas adicionales):
  - **Damas**: 12 fichas por jugador, 7 movimientos iniciales, captura obligatoria, captura real, turno tras comer y abandono.
  - **Adivina quién**: 24 personajes, secretos ocultos, descartes manuales privados, chat de preguntas libres con respuesta manual Sí/No del rival, 33 ideas de pregunta, pase, fallo que cede el turno, acierto, revelado y revancha.
  - **Dibuja y adivina**: opciones ocultas, palabra oculta y patrón de guiones, validación de trazos, deshacer, intento fallido, acierto 100/50, paso de ronda por tiempo y salida del dibujante.
  - **Palabras encadenadas**: turnos, validaciones (letra, diccionario, repetidas), cadena, tiempo agotado real (25 s), pérdida de vida, puntajes y abandono.
  - **Ajedrez**: tablero inicial, movimientos 1v1 y respuesta automática de la IA.
  - **Buscaminas**: carrera con progreso privado, minas ocultas y eliminación; inicio en solitario, dificultad válida y rechazo de dificultad inválida.
- **`tests/checkers-engine.php`**: captura múltiple, cadena obligatoria con la misma ficha, coronación durante la cadena, captura obligatoria, reina voladora en las cuatro diagonales y aterrizajes de captura alternativos, victoria por bloqueo, tablas a las 80 jugadas sin captura y abandono.
- **`tests/api-modes.ts`** (12 pruebas adicionales de juegos nuevos y modos):
  - **Catálogo y permisos de modos**: 22 juegos disponibles, matriz de modos por juego, rechazo de modos no compatibles, rechazo de cambiar una sala a un juego instantáneo 2D/3D/cartas/memoria/puntería/plataformas (`GAME_NOT_ROOM`) y ajustes solo en ¿Quién soy?.
  - **Ahorcado**: palabra oculta, turnos, letras inválidas/repetidas, 6 fallos compartidos, fin y revelado.
  - **Charadas**: opciones privadas del actor, palabra oculta, intento fallido, acierto 100/50, avance de ronda y rendición.
  - **Teléfono descompuesto**: cadena secreta de 5 pasos, validaciones de frase/dibujo, revelado final y reasignación del paso si sale el actor.
  - **¿Quién soy?**: cuatro categorías, cambio de categoría por el anfitrión, secretos ocultos, `others_secrets`, chat compartido con preguntas libres y respuestas manuales de otros jugadores (una pendiente por jugador), descartes manuales privados, bloqueo tras fallo, acierto y cierre por abandonos.
  - **Por equipos**: asignación equilibrada, alta al equipo con menos jugadores, intercambio por el anfitrión, puntaje por suma individual y reinicio/revancha.
  - **Torneo**: 4 jugadores, llaves, espectadores, avance automático, campeón, “jugar otro torneo”; walkover por salida en llave futura y en partido en curso; torneo de 8 con cuartos, semifinales y final.
  - **Liga**: validaciones de playlist, avance con `/league/next`, tabla con puntos por posición, overlay intermedio, campeones, nueva liga y rechazo por cantidad de jugadores incompatible.
- **`tests/new-engines.php`** (100 comprobaciones unitarias): Ahorcado (aciertos, bonus, turnos, abandono), Charadas (privacidad, puntos, tiempo agotado, rendición, salida), Teléfono descompuesto (pasos, validaciones, rellenos por tiempo, salida), ¿Quién soy? (4 categorías con combinaciones de atributos únicas, más de 30 ideas por categoría, chat de preguntas/responder con permisos, descartes privados, bloqueo, puntaje, tiempo), Adivina quién (fases `asking → answering → deciding`, pregunta libre válida, solo el rival responde, pase bloqueado mientras falta respuesta, descartes privados, 33 ideas con `attr/value`, acusación y abandono) y reglas de modos.
- **`tests/api-bot-game-change.ts`** (8 pruebas adicionales de IA y cambio de juego):
  - Catálogo con `supports_bot` (10 juegos compatibles) y rechazo de crear sala con IA en juego no compatible.
  - Crear sala solo con IA en Tres en raya, jugar hasta el final (la IA responde automáticamente), resultados y revancha.
  - Dificultad de la IA: se guarda al crear (`hard`), se actualiza en el lobby (`easy`/`hard`) sin duplicar al bot, permisos del anfitrión, validación de valores inválidos y limpieza al quitar la IA.
  - Adivina quién con IA: chat interactivo; la IA responde la pregunta libre del humano (banco o heurística) y decide en la misma petición; cuando la IA pregunta, la persona responde manualmente y la IA pasa a decidir.
  - Polling activa la elección de la IA en Piedra, papel o tijera.
  - Agregar/quitar IA en el lobby, permisos, sala llena, bloqueo de expulsión de la IA, bloqueo de modo distinto de individual y de cambio a juego sin IA.
  - Cambiar de juego con 4 jugadores: respeta mínimos/máximos (Tres en raya rechazado), conserva ids y permite ¿Quién soy?, Memoria y Teléfono descompuesto.
  - Cambiar de juego tras terminar una partida, bloqueo durante partida en curso y limpieza de modo/equipos al cambiar.
- **`tests/api-bingo.ts`** (6 pruebas de integración de Bingo familiar):
  - **Catálogo**: 22 juegos, Bingo en “Fiesta y reuniones”, categorías nuevas (incluidas Arcade y Mundo 3D) y 10 juegos con IA.
  - **Lobby**: modalidades configurables solo por el anfitrión (mínimo una, orden canónico), ayuda `bingo_highlight_called` desactivada por defecto y modificable solo por el anfitrión (también durante la partida, sin cambiar modalidades ni acortar la expiración), rechazo de valores inválidos y de categorías ajenas, vista TV en lobby.
  - **Partida completa**: cartones 5×5 válidos y distintos con centro libre, cartones ajenos nunca expuestos, permisos (invitado no sortea/pausa/avanza), BINGO inválido, marcas inválidas y toggle, sorteo sin repetidos, TV pública sin cartones, ganador de ronda, `next_round` conserva cartón y reinicia números/marcas, última modalidad finaliza con resultados y revancha.
  - **Sorteo automático y pausa**: el polling avanza cada 4 s, la pausa detiene el sorteo y reanudar lo reprograma.
  - **Reiniciar partida**: solo anfitrión, conserva modalidades, regenera cartones y limpia números, marcas, puntajes y pausa; TV refleja el reinicio.
  - **Concurrencia**: 75 sorteos simultáneos sin duplicados y dos BINGO simultáneos con un único ganador y un único resultado ganador.
- **`tests/api-challenges.ts`** (5 pruebas de retos asíncronos para juegos instantáneos):
  - **Creación y aislamiento**: validaciones de apodo/avatar/juego, rechazo de juegos de sala (`GAME_NOT_INSTANT`), creación de reto sobre juego instantáneo con snapshot inicial, `viewer`, `participants` y estado `open`; el reto no se expone como sala normal y `POST /rooms` sigue rechazando instantáneos.
  - **Unión y reconexión**: unión con token nuevo, viewer e `is_you`, reconexión con mismo token sin duplicar, actualización de apodo/avatar, apodo duplicado (`NICKNAME_TAKEN`), validaciones y reto inexistente.
  - **Marcas y clasificación**: envío sin token, externo rechazado, score inválido, primera marca, detalles escalares saneados (filtra objetos), mejora de marca, intento peor conserva la mejor, empate en posición 1, líder por score y snapshot público.
  - **Cierre**: solo el anfitrión cierra, externos/invitadas rechazados, clasificación final visible en estado `closed`, bloqueo de nuevas uniones y marcas con `CHALLENGE_CLOSED`, cierre idempotente.
  - **Límite**: 8 participantes activos y rechazo `CHALLENGE_FULL` del noveno.
- **`tests/bingo-engine.php`**: cartones únicos por rangos B/I/N/G/O, centro libre, privacidad, sorteo manual/automático, pausa, agotamiento del bombo, seis patrones (Línea, X, L, T, cuatro esquinas y cartón lleno), independencia de cuatro esquinas respecto de X/cartón lleno, rondas, historial, empate y salidas.
- **`tests/board-engines.php`**: reglas de Ajedrez (movimientos, captura al paso, enroque, promoción, mate del loco y jugada legal de IA) y Buscaminas (progreso privado, banderas, eliminación, último superviviente, victoria, tres dificultades y derrota en solitario).
- **`tests/bot-engines.php`**: estrategias de los 10 motores compatibles y sus niveles de dificultad, incluyendo selección legal en Ajedrez.

### Preparar el entorno de pruebas

1. Copia la configuración de ejemplo:
   ```bash
   cp backend/config/config.test.example.php backend/config/config.test.php
   ```
   Ajusta usuario/contraseña de MySQL. La base debe llamarse `gamehub_test` (distinta de la de desarrollo/producción).
2. (Opcional pero recomendado) Borra la base de pruebas para empezar limpio:
   ```bash
   mysql -u root -p -e "DROP DATABASE IF EXISTS gamehub_test;"
   ```
3. Crea el esquema usando la configuración de pruebas:
   ```bash
   # Linux / macOS / Git Bash
   GAMEHUB_CONFIG="$(pwd)/backend/config/config.test.php" php backend/bin/setup-database.php
   ```
   ```powershell
   # Windows PowerShell
   $env:GAMEHUB_CONFIG = "C:\ruta\completa\backend\config\config.test.php"
   php backend/bin/setup-database.php
   ```
4. Inicia un servidor PHP de pruebas en el puerto 8001:
   ```powershell
   # PowerShell (la variable debe estar definida en esta terminal)
   $env:GAMEHUB_CONFIG = "C:\ruta\completa\backend\config\config.test.php"
   php -S 127.0.0.1:8001 -t backend/public backend/public/router.php
   ```
   ```bash
   # Bash
   GAMEHUB_CONFIG="$(pwd)/backend/config/config.test.php" php -S 127.0.0.1:8001 -t backend/public backend/public/router.php
   ```
5. En otra terminal, ejecuta:
   ```bash
   API_URL=http://127.0.0.1:8001/api bun run test:api
   ```
   ```powershell
   $env:API_URL = "http://127.0.0.1:8001/api"
   bun run test:api
   ```

Duración aproximada: ~200 s (incluye esperas reales de temporizadores de trivia, palabras encadenadas, memoria, charadas, liga, sorteo automático y concurrencia de Bingo).

**Resultado de la entrega (etapa 9): 41/41 pruebas de API aprobadas + 246/246 comprobaciones unitarias PHP (18 Damas + 100 motores nuevos + 62 IA + 66 Bingo).** (`bun run test:api` ejecuta las 11 pruebas base, las 4 de la etapa anterior, las 12 de juegos nuevos y modos, las 8 de IA y cambio de juego, las 6 de Bingo, y las cuatro suites unitarias PHP).

---

## 3. Pruebas E2E con navegador real (Playwright + Chrome)

Usan `playwright-core` con Chrome instalado en el sistema (no descargan navegadores). Simulan escritorio y celular (390×844, táctil, 2x) en contextos independientes con su propio `localStorage`.

Requisitos:
- Entorno de desarrollo levantado: `bun run dev` (o el artefacto de producción servido localmente).
- Google Chrome instalado. Si no se detecta automáticamente, define `CHROME_PATH`.
- `bun install` en la raíz (instala `playwright-core`).

Comandos:

```bash
bun run test:e2e
```

Variables opcionales:
- `APP_URL` (por defecto `http://127.0.0.1:5173`). Puede apuntar al artefacto de producción local (`http://127.0.0.1:8002`).
- `CHROME_PATH` (ruta a `chrome.exe` / `google-chrome`).
- `SHOTS_DIR` (carpeta de capturas; por defecto una carpeta temporal del sistema).

Archivos:

| Archivo | Qué prueba |
|---|---|
| `tests/e2e-home-join.ts` | Catálogo y filtros por categoría; modal de creación en dos pasos (elegir juego → apodo/avatar) en escritorio y móvil; modal “Cambiar”; pantalla `/unirse` con código manual, código inexistente y “Probar otro código”; ausencia de scroll horizontal en móvil. |
| `tests/e2e-tictactoe.ts` | Flujo completo: crear sala, entrar por enlace desde móvil, iniciar, jugar una partida con turnos sincronizados por polling, ver la pantalla de resultados con confeti en ambos dispositivos y el **tablero final con la línea ganadora** dentro de los resultados, revancha, volver a la sala desde el menú, reacciones con emoji y mensaje rápido, y cierre de sala reflejado en el invitado. |
| `tests/e2e-other-games.ts` | **Cuatro en línea** (victoria vertical y resultados con **tablero final**); **Piedra, papel o tijera** con 3 jugadores (elección oculta, revelado simultáneo, paso a ronda 2, vuelta al lobby); **Trivia** con 3 jugadores (alta de pregunta personalizada desde el modal, visibilidad en otros dispositivos, respuesta, revelado con opción correcta, avance a la pregunta 2); **Memoria** (partida completa de 8 parejas entre dos jugadores usando la UI, resultados con tablero final ilustrado y cierre). |
| `tests/e2e-new-games.ts` | **Damas** (captura real entre dos dispositivos, captura obligatoria y abandono); **Adivina quién** (chat de preguntas Sí/No con respuesta manual del rival, ideas sugeridas, descartes manuales privados, acusación fallida, pase de turno y acusación correcta); **Dibuja y adivina** (elegir palabra, dibujar un trazo real en el canvas con ratón, color y grosor, deshacer, intento fallido y acierto del invitado, revelado y paso de ronda); **Palabras encadenadas** (palabra inválida, cadena agua → avión → sugerencia, puntajes y cambio de turno). |
| `tests/e2e-social.ts` | Salida voluntaria de un invitado, expulsión con confirmación y pantalla "Te quedaste fuera de la sala", cierre desde menú, recarga en partida con reconexión, y rechazo de un invitado nuevo cuando la partida ya comenzó (con alerta visible). |
| `tests/e2e-modes.ts` | **Ahorcado por equipos** (modo en lobby, asignación, marcador, teclado, empate y revancha); **Charadas** (elegir, actuar, fallo y acierto); **Teléfono descompuesto** (frase inicial, dibujo real en canvas, interpretación, segundo dibujo, cadena revelada de 5 pasos y barra inline sin overlay); **¿Quién soy?** (categoría Trabajos, chat con pregunta libre y respuesta manual del otro jugador, descarte manual de candidatos, acusación y 100 puntos); **Torneo** con 4 jugadores (llave visible, aviso de espectador, avance automático hasta campeón y “Jugar otro torneo”); **Liga** (playlist editable, fin del juego 1, tabla intermedia, “Siguiente juego: Charadas” y juego 2 activo). |
| `tests/e2e-interactive.ts` | **Gráficos y jugada en vivo**: las 9 categorías del catálogo (Todos + 8) usan ilustraciones SVG propias; el lobby y la cabecera de partida muestran arte del juego; **Memoria contra la IA** verifica que la primera carta de la IA se ve boca arriba antes de la segunda, tiene un indicador visual “IA”, usa ilustración propia y no muestra un panel de “Últimas jugadas”. |
| `tests/e2e-bot-change.ts` | **Jugar solo contra la IA** en Tres en raya desde el modal de creación (checkbox, selección de dificultad “Difícil”, lobby con IA y cambio de dificultad a “Fácil”, partida completa con respuestas automáticas del bot, resultados con insignia “IA · Fácil” y botón “Cambiar de juego”); **cambio de juego desde resultados** a Cuatro en línea conservando la IA; **agregar/quitar IA** en el lobby de Ahorcado con selector de dificultad; **cambio de juego con 4 jugadores** desde Trivia a Memoria, verificando que el modal agrupa compatibles y no disponibles, que los juegos incompatibles quedan deshabilitados y que los 4 jugadores se conservan. |
| `tests/e2e-delight.ts` | **Catálogo**: filtro “Con IA” (10 juegos) y toggle de vuelta a 16, “Sorpréndeme” abre la creación con juego preseleccionado y comprobación sin scroll horizontal en móvil. **Cómo jugar**: modal con objetivo y controles del juego, cierre con “Entendido”. **Atajos de teclado reales**: tecla 5 en Tres en raya contra la IA (centro), tecla 1 en Piedra, papel o tijera (elige piedra y se revela) y tecla 4 en Cuatro en línea (ficha en columna 4). |
| `tests/e2e-bingo.ts` | **Rediseño y perfil**: catálogo actualizado a 22 juegos, home sin scroll horizontal en móvil, sección de recientes vacía sin historial, modal de perfil local (apodo + avatar) y juegos recientes reales tras crear la sala. **Bingo**: patrones en el lobby, ayuda de números cantados desactivada por defecto y modificable solo por el anfitrión, juego móvil completo con rondas, Modo TV, resultados y cierre. |
| `tests/e2e-arcade.ts` | **Carrera Nube**: buscador, categoría Arcade (2 juegos), carga diferida del chunk de Phaser, canvas único, controles táctiles/teclado, pausa, reinicio, resultado, marca local y móvil sin overflow. |
| `tests/e2e-neon.ts` | **Circuito Neón 3D**: buscador, categoría Mundo 3D (2 juegos), Three.js + Rapier en chunk diferido, canvas WebGL único, movimiento/salto, colisiones y orbes, pausa, reinicio, resultado, marca local, pantalla completa y móvil sin overflow. |
| `tests/e2e-cards.ts` | **Veintiuno Familiar**: buscador, mano contra la banca, cobro de sesión, marca local, pantalla completa y móvil sin overflow. |
| `tests/e2e-memory.ts` | **Memoria Galáctica**: catálogo de 22 juegos, búsqueda «galáctica», categoría Familiares (4), chunk de Phaser diferido fuera de la portada, canvas único, volteo de cartas, pausa (temporizador detenido), reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil táctil sin overflow. |
| `tests/e2e-diana.ts` | **Diana Cósmica 3D**: catálogo de 22 juegos, búsqueda «diana», categoría Mundo 3D (2 juegos), chunk de Three.js + Rapier diferido fuera de la portada y cargado al abrir la ruta, canvas WebGL único, clic y Espacio disparan, pausa (temporizador detenido), reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil táctil con botón Lanzar sin overflow. |
| `tests/e2e-platform.ts` | **Saltarín Estelar**: catálogo de 22 juegos, búsqueda «saltarín», categoría Arcade (2 juegos), chunk de Phaser diferido fuera de la portada, canvas único, salto mantenido hasta la primera plataforma con estrella, altura/puntuación, pausa (temporizador detenido), reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil táctil con botón Saltar sin overflow. |
| `tests/e2e-challenges.ts` | **Retos asíncronos**: creación desde la ficha de Veintiuno Familiar, enlace/código y WhatsApp, unión desde móvil con apodo/avatar, juego y envío de marca, polling del anfitrión, marca del anfitrión, clasificación con posiciones, cierre por el anfitrión, vista final para visitante tardío y código inexistente sin errores de consola ni overflow móvil. |
| `tests/e2e-quality.ts` | **Calidad continua**: FCP/load de la portada, motores pesados fuera de la portada, botones táctiles ≥44×44 px, pantalla completa con cambio de orientación 390×844 → 844×390, tableta 768×1024, móvil pequeño 320×568 y `prefers-reduced-motion`, sin errores de consola. |

**Resultado de la entrega (etapa 9):** los 10 archivos E2E pasaron en local contra `bun run dev` sin errores de página ni de consola (se ignoran únicamente los mensajes de red esperados de respuestas 403/410/429). Capturas de escritorio y móvil revisadas en `SHOTS_DIR`, incluidas Home con categorías ilustradas, lobby con banner, chat de Adivina quién y ¿Quién soy?, Memoria con “Últimas jugadas” y resultados con tablero final.

### Prueba del artefacto de producción

El paquete generado con `bun run build:deploy` en `hostinger/public_html` (la misma carpeta que se versiona para la integración Git de Hostinger) se probó copiándolo a una carpeta temporal con la misma disposición que Hostinger:

```text
hostinger-sim/
├── gamehub-config.php          (fuera de public_html)
├── router-sim.php              (simula las reglas de .htaccess)
└── public_html/
    ├── index.html, assets/, .htaccess, api/
```

Se sirvió con PHP en el puerto 8002 y se ejecutaron los 4 archivos E2E con `APP_URL=http://127.0.0.1:8002`: **todos pasaron**. También se verificó `/api/health`, la carga de una ruta SPA directa (`/sala/CODIGO`) y la descarga del bundle JS.

GitHub Actions (`.github/workflows/ci.yml`) reproduce las comprobaciones principales en cada push/PR con dos jobs:
- `calidad`: `bun install --frozen-lockfile`, `bun run check` (PHP, TypeScript, build y auditoría de bundle) y `bun run test:api` (49 pruebas de API + 289 comprobaciones unitarias PHP) contra MySQL 8.4.
- `e2e`: MySQL 8.4 + PHP 8.4 + API local + Vite dev + Chrome del sistema; ejecuta la suite Playwright completa (`bun run test:e2e`, 18 archivos) y guarda capturas como artefacto si falla.

> La prueba con `router-sim.php` reproduce el comportamiento de `.htaccess`; no sustituye una verificación final en el hosting real una vez publicado el dominio.

---

## 3.b Verificación en producción (Hostinger) — etapa 7 publicada

> La tabla siguiente resume la verificación histórica de la etapa 7 (build de `main` `2db707b`, commit `37fdeb7` en `production`, 13 juegos sin Bingo). Las etapas 8 y 9 ya están publicadas en el mismo sitio; su verificación en vivo se registra al final de la tabla y en `docs/DESPLIEGUE-HOSTINGER.md`.

Sitio: **https://cuddly-ghostwhite-deer-47.hostingersite.com**  
Repositorio: `johansel64/games` · rama desplegada automáticamente: `production` · base: `u690046906_gamehub`.

Comprobaciones ejecutadas directamente contra el sitio publicado:

| Prueba | Resultado |
|---|---|
| `GET /api/health` | `200` · `status: ok`, `database: ok` |
| `GET /api/games` | `200` · 13 juegos, todos disponibles (sin Bingo), 9 con `supports_bot: true` |
| `GET /` | `200` · título “Game Hub · Juegos para compartir en familia” |
| `GET /sala/CODIGO` (ruta SPA directa) | `200` |
| `GET /gamehub-config.php` | `200` pero devuelve la SPA (`<!doctype html>`), no el archivo PHP de configuración |
| `GET /.git/config` y `/.git/HEAD` | `403` |
| Migración de base de producción | Columnas `rooms.mode`, `rooms.mode_config`, `rooms.settings` y `room_players.team` aplicadas; catálogo con 13 juegos `available` y 0 `coming_soon` |
| Pruebas de API contra la URL pública | **35/35** (11 base + 4 de juegos previos + 12 de modos/nuevos + 8 de IA, dificultad y cambio de juego; ejecutadas en tandas con limpieza entre ellas por el límite de 30 salas/hora) |
| Comprobaciones unitarias PHP | **163/163** (18 Damas + 85 motores nuevos + 60 IA) |
| `tests/e2e-home-join.ts` contra la URL pública | Aprobado |
| `tests/e2e-tictactoe.ts` contra la URL pública | Aprobado (host escritorio + invitado móvil, revancha, reacciones, cierre) |
| `tests/e2e-other-games.ts` contra la URL pública | Aprobado (Cuatro en línea, RPS 3 jugadores, Trivia personalizada, Memoria completa) |
| `tests/e2e-new-games.ts` contra la URL pública | Aprobado (Damas, Adivina quién, Dibuja y adivina y Palabras encadenadas en escritorio + móvil) |
| `tests/e2e-social.ts` contra la URL pública | Aprobado |
| `tests/e2e-modes.ts` contra la URL pública | Aprobado (Ahorcado por equipos, Charadas, Teléfono descompuesto, ¿Quién soy?, Torneo 4 jugadores y Liga con avance) |
| `tests/e2e-bot-change.ts` contra la URL pública | Aprobado (jugar solo contra la IA, dificultad Fácil/Normal/Difícil, agregar/quitar IA, cambiar de juego desde resultados y con 4 jugadores) |
| `tests/e2e-delight.ts` contra la URL pública | Aprobado (filtro Con IA en escritorio y móvil, Sorpréndeme, modal Cómo jugar y atajos 5/1/4 en Tres en raya, RPS y Cuatro en línea) |
| Auto-deploy de Hostinger tras push a `production` | Aprobado (commit `37fdeb7` del build de `main` `2db707b`, estado `completed`; bundle nuevo con Cómo jugar, filtro Con IA y atajos verificado) |
| GitHub Actions CI en `main` | Aprobado (`2db707b`) con las 35 pruebas de API y 163 unitarias |
| Catálogo en producción actualizado | 13 juegos `available`, 0 `coming_soon`, 9 con IA |
| Limpieza de datos de prueba | Salas, invitados, sesiones, movimientos, resultados y rate limits en 0; 13 juegos disponibles intactos |

---

## 4. Verificación manual recomendada

- Abrir la home en un celular real y en una computadora.
- Crear una sala desde el celular y compartir el enlace por WhatsApp.
- Entrar desde otro dispositivo con el enlace y con el código manual.
- Probar sonido activado/desactivado y recargar para confirmar que se recuerda.
- Probar cada juego al menos una vez con dos o más dispositivos.
- Crear una sala marcando “Jugar solo contra la IA” y elegir una dificultad; comprobar que la IA responde en su turno y que el nivel se puede cambiar desde el lobby.
- Terminar una partida y usar “Cambiar de juego” conservando a los jugadores; comprobar que los compatibles aparecen primero y que con 4 jugadores los duelos de 2 quedan deshabilitados.
- Probar el filtro “Con IA”, el botón “Sorpréndeme”, el modal “Cómo jugar” y los atajos de teclado (1–9, 1–7, 1–3, A–D y letras del ahorcado).
- Guardar un perfil local desde la home, crear una sala y comprobar que el juego aparece en “Tus juegos recientes” al volver a la home (y que sin historial no se muestran datos inventados).
- En Bingo: configurar varias modalidades en el lobby, jugar una partida entre dos dispositivos, comprobar pausa/reanudar, automático, intento de marcar un número no sorteado, BINGO inválido y válido, cambio de ronda, Modo TV en otra pestaña con pantalla completa y “Reiniciar partida” desde Opciones (con confirmación).
- En **Adivina quién**: escribir una pregunta libre, comprobar que el rival la responde manualmente con Sí/No, descartar tarjetas a mano, pasar turno y acusar; contra la IA, comprobar que ella responde y también pregunta (y que la persona le responde).
- En **¿Quién soy?**: preguntar en el chat, responder la pregunta de otro jugador viendo su personaje, descartar y restaurar candidatos manualmente y acusar.
- En **Memoria** contra la IA: ver cómo se voltea cada carta directamente en el tablero antes de que la IA elija la siguiente; comprobar el indicador “IA” y la pausa visual, sin paneles de historial.
- Al ganar en Tres en raya, Cuatro en línea, Damas, Memoria, Adivina quién o Palabras: comprobar que los resultados muestran el resumen visual de la jugada final sin pulsar “Ver tablero”.
- Comprobar que el título de la pestaña cambia a “¡Tu turno!” y que suena el aviso al volver el turno, y que en Damas se puede deseleccionar una ficha tocándola de nuevo.
- Comprobar que cerrar la pestaña y volver a abrir el enlace permite reconectarse mientras la sala siga activa.
- Confirmar en hPanel que `gamehub-config.php` no es accesible por URL y que `debug` está en `false`.

---

## 5. Resultados registrados en esta entrega

| Comprobación | Resultado |
|---|---|
| `bun run check` (lint PHP + TypeScript + build Vite) | Aprobado (45 archivos PHP, TypeScript y build) |
| `bun run test:api` contra `gamehub_test` | **41/41 API (incluye 6 de Bingo) + 246/246 unitarias PHP (18 Damas + 100 motores nuevos + 62 IA + 66 Bingo)** |
| `bun run test:e2e` (10 archivos) | Aprobado en local (incluye `e2e-bingo.ts` con escritorio + móvil + Modo TV y `e2e-interactive.ts`) |
| `tests/e2e-home-join.ts` | Aprobado (categorías nuevas y 14 juegos) |
| `tests/e2e-tictactoe.ts` | Aprobado |
| `tests/e2e-other-games.ts` (4 juegos) | Aprobado |
| `tests/e2e-new-games.ts` (Damas, Adivina quién, Dibuja y adivina, Palabras encadenadas) | Aprobado |
| `tests/e2e-social.ts` | Aprobado |
| `tests/e2e-modes.ts` (4 juegos nuevos + equipos, torneo y liga) | Aprobado |
| `tests/e2e-bot-change.ts` (IA, dificultad, jugar solo, cambio de juego con 2 y 4 jugadores) | Aprobado |
| `tests/e2e-delight.ts` (filtro Con IA, Sorpréndeme, modal Cómo jugar y atajos de teclado en 3 juegos) | Aprobado |
| `tests/e2e-bingo.ts` (perfil local, recientes, Bingo completo, TV) | Aprobado en escritorio + móvil |
| `tests/e2e-interactive.ts` (categorías ilustradas, arte del lobby, Memoria contra IA con registro visible) | Aprobado |
| `tests/e2e-arcade.ts` (buscador, categoría Arcade, Carrera Nube en escritorio y móvil) | Aprobado en local |
| `tests/e2e-neon.ts` (buscador, categoría Mundo 3D, Circuito Neón 3D con Three.js + Rapier en escritorio y móvil) | Aprobado en local |
| `tests/e2e-cards.ts` (buscador, Veintiuno Familiar, mano/cobro, marca local, pantalla completa y móvil) | Aprobado en local |
| Revisión visual de capturas escritorio/móvil etapa 9 | Revisada y ajustada (Home con tiles ilustrados en 7 columnas, banner del lobby, chat de Adivina quién y ¿Quién soy? en escritorio y móvil, panel “Últimas jugadas” de Memoria, tablero final en resultados y portadas nuevas de `GameArt`) |
| Publicación en Hostinger real de la etapa 7 (subdominio gratuito, HTTPS, MySQL, rama `production`, auto-deploy) | **Aprobado históricamente** — https://cuddly-ghostwhite-deer-47.hostingersite.com (build de `2db707b`, commit `37fdeb7`) |
| API + E2E contra el sitio real de Hostinger de la etapa 7 (13 juegos, sin Bingo) | **Aprobado históricamente** (35/35 API, 163/163 unitarias PHP y 8/8 suites E2E) |
| Publicación de la etapa 8 (rediseño + Bingo) en Hostinger | **Publicada** el 2026-12-27 (build `438c378` → commit `af5076c` en `production`, deploy completado; catálogo de 14 juegos migrado). Se deja constancia de la salvedad de política de Bingo en `docs/DESPLIEGUE-HOSTINGER.md` sección 9 |
| Verificación en vivo etapa 8 | `/` sirve `index-B6FC5yCb.js` (build `5473734`); `/api/games` responde 14 juegos con `bingo-familiar: available`; `tests/e2e-bingo.ts` aprobado contra la URL pública, incluida la ayuda de números cantados desactivada por defecto y activada por el anfitrión durante la partida (ráfagas concurrentes de la API pueden devolver 500 en hosting compartido; la UI y la E2E usan sorteos secuenciales) |
| Publicación de la etapa 9 (chat interactivo, IA más asequible, Memoria y resultados) en Hostinger | **Publicada** el 2026-12-27 (fuente `0f1ec50` → build `c3ad21e` en `production`, deploy completado). Sin migración SQL ni tablas nuevas |
| Verificación en vivo etapa 9 | `/api/health` `ok`; `/api/games` con 14 juegos y `bingo-familiar: available`; `/` sirve `index-ClfGDX-t.js` y `index-DMWzZkd1.css`; `tests/e2e-interactive.ts`, `tests/e2e-new-games.ts`, `tests/e2e-modes.ts`, `tests/e2e-home-join.ts`, `tests/e2e-tictactoe.ts` y `tests/e2e-other-games.ts` aprobados contra la URL pública (Home ilustrada, Memoria contra IA con “Últimas jugadas”, Adivina quién y ¿Quién soy? con chat manual, tableros finales de Tres en raya/Cuatro en línea/Memoria). Datos de prueba limpiados (`rooms`, `guest_players` y `rate_limits` en 0) |
| Revisión posterior a etapa 9, publicada el 2026-12-27 | `bun run check` y `bun run test:api` aprobados; producción verificada antes y después del auto-deploy Git con HTTP 200 para la página/bundles y `/api/health` (`status: ok`, `database: ok`). Fuente en `redesign-ui-bingo` (`8f85f34`), build Git en `production` (`4ac826b`). La suite E2E completa no quedó verificada en esta revisión: el servidor de desarrollo alcanzó su límite de creación de salas (429) y la corrida aislada terminó en un timeout de sincronización de Adivina quién |

## 6. Verificación local de la etapa 11 (2026-12-30)

Cambios verificados en el árbol local, **sin desplegar a producción**:

| Comprobación | Resultado |
|---|---|
| Lint de sintaxis PHP (`backend/src`, `backend/public`, `backend/bin`, 43 archivos) | Aprobado con PHP 8.4.29 portátil |
| Pruebas unitarias PHP | **289/289**: 20 Damas + 34 tablero (Ajedrez/Buscaminas) + 100 motores nuevos + 63 IA + 72 Bingo |
| Pruebas de API con `gamehub_test` e importación de `schema.sql` (22 juegos) | **49/49**: 11 base + 7 juegos nuevos + 12 modos + 8 IA/cambio + 6 Bingo + 5 retos |
| `tests/e2e-arcade.ts` contra Vite + API local | Aprobado: buscador, Arcade, Carrera Nube, pausa, reinicio, récord local, táctil y sin overflow |
| `tests/e2e-home-join.ts` contra Vite + API local | Aprobado (22 juegos en catálogo; modal de creación sin juegos instantáneos) |
| `tests/e2e-delight.ts` contra Vite + API local | Aprobado (filtro Con IA, Sorpréndeme, ayuda y atajos) |
| Build del frontend | Aprobado: chunk inicial 274,89 KB (~88 KB gzip); `CarreraNube` 1,56 MB (~418 KB gzip) cargado solo en `/jugar/carrera-nube`; sin advertencia de Vite tras ampliar el límite únicamente para el chunk diferido del motor |
| Consola del navegador / canvas duplicado | Sin errores de JavaScript y un único canvas por partida (StrictMode incluido) |

Correcciones de pruebas previas detectadas al ejecutar las suites: la prueba de damas esperaba una casilla que no está en diagonal y no ordenaba los destinos; la prueba unitaria de IA de Ajedrez consultaba al bot negro en turno blanco; la lista esperada de juegos con IA omitía Ajedrez; y el helper de Bingo trataba como fallo el `409 ALL_NUMBERS_DRAWN` cuando un lote concurrente completa el bombo. Ninguno de esos ajustes cambia reglas de juego.

## 7. Verificación local de la etapa 12 (Circuito Neón 3D)

| Comprobación | Resultado |
|---|---|
| Dependencias | `three@0.188.0`, `@types/three@0.188.0`, `@dimforge/rapier3d-compat@0.21.0` en el frontend (carga diferida) |
| Lint PHP / TypeScript / build | Aprobado con PHP 8.4.29 y Vite; sin advertencia de tamaño tras aislar los motores en chunks diferidos |
| Chunks del build | Inicial 274,93 KB (~88 KB gzip); `CarreraNube` 1,56 MB (~418 KB gzip); `CircuitoNeon` 4,91 MB (~1,81 MB gzip), ambos bajo demanda |
| Pruebas unitarias PHP | **289/289** (sin cambios en motores de sala) |
| Pruebas de API con `gamehub_test` | **49/49** con catálogo de 22 juegos y rechazo `GAME_NOT_ROOM` para los juegos instantáneos |
| `tests/e2e-neon.ts` | Aprobado: catálogo/buscador Mundo 3D, chunk diferido, un único canvas WebGL, Rapier/choques, pausa, reinicio, resultado, marca local, táctil móvil y sin overflow |
| `tests/e2e-arcade.ts` | Aprobado con catálogo de 22 juegos |
| `tests/e2e-home-join.ts`, `tests/e2e-delight.ts` | Aprobados con los recuentos actualizados y el filtro Con IA (10 juegos) |
| Prueba manual de salto/orbes | El salto supera el muro bajo; el movimiento lateral recoge 2 orbes y suma 100 puntos extra en Rapier |
| Consola del navegador | Sin errores de JavaScript; un solo canvas tras StrictMode y tras reiniciar |

El chunk de Three.js + Rapier es el principal coste de esta etapa (~1,8 MB gzip solo al abrir el juego 3D). Queda aislado del inicio y se documenta como candidato a optimización futura (WASM externo o compresión adicional).

## 8. Verificación local de la etapa 13 (controles, pantalla completa y cartas)

| Comprobación | Resultado |
|---|---|
| Controles superpuestos | Botones circulares grandes con captura de puntero, estados visuales, vibración opcional y `touch-action: none` en Carrera Nube y Circuito Neón 3D |
| Pantalla completa | Botón `Pantalla completa` / `Salir de pantalla completa`; en `e2e-neon.ts` y `e2e-cards.ts` la sección del juego ocupa todo el viewport y el canvas/controles se adaptan; fallback CSS si el navegador rechaza la API nativa |
| Veintiuno Familiar | 22 juegos en catálogo; búsqueda, mano contra banca, cobro, récord local, pantalla completa, táctil y sin overflow en móvil |
| `bun run check` | PHP 47 archivos, TypeScript y build correctos; sin advertencia de chunks (Phaser compartido y Three+Rapier aislados; Veintiuno, Memoria Galáctica, Diana Cósmica 3D y Saltarín Estelar en chunks pequeños) |
| `bun run test:api` con `gamehub_test` | **49/49** con catálogo de 22 juegos y rechazo `GAME_NOT_ROOM` para los seis juegos instantáneos |
| Pruebas unitarias PHP | **289/289** |
| E2E | `e2e-cards.ts`, `e2e-neon.ts`, `e2e-arcade.ts`, `e2e-home-join.ts`, `e2e-delight.ts` y `e2e-memory.ts` aprobados sin errores de consola |

## 9. Verificación local de la etapa 14 (Memoria Galáctica)

| Comprobación | Resultado |
|---|---|
| Catálogo | 22 juegos disponibles (16 de sala + 6 instantáneos); Familiares con 4 juegos; `memoria-galactica` con `play_mode: instant` y `supports_bot: false` |
| Juego | Phaser 4.3 en chunk compartido; tablero 4×4 con 8 parejas, 60 s, ocho iconos espaciales procedurales, partículas, pausa, reinicio, pantalla completa y marcas locales (máximo 8) |
| Migración `20270102_memoria_galactica.sql` | Aplicada sobre la base de pruebas con 19 juegos (sube a 20 y conserva «Memoria Galáctica» con acentos); después se recreó `gamehub_test` desde `schema.sql` con 22 juegos |
| `bun run check` | PHP 47 archivos, TypeScript y build correctos; sin advertencia de chunks: inicial 275,04 KB (~88,25 KB gzip), Phaser compartido 1.548,26 KB (~412,65 KB gzip), `CarreraNube` 15,96 KB, `MemoriaGalactica` 10,58 KB y Three.js + Rapier compartido 4.890,94 KB (~1.806,59 KB gzip) |
| `bun run test:api` con `gamehub_test` | **49/49** con catálogo de 22 juegos, rechazo `GAME_NOT_ROOM` para los seis juegos instantáneos y **289/289** pruebas unitarias PHP |
| `tests/e2e-memory.ts` | Aprobado: catálogo de 22, buscador «galáctica», categoría Familiares (4), chunk diferido fuera de la portada, canvas único, volteo de cartas, pausa con temporizador detenido, reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil táctil sin overflow |
| E2E relacionados con el catálogo | `e2e-home-join.ts`, `e2e-delight.ts`, `e2e-interactive.ts` (9 categorías ilustradas: Todos + 8), `e2e-arcade.ts`, `e2e-neon.ts`, `e2e-cards.ts`, `e2e-memory.ts`, `e2e-diana.ts`, `e2e-platform.ts` y `e2e-bingo.ts` aprobados con 22 juegos y sin errores de consola |
| Consola del navegador | Sin errores de JavaScript en escritorio, resultado con reloj acelerado y móvil |

## 10. Verificación local de la etapa 15 (Diana Cósmica 3D)

| Comprobación | Resultado |
|---|---|
| Catálogo | 22 juegos disponibles (16 de sala + 6 instantáneos); Mundo 3D con 2 juegos (Circuito Neón 3D y Diana Cósmica 3D); `diana-cosmica` con `play_mode: instant` y `supports_bot: false` |
| Juego | Three.js + Rapier en chunk compartido; 45 s, 4 dianas flotantes, proyectiles dinámicos con CCD y gravedad cero, dianas cinemáticas sensor, impacto con fragmentos, 100 por diana + racha (+20 hasta +100), pausa, reinicio, pantalla completa y marcas locales (máximo 8) |
| Controles | Ratón: mover para apuntar y clic para lanzar; táctil: deslizar para apuntar y botón Lanzar; teclado: flechas/WASD y Espacio; botón Lanzar con vibración opcional |
| Migración `20270103_diana_cosmica.sql` | Aplicada sobre la base de pruebas con 20 juegos (sube a 21 y conserva «Diana Cósmica 3D» con acentos y categoría Mundo 3D); después se recreó `gamehub_test` desde `schema.sql` con 21 juegos |
| `bun run check` | PHP 47 archivos, TypeScript y build correctos; sin advertencia de chunks: inicial 275,07 KB (~88,27 KB gzip), Phaser compartido 1.548,26 KB (~412,65 KB gzip), Three.js + Rapier compartido 4.890,94 KB (~1.806,59 KB gzip), `CircuitoNeon` 25,04 KB y `DianaCosmica` 23,05 KB |
| `bun run test:api` con `gamehub_test` | **49/49** con catálogo de 22 juegos, rechazo `GAME_NOT_ROOM` para los seis juegos instantáneos y **289/289** pruebas unitarias PHP |
| `tests/e2e-diana.ts` | Aprobado: catálogo de 22, buscador «diana», categoría Mundo 3D (2), chunk diferido fuera de la portada y cargado al abrir la ruta, canvas WebGL único, clic y Espacio disparan, pausa con temporizador detenido, reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil táctil con botón Lanzar sin overflow |
| E2E relacionados con el catálogo | `e2e-home-join.ts`, `e2e-delight.ts`, `e2e-interactive.ts` (9 categorías ilustradas), `e2e-arcade.ts`, `e2e-neon.ts` (Mundo 3D, 2 juegos), `e2e-cards.ts`, `e2e-memory.ts`, `e2e-diana.ts`, `e2e-platform.ts` y `e2e-bingo.ts` aprobados con 22 juegos y sin errores de consola |
| Scroll horizontal móvil | Corregido en `InstantGamePage`: `overflow-x-clip` en el contenedor raíz evita que los blobs decorativos de `main` amplíen el layout; en 390×844 `documentElement.scrollWidth` queda en 390 y las capturas de página completa miden 780 px (390 CSS × 2) |
| Prueba manual de puntería | Clic central y Espacio derribaron dos dianas consecutivas (100 y 120 puntos con bonus de racha); una ráfaga de 10 tiros registró impactos y precisión sin errores de consola |

## 11. Verificación local de la etapa 16 (Saltarín Estelar)

Con esta etapa se completa la etapa 5 del plan: cartas, memoria 2D, segundo juego 3D y plataformas 2D.

| Comprobación | Resultado |
|---|---|
| Catálogo | 22 juegos disponibles (16 de sala + 6 instantáneos); Arcade con 2 juegos (Carrera Nube y Saltarín Estelar); `saltarin-estelar` con `play_mode: instant` y `supports_bot: false` |
| Juego | Phaser 4.3 con Arcade Physics en chunk compartido; 60 s, plataformas flotantes procedurales de una vía, estrellas coleccionables, 3 puntos por metro de altura máxima, 100 por estrella, coyote time 0,1 s, buffer de salto 0,13 s, salto variable, cámara vertical con parallax, partículas, pausa, reinicio, pantalla completa y marcas locales (máximo 8) |
| Controles | A/D o ←/→ para moverse; Espacio, ↑, W o botón Saltar (mantener para saltar más alto); pads táctiles Izq./Der./Saltar con captura de puntero, vibración opcional y adaptación a pantalla completa |
| Migración `20270104_saltarin_estelar.sql` | Aplicada sobre la base de pruebas con 21 juegos (sube a 22 y conserva «Saltarín Estelar» con acentos, categoría Arcade, icono `star` y tema `mint`); después se recreó `gamehub_test` desde `schema.sql` con 22 juegos |
| `bun run check` | PHP 47 archivos, TypeScript y build correctos; sin advertencia de chunks: inicial 275,04 KB (~88,25 KB gzip), Phaser compartido 1.548,26 KB (~412,65 KB gzip), Three.js + Rapier compartido 4.890,94 KB (~1.806,59 KB gzip), `CarreraNube` 15,96 KB, `SaltarinEstelar` 16,54 KB (~6,04 KB gzip), `DianaCosmica` 23,05 KB y `CircuitoNeon` 25,04 KB |
| `bun run test:api` con `gamehub_test` | **49/49** con catálogo de 22 juegos, rechazo `GAME_NOT_ROOM` para los seis juegos instantáneos y **289/289** pruebas unitarias PHP |
| `tests/e2e-platform.ts` | Aprobado: catálogo de 22, buscador «saltarín», categoría Arcade (2), chunk diferido fuera de la portada y cargado al abrir la ruta, canvas único, salto mantenido hasta la primera plataforma con estrella (altura y puntuación > 0), pausa con temporizador detenido, reinicio, pantalla completa, resultado por tiempo agotado con reloj acelerado, marca local y móvil con botón Saltar (pointer táctil mantenido) sin overflow |
| E2E relacionados con el catálogo | `e2e-home-join.ts`, `e2e-delight.ts`, `e2e-interactive.ts` (9 categorías ilustradas), `e2e-arcade.ts` (Arcade, 2 juegos), `e2e-neon.ts`, `e2e-cards.ts`, `e2e-memory.ts`, `e2e-diana.ts`, `e2e-platform.ts` y `e2e-bingo.ts` aprobados con 22 juegos y sin errores de consola |

## 12. Verificación local de la etapa 17 (retos familiares instantáneos)

| Comprobación | Resultado |
|---|---|
| Backend | `ChallengeService` + `ChallengeController` con 5 endpoints `/challenges`; reutiliza `rooms` (`mode = 'challenge'`), `room_players`, `game_sessions` y `game_results`; sin tablas ni migraciones nuevas |
| Aislamiento | Las rutas normales de `/rooms` filtran `mode <> 'challenge'`; `POST /rooms` sigue rechazando juegos instantáneos con `GAME_NOT_ROOM`; los retos no se exponen en `/rooms/{code}/preview` |
| Seguridad y reglas | Juego instantáneo obligatorio (`GAME_NOT_INSTANT` en juegos de sala), apodo/avatar validados, apodo único por reto, máximo 8 participantes, pertenencia activa para enviar marcas/cerrar, solo el anfitrión cierra, score entero 0–10.000.000, detalles escalares saneados (máx. 6 claves), mejor marca por participante, empates comparten posición y reto abierto 7 días (clasificación final visible 15 minutos tras cerrar) |
| Frontend | Botón **Crear reto familiar** en cada juego instantáneo; página `/reto/:code` con invitación, WhatsApp/copiar enlace/copiar código, unión con apodo/avatar, polling cada 2,6 s, clasificación con posiciones/medallas, cierre del anfitrión y estados de reto cerrado/inexistente; `/jugar/:slug?reto=CODIGO` envía la marca al terminar y muestra el resultado del envío; `overflow-x-clip` mantiene el móvil en 390 px sin scroll horizontal |
| `bun run check` | PHP 47 archivos, TypeScript y build correctos; sin advertencia de chunks: inicial 276,38 KB (~88,74 KB gzip), `ChallengePage` 18,76 KB (~5,64 KB gzip) cargada solo en `/reto/:code`, `InstantGamePage` 24,63 KB (~7,01 KB gzip); Phaser 1.548,26 KB (~412,65 KB gzip) y Three.js + Rapier 4.890,94 KB (~1.806,59 KB gzip) siguen diferidos |
| `bun run test:api` con `gamehub_test` | **49/49**: 44 pruebas previas + **5 de retos** (`tests/api-challenges.ts`); **289/289** pruebas unitarias PHP; base recreada desde `schema.sql` con 22 juegos |
| `tests/e2e-challenges.ts` | Aprobado: creación desde Veintiuno Familiar, enlace/código/WhatsApp, unión móvil de InvitadaE2E, envío de marcas de invitada y anfitrión, sincronización por polling, cierre del anfitrión, clasificación final para visitante tardío y código inexistente, sin errores de consola ni overflow móvil |
| E2E relacionados | `e2e-cards.ts`, `e2e-platform.ts`, `e2e-challenges.ts` y `e2e-home-join.ts` aprobados con los cambios de la etapa 17 sin errores de consola |

## 13. Verificación local de la etapa 18 (calidad continua)

| Comprobación | Resultado |
|---|---|
| Auditoría de bundle (`bun run audit:bundle`) | Aprobada (cifras finales tras la corrección de foco): `index-CNlAH48S.js` 269,9 KB (86,0 KB gzip) + `index-C7Mr6nK8.css` 229,5 KB (27,4 KB gzip) = 499,4 KB (113,4 KB gzip); presupuestos: JS inicial ≤ 110 KB gzip, CSS ≤ 70 KB gzip, total ≤ 180 KB gzip, motores ≤ 6 MB y ausentes de `index.html`; Phaser diferido 1.512 KB (399,2 KB gzip), Three.js + Rapier diferido 4.776 KB (1.743,9 KB gzip) |
| `bun run check` | PHP 47 archivos, TypeScript, build Vite y auditoría de bundle correctos |
| `tests/e2e-quality.ts` | Aprobado: FCP/load de portada (332 ms en carga tibia local; 3.072 ms en frío), 22 juegos, sin motores pesados en portada, botones táctiles ≥44 px, pantalla completa y orientación 390×844 → 844×390 con canvas y controles dentro del viewport, tableta 768×1024, móvil 320×568 y `prefers-reduced-motion` |
| Suite E2E completa (`bun run test:e2e`) | **18 archivos aprobados**: home-join, tictactoe, other-games, new-games, social, modes, bot-change, delight, bingo, interactive, arcade, neon, cards, memory, diana, platform, challenges y quality; sin errores de consola |
| Ajuste de selectores | Los auxiliares `Jugar ${gameName}` de 6 E2E antiguos usan `exact: true` para evitar colisión entre `Memoria` y `Memoria Galáctica` |
| CI | `.github/workflows/ci.yml` añade job `e2e` (MySQL 8.4, PHP 8.4, Bun 1.5, API 8000, Vite 5173, Chrome del sistema, `bun run test:e2e`, artefacto de capturas si falla) y `calidad` ejecuta también `audit:bundle` vía `check`; verificado en el run `52419019585` (ver sección 14) |
| `test:api` / unitarias | **49/49** API y **289/289** unitarias PHP sin cambios de lógica |

## 14. Despliegue y verificación en producción (etapas 11 a 18)

Publicado el **2026-12-28** en `https://cuddly-ghostwhite-deer-47.hostingersite.com`:

- **Git:** primera publicación: fuente `92d89b5` en `main` (`bc4084f` funcional + build versionado), commit `cb5f511` en `production` (`build: publicar 92d89b5 en Hostinger`) y auto-deploy de Hostinger `01a2bf05-a44c-72bc-aa92-2453e4da6be9` completado. **Reedición final:** fuente `61f844f` en `main` (incluye `3554872`, corrección de foco de modales, y mejoras de robustez E2E), commit `ee8264c` en `production` (`build: publicar 61f844f en Hostinger`), servido y verificado por HTTP con bundle `index-CNlAH48S.js` + CSS `index-C7Mr6nK8.css`.
- **Migraciones aplicadas en `u690046906_gamehub`:** `20261230_carrera_nube.sql`, `20261231_circuito_neon.sql`, `20270101_veintiuno_familiar.sql`, `20270102_memoria_galactica.sql`, `20270103_diana_cosmica.sql` y `20270104_saltarin_estelar.sql`. Sin tablas nuevas; catálogo con **22 juegos** (16 de sala + 6 instantáneos) y `bingo-familiar` en `available`.

| Comprobación | Resultado |
|---|---|
| `GET /api/health` | `200`, `status: ok`, `database: ok` |
| `GET /api/games` | `200`, **22 juegos `available`**; los 6 instantáneos (`carrera-nube`, `circuito-neon`, `veintiuno-familiar`, `memoria-galactica`, `diana-cosmica`, `saltarin-estelar`) con `play_mode: instant` y `supports_bot: false`; categorías Arcade (2), Mundo 3D (2) y Familiares (4) |
| `GET /` | `200`, título correcto y bundle final `index-CNlAH48S.js` + `index-C7Mr6nK8.css`; assets diferidos `phaser.esm-eL7LpAS9.js`, `rapier-BOTBfd2c.js` y chunks de juegos responden `200` |
| Rutas SPA | `/`, `/jugar/saltarin-estelar` y `/reto/DHF4M6` sirven la SPA y cargan en Chrome real |
| Flujo de retos por API (smoke) | `POST /challenges` con `saltarin-estelar` crea reto `DHF4M6` con token de anfitrión; unión de invitada con token propio; marcas 123 (anfitrión) y 234 (invitada); una marca peor (100) no reemplaza la mejor; snapshot público sin `viewer`; cierre solo por anfitrión; vista final con `ProdSmokeGuest` 1.º (234) y `ProdSmokeHost` 2.º (123) |
| Smoke UI público (Chrome/Playwright) | Portada con 22 botones «Jugar» y bundle `index-CNlAH48S.js`, sin peticiones a Phaser/Rapier; `/jugar/saltarin-estelar` con canvas, controles táctiles (izquierda/derecha/saltar), pantalla completa, botón «Crear reto familiar» y chunk de Phaser cargado en diferido; `/reto/DHF4M6` mostró la clasificación final antes de limpiar y, tras la limpieza y reedición, «No encontramos ese reto»; **sin errores de consola** |
| Limpieza de datos de prueba | Eliminados la sala `DHF4M6` (id 363), sus 2 invitados de prueba y las entradas de `rate_limits`; quedaron `rooms=0`, `room_players=0`, `game_sessions=0`, `game_results=0`, `game_moves=0`, `rate_limits=0`, `games=22` y los 8 invitados históricos previos intactos. `GET /api/challenges/DHF4M6` devuelve `404` tras la limpieza |
| Alcance de la verificación | La suite E2E completa (18 archivos) se ejecutó en local con la API y MySQL de pruebas; en producción se ejecutaron los smokes HTTP, API de retos y UI descritos antes y después de la reedición |

### Correcciones detectadas por el CI E2E

El job `e2e` de GitHub Actions se estrenó con la suite completa y destapó un fallo real de accesibilidad/UX y varias pruebas frágiles en runners lentos:

| Hallazgo | Causa y corrección |
|---|---|
| Modal de pregunta personalizada (Trivia) se quedaba abierto | El autofoco diferido de `Modal` (60 ms) robaba el foco mientras se escribía rápido: «Azul» acabó dentro del texto de la pregunta y la opción A quedó vacía. Se corrigió `Modal.tsx` para no robar foco si el foco ya está dentro del panel y `QuestionModal` ahora se monta de cero al abrir desde `RoomPage`; el E2E añade diagnóstico con alerta y captura |
| Carrera Nube no mostraba resultado tras reiniciar en CI | El primer muro tarda ~4 s simulados y el runner lento acumulaba menos tiempo de juego en 12 s reales. Se amplió la espera a 40 s con diagnóstico de puntuación, pausa y errores |
| Circuito Neón no pausaba con «P» en CI | El circuito podía chocar con el primer muro durante las pruebas de pantalla completa antes de pulsar los controles. El E2E reinicia el circuito justo después de salir de pantalla completa, pulsa los controles y pausa dentro de ~1 s; la espera de resultado sube a 40 s con diagnóstico |
| Saltarín Estelar no recogía la estrella en CI | Mantener Espacio 420 ms reales no bastaba con pocos fotogramas. El E2E mantiene pulsado hasta recoger la primera estrella (con `finally` para soltar la tecla) y añade diagnóstico con captura |
| Verificación local | Tras la corrección del modal, la suite E2E completa local volvió a pasar (18 archivos, 554 s); `e2e-other-games.ts`, `e2e-arcade.ts`, `e2e-neon.ts` y `e2e-platform.ts` se repitieron localmente (2, 2, 2 y 3 veces) sin fallos |
| CI final | Run `52419019585` sobre `61f844f`: job `calidad` **success** (PHP, TypeScript, build, auditoría de bundle, API 49/49 y unitarias PHP 289/289) y job `e2e` **success** (suite Playwright completa de 18 archivos en Chrome headless Linux; 18 min 35 s por el renderizado WebGL por software del runner) |

## 15. Pulido integral de juegos (2026-12-29)

| Área | Mejoras verificadas |
|---|---|
| Pantalla de juego instantáneo | El marcador y los botones de pausa/reinicio/pantalla completa salen del canvas en vista normal (cabecera propia) y los controles táctiles quedan debajo del área de juego; en pantalla completa se conserva la superposición compacta. Memoria Galáctica y los demás juegos dejan de tener la zona superior tapada en móvil |
| Carrera Nube | Shift ya planea; teclado propio que ignora inputs/botones, no captura teclas en pausa/fin y evita saltos durante el modal de perfil. Las estrellas ya no aparecen incrustadas dentro de pilares |
| Saltarín Estelar | Gracia de 90 ms tras el impulso para que un salto «en buffer» no se recorte a un salto enano; teclado liberado en pausa/fin; controles fuera del canvas en vista normal |
| Circuito Neón 3D | FOV vertical adaptativo para que los tres carriles sigan visibles en pantalla completa vertical; los orbes que coincidían con una fila de muros se retiran; teclado liberado en pausa/fin; controles fuera del canvas |
| Diana Cósmica 3D | En táctil, un toque rápido dispara y arrastrar solo apunta (además del botón Lanzar); textos y aria actualizados; teclado liberado en pausa/fin; controles fuera del canvas |
| Veintiuno Familiar | Naipes claros con palos negros legibles (el tema oscuro sobrescribía `bg-white`); blackjack natural de la banca vence al 21 normal; mano blanda correcta con varios ases; pantalla completa adaptable a 740×360 con acciones visibles; pausa respeta el cierre automático sin fichas; plural «1 ganada» |
| Perfil, pausa y atajos | Abrir «Tu perfil» pausa la partida y al cerrar se reanuda solo si la pausa fue automática; el input del apodo acepta `p` y espacios; P/Esc ignoran inputs, modales, repeticiones y modificadores; Esc pausa/reanuda fuera de pantalla completa |
| Buscaminas | Normal 16×16 usa celdas de 28 px con scroll horizontal en móvil; en modo revelar, tocar una bandera la desmarca en vez de ignorar el toque |
| Conecta 4 | Los chevrones de la cabecera son botones que sueltan la ficha en su columna (además de las casillas) |
| Adivina quién / ¿Quién soy? | Tachado optimista con cola: varios toques seguidos ya no se pierden ni bloquean el tablero; el chat hace scroll solo dentro de su contenedor; mensaje correcto para quien espera respuesta; nombres largos de ¿Quién soy? se muestran en dos líneas |
| Otros juegos de sala | Tres en raya resalta mi última ficha aunque el bot responda en el mismo snapshot; Ahorcado muestra «Su turno» en la tarjeta del rival; Dibuja y adivina divide automáticamente trazos de más de 250 puntos; el espectador de torneo es `inert` (sin foco ni teclado); se quitó el truncado ambiguo de nombres |
| Reglas del backend | Salir en turno pasa al jugador correcto en Palabras encadenadas, Memoria (también en fase `resolve`), Charadas y Dibuja y adivina (también en `reveal`); las repeticiones de torneo conservan p1/p2 y no coronan ausentes; idempotencia de `client_move_id` en cualquier sesión de la sala; motor recalculado bajo lock en ligas; en Damas la victoria por bloqueo tiene prioridad sobre las tablas por 80 jugadas; Buscaminas solitario en derrota queda 1.º; el TTL de la partida se renueva con cada jugada |
| `bun run check` y auditoría | PHP, TypeScript, build y presupuestos de bundle correctos: `index-CCusBpm0.js` 269,9 KB (86,0 KB gzip) + `index-BLadpJec.css` 230,2 KB (27,6 KB gzip) = 500,1 KB (113,6 KB gzip); Phaser y Three.js + Rapier siguen diferidos |
| `bun run test:api` | **49/49** pruebas de API (11 + 7 + 12 + 8 + 6 + 5) y **289/289** comprobaciones unitarias PHP (20 + 34 + 100 + 63 + 72) con `gamehub_test` recreada desde `schema.sql` |
| Casos límite de motores | Verificados con script PHP: salida en turno de Palabras (pasa al 3), salida en `resolve` de Memoria (juega el 3), salida del actor/dibujante en `reveal` de Charadas/Dibuja (ronda 2 para el 3) y derrota solitaria de Buscaminas en posición 1 |
| Suite E2E local | **18/18 archivos aprobados** en la corrida completa previa; tras la corrección de `GameResults` se reejecutaron los E2E de resultados/modos (`tictactoe`, `other-games`, `new-games`, `modes`, `bot-change`, `bingo`) y el nuevo `tests/e2e-minesweeper.ts`, todos aprobados. `e2e-diana.ts` comprueba también que tocar la diana dispara y que el botón Lanzar registra un segundo tiro. La suite queda en **19 archivos** |
| Buscaminas en solitario (corrección) | Al pisar una mina en solitario el panel de resultados mostraba «¡Ganaste!» porque el único jugador ocupaba la posición 1 del ranking aunque su `outcome` fuera `loss`. Ahora `GameResults` solo considera ganador a un resultado con `outcome: win`; una derrota muestra «¡Ups! Esta vez perdiste», «Pisaste una mina», fila «Perdió», icono ✕ y sin confeti ni sonido de victoria. Nuevo E2E `tests/e2e-minesweeper.ts` (crea sala en solitario, revela hasta pisar una mina y valida el panel) |
| Perfil/pausa/atajos (smoke Playwright) | P pausa, Esc reanuda, abrir perfil pausa, el apodo acepta `p` y espacios, cerrar perfil reanuda si la pausa fue automática y mantiene la pausa si ya lo estaba |
| **Producción (2026-12-29)** | Desplegado en Hostinger: `847c4f7` en `main` → build `252b36b` en `production` (HTTP sirve `index-CwgEn07j.js` + `index-BLadpJec.css`; chunk `RoomPage-CHfPZu7t.js` contiene «Esta vez perdiste» y «Pisaste una mina»); `/api/health` `ok`, `/api/games` 22 disponibles. Smoke público en Chrome: Memoria móvil con marcador y botones fuera del canvas, controles de Saltarín bajo el canvas, naipe de Veintiuno `rgb(251, 247, 238)`, perfil pausa/reanuda y acepta `p`/espacios, reto de prueba limpio (`No encontramos ese reto`) y **sin errores de consola**. Sin datos de prueba nuevos ni migraciones |
