// src/utils/validators/paciente.schema.js — Semana 5 · Hito 3 (email) · Entrega final (datos tipo EPS)
import { z } from 'zod';
import { textoLibre } from './texto.js';
import { SEXOS, celular, documento, fechaNacimiento, tipoDocumento } from './comunes.js';

export const pacienteSchema = z.object({
  nombre: textoLibre(120).pipe(z.string().min(1, 'El nombre es obligatorio')),
  tipoDocumento: tipoDocumento.default('CC'),
  documento,
  epsNombre: textoLibre(80).optional(),
  email: z.string().trim().toLowerCase().email('El email no es válido').max(120).optional(),
  fechaNacimiento: fechaNacimiento.optional(),
  telefono: celular.optional(),
  sexo: z.enum(SEXOS).optional(),
  direccion: textoLibre(160).optional(),
  ciudad: textoLibre(80).optional(),
});

export const pacienteActualizarSchema = pacienteSchema.partial();
