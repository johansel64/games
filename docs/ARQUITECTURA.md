# Arquitectura de Game Hub

## 1. Visión general

Game Hub es una aplicación **cliente ligero + servidor autoritativo**:

```text
Navegador (React + TypeScript + Tailwind)
   │  fetch JSON /api/...  (X-Guest-Token)
   ▼
PHP 8 · API REST (front controller)
   ├── Controllers → Services → Games (motores puros)
   ├── PDO + MySQL (transacciones, bloqueos, JSON)
   └── Polling AJAX para sincronizar estado y reacciones
```

- El **frontend nunca decide** movimientos, turnos, ganadores, puntajes ni permisos. Solo presenta el estado que devuelve la API y envía intenciones.
- El **backend** concentra las reglas en motores de juego independientes del transporte HTTP. Esto permite añadir juegos o cambiar el mecanismo de notificación (por ejemplo WebSockets) sin reescribir la lógica.
- El despliegue de producción es un sitio estático (build de Vite) + carpeta `api/` con PHP y la base MySQL. No hay procesos persistentes, colas, Redis ni WebSockets propios.
- **Dos modalidades de juego** conviven en el catálogo: los juegos de **sala** conservan el servidor autoritativo PHP y el polling; los juegos **instantáneos** (Carrera Nube, Memoria Galáctica y Saltarín Estelar con Phaser 4, Circuito Neón 3D y Diana Cósmica 3D con Three.js + Rapier y Veintiuno Familiar en React) se ejecutan en el navegador, se cargan bajo demanda y no crean sala, aunque pueden competir en **retos familiares asíncronos** por mejor marca. El catálogo expone `play_mode: room | instant`.

## 2. Estructura del backend

```text
backend/
├── public/index.php        Único punto de entrada; también funciona como public_html/api/index.php
├── public/router.php       Router solo para `php -S` en desarrollo
├── src/
│   ├── bootstrap.php       Autoload PSR-4 propio, zona horaria UTC, errores
│   ├── App.php             Construye servicios y declara rutas
│   ├── Config.php          Carga configuración local o gamehub-config.php
│   ├── Database.php        PDO singleton + helper de transacciones
│   ├── Clock.php           Tiempo UTC (segundos y milisegundos)
│   ├── ApiException.php    Errores de negocio con status/código/mensaje
│   ├── Controllers/
│   │   ├── CatalogController.php  /health, /games
│   │   └── RoomController.php     Todo lo relacionado con salas y juego
│   ├── Services/
│   │   ├── GuestService.php   Identificación de invitados y tokens
│   │   ├── RoomService.php    Salas, lobby, snapshot, social, expulsión, cierre
│   │   └── GameService.php    Sesiones, acciones, idempotencia, tiempos, resultados
│   ├── Games/
│   │   ├── GameEngine.php     Interfaz común
│   │   ├── AbstractGame.php   Utilidades (ranking, participantes, tipos)
│   │   ├── GameModes.php      Matriz de modos, equipos y puntos de liga
│   │   ├── GameRegistry.php   slug → motor
│   │   ├── TicTacToeEngine.php, ConnectFourEngine.php, RockPaperScissorsEngine.php
│   │   ├── TriviaEngine.php + TriviaQuestionBank.php
│   │   ├── MemoryEngine.php, CheckersEngine.php, GuessWhoEngine.php
│   │   ├── DrawGuessEngine.php, WordChainEngine.php
│   │   ├── HangmanEngine.php, CharadesEngine.php, TelephoneEngine.php, WhoAmIEngine.php
│   │   └── BingoEngine.php     Bingo familiar (cartones, sorteo, marcado y validación)
│   ├── Http/               Request, Router, Response (JSON consistente)
│   └── Support/            Constants, Validator, RateLimiter, Dates
├── config/                 config.example.php, config.test.example.php (locales ignorados)
└── database/
    ├── schema.sql          Esquema completo + catálogo de 22 juegos
    └── migrations/         SQL incremental para bases ya creadas (modos, catálogo, juegos y juegos instantáneos)
```

### Flujo de una petición

1. `.htaccess` (o `router.php` en desarrollo) envía `/api/*` a `api/index.php`.
2. `Request::fromGlobals()` normaliza ruta, query, headers, IP y cuerpo JSON (límite 64 KB).
3. `App` despacha al controlador correspondiente.
4. El controlador autentica al invitado cuando aplica (`X-Guest-Token`) y delega en `RoomService` / `GameService`.
5. Las respuestas tienen forma `{ "ok": true, "data": ... }` o `{ "ok": false, "error": { "code", "message" } }`.
6. Excepciones no controladas se registran en el log y devuelven un 500 genérico (sin trazas en producción).

## 3. Identidad de invitados

- Al crear o unirse por primera vez, el servidor genera un token aleatorio de 32 bytes (`bin2hex` = 64 caracteres) y devuelve el token **una sola vez**.
- En MySQL solo se guarda `SHA-256(token)` en `guest_players.token_hash`. No se puede recuperar el token desde la base.
- El navegador lo guarda en `localStorage` (`gamehub.guest_token`) y lo envía en el header `X-Guest-Token`.
- El apodo y el avatar se guardan también en `localStorage` (`gamehub.profile`) solo para prellenar formularios.
- Si el token no existe o es inválido, las rutas protegidas responden `401 GUEST_REQUIRED`; las pantallas de entrar/crear generan una identidad nueva automáticamente.
- `room_players` vincula `(room_id, guest_id)` con estado `active | left | kicked`. La pertenencia y el rol se validan siempre en el servidor.
- No hay cuentas, correos, contraseñas ni datos personales.

### Presencia y desconexiones

- Cada sondeo actualiza `room_players.last_seen_at` como máximo una vez cada 7 segundos.
- Un jugador se considera en línea si `last_seen_at` tiene 25 segundos o menos.
- Si alguien se desconecta, su lugar y turno se conservan; los demás ven “(desconectado)”.
- En juegos con tiempo (Trivia, RPS) los plazos siguen corriendo y los jugadores sin elección/respuesta no suman.
- En juegos por turnos (Tres en raya, Cuatro en línea, Memoria, Damas, Adivina quién) el turno espera al jugador; el anfitrión puede reiniciar o volver a la sala.
- Al recargar la página, el token permite recuperar la sala, el asiento y el estado. Si la partida sigue en curso y el invitado sigue activo, puede reconectarse.

## 4. Salas y ciclo de vida

Estados de `rooms.status`: `lobby → playing → finished → (lobby | playing por revancha | closed)`.

- **Código**: 6 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin caracteres ambiguos), único.
- **TTL**: lobby 3 h, partida 6 h, sala cerrada 15 min para que los clientes reciban `410 ROOM_CLOSED`. Se renueva con actividad de sala (uniones, acciones, cambios de estado).
- **Limpieza oportunista**: al crear una sala se eliminan hasta 100 salas expiradas, invitados sin salas con más de un día y ventanas antiguas de límites de frecuencia. No requiere cron.
- **Capacidad y apodo**: se valida dentro de la transacción que bloquea la sala; el apodo es único entre jugadores activos de la sala (comparación sin distinguir mayúsculas según collation `utf8mb4_unicode_ci`).
- **Anfitrión**: siempre es el creador. Puede iniciar, reiniciar, pedir revancha, volver al lobby, expulsar (solo en lobby o finalizada), cerrar y gestionar preguntas de trivia. Si el anfitrión sale, la sala se cierra.
- **Salir**: un invitado puede abandonar en cualquier momento. En partida activa:
  - Tres en raya / Cuatro en línea: gana el rival por abandono.
  - Memoria / RPS / Trivia: el jugador sale de la partida; si quedan menos de 2, la partida termina con el jugador restante como ganador.
- **Reiniciar** (`/restart`, solo en `playing`): cancela la sesión activa y crea una nueva con los mismos jugadores (ronda siguiente). No está disponible en torneo ni en liga.
- **Revancha** (`/rematch`, solo en `finished`): nueva sesión con los jugadores activos; requiere el mínimo de jugadores. Los jugadores que salieron no vuelven automáticamente. En torneo inicia un torneo nuevo y en liga final inicia una liga nueva.
- **Volver a la sala** (`/lobby`): si estaba en juego, cancela la sesión; mantiene preguntas personalizadas, ajustes de categoría y jugadores activos; los resultados dejan de mostrarse. Restablece el modo a `individual` y limpia equipos/configuración de modo.
- **Cerrar** (`/close`): `status = closed`; las sesiones activas pasan a `cancelled`; los clientes reciben `410` en el siguiente sondeo.

### Modos de juego

#### Jugar solo contra la IA (`bot`)

- El jugador IA es un `room_player` real (`role = player`, estado `active`) vinculado a un invitado técnico en `guest_players`; su id y su dificultad se guardan en `rooms.settings` como `bot_player_id` y `bot_difficulty` (`easy`, `normal` o `hard`; por defecto `normal`). El snapshot marca `players[].is_bot = true`, `mode.has_bot = true`, `mode.bot_difficulty` y el catálogo expone `supports_bot`.
- Se puede crear la sala con `POST /rooms` y `bot: true` (solo si el juego lo soporta) más `bot_difficulty` opcional, o agregar/quitar/ajustar la IA en el lobby con `POST /rooms/{code}/bot` (`{ "enabled": true|false, "difficulty": "easy"|"normal"|"hard" }`). Solo el anfitrión puede configurarla. La IA no se expulsa con `/kick`; se quita con la opción de IA.
- Mientras haya IA, el modo queda restringido a `individual` (el servidor lo valida al cambiar de modo). El cambio de juego conserva la IA y su dificultad si el nuevo juego la soporta.
- `GameEngine` amplía su interfaz con `supportsBot(): bool` y `botAction(state, botPlayerId, nowMs, difficulty = "normal"): ?array`. `AbstractGame` devuelve `false`/`null` por defecto; los motores compatibles implementan su estrategia y `BotDifficulty` normaliza los niveles.
- `GameService::playBotIfNeeded` se ejecuta tras cada acción humana (`RoomController::gameAction`) y en cada sondeo de estado (`RoomService::stateForGuest`), después de avanzar temporizadores. Hace una lectura rápida sin bloqueo para detectar si hay IA en la sala; si el motor propone una acción, la valida y persiste dentro de la misma transacción con bloqueo de sala, registrando la jugada como `bot_<tipo>` e idempotencia `bot_<hex>`. Dentro de esa transacción repite el turno del bot (hasta 64 acciones defensivas) mientras la IA conserve la jugada (ahorcado con aciertos, parejas de memoria, capturas múltiples de damas), de modo que un solo sondeo o acción humana basta para completar su turno. En Adivina quién contra la IA, la pregunta del humano pasa a `answering`, la IA la responde y decide en la misma petición; cuando pregunta la IA, el turno espera la respuesta manual de la persona. Si el estado cambió justo antes, el error de regla se ignora y se reintenta en el siguiente sondeo.
- **Rebalanceo de dificultad (etapa 9)**: `BotDifficulty` centraliza `blunderPercent` (Fácil 65 %, Normal 42 %, Difícil 18 %) y `chance()` para que la IA cometa descuidos de forma reproducible y los niveles resulten asequibles. Estrategias por nivel: Tres en raya (fácil elige casilla libre al azar, ganando solo si tiene jugada inmediata; normal gana/bloquea a menudo y usa minimax con descuido; difícil minimax con descuido ocasional), Cuatro en línea (fácil columna legal aleatoria; normal minimax alfa-beta con descuidos; difícil profundidad 5 con descuido), Damas (fácil movimiento legal aleatorio; normal heurística de capturas/coronación/avance/centro/riesgo con descuidos; difícil añade respuesta rival con descuido), Piedra, papel o tijera (fácil/normal aleatorio con ligera lectura del historial; difícil anticipa la última elección rival con descuido), Memoria (fácil olvida la mayoría de las cartas vistas; normal recuerda parcialmente; difícil recuerda con algún descuido), Adivina quién (pregunta del banco; según nivel elige preguntas útiles o al azar, responde preguntas humanas con el banco o heurística de texto y arriesga antes o después), Palabras encadenadas (fácil palabra válida al azar; normal prefiere palabras cortas; difícil elige palabras que dejan menos opciones, con descuido), Ahorcado (fácil letra al azar; normal por frecuencia; difícil filtra palabras compatibles por categoría, longitud y pistas, con descuido) y Trivia (probabilidad de acierto ajustada a la baja por nivel). El resto de motores no soporta IA.

#### Cambiar de juego en la sala

- `POST /rooms/{code}/game` con `{ "game_slug": "..." }` (solo anfitrión, sala en `lobby` o `finished`) valida que el juego esté disponible, que la cantidad de jugadores activos esté entre su mínimo y máximo y que la IA (si existe) sea compatible. Cancela sesiones activas, limpia equipos y modo (`individual`), cambia `rooms.game_id`, devuelve la sala a `lobby` y conserva a todos los jugadores.
- En el frontend, `ChangeGameModal` muestra primero los juegos compatibles con la cantidad actual y agrupa los no disponibles indicando el motivo (faltan jugadores, máximo superado, juego actual o “Sin modo IA”). Está accesible desde el lobby, desde el menú de opciones y desde la pantalla de resultados.

`rooms.mode` puede ser `individual`, `teams`, `tournament` o `league`. Solo se puede cambiar en el lobby y únicamente se ofrecen los modos compatibles con el juego base:

| Juego | Individual | Por equipos | Torneo | Liga |
|---|---:|:---:|:---:|:---:|
| Tres en raya | ✓ | — | ✓ | — |
| Cuatro en línea | ✓ | — | ✓ | — |
| Memoria | ✓ | ✓ | — | ✓ |
| Piedra, papel o tijera | ✓ | ✓ | ✓ | ✓ |
| Trivia familiar | ✓ | ✓ | — | ✓ |
| Dibuja y adivina | ✓ | ✓ | — | ✓ |
| Adivina quién | ✓ | — | ✓ | — |
| Damas | ✓ | — | ✓ | — |
| Palabras encadenadas | ✓ | — | — | ✓ |
| Ahorcado | ✓ | ✓ | — | ✓ |
| Charadas | ✓ | ✓ | — | ✓ |
| Teléfono descompuesto | ✓ | — | — | — |
| ¿Quién soy? | ✓ | ✓ | — | ✓ |
| Bingo familiar | ✓ | — | — | — |

- **Individual**: una sola sesión para todos los jugadores activos; comportamiento histórico.
- **Por equipos (`teams`)**: dos equipos (`Equipo Coral` = 1, `Equipo Azul` = 2). Al activar el modo se reparten los jugadores activos alternando por orden de ingreso; los nuevos integrantes van al equipo con menos jugadores y el anfitrión puede mover a cualquiera con `POST /team`. El snapshot calcula `mode.teams[].score` sumando los `scores` individuales de la sesión (o de los resultados). En el panel de resultados se declara el equipo ganador o empate.
- **Torneo (`tournament`)**: llaves de 4 u 8 jugadores guardadas en `rooms.mode_config` (`matches` con `p1`, `p2`, `winner`, `session_id`, `round`, `round_name`, `next_match`, `next_slot`, más `current`, `champion` y `last_result`). Cada partido crea una sesión solo con los 2 jugadores de la llave; el resto son espectadores (la API rechaza sus acciones y el frontend muestra aviso e inhabilita el tablero). Al terminar un partido, `GameService::persistState` llama a la resolución del modo: guarda el ganador, propaga el avance, crea automáticamente la sesión siguiente y, en la final, marca al campeón y deja la sala `finished`. Un empate repite el partido con nueva sesión; si un jugador salió, su rival avanza por walkover. Para permitir 4 u 8 participantes en juegos de 2, la capacidad de la sala en modo torneo es 8.
- **Liga “Todos contra todos” (`league`)**: `mode_config` guarda `playlist` (2–4 slugs compatibles, con el juego base primero), `index`, `session_ids`, `standings` y `champion_player_ids`. Cada juego de la liga es una sesión independiente (con su propio `game_id`) y la sala muestra en `room.game` el juego de la sesión actual. Al finalizar cada juego se reparten puntos por posición [10, 8, 6, 5, 4, 3, 2, 1], se actualiza la tabla y la sala queda `finished` con `mode.next_game`; el anfitrión avanza con `POST /league/next`, que crea la siguiente sesión con todos los jugadores activos (validando mínimos/máximos). Al terminar el último juego se calculan los campeones (puede haber empate) y la revancha inicia una liga nueva desde cero.
- **Ajustes**: `rooms.settings` guarda `category` (`animales|trabajos|anime|personas`) para ¿Quién soy?, `bingo_modalities` (lista no vacía y orden canónico de modalidades de Bingo), `bingo_highlight_called` (ayuda visual de Bingo, `false` por defecto; el anfitrión puede cambiarla en el lobby o durante la partida), `minesweeper_difficulty` (`easy|normal|hard`; por defecto `easy`; fija dimensiones y minas) y, si hay IA, `bot_player_id` y `bot_difficulty` (`easy|normal|hard`); editables por el anfitrión.
- **Buscaminas**: admite de una a ocho personas. Una sesión de una persona es una partida individual real: despejar el campo gana y una mina termina la partida como derrota. Fácil = 9×9/10 minas, Normal = 16×16/40, Difícil = 30×16/99. En competitivo se mantiene un campo común con progresos y banderas privados.
- La resolución de modos ocurre en la misma transacción que finaliza la sesión (`GameService`), por lo que acciones, temporizadores y salidas avanzan el torneo/liga de forma consistente. `RoomService` expone `setMode`, `setTeam`, `updateSettings` y `leagueNext`, y `GameService::resolveTournamentIfNeeded` cubre el avance tras salidas.

## 5. Comunicación multijugador y sincronización

### Polling

`GET /api/rooms/{code}/state?after_reaction_id=N` devuelve un snapshot completo y ligero:

- `room`: código, estado y datos del juego (en liga, el juego de la sesión actual).
- `players`: jugadores activos con presencia (`online`), rol, `team`, `is_bot` y si eres tú.
- `viewer`: id de jugador y si es anfitrión.
- `mode`: tipo de modo, capacidades (`min_players`, `max_players`), `has_bot`, `bot_difficulty`, si se puede iniciar/revancha y motivo, `supported_modes`, equipos con puntaje, playlist e índice de liga, tabla de posiciones, llaves de torneo, campeones, `last_result` y categorías de ¿Quién soy?.
- `settings`: ajustes de la sala (`bot_player_id` y `bot_difficulty` si hay IA, `category` de ¿Quién soy?, `bingo_modalities` y `bingo_highlight_called` de Bingo, `minesweeper_difficulty` de Buscaminas).
- `session`: número de partida, versión, estado **saneado para el espectador**.
- `results`: solo si la partida terminó.
- `custom_questions`: preguntas de trivia (el índice correcto solo se envía al anfitrión).
- `reactions`: lote de hasta 30 reacciones nuevas posteriores al cursor, y `last_reaction_id`.

Cadencia del cliente (`useRoomState`):

| Situación | Intervalo aproximado |
|---|---|
| Lobby | 1,7 s |
| Juegos por turnos (`playing`) | 1,1 s |
| RPS eligiendo / Trivia preguntando | 1,0 s (0,4 s cerca del final) |
| Fase `reveal` | 0,65 s |
| Fase `resolve` (Memoria) | 0,45 s |
| Partida terminada | 2,0 s |
| Error de red | reintento cada 2,2 s |

Optimizaciones:

- Las escrituras de presencia están limitadas a una cada 7 s por jugador.
- El avance de temporizadores hace una lectura ligera sin bloqueo y solo abre transacción si algún plazo venció.
- Las acciones y mutaciones devuelven el snapshot actualizado para no esperar al siguiente sondeo.
- El cliente descarta respuestas de sondeo antiguas si una mutación ya aplicó un snapshot más reciente (contador de generación).
- Las reacciones se deduplican por ID y el cursor solo avanza con sondeos, evitando saltos o repeticiones.

### Idempotencia y concurrencia

- Cada acción de juego envía `client_move_id` (UUID generado en el cliente).
- `UNIQUE(session_id, client_move_id)` en `game_moves` impide duplicados dentro de una sesión; además, `GameService::handleAction` busca el `client_move_id` en cualquier sesión de la sala para que un reintento tardío no se aplique a una revancha, reinicio o siguiente juego de liga. Si la jugada ya existe, la API responde con el estado actual sin error.
- Todas las mutaciones bloquean primero la fila de `rooms` (`SELECT … FOR UPDATE`) y después la sesión o jugador necesarios. Esto serializa acciones por sala y evita condiciones de carrera entre turnos, expulsiones, salidas y avance de tiempos.
- La secuencia `move_seq` se calcula dentro de la misma transacción.
- `game_sessions.version` se incrementa en cada cambio de estado.

### Preparación para WebSockets / tiempo real

La lógica de dominio no depende de HTTP:

- Los motores son funciones puras sobre el estado; `GameService` aplica y persiste cambios.
- `game_moves` y `game_sessions.version` permiten replicar eventos o usar cursores.
- Para migrar a WebSockets/SSE se podría:
  1. Mantener los mismos endpoints de acción.
  2. Añadir un canal de notificación que, tras cada transacción confirmada, publique `{room_id, session_version}` (por ejemplo con un pequeño gateway WebSocket en un VPS o servicio autorizado).
  3. Hacer que el cliente escuche eventos y mantenga el sondeo como respaldo.
- No se requiere cambiar la base de datos, los motores ni las reglas de permisos.

## 6. Motores de juego

Interfaz `GameEngine`:

```php
initState(array $playerIds, array $options, int $nowMs): array
sanitizeState(array $state, int $viewerPlayerId): array
handleAction(array $state, int $playerId, array $action, int $nowMs): array
needsAdvance(array $state, int $nowMs): bool
advance(array $state, int $nowMs): ?array
onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
isFinished(array $state): bool
results(array $state): array
supportsBot(): bool
botAction(array $state, int $botPlayerId, int $nowMs, string $difficulty = 'normal'): ?array
```

| Juego | Jugadores | Fases / tiempos | Información oculta | Puntuación |
|---|---|---|---|---|
| Tres en raya | 2 | `playing → finished` | Ninguna | 1/0; empate sin puntos |
| Cuatro en línea | 2 | `playing → finished` | Ninguna | 1/0; empate sin puntos |
| Piedra, papel o tijera | 2–6 | `choosing` 30 s → `reveal` 3 s → … → `finished` (5 rondas) | Elecciones durante `choosing` | +1 por cada rival vencido |
| Trivia familiar | 2–8 | `question` 15 s → `reveal` 4 s → … → `finished` (10 preguntas) | Respuesta correcta y respuestas ajenas durante `question` | +100 por acierto |
| Memoria | 2–4 | `playing ↔ resolve` (1,4 s) → `finished` | Iconos de cartas no volteadas | 1 punto por pareja |
| Damas | 2 | `playing → finished` (sin temporizador; tablas a las 80 jugadas sin captura) | Ninguna (las jugadas legales se calculan en el servidor) | 1/0; empate sin puntos |
| Adivina quién | 2 | `asking → answering → deciding → finished` | Secretos, descartes propios, pregunta pendiente sin responder | 1/0 |
| Dibuja y adivina | 2–8 | `choosing` 20 s → `drawing` 60 s → `reveal` 5 s → … → `finished` (mín. jugadores, máx. 5 rondas) | Palabra y opciones para adivinadores; solo el dibujante ve la palabra | +100 al que acierta, +50 al dibujante |
| Palabras encadenadas | 2–6 | `playing` (25 s por turno) → `finished` | Ninguna (diccionario de 438 palabras incluido) | 2 puntos por letra; 3 vidas |
| Ahorcado | 2–6 | `playing → finished` (sin temporizador; 6 fallos compartidos) | Palabra secreta y su forma normalizada hasta terminar; categoría como pista | +10 por letra acertada, +20 por completar; acertar mantiene turno |
| Charadas | 2–8 | `choosing` 15 s → `acting` 60 s → `reveal` 5 s → … → `finished` (mín. jugadores, máx. 5 rondas) | Palabra y opciones solo para quien actúa; adivinadores ven guiones | +100 al que acierta, +50 a quien actúa |
| Teléfono descompuesto | 3–8 | `collecting` con pasos alternos frase/dibujo (45 s / 60 s) → `finished` (5, 7 o 9 pasos) | Cadena completa: cada actor solo ve el paso anterior; se revela todo al final | Sin puntaje; resultado coral (todos empate) |
| ¿Quién soy? | 2–8 | `playing` (180 s globales) → `finished` | Personaje propio, secretos ajenos hasta acusar y descartes privados; el chat de preguntas/respuestas es público | 100, 80, 65, 50, 40, 30, 25, 20 por orden de acierto |
| Bingo familiar | 2–8 | `playing → (round_finished → playing)* → finished` (una ronda por modalidad; sorteo manual o automático cada 4 s) | Cartones ajenos y marcas privadas; el patrón se valida contra números cantados | +1 por ronda ganada |
| Carrera Nube (instantáneo) | 1 | Escena Phaser 4.3: `playing → finished`; pausa/reinicio desde el anfitrión React | Ninguna (arcade local) | Puntos por distancia + 25 por estrella; mejor marca local |
| Circuito Neón 3D (instantáneo) | 1 | Three.js 0.188 + Rapier 0.21 (esfera dinámica, suelo fijo, muros cinemáticos y orbes sensores); pausa/reinicio React | Ninguna (arcade local) | Puntos por distancia + 50 por orbe; mejor marca local |
| Diana Cósmica 3D (instantáneo) | 1 | Three.js 0.188 + Rapier 0.21 (proyectiles dinámicos con CCD y gravedad cero, dianas cinemáticas sensor y eventos de colisión); 45 s; pausa/reinicio React | Ninguna (arcade de puntería local) | 100 por diana + bonus de racha (+20 por acierto seguido, hasta +100); mejor marca local |
| Veintiuno Familiar (instantáneo) | 1 | React/CSS: manos contra banca, baraja de 4×52, apuesta fija 10, banca se planta en 17; pausa/reinicio React | Carta oculta de la banca | Fichas finales (empieza en 100); blackjack +30, victoria +20, derrota −10, empate 0 |
| Memoria Galáctica (instantáneo) | 1 | Escena Phaser 4.3: tablero 4×4, 8 parejas, 60 s, pausa/reinicio y pantalla completa desde el anfitrión React | Ninguna (puzzle local) | 100 por pareja, −20 por fallo y 10 por segundo restante al completar; mejor marca local |
| Saltarín Estelar (instantáneo) | 1 | Escena Phaser 4.3 con Arcade Physics: plataformas flotantes procedurales de una vía, cámara vertical con parallax, salto con coyote/buffer/variable; pausa/reinicio React | Ninguna (plataformas local) | 3 por metro de altura máxima + 100 por estrella; mejor marca local |

Detalles importantes:

- **RPS**: `sanitizeState` elimina `choices`; durante `choosing` solo expone quién ya eligió (`submitted_player_ids`, `you_chose`). Con 3+ jugadores, cada uno suma un punto por cada oponente al que vence; si nadie vence a nadie, la ronda no da puntos.
- **Trivia**: el estado guarda las preguntas con su respuesta correcta en el servidor; el saneo entrega solo la pregunta actual y, si el espectador ya respondió, su propia elección. Al revelar se muestran la correcta, la elección de cada jugador y los puntos ganados. Las preguntas personalizadas se combinan con el banco integrado y se mezclan.
- **Memoria**: el mazo real (`deck`) nunca sale del servidor. El cliente recibe `cards[]` con `icon: null` para las cartas ocultas. Un fallo deja las cartas visibles 1,4 s (`resolve`) y pasa el turno; un acierto mantiene el turno. La IA persiste un solo volteo por petición, espera 900 ms antes de su siguiente carta y el tablero resalta las cartas que acaba de voltear; así todos ven el giro en vivo sin un historial textual ni un panel que reduzca el espacio del juego. Las parejas se dibujan como ilustraciones SVG propias de los ocho animales.
- **Damas**: tablero 8×8, 12 fichas por jugador. Las capturas son obligatorias; si tras comer se puede seguir capturando con la misma ficha, `forced_piece_index` obliga a continuar. Al llegar a la última fila la ficha se corona (incluso durante una cadena) y se mueve y come como reina en las cuatro diagonales. Gana quien deje al rival sin fichas o sin movimientos legales; a las 80 jugadas sin captura es tablas. `sanitizeState` añade `legal_moves` para resaltar fichas y destinos.
- **Adivina quién**: 24 personajes definidos en el motor con tres atributos (piel, pelo, accesorio) y un banco de 33 preguntas con `attr/value/negate` (las ideas que ve el jugador). El flujo es `asking` (turno de preguntar) → `answering` (el rival responde manualmente Sí/No) → `deciding` (quien preguntó puede volver a preguntar, pasar o acusar) → `finished`. `ask` acepta texto libre de 3–160 caracteres y opcionalmente `bank_id`; `answer` solo lo puede enviar el rival que no preguntó; `set_eliminated` guarda descartes manuales privados sin filtrado automático; `pass` no está permitido mientras se espera respuesta. `history` conserva preguntas respondidas, pases y acusaciones. Acusar mal cede el turno; acertar gana. Contra la IA, ella responde las preguntas humanas con el banco o una heurística de texto y formula sus propias preguntas del banco, que la persona responde manualmente. Los secretos solo se revelan al terminar.
- **Dibuja y adivina**: el estado guarda `word_options`, `word` y los trazos vectoriales (`color`, `size`, `points` normalizados 0–1000, máximo 240 trazos). `sanitizeState` oculta opciones/palabra a los adivinadores y solo entrega un patrón de guiones; el dibujante ve la palabra y las opciones. Un acierto pasa a `reveal` (5 s), suma 100/50 y la palabra se hace pública. Si el dibujante abandona durante `choosing`/`drawing`, la ronda se reinicia con el siguiente jugador; si queda uno solo, termina la partida.
- **Palabras encadenadas**: diccionario público de 438 palabras normalizadas (sin acentos, ñ→n). Cada palabra debe empezar por la última letra de la anterior, existir en el diccionario y no repetirse. Cada acierto suma 2 puntos por letra. Al vencer los 25 s se pierde una vida (3 iniciales) y pasa el turno; al quedarse sin vidas el jugador queda eliminado y gana el último con vidas. El estado incluye `chain` para mostrar la cadena y `dictionary` para las ideas clicables.
- **Ahorcado**: banco de 58 palabras con categoría (Animales, Comida, Naturaleza, Casa, Lugares, Fantasía). El servidor normaliza acentos/ü para comparar letras (A–Z y Ñ) pero muestra la grafía original en el patrón. `sanitizeState` nunca envía la palabra hasta `finished`. Al completar la palabra o llegar a 6 fallos se guarda el ranking por puntaje.
- **Charadas**: banco de 71 charadas con categoría (Acciones, Animales, Oficios, Objetos, Fantasía). Quien actúa elige una de 3 opciones (las otras personas no las ven), actúa y los demás escriben su intento; solo el primer acierto puntúa. Si el actor sale durante `choosing`/`acting`, se reinicia la ronda con el siguiente jugador.
- **Teléfono descompuesto**: `total_steps` es impar (5 para 3–5 jugadores, 7 para 6–7, 9 para 8) para empezar y terminar con frase. El estado guarda `entries` en el servidor pero `sanitizeState` solo entrega `previous_entry` al actor actual y todas las entradas al finalizar; el polling intermedio es ligero. Los pasos vencidos se completan solos (frase “Un pingüino patinando” al inicio, “No se entendió el dibujo” en interpretaciones y dibujo vacío). Si sale el actor actual, el siguiente asume el paso.
- **¿Quién soy?**: cuatro categorías con combinaciones de atributos únicas: Animales (24 personajes), Trabajos (24), Anime (24 personajes originales sin personajes con copyright) y Personas (35 figuras históricas/contemporáneas). El banco de ideas por categoría se amplió a más de 30 preguntas (33–36). Cada jugador recibe un secreto distinto que no ve; `sanitizeState` envía `others_secrets` (personajes de los demás), `questions`, `characters`, `chat[]` (preguntas y acusaciones públicas), `eliminated` (solo los descartes del espectador) y `your_guess_blocked_until`. El chat es interactivo: `ask` acepta texto libre (3–160 caracteres) y admite una pregunta pendiente por jugador; `answer` lo puede enviar cualquier otro jugador que vea el personaje de quien preguntó, con `answer: true|false`; `set_eliminated` descarta o restaura candidatos manualmente sin filtrado automático. Acusar mal bloquea 6 s; acertar asigna puntos por orden y termina la partida cuando todos aciertan o vence el tiempo.
- **Bingo familiar**: `BingoEngine` genera cartones 5×5 únicos por jugador (columnas B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, centro LIBRE y centro `null`), con 24 números únicos por cartón. El anfitrión sortea números 1–75 sin repetir (`draw`), puede activar sorteo automático (`auto`, cada 4 s mediante `needsAdvance`/`advance` del polling) y pausar/reanudar (`pause`). Cada jugador marca o desmarca (`mark`) solo números ya sorteados. `bingo` no confía en las marcas del cliente: comprueba el patrón de la modalidad actual (línea horizontal, vertical, diagonal, cuatro esquinas o cartón lleno) contra los números cantados y el centro libre; si falta responde `409 INVALID_BINGO`. Al ganar una ronda intermedia el estado pasa a `round_finished` y el anfitrión avanza con `next_round` (reinicia números y marcas, conserva cartón y puntajes); en la última ronda la partida termina con `finished`, se guardan resultados (score = rondas ganadas) y la revancha/`restart` crea una sesión nueva. `sanitizeState` solo entrega `your_card`, `your_marks`, números cantados, estado público y marcador. La vista pública `GET /rooms/{code}/tv` expone solo datos públicos para el Modo TV sin cartones ni marcas.
- **Temporizadores**: los plazos son marcas UTC en milisegundos; el cliente calcula la cuenta atrás con el desfase `server_time - Date.now()` del snapshot. Cuando un plazo vence, el siguiente sondeo (de cualquier miembro) ejecuta `advanceTimersIfNeeded` dentro de una transacción y persiste el nuevo estado; si termina la partida, guarda resultados.
- **Resultados**: al finalizar se insertan filas en `game_results` con posición, puntaje, resultado (`win/draw/loss`) y detalles; el snapshot los devuelve ordenados.

### Juegos instantáneos (Phaser 4 / Three.js)

- **Catálogo:** la fila existe en `games` con `status = 'available'`; al no tener una clase en `GameRegistry`, `GameService::playMode()` devuelve `instant`. `RoomService` rechaza `POST /rooms` y `POST /rooms/{game}` con `422 GAME_NOT_ROOM`. No se añaden columnas ni tablas.
- **Contrato frontend:** `frontend/src/games/instant.ts` define `InstantGameProps` (`profile`, `paused`, `fullscreen?`, `restartToken`, `onProgress`, `onFinish`) y `InstantGameResult`. `InstantGamePage` (`/jugar/:slug`) actúa como anfitrión: carga el catálogo, resuelve el módulo, muestra HUD, pausa, reinicio, pantalla completa, resultado, récord local y tabla de hasta 8 marcas (perfil + `localStorage`). La pantalla completa usa `requestFullscreen` sobre la sección del juego con fallback CSS `fixed inset-0` en iOS/Safari; Esc sale del fallback o deja que el navegador cierre la nativa.
- **Registro y carga:** `frontend/src/lib/gameModules.ts` define metadatos (motor, dimensión, controles, etiquetas, instrucciones, búsqueda normalizada y recomendaciones editoriales/locales). `frontend/src/games/instantRegistry.ts` usa `React.lazy` + `import()` por slug; cada motor queda bajo demanda: el chunk compartido de Phaser 4.3 se usa en Carrera Nube, Memoria Galáctica y Saltarín Estelar, el chunk compartido de Three.js + Rapier en Circuito Neón y Diana Cósmica, y Veintiuno Familiar es un chunk React pequeño. Ninguno se descarga en la portada.
- **Ciclo de vida Phaser:** `CarreraNube`, `MemoriaGalactica` y `SaltarinEstelar` crean un host hijo antes de `new Phaser.Game(...)`, usan `Phaser.Scale.FIT`, limpian listeners y llaman `game.destroy(true)` + eliminan el host al desmontar (evita canvas duplicados con StrictMode). La pausa se comunica por el registry/evento y el reinicio recrea la partida con `restartToken`. Saltarín Estelar usa Arcade Physics con world gravity 1500, plataformas estáticas de una vía (`checkCollision` desactiva lados e inferior), cámara vertical que sigue al jugador y generación procedural de filas hacia arriba.
- **Ciclo de vida Three.js/Rapier:** `CircuitoNeon` y `DianaCosmica` montan un canvas WebGL y un `ResizeObserver` en un contenedor vacío propiedad de React, inicializan Rapier una sola vez (`@dimforge/rapier3d-compat` con WASM inline), liberan `World`, `EventQueue`, geometrías, materiales, texturas y renderer en cleanup, y recrean la partida con `restartToken`. La simulación usa `world.step(eventQueue)` a ~60 Hz con `dt` limitado; Three.js solo dibuja el estado físico. En Diana Cósmica, cada lanzamiento crea un cuerpo dinámico con CCD y gravedad cero que colisiona contra dianas cinemáticas sensor; los eventos de colisión de Rapier disparan el impacto, la puntuación y los fragmentos. Si WebGL falla se muestra un aviso en el panel sin tumbar la página.
- **Controles y rendimiento:** Carrera Nube, Circuito Neón 3D y Saltarín Estelar muestran pads circulares superpuestos sobre el canvas (glassmorphism, captura de puntero, multitáctil, vibración corta opcional y `touch-action: none`); Diana Cósmica 3D usa apuntado por puntero/táctil con botón circular **Lanzar** y apoyo de teclado. Todos mantienen botones/teclado accesibles y se adaptan a `fullscreen` sin recrear el motor. Las texturas son procedurales propias o recursos CC0 locales; el HUD React se actualiza a ~10 Hz; `prefers-reduced-motion` desactiva la sacudida de cámara. `vite.config.ts` permite explícitamente el tamaño de los chunks diferidos de motores (Phaser ~1,56 MB / 418 KB gzip; Three.js + Rapier ~4,9 MB / 1,8 MB gzip), mientras el chunk inicial permanece por debajo de 300 KB. El juego 3D limita el `devicePixelRatio` a 2 (1,5 en pantallas pequeñas) y evita sombras/postprocesado. Veintiuno Familiar es un componente React/CSS con cartas Unicode y sin motor externo; sus estados y la banca se resuelven en el cliente. Memoria Galáctica usa Phaser 4.3 con texturas procedurales (fondo estrellado, cartas y ocho símbolos espaciales), tablero 4×4, 60 s, partículas de acierto y HUD actualizado por el anfitrión React. Diana Cósmica 3D usa Three.js + Rapier con fondo espacial procedural (estrellas, planeta con anillo, luna y aros de portal), dianas toroidales, retícula y esferas de luz; el campo de juego y la cámara se adaptan al aspecto (incluido móvil vertical en pantalla completa) y los controles combinan puntero/táctil, flechas/WASD y botón Lanzar/Espacio. Saltarín Estelar usa Phaser 4.3 con Arcade Physics y texturas procedurales (plataformas de neón, estrella saltarina con rostro, estrellas coleccionables y campos de estrellas tileables con parallax); el salto aplica coyote time, buffer y altura variable.
- **Límite de esta etapa:** los juegos instantáneos son de un jugador en cada dispositivo; las marcas locales no salen del dispositivo salvo cuando se envían a un reto. No hay WebSockets ni física de sala en servidor. Rapier añade ~1,8 MB gzip al abrir Circuito Neón (no al inicio); se acepta a cambio de colisiones robustas y queda aislado para futuras optimizaciones. La guía completa está en [AGREGAR-JUEGOS.md](AGREGAR-JUEGOS.md) y el plan en [EVOLUCION-PLATAFORMA.md](EVOLUCION-PLATAFORMA.md).

### Retos asíncronos (multijugador instantáneo)

- **Sin tablas nuevas ni WebSockets:** `ChallengeService` y `ChallengeController` implementan `/challenges`. Un reto es una fila de `rooms` con `mode = 'challenge'`, `status = 'playing'` y `settings = {"challenge":true}`; participa el anfitrión y hasta 8 `room_players`. Se crea una única fila en `game_sessions` (estado `{kind:"instant_challenge"}`) y cada participante guarda su mejor marca en `game_results` (clave única `session_id + room_player_id`, upsert solo si mejora). Las posiciones se recalculan con empates compartidos.
- **Ciclo de vida:** el reto dura 7 días desde la última actividad (`Constants::CHALLENGE_TTL_SECONDS`). El anfitrión puede cerrarlo con `POST /challenges/{code}/close`; la sesión pasa a `finished` y la clasificación final sigue visible 15 minutos antes de expirar. Al cerrar o expirar se rechazan nuevas uniones y marcas con `410 CHALLENGE_CLOSED`.
- **Aislamiento:** las consultas de salas normales (`RoomService`, `GameService::lockRoom`, avance de tiempos y bots, TV, preview, snapshot y reacciones) filtran `mode <> 'challenge'`; los retos no aparecen en `/rooms`, y `POST /rooms` sigue rechazando juegos instantáneos con `GAME_NOT_ROOM`.
- **Seguridad y límites:** crear/unión usan los mismos buckets de rate limit que salas; se valida que el juego sea instantáneo y esté disponible, apodo/avatar, pertenencia activa, marcador entero 0–10.000.000, detalles escalares saneados (máx. 6 claves), apodo único en el reto, máximo 8 participantes y cierre solo por el anfitrión. Las marcas llegan del cliente y no tienen verificación anti-trampas: es una función recreativa familiar.
- **Frontend:** en `/jugar/:slug` el botón **Crear reto familiar** llama a `POST /challenges` con el perfil local y navega a `/reto/:code`. `ChallengePage` muestra invitación, compartir (WhatsApp, copiar enlace/código), unión con apodo/avatar, acción **Jugar y enviar mi marca** (`/jugar/:slug?reto=CODIGO`), clasificación con polling cada 2,6 s y cierre del anfitrión. Al terminar una partida con `?reto=`, `InstantGamePage` verifica que el reto pertenece al juego y que el jugador participa, envía `score` y `details` (solo si mejora) y muestra el estado en el diálogo de resultado; la marca local de 8 puestos se conserva. El endpoint público `GET /challenges/{code}` permite ver la clasificación sin token y la incluye `viewer` cuando el token pertenece a un participante.

### Añadir un juego de sala nuevo

1. Crear una clase en `backend/src/Games/` que implemente `GameEngine`.
2. Registrarla en `GameRegistry`.
3. Si el juego admite equipos, torneo o liga, añadirlo a las listas correspondientes en `GameModes`.
4. Añadir la fila del juego en `backend/database/schema.sql` (o `INSERT` equivalente) con `status = 'available'`.
5. Crear el componente React en `frontend/src/games/<slug>/` y enlazarlo en `GameStage.tsx`.
6. Añadir ilustración en `GameArt.tsx`, textos/ícono en `GAME_ICONS` si es nuevo, y ajustar `scoreText` si aplica. Actualizar `lib/gameModules.ts` si tiene etiquetas o controles propios.
7. Añadir pruebas de API y unitarias para sus reglas y flujos.

No se necesita tocar salas, autenticación, polling, reacciones ni permisos.

> Para un juego instantáneo no se crea motor PHP ni entrada en `GameStage`; sigue los pasos de [AGREGAR-JUEGOS.md](AGREGAR-JUEGOS.md).

> **Bingo y Hostinger**: Bingo familiar recreativo (sin apuestas ni premios) está implementado desde la etapa 8 sin tablas nuevas: reutiliza `game_sessions.state`, `game_moves`, `game_results` y `rooms.settings`, y solo agrega la fila del catálogo con la migración `20261227_bingo_categorias.sql`. La política de Hostinger documentada al inicio del proyecto prohíbe el bingo en todos sus planes incluso sin apuestas; por eso, antes de publicarlo allí debe revisarse la política vigente. Si no se permite, la fila `bingo-familiar` puede quedar en `coming_soon` en producción (el catálogo, las rutas de creación y el frontend lo ocultan sin cambios de código) o desplegar Bingo en un VPS/alojamiento autorizado.

## 7. Base de datos

| Tabla | Propósito |
|---|---|
| `games` | Catálogo y metadatos (disponible/próximamente, jugadores, tema, ícono). `play_mode` se deriva en la API desde `GameRegistry` (sin columna nueva) |
| `guest_players` | Identidad de invitado: hash del token, apodo, avatar, últimas fechas |
| `rooms` | Sala: código único, juego base, anfitrión, estado, **modo** (`mode`), configuración del modo (`mode_config JSON`), **ajustes** (`settings JSON`), versión y expiración |
| `room_players` | Participantes: rol, estado (`active/left/kicked`), apodo/avatar, presencia y **equipo** (`team` 1/2 o NULL) |
| `game_sessions` | Partida: ronda, estado `active/finished/cancelled`, `state JSON`, versión |
| `game_moves` | Registro de jugadas y eventos automáticos; idempotencia por `client_move_id` |
| `game_results` | Resultados finales por participante con instantánea de apodo/avatar |
| `room_reactions` | Emojis y mensajes rápidos con marca de tiempo |
| `room_questions` | Preguntas personalizadas de trivia por sala |
| `rate_limits` | Ventanas fijas de límite de frecuencia por clave cifrada |

Relaciones principales:

- `rooms.game_id → games.id`, `rooms.host_guest_id → guest_players.id`.
- `room_players`, `game_sessions`, `game_results`, `room_reactions` y `room_questions` se eliminan en cascada al borrar una sala.
- `game_moves` y `game_results` se eliminan en cascada con la sesión.
- `guest_players` no se borra mientras tenga salas o participaciones; la limpieza solo elimina invitados huérfanos.

Índices destacados: `rooms(code)` único, `rooms(status, expires_at)`, `room_players(room_id, status)`, `room_players(room_id, guest_id)` único, `game_sessions(room_id, status)`, `game_moves(session_id, client_move_id)` único, `game_moves(session_id, move_seq)` único, `game_results(session_id, room_player_id)` único, `room_reactions(room_id, id)`.

## 8. Frontend

- **Vite + React 19 + TypeScript estricto**; Tailwind CSS 4 con tokens en `src/index.css` (colores, fuentes, sombras, animaciones).
- **Rutas**: `/` (inicio), `/unirse` y `/unirse/:code` (entrada), `/sala/:code` (sala), `/jugar/:slug` (juego instantáneo; acepta `?reto=CODIGO`), `/reto/:code` (reto familiar instantáneo), `/tv/:code` (Modo TV público de Bingo, sin sesión) y `*` (404). Todas las páginas y motores se cargan con `React.lazy`; `ChallengePage` es una página ligera que no carga motores.
- **`useRoomState(code, onReactions)`**: concentra carga inicial, sondeo, reintentos, desfase de reloj, deduplicación de reacciones y protección contra respuestas obsoletas.
- **`RoomPage`**: alterna lobby / juego / resultados; ejecuta mutaciones con bloqueo para evitar dobles clics; gestiona confirmaciones, menú del anfitrión (oculta “Reiniciar” en torneo y liga), reacciones flotantes y sonidos. En `telefono-descompuesto` no se abre el overlay estándar de resultados: el componente revela la cadena y `RoomPage` muestra una barra inline con revancha/volver a la sala. Añade un fondo ambiental con los colores del juego activo y una cabecera con su icono; reproduce `start` al pasar de lobby/fin a partida para todos, `turn` cuando el turno vuelve al espectador (si hay `turn_player_id`) y mantiene el título de la pestaña (`¡Tu turno!`, `En partida`, `Resultados`, `Sala de espera`) restaurándolo al salir.
- **Rediseño oscuro (etapa 8)**: tokens Tailwind redefinidos en `index.css` (fondo `#11131D`, superficie `#1D2232`, violeta `#8B5CF6`, cian `#22D3EE`, ámbar `#F59E0B`), overrides globales para superficies claras heredadas y `.game-art` con paleta clara aislada para portadas. `HomePage` integra `HomeHeader` (perfil local y crear sala), `Hero`, `HomeCatalog` con seis categorías, `HomeRecent` (slugs reales en `localStorage`), `HowItWorks`, `CtaBand`, `HomeFooter` y `ProfileModal` (apodo/avatar locales, sin cuentas ni estadísticas ficticias).
- **Catálogo (`HomeCatalog` + `HomeShowcase`)**: buscador normalizado sin acentos sobre nombre, descripción, categoría y etiquetas; filtros por categoría ilustrados (`CategoryArt`, incluidas **Arcade** y **Mundo 3D**) combinables con el interruptor “Con IA” (contador de juegos compatibles); filas de **Populares** y **Recomendados** (selección editorial y, si hay historial local, categorías afinadas sin repetir recientes; sin métricas ficticias); tarjetas con motor (`Sala`, `Arcade 2D`, `Plataformas 2D`, `Memoria 2D`, `Three.js 3D`, `Cartas`), controles y modalidad; botón “Sorpréndeme” que elige entre juegos de sala del filtro activo y abre la creación; estados vacíos con opción de limpiar filtros y skeletons de carga. Los juegos instantáneos abren `/jugar/:slug` y no aparecen en el modal de creación de sala.
- **Ayuda y atajos**: `RoomTopBar` muestra “Cómo jugar” (icono `?` en móvil) que abre `GameHelpModal`; el contenido por slug vive en `lib/gameHelp.ts` (objetivo, pasos, controles, puntuación y consejo) y el modal indica juego, categoría, jugadores y si hay IA con su dificultad. `useGameKeys` registra atajos de teclado ignorando modificadores, repeticiones, campos de texto y diálogos abiertos; los juegos usan `aria-keyshortcuts` y el componente `Kbd` para mostrar las teclas disponibles (1–9 en Tres en raya, 1–7 en Cuatro en línea, 1–3 en RPS, A–D/1–4 en Trivia y letras físicas en Ahorcado).
- **`ModePanel`**: en el lobby permite al anfitrión elegir modo, gestionar equipos, editar la playlist de liga, elegir la categoría de ¿Quién soy? y configurar las modalidades de Bingo (al menos una; se muestra el orden de ronda); los invitados ven la configuración en solo lectura. Si hay IA solo deja activo el modo individual.
- **Bingo (`games/bingo/BingoGame.tsx`)**: muestra ronda/modalidad, controles del anfitrión (sacar número, automático, pausar/reanudar, ayuda visual ON/OFF, finalizar con confirmación y “Reiniciar partida” desde el menú de sala con confirmación), último número, historial, tablero 1–75, cartón personal 5×5 táctil con toggle, botón ¡BINGO!, jugadores y ganadores de ronda. Por defecto `bingo_highlight_called` es `false`: ni el tablero 1–75 ni el cartón revelan qué números salieron; el anfitrión puede activar la ayuda desde `ModePanel` (lobby) o con el botón “Ayuda” durante la partida, y el cambio se sincroniza por polling sin afectar validaciones. `BingoTvPage` (`/tv/:code`) consulta `/rooms/{code}/tv` cada ~1,1 s y ofrece pantalla completa con el tablero siempre visible; el resto de integrantes de la sala usa el enlace “Modo TV”.
- **IA en la interfaz**: `CreateRoomModal` ofrece “Jugar solo contra la IA” y la elección de dificultad (Fácil/Normal/Difícil) en juegos compatibles; el lobby permite agregar/quitar la IA, cambiar su dificultad (solo anfitrión), marca al jugador con insignia “IA · Nivel …” y oculta su expulsión. Las tarjetas de juego muestran “Con IA” cuando aplica y los resultados indican la dificultad usada.
- **`ChangeGameModal`**: permite al anfitrión cambiar de juego desde el lobby, el menú de opciones o los resultados; conserva los jugadores, muestra primero los juegos compatibles y agrupa los no disponibles con su motivo (cantidad actual o sin IA si la sala tiene bot).
- **`ModePanels`**: `TeamScoreBar` (marcador por equipos), `TournamentPanel` (llave con partidos, ganadores, walkovers y aviso de espectador) y `LeaguePanel` (progreso de playlist y tabla de posiciones).
- **Componentes de juego desacoplados**: reciben `{ snapshot, clockOffset, onAction }` y gestionan solo su interacción local y animaciones. Ninguno calcula reglas. Incluyen mejoras de jugabilidad como el resaltado del último movimiento y las teclas 1–9 en Tres en raya, números de columna 1–7 en Cuatro en línea, deselección de fichas en Damas (volver a tocar la ficha o una casilla vacía) y pistas de teclado en RPS, Trivia y Ahorcado. `lib/bot.ts` añade pistas de dificultad para los juegos con IA y `lib/gameHelp.ts` documenta el nuevo chat de Adivina quién y ¿Quién soy? y la ayuda opcional de Bingo.
- **Resultados**: panel superpuesto con confeti (`canvas-confetti`), clasificación, revancha, vuelta a la sala y salida; si se oculta (“Ver tablero”), queda un botón para recuperarlo. Se adapta a equipos (marcador y equipo ganador), torneo (campeón y “Jugar otro torneo”), liga intermedia (tabla y “Siguiente juego”) y liga final (campeones y “Jugar nueva liga”). Desde la etapa 9 incluye `FinalBoardPreview`: un resumen visual de la jugada final dentro del propio panel para Tres en raya y Cuatro en línea (tablero con línea ganadora resaltada), Damas (tablero y última jugada), Memoria (tablero completo de parejas), Adivina quién (personajes secretos) y Palabras encadenadas (cadena), de modo que el final se entiende sin pulsar “Ver tablero”.
- **Interacción social en juegos (etapa 9)**: `GuessWhoGame` y `WhoAmIGame` muestran un chat visual con burbujas (pregunta con autor, respuesta Sí/No con quién respondió, acusaciones), ideas de pregunta clicables, descarte manual de tarjetas/candidatos con sello “Descartado” y modal de acusación. Memoria reserva el espacio del tablero para que se vean las cartas volteadas en el momento.
- **Arte e ilustraciones (etapa 9)**: `CategoryArt` dibuja ilustraciones SVG propias para las categorías del catálogo (Todos + categorías) y se usan como tiles en `HomeCatalog`; `GameArt` tiene portadas propias para los juegos disponibles. `LobbyView` incluye un banner ilustrado y `RoomPage` muestra una portada más visible en la cabecera durante toda la partida; los tableros de Memoria, Tres en raya y Piedra-papel-tijera reciben además arte vectorial propio para sus piezas. Los juegos con tableros/ilustraciones existentes (Damas, Ajedrez, Buscaminas, Cuatro en línea, Bingo, Ahorcado, Trivia, dibujo y juegos de personajes) conservan sus gráficos especializados. Todo el arte es local y no depende de recursos externos.
- **Accesibilidad**: foco atrapado en modales, cierre con Escape, etiquetas ARIA en botones/roles, estados `aria-pressed`/`aria-expanded`, contraste cuidado y respeto por `prefers-reduced-motion`.
- **Sonido opcional**: secuencias cortas con Web Audio API (`click`, `move`, `match`, `start`, `turn`, `win`, `lose`, `reaction`); preferencia en `localStorage` (`gamehub.sound`). Si el navegador bloquea el audio, no afecta al juego.
- **Sin recursos externos**: fuentes empaquetadas con `@fontsource-variable`, ilustraciones en JSX/CSS, sin CDNs ni imágenes remotas.

## 9. Límites y decisiones conscientes

- No hay WebSockets: el retardo de actualización es de ~1 s en juego y ~1,7 s en lobby, suficiente para juegos familiares por turnos o con temporizador.
- El polling usa una conexión PHP por petición; el volumen esperado (unas pocas salas familiares) es bajo. Para escalar a muchas salas simultáneas convendría un gateway persistente (ver §5).
- Las salas expiran de forma perezosa; no hay cron en Hostinger. Una sala expirada responde `410 ROOM_CLOSED` aunque todavía no se haya borrado.
- Los resultados no se muestran en un historial permanente fuera de la sala; al cerrar/expirar la sala se eliminan.
- **Juegos instantáneos:** sus marcas locales se guardan en `localStorage` del dispositivo (máximo 8 por juego); al participar en un reto, solo la mejor marca del reto se sincroniza en `game_results`, sin ranking global ni cuentas. Phaser 4.3 se descarga en un chunk compartido (~1,55 MB minificado, ~413 KB gzip) al abrir Carrera Nube, Memoria Galáctica o Saltarín Estelar, y Three.js + Rapier en otro chunk compartido (~4,89 MB minificado, ~1,8 MB gzip) al abrir Circuito Neón 3D o Diana Cósmica 3D; los chunks propios de los juegos instantáneos rondan 10–25 KB y el chunk inicial ronda 275 KB minificados. El peso de Rapier es el principal coste pendiente de optimizar en la etapa 3D (por ejemplo WASM externo en lugar de inline).
- La limpieza de invitados huérfanos se ejecuta solo al crear salas.
- **Bingo en Hostinger**: el juego está implementado y probado, pero la política de Hostinger documentada al inicio prohíbe el bingo incluso sin apuestas. Es una limitación del alojamiento, no técnica; si no se obtiene autorización, mantener `bingo-familiar` en `coming_soon` en producción o desplegarlo en un VPS/alojamiento permitido. El modo TV no añade WebSockets ni servicios de pago: usa polling público cada ~1,1 s.
