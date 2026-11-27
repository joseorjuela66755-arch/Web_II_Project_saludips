// src/utils/validators/cita.schema.js — Semana 5, ampliado en Semana 7
// Campos tomados de docs/diagrama-secuencia.png: POST /api/citas {pacienteId, medicoId, fecha, hora, tipo}
import { z } from 'zod';

const ESTADOS = ['PROGRAMADA', 'ATENDIDA', 'CANCELADA', 'NO_ASISTIO'];

// La fecha de una cita es un DÍA (YYYY-MM-DD) y se guarda a medianoche UTC. Aceptar solo ese formato
// evita que "2026-11-10" y "2026-11-10T22:00:00-05:00" terminen siendo días distintos y que la
// validación de choque de horarios (fecha + hora exactas) se pueda esquivar.
const fechaDia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha debe tener formato YYYY-MM-DD')
  .transform((texto, ctx) => {
    const fecha = new Date(`${texto}T00:00:00.000Z`);
    if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'fecha no es una fecha válida' });
      return z.NEVER;
    }
    return fecha;
  });

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora debe tener formato HH:MM');

// Cuerpo de POST /api/citas
export const citaSchema = z.object({
  pacienteId: z.number().int().positive(),
  medicoId: z.number().int().positive(),
  fecha: fechaDia,
  hora,
  tipo: z.enum(['CONSULTA', 'EXAMEN']),
  prioridad: z.boolean().optional().default(false),
});

// Cuerpo de PATCH /api/citas/:id/estado
export const citaEstadoSchema = z.object({
  estado: z.enum(ESTADOS),
});

// Query string de GET /api/citas/medico/:id y GET /api/citas/paciente/:id
export const citaFiltroSchema = z.object({
  estado: z.enum(ESTADOS).optional(),
  fecha: fechaDia.optional(),
});

// Query string de GET /api/citas
export const citaListadoSchema = z.object({
  medicoId: z.coerce.number().int().positive().optional(),
  pacienteId: z.coerce.number().int().positive().optional(),
  estado: z.enum(ESTADOS).optional(),
  fecha: fechaDia.optional(),
});
