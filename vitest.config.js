// vitest.config.js — pruebas del Core (Bloque 4). Las de cada microservicio viven en su propia carpeta.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    // Los archivos comparten la misma base de datos: se ejecutan uno tras otro (equivale a --test-concurrency=1)
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Cada archivo en su propio proceso: su caché, su conexión a Prisma y sus variables de entorno no se mezclan
    pool: 'forks',
  },
});
