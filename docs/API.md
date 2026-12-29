# API REST de Game Hub

Base local: `http://127.0.0.1:8000/api` · En producción: `https://TU-DOMINIO/api`

- Formato: JSON UTF-8.
- Autenticación de invitados: header `X-Guest-Token: <token de 64 hex>`.
- El token se obtiene en `POST /api/rooms`, `POST /api/rooms/{code}/join`, `POST /api/challenges` o `POST /api/challenges/{code}/join` (campo `token` de la respuesta; puede ser `null` si ya existía una identidad válida en el navegador).
- Todas las respuestas usan el sobre:
  ```json
  { "ok": true, "data": { } }
  ```
  o
  ```json
  { "ok": false, "error": { "code": "CODIGO", "message": "Texto para mostrar" } }
  ```
- Los códigos de sala se normalizan a mayúsculas. Códigos válidos: 6 caracteres `A-HJ-NP-Z2-9`.
- Errores de validación (`422 VALIDATION_ERROR`) pueden incluir `error.field`.

## Resumen de endpoints

| Método | Ruta | Token | Descripción |
|---|---|---|---|
| GET | `/health` | No | Estado del servicio y la base de datos |
| GET | `/games` | No | Catálogo de juegos |
| POST | `/challenges` | Opcional | Crea un reto asíncrono para un juego instantáneo y devuelve token si el invitado es nuevo |
| GET | `/challenges/{code}` | Opcional | Snapshot público del reto; con token incluye `viewer` si participa |
| POST | `/challenges/{code}/join` | Opcional | Une (o reconecta) a un invitado al reto |
| POST | `/challenges/{code}/scores` | Sí | Envía la marca de un participante (guarda la mejor) |
| POST | `/challenges/{code}/close` | Sí (anfitrión) | Cierra el reto y conserva la clasificación final 15 minutos |
| POST | `/rooms` | Opcional | Crea una sala y devuelve token si el invitado es nuevo |
| GET | `/rooms/{code}/preview` | No | Información pública de una sala para la pantalla de invitación |
| GET | `/rooms/{code}/tv` | No | Vista pública para el Modo TV de Bingo (números, tablero, jugadores y ganadores; nunca cartones) |
| POST | `/rooms/{code}/join` | Opcional | Une (o reconecta) a un invitado a una sala |
| GET | `/rooms/{code}/state` | Sí | Snapshot completo del estado de la sala |
| POST | `/rooms/{code}/kick` | Sí (anfitrión) | Expulsa a un jugador en lobby o al finalizar |
| POST | `/rooms/{code}/start` | Sí (anfitrión) | Inicia la partida desde el lobby |
| POST | `/rooms/{code}/rematch` | Sí (anfitrión) | Nueva partida tras finalizar |
| POST | `/rooms/{code}/restart` | Sí (anfitrión) | Reinicia la partida en curso (no en torneo/liga) |
| POST | `/rooms/{code}/lobby` | Sí (anfitrión) | Vuelve a la sala de espera y restablece el modo |
| POST | `/rooms/{code}/close` | Sí (anfitrión) | Cierra la sala para todos |
| POST | `/rooms/{code}/leave` | Sí | Sale de la sala (el anfitrión la cierra) |
| POST | `/rooms/{code}/mode` | Sí (anfitrión) | Cambia el modo de juego en el lobby (`teams`, `tournament`, `league`, `individual`) |
| POST | `/rooms/{code}/team` | Sí (anfitrión) | Asigna o cambia el equipo de un jugador en modo por equipos |
| POST | `/rooms/{code}/settings` | Sí (anfitrión) | Guarda ajustes de la sala (categoría, Bingo o dificultad de Buscaminas) |
| POST | `/rooms/{code}/league/next` | Sí (anfitrión) | Avanza al siguiente juego de la liga tras finalizar el actual |
| POST | `/rooms/{code}/bot` | Sí (anfitrión) | Agrega, quita o ajusta la IA en el lobby (`{ "enabled": true\|false, "difficulty"?: "easy"\|"normal"\|"hard" }`) |
| POST | `/rooms/{code}/game` | Sí (anfitrión) | Cambia el juego de la sala conservando los jugadores (`{ "game_slug": "..." }`) |
| POST | `/rooms/{code}/questions` | Sí (anfitrión) | Agrega pregunta personalizada de trivia en lobby |
| DELETE | `/rooms/{code}/questions/{id}` | Sí (anfitrión) | Elimina pregunta personalizada en lobby |
| POST | `/rooms/{code}/reactions` | Sí | Envía un emoji o mensaje rápido |
| POST | `/rooms/{code}/game/action` | Sí | Envía una acción de juego |

## Detalle

### GET `/health`
```json
{ "status": "ok", "database": "ok", "server_time": 1798057736529 }
```

### GET `/games`
`data.games[]`: `id`, `slug`, `name`, `description`, `category`, `min_players`, `max_players`, `status` (`available` | `coming_soon`), `icon`, `theme`, `sort_order`, `supports_bot`, `play_mode` (`room` | `instant`). `room` significa que el juego tiene motor PHP y se crea una sala; `instant` significa que se ejecuta en el navegador desde `/jugar/{slug}` y no admite sala.

Juegos con IA (`supports_bot: true`): `tres-en-raya`, `cuatro-en-linea`, `memoria`, `piedra-papel-tijera`, `trivia-familiar`, `adivina-quien`, `damas`, `ajedrez`, `palabras`, `ahorcado`. Sin IA (`supports_bot: false`): `dibuja-y-adivina`, `quien-soy`, `charadas`, `telefono-descompuesto`, `bingo-familiar`, `buscaminas` y todos los juegos instantáneos.

Juegos disponibles: `tres-en-raya`, `cuatro-en-linea`, `memoria`, `piedra-papel-tijera`, `trivia-familiar`, `dibuja-y-adivina`, `adivina-quien`, `damas`, `palabras`, `quien-soy`, `charadas`, `telefono-descompuesto`, `ahorcado`, `bingo-familiar`, `ajedrez`, `buscaminas`, `carrera-nube`, `circuito-neon`, `veintiuno-familiar`, `memoria-galactica`, `diana-cosmica`, `saltarin-estelar`. **En esta versión del código son 22** (16 de sala + 6 instantáneos); una base existente debe aplicar en orden `20261228_ajedrez_buscaminas.sql`, `20261229_buscaminas_solo_dificultad.sql`, `20261230_carrera_nube.sql`, `20261231_circuito_neon.sql`, `20270101_veintiuno_familiar.sql`, `20270102_memoria_galactica.sql`, `20270103_diana_cosmica.sql` y `20270104_saltarin_estelar.sql`. **Ajedrez** es 1v1 con reglas completas y modo contra IA. **Buscaminas** admite 1–8 personas: se puede jugar en solitario o competir en un campo compartido con progreso privado por jugador. Fácil es 9×9/10 minas, Normal 16×16/40 y Difícil 30×16/99. **Carrera Nube** es un arcade 2D instantáneo para un jugador (`play_mode: instant`, `supports_bot: false`): Phaser 4 se carga bajo demanda en `/jugar/carrera-nube`; sus marcas se guardan solo en el navegador. **Circuito Neón 3D** es un arcade 3D instantáneo (`play_mode: instant`, `supports_bot: false`) con Three.js + Rapier en `/jugar/circuito-neon`. **Veintiuno Familiar** es un juego de cartas instantáneo (`play_mode: instant`, `supports_bot: false`) en React, recreativo y sin apuestas reales, en `/jugar/veintiuno-familiar`. **Memoria Galáctica** es un juego instantáneo de memoria 2D (`play_mode: instant`, `supports_bot: false`) con Phaser 4 en `/jugar/memoria-galactica`: 8 parejas en 60 segundos, sin sala ni envío de puntuaciones al servidor. **Diana Cósmica 3D** es un juego instantáneo 3D de puntería (`play_mode: instant`, `supports_bot: false`) con Three.js + Rapier en `/jugar/diana-cosmica`: 45 segundos, dianas flotantes y esferas de luz con física de proyectiles; marcas solo locales. **Saltarín Estelar** es un juego instantáneo de plataformas 2D (`play_mode: instant`, `supports_bot: false`) con Phaser 4 en `/jugar/saltarin-estelar`: 60 segundos para subir por plataformas flotantes y recoger estrellas; marcas solo locales. **Bingo familiar** es recreativo (sin apuestas ni premios), de 2 a 8 jugadores, modo individual y sin IA. En una instalación Hostinger donde la política vigente prohíba Bingo, la fila puede quedar en `coming_soon` desde la base de datos sin cambiar código.

Categorías del catálogo: **Competitivos** (Tres en raya, Cuatro en línea), **Familiares** (Memoria, Piedra, papel o tijera, Veintiuno Familiar, Memoria Galáctica), **Arcade** (Carrera Nube, Saltarín Estelar), **Mundo 3D** (Circuito Neón 3D, Diana Cósmica 3D), **Trivia y conocimiento** (Trivia familiar), **Estrategia** (Adivina quién, Damas, Ajedrez, Buscaminas), **Palabras** (Palabras encadenadas, Ahorcado) y **Fiesta y reuniones** (Dibuja y adivina, ¿Quién soy?, Charadas, Teléfono descompuesto, Bingo familiar).

### POST `/rooms`
Crea una sala con el anfitrión como primer jugador.

```json
{ "game_slug": "tres-en-raya", "nickname": "Mamá", "avatar": "zorro", "bot": true, "bot_difficulty": "normal" }
```

- `bot`: opcional, por defecto `false`. Si es `true`, crea además un jugador IA (`nickname` “IA”, `is_bot: true`) y guarda `settings.bot_player_id`. Solo permitido en juegos con `supports_bot`; si no, `422 BOT_NOT_SUPPORTED`.
- `bot_difficulty`: opcional, por defecto `normal`. Valores: `easy` (Fácil), `normal` (Normal) o `hard` (Difícil). Se guarda en `settings.bot_difficulty` junto con la IA; un valor inválido responde `422 VALIDATION_ERROR`.

- `nickname`: 2–16 caracteres; letras (con acentos/ñ), números, espacios, `.`, `_`, `-`; debe empezar por letra o número.
- `avatar`: `zorro`, `panda`, `rana`, `pulpo`, `leon`, `tigre`, `koala`, `pinguino`, `unicornio`, `mono`, `perro`, `gato`.
- Rate limit: 30 salas/hora por IP (configurable; 60 en desarrollo).

Respuesta (`data`):
```json
{
  "code": "K7M2QX",
  "token": "64-caracteres-hex-o-null",
  "snapshot": { }
}
```

### GET `/rooms/{code}/preview`
Respuesta (`data`): `code`, `status` (`lobby` | `playing` | `finished`), `game`, `host` (`nickname`, `avatar`), `players_count`, `max_players` (en modo torneo la capacidad es 8).

Errores: `404 ROOM_NOT_FOUND`, `410 ROOM_CLOSED`.

### GET `/rooms/{code}/tv`
Vista pública para el Modo TV (sin token de invitado). Devuelve `server_time`, `room` (`code`, `status`, `game`), `players[]` (`id`, `nickname`, `avatar`, `is_host`) y `state` (o `null` en lobby). Para Bingo, `state` incluye `phase`, `round_index`, `round_number`, `total_rounds`, `modalities`, `current_modality`, `drawn`, `last_number`, `paused`, `auto_draw`, `next_draw_at`, `scores`, `round_winners`, `rounds_history`, `host_player_id` y `forfeited_by`. **Nunca incluye cartones ni marcas privadas.** Si el sorteo automático está activo y ya venció el intervalo, este sondeo también hace avanzar el siguiente número (igual que `GET /state`). Errores: `404 ROOM_NOT_FOUND`, `410 ROOM_CLOSED`.

### POST `/rooms/{code}/join`
```json
{ "nickname": "Luis", "avatar": "panda" }
```

- Si el token corresponde a un miembro activo, lo reconecta/actualiza (permitido también en partida en curso).
- Si es un invitado nuevo o que salió, solo puede entrar si la sala está en `lobby`; hay cupo y el apodo no está ocupado.
- En modo por equipos, al entrar se asigna automáticamente el equipo con menos jugadores activos.
- Si el invitado fue expulsado: `403 KICKED`.
- Partida iniciada/terminada para alguien que no estaba: `409 ROOM_IN_PROGRESS`.
- Sala llena: `409 ROOM_FULL` (la capacidad en modo torneo es 8 aunque el juego base sea de 2). Apodo duplicado: `409 NICKNAME_TAKEN`.

Respuesta (`data`): `{ code, token, snapshot }`.

### GET `/rooms/{code}/state?after_reaction_id=N`
- Sin `after_reaction_id`: snapshot inicial; `reactions` viene vacío (no se reproducen reacciones antiguas).
- Con `after_reaction_id` (incluido `0`): devuelve hasta 30 reacciones nuevas con `id > N`, además de `last_reaction_id` (ID máximo actual).
- Antes de responder puede avanzar automáticamente fases vencidas (revelados, tiempos agotados, resolución de memoria).

Respuesta (`data`): snapshot.

```jsonc
{
  "server_time": 1798057889149,
  "room": { "code": "K7M2QX", "status": "playing", "game": { }, "host_player_id": 12, "created_at": "2026-12-23T14:00:00Z" },
  "players": [
    { "id": 12, "nickname": "Mamá", "avatar": "zorro", "role": "host", "team": null, "is_bot": false, "is_host": true, "is_you": true, "online": true, "joined_at": "..." }
  ],
  "viewer": { "player_id": 12, "is_host": true },
  "mode": {
    "type": "individual",
    "min_players": 2,
    "max_players": 8,
    "has_bot": false,
    "bot_difficulty": null,
    "can_start": true,
    "block_reason": null,
    "start_label": "Empezar partida",
    "can_rematch": false,
    "rematch_block_reason": null,
    "supported_modes": ["individual", "teams", "league"],
    "teams": [],
    "winning_team_ids": [],
    "playlist_games": [],
    "league_games": [],
    "index": 0,
    "total": 0,
    "next_game": null,
    "league_standings": [],
    "champion_player_ids": [],
    "matches": [],
    "current_match_index": null,
    "champion_player_id": null,
    "last_result": null,
    "categories": [],
    "selected_category": null
  },
  "settings": {},
  "session": {
    "round_number": 1,
    "version": 3,
    "status": "active",
    "state": { "phase": "playing" },
    "started_at": "...",
    "finished_at": null
  },
  "results": null,
  "custom_questions": [],
  "last_reaction_id": 45,
  "reactions": []
}
```

- `players[].team`: `1` (Equipo Coral), `2` (Equipo Azul) o `null`.
- `players[].is_bot`: `true` para el jugador controlado por la IA. `mode.has_bot` indica si la sala tiene IA y `mode.bot_difficulty` su nivel (`easy` | `normal` | `hard`, o `null` si no hay IA).
- `mode.type`: `individual` | `teams` | `tournament` | `league`.
- `mode.teams[]`: `{ id, name, player_ids, score }`; el puntaje suma los puntos individuales de la sesión actual (o de los resultados al terminar).
- `mode` en torneo incluye `matches[]` (`index`, `round`, `round_name`, `p1`, `p2`, `winner`, `session_id`, `next_match`, `next_slot`, `walkover`, `replays` y nombres/avatares), `current_match_index`, `champion_player_id` y `last_result`.
- `mode` en liga incluye `playlist_games[]`, `league_games[]`, `index` (0-based), `total`, `next_game` (`Game` o `null`), `league_standings[]` (`player_id`, `nickname`, `avatar`, `points`, `games_played`, `position`, `active`), `champion_player_ids[]` y `last_result`.
- `mode.categories[]` (solo ¿Quién soy?) lista `{ id, label, emoji }`; `selected_category` refleja `settings.category`.
- `settings`: ajustes de sala: `category` para ¿Quién soy?, `bingo_modalities` para Bingo (`linea`, `x`, `l`, `t`, `esquinas`, `carton_lleno`; mínimo una, normalizadas en orden canónico), `bingo_highlight_called` (booleano, **false por defecto**; ayuda visual que resalta números cantados en el tablero y el cartón, configurable solo por el anfitrión) y, si hay IA, `bot_player_id` y `bot_difficulty`.
- `results` solo tiene filas cuando la partida terminó: `player_id`, `nickname`, `avatar`, `score`, `position`, `outcome` (`win` | `draw` | `loss`), `is_you`, `details`. En liga intermedia, `room.status = finished` con los resultados del juego actual y `mode.next_game` disponible para avanzar.
- `custom_questions` solo aparece con datos en `trivia-familiar`; `correct_index` solo se incluye si el espectador es el anfitrión.
- `session.state` está **saneado para el espectador**: nunca contiene elecciones ajenas ocultas, respuestas correctas durante la pregunta, ni iconos de cartas boca abajo.

Errores: `401 GUEST_REQUIRED`, `403 NOT_IN_ROOM`, `403 KICKED`, `404 ROOM_NOT_FOUND`, `410 ROOM_CLOSED`.

### Acciones del anfitrión y de sala
Todas las siguientes devuelven el **snapshot actualizado** en `data`, salvo `close` y `leave`.

| Endpoint | Body | Notas |
|---|---|---|
| `POST /kick` | `{ "player_id": 15 }` | Solo anfitrión; estado `lobby` o `finished`; no a sí mismo |
| `POST /start` | — | Solo anfitrión; `lobby`; valida jugadores y requisitos del modo activo |
| `POST /rematch` | — | Solo anfitrión; `finished`; jugadores activos suficientes; en torneo crea un torneo nuevo y en liga final inicia una liga nueva |
| `POST /restart` | — | Solo anfitrión; `playing`; misma cantidad de jugadores; `409 ACTION_NOT_ALLOWED` en torneo o liga. En Bingo regenera cartones y conserva las modalidades configuradas |
| `POST /lobby` | — | Solo anfitrión; `playing` o `finished`; cancela sesión activa, restablece modo `individual` y limpia equipos |
| `POST /mode` | `{ "mode": "individual"\|"teams"\|"tournament"\|"league", "playlist": ["ahorcado","charadas"]? }` | Solo anfitrión; `lobby`; el modo debe estar en `mode.supported_modes`; `league` exige playlist de 2–4 juegos compatibles con el juego base primero |
| `POST /team` | `{ "player_id": 15, "team": 1\|2 }` | Solo anfitrión; `lobby`; modo `teams`; jugador activo de la sala |
| `POST /settings` | `{ "category": "animales"\|"trabajos"\|"anime"\|"personas" }`, `{ "bingo_modalities": ["linea", "x", "l", "t", "esquinas", "carton_lleno"] }`, `{ "bingo_highlight_called": true\|false }` o `{ "minesweeper_difficulty": "easy"\|"normal"\|"hard" }` | Solo anfitrión. `category` solo en `quien-soy` y en `lobby`. En `bingo-familiar`, `bingo_modalities` solo en `lobby` (lista no vacía); `bingo_highlight_called` puede cambiarse en `lobby` o durante la partida (`playing`), no en `finished`. La dificultad de Buscaminas solo se cambia en lobby y fija el campo de toda la partida |
| `POST /league/next` | — | Solo anfitrión; modo `league`; sala `finished` con `mode.next_game`; valida jugadores del siguiente juego |
| `POST /bot` | `{ "enabled": true\|false, "difficulty"?: "easy"\|"normal"\|"hard" }` | Solo anfitrión; `lobby`; juego con `supports_bot`; solo modo `individual`; agrega o quita al jugador IA y permite cambiar su dificultad sin duplicarla (`enabled: true` + `difficulty`). Al quitarla se limpia `bot_difficulty` |
| `POST /game` | `{ "game_slug": "memoria" }` | Solo anfitrión; sala `lobby` o `finished`; valida mínimo/máximo de jugadores activos y compatibilidad con la IA; conserva jugadores y devuelve la sala a `lobby` con modo `individual` |
| `POST /close` | — | Solo anfitrión; devuelve `{ "closed": true }` |
| `POST /leave` | — | Devuelve `{ "left": true, "closed": boolean }`; si es anfitrión, cierra la sala |
| `POST /questions` | `{ "prompt": "...", "options": ["A","B","C"], "correct_index": 0 }` | Solo anfitrión; trivia; `lobby`; 2–4 opciones únicas; máx. 10 |
| `DELETE /questions/{id}` | — | Solo anfitrión; trivia; `lobby` |
| `POST /reactions` | `{ "kind": "emoji" \| "quick", "content": "🎉" }` | Devuelve `{ reaction, last_reaction_id }` |

Reacciones permitidas:
- `emoji`: `😂 😍 🔥 👏 😱 🎉 🤔 ❤️`
- `quick`: `¡Vamos!`, `¡Buena jugada!`, `¡Qué risa!`, `Ay, no...`, `¡Suerte!`, `¡Gané!`, `Gracias`, `Wow`

Límite de reacciones: una cada 700 ms por jugador (`429 SLOW_DOWN`).

### POST `/rooms/{code}/game/action`

```json
{
  "client_move_id": "m_9f2c4a7b8e1d4c3f9a0b1c2d3e4f5a6b",
  "type": "move",
  "payload": { "index": 4 }
}
```

- `client_move_id`: 8–64 caracteres `[A-Za-z0-9_-]`. Si ya se procesó en cualquier sesión de la sala (incluida una revancha, reinicio o el siguiente juego de una liga), la API responde `ok` con el snapshot actual sin volver a aplicar la acción (idempotencia).
- **Jugador IA**: si la sala tiene `bot_player_id` y el motor soporta IA, tras procesar una acción humana (y en cada `GET /state`) el servidor ejecuta automáticamente las acciones del bot (`botAction` con la dificultad de `settings.bot_difficulty`) y las persiste como jugadas `bot_<tipo>`. Si el bot conserva el turno, encadena varias acciones en la misma petición (aciertos de Ahorcado, parejas de Memoria, capturas múltiples de Damas, pregunta + decisión de Adivina quién). El cliente no envía acciones por la IA.
- `type` y `payload` según el juego:

| Juego | `type` | `payload` | Errores de regla típicos (`409 INVALID_MOVE` / `422`) |
|---|---|---|---|
| Tres en raya | `move` | `{ "index": 0..8 }` | No es tu turno, casilla ocupada, partida terminada |
| Cuatro en línea | `move` | `{ "column": 0..6 }` | No es tu turno, columna llena, partida terminada |
| Piedra, papel o tijera | `choose` | `{ "choice": "piedra"\|"papel"\|"tijera" }` | Ya elegiste, fase incorrecta, tiempo agotado |
| Trivia familiar | `answer` | `{ "choice": 0..3 }` | Ya respondiste, pregunta cerrada, tiempo agotado |
| Memoria | `flip` | `{ "index": 0..15 }` | No es tu turno, carta ya volteada/emparejada, fase `resolve`. La IA revela una carta por sondeo, con una pausa antes de la segunda para que los clientes vean el giro en el tablero |
| Damas | `move` | `{ "from": 0..63, "to": 0..63 }` (índice = fila×8 + columna) | Fuera de turno, movimiento ilegal, captura obligatoria, cadena pendiente con otra ficha. Las reinas se deslizan y capturan a distancia |
| Ajedrez | `move` | `{ "from": 0..63, "to": 0..63, "promotion"?: "Q"\|"R"\|"B"\|"N" }` | Fuera de turno, movimiento ilegal o que deja al rey en jaque; omitir `promotion` elige reina |
| Buscaminas | `reveal` | `{ "index": 0..80 }` | Casilla ya revelada/marcada, jugador eliminado, partida finalizada |
| Buscaminas | `flag` | `{ "index": 0..80 }` | Alterna bandera; no permite marcar casillas reveladas ni usar más de diez banderas |
| Adivina quién | `ask` | `{ "text": "¿Tiene gafas?", "bank_id"?: "gafas" }` (3–160 caracteres; `bank_id` opcional si se elige una sugerencia) | Fuera de turno, fase incorrecta, texto inválido, `bank_id` inexistente |
| Adivina quién | `answer` | `{ "answer": true\|false }` | Solo el rival que no preguntó, en fase `answering`; respuesta booleana obligatoria |
| Adivina quién | `set_eliminated` | `{ "ids": [1,2,3] }` (ids 1–24 de personajes) | Personaje inválido; descarte manual privado, permitido en cualquier momento mientras la partida siga |
| Adivina quién | `guess` | `{ "character_id": 1..24 }` | Fuera de turno, personaje inexistente; fallar cede el turno |
| Adivina quién | `pass` | `{}` | En fase `asking` o `deciding`; no se puede pasar esperando respuesta |
| Dibuja y adivina | `choose_word` | `{ "word_index": 0..2 }` | Solo el dibujante, solo en fase `choosing` |
| Dibuja y adivina | `stroke` | `{ "color": "#FF6B5E", "size": 8\|16\|28, "points": [[x,y], …] }` (`x`,`y` 0–1000, máx. 250 puntos; paleta y grosores permitidos) | Solo el dibujante en `drawing`; color/grosor/trazo inválido; lienzo lleno (240 trazos) |
| Dibuja y adivina | `undo` | `{}` | Solo el dibujante en `drawing` |
| Dibuja y adivina | `guess` | `{ "text": "palabra o frase" }` | Solo adivinadores en `drawing`; el dibujante no puede adivinar; intento fallido devuelve el estado sin cambiar de fase |
| Palabras encadenadas | `word` | `{ "word": "agua" }` | Fuera de turno, sin vidas, tiempo agotado, letra inicial incorrecta, palabra fuera del diccionario, palabra repetida |
| Ahorcado | `guess_letter` | `{ "letter": "a" }` (`a-z` o `ñ`) | Fuera de turno, letra repetida, letra inválida, partida terminada |
| Charadas | `choose_word` | `{ "word_index": 0..2 }` | Solo quien actúa en `choosing`; índice inválido |
| Charadas | `guess` | `{ "text": "nadar" }` | Solo adivinadores en `acting`; quien actúa no puede adivinar |
| Charadas | `skip` | `{}` | Solo quien actúa en `acting`; pasa a `reveal` sin puntos |
| Teléfono descompuesto | `submit_phrase` | `{ "text": "frase de 3 a 100 caracteres" }` | Solo el actor actual en paso `phrase`; texto fuera de rango |
| Teléfono descompuesto | `submit_drawing` | `{ "strokes": [{ "color": "#FF6B5E", "size": 8\|16\|28, "points": [[x,y], …] }] }` (1–80 trazos, ≤120 puntos por trazo, paleta permitida) | Solo el actor actual en paso `drawing`; color/grosor/trazo inválido |
| ¿Quién soy? | `ask` | `{ "text": "¿Soy un animal que vuela?" }` (3–160 caracteres) | Máximo una pregunta pendiente por jugador; jugador ya resuelto; texto inválido |
| ¿Quién soy? | `answer` | `{ "question_id": "m1", "answer": true\|false }` | Cualquier jugador distinto de quien preguntó; la pregunta debe existir, estar pendiente y ser de alguien activo |
| ¿Quién soy? | `set_eliminated` | `{ "ids": [1,2,3] }` (ids válidos de la categoría) | Descarte manual privado de candidatos |
| ¿Quién soy? | `guess` | `{ "character_id": 1..35 según categoría }` | Bloqueo de 6 s tras fallar, jugador ya resuelto, personaje inválido |
| Bingo familiar | `draw` | `{}` | Solo anfitrión; fase `playing`; `409 GAME_PAUSED` en pausa; `409 ALL_NUMBERS_DRAWN` al agotar 1–75 |
| Bingo familiar | `auto` | `{ "enabled": true\|false }` | Solo anfitrión; activa/desactiva sorteo automático cada 4 s (el polling avanza `next_draw_at`) |
| Bingo familiar | `pause` | `{ "paused": true\|false }` | Solo anfitrión; detiene o reanuda sorteo manual y automático |
| Bingo familiar | `mark` | `{ "index": 0..24 }` | Alterna marca; `409 INVALID_MOVE` si el número no salió, la casilla es libre o la ronda terminó |
| Bingo familiar | `bingo` | `{}` | Valida el patrón de la modalidad contra los números cantados; `409 INVALID_BINGO` si falta; cierra la ronda o la partida |
| Bingo familiar | `next_round` | `{}` | Solo anfitrión en fase `round_finished`; reinicia números y marcas y conserva cartones y puntajes |
| Bingo familiar | `finish` | `{}` | Solo anfitrión; finaliza la partida y genera resultados con las rondas ganadas |

Notas de estado para Bingo familiar:

- `sanitizeState` entrega `phase` (`playing` | `round_finished` | `finished`), `player_ids`, `host_player_id`, `modalities`, `current_modality`, `round_index`, `round_number`, `total_rounds`, `drawn`, `last_number`, `last_drawn_at`, `paused`, `auto_draw`, `draw_interval_ms`, `next_draw_at`, `scores`, `round_winners`, `rounds_history`, `your_card` (25 casillas, centro `null` = LIBRE), `your_marks`, `forfeited_by` y `modality_catalog`. No existe `cards` en la respuesta saneada.
- Los cartones se generan en el servidor por columnas B/I/N/G/O (rangos 1-15, 16-30, 31-45, 46-60, 61-75), con 24 números únicos cada uno y sin cartones repetidos en la misma partida.
- Cada patrón seleccionado es una ronda en orden canónico (`linea`, `x`, `l`, `t`, `esquinas`, `carton_lleno`). «Línea» es una sola modalidad: cualquier fila, columna o diagonal gana esa ronda. «Cuatro esquinas» (4 casillas) también gana como patrón independiente; no equivale a X ni a cartón lleno. Se aceptan los IDs antiguos `linea_horizontal`, `linea_vertical` y `diagonal` y se normalizan a `linea`. El cartón se conserva toda la partida; los números y marcas se reinician al avanzar de ronda.
- `settings.bingo_highlight_called` es solo una ayuda visual (no cambia reglas ni validaciones). Desactivada por defecto: el tablero 1–75 no distingue números cantados y el cartón no señala qué casillas están disponibles; el cliente igualmente valida en servidor cada marca. El anfitrión puede activarla desde el lobby o con el botón «Ayuda» durante la partida; el cambio se refleja en todos los jugadores en el siguiente sondeo. El Modo TV no se ve afectado y siempre muestra el tablero completo.

Notas de estado para los juegos nuevos:

- **Ahorcado**: `sanitizeState` entrega `category`, `pattern`, `length`, `guessed_letters`, `wrong_letters`, `mistakes`, `max_mistakes`, `turn_player_id`, `last_action` y `word: null` hasta `finished`. Al completar o agotar 6 fallos, `results` ordena por puntaje.
- **Charadas**: `sanitizeState` entrega `phase`, `round`, `total_rounds`, `actor_player_id`, `is_actor`, plazos, `guessed_player_id`, `round_reason`, `word_pattern`, `word_count`; `word` y `word_options` solo se muestran a quien actúa (y la palabra se revela a todos en `reveal`/`finished`).
- **Teléfono descompuesto**: `sanitizeState` entrega `total_steps`, `step_index`, `current_type`, `current_player_id`, `is_current_actor`, `palette`, `brush_sizes`, `max_strokes`, `max_text_length`; `previous_entry` solo al actor actual y `entries[]` completo únicamente en `finished`.
- **¿Quién soy?**: `sanitizeState` entrega `category`, `category_label`, `characters`, `questions` (más de 30 ideas por categoría), `scores`, `solved`, `solved_order`, `deadline_at`, `duration_ms`, `others_secrets`, `eliminated` (solo los descartes del espectador), `chat` (preguntas, respuestas y acusaciones públicas), `your_solved`, `your_score`, `your_character_id` (solo si está resuelto) y `your_guess_blocked_until`. Ya no existe filtrado automático (`candidates`/`history`): las preguntas se responden manualmente entre jugadores y cada uno descarta sus candidatos.

- **Damas**: `sanitizeState` incluye `legal_moves` (`from`, `to`, `captured`, `promotes`, `capture`). Las reinas recorren diagonales abiertas y pueden capturar una pieza a distancia, aterrizando en cualquier casilla vacía posterior. El estado incluye `forced_piece_index` cuando hay una cadena de capturas pendiente y `last_move`.
- **Ajedrez**: `sanitizeState` incluye `legal_moves`, `in_check`, derechos de enroque, objetivo al paso, reloj de 50 jugadas y última jugada. El motor valida jaque, mate, ahogado, enroque, captura al paso, promoción, repetición y material insuficiente.
- **Buscaminas**: 1–8 jugadores, incluyendo partidas de una sola persona. La dificultad se guarda en `rooms.settings.minesweeper_difficulty` (`easy|normal|hard`; por defecto `easy`) y determina tablero/minas: 9×9/10, 16×16/40 o 30×16/99. En competitivo, cada jugador solo recibe sus propias casillas reveladas, banderas, pistas numéricas y contadores de progreso; las posiciones de las minas se ocultan hasta que termina la partida. En solitario, despejar gana y pisar una mina termina con derrota, no empate.
- **Juegos instantáneos (Carrera Nube, Circuito Neón 3D, Veintiuno Familiar, Memoria Galáctica, Diana Cósmica 3D y Saltarín Estelar)**: `play_mode: instant`; no tienen motor en `GameRegistry`. `POST /rooms` y `POST /rooms/{code}/game` los rechazan con `422 GAME_NOT_ROOM`. Se juegan en la ruta React `/jugar/{slug}` sin autenticación de sala; la API solo aporta la fila del catálogo. La pausa, el resultado y las mejores marcas (máximo 8 por juego) viven en `localStorage` del dispositivo, asociados al perfil local; cuando la partida se abre desde un reto (`/jugar/{slug}?reto=CODIGO`), la mejor marca se envía también al reto mediante `POST /challenges/{code}/scores`. Carrera Nube, Memoria Galáctica y Saltarín Estelar usan Phaser 4 (comparten su chunk diferido); Circuito Neón 3D y Diana Cósmica 3D usan Three.js 0.188 y Rapier 0.21 (`@dimforge/rapier3d-compat`) en un chunk compartido; Veintiuno Familiar es React/CSS sin motor externo. La pantalla completa usa la Fullscreen API sobre el escenario con fallback CSS para iOS/Safari.
- **Memoria**: el estado público contiene `cards[]`, `flipped`, `phase`, `turn_player_id`, `scores` y `last_match`, pero no incluye un historial textual redundante. Para que la IA se vea jugar, `GameService` persiste una sola carta por petición y `MemoryEngine` retrasa su siguiente volteo 900 ms; el sondeo siguiente muestra la carta boca arriba o resuelve la pareja. El cliente resalta las cartas volteadas por IA en el tablero.
- **Adivina quién**: el estado saneado incluye `characters` (24), `questions` (33 ideas), `pending_question` (`id`, `asker_id`, `text`, `asked_at`), `answerer_player_id`, `your_secret_id`, `eliminated` (solo los descartes manuales del espectador), `history` (preguntas respondidas, acusaciones y pases) y `phase` (`asking`, `answering`, `deciding`, `finished`). Las preguntas libres las responde el rival humano; la IA responde si juega sola. `opponent_secret_id` solo aparece al terminar.
- **Resultados en el cliente**: para Tres en raya, Cuatro en línea, Damas, Memoria, Adivina quién y Palabras encadenadas, el panel de resultados incluye un resumen visual de la jugada final (tablero, línea ganadora, parejas descubiertas, personajes o cadena) usando el estado final ya disponible en el snapshot.
- **Dibuja y adivina**: durante `drawing`, el adivinador recibe `word: null` y `word_pattern` con guiones; el dibujante recibe `word`, `is_drawer: true` y `word_options` en `choosing`. `strokes` es público. En `reveal` se publica `word`, `guessed_player_id` y `scores`.
- **Palabras encadenadas**: incluye `dictionary` (438 palabras), `chain` (palabras jugadas con autor y puntos), `lives`, `required_letter`, `last_word` y `turn_player_id`.

Respuesta (`data`): snapshot actualizado. La acción puede finalizar la partida; en ese caso `room.status = "finished"`, `session.status = "finished"` y `results` viene poblado.

### Retos asíncronos (`/challenges`)

Los retos permiten competir por la mejor marca en cualquiera de los 6 juegos instantáneos sin sala en tiempo real ni WebSockets. Reutilizan `rooms` (`mode = 'challenge'`), `room_players`, `game_sessions` (una sesión compartida) y `game_results` (una fila por participante, mejor marca); no crean tablas nuevas.

- `POST /challenges` body `{ "game_slug": "saltarin-estelar", "nickname": "Mamá", "avatar": "zorro" }`. Solo acepta juegos disponibles con `play_mode: instant`; un juego de sala responde `422 GAME_NOT_INSTANT`. Devuelve `{ code, token, snapshot }`. Límite: 30/hora por IP (bucket `create_challenge`, usa `rate_limits.create_room_per_hour`).
- `POST /challenges/{code}/join` body `{ "nickname": "...", "avatar": "..." }`. Máximo 8 participantes activos; apodo único en el reto; reconectar con el mismo token actualiza apodo/avatar sin duplicar. Límite: misma ventana que unirse a sala (bucket `join_challenge`).
- `GET /challenges/{code}` devuelve `server_time`, `challenge` (`code`, `status: open|closed`, `created_at`, `expires_at`, `max_players: 8`, `players_count`, `game`, `host`), `participants[]` (`nickname`, `avatar`, `is_host`, `is_you`, `score`, `details`, `position`, `submitted_at`) y `viewer` (`player_id`, `nickname`, `avatar`, `is_host`, `has_result`) o `null`. Los participantes con marca se ordenan por `score` descendente; los empates comparten posición; los que aún no han jugado van al final con `score: null` y `position: null`.
- `POST /challenges/{code}/scores` requiere `X-Guest-Token` de un participante activo y body `{ "score": 123, "details": { "Altura": "31 m", "Estrellas": 3 } }`. `score` es entero entre 0 y 10.000.000; `details` admite hasta 6 claves escalares (texto máx. 60, claves máx. 24) y el resto se descarta. Si la marca es mayor que la anterior del mismo participante se reemplaza; si es menor o igual no cambia (`improved: false`). Devuelve `{ improved, snapshot }`.
- `POST /challenges/{code}/close` (solo anfitrión) marca el reto como `closed`, finaliza la sesión y conserva la clasificación visible 15 minutos; después expira. Tras cerrar, unirse o enviar marcas responde `410 CHALLENGE_CLOSED`. Un reto abierto expira a los 7 días desde su última actividad.
- Errores propios: `404 CHALLENGE_NOT_FOUND`, `410 CHALLENGE_CLOSED`, `403 NOT_IN_CHALLENGE`, `403 FORBIDDEN` (cierre por quien no es anfitrión), `409 CHALLENGE_FULL`, `409 NICKNAME_TAKEN`, `422 GAME_NOT_INSTANT`.
- Las rutas normales de `/rooms` no exponen ni modifican retos (`r.mode <> 'challenge'`) y `POST /rooms` sigue rechazando juegos instantáneos con `422 GAME_NOT_ROOM`.
- El cliente React usa `/reto/{code}` y envía la marca automáticamente al terminar un juego abierto con `?reto=CODIGO`; las marcas locales del dispositivo se conservan aparte. Las marcas provienen del cliente y no tienen verificación anti-trampas: el reto es recreativo y familiar.

### Códigos de error frecuentes

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `INVALID_JSON` | Cuerpo mal formado |
| 401 | `GUEST_REQUIRED` | Falta token o no existe |
| 403 | `FORBIDDEN` | Acción exclusiva del anfitrión (sala o cierre de reto) |
| 403 | `NOT_IN_ROOM` | El invitado no pertenece o salió de la sala |
| 403 | `NOT_IN_CHALLENGE` | El invitado no participa en el reto |
| 403 | `KICKED` | El invitado fue expulsado |
| 404 | `ROOM_NOT_FOUND`, `CHALLENGE_NOT_FOUND`, `PLAYER_NOT_FOUND`, `QUESTION_NOT_FOUND`, `NOT_FOUND` | Recurso inexistente |
| 405 | `METHOD_NOT_ALLOWED` | Ruta existe con otro método |
| 409 | `INVALID_MOVE`, `INVALID_BINGO`, `GAME_PAUSED`, `ALL_NUMBERS_DRAWN`, `NO_ACTIVE_GAME`, `NOT_ENOUGH_PLAYERS`, `TOO_MANY_PLAYERS`, `ACTION_NOT_ALLOWED`, `INVALID_MODE_CONFIG`, `ROOM_FULL`, `ROOM_IN_PROGRESS`, `CHALLENGE_FULL`, `NICKNAME_TAKEN`, `QUESTION_LIMIT` | Conflictos de estado/reglas (incluye Bingo: BINGO incompleto, partida en pausa o bombo agotado; reto lleno o apodo repetido) |
| 410 | `ROOM_CLOSED`, `CHALLENGE_CLOSED` | Sala o reto cerrado o expirado |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo > 64 KB |
| 422 | `VALIDATION_ERROR`, `UNKNOWN_ACTION`, `GAME_UNAVAILABLE`, `GAME_NOT_FOUND`, `GAME_NOT_ROOM`, `GAME_NOT_INSTANT`, `MODE_NOT_SUPPORTED`, `BOT_NOT_SUPPORTED` | Datos inválidos (incluida dificultad de IA no válida), modo no compatible, juego sin IA, juego no disponible, juego instantáneo que no admite sala o juego de sala que no crea reto |
| 429 | `RATE_LIMITED`, `SLOW_DOWN` | Demasiadas peticiones |
| 500 | `SERVER_ERROR` | Error interno (se registra en el log; mensaje genérico en producción) |

### Límites de frecuencia
- Crear sala o reto: 30/hora por IP (hash de IP + secreto). Configurable en `rate_limits.create_room_per_hour`.
- Unirse a sala o reto: 120 cada 10 minutos por IP. Configurable en `rate_limits.join_per_10_minutes`.
- Reacciones: 700 ms entre envíos por jugador.
- Tamaño máximo de cuerpo: 64 KB.
