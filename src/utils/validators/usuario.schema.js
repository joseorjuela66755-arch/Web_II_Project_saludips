// src/utils/validators/usuario.schema.js — entrega final: el ADMIN crea y edita personal (médicos, administrativos, admins)
import { z } from 'zod';
import { textoLibre } from './texto.js';
import { celular, documento, email, passwordSegura, tipoDocumento } from './comunes.js';

const ROLES_PERSONAL = ['ADMIN', 'ADMINISTRATIVO', 'MEDICO'];

const base = {
  nombre: textoLibre(120).pipe(z.string().min(3, 'El nombre es obligatorio')),
  email,
  tipoDocumento: tipoDocumento.default('CC'),
  documento,
  telefono: celular.optional(),
  especialidad: textoLibre(80).optional(),
  registroMedico: textoLibre(30).optional(),
  activo: z.boolean().optional(),
};

// POST /api/medicos (rol fijo MEDICO) y POST /api/usuarios (rol a elegir)
export const medicoCrearSchema = z.object({
  ...base,
  password: passwordSegura,
  especialidad: textoLibre(80).pipe(z.string().min(3, 'La especialidad es obligatoria')),
  registroMedico: textoLibre(30).pipe(z.string().min(3, 'El registro médico es obligatorio')),
});

export const medicoActualizarSchema = z
  .object({ ...base, password: passwordSegura.optional() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Envía al menos un campo para actualizar');

export const usuarioCrearSchema = z
  .object({ ...base, password: passwordSegura, rol: z.enum(ROLES_PERSONAL) })
  .superRefine((d, ctx) => {
    if (d.rol === 'MEDICO' && !d.especialidad) ctx.addIssue({ code: 'custom', path: ['especialidad'], message: 'La especialidad es obligatoria para médicos' });
  });

export const usuarioActualizarSchema = z
  .object({ ...base, password: passwordSegura.optional(), rol: z.enum(ROLES_PERSONAL) })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Envía al menos un campo para actualizar');

export const usuarioEstadoSchema = z.object({ activo: z.boolean() });

export const usuarioListadoSchema = z.object({
  rol: z.enum(['ADMIN', 'ADMINISTRATIVO', 'MEDICO', 'PACIENTE']).optional(),
  q: z.string().trim().max(60).optional(),
});
