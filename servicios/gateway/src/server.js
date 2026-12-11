// src/server.js — arranque del API Gateway (puerto 4000)
import http from 'node:http';
import { crearGateway } from './app.js';
import { logger } from './logger.js';

const { app, proxyCore, destinos } = crearGateway();
const PUERTO = Number(process.env.PORT ?? 4000);

const servidor = http.createServer(app);
// Socket.IO: la conexión WebSocket llega como "upgrade" HTTP y se reenvía al Core (solo /socket.io)
servidor.on('upgrade', (req, socket, head) => {
  if (req.url.startsWith('/socket.io')) return proxyCore.upgrade(req, socket, head);
  socket.destroy();
});

servidor.listen(PUERTO, () => {
  logger.info(`Gateway en http://localhost:${PUERTO} → core ${destinos.core} · notificaciones-pdf ${destinos.pdf}`);
});

function apagar(senal) {
  logger.info({ senal }, 'Cerrando el gateway...');
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', apagar);
process.on('SIGINT', apagar);
