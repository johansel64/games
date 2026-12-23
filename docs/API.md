# API REST de Game Hub

Base local: `http://127.0.0.1:8000/api` · En producción: `https://TU-DOMINIO/api`

- Formato: JSON UTF-8.
- Autenticación de invitados: header `X-Guest-Token: <token de 64 hex>`.
- El token se obtiene en `POST /api/rooms` o `POST /api/rooms/{code}/join` (campo `token` de la respuesta; puede ser `null` si ya existía una identidad válida en el navegador).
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
| POST | `/rooms` | Opcional | Crea una sala y devuelve token si el invitado es nuevo |
| GET | `/rooms/{code}/preview` | No | Información pública de una sala para la pantalla de invitación |
| POST | `/rooms/{code}/join` | Opcional | Une (o reconecta) a un invitado a una sala |
| GET | `/rooms/{code}/state` | Sí | Snapshot completo del estado de la sala |
| POST | `/rooms/{code}/kick` | Sí (anfitrión) | Expulsa a un jugador en lobby o al finalizar |
| POST | `/rooms/{code}/start` | Sí (anfitrión) | Inicia la partida desde el lobby |
| POST | `/rooms/{code}/rematch` | Sí (anfitrión) | Nueva partida tras finalizar |
| POST | `/rooms/{code}/restart` | Sí (anfitrión) | Reinicia la partida en curso |
| POST | `/rooms/{code}/lobby` | Sí (anfitrión) | Vuelve a la sala de espera |
| POST | `/rooms/{code}/close` | Sí (anfitrión) | Cierra la sala para todos |
| POST | `/rooms/{code}/leave` | Sí | Sale de la sala (el anfitrión la cierra) |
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
`data.games[]`: `id`, `slug`, `name`, `description`, `category`, `min_players`, `max_players`, `status` (`available` | `coming_soon`), `icon`, `theme`, `sort_order`.

Juegos disponibles: `tres-en-raya`, `cuatro-en-linea`, `memoria`, `piedra-papel-tijera`, `trivia-familiar`, `dibuja-y-adivina`, `adivina-quien`, `damas`, `palabras`. Los 9 están en estado `available` (no hay juegos `coming_soon`). **Bingo no existe en el catálogo** por la política de Hostinger.

### POST `/rooms`
Crea una sala con el anfitrión como primer jugador.

```json
{ "game_slug": "tres-en-raya", "nickname": "Mamá", "avatar": "zorro" }
```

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
Respuesta (`data`): `code`, `status` (`lobby` | `playing` | `finished`), `game`, `host` (`nickname`, `avatar`), `players_count`, `max_players`.

Errores: `404 ROOM_NOT_FOUND`, `410 ROOM_CLOSED`.

### POST `/rooms/{code}/join`
```json
{ "nickname": "Luis", "avatar": "panda" }
```

- Si el token corresponde a un miembro activo, lo reconecta/actualiza (permitido también en partida en curso).
- Si es un invitado nuevo o que salió, solo puede entrar si la sala está en `lobby`; hay cupo y el apodo no está ocupado.
- Si el invitado fue expulsado: `403 KICKED`.
- Partida iniciada/terminada para alguien que no estaba: `409 ROOM_IN_PROGRESS`.
- Sala llena: `409 ROOM_FULL`. Apodo duplicado: `409 NICKNAME_TAKEN`.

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
    { "id": 12, "nickname": "Mamá", "avatar": "zorro", "role": "host", "is_host": true, "is_you": true, "online": true, "joined_at": "..." }
  ],
  "viewer": { "player_id": 12, "is_host": true },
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

- `results` solo tiene filas cuando la partida terminó: `player_id`, `nickname`, `avatar`, `score`, `position`, `outcome` (`win` | `draw` | `loss`), `is_you`, `details`.
- `custom_questions` solo aparece con datos en `trivia-familiar`; `correct_index` solo se incluye si el espectador es el anfitrión.
- `session.state` está **saneado para el espectador**: nunca contiene elecciones ajenas ocultas, respuestas correctas durante la pregunta, ni iconos de cartas boca abajo.

Errores: `401 GUEST_REQUIRED`, `403 NOT_IN_ROOM`, `403 KICKED`, `404 ROOM_NOT_FOUND`, `410 ROOM_CLOSED`.

### Acciones del anfitrión y de sala
Todas las siguientes devuelven el **snapshot actualizado** en `data`, salvo `close` y `leave`.

| Endpoint | Body | Notas |
|---|---|---|
| `POST /kick` | `{ "player_id": 15 }` | Solo anfitrión; estado `lobby` o `finished`; no a sí mismo |
| `POST /start` | — | Solo anfitrión; `lobby`; mínimo de jugadores del juego |
| `POST /rematch` | — | Solo anfitrión; `finished`; jugadores activos suficientes |
| `POST /restart` | — | Solo anfitrión; `playing`; misma cantidad de jugadores |
| `POST /lobby` | — | Solo anfitrión; `playing` o `finished`; cancela sesión activa |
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

- `client_move_id`: 8–64 caracteres `[A-Za-z0-9_-]`. Si ya se procesó en la sesión actual (o en la última sesión finalizada), la API responde `ok` con el snapshot actual sin volver a aplicar la acción (idempotencia).
- `type` y `payload` según el juego:

| Juego | `type` | `payload` | Errores de regla típicos (`409 INVALID_MOVE` / `422`) |
|---|---|---|---|
| Tres en raya | `move` | `{ "index": 0..8 }` | No es tu turno, casilla ocupada, partida terminada |
| Cuatro en línea | `move` | `{ "column": 0..6 }` | No es tu turno, columna llena, partida terminada |
| Piedra, papel o tijera | `choose` | `{ "choice": "piedra"\|"papel"\|"tijera" }` | Ya elegiste, fase incorrecta, tiempo agotado |
| Trivia familiar | `answer` | `{ "choice": 0..3 }` | Ya respondiste, pregunta cerrada, tiempo agotado |
| Memoria | `flip` | `{ "index": 0..15 }` | No es tu turno, carta ya volteada/emparejada, fase `resolve` |
| Damas | `move` | `{ "from": 0..63, "to": 0..63 }` (índice = fila×8 + columna) | Fuera de turno, movimiento ilegal, captura obligatoria, cadena pendiente con otra ficha |
| Adivina quién | `ask` | `{ "question_id": "piel_verde" … }` | Fuera de turno, pregunta repetida, fase incorrecta |
| Adivina quién | `set_eliminated` | `{ "ids": [1,2,3] }` (0–24 ids de personajes) | Personaje inválido; permitido en cualquier turno mientras la partida siga |
| Adivina quién | `guess` | `{ "character_id": 1..24 }` | Fuera de turno, personaje inexistente; fallar cede el turno |
| Adivina quién | `pass` | `{}` | Fuera de turno o partida terminada |
| Dibuja y adivina | `choose_word` | `{ "word_index": 0..2 }` | Solo el dibujante, solo en fase `choosing` |
| Dibuja y adivina | `stroke` | `{ "color": "#FF6B5E", "size": 8\|16\|28, "points": [[x,y], …] }` (`x`,`y` 0–1000, máx. 250 puntos; paleta y grosores permitidos) | Solo el dibujante en `drawing`; color/grosor/trazo inválido; lienzo lleno (240 trazos) |
| Dibuja y adivina | `undo` | `{}` | Solo el dibujante en `drawing` |
| Dibuja y adivina | `guess` | `{ "text": "palabra o frase" }` | Solo adivinadores en `drawing`; el dibujante no puede adivinar; intento fallido devuelve el estado sin cambiar de fase |
| Palabras encadenadas | `word` | `{ "word": "agua" }` | Fuera de turno, sin vidas, tiempo agotado, letra inicial incorrecta, palabra fuera del diccionario, palabra repetida |

Notas de estado para los juegos nuevos:

- **Damas**: `sanitizeState` incluye `legal_moves` (`from`, `to`, `captured`, `promotes`, `capture`). El estado incluye `forced_piece_index` cuando hay una cadena de capturas pendiente y `last_move`.
- **Adivina quién**: el estado saneado incluye `characters` (24), `questions` (16), `your_secret_id`, `eliminated` (solo los descartes del espectador), `history` (preguntas y acusaciones públicas) y `phase` (`asking`, `deciding`, `finished`). `opponent_secret_id` solo aparece al terminar.
- **Dibuja y adivina**: durante `drawing`, el adivinador recibe `word: null` y `word_pattern` con guiones; el dibujante recibe `word`, `is_drawer: true` y `word_options` en `choosing`. `strokes` es público. En `reveal` se publica `word`, `guessed_player_id` y `scores`.
- **Palabras encadenadas**: incluye `dictionary` (438 palabras), `chain` (palabras jugadas con autor y puntos), `lives`, `required_letter`, `last_word` y `turn_player_id`.

Respuesta (`data`): snapshot actualizado. La acción puede finalizar la partida; en ese caso `room.status = "finished"`, `session.status = "finished"` y `results` viene poblado.

### Códigos de error frecuentes

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `INVALID_JSON` | Cuerpo mal formado |
| 401 | `GUEST_REQUIRED` | Falta token o no existe |
| 403 | `FORBIDDEN` | Acción exclusiva del anfitrión |
| 403 | `NOT_IN_ROOM` | El invitado no pertenece o salió de la sala |
| 403 | `KICKED` | El invitado fue expulsado |
| 404 | `ROOM_NOT_FOUND`, `PLAYER_NOT_FOUND`, `QUESTION_NOT_FOUND`, `NOT_FOUND` | Recurso inexistente |
| 405 | `METHOD_NOT_ALLOWED` | Ruta existe con otro método |
| 409 | `INVALID_MOVE`, `NO_ACTIVE_GAME`, `NOT_ENOUGH_PLAYERS`, `TOO_MANY_PLAYERS`, `ACTION_NOT_ALLOWED`, `ROOM_FULL`, `ROOM_IN_PROGRESS`, `NICKNAME_TAKEN`, `QUESTION_LIMIT` | Conflictos de estado/reglas |
| 410 | `ROOM_CLOSED` | Sala cerrada o expirada |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo > 64 KB |
| 422 | `VALIDATION_ERROR`, `UNKNOWN_ACTION`, `GAME_UNAVAILABLE`, `GAME_NOT_FOUND` | Datos inválidos o juego no disponible |
| 429 | `RATE_LIMITED`, `SLOW_DOWN` | Demasiadas peticiones |
| 500 | `SERVER_ERROR` | Error interno (se registra en el log; mensaje genérico en producción) |

### Límites de frecuencia
- Crear sala: 30/hora por IP (hash de IP + secreto). Configurable en `rate_limits.create_room_per_hour`.
- Unirse: 120 cada 10 minutos por IP. Configurable en `rate_limits.join_per_10_minutes`.
- Reacciones: 700 ms entre envíos por jugador.
- Tamaño máximo de cuerpo: 64 KB.
