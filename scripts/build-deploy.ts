import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
// Carpeta versionada en Git: Hostinger la usa como "Source directory".
const gitDeployRoot = join(root, 'hostinger');
const gitPublicDir = join(gitDeployRoot, 'public_html');
// Carpeta ignorada por Git: ZIP de respaldo para subida manual.
const manualDeployRoot = join(root, 'deploy', 'hostinger');
const manualPublicDir = join(manualDeployRoot, 'public_html');

console.log('▶ Compilando frontend…');
const build = Bun.spawnSync([process.execPath, 'run', '--cwd', 'frontend', 'build'], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
});
if (build.exitCode !== 0) {
  console.error('✗ El build del frontend falló.');
  process.exit(build.exitCode ?? 1);
}

console.log('\n▶ Preparando carpeta de despliegue versionada (hostinger/public_html)…');
rmSync(gitPublicDir, { recursive: true, force: true });
mkdirSync(join(gitPublicDir, 'api'), { recursive: true });

// 1. Frontend compilado
cpSync(join(root, 'frontend', 'dist'), gitPublicDir, { recursive: true, force: true });

// 2. API PHP (mismo código que backend/, con api/ como raíz del backend)
cpSync(join(root, 'backend', 'public', 'index.php'), join(gitPublicDir, 'api', 'index.php'));
cpSync(join(root, 'backend', 'src'), join(gitPublicDir, 'api', 'src'), { recursive: true, force: true });

// 3. Reglas de Apache / LiteSpeed
const htaccess = `# Game Hub · Hostinger (LiteSpeed / Apache)
Options -Indexes
DirectoryIndex index.html

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Forzar HTTPS (Hostinger ofrece SSL gratuito; actívalo en hPanel)
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

  # Bloquear metadatos de Git si Hostinger crea .git en public_html
  RewriteRule ^[.]git(/.*)?$ - [F,L]

  # API REST -> public_html/api/index.php (sin bucles si ya es index.php)
  RewriteCond %{REQUEST_URI} !^/api/index\\.php$
  RewriteRule ^api(/.*)?$ api/index.php [QSA,L]

  # Archivos y directorios existentes
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]

  # React Router: cualquier otra ruta carga la aplicación
  RewriteRule ^ index.html [L]
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
  <FilesMatch "\\.(woff2|css|js)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "index\\.html$">
    Header set Cache-Control "no-cache, must-revalidate"
  </FilesMatch>
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/plain text/css text/javascript application/javascript application/json image/svg+xml
</IfModule>
`;
writeFileSync(join(gitPublicDir, '.htaccess'), htaccess, 'utf8');

// 4. Copia de respaldo para subida manual por ZIP (ignorada por Git)
console.log('▶ Generando ZIP de respaldo en deploy/ (ignorado por Git)…');
rmSync(manualDeployRoot, { recursive: true, force: true });
mkdirSync(manualDeployRoot, { recursive: true });
cpSync(gitPublicDir, manualPublicDir, { recursive: true, force: true });
cpSync(join(root, 'backend', 'database', 'schema.sql'), join(manualDeployRoot, 'schema.sql'));
cpSync(
  join(root, 'backend', 'config', 'config.example.php'),
  join(manualDeployRoot, 'gamehub-config.example.php'),
);

const manualReadme = `GAME HUB · PAQUETE MANUAL PARA HOSTINGER (RESPALDO)
===================================================

La vía recomendada es desplegar desde Git usando como Source directory:
  hostinger/public_html

Este ZIP es solo un respaldo para subida manual:
  public_html/                  -> subir TODO el contenido a la carpeta public_html del dominio
  gamehub-config.example.php    -> copiar como gamehub-config.php UN NIVEL ARRIBA de public_html
  schema.sql                    -> importar en la base de datos MySQL desde hPanel/phpMyAdmin

Pasos manuales:
  1. En hPanel crea una base de datos MySQL y un usuario; anota nombre, usuario, contraseña y host (localhost).
  2. Sube el contenido de public_html/ a la carpeta public_html de tu dominio o subdominio.
  3. Copia gamehub-config.example.php a /home/uXXXXXXX/domains/TUDOMINIO/gamehub-config.php
     (junto a public_html, NO dentro) y completa db.name, db.user, db.pass y app_secret.
     Guarda el archivo como UTF-8 sin BOM.
  4. En phpMyAdmin importa schema.sql en la base de datos creada.
  5. En hPanel selecciona PHP 8.1 o superior (recomendado 8.3/8.4) y activa SSL.
  6. Abre https://TUDOMINIO/api/health -> debe responder {"ok":true,...,"database":"ok"}.
  7. Abre https://TUDOMINIO y crea una sala de prueba.

Guía completa: docs/DESPLIEGUE-HOSTINGER.md
`;
writeFileSync(join(manualDeployRoot, 'LEEME-DESPLEGUE.txt'), manualReadme, 'utf8');

const zipPath = join(root, 'deploy', 'gamehub-hostinger.zip');
if (existsSync(zipPath)) rmSync(zipPath, { force: true });
const tar = Bun.spawnSync(
  ['tar', '-a', '-cf', zipPath, '-C', manualDeployRoot, 'public_html', 'gamehub-config.example.php', 'schema.sql', 'LEEME-DESPLEGUE.txt'],
  { stdout: 'pipe', stderr: 'pipe' },
);
const zipOk = tar.exitCode === 0 && existsSync(zipPath);

console.log('\n✓ Despliegue generado:');
console.log('  - Git (versionado):   hostinger/public_html  ← Source directory en Hostinger');
console.log('  - Respaldo manual:    deploy/hostinger/');
if (zipOk) console.log('  - ZIP de respaldo:    deploy/gamehub-hostinger.zip (ignorado por Git)');
else console.log('  - (No se pudo generar el ZIP; usa hostinger/public_html o la carpeta deploy/hostinger).');
