import { defineConfig } from 'vite';

// Game Canvas 2D murni (tanpa framework): Vite hanya untuk dev server,
// bundling ES module, dan hot reload.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020'
  }
});
