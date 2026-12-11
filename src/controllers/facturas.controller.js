// src/controllers/facturas.controller.js — Semana 16: asyncHandler
import * as servicio from '../services/facturas.service.js';
import { noEncontrado } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generar = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.generar(Number(req.params.id), req.body));
});

export const obtener = asyncHandler(async (req, res) => {
  const factura = await servicio.buscarPorCita(Number(req.params.id));
  if (!factura) throw noEncontrado('Esta cita no tiene factura');
  res.json(factura);
});
