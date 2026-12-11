// src/sockets/index.js — Hito 3: tiempo real con Socket.IO · Semana 14: CORS estricto · Semana 16: logs con pino
// El cliente se conecta con su token JWT: io(URL, { auth: { token } }). Sin token válido, la conexión se rechaza.
// Cada conexión entra a unas "salas" según quién es, y los eventos solo se envían a las salas involucradas
// (NO es un broadcast a todos: los datos de una cita son datos de salud de una persona).
import { Server } from 'socket.io';
import { obtenerUsuarioDesdeToken } from '../services/auth.service.js';
import { origenEsValido, origenesPermitidos } from '../config/cors.js';
import { logger } from '../logger.js';

let io = null;

export function iniciarSockets(servidorHttp) {
  io = new Server(servidorHttp, {
    cors: { origin: origenesPermitidos(), credentials: true },
    // Rechaza el handshake si viene de un origen no permitido (el frontend servido por la propia API sí entra)
    allowRequest: (req, callback) => {
      callback(null, origenEsValido(req.headers.origin, req.headers.host));
    },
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
    logger.info({ usuarioId: usuario.id, rol: usuario.rol, socketId: socket.id }, 'Socket conectado');
    socket.on('disconnect', (motivo) => {
      logger.debug({ usuarioId: usuario.id, socketId: socket.id, motivo }, 'Socket desconectado');
    });
  });

  return io;
}

// Salas que deben enterarse de lo que pasa con una cita: el personal, su médico y su paciente.
// Un socket que pertenece a varias salas recibe el evento una sola vez.
const salasDeLaCita = (medicoId, pacienteId) => ['rol:ADMIN', 'rol:ADMINISTRATIVO', `usuario:${medicoId}`, `paciente:${pacienteId}`];

export function emitirNuevaCita(cita) {
  if (!io) return;
  io.to(salasDeLaCita(cita.medico.id, cita.paciente.id)).emit('nueva-cita', {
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

// Cambio de estado (y posible reasignación por NO_ASISTIO): el frontend actualiza la tarjeta sin recargar
export function emitirCitaActualizada({ id, medicoId, pacienteId, estado, hora }) {
  if (!io) return;
  io.to(salasDeLaCita(medicoId, pacienteId)).emit('cita-actualizada', { id, estado, hora });
}

// Entrega final: notificación nueva para la bandeja (recordatorios, órdenes, cancelaciones, bienvenida)
export function emitirNotificacion(notificacion) {
  if (!io) return;
  const salas = [];
  if (notificacion.usuarioId) salas.push(`usuario:${notificacion.usuarioId}`);
  if (notificacion.pacienteId) salas.push(`paciente:${notificacion.pacienteId}`);
  if (!salas.length) return;
  const { id, tipo, canal, titulo, mensaje, destino, estado, leida, creadaEn, citaId } = notificacion;
  io.to(salas).emit('notificacion', { id, tipo, canal, titulo, mensaje, destino, estado, leida, creadaEn, citaId });
}
