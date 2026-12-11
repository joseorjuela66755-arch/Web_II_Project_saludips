// scripts/escuchar-citas.mjs — Hito 3: cliente de consola para ver el evento 'nueva-cita' en tiempo real
// Uso:  npm run escuchar -- <TOKEN_JWT>        (el token sale de POST /api/auth/login)
//       URL opcional: SOCKET_URL=http://localhost:4000
import { io } from 'socket.io-client';
import { logger } from '../src/logger.js';

const token = process.argv[2];
if (!token) {
  logger.error('Uso: npm run escuchar -- <TOKEN_JWT>');
  process.exit(1);
}

const socket = io(process.env.SOCKET_URL ?? 'http://localhost:4000', { auth: { token } });

socket.on('connect', () => logger.info('Conectado al servidor. Esperando citas nuevas...'));
socket.on('conectado', (yo) => logger.info(`Sesión: ${yo.nombre} (${yo.rol})`));
socket.on('nueva-cita', (cita) => {
  logger.info(`🔔 NUEVA CITA #${cita.id}: ${cita.paciente.nombre} con ${cita.medico.nombre} el ${String(cita.fecha).slice(0, 10)} a las ${cita.hora}`);
});
socket.on('connect_error', (error) => {
  logger.error(`No se pudo conectar: ${error.message}`);
  process.exit(1);
});
socket.on('cita-actualizada', (c) => logger.info(`Cita #${c.id} actualizada: ${c.estado} (${c.hora})`));
