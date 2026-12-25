import { defineConfig } from 'vite';

// Rutas relativas: funciona igual en local y en kelvinhe04.github.io/vuelta-al-mundo/
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
