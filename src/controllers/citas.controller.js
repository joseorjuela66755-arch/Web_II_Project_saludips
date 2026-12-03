// src/controllers/citas.controller.js — traduce HTTP <-> servicio; sin reglas de negocio
// Hito 3: aplica el alcance por rol (req.usuario lo deja verificarToken). El 401/403 por rol lo resuelven las rutas.
import * as servicio from '../services/citas.service.js';
import { prohibido } from '../utils/errors.js';
import { filtrosSegunRol, puedeVerAgendaDeMedico, puedeVerPaciente } from '../utils/permisos.js';

// GET /api/citas?medicoId=&pacienteId=&estado=&fecha=
// El personal ve todas; el médico solo las suyas; el paciente solo las suyas (el filtro se impone según el rol).
export async function listar(req, res, next) {
  try { res.json(await servicio.listar(filtrosSegunRol(req.usuario, req.filtros))); }
  catch (error) { next(error); }
}

// GET /api/citas/medico/:id?estado=&fecha=   — un médico solo puede pedir su propia agenda
export async function listarPorMedico(req, res, next) {
  try {
    const medicoId = Number(req.params.id);
    if (!puedeVerAgendaDeMedico(req.usuario, medicoId)) throw prohibido('Solo puedes ver tu propia agenda');
    res.json(await servicio.listarPorMedico(medicoId, req.filtros));
  } catch (error) { next(error); }
}

// GET /api/citas/paciente/:id?estado=&fecha=   — un paciente solo puede pedir su propio historial
export async function listarPorPaciente(req, res, next) {
  try {
    const pacienteId = Number(req.params.id);
    if (!puedeVerPaciente(req.usuario, pacienteId)) throw prohibido('Solo puedes ver tus propias citas');
    res.json(await servicio.listarPorPaciente(pacienteId, req.filtros));
  } catch (error) { next(error); }
}

// GET /api/citas/:id — la cita ya fue cargada y autorizada por cargarCitaAutorizada
export async function obtener(req, res) {
  res.json(req.cita);
}

// POST /api/citas  → 201 con la cita creada. Un PACIENTE solo puede agendar para sí mismo.
export async function crear(req, res, next) {
  try {
    if (req.usuario.rol === 'PACIENTE' && req.usuario.paciente?.id !== req.body.pacienteId) {
      throw prohibido('Un paciente solo puede agendar citas para sí mismo');
    }
    res.status(201).json(await servicio.agendar(req.body));
  } catch (error) { next(error); }
}

export async function cambiarEstado(req, res, next) {
  try {
    const resultado = await servicio.cambiarEstado(Number(req.params.id), req.body.estado);
    res.json(resultado);
  } catch (error) { next(error); }
}
