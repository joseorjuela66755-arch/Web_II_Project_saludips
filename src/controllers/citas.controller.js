// src/controllers/citas.controller.js — traduce HTTP <-> servicio; sin reglas de negocio
// Hito 3: aplica el alcance por rol (req.usuario lo deja verificarToken). El 401/403 por rol lo resuelven las rutas.
// Semana 16: sin try/catch; asyncHandler envía cualquier error a manejadorErrores (src/middlewares/errores.js).
import * as servicio from '../services/citas.service.js';
import { noEncontrado, prohibido } from '../utils/errors.js';
import { filtrosSegunRol, puedeVerAgendaDeMedico, puedeVerPaciente } from '../utils/permisos.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// GET /api/citas?medicoId=&pacienteId=&estado=&fecha=
// El personal ve todas; el médico solo las suyas; el paciente solo las suyas (el filtro se impone según el rol).
export const listar = asyncHandler(async (req, res) => {
  res.json(await servicio.listar(filtrosSegunRol(req.usuario, req.filtros)));
});

// GET /api/citas/medico/:id?estado=&fecha=   — un médico solo puede pedir su propia agenda
export const listarPorMedico = asyncHandler(async (req, res) => {
  const medicoId = Number(req.params.id);
  if (!puedeVerAgendaDeMedico(req.usuario, medicoId)) throw prohibido('Solo puedes ver tu propia agenda');
  res.json(await servicio.listarPorMedico(medicoId, req.filtros));
});

// GET /api/citas/paciente/:id?estado=&fecha=   — un paciente solo puede pedir su propio historial
export const listarPorPaciente = asyncHandler(async (req, res) => {
  const pacienteId = Number(req.params.id);
  if (!puedeVerPaciente(req.usuario, pacienteId)) throw noEncontrado('Paciente no encontrado'); // IDOR: 404, no 403
  res.json(await servicio.listarPorPaciente(pacienteId, req.filtros));
});

// GET /api/citas/:id — la cita ya fue cargada y autorizada por cargarCitaAutorizada
export const obtener = (req, res) => {
  res.json(req.cita);
};

// POST /api/citas  → 201 con la cita creada. Un PACIENTE solo puede agendar para sí mismo.
export const crear = asyncHandler(async (req, res) => {
  if (req.usuario.rol === 'PACIENTE' && req.usuario.paciente?.id !== req.body.pacienteId) {
    throw prohibido('Un paciente solo puede agendar citas para sí mismo');
  }
  res.status(201).json(await servicio.agendar(req.body));
});

// PATCH /api/citas/:id/estado
export const cambiarEstado = asyncHandler(async (req, res) => {
  res.json(await servicio.cambiarEstado(Number(req.params.id), req.body.estado));
});

// PATCH /api/citas/:id/cancelar — el paciente cancela la suya (con anticipación); el personal cualquiera
export const cancelar = asyncHandler(async (req, res) => {
  res.json(await servicio.cancelar(req.cita, req.usuario, req.body.motivo));
});
