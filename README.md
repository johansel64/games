# Game Hub 🎮

**Juegos multijugador casuales para compartir en familia.**  
Elige un juego, crea una sala privada, comparte el enlace por WhatsApp y jueguen desde el celular o la computadora. Sin registros, sin pagos y sin rankings complicados.

> Proyecto personal/familiar. Incluye **Bingo familiar recreativo** (sin apuestas, dinero ni premios). **Aviso Hostinger:** la política documentada al inicio del proyecto prohíbe el bingo en sus planes incluso sin apuestas; la etapa 8 se publicó en Hostinger a petición expresa del usuario con `bingo-familiar` habilitado. Si se necesita cumplir estrictamente esa política, ejecuta `UPDATE games SET status = 'coming_soon' WHERE slug = 'bingo-familiar';` en producción o despliega Bingo en un VPS/alojamiento autorizado; el resto de la plataforma sigue funcionando. Ver [docs/DESPLIEGUE-HOSTINGER.md](docs/DESPLIEGUE-HOSTINGER.md).

**Sitio publicado:** https://cuddly-ghostwhite-deer-47.hostingersite.com  
**Repositorio:** https://github.com/johansel64/games (`main` = código fuente, `production` = build desplegado automáticamente en Hostinger).

---

## ¿Qué incluye?

### Etapa 1 · Base, identidad y salas
- Página principal responsive con identidad visual propia (Fredoka + Nunito, ilustraciones CSS/SVG, animaciones suaves). En la etapa 8 se rediseñó con tema oscuro moderno (violeta/cian/ámbar).
- Catálogo conectado a MySQL con filtros por categoría y 16 juegos disponibles.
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
- **Damas** · 2 jugadores. Tablero 8×8, capturas obligatorias, cadenas de captura, coronación de reinas voladoras (se deslizan y capturan a distancia, aterrizando en cualquier casilla vacía posterior), victoria por bloqueo y tablas tras 80 jugadas sin captura.
- **Ajedrez** · 2 jugadores o contra IA. Reglas completas de movimiento, jaque y mate, enroque, captura al paso, promoción, ahogado, repetición, regla de 50 jugadas y material insuficiente; también admite torneo.
- **Buscaminas** · 1 a 8 jugadores. Se puede jugar en solitario o competir con progreso privado. Tres dificultades: Fácil (9×9, 10 minas), Normal (16×16, 40) y Difícil (30×16, 99). Gana quien despeje las casillas seguras; en competitivo, pisar una mina elimina.
- **Adivina quién** · 2 jugadores. 24 personajes y un **chat de preguntas de Sí o No**: cada jugador escribe su pregunta, el rival la responde manualmente, ambos descartan personajes en su tablero y pueden acusar (fallar cede el turno). Incluye 33 ideas de pregunta, secreto revelado al final y modo contra la IA donde ella responde y pregunta.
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

### Etapa 5 · Nuevos juegos y modos de juego
- **Ahorcado** · 2 a 6 jugadores. Palabra secreta con categoría como pista, teclado A–Z + Ñ, 6 fallos compartidos; acertar suma 10 puntos y mantiene el turno, fallar pasa el turno, completar la palabra da 20 puntos extra.
- **Charadas** · 2 a 8 jugadores. Quien actúa elige una de 3 opciones y la representa sin hablar; los demás escriben su respuesta en la app. Acierto: +100 para quien adivina y +50 para quien actúa; hasta 5 rondas, con opción de rendirse.
- **Teléfono descompuesto** · 3 a 8 jugadores. Cadena secreta de 5, 7 o 9 pasos que alterna frase → dibujo → frase… Cada persona solo ve el paso anterior cuando le toca; al terminar se revela toda la cadena (sin el panel estándar de resultados). Tiempo agotado completa el paso automáticamente.
- **¿Quién soy?** · 2 a 8 jugadores. Cada persona tiene un personaje secreto que no ve, pero sí ve el de los demás. **Chat interactivo de Sí o No**: un jugador escribe la pregunta, los demás ven su personaje y responden manualmente; cada uno descarta o restaura sus propios candidatos y acusa (con bloqueo de 6 s si falla). Más de 30 ideas de pregunta por categoría, puntos por orden de acierto (100, 80, 65, 50…), temporizador de 180 s y categorías **Animales**, **Trabajos**, **Anime** y **Personas**.
- **Modos de juego reales** (no botones decorativos):
  - **Individual**: cada persona suma para sí misma (todos los juegos).
  - **Por equipos**: Equipo Coral contra Equipo Azul, con asignación equilibrada automática y cambio de equipo por el anfitrión; el puntaje del equipo suma los puntos de sus integrantes.
  - **Torneo**: llaves eliminatorias de 4 u 8 jugadores para duelos 1v1; solo juegan los dos de cada llave y el resto mira, avance automático del ganador, repetición en empate, walkover si alguien sale y campeón al final.
  - **Todos contra todos (liga)**: liga de 2 a 4 juegos compatibles (el juego base abre la playlist); puntos por posición 10, 8, 6, 5, 4, 3, 2, 1; tabla de posiciones, overlay intermedio con “Siguiente juego” y campeones al finalizar.

#### Matriz de modos compatibles

| Juego | Individual | Por equipos | Torneo (1v1) | Liga |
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
| Ajedrez | ✓ | — | ✓ | — |
| Buscaminas | ✓ | — | — | — |

- El lobby solo ofrece los modos compatibles con el juego de la sala. En torneo la sala admite hasta 8 participantes aunque el juego base sea de 2; en liga se valida que todos los juegos de la playlist permitan la cantidad de jugadores activa.

### Etapa 6 · Jugar solo contra la IA, dificultad y cambio de juego
- **Jugar solo contra la IA**: al crear una sala se puede marcar “Jugar solo contra la IA” en los juegos compatibles; también se puede agregar o quitar la IA desde el lobby. La sala queda con el anfitrión y un jugador “IA” y se puede empezar sin esperar a nadie. La IA responde automáticamente en su turno (las acciones humanas y el sondeo disparan su jugada).
- **Niveles de dificultad** (rebalanceados en la etapa 9): **Fácil** es muy relajada y comete errores a menudo; **Normal** es intermedia y a veces se distrae; **Difícil** es exigente pero ya no es invencible (falla ocasionalmente y algunas jugadas son imperfectas). El porcentaje de descuido se centraliza en `BotDifficulty::blunderPercent` (65 % / 42 % / 18 %) y cada motor ajusta además su táctica: Tres en raya, Cuatro en línea, Damas, Ajedrez, Memoria, Adivina quién, Palabras, Ahorcado, Piedra, papel o tijera y Trivia. La dificultad se guarda en `rooms.settings.bot_difficulty` y se muestra en el lobby y en los resultados.
- **Turnos encadenados**: si la IA conserva el turno tras una acción, el servidor encadena sus jugadas en la misma petición en Ahorcado y Damas. En Memoria revela una carta por sondeo, con una pausa antes de la siguiente para que se vea el giro en el tablero. En Adivina quién responde la pregunta del humano y devuelve la decisión en la misma petición; cuando la IA pregunta, espera la respuesta manual de la persona.
- **Juegos con IA**: Tres en raya, Cuatro en línea, Damas, Ajedrez, Piedra, papel o tijera, Memoria, Adivina quién, Palabras encadenadas, Ahorcado y Trivia familiar. Buscaminas y el resto de los juegos sin rival IA no muestran esa opción.
- La IA solo está disponible en modo individual; el lobby lo indica y bloquea otros modos mientras esté presente. El anfitrión puede quitarla en cualquier momento desde la sala de espera.
- **Cambiar de juego sin perder la sala**: desde el lobby, desde el menú de opciones o desde la pantalla de resultados terminada, el anfitrión puede elegir otro juego. Se conservan todos los jugadores activos (y la IA y su dificultad si aplica), pero solo se habilitan los juegos compatibles con la cantidad actual de participantes: por ejemplo, con 4 jugadores se ofrecen Memoria, Trivia, Dibuja y adivina, Piedra, papel o tijera, Palabras, Ahorcado, ¿Quién soy?, Charadas o Teléfono descompuesto, y se bloquean los duelos de 2. El modal muestra primero los juegos compatibles y agrupa los no disponibles con el motivo. Al cambiar se vuelve a la sala de espera con modo individual y equipos limpios.

### Etapa 7 · Más diseño y jugabilidad
- **Cómo jugar**: botón “Cómo jugar” en la barra superior de la sala (para todos, también en móvil con icono `?`) que abre un modal con el objetivo, los pasos, los controles, la puntuación y un consejo para cada juego.
- **Atajos de teclado con pistas visuales**: Tres en raya (teclas 1–9), Cuatro en línea (1–7 para soltar en cada columna), Piedra, papel o tijera (1–3), Trivia familiar (A–D o 1–4) y Ahorcado (letras del teclado físico, incluida Ñ). Las teclas se muestran como pequeñas teclas visuales en escritorio, con `aria-keyshortcuts`, y se ignoran cuando escribes en un campo o hay un diálogo abierto.
- **Avisos de turno**: sonido de inicio al comenzar la partida y sonido suave cuando vuelve a tocarte; el título de la pestaña indica “¡Tu turno!”, “En partida”, “Resultados” o “Sala de espera” y se restaura al salir.
- **Catálogo más útil**: filtro “Con IA” con contador (combinable con las categorías), botón “Sorpréndeme” que elige un juego al azar y abre la creación de sala, y estado vacío con botón para quitar filtros.
- **Ambiente y jerarquía visual**: fondo suave con los colores del juego activo, cabecera de partida con el icono del juego, y ajustes de jugabilidad como deseleccionar fichas en Damas tocándolas de nuevo o pulsando una casilla vacía, y resaltado del último movimiento en Tres en raya.

### Etapa 8 · Rediseño oscuro y Bingo familiar
- **Nueva identidad visual**: fondo `#11131D`, superficies `#1D2232`, violeta principal `#8B5CF6`, cian `#22D3EE` y ámbar `#F59E0B`, con tipografía Fredoka + Nunito, foco visible, `prefers-reduced-motion` y adaptación móvil. Se conservan los nombres de tokens Tailwind para no romper los juegos, pero se redefinieron a la paleta oscura; las portadas ilustradas (`.game-art`) mantienen su paleta clara original.
- **Home renovada**: cabecera con navegación, perfil local (apodo + avatar guardados solo en el dispositivo), hero “¿A qué vamos a jugar hoy?”, catálogo con seis categorías (**Familiares**, **Trivia y conocimiento**, **Palabras**, **Estrategia**, **Competitivos**, **Fiesta y reuniones**), filtro “Con IA”, sección **Tus juegos recientes** con datos reales de `localStorage` y actividad solo cuando existe; sin estadísticas ficticias.
- **Bingo familiar** · 2 a 8 jugadores, modo individual, sin apuestas ni premios:
  - Cartones 5×5 únicos generados y validados en el servidor (B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, centro LIBRE). Cada jugador ve solo su cartón.
  - El anfitrión canta números (1-75 sin repetir) manualmente o con sorteo automático cada 4 s; puede pausar/reanudar y reiniciar la partida con confirmación desde el menú de sala.
  - Cada jugador marca o desmarca solo números ya sorteados; el servidor rechaza marcas inválidas y valida el patrón ganador contra los números cantados, sin confiar en las marcas del cliente.
  - **Ayuda visual opcional** (`rooms.settings.bingo_highlight_called`, desactivada por defecto): el tablero del 1 al 75 no ilumina los números cantados ni el cartón señala cuáles están disponibles, para que cada persona siga el sorteo con atención. Solo el anfitrión puede activarla o desactivarla, en el lobby o durante la partida; al activarla se iluminan los números cantados como ayuda (el Modo TV siempre muestra el tablero completo para compartir).
  - Patrones configurables en el lobby (mínimo uno): **Línea** (cualquier fila, columna o diagonal en una sola ronda), X, L, T, cuatro esquinas (4 casillas) o cartón lleno. Cuatro esquinas es un patrón ganador independiente: no equivale a X ni a cartón lleno. Se juega una ronda por patrón, con el mismo cartón.
  - **Modo TV**: ruta pública `/tv/CODIGO` y endpoint `GET /api/rooms/{code}/tv` con solo datos públicos (último número, historial, tablero 1-75, jugadores y ganadores de ronda, nunca cartones), pensada para abrirse en otra pantalla o pestaña y entrar en pantalla completa.
  - Persistencia sin tablas nuevas: estado de partida en `game_sessions.state` (JSON), jugadas en `game_moves`, resultados en `game_results` y modalidades en `rooms.settings.bingo_modalities`. Solo se añade la fila `bingo-familiar` al catálogo y se actualizan categorías.
  - Validación en servidor: pertenencia a sala, solo el anfitrión sortea/pausa/avanza, números sin duplicados, marcado solo de números sorteados, BINGO comprobado por patrón, ganador único por ronda ante peticiones concurrentes y reasignación de anfitrión si sale durante la partida.

### Revisión posterior a etapa 9 · Memoria en vivo y gráficos de juego
- **Adivina quién interactivo**: chat de preguntas libres (3–160 caracteres) con respuestas manuales **Sí/No** del rival, 33 ideas de pregunta, descartes manuales privados tarjeta a tarjeta y acusaciones. Se eliminó la respuesta automática del servidor para partidas entre personas; contra la IA, ella responde (con el banco o interpretación básica) y formula preguntas que la persona contesta.
- **¿Quién soy? interactivo**: chat compartido de preguntas y respuestas manuales entre jugadores (cada persona ve el personaje de quien pregunta y responde con Sí/No), descarte/restauración manual de candidatos, más de 30 ideas de pregunta por categoría (33–36) y sin filtrado automático de candidatos. Se conservan el temporizador, el bloqueo de 6 s y el puntaje por orden.
- **Memoria en vivo**: la IA voltea una carta por sondeo, con una pausa breve antes de la segunda; se ve en el tablero cómo va buscando la pareja. Las cartas ahora tienen ilustraciones vectoriales propias de los ocho animales y una marca “IA” sobre las que está volteando. Sin panel de “Últimas jugadas” ni historial que quite espacio.
- **Resultados con contexto visual**: el panel de resultados incluye un resumen de la jugada final para Tres en raya, Cuatro en línea, Damas, Memoria, Adivina quién y Palabras encadenadas (tablero final, línea ganadora resaltada, parejas descubiertas, personajes o cadena), sin tener que cerrar los resultados.
- **Gráficos dentro de los juegos**: portadas SVG propias y más visibles en la cabecera de cada partida, símbolos X/O ilustrados con volumen, piezas pulidas de Piedra-papel-tijera y personajes dibujados para Memoria; Damas, Cuatro en línea, Bingo, Ahorcado, Trivia, dibujo y juegos de personajes mantienen tableros e ilustraciones propias. Todo el arte es local (sin hotlinks ni dependencias externas).

### Etapa 10 · Ajedrez, Buscaminas y Bingo por patrones
- **Ajedrez**: juego 1v1 completo contra otra persona o la IA (tres niveles), con promoción seleccionable, enroque, captura al paso, jaque mate y tablas.
- **Buscaminas**: juego individual o competitivo, campo de dificultad configurable y casillas reveladas/banderas privadas para cada jugador; minas ocultas hasta terminar la partida.
- **Bingo**: una modalidad «Línea» incluye todas las orientaciones; se agregan X, L y T, y cuatro esquinas gana por sí solo con cuatro casillas.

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
│   │   ├── components/       UI, sala, resultados, reacciones, modales, GameHelpModal, Kbd
│   │   ├── games/            16 módulos de juego (incluye bingo/) + componentes de sala por equipos/torneo/liga
│   │   ├── hooks/            useRoomState (polling), useCountdown, useGameKeys
│   │   ├── contexts/         SoundContext, ToastContext
│   │   ├── lib/              api, avatares, temas, sonido, perfiles, recientes, bingo, dificultad de IA, gameHelp
│   │   └── types.ts
│   └── public/
├── backend/                  API REST en PHP 8 sin dependencias externas
│   ├── public/               index.php (front controller) y router.php (solo dev)
│   ├── src/
│   │   ├── Controllers/      Catálogo y salas
│   │   ├── Services/         GuestService, RoomService, GameService (modos, IA y avance automático)
│   │   ├── Games/            16 motores (incluye BingoEngine) + GameEngine, AbstractGame, GameModes, BotDifficulty y registro
│   │   ├── Http/             Request, Router, Response
│   │   └── Support/          Validator, RateLimiter, Constants, Dates
│   ├── config/               config.example.php (local: config.local.php, ignorado)
│   ├── database/schema.sql   Esquema + catálogo de 16 juegos
│   ├── database/migrations/  Migraciones para bases existentes (modos, Bingo/categorías y juegos de tablero)
│   └── bin/setup-database.php
├── hostinger/
│   ├── README.md             Instrucciones de la carpeta de despliegue
│   └── public_html/          Build de producción versionado
├── scripts/                  dev.ts, build.ts, check.ts, build-deploy.ts, publish.ts
├── tests/                    API, unitarias PHP y E2E Playwright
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
   El script crea la base si no existe e importa `backend/database/schema.sql` (16 juegos disponibles).
   Alternativa: crea la base desde tu gestor MySQL e importa `backend/database/schema.sql` (por ejemplo con phpMyAdmin).
   Si actualizas una base existente de una versión anterior, aplica las migraciones necesarias en orden: `20261224_modes.sql`, `20261227_bingo_categorias.sql`, `20261228_ajedrez_buscaminas.sql` y `20261229_buscaminas_solo_dificultad.sql`. Los estados de Ajedrez, Buscaminas y Bingo se guardan en `game_sessions.state`; no se añaden tablas.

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

`deploy:git` crea un commit con el árbol de `hostinger/public_html` sobre la rama `production` y la empuja a GitHub; el push dispara el despliegue automático de Hostinger. El workflow `.github/workflows/ci.yml` ejecuta en cada push/PR a `main` la sintaxis PHP, TypeScript, el build, las pruebas de API (incluida la suite de Bingo) y las comprobaciones unitarias de los motores.

> **Antes de publicar en Hostinger:** aplica la migración `20261227_bingo_categorias.sql` solo si has confirmado que la política vigente de Hostinger permite Bingo familiar recreativo. Si no lo permite, deja la fila `bingo-familiar` en `coming_soon` (el catálogo, el lobby y la API dejan de ofrecerlo sin tocar código) o publica esta versión en un alojamiento autorizado. Detalles en [docs/DESPLIEGUE-HOSTINGER.md](docs/DESPLIEGUE-HOSTINGER.md).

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
- Los permisos del anfitrión se validan en el servidor (iniciar, reiniciar, revancha, expulsar, cerrar, preguntas y configuración de modo, equipos, categoría y avance de liga).
- Los estados con información oculta (elecciones de piedra/papel/tijera, respuestas de trivia, cartas de memoria, palabras de ahorcado/charadas, cadena del teléfono descompuesto, personajes y candidatos de ¿Quién soy?, **cartones de Bingo ajenos y marcas privadas**) se **sanean por jugador** antes de enviarse. El Modo TV usa una vista pública saneada que nunca incluye cartones.
- En Bingo, el servidor valida pertenencia a la sala, que solo el anfitrión sortee/pause/avance, que no haya números repetidos, que solo se marquen números sorteados y que el patrón ganador esté completo antes de aceptar `BINGO`; el bloqueo de sala garantiza un único ganador por ronda.
- Límites de frecuencia por IP cifrada para crear/unir salas y límite por jugador para reacciones.
- Salas abandonadas: lobby 3 h, partida 6 h, sala cerrada visible 15 min; limpieza oportunista al crear salas.

## Lo que no se incluyó (a propósito)

- **Apuestas, dinero, premios, compras, rankings globales, chat libre, videollamada, cuentas o notificaciones push.** Bingo familiar es únicamente recreativo.
- **Publicar Bingo en Hostinger sin revisar su política:** el juego está implementado y probado, pero la política documentada de Hostinger prohíbe el bingo incluso sin apuestas. Es una limitación del alojamiento, no del código; la alternativa compatible está en [docs/DESPLIEGUE-HOSTINGER.md](docs/DESPLIEGUE-HOSTINGER.md).
- WebSockets propios: el sondeo AJAX es suficiente para el alcance familiar y la arquitectura deja preparado el cambio (ver arquitectura).
#
