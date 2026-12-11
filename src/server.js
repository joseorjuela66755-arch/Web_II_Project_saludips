// src/server.js — Semana 4: punto de arranque · Hito 3: HTTP compartido con Socket.IO · Semana 16: pino + cierre ordenado
// Entrega final: Core en el puerto 4001 detrás del Gateway, con caché Redis
import 'dotenv/config';
import http from 'node:http';
import app from './app.js';
import prisma from './config/database.js';
import { iniciarSockets } from './sockets/index.js';
import { logger } from './logger.js';
import { procesarRecordatorios } from './services/notificaciones.service.js';
import { iniciarCache, cerrarCache } from './config/cache.js';

if (!process.env.JWT_SECRET) {
  logger.fatal('Falta JWT_SECRET en el archivo .env (copia .env.example y define una clave larga y aleatoria).');
  process.exit(1);
}

// Bloque 1: el Core corre INTERNAMENTE en el 4001; desde afuera se entra por el Gateway (4000)
const PUERTO = Number(process.env.PORT ?? 4001);
iniciarCache();

// Socket.IO necesita el servidor HTTP de Node (no solo la app de Express) para compartir el mismo puerto
const servidor = http.createServer(app);
iniciarSockets(servidor);

servidor.listen(PUERTO, () => {
  logger.info(`SaludIPS Core en http://localhost:${PUERTO} · interfaz: / · docs: /api-docs · Socket.IO activo · Redis: ${process.env.REDIS_URL ? 'configurado' : 'desactivado'}`);
});

// Entrega final: recordatorios automáticos. Cada RECORDATORIOS_INTERVALO_MS (5 min por defecto) se revisan las citas
// que empiezan dentro de RECORDATORIO_HORAS_ANTES (24 h) y se envía el recordatorio por correo, SMS (simulado) y app.
const INTERVALO_RECORDATORIOS = Number(process.env.RECORDATORIOS_INTERVALO_MS ?? 5 * 60 * 1000);
async function revisarRecordatorios() {
  try {
    await procesarRecordatorios();
  } catch (error) {
    logger.error({ err: error }, 'Falló el proceso de recordatorios');
  }
}
let temporizadorRecordatorios = null;
if (INTERVALO_RECORDATORIOS > 0) {
  setTimeout(revisarRecordatorios, 15_000).unref();
  temporizadorRecordatorios = setInterval(revisarRecordatorios, INTERVALO_RECORDATORIOS);
  temporizadorRecordatorios.unref();
}

// Docker y Railway envían SIGTERM al detener/redeplegar: se cierran conexiones antes de salir
function apagar(senal) {
  logger.info({ senal }, 'Cerrando el servidor...');
  if (temporizadorRecordatorios) clearInterval(temporizadorRecordatorios);
  servidor.close(async () => {
    await Promise.all([prisma.$disconnect(), cerrarCache()]);
    logger.info('Servidor detenido');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', apagar);
process.on('SIGINT', apagar);

process.on('unhandledRejection', (razon) => logger.error({ err: razon }, 'Promesa rechazada sin manejar'));
