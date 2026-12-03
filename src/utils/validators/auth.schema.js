// src/utils/validators/auth.schema.js — Hito 3: validación de registro e inicio de sesión
import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('El email no es válido').max(120);
// bcrypt solo usa los primeros 72 bytes de la contraseña: se limita para que no haya sorpresas
const password = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'La contraseña no puede superar 72 caracteres');

export const registerSchema = z
  .object({
    nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(120),
    email,
    password,
    // Sin token solo se permite PACIENTE (lo valida el servicio); crear MEDICO/ADMIN/ADMINISTRATIVO exige un ADMIN
    rol: z.enum(['ADMIN', 'MEDICO', 'ADMINISTRATIVO', 'PACIENTE']).default('PACIENTE'),
    especialidad: z.string().trim().min(1).max(80).optional(),
    documento: z.string().trim().min(5, 'El documento debe tener al menos 5 caracteres').max(20).optional(),
    epsNombre: z.string().trim().max(80).optional(),
    fechaNacimiento: z.coerce.date().optional(),
  })
  .superRefine((datos, ctx) => {
    if (datos.rol === 'PACIENTE' && !datos.documento) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documento'], message: 'El documento es obligatorio para pacientes' });
    }
    if (datos.rol === 'MEDICO' && !datos.especialidad) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['especialidad'], message: 'La especialidad es obligatoria para médicos' });
    }
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'La contraseña es obligatoria').max(72),
});
