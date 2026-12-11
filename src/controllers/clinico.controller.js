// src/controllers/clinico.controller.js — historia clínica y órdenes médicas
// Los PDF los genera el microservicio notificaciones-pdf (GET /pdf/... por el Gateway), que pide estos mismos JSON con el token del usuario.
import * as historias from '../services/historias.service.js';
import * as ordenes from '../services/ordenes.service.js';
import { noEncontrado, prohibido } from '../utils/errors.js';
import { puedeVerHistoria } from '../utils/permisos.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// Solo el médico de la cita o un ADMIN diligencian la historia y emiten órdenes
function exigirMedicoDeLaCita(usuario, cita) {
  if (usuario.rol === 'ADMIN') return;
  if (usuario.rol === 'MEDICO' && cita.medicoId === usuario.id) return;
  throw prohibido('Solo el médico de la cita puede registrar la historia clínica o emitir órdenes');
}

// La historia de un paciente ajeno responde 404 (IDOR), igual que una inexistente
function exigirAccesoHistoria(usuario, pacienteId) {
  if (!puedeVerHistoria(usuario, pacienteId)) throw noEncontrado('Paciente no encontrado');
}

// POST /api/citas/:id/historia
export const registrarHistoria = asyncHandler(async (req, res) => {
  exigirMedicoDeLaCita(req.usuario, req.cita);
  res.status(201).json(await historias.registrar(req.cita, req.usuario, req.body));
});

// GET /api/citas/:id/historia
export const historiaDeCita = asyncHandler(async (req, res) => {
  exigirAccesoHistoria(req.usuario, req.cita.pacienteId);
  const historia = await historias.obtenerPorCita(req.cita.id);
  if (!historia) throw noEncontrado('Esta cita aún no tiene historia clínica');
  res.json(historia);
});

// POST /api/citas/:id/ordenes
export const emitirOrden = asyncHandler(async (req, res) => {
  exigirMedicoDeLaCita(req.usuario, req.cita);
  res.status(201).json(await ordenes.emitir(req.cita, req.body));
});

// GET /api/pacientes/:id/historia (también lo consume el microservicio de PDF)
export const historiaPaciente = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  exigirAccesoHistoria(req.usuario, id);
  res.json(await historias.historiaDePaciente(id));
});

// GET /api/pacientes/:id/ordenes
export const ordenesPaciente = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  exigirAccesoHistoria(req.usuario, id);
  res.json(await ordenes.listarPorPaciente(id));
});

// GET /api/ordenes/:id (también lo consume el microservicio de PDF)
async function ordenAutorizada(req) {
  const orden = await ordenes.obtener(Number(req.params.id));
  exigirAccesoHistoria(req.usuario, orden.pacienteId);
  return orden;
}

export const obtenerOrden = asyncHandler(async (req, res) => {
  res.json(await ordenAutorizada(req));
});
