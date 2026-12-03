// scripts/escuchar-citas.mjs — Hito 3: cliente de consola para ver el evento 'nueva-cita' en tiempo real
// Uso:  npm run escuchar -- <TOKEN_JWT>        (el token sale de POST /api/auth/login)
//       URL opcional: SOCKET_URL=http://localhost:3000
import { io } from 'socket.io-client';

const token = process.argv[2];
if (!token) {
  console.error('Uso: npm run escuchar -- <TOKEN_JWT>');
  process.exit(1);
}

const socket = io(process.env.SOCKET_URL ?? 'http://localhost:3000', { auth: { token } });

socket.on('connect', () => console.log('Conectado al servidor. Esperando citas nuevas...'));
socket.on('conectado', (yo) => console.log(`Sesión: ${yo.nombre} (${yo.rol})`));
socket.on('nueva-cita', (cita) => {
  console.log(`\n🔔 NUEVA CITA #${cita.id}: ${cita.paciente.nombre} con ${cita.medico.nombre} el ${String(cita.fecha).slice(0, 10)} a las ${cita.hora}`);
});
socket.on('connect_error', (error) => {
  console.error('No se pudo conectar:', error.message);
  process.exit(1);
});
