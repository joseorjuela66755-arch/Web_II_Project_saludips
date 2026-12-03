// src/sockets/index.js — Hito 3: tiempo real con Socket.IO
// El cliente se conecta con su token JWT: io(URL, { auth: { token } }). Sin token válido, la conexión se rechaza.
// Cada conexión entra a unas "salas" según quién es, y 'nueva-cita' solo se envía a las salas involucradas
// (NO es un broadcast a todos: los datos de una cita son datos de salud de una persona).
import { Server } from 'socket.io';
import { obtenerUsuarioDesdeToken } from '../services/auth.service.js';

let io = null;

export function iniciarSockets(servidorHttp) {
  io = new Server(servidorHttp, {
    cors: { origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*' },
  });

  // Autenticación del socket (se ejecuta una vez, al conectarse)
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token
        ?? socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('No autorizado: falta el token'));
      socket.data.usuario = await obtenerUsuarioDesdeToken(token);
      next();
    } catch (error) {
      next(new Error(`No autorizado: ${error.message}`));
    }
  });

  io.on('connection', (socket) => {
    const usuario = socket.data.usuario;
    socket.join(`usuario:${usuario.id}`);
    socket.join(`rol:${usuario.rol}`);
    if (usuario.paciente) socket.join(`paciente:${usuario.paciente.id}`);
    socket.emit('conectado', { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol });
    console.log(`[socket] conectado: ${usuario.nombre} (${usuario.rol})`);
  });

  return io;
}

// Avisa de una cita nueva a: ADMIN, ADMINISTRATIVO, el médico de la cita y el paciente de la cita.
// Un socket que cumple varias condiciones recibe el evento una sola vez.
export function emitirNuevaCita(cita) {
  if (!io) return;
  io.to(['rol:ADMIN', 'rol:ADMINISTRATIVO', `usuario:${cita.medico.id}`, `paciente:${cita.paciente.id}`]).emit('nueva-cita', {
    id: cita.id,
    fecha: cita.fecha,
    hora: cita.hora,
    tipo: cita.tipo,
    estado: cita.estado,
    prioridad: cita.prioridad,
    paciente: { id: cita.paciente.id, nombre: cita.paciente.nombre },
    medico: { id: cita.medico.id, nombre: cita.medico.nombre, especialidad: cita.medico.especialidad },
  });
}
