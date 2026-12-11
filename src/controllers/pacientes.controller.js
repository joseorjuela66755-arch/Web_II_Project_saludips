// src/controllers/pacientes.controller.js — Hito 3: un PACIENTE solo puede ver su propia ficha (Semana 16: asyncHandler)
import * as servicio from '../services/pacientes.service.js';
import { noEncontrado } from '../utils/errors.js';
import { puedeVerPaciente } from '../utils/permisos.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listar = asyncHandler(async (req, res) => {
  res.json(await servicio.listar());
});

export const obtener = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  // Semana 14 (IDOR): la ficha de otra persona responde 404, igual que una inexistente
  if (!puedeVerPaciente(req.usuario, id)) throw noEncontrado('Paciente no encontrado');
  const paciente = await servicio.buscarPorId(id);
  if (!paciente) throw noEncontrado('Paciente no encontrado');
  res.json(paciente);
});

export const crear = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.crear(req.body));
});

export const actualizar = asyncHandler(async (req, res) => {
  res.json(await servicio.actualizar(Number(req.params.id), req.body));
});

export const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(Number(req.params.id));
  res.status(204).end();
});
