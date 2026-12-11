// src/controllers/examenes.controller.js — Semana 16: asyncHandler
import * as servicio from '../services/examenes.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const registrar = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.registrar(Number(req.params.id), req.body));
});

export const listarPorCita = asyncHandler(async (req, res) => {
  res.json(await servicio.listarPorCita(Number(req.params.id)));
});
