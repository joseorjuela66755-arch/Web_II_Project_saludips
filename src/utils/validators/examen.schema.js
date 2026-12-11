// src/utils/validators/examen.schema.js — Semana 5/6: registrar resultado de examen sobre una cita (caso de uso "Registrar resultado de examen")
import { z } from 'zod';
import { textoLibre } from './texto.js';

export const examenSchema = z.object({
  tipoExamen: textoLibre(80).pipe(z.string().min(1)),
  resultado: textoLibre(5000).pipe(z.string().min(1)),
  recomendacionIA: textoLibre(5000).optional(),
  fechaRealizacion: z.coerce.date().optional(),
});
