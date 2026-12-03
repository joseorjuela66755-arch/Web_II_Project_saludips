// src/middlewares/cita.middleware.js — Hito 3: carga la cita de :id y comprueba que el usuario pueda verla
// (el médico solo ve las suyas, el paciente solo las suyas, el personal todas). Deja la cita en req.cita.
import { buscarPorId } from '../services/citas.service.js';
import { noEncontrado, prohibido } from '../utils/errors.js';
import { puedeVerCita } from '../utils/permisos.js';

export async function cargarCitaAutorizada(req, res, next) {
  try {
    const cita = await buscarPorId(Number(req.params.id));
    if (!cita) throw noEncontrado('Cita no encontrada');
    if (!puedeVerCita(req.usuario, cita)) throw prohibido('No tienes acceso a esta cita');
    req.cita = cita;
    next();
  } catch (error) {
    next(error);
  }
}
