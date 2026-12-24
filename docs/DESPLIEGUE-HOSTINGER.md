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
| Auto-deploy | Activado en Hostinger para `johansel64/games`, rama `production` (último despliegue verificado: build de `2db707b`, commit `37fdeb7` en `production`) |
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

El despliegue Git solo reemplaza archivos. Si una versión futura modifica el esquema, importa los cambios SQL manualmente en `u690046906_gamehub` desde phpMyAdmin (o por SSH). `backend/database/schema.sql` es idempotente en su creación de tablas y carga inicial del catálogo, pero **no añade columnas nuevas a tablas existentes**: para la etapa de modos hay que aplicar `backend/database/migrations/20261224_modes.sql` (`rooms.mode`, `rooms.mode_config`, `rooms.settings`, `room_players.team`) y luego reimportar `schema.sql` para actualizar el catálogo a 13 juegos. En una instalación nueva basta con `schema.sql`.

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
- Cualquier otra ruta carga `index.html` para que React Router maneje `/unirse/CODIGO` y `/sala/CODIGO`.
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
- Esquema importado: 10 tablas y 13 juegos en el catálogo (incluidas las columnas de modos en `rooms` y `room_players.team`).
- Se puede importar `backend/database/schema.sql` desde phpMyAdmin; en bases existentes, aplicar antes `backend/database/migrations/20261224_modes.sql`.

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
| `GET https://.../api/games` | `200` con 13 juegos disponibles (sin Bingo) |
| `GET https://.../` | `200` con el título “Game Hub · Juegos para compartir en familia” |
| `GET https://.../sala/CODIGO` | `200` (lo sirve `index.html` para React Router) |
| `GET https://.../gamehub-config.php` | `200` pero devuelve la SPA (`<!doctype html>`), **no** el PHP de configuración |
| `GET https://.../.git/config` | `403` |
| Pruebas E2E contra la URL pública | Crear sala, jugar, revancha, reacciones y cierre funcionando entre dispositivos |

Prueba manual recomendada:
1. Abrir la home en el celular y en la computadora.
2. Crear una sala desde el celular y compartir el enlace por WhatsApp.
3. Entrar desde otro dispositivo con el enlace y con el código manual.
4. Jugar una partida completa, pedir revancha y volver a la sala.
5. Probar los 13 juegos (incluidos Ahorcado, Charadas, Teléfono descompuesto y ¿Quién soy?), los modos por equipos, torneo y liga, el modo solo contra la IA con sus niveles Fácil/Normal/Difícil, el cambio de juego sin perder la sala, el modal “Cómo jugar”, el filtro “Con IA”, “Sorpréndeme” y los atajos de teclado.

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

- **Bingo no está incluido** en el código, catálogo, base de datos, carpeta de producción ni ZIP, en cumplimiento de las restricciones publicadas por Hostinger para este tipo de juegos.
- La arquitectura es modular: los juegos son motores independientes registrados en `GameRegistry`. Si en el futuro se despliega en un alojamiento autorizado, podría añadirse un juego nuevo sin modificar salas, autenticación ni polling.
- No se incluyen apuestas, pagos, rankings globales ni chat libre.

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
| No carga el catálogo | Esquema no importado o base incorrecta | Verifica que `games` tenga 13 filas y que `db.name` sea `u690046906_gamehub`. |
| Error SQL por columna `mode`, `mode_config`, `settings` o `team` desconocida | Falta la migración de modos en una base existente | Aplica `backend/database/migrations/20261224_modes.sql` y recarga. |

Para revisar errores PHP: **hPanel → Avanzado → Registros de errores**. La API no muestra trazas si `debug` es `false`.

---

## 11. Lista de verificación de producción

- [x] Sitio creado en Hostinger con subdominio gratuito.
- [x] SSL activo y redirección HTTPS.
- [x] Base de datos `u690046906_gamehub` creada y asignada al sitio.
- [x] Esquema importado (10 tablas, 13 juegos) y migración de modos aplicada en la base existente.
- [x] `gamehub-config.php` creado fuera de `public_html`, con `debug => false`.
- [x] Rama `production` con el build en la raíz, desplegada y con auto-deploy activo.
- [x] `GET /api/health` responde `ok` y `database: ok`.
- [x] `GET /api/games` devuelve el catálogo.
- [x] La home y las rutas SPA cargan correctamente.
- [x] `.git` bloqueado y configuración no expuesta.
- [x] Pruebas E2E ejecutadas contra la URL pública (ver `docs/PRUEBAS.md`).
- [ ] Prueba manual en celular real y compartir por WhatsApp (recomendada para el usuario).
