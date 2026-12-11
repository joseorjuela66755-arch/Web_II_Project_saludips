// src/utils/validators/clinico.schema.js — entrega final: historia clínica, órdenes médicas y cancelación de citas
import { z } from 'zod';
import { textoLibre } from './texto.js';

const textoClinico = (max = 4000) => textoLibre(max);
const opcional = (esquema) => esquema.optional().or(z.literal('').transform(() => undefined));

// POST /api/citas/:id/historia — evolución de la consulta (la diligencia el médico de la cita)
export const historiaSchema = z.object({
  motivoConsulta: textoClinico(1000).pipe(z.string().min(3, 'El motivo de consulta es obligatorio')),
  enfermedadActual: opcional(textoClinico()),
  antecedentes: opcional(textoClinico()),
  presionArterial: opcional(z.string().trim().regex(/^\d{2,3}\/\d{2,3}$/, 'La presión arterial debe tener formato 120/80')),
  frecuenciaCardiaca: z.coerce.number().int().min(20).max(250).optional(),
  temperatura: z.coerce.number().min(30).max(45).optional(),
  pesoKg: z.coerce.number().min(0.5).max(400).optional(),
  tallaCm: z.coerce.number().min(30).max(250).optional(),
  examenFisico: opcional(textoClinico()),
  diagnostico: textoClinico(2000).pipe(z.string().min(3, 'El diagnóstico es obligatorio')),
  codigoCie10: opcional(z.string().trim().toUpperCase().regex(/^[A-Z]\d{2}(\.?\d{1,2})?$/, 'Código CIE-10 no válido (ej.: J06.9)')),
  planTratamiento: opcional(textoClinico()),
  marcarAtendida: z.boolean().optional().default(true),
});

const itemOrden = z.object({
  descripcion: textoLibre(200).pipe(z.string().min(2, 'Describe el ítem')),
  cantidad: opcional(textoLibre(40)),
  indicaciones: opcional(textoLibre(400)),
});

// POST /api/citas/:id/ordenes
export const ordenSchema = z.object({
  tipo: z.enum(['MEDICAMENTO', 'LABORATORIO', 'IMAGENOLOGIA', 'REMISION', 'INCAPACIDAD']),
  items: z.array(itemOrden).min(1, 'La orden debe tener al menos un ítem').max(20),
  observaciones: opcional(textoLibre(1000)),
  vigenciaDias: z.coerce.number().int().min(1).max(180).optional().default(30),
});

// PATCH /api/citas/:id/cancelar
export const cancelarSchema = z.object({
  motivo: opcional(textoLibre(200)),
});
