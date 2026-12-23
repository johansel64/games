# Despliegue en Hostinger Unlimited

Game Hub se publica como **sitio estático + API PHP + MySQL** dentro de un dominio o subdominio de Hostinger. No necesita Node, Bun, Composer, WebSockets, Redis ni servicios de pago.

La vía recomendada es la **integración Git de Hostinger** (hPanel → Avanzado → Git): Hostinger jala el repositorio de GitHub/GitLab y sirve los archivos tal cual, sin ejecutar build. Por eso el repositorio incluye una carpeta de producción ya compilada: `hostinger/public_html/`.

> **Estado:** el repositorio está inicializado y comprometido en la rama `main`, y el paquete de producción fue probado localmente simulando la estructura de Hostinger. **Aún no se ha publicado en ningún dominio real ni se ha creado un repositorio remoto**; falta crear el repositorio en GitHub/GitLab, hacer push y conectar la web en hPanel.

---

## 1. Cómo funciona el despliegue por Git

Según la documentación de Hostinger:

- La integración Git jala el repositorio completo **o una carpeta de él** hacia un directorio del sitio (`public_html` por defecto).
- En cada despliegue **reemplaza los archivos** de ese directorio.
- **No ejecuta build**: lo que está en la rama es lo que se sirve.
- Cada push a la rama conectada dispara un despliegue automático (o se puede pulsar *Redeploy*).

Por eso:

| Ajuste en hPanel | Valor |
|---|---|
| Rama (Branch) | `main` |
| Carpeta origen (Source directory) | `hostinger/public_html` |
| Carpeta destino (Deploy directory) | `public_html` |

`hostinger/public_html/` contiene:

```text
hostinger/public_html/
├── .htaccess          Reglas de React Router, API, HTTPS, caché y seguridad
├── index.html         SPA compilada
├── favicon.svg
├── assets/            JS, CSS y fuentes con hash
└── api/
    ├── index.php      Front controller de la API
    └── src/           Código PHP del backend
```

El código fuente sigue en `frontend/` y `backend/`; `hostinger/public_html/` se regenera con `bun run build:deploy`. **No contiene credenciales ni configuración local.**

La configuración con la contraseña de MySQL (`gamehub-config.php`) se crea directamente en el servidor, **un nivel por encima de `public_html`**. Hostinger no toca esa ubicación al desplegar `public_html`, así que el archivo sobrevive a todos los despliegues.

---

## 2. Crear el repositorio y subirlo a GitHub/GitLab

El proyecto ya está inicializado en Git con la rama `main` y el commit inicial. Solo falta crear el repositorio vacío en GitHub (o GitLab) y empujar:

```bash
git remote add origin https://github.com/TU-USUARIO/game-hub.git
git push -u origin main
```

- Se recomienda repositorio **privado** mientras se configura el dominio, aunque el repositorio no contiene secretos.
- Si usas GitHub, el workflow `.github/workflows/ci.yml` se ejecutará en cada push/PR: lint PHP, TypeScript, build y las 11 pruebas de API contra MySQL.
- Si usas GitLab, el workflow de GitHub Actions no se ejecuta, pero no afecta al despliegue.

### Flujo de trabajo con cambios

```bash
# 1. Desarrollar y probar en local
bun run dev

# 2. Comprobaciones
bun run check
bun run test:api          # con el servidor de pruebas (ver docs/PRUEBAS.md)

# 3. Regenerar la carpeta de producción
bun run build:deploy      # actualiza hostinger/public_html y el ZIP de respaldo

# 4. Commit y push (incluye fuente + carpeta de producción)
git add -A
git commit -m "feat: descripción del cambio"
git push
```

Hostinger detectará el push y desplegará automáticamente el contenido actualizado de `hostinger/public_html` en `public_html`.

> **No edites `hostinger/public_html/` a mano**: se borra y regenera en cada `bun run build:deploy`. Si cambias frontend, backend o `.htaccess`, vuelve a ejecutar el comando y commitea el resultado.

---

## 3. Preparar Hostinger (hPanel)

1. Entra a **hPanel → Sitios web** y crea o elige el dominio/subdominio donde vivirá Game Hub.
2. **PHP**: en *Administrar → Configuración de PHP* selecciona **PHP 8.1 o superior** (recomendado 8.3 u 8.4). Verifica que estén activas las extensiones:
   - `pdo_mysql`
   - `mbstring`
   - `json`
   - `openssl`
3. **SSL**: activa el certificado SSL gratuito y espera a que esté emitido. El `.htaccess` redirige a HTTPS.
4. **Base de datos MySQL**:
   - En *Bases de datos → MySQL* crea una base y un usuario.
   - Anota: nombre de la base (normalmente `uXXXXXXXX_gamehub`), usuario, contraseña y host (`localhost` para PHP en Hostinger).
   - Entra a **phpMyAdmin** de esa base e importa `backend/database/schema.sql` (pestaña *Importar* → archivo → Continuar). Debe crear 10 tablas y cargar 9 juegos en `games`.
   - Alternativa por SSH: `mysql -u USUARIO -p BASE < backend/database/schema.sql`.
5. **Configuración fuera de `public_html`**:
   - Copia el contenido de `backend/config/config.example.php` a:
     ```text
     /home/uXXXXXXXX/domains/TUDOMINIO.com/gamehub-config.php
     ```
     (un nivel por encima de `public_html`, **no** dentro).
   - Completa los datos reales:
     ```php
     <?php
     return [
         'db' => [
             'host' => 'localhost',
             'port' => 3306,
             'name' => 'uXXXXXXXX_gamehub',
             'user' => 'uXXXXXXXX_gamehub',
             'pass' => 'CONTRASENA_REAL_DE_LA_BASE',
             'charset' => 'utf8mb4',
         ],
         'app_secret' => 'CADENA_ALEATORIA_LARGA_DE_64_O_MAS_CARACTERES',
         'debug' => false,
         'rate_limits' => [
             'create_room_per_hour' => 30,
             'join_per_10_minutes' => 120,
         ],
     ];
     ```
   - Genera `app_secret` con `php -r "echo bin2hex(random_bytes(32));"` o un generador de contraseñas.
   - Guarda el archivo como **UTF-8 sin BOM**. Un BOM antes de `<?php` se imprime al inicio del JSON y rompe la API.
   - `debug` debe ser `false` en producción.
   - No subas `backend/config/config.local.php` ni `config.test.php`.

La API busca la configuración en este orden:
1. Variable de entorno `GAMEHUB_CONFIG` (si existe).
2. `api/config/config.local.php` (no se usa en producción).
3. `gamehub-config.php` dos niveles arriba de `api/` → tu carpeta de dominio.
4. `gamehub-config.php` un nivel arriba de `api/` (variante).

---

## 4. Conectar el repositorio en hPanel

1. Abre **hPanel → tu web → Avanzado → Git**.
2. Pulsa **Connect with GitHub** (o GitLab) y autoriza la aplicación de Hostinger. Si es la primera vez, instala la app de Hostinger en tu cuenta de GitHub y dale acceso solo al repositorio de Game Hub.
3. Selecciona el repositorio y pulsa siguiente.
4. Configura:
   - **Branch**: `main`
   - **Source directory**: pulsa *Change* y elige `hostinger/public_html`
   - **Deploy directory**: `public_html` (raíz del sitio)
5. Pulsa **Deploy** y espera a que termine. El historial debe mostrar el commit y estado completado.
6. A partir de ahora, cada push a `main` se despliega automáticamente. También puedes usar **Redeploy** para forzar una actualización manual.

> Si Hostinger reemplaza el contenido de `public_html`, los archivos de `gamehub-config.php` no se tocan porque están fuera de esa carpeta. La base de datos y su contenido tampoco se tocan.

---

## 5. Verificar el despliegue

1. Abre `https://TUDOMINIO.com/api/health`. Debe responder:
   ```json
   {"ok":true,"data":{"status":"ok","database":"ok","server_time":...}}
   ```
2. Abre `https://TUDOMINIO.com`: carga la página principal con el catálogo desde MySQL.
3. Prueba una sala real:
   - Crea una sala desde el celular.
   - Copia el enlace y ábrelo en otra ventana/incógnito.
   - Únete con otro apodo y avatar.
   - Inicia una partida, juega, prueba “Jugar revancha” y “Volver a la sala”.
   - Prueba “Compartir por WhatsApp”.
4. Comprueba que `https://TUDOMINIO.com/gamehub-config.php` **no** es accesible (debe dar 404).
5. Recarga una ruta interna como `https://TUDOMINIO.com/unirse/CODIGO` para confirmar que el `.htaccess` de la SPA está activo.

---

## 6. Rutas en producción (`hostinger/public_html/.htaccess`)

- Fuerza HTTPS.
- Envía `^api(/.*)?$` a `api/index.php` (conservando `REQUEST_URI`, del que la API quita `/api`).
- Deja pasar archivos y carpetas existentes (`assets/`, `favicon.svg`, fuentes).
- Cualquier otra ruta carga `index.html` para que React Router maneje `/unirse/CODIGO` y `/sala/CODIGO`.
- Añade cabeceras de seguridad, compresión y caché para assets con hash. `index.html` se sirve con `no-cache`.
- Compatible con LiteSpeed y Apache (Hostinger).

La API envía además `Cache-Control: no-store`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` y `Permissions-Policy`.

---

## 7. Respaldo manual por ZIP (alternativa)

Si no quieres usar la integración Git, `bun run build:deploy` también genera:

```text
deploy/gamehub-hostinger.zip          (ignorado por Git)
deploy/hostinger/
├── public_html/                      mismo contenido que hostinger/public_html
├── gamehub-config.example.php
├── schema.sql
└── LEEME-DESPLEGUE.txt
```

Pasos manuales:
1. Sube **el contenido** de `deploy/hostinger/public_html/` a la carpeta `public_html` del dominio (incluido `.htaccess`).
2. Crea `gamehub-config.php` un nivel arriba de `public_html` con los datos reales.
3. Importa `schema.sql` en la base MySQL.
4. Verifica `/api/health` y una sala.

---

## 8. Actualizaciones, copias de seguridad y rollback

- **Antes de actualizar**: exporta la base desde phpMyAdmin y guarda una copia de `gamehub-config.php`.
- **Actualización normal**: `bun run check` → `bun run build:deploy` → commit → push. Hostinger redeploy automáticamente.
- **Cambios de esquema**: si una versión futura modifica la base, importa los cambios SQL manualmente; el despliegue Git solo reemplaza archivos.
- **Rollback de código**: revierte el commit problemático o haz push de un commit anterior que incluya `hostinger/public_html`; Hostinger desplegará esa versión. Como alternativa, usa *Redeploy* tras revertir.
- **Rollback de datos**: restaura el volcado SQL correspondiente.
- Purga la caché de Hostinger si notas que no aparecen los cambios (los assets llevan hash, así que normalmente basta con recargar).

---

## 9. Tareas programadas, limpieza y rendimiento

- **No requiere cron.** La limpieza de salas expiradas, invitados huérfanos y ventanas de rate limit se ejecuta de forma oportunista al crear salas.
- Expiración: lobby 3 h, partida 6 h, sala cerrada visible 15 min. Una sala expirada responde `410 ROOM_CLOSED` aunque aún no se haya borrado.
- No hay WebSockets ni procesos persistentes: el sondeo AJAX llega a PHP y termina en cada petición.
- En Hostinger Unlimited el límite de procesos PHP es compartido; el diseño ligero (≈5–8 consultas por sondeo, 1,7 s en lobby) está pensado para uso familiar. Si en el futuro hay muchas salas concurrentes, conviene migrar el transporte a WebSockets/SSE (ver `docs/ARQUITECTURA.md`).

---

## 10. Bingo y restricciones de Hostinger

- **Bingo no está incluido** en el código, catálogo, base de datos, carpeta de producción ni ZIP, en cumplimiento de las restricciones publicadas por Hostinger para este tipo de juegos.
- La arquitectura es modular: los juegos son motores independientes registrados en `GameRegistry`. Si en el futuro se despliega en un alojamiento autorizado, podría añadirse un juego nuevo sin modificar salas, autenticación ni polling.
- No se incluyen apuestas, pagos, rankings globales ni chat libre.

---

## 11. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `500` con `SERVER_ERROR` en todas las rutas | Falta `gamehub-config.php` o credenciales incorrectas | Revisa que el archivo esté un nivel arriba de `public_html`, sin BOM, y que `db.host` sea `localhost`. Mira el log de errores de PHP en hPanel. |
| Caracteres raros (`\uFEFF` o `?`) antes del JSON | Archivo de configuración guardado con BOM | Vuelve a guardar `gamehub-config.php` como UTF-8 sin BOM. |
| `/api/health` da 404 | `.htaccess` no se desplegó o `mod_rewrite` no está activo | Confirma que `hostinger/public_html/.htaccess` está versionado y que el *Source directory* es `hostinger/public_html`. |
| `/sala/CODIGO` da 404 al recargar | Falta la regla SPA en `.htaccess` | Asegúrate de que `.htaccess` está en la raíz de `hostinger/public_html` y se desplegó. |
| En Hostinger se ve una versión antigua | El push no incluyó `hostinger/public_html` actualizado o hay caché | Ejecuta `bun run build:deploy`, commitea y haz push. Purga la caché de Hostinger y recarga forzado. |
| Bucle de redirección HTTPS | Proxy SSL mal detectado | En Hostinger normalmente no ocurre; si pasa, elimina temporalmente el bloque “Forzar HTTPS” de `.htaccess` (en `scripts/build-deploy.ts`), redespliega y usa la opción “Forzar HTTPS” de hPanel. |
| Error de conexión a base de datos | Host incorrecto o usuario sin permisos | En Hostinger usa `localhost`; verifica que el usuario esté asignado a la base. |
| La integración Git no aparece o no lista el repo | App de Hostinger sin permisos sobre el repositorio | En GitHub → Settings → Applications → Hostinger, concede acceso al repositorio; vuelve a *Refresh repositories*. |
| No aparecen cambios tras actualizar | Caché o commit equivocado | Revisa el historial de despliegues en hPanel (rama y commit), purga caché y recarga. |
| “Tu sesión de invitado no es válida” | `localStorage` borrado o base recreada | Vuelve a entrar desde el enlace de invitación. |
| No carga el catálogo | Base importada en otra base o `schema.sql` incompleto | Verifica que `games` tenga 9 filas y que `db.name` sea la base correcta. |

Para revisar errores PHP, en hPanel: *Avanzado → Registros de errores* o el archivo de log del dominio. La API no muestra trazas si `debug` es `false`.

---

## 12. Lista de verificación final

- [ ] Repositorio creado en GitHub/GitLab y rama `main` subida.
- [ ] CI en verde (si usas GitHub).
- [ ] En hPanel → Avanzado → Git: rama `main`, Source directory `hostinger/public_html`, Deploy directory `public_html`.
- [ ] Base MySQL creada y `backend/database/schema.sql` importado.
- [ ] `gamehub-config.php` creado fuera de `public_html`, con `debug => false` y sin BOM.
- [ ] `GET https://TUDOMINIO.com/api/health` responde `ok` y `database: ok`.
- [ ] La página principal muestra 5 juegos disponibles y 4 próximos.
- [ ] Se crea una sala desde el celular y se comparte el enlace.
- [ ] Un segundo dispositivo entra con apodo/avatar y se ve en la lista.
- [ ] Iniciar partida, jugar, finalizar, revancha y volver a la sala funcionan.
- [ ] Las reacciones y mensajes rápidos aparecen en el otro dispositivo.
- [ ] `https://TUDOMINIO.com/gamehub-config.php` no es accesible.
- [ ] No hay archivos de prueba, `config.local.php`, `config.test.php` ni `node_modules` en `public_html`.
