// src/controllers/tablero.controller.js
import { resumen } from '../services/tablero.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const obtener = asyncHandler(async (req, res) => res.json(await resumen(req.usuario)));
