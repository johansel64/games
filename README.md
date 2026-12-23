# Game Hub 🎮

**Juegos multijugador casuales para compartir en familia.**  
Elige un juego, crea una sala privada, comparte el enlace por WhatsApp y jueguen desde el celular o la computadora. Sin registros, sin pagos y sin rankings complicados.

> Proyecto personal/familiar. **Bingo no está incluido**: la política de Hostinger prohíbe el bingo y los juegos tipo casino en todos sus planes, incluso sin apuestas. La arquitectura es modular para añadir juegos solo en alojamientos autorizados.

**Sitio publicado:** https://cuddly-ghostwhite-deer-47.hostingersite.com  
**Repositorio:** https://github.com/johansel64/games (`main` = código fuente, `production` = build desplegado automáticamente en Hostinger).

---

## ¿Qué incluye?

### Etapa 1 · Base, identidad y salas
- Página principal responsive con identidad visual propia (Fredoka + Nunito, paleta coral/sol/menta/cielo/uva, ilustraciones CSS/SVG, animaciones suaves).
- Catálogo conectado a MySQL con filtros por categoría y 9 juegos disponibles.
- Creación de sala con apodo + avatar (12 avatares), sin cuenta.
- Ingreso por enlace `/unirse/CODIGO` o escribiendo el código de 6 caracteres.
- Sala de espera con código, enlace para copiar, botón de WhatsApp, lista de jugadores, presencia en línea, expulsión y cierre.
- Identidad de invitado con token secreto guardado en el navegador; el servidor solo guarda su hash.

### Etapa 2 y 3 · Multijugador y juegos
- **Tres en raya** · 2 jugadores. Turnos, validación de movimientos, victoria/empate y revancha.
- **Cuatro en línea** · 2 jugadores. Gravedad, fichas amarillas/coral, detección de cuatro en línea (horizontal, vertical y diagonal) y revancha.
- **Piedra, papel o tijera** · 2 a 6 jugadores. Elecciones ocultas, revelación simultánea, 5 rondas, puntaje por rival vencido y tiempo límite por ronda.
- **Trivia familiar** · 2 a 8 jugadores. 40 preguntas integradas, 10 por partida, 4 opciones, 15 s por pregunta, revelado de 4 s, puntaje por acierto y **preguntas personalizadas** del anfitrión (hasta 10).
- **Memoria** · 2 a 4 jugadores. Tablero 4×4, parejas ocultas en el servidor, turnos, resolución de fallos y puntaje por parejas.
- **Damas** · 2 jugadores. Tablero 8×8, capturas obligatorias, cadenas de captura, coronación de reinas, victoria por bloqueo y tablas tras 80 jugadas sin captura.
- **Adivina quién** · 2 jugadores. 24 personajes con 16 preguntas de sí/no respondidas automáticamente por el servidor, tablero privado de descartes, acusaciones (fallar cede el turno) y revelación al final.
- **Dibuja y adivina** · 2 a 8 jugadores. Rondas por turnos con elección de palabra, lienzo vectorial sincronizado por polling (colores, grosores, borrador y deshacer), respuestas escritas, puntaje 100/50 y revelado.
- **Palabras encadenadas** · 2 a 6 jugadores. Cadena por la última letra, diccionario integrado de 438 palabras, ideas clicables, 3 vidas por jugador, 25 s por turno, puntaje por longitud y eliminación.

### Funciones sociales
- Reacciones con emojis flotantes y mensajes rápidos predefinidos (sin chat libre).
- Sonidos opcionales generados con Web Audio (se pueden silenciar; se recuerda la preferencia).
- Celebración con confeti, animación de trofeo, clasificación final, revancha y vuelta a la sala.
- Reconexión automática al recargar (mismo token), indicador de “Reconectando…” y aviso de jugadores desconectados.

### Etapa 4 · Calidad y despliegue
- Backend PHP autoritativo con PDO, transacciones, bloqueos y consultas preparadas.
- Polling AJAX optimizado (1,7 s en lobby; ~1 s en juegos por turnos; 0,4–0,65 s en fases con tiempo).
- Idempotencia de jugadas (`client_move_id`), prevención de dobles envíos, control de permisos y expiración de salas.
- Pruebas de integración de API y pruebas E2E con navegador real (escritorio + móvil).
- Paquete de despliegue para Hostinger Unlimited y guía paso a paso.

---

## Tecnologías y versiones comprobadas (diciembre 2026)

| Capa | Tecnología | Versión probada |
|---|---|---|
| Frontend | React + TypeScript + Vite | React 19.3.1 · TypeScript 7.1.2 · Vite 8.4.5 |
| Estilos | Tailwind CSS 4 + @tailwindcss/vite | 4.3.5 |
| Routing / iconos | React Router · Lucide React | 7.18.8 · 1.96.0 |
| Fuentes | Fredoka Variable · Nunito Variable (self-hosted) | 5.3.1 |
| Backend | PHP 8.x (probado en 8.4.29; código compatible con 8.1+) | API REST, PDO, sin Composer |
| Base de datos | MySQL (probado 9.3.0); compatible con MySQL 8 / MariaDB 10.6+ | InnoDB, utf8mb4, JSON |
| Gestor / runtime de desarrollo | Bun | 1.5.0 |
| Pruebas E2E | playwright-core + Chrome del sistema | 1.66.1 |

Antes de instalar se consultaron las versiones publicadas y la compatibilidad de Vite 8 (`node ^20.19 || >=22.12`); Bun 1.5.0 se usó como gestor de paquetes y para ejecutar scripts y pruebas. **Hostinger no necesita Node, Bun, Composer ni WebSockets**: solo PHP y MySQL.

> Se eligió TypeScript 7.1.2 y Vite 8.4.5, ambos vigentes y verificados con `tsc -b` y `vite build`. Si necesitas una versión LTS de Node para otra herramienta, el entorno local también funciona con Node 22.

---

## Estructura del repositorio

```text
game-hub/
├── frontend/                 React + TypeScript + Vite + Tailwind
│   ├── src/
│   │   ├── pages/            HomePage, JoinPage, RoomPage
│   │   ├── components/       UI, sala, resultados, reacciones, modales
│   │   ├── games/            Un módulo por juego (tictactoe, connect4, rps, trivia, memory)
│   │   ├── hooks/            useRoomState (polling), useCountdown
│   │   ├── contexts/         SoundContext, ToastContext
│   │   ├── lib/              api, avatares, temas, sonido, perfiles
│   │   └── types.ts
│   └── public/
├── backend/                  API REST en PHP 8 sin dependencias externas
│   ├── public/               index.php (front controller) y router.php (solo dev)
│   ├── src/
│   │   ├── Controllers/      Catálogo y salas
│   │   ├── Services/         GuestService, RoomService, GameService
│   │   ├── Games/            GameEngine + 5 motores + registro
│   │   ├── Http/             Request, Router, Response
│   │   └── Support/          Validator, RateLimiter, Constants, Dates
│   ├── config/               config.example.php (local: config.local.php, ignorado)
│   ├── database/schema.sql   Esquema + catálogo de juegos
│   └── bin/setup-database.php
├── hostinger/
│   ├── README.md             Instrucciones de la carpeta de despliegue
│   └── public_html/          Build de producción versionado
├── scripts/                  dev.ts, build.ts, check.ts, build-deploy.ts, publish.ts
├── tests/                    api.ts + pruebas E2E Playwright
├── docs/                     Arquitectura, API, despliegue, pruebas
├── .github/workflows/ci.yml  CI: lint PHP, TypeScript, build y pruebas de API
├── deploy/                   Respaldo manual y ZIP (generado, ignorado por Git)
├── package.json              Workspaces y scripts raíz
└── README.md
```

> `hostinger/public_html/` se regenera con `bun run build:deploy` y **sí se versiona**, porque la integración Git de Hostinger no ejecuta build. Los detalles están en [docs/DESPLIEGUE-HOSTINGER.md](docs/DESPLIEGUE-HOSTINGER.md).

---

## Puesta en marcha local

### Requisitos
- **Bun 1.5+** (también puedes usar npm, pero los scripts usan Bun).
- **PHP 8.1+** con extensiones `pdo_mysql`, `mbstring`, `json` y `openssl`.
- **MySQL 8+ o MariaDB 10.6+** en marcha.

### Pasos

1. Instala dependencias del frontend:
   ```bash
   bun install
   ```

2. Crea la configuración local (no se versiona):
   ```bash
   cp backend/config/config.example.php backend/config/config.local.php
   ```
   Edita `backend/config/config.local.php` con tus datos de MySQL y una cadena `app_secret` larga y aleatoria (mínimo 32 caracteres).

3. Crea la base de datos e importa el esquema. La opción más cómoda:
   ```bash
   php backend/bin/setup-database.php
   ```
   El script crea la base si no existe e importa `backend/database/schema.sql` (9 juegos disponibles).  
   Alternativa: crea la base desde tu gestor MySQL e importa `backend/database/schema.sql` (por ejemplo con phpMyAdmin).

4. Arranca API y frontend juntos:
   ```bash
   bun run dev
   ```
   Abre **http://127.0.0.1:5173**. La API queda en `http://127.0.0.1:8000/api` y Vite la proxea en `/api`.

   Si `php` no está en el `PATH`, indica la ruta:
   ```powershell
   # PowerShell (Windows)
   $env:PHP_BINARY="C:\ruta\a\php.exe"
   bun run dev
   ```
   ```bash
   # Bash / macOS / Linux
   PHP_BINARY=/ruta/a/php bun run dev
   ```
   Si tu PHP usa un `php.ini` personalizado, añade `PHP_INI=/ruta/a/php.ini` junto a `PHP_BINARY`.

### Scripts disponibles

| Comando | Qué hace |
|---|---|
| `bun run dev` | Levanta PHP (`127.0.0.1:8000`) y Vite (`127.0.0.1:5173`) |
| `bun run build` | TypeScript + build de producción del frontend en `frontend/dist` |
| `bun run check` | Lint de sintaxis PHP + TypeScript + build de producción |
| `bun run build:deploy` | Regenera `hostinger/public_html` (versionado) y el ZIP de respaldo en `deploy/` |
| `bun run deploy:git` | Publica el build actual en la rama `production`; Hostinger lo despliega automáticamente |
| `bun run test:api` | Pruebas de integración de la API (requiere servidor de pruebas) |
| `bun run test:e2e` | Pruebas E2E con Chrome (requiere entorno dev levantado) |

---

## Despliegue en Hostinger (Git + rama `production`)

El sitio está publicado en **https://cuddly-ghostwhite-deer-47.hostingersite.com** y conectado al repositorio `johansel64/games`:

- `main` contiene el código fuente (frontend, backend, docs, tests) y `hostinger/public_html/` con el build.
- `production` contiene **solo el contenido de `hostinger/public_html/` en la raíz** (HTML, assets, API PHP y `.htaccess`). Es la rama que Hostinger despliega automáticamente en `public_html`.
- La base de datos es `u690046906_gamehub` y `gamehub-config.php` vive fuera de `public_html` (no está en Git).

### Flujo para publicar cambios

```bash
# 1. Desarrollar y comprobar
bun run dev
bun run check
bun run test:api        # opcional, ver docs/PRUEBAS.md

# 2. Regenerar el build de producción y commitear en main
bun run build:deploy    # actualiza hostinger/public_html y el ZIP de respaldo
git add -A
git commit -m "feat: descripción del cambio"
git push origin main

# 3. Publicar en Hostinger (actualiza y sube la rama production)
bun run deploy:git
```

`deploy:git` crea un commit con el árbol de `hostinger/public_html` sobre la rama `production` y la empuja a GitHub; el push dispara el despliegue automático de Hostinger. El workflow `.github/workflows/ci.yml` ejecuta en cada push/PR a `main` la sintaxis PHP, TypeScript, el build, las pruebas de API (11 + 4 juegos nuevos) y las comprobaciones unitarias del motor de Damas.

Guía detallada, verificación y solución de problemas: [docs/DESPLIEGUE-HOSTINGER.md](docs/DESPLIEGUE-HOSTINGER.md).

---

## Documentación

- [Arquitectura y decisiones técnicas](docs/ARQUITECTURA.md)
- [Referencia de la API REST](docs/API.md)
- [Despliegue en Hostinger Unlimited](docs/DESPLIEGUE-HOSTINGER.md)
- [Pruebas y verificación](docs/PRUEBAS.md)

---

## Privacidad y seguridad (resumen)

- Sin registro: solo apodo, avatar y un **token aleatorio de 256 bits** guardado en `localStorage`. El servidor almacena únicamente `SHA-256(token)`.
- No se guardan correos, teléfonos, nombres reales ni direcciones IP en claro. Los límites de frecuencia usan un hash de la IP con el secreto de la aplicación.
- Todas las consultas usan **PDO con sentencias preparadas**; el estado real de cada partida vive en el servidor.
- Las acciones se serializan bloqueando la fila de la sala (`SELECT … FOR UPDATE`) dentro de transacciones; cada jugada lleva un `client_move_id` único para evitar duplicados por reintentos.
- Los permisos del anfitrión se validan en el servidor (iniciar, reiniciar, revancha, expulsar, cerrar, preguntas).
- Los estados con información oculta (elecciones de piedra/papel/tijera, respuestas de trivia, cartas de memoria, respuestas correctas personalizadas) se **sanean por jugador** antes de enviarse.
- Límites de frecuencia por IP cifrada para crear/unir salas y límite por jugador para reacciones.
- Salas abandonadas: lobby 3 h, partida 6 h, sala cerrada visible 15 min; limpieza oportunista al crear salas.

## Lo que no se incluyó (a propósito)

- **Bingo** (restricción de Hostinger para este despliegue).
- Chatt libre, videollamada, cuentas, recuperación de contraseña, pagos, rankings globales o notificaciones push.
- WebSockets propios: el sondeo AJAX es suficiente para el alcance familiar y la arquitectura deja preparado el cambio (ver arquitectura).
#   g a m e s  
 