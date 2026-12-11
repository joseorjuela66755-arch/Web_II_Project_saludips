// tests/helpers/entorno.js — se importa PRIMERO en cada archivo de pruebas (antes que la app)
// Carga .env (local) y fija valores seguros para las pruebas. En CI las variables vienen del workflow.
import 'dotenv/config';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'secreto-de-test';
process.env.NOTIFICACIONES_URL = ''; // las pruebas nunca piden correos al microservicio (ni envían correos reales)
process.env.INTERNAL_API_KEY ??= 'clave-interna-de-pruebas';
process.env.RATE_LIMIT_LOGIN ??= '1000'; // el límite real (10) se prueba a mano con el bucle de curl del README
process.env.LOG_LEVEL ??= 'silent';
