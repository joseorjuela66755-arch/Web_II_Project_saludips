// tests/helpers/redis-caido.js — simula Redis caído: apunta a un puerto donde no hay nadie escuchando.
// Se importa DESPUÉS de entorno.js y ANTES de la app.
process.env.REDIS_URL = 'redis://127.0.0.1:6399';
