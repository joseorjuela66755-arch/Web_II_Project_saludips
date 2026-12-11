// src/controllers/medicos.controller.js — selector de médicos (todos los roles) y CRUD del ADMIN
import * as servicio from '../services/medicos.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// GET /api/medicos — el ADMIN ve también los inactivos y los datos de contacto.
// X-Cache: HIT (desde Redis) · MISS (desde PostgreSQL y guardado en Redis 60 s) · OFF (Redis desactivado o caído)
export const listar = asyncHandler(async (req, res) => {
  const { medicos, cache } = await servicio.listar({ incluirInactivos: req.usuario.rol === 'ADMIN' });
  res.setHeader('X-Cache', cache);
  res.json(medicos);
});

export const crear = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.crear(req.body));
});

export const actualizar = asyncHandler(async (req, res) => {
  res.json(await servicio.actualizar(Number(req.params.id), req.body));
});

export const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(Number(req.params.id), req.usuario.id);
  res.status(204).end();
});
