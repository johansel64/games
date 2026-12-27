# Carpeta de despliegue para Hostinger (Git)

`hostinger/public_html/` es la **copia de producción generada automáticamente** por:

```bash
bun run build:deploy
```

Incluye el frontend compilado (`assets/`, `index.html`), la API PHP (`api/`) y el `.htaccess` con las rutas de React Router y de la API. Está versionada porque la integración Git de Hostinger **no ejecuta build**: sirve tal cual el contenido de la carpeta que se configure como *Source directory*.

## Configuración en hPanel → Advanced → Git

| Ajuste | Valor |
|---|---|
| Branch | `main` |
| Source directory | `hostinger/public_html` |
| Deploy directory | `public_html` |

## Importante

- **No editar `hostinger/public_html/` a mano.** Se regenera con `bun run build:deploy`; si cambias frontend, backend o el esquema, vuelve a ejecutar el comando y commitea el resultado junto con el código fuente.
- **No contiene credenciales.** `gamehub-config.php` se crea directamente en el servidor, un nivel por encima de `public_html` (ver `docs/DESPLIEGUE-HOSTINGER.md`).
- `deploy/` y `deploy/gamehub-hostinger.zip` son solo un respaldo local para subida manual y están ignorados por Git.
- **Bingo familiar (etapa 8)**: revisa la sección 9 de `docs/DESPLIEGUE-HOSTINGER.md` antes de publicar. Si la política vigente de Hostinger no permite bingo, aplica la migración de catálogo y deja `bingo-familiar` en `coming_soon` en la base de datos; el resto de la plataforma sigue funcionando.
