// src/controllers/notificaciones.controller.js — bandeja del usuario y recordatorios (simulación correo/SMS)
import * as servicio from '../services/notificaciones.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const mias = asyncHandler(async (req, res) => {
  res.json(await servicio.listarMias(req.usuario, { soloNoLeidas: req.query.noLeidas === 'true' }));
});
export const marcarLeida = asyncHandler(async (req, res) => res.json(await servicio.marcarLeida(Number(req.params.id), req.usuario)));
export const marcarTodas = asyncHandler(async (req, res) => res.json(await servicio.marcarTodasLeidas(req.usuario)));
export const bitacora = asyncHandler(async (req, res) => res.json(await servicio.bitacora({ canal: req.query.canal })));

// POST /api/notificaciones/recordatorios/ejecutar — corre el proceso programado a demanda (personal)
export const ejecutarRecordatorios = asyncHandler(async (req, res) => {
  const horas = req.body?.horas ? Number(req.body.horas) : undefined;
  res.json(await servicio.procesarRecordatorios({ horas }));
});

// POST /api/citas/:id/recordatorio — simula el recordatorio de UNA cita (paciente dueño o personal)
export const recordatorioDeCita = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.recordatorioDeCita(req.cita.id));
});
