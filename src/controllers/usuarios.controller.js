// src/controllers/usuarios.controller.js — administración de cuentas (solo ADMIN)
import * as servicio from '../services/usuarios.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listar = asyncHandler(async (req, res) => res.json(await servicio.listar(req.filtros)));
export const obtener = asyncHandler(async (req, res) => res.json(await servicio.obtener(Number(req.params.id))));
export const crear = asyncHandler(async (req, res) => res.status(201).json(await servicio.crear(req.body)));
export const actualizar = asyncHandler(async (req, res) => res.json(await servicio.actualizar(Number(req.params.id), req.body)));
export const cambiarEstado = asyncHandler(async (req, res) => res.json(await servicio.cambiarEstado(Number(req.params.id), req.body.activo, req.usuario.id)));
export const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(Number(req.params.id), req.usuario.id);
  res.status(204).end();
});
