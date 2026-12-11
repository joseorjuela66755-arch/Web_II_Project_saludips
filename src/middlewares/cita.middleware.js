// src/middlewares/cita.middleware.js — Hito 3: carga la cita de :id y comprueba que el usuario pueda verla
// (el médico solo ve las suyas, el paciente solo las suyas, el personal todas). Deja la cita en req.cita.
// Semana 16: asyncHandler en lugar de try/catch.
import { buscarPorId } from '../services/citas.service.js';
import { noEncontrado } from '../utils/errors.js';
import { puedeVerCita } from '../utils/permisos.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const cargarCitaAutorizada = asyncHandler(async (req, res, next) => {
  const cita = await buscarPorId(Number(req.params.id));
  // Semana 14 (IDOR): una cita ajena responde 404, igual que una inexistente, para no revelar que existe
  if (!cita || !puedeVerCita(req.usuario, cita)) throw noEncontrado('Cita no encontrada');
  req.cita = cita;
  next();
});
