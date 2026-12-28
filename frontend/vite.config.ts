import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Los motores se cargan en chunks diferidos solo al abrir su juego:
    // Phaser 4 (~1,56 MB / ~418 KB gzip) y Three.js + Rapier (~4,9 MB /
    // ~1,8 MB gzip). El chunk inicial de la aplicación sigue por debajo de
    // 300 KB; este límite evita avisos por los motores ya aislados.
    chunkSizeWarningLimit: 5000,
  },
});
