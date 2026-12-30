# Despliegue en Hostinger Unlimited

Game Hub está publicado como **sitio estático + API PHP + MySQL** en un subdominio gratuito de Hostinger. No necesita Node, Bun, Composer, WebSockets, Redis ni servicios de pago en el servidor.

## Estado actual publicado

| Dato | Valor |
|---|---|
| URL pública | **https://cuddly-ghostwhite-deer-47.hostingersite.com** |
| Repositorio | `johansel64/games` (GitHub) |
| Rama de código fuente | `main` |
| Rama desplegada en Hostinger | `production` (build en la raíz: `index.html`, `assets/`, `api/`, `.htaccess`) |
| Hosting | Hostinger Unlimited · orden `1010486187` · cuenta `u690046906` |
| Base de datos | `u690046906_gamehub` (asignada al sitio) |
| Configuración | `/home/u690046906/domains/cuddly-ghostwhite-deer-47.hostingersite.com/gamehub-config.php` (fuera de `public_html`, no versionada) |
| SSL / HTTPS | Activo, con redirección HTTPS |
| Auto-deploy | Activado en Hostinger para `johansel64/games`, rama `production` (último despliegue verificado: 2026-12-29, fuente `847c4f7` en `main`, build `252b36b` en `production`, bundle `index-CwgEn07j.js` + CSS `index-BLadpJec.css`; primer despliegue de estas etapas: `cb5f511` desde `92d89b5`, deploy `01a2bf05-a44c-72bc-aa92-2453e4da6be9`) |
| Etapa 19 (pulido integral de juegos) | **Publicada** el 2026-12-29 desde `main` (`847c4f7` → build `252b36b` en `production`): bundle `index-CwgEn07j.js` + CSS `index-BLadpJec.css`; sin migraciones ni cambios de esquema; incluye la corrección de Buscaminas en solitario (derrota real al pisar una mina) verificada con `e2e-minesweeper.ts` y comprobación del chunk `RoomPage` servido en producción |
| Etapas 11 a 18 (juegos instantáneos, controles/pantalla completa, retos y calidad continua) | **Publicadas** el 2026-12-28 desde `main` (reedición final `61f844f`, build `ee8264c` en `production`): bundle `index-CNlAH48S.js` + CSS `index-C7Mr6nK8.css` con corrección de foco de modales; 22 juegos disponibles (16 de sala + 6 instantáneos); 6 migraciones de catálogo aplicadas en `u690046906_gamehub`; `/api/challenges/...` y `/reto/CODIGO` verificados en producción y datos de prueba limpiados |
| Etapa 8 (rediseño + Bingo) | **Publicada** el 2026-12-27 desde la rama `redesign-ui-bingo` (commit fuente `438c378`, build `af5076c`; actualización de ayuda visual opcional: fuente `a274bea`, build `5473734` en `production`, bundle `index-B6FC5yCb.js`). Catálogo migrado a 14 juegos; revisa la sección 9 sobre la política de Bingo |
| Etapa 9 (chat interactivo, IA más asequible, Memoria y resultados) | **Publicada** el 2026-12-27 desde la rama `redesign-ui-bingo` (commit fuente `0f1ec50`, build `c3ad21e` en `production`, bundle `index-ClfGDX-t.js` y CSS `index-DMWzZkd1.css`). Sin cambios SQL ni tablas nuevas; catálogo con 14 juegos `available` (incluido Bingo, con la misma salvedad de la sección 9) |
| Revisión posterior a etapa 9 (Memoria en vivo y piezas ilustradas) | **Publicada y sincronizada** el 2026-12-27: carga local de `hostinger/public_html` (52 archivos; bundle `index-PrOpRxFB.js`, CSS `index-DmitLi5W.css`), fuente publicada en `redesign-ui-bingo` (`8f85f34`) y build de producción en `production` (`4ac826b`) mediante `bun run deploy:git`. Hostinger confirmó el auto-deploy completado. Sin cambios SQL |
| Metadatos locales | `.hostinger/site.json` |

> Hostinger guarda una copia de Git en `public_html/.git`; el `.htaccess` bloquea explícitamente el acceso a `.git` (además de la protección del propio hosting).

---

## 1. Cómo funciona el despliegue

La integración Git de Hostinger **no ejecuta build**: sirve exactamente los archivos de la rama conectada. Por eso se usan dos ramas:

- **`main`**: código fuente completo (`frontend/`, `backend/`, `docs/`, `tests/`) más `hostinger/public_html/`, que es el build de producción generado con `bun run build:deploy`.
- **`production`**: contiene **solo el contenido de `hostinger/public_html/` en la raíz** (`index.html`, `assets/`, `api/`, `favicon.svg`, `.htaccess`). Hostinger está conectado a esta rama y despliega en `public_html` en cada push.

`bun run deploy:git` (`scripts/publish.ts`) crea un commit en `production` a partir del árbol de `hostinger/public_html` del último commit de `main` y lo empuja a GitHub. El push dispara el despliegue automático de Hostinger.

La configuración con la contraseña de MySQL (`gamehub-config.php`) vive **un nivel por encima de `public_html`**. Hostinger no toca esa ubicación al desplegar, así que sobrevive a todas las actualizaciones y nunca entra en Git.

---

## 2. Flujo para publicar cambios

```bash
# 1. Desarrollar y probar en local
bun run dev
bun run check
bun run test:api          # opcional, ver docs/PRUEBAS.md
bun run test:e2e          # opcional, requiere entorno dev + Chrome

# 2. Regenerar el build y commitear en main
bun run build:deploy      # actualiza hostinger/public_html y el ZIP de respaldo (deploy/, ignorado)
git add -A
git commit -m "feat: descripción del cambio"
git push origin main

# 3. Publicar en Hostinger
bun run deploy:git
```

Después del `deploy:git`:

- El script indica el commit de `production` publicado.
- Hostinger despliega automáticamente en menos de un minuto (puede verificarse en **hPanel → tu web → Avanzado → Git → Historial de despliegues**).
- Si hay caché/CDN, purga la caché de Hostinger o usa `hosting_cache_clear`.
- Comprueba `https://cuddly-ghostwhite-deer-47.hostingersite.com/api/health`.

> **No edites `hostinger/public_html/` a mano**: se borra y regenera en cada `bun run build:deploy`. Si cambias frontend, backend o el `.htaccess`, vuelve a ejecutar el comando y commitea el resultado.

### Cambios de base de datos

> Las etapas de IA (con niveles de dificultad), cambio de juego y diseño/jugabilidad no necesitan migración: la primera reutiliza `rooms.settings` (`bot_player_id` y `bot_difficulty`) y la etapa de diseño es solo frontend (atajos, ayuda, sonidos de turno y catálogo). El catálogo marca `supports_bot` desde el código.
>
> **Etapas 11 a 18 (plataforma modular, Carrera Nube, Circuito Neón 3D, controles/pantalla completa, Veintiuno Familiar, Memoria Galáctica, Diana Cósmica 3D, Saltarín Estelar, retos familiares instantáneos y calidad continua):** **publicadas el 2026-12-28** (fuente `61f844f`, build `ee8264c` en `production`). Las migraciones `backend/database/migrations/20261230_carrera_nube.sql`, `backend/database/migrations/20261231_circuito_neon.sql`, `backend/database/migrations/20270101_veintiuno_familiar.sql`, `backend/database/migrations/20270102_memoria_galactica.sql`, `backend/database/migrations/20270103_diana_cosmica.sql` y `backend/database/migrations/20270104_saltarin_estelar.sql` ya están aplicadas en `u690046906_gamehub` (solo insertan/actualizan filas en `games`; no crean tablas); en otras instalaciones existentes hay que aplicarlas antes de desplegar. El modo `instant` se deriva del registro de motores PHP y no requiere columnas nuevas. Los chunks de Phaser 4 (compartido por Carrera Nube, Memoria Galáctica y Saltarín Estelar), de Three.js + Rapier (compartido por Circuito Neón 3D y Diana Cósmica 3D) y de los juegos React se sirven desde `assets/` como cualquier otro archivo estático de Vite; no hace falta Node, Bun, WebGL en servidor ni WASM aparte en Hostinger porque Rapier viaja inline en su chunk diferido. La Fullscreen API es del navegador y no requiere configuración del hosting.
>
> **Etapa 17 (retos familiares instantáneos):** no requiere migración ni tablas nuevas. Reutiliza `rooms` (`mode = 'challenge'`), `room_players`, `game_sessions` y `game_results` ya existentes; la ruta SPA `/reto/CODIGO` la sirve el mismo `index.html` mediante la regla catch-all de React Router. Los retos usan polling normal contra `/api/challenges/...` y no necesitan WebSockets, cron ni configuración adicional en Hostinger.

La etapa 8 (rediseño oscuro + Bingo familiar) **tampoco crea tablas nuevas**: Bingo reutiliza `game_sessions.state` (JSON), `game_moves`, `game_results` y `rooms.settings.bingo_modalities`. Solo necesita la migración de datos `backend/database/migrations/20261227_bingo_categorias.sql`, que inserta/actualiza la fila `bingo-familiar` en `games` y aplica las seis categorías nuevas al catálogo. Si la política vigente de Hostinger no permite Bingo, aplica la migración y después ejecuta `UPDATE games SET status = 'coming_soon' WHERE slug = 'bingo-familiar';` (ver sección 9); el resto del rediseño y los 13 juegos previos funcionan igual.

El despliegue Git solo reemplaza archivos. Importa los cambios SQL manualmente en `u690046906_gamehub` desde phpMyAdmin (o por SSH). `backend/database/schema.sql` es idempotente en su creación de tablas y carga inicial del catálogo (ya incluye los 22 juegos actuales y las nuevas categorías para instalaciones nuevas), pero **no añade columnas nuevas ni filas de catálogo a bases existentes**: para la etapa de modos hay que aplicar `backend/database/migrations/20261224_modes.sql` (`rooms.mode`, `rooms.mode_config`, `rooms.settings`, `room_players.team`) si aún no está; para instalaciones existentes aplica las migraciones de catálogo en orden: `20261227_bingo_categorias.sql`, `20261228_ajedrez_buscaminas.sql`, `20261229_buscaminas_solo_dificultad.sql`, `20261230_carrera_nube.sql`, `20261231_circuito_neon.sql`, `20270101_veintiuno_familiar.sql`, `20270102_memoria_galactica.sql`, `20270103_diana_cosmica.sql` y `20270104_saltarin_estelar.sql`. En una instalación nueva basta con `schema.sql`.

---

## 3. Qué contiene `hostinger/public_html/`

```text
hostinger/public_html/
├── .htaccess          Reglas de React Router, API, HTTPS, bloqueo de .git, caché y seguridad
├── index.html         SPA compilada
├── favicon.svg
├── assets/            JS, CSS y fuentes con hash
└── api/
    ├── index.php      Front controller de la API
    └── src/           Código PHP del backend (sin configuración ni credenciales)
```

`.htaccess` incluido:

- Fuerza HTTPS.
- Bloquea `^[.]git(/.*)?$`.
- Envía `^api(/.*)?$` a `api/index.php` (sin bucles si ya es `api/index.php`).
- Deja pasar archivos y carpetas existentes (`assets/`, `favicon.svg`, fuentes).
- Cualquier otra ruta carga `index.html` para que React Router maneje `/unirse/CODIGO`, `/sala/CODIGO`, `/jugar/slug`, `/reto/CODIGO` (retos instantáneos) y `/tv/CODIGO` (Modo TV de Bingo).
- Añade cabeceras de seguridad, compresión y caché para assets con hash; `index.html` se sirve con `no-cache`.
- Compatible con LiteSpeed/Apache de Hostinger.

La API envía además `Cache-Control: no-store`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` y `Permissions-Policy`.

---

## 4. Configuración de Hostinger (referencia)

### PHP y SSL
- PHP 8.1 o superior con extensiones `pdo_mysql`, `mbstring`, `json` y `openssl`.
- SSL activo y redirección HTTPS.

### Base de datos
- Base y usuario: `u690046906_gamehub`.
- Host para PHP en Hostinger: `localhost` (el `srv1280.hstgr.io` que muestra hPanel es solo para conexiones externas).
- Esquema importado: 10 tablas y 22 juegos en el catálogo publicado (incluidas las columnas de modos en `rooms` y `room_players.team`). Las etapas 9 a 18 no añaden tablas ni columnas: los retos reutilizan `rooms` (`mode = 'challenge'`), `room_players`, `game_sessions` y `game_results`.
- Se puede importar `backend/database/schema.sql` desde phpMyAdmin; en bases existentes, aplicar `backend/database/migrations/20261224_modes.sql` y `backend/database/migrations/20261227_bingo_categorias.sql` (con la salvedad de la sección 9 para Bingo).

### `gamehub-config.php`

Ubicación:

```text
/home/u690046906/domains/cuddly-ghostwhite-deer-47.hostingersite.com/gamehub-config.php
```

Contenido (sin credenciales reales en este documento):

```php
<?php
return [
    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'u690046906_gamehub',
        'user' => 'u690046906_gamehub',
        'pass' => 'CONTRASENA_GENERADA_EN_HOSTINGER',
        'charset' => 'utf8mb4',
    ],
    'app_secret' => 'CADENA_ALEATORIA_DE_64_HEX',
    'debug' => false,
    'rate_limits' => [
        'create_room_per_hour' => 30,
        'join_per_10_minutes' => 120,
    ],
];
```

- Guardar como **UTF-8 sin BOM**.
- `debug` debe ser `false` en producción.
- Nunca subir este archivo al repositorio ni dentro de `public_html`.

Orden de búsqueda de la configuración en la API:
1. Variable de entorno `GAMEHUB_CONFIG`.
2. `api/config/config.local.php` (no existe en producción).
3. `gamehub-config.php` dos niveles arriba de `api/` → carpeta del dominio.
4. `gamehub-config.php` un nivel arriba de `api/` (variante).

---

## 5. Verificación del sitio publicado

| Comprobación | Resultado esperado |
|---|---|
| `GET https://cuddly-ghostwhite-deer-47.hostingersite.com/api/health` | `200` con `{"ok":true,...,"status":"ok","database":"ok"}` |
| `GET https://.../api/games` | `200` con 22 juegos `available` y `play_mode` `room` (16) o `instant` (6) |
| `GET https://.../` | `200` con el título “Game Hub · Juegos para compartir en familia”, el rediseño oscuro y el bundle vigente (`index-CwgEn07j.js` + `index-BLadpJec.css` tras la etapa 19 y la corrección de Buscaminas) |
| `GET https://.../sala/CODIGO`, `/tv/CODIGO`, `/jugar/slug`, `/reto/CODIGO` | `200` (los sirve `index.html` para React Router) |
| `GET https://.../api/challenges/CODIGO` | `200` con el reto o `404 CHALLENGE_NOT_FOUND` si no existe (los datos de prueba se limpian tras verificar) |
| `GET https://.../api/rooms/CODIGO/tv` | `200` con datos públicos de Bingo sin token y sin cartones (404/410 si la sala no existe o está cerrada) |
| `GET https://.../gamehub-config.php` | `200` pero devuelve la SPA (`<!doctype html>`), **no** el PHP de configuración |
| `GET https://.../.git/config` | `403` |
| Pruebas E2E contra la URL pública | Crear sala, jugar, revancha, reacciones y cierre funcionando entre dispositivos |

Prueba manual recomendada:
1. Abrir la home en el celular y en la computadora.
2. Crear una sala desde el celular y compartir el enlace por WhatsApp.
3. Entrar desde otro dispositivo con el enlace y con el código manual.
4. Jugar una partida completa, pedir revancha y volver a la sala.
5. Probar los 22 juegos (16 de sala y 6 instantáneos), los modos por equipos, torneo y liga, el modo solo contra la IA con sus niveles Fácil/Normal/Difícil, el cambio de juego sin perder la sala, el modal “Cómo jugar”, el filtro “Con IA”, “Sorpréndeme” y los atajos de teclado. En los juegos instantáneos, probar controles táctiles, pantalla completa, récord local y **Crear reto familiar** (`/reto/CODIGO`).
6. Si Bingo está habilitado: crear una sala de Bingo entre dos dispositivos, configurar modalidades en el lobby, sacar números, pausar/reanudar, marcar el cartón, cantar BINGO, avanzar de ronda, abrir `/tv/CODIGO` en otra pantalla y comprobar el modo pantalla completa.

---

## 6. Respaldo manual por ZIP (alternativa)

`bun run build:deploy` también genera un respaldo local ignorado por Git:

```text
deploy/gamehub-hostinger.zip
deploy/hostinger/
├── public_html/
├── gamehub-config.example.php
├── schema.sql
└── LEEME-DESPLEGUE.txt
```

Para subida manual: subir el contenido de `deploy/hostinger/public_html/` a `public_html` (incluido `.htaccess`), colocar `gamehub-config.php` fuera de `public_html` e importar `schema.sql` en la base.

---

## 7. Copias de seguridad y rollback

- **Antes de actualizar**: exporta la base desde phpMyAdmin y guarda una copia de `gamehub-config.php`. Hostinger realiza copias de la cuenta, pero una exportación manual da control inmediato.
- **Rollback de código**: revierte el commit problemático en `main`, ejecuta `bun run deploy:git` para publicar el árbol anterior de `hostinger/public_html` o revierte el commit de `production` y haz push.
- **Rollback de datos**: restaura el volcado SQL correspondiente.
- **Caché**: si un cambio no aparece, limpia la caché de Hostinger y recarga con `Ctrl+F5`.

---

## 8. Limpieza, tareas programadas y rendimiento

- **No requiere cron.** La limpieza de salas expiradas, invitados huérfanos y ventanas de rate limit se ejecuta de forma oportunista al crear salas.
- Expiración: lobby 3 h, partida 6 h, sala cerrada visible 15 min. Una sala expirada responde `410 ROOM_CLOSED` aunque aún no se haya borrado.
- No hay WebSockets ni procesos persistentes: el sondeo AJAX llega a PHP y termina en cada petición.
- El diseño ligero (≈5–8 consultas por sondeo, 1,7 s en lobby) está pensado para uso familiar en hosting compartido. Para muchas salas concurrentes convendría migrar el transporte a WebSockets/SSE (ver `docs/ARQUITECTURA.md`).

---

## 9. Bingo y restricciones de Hostinger

### Situación

- La etapa 8 incorpora **Bingo familiar recreativo** (2–8 jugadores, sin apuestas, dinero ni premios) en el código, el catálogo y la migración SQL, tal como se solicitó.
- La documentación inicial del proyecto registró que **la política de Hostinger prohíbe el bingo y los juegos tipo casino en todos sus planes, incluso sin apuestas**. Esa es una limitación del proveedor de alojamiento, no técnica: el juego funciona con PHP + MySQL + polling y no requiere Node, WebSockets ni servicios de pago.
- A petición expresa del usuario, la etapa 8 se publicó en el sitio de Hostinger el 2026-12-27 con `bingo-familiar` en estado `available`. **La salvedad de política sigue vigente:** si Hostinger la aplica, el juego podría ser observado; para desactivarlo sin tocar código ejecuta el `UPDATE ... coming_soon` de las alternativas siguientes.
- En hosting compartido, las ráfagas de muchas peticiones simultáneas pueden devolver `500` por límite de procesos/conexiones MySQL (`PDOException: Operation not permitted`). La UI normal hace acciones secuenciales y sondeos por jugador, así que no se ve afectada; la prueba E2E de Bingo rellena números de forma secuencial en producción (la concurrencia se valida en local/CI).

### Alternativas compatibles (sin tocar código)

1. **Ocultar Bingo solo en la base de datos de Hostinger** (mantiene el rediseño y los 13 juegos previos en el mismo despliegue):
   ```sql
   -- Después de aplicar 20261227_bingo_categorias.sql (o si solo aplicas las categorías)
   UPDATE games SET status = 'coming_soon' WHERE slug = 'bingo-familiar';
   ```
   Con `coming_soon`, la API rechaza crear salas de Bingo (`422 GAME_UNAVAILABLE`), la tarjeta aparece como “Próximamente” en el catálogo y no se puede jugar; las rutas `/tv/CODIGO` solo responden para salas existentes. Para volver a habilitarlo cuando haya autorización: `UPDATE games SET status = 'available' WHERE slug = 'bingo-familiar';`.
2. **Publicar el rediseño y Bingo en un alojamiento autorizado**: VPS de Hostinger (KVM) con el mismo stack PHP 8 + MySQL si su política para VPS lo permite, u otro proveedor que permita juegos de bingo recreativos. El paquete `hostinger/public_html` y `backend/database/schema.sql` funcionan sin cambios; solo se ajusta `gamehub-config.php` y el dominio. El modo TV sigue siendo polling público, sin procesos persistentes.
3. **Aplicar solo las categorías nuevas sin habilitar Bingo**: si prefieres no insertar la fila, ejecuta únicamente los `UPDATE games SET category = ...` de la migración; el catálogo queda con 13 juegos y las seis categorías nuevas. La API y el frontend toleran que la fila de Bingo no exista.

### Si Hostinger autoriza Bingo familiar (estado publicado actual)

- La migración `backend/database/migrations/20261227_bingo_categorias.sql` ya está aplicada en `u690046906_gamehub` y `bingo-familiar` está en `available`.
- Verificado en producción: `/api/games` devuelve 14 juegos, `/` sirve el bundle nuevo `index-B6FC5yCb.js`, y `tests/e2e-bingo.ts` pasa contra la URL pública (perfil local, recientes, lobby, ayuda de números cantados desactivada por defecto y activable solo por el anfitrión, partida completa, pausa/automático, Modo TV y resultados).
- La ayuda visual `bingo_highlight_called` no requiere migración SQL: se guarda en `rooms.settings` y las salas existentes toman `false` por defecto.
- La **etapa 9** también está publicada sin migración SQL (fuente `0f1ec50`, build `c3ad21e`, bundle `index-ClfGDX-t.js`): `/api/games` devuelve 14 juegos, `/api/health` responde `ok` y las suites E2E de Home, Tres en raya, Cuatro en línea/Piedra/Trivia/Memoria, Adivina quién/Dibuja y adivina/Palabras encadenadas, ¿Quién soy?/modos y Memoria contra la IA con registro visible pasaron contra la URL pública. Datos de prueba limpiados al terminar (`rooms`, `guest_players` y `rate_limits` en 0).
- El Modo TV consulta `GET /api/rooms/{code}/tv` cada ~1,1 s sin token; no expone cartones ni datos privados. No añade WebSockets, cron ni servicios de pago.
- No se incluyen apuestas, pagos, premios, rankings globales ni chat libre.
- **Etapas 11 a 18 (2026-12-28):** publicadas con `bingo-familiar` aún en `available`, 22 juegos y las seis migraciones de catálogo aplicadas. La verificación posterior comprobó `/api/health`, `/api/games`, los assets, la portada, `/jugar/saltarin-estelar`, el flujo completo de retos por API (`POST /challenges`, join, scores, close), `/reto/CODIGO` en navegador y la limpieza de datos de prueba. Una reedición (`61f844f` → build `ee8264c`, bundle `index-CNlAH48S.js`) incorporó la corrección de foco de modales detectada por el CI E2E y se volvió a verificar por HTTP y con smoke UI (ver `docs/PRUEBAS.md`, sección 14). Después se publicó el pulido integral de la etapa 19 y la corrección de Buscaminas en solitario (`847c4f7` → build `252b36b`, bundle `index-CwgEn07j.js` + CSS `index-BLadpJec.css`), verificado también en producción (sección 15 de `docs/PRUEBAS.md`).

---

## 10. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `500 SERVER_ERROR` en todas las rutas | Falta `gamehub-config.php` o credenciales incorrectas | Verifica que exista un nivel arriba de `public_html`, sin BOM, y que `db.host` sea `localhost`. Revisa el log de errores PHP en hPanel. |
| Caracteres raros (`\uFEFF` o `?`) antes del JSON | Configuración guardada con BOM | Guarda `gamehub-config.php` como UTF-8 sin BOM. |
| `/api/health` da 404 | `.htaccess` no se desplegó | Confirma que `production` incluye `.htaccess` en la raíz y que el último despliegue terminó completado. |
| `/sala/CODIGO` da 404 al recargar | Falta la regla SPA en `.htaccess` | Revisa el `.htaccess` desplegado y vuelve a publicar. |
| El sitio muestra una versión antigua | `production` no se actualizó o hay caché | Ejecuta `bun run build:deploy`, commitea en `main`, `git push` y `bun run deploy:git`; purga la caché. |
| `deploy:git` dice que hay cambios sin commitear | `hostinger/public_html` tiene cambios locales | Ejecuta `build:deploy`, commitea en `main`, `git push` y vuelve a lanzar `deploy:git`. |
| `git push` falla por credenciales | Sesión de Git caducada | Vuelve a autenticarte con Git Credential Manager / `gh auth login` o usa un token de GitHub. |
| Error de conexión a base de datos | Host incorrecto o usuario sin permisos | Usa `localhost`; confirma que la base `u690046906_gamehub` está asignada al sitio. |
| “Tu sesión de invitado no es válida” | `localStorage` borrado o base recreada | Vuelve a entrar desde el enlace de invitación. |
| No carga el catálogo o faltan juegos nuevos | Esquema no importado, migraciones de catálogo sin aplicar o base incorrecta | Verifica que `db.name` sea `u690046906_gamehub` y que `games` tenga las 22 filas esperadas (aplica las migraciones de catálogo pendientes en orden). |
| Error SQL por columna `mode`, `mode_config`, `settings` o `team` desconocida | Falta la migración de modos en una base existente | Aplica `backend/database/migrations/20261224_modes.sql` y recarga. |
| Bingo no aparece o aparece “Próximamente” | Se aplicó `coming_soon` por la política de Hostinger o falta la migración de catálogo | Es el comportamiento esperado si Bingo está bloqueado; para habilitarlo, aplica `20261227_bingo_categorias.sql` y pon `status = 'available'` solo si la política lo permite. |
| “No se encontró tu cartón” en Bingo | El jugador entró con otro token o la sala se reinició | Vuelve a entrar con el mismo enlace/dispositivo; el servidor entrega el cartón según la identidad del invitado. |

Para revisar errores PHP: **hPanel → Avanzado → Registros de errores**. La API no muestra trazas si `debug` es `false`.

---

## 11. Lista de verificación de producción

- [x] Sitio creado en Hostinger con subdominio gratuito.
- [x] SSL activo y redirección HTTPS.
- [x] Base de datos `u690046906_gamehub` creada y asignada al sitio.
- [x] Esquema importado (10 tablas) y migración de modos aplicada en la base existente.
- [x] Etapas 11 a 18: aplicar las seis migraciones de catálogo (`20261230` a `20270104`), desplegar el build (`61f844f` → `ee8264c`, reedición con corrección de foco de modales), verificar `/api/health`, `/api/games` (22 juegos), assets, `/jugar/...`, `/reto/...` y el flujo de retos; limpiar datos de prueba (salas, invitados de prueba y rate limits).
- [x] Etapa 19: publicar el pulido integral y la corrección de Buscaminas (`847c4f7` → build `252b36b`, bundle `index-CwgEn07j.js` + CSS `index-BLadpJec.css`); verificar HTTP, HUD/controles fuera del canvas en móvil, naipes claros de Veintiuno, pausa/perfil/atajos, reto limpio y corrección de derrota de Buscaminas en el chunk `RoomPage` servido.
- [x] Etapa 8: aplicar `20261227_bingo_categorias.sql`, decidir si Bingo queda `available` o `coming_soon` según la política vigente y desplegar el nuevo build (publicado con Bingo `available` a petición expresa; salvedad vigente en la sección 9).
- [x] Etapa 9: desplegar el build con chat interactivo, IA más asequible, registro de Memoria, resultados con tablero final y gráficos propios; verificar `/api/games` (14 juegos), bundle y E2E contra la URL pública; limpiar datos de prueba.
- [x] `gamehub-config.php` creado fuera de `public_html`, con `debug => false`.
- [x] Rama `production` con el build en la raíz, desplegada y con auto-deploy activo.
- [x] `GET /api/health` responde `ok` y `database: ok`.
- [x] `GET /api/games` devuelve el catálogo.
- [x] La home y las rutas SPA cargan correctamente.
- [x] `.git` bloqueado y configuración no expuesta.
- [x] Pruebas E2E ejecutadas contra la URL pública (ver `docs/PRUEBAS.md`).
- [ ] Prueba manual en celular real y compartir por WhatsApp (recomendada para el usuario).
