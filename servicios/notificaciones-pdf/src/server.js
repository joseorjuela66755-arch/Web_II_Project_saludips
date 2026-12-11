// src/server.js — arranque del microservicio notificaciones-pdf (puerto 4002)
import app from './app.js';
import { logger } from './logger.js';

if (!process.env.INTERNAL_API_KEY) {
  logger.warn('INTERNAL_API_KEY no está definida: el Core no podrá pedir correos (POST /interno/correo responderá 401)');
}

const PUERTO = Number(process.env.PORT ?? 4002);
const servidor = app.listen(PUERTO, () => {
  logger.info(`notificaciones-pdf en http://localhost:${PUERTO} · Core: ${process.env.CORE_URL ?? 'http://localhost:4001'} · SMTP: ${process.env.SMTP_HOST ? 'configurado' : 'simulado'}`);
});

function apagar(senal) {
  logger.info({ senal }, 'Cerrando notificaciones-pdf...');
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', apagar);
process.on('SIGINT', apagar);
