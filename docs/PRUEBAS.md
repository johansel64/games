# Pruebas y verificación

Este documento resume cómo ejecutar las pruebas y qué se verificó antes de entregar el proyecto.

## 1. Comprobación estática y build

```bash
bun run check
```

Hace:
- `php -l` sobre todos los archivos PHP de `backend/` (incluye `config.test.php` si existe).
- `tsc -b` (TypeScript estricto) y `vite build` del frontend.

Resultado de la entrega: **sintaxis PHP correcta, TypeScript sin errores y build de producción generado** (`frontend/dist`).

> Si `php` no está en el PATH, define `PHP_BINARY` antes de ejecutar `bun run check`.

---

## 2. Pruebas de integración de la API (`tests/api.ts`)

Cubren la API real contra PHP + MySQL, sin mocks:

- Salud y catálogo (14 juegos, todos disponibles, incluido Bingo familiar y las seis categorías nuevas).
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
- **`tests/api-new-games.ts`** (4 pruebas adicionales):
  - **Damas**: 12 fichas por jugador, 7 movimientos iniciales, captura obligatoria, captura real, turno tras comer y abandono.
  - **Adivina quién**: 24 personajes, secretos ocultos, descartes manuales privados, chat de preguntas libres con respuesta manual Sí/No del rival, 33 ideas de pregunta, pase, fallo que cede el turno, acierto, revelado y revancha.
  - **Dibuja y adivina**: opciones ocultas, palabra oculta y patrón de guiones, validación de trazos, deshacer, intento fallido, acierto 100/50, paso de ronda por tiempo y salida del dibujante.
  - **Palabras encadenadas**: turnos, validaciones (letra, diccionario, repetidas), cadena, tiempo agotado real (25 s), pérdida de vida, puntajes y abandono.
- **`tests/checkers-engine.php`** (18 comprobaciones unitarias del motor de Damas): captura múltiple, cadena obligatoria con la misma ficha, coronación durante la cadena, captura obligatoria, reina en cuatro diagonales, victoria por bloqueo, tablas a las 80 jugadas sin captura y abandono.
- **`tests/api-modes.ts`** (12 pruebas adicionales de juegos nuevos y modos):
  - **Catálogo y permisos de modos**: 14 juegos disponibles, matriz de modos por juego, rechazo de modos no compatibles, ajustes solo en ¿Quién soy?.
  - **Ahorcado**: palabra oculta, turnos, letras inválidas/repetidas, 6 fallos compartidos, fin y revelado.
  - **Charadas**: opciones privadas del actor, palabra oculta, intento fallido, acierto 100/50, avance de ronda y rendición.
  - **Teléfono descompuesto**: cadena secreta de 5 pasos, validaciones de frase/dibujo, revelado final y reasignación del paso si sale el actor.
  - **¿Quién soy?**: cuatro categorías, cambio de categoría por el anfitrión, secretos ocultos, `others_secrets`, chat compartido con preguntas libres y respuestas manuales de otros jugadores (una pendiente por jugador), descartes manuales privados, bloqueo tras fallo, acierto y cierre por abandonos.
  - **Por equipos**: asignación equilibrada, alta al equipo con menos jugadores, intercambio por el anfitrión, puntaje por suma individual y reinicio/revancha.
  - **Torneo**: 4 jugadores, llaves, espectadores, avance automático, campeón, “jugar otro torneo”; walkover por salida en llave futura y en partido en curso; torneo de 8 con cuartos, semifinales y final.
  - **Liga**: validaciones de playlist, avance con `/league/next`, tabla con puntos por posición, overlay intermedio, campeones, nueva liga y rechazo por cantidad de jugadores incompatible.
- **`tests/new-engines.php`** (100 comprobaciones unitarias): Ahorcado (aciertos, bonus, turnos, abandono), Charadas (privacidad, puntos, tiempo agotado, rendición, salida), Teléfono descompuesto (pasos, validaciones, rellenos por tiempo, salida), ¿Quién soy? (4 categorías con combinaciones de atributos únicas, más de 30 ideas por categoría, chat de preguntas/responder con permisos, descartes privados, bloqueo, puntaje, tiempo), Adivina quién (fases `asking → answering → deciding`, pregunta libre válida, solo el rival responde, pase bloqueado mientras falta respuesta, descartes privados, 33 ideas con `attr/value`, acusación y abandono) y reglas de modos.
- **`tests/api-bot-game-change.ts`** (8 pruebas adicionales de IA y cambio de juego):
  - Catálogo con `supports_bot` (9 juegos compatibles) y rechazo de crear sala con IA en juego no compatible.
  - Crear sala solo con IA en Tres en raya, jugar hasta el final (la IA responde automáticamente), resultados y revancha.
  - Dificultad de la IA: se guarda al crear (`hard`), se actualiza en el lobby (`easy`/`hard`) sin duplicar al bot, permisos del anfitrión, validación de valores inválidos y limpieza al quitar la IA.
  - Adivina quién con IA: chat interactivo; la IA responde la pregunta libre del humano (banco o heurística) y decide en la misma petición; cuando la IA pregunta, la persona responde manualmente y la IA pasa a decidir.
  - Polling activa la elección de la IA en Piedra, papel o tijera.
  - Agregar/quitar IA en el lobby, permisos, sala llena, bloqueo de expulsión de la IA, bloqueo de modo distinto de individual y de cambio a juego sin IA.
  - Cambiar de juego con 4 jugadores: respeta mínimos/máximos (Tres en raya rechazado), conserva ids y permite ¿Quién soy?, Memoria y Teléfono descompuesto.
  - Cambiar de juego tras terminar una partida, bloqueo durante partida en curso y limpieza de modo/equipos al cambiar.
- **`tests/api-bingo.ts`** (6 pruebas de integración de Bingo familiar):
  - **Catálogo**: 14 juegos, Bingo en “Fiesta y reuniones”, categorías nuevas y 9 juegos con IA.
  - **Lobby**: modalidades configurables solo por el anfitrión (mínimo una, orden canónico), ayuda `bingo_highlight_called` desactivada por defecto y modificable solo por el anfitrión (también durante la partida, sin cambiar modalidades ni acortar la expiración), rechazo de valores inválidos y de categorías ajenas, vista TV en lobby.
  - **Partida completa**: cartones 5×5 válidos y distintos con centro libre, cartones ajenos nunca expuestos, permisos (invitado no sortea/pausa/avanza), BINGO inválido, marcas inválidas y toggle, sorteo sin repetidos, TV pública sin cartones, ganador de ronda, `next_round` conserva cartón y reinicia números/marcas, última modalidad finaliza con resultados y revancha.
  - **Sorteo automático y pausa**: el polling avanza cada 4 s, la pausa detiene el sorteo y reanudar lo reprograma.
  - **Reiniciar partida**: solo anfitrión, conserva modalidades, regenera cartones y limpia números, marcas, puntajes y pausa; TV refleja el reinicio.
  - **Concurrencia**: 75 sorteos simultáneos sin duplicados y dos BINGO simultáneos con un único ganador y un único resultado ganador.
- **`tests/bingo-engine.php`** (66 comprobaciones unitarias): cartones únicos por rangos B/I/N/G/O, centro libre, 8 jugadores, privacidad de cartones, marcado solo de números sorteados, sorteo manual/automático sin repetidos, pausa/reanudación, agotamiento del bombo (75), validación de las 5 modalidades, rondas múltiples, historial, empate, `next_round`, salida de jugador y reasignación del anfitrión.
- **`tests/bot-engines.php`** (62 comprobaciones unitarias de IA): estrategia de los 9 motores compatibles y sus niveles de dificultad rebalanceados (normalización de dificultad y `BotDifficulty::blunderPercent`/`chance`; Tres en raya bloquea, gana, abre por el centro en difícil y elige casilla libre en fácil; Cuatro en línea bloquea/remata y elige columna legal en fácil; Damas prioriza captura en normal/difícil; RPS guarda historial y elige opción válida en difícil; Memoria recuerda cartas vistas, empareja en difícil y voltea carta legal en fácil; Adivina quién completa partidas en normal y difícil, responde preguntas humanas y devuelve acción válida en fácil; Palabras encadenadas valida palabras en normal/difícil/fácil; Ahorcado propone letras no probadas en normal/difícil/fácil; Trivia responde opciones válidas en los tres niveles).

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
| `tests/e2e-interactive.ts` | **Gráficos y jugada en vivo**: las 7 categorías del catálogo usan ilustraciones SVG propias; el lobby y la cabecera de partida muestran arte del juego; **Memoria contra la IA** verifica que la primera carta de la IA se ve boca arriba antes de la segunda, tiene un indicador visual “IA”, usa ilustración propia y no muestra un panel de “Últimas jugadas”. |
| `tests/e2e-bot-change.ts` | **Jugar solo contra la IA** en Tres en raya desde el modal de creación (checkbox, selección de dificultad “Difícil”, lobby con IA y cambio de dificultad a “Fácil”, partida completa con respuestas automáticas del bot, resultados con insignia “IA · Fácil” y botón “Cambiar de juego”); **cambio de juego desde resultados** a Cuatro en línea conservando la IA; **agregar/quitar IA** en el lobby de Ahorcado con selector de dificultad; **cambio de juego con 4 jugadores** desde Trivia a Memoria, verificando que el modal agrupa compatibles y no disponibles, que los juegos incompatibles quedan deshabilitados y que los 4 jugadores se conservan. |
| `tests/e2e-delight.ts` | **Catálogo**: filtro “Con IA” (9 juegos) y toggle de vuelta a 14, “Sorpréndeme” abre la creación con juego preseleccionado y comprobación sin scroll horizontal en móvil. **Cómo jugar**: modal con objetivo y controles del juego, cierre con “Entendido”. **Atajos de teclado reales**: tecla 5 en Tres en raya contra la IA (centro), tecla 1 en Piedra, papel o tijera (elige piedra y se revela) y tecla 4 en Cuatro en línea (ficha en columna 4). |
| `tests/e2e-bingo.ts` | **Rediseño y perfil**: 14 juegos, home sin scroll horizontal en móvil, sección de recientes vacía sin historial, modal de perfil local (apodo + avatar) y juegos recientes reales tras crear la sala. **Bingo**: modalidades en el lobby, ayuda de números cantados desactivada por defecto (interruptor solo para el anfitrión; el invitado lo ve deshabilitado), ingreso móvil por enlace, sorteo manual/automático y pausa sincronizados, comprobación de que sin ayuda ni el tablero ni el cartón revelan los números cantados, activación de la ayuda por el anfitrión durante la partida con sincronización en el móvil, aviso al tocar un número no sorteado, toggle de marcas, BINGO válido, Modo TV en otra pestaña (último número, tablero, jugadores, ganadores y sin cartones), cambio de ronda conservando el cartón, fin de partida con resultados y cierre. |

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

GitHub Actions (`.github/workflows/ci.yml`) reproduce las comprobaciones principales en cada push/PR: `bun install --frozen-lockfile`, `bun run check` y `bun run test:api` (41 pruebas de API + 246 comprobaciones unitarias PHP) contra un servicio MySQL 8.4.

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
| Revisión visual de capturas escritorio/móvil etapa 9 | Revisada y ajustada (Home con tiles ilustrados en 7 columnas, banner del lobby, chat de Adivina quién y ¿Quién soy? en escritorio y móvil, panel “Últimas jugadas” de Memoria, tablero final en resultados y portadas nuevas de `GameArt`) |
| Publicación en Hostinger real de la etapa 7 (subdominio gratuito, HTTPS, MySQL, rama `production`, auto-deploy) | **Aprobado históricamente** — https://cuddly-ghostwhite-deer-47.hostingersite.com (build de `2db707b`, commit `37fdeb7`) |
| API + E2E contra el sitio real de Hostinger de la etapa 7 (13 juegos, sin Bingo) | **Aprobado históricamente** (35/35 API, 163/163 unitarias PHP y 8/8 suites E2E) |
| Publicación de la etapa 8 (rediseño + Bingo) en Hostinger | **Publicada** el 2026-12-27 (build `438c378` → commit `af5076c` en `production`, deploy completado; catálogo de 14 juegos migrado). Se deja constancia de la salvedad de política de Bingo en `docs/DESPLIEGUE-HOSTINGER.md` sección 9 |
| Verificación en vivo etapa 8 | `/` sirve `index-B6FC5yCb.js` (build `5473734`); `/api/games` responde 14 juegos con `bingo-familiar: available`; `tests/e2e-bingo.ts` aprobado contra la URL pública, incluida la ayuda de números cantados desactivada por defecto y activada por el anfitrión durante la partida (ráfagas concurrentes de la API pueden devolver 500 en hosting compartido; la UI y la E2E usan sorteos secuenciales) |
| Publicación de la etapa 9 (chat interactivo, IA más asequible, Memoria y resultados) en Hostinger | **Publicada** el 2026-12-27 (fuente `0f1ec50` → build `c3ad21e` en `production`, deploy completado). Sin migración SQL ni tablas nuevas |
| Verificación en vivo etapa 9 | `/api/health` `ok`; `/api/games` con 14 juegos y `bingo-familiar: available`; `/` sirve `index-ClfGDX-t.js` y `index-DMWzZkd1.css`; `tests/e2e-interactive.ts`, `tests/e2e-new-games.ts`, `tests/e2e-modes.ts`, `tests/e2e-home-join.ts`, `tests/e2e-tictactoe.ts` y `tests/e2e-other-games.ts` aprobados contra la URL pública (Home ilustrada, Memoria contra IA con “Últimas jugadas”, Adivina quién y ¿Quién soy? con chat manual, tableros finales de Tres en raya/Cuatro en línea/Memoria). Datos de prueba limpiados (`rooms`, `guest_players` y `rate_limits` en 0) |
| Revisión posterior a etapa 9, publicada el 2026-12-27 | `bun run check` y `bun run test:api` aprobados; producción verificada antes y después del auto-deploy Git con HTTP 200 para la página/bundles y `/api/health` (`status: ok`, `database: ok`). Fuente en `redesign-ui-bingo` (`8f85f34`), build Git en `production` (`4ac826b`). La suite E2E completa no quedó verificada en esta revisión: el servidor de desarrollo alcanzó su límite de creación de salas (429) y la corrida aislada terminó en un timeout de sincronización de Adivina quién |
