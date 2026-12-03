// src/controllers/citas.controller.js — traduce HTTP <-> servicio; sin reglas de negocio
import * as servicio from '../services/citas.service.js';
import { noEncontrado } from '../utils/errors.js';

// GET /api/citas?medicoId=&pacienteId=&estado=&fecha=   (req.filtros ya viene validado y convertido por Zod)
export async function listar(req, res, next) {
  try { res.json(await servicio.listar(req.filtros)); }
  catch (error) { next(error); }
}

// GET /api/citas/medico/:id?estado=&fecha=
export async function listarPorMedico(req, res, next) {
  try { res.json(await servicio.listarPorMedico(Number(req.params.id), req.filtros)); }
  catch (error) { next(error); }
}

// GET /api/citas/paciente/:id?estado=&fecha=
export async function listarPorPaciente(req, res, next) {
  try { res.json(await servicio.listarPorPaciente(Number(req.params.id), req.filtros)); }
  catch (error) { next(error); }
}

export async function obtener(req, res, next) {
  try {
    const cita = await servicio.buscarPorId(Number(req.params.id));
    if (!cita) throw noEncontrado('Cita no encontrada');
    res.json(cita);
  } catch (error) { next(error); }
}

// POST /api/citas  → 201 con la cita creada
export async function crear(req, res, next) {
  try { res.status(201).json(await servicio.agendar(req.body)); }
  catch (error) { next(error); }
}

export async function cambiarEstado(req, res, next) {
  try {
    const resultado = await servicio.cambiarEstado(Number(req.params.id), req.body.estado);
    res.json(resultado);
  } catch (error) { next(error); }
}
