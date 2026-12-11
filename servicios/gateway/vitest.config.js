// vitest.config.js — configuración PROPIA del microservicio. Sin este archivo, vitest sube de carpeta, encuentra el
// vitest.config.js del Core (raíz) y falla en la CI, donde solo están instaladas las dependencias de este servicio.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['tests/**/*.test.js'],
    environment: 'node',
    testTimeout: 15_000,
  },
});
