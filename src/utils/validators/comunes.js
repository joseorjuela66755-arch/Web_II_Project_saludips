// src/utils/validators/comunes.js — piezas reutilizables de validación (entrega final)
import { z } from 'zod';

export const TIPOS_DOCUMENTO = ['CC', 'TI', 'RC', 'CE', 'PA', 'PEP', 'CD'];
export const SEXOS = ['FEMENINO', 'MASCULINO', 'OTRO'];

export const email = z.string().trim().toLowerCase().email('El correo electrónico no es válido').max(120);

// bcrypt solo usa los primeros 72 bytes: se limita para que no haya sorpresas.
// Política de la entrega final: mínimo 8 caracteres con mayúscula, minúscula y número.
export const passwordSegura = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'La contraseña no puede superar 72 caracteres')
  .regex(/[A-Z]/, 'La contraseña debe tener al menos una letra mayúscula')
  .regex(/[a-z]/, 'La contraseña debe tener al menos una letra minúscula')
  .regex(/\d/, 'La contraseña debe tener al menos un número');

export const tipoDocumento = z.enum(TIPOS_DOCUMENTO, { errorMap: () => ({ message: 'Tipo de documento no válido' }) });

// Número de documento: solo letras y números (el pasaporte puede tener letras), 5 a 20 caracteres
export const documento = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{5,20}$/, 'El número de documento debe tener entre 5 y 20 caracteres, sin puntos ni espacios');

// Celular colombiano: 10 dígitos que empiezan por 3 (se aceptan espacios y el prefijo +57)
export const celular = z
  .string()
  .trim()
  .transform((t) => t.replace(/[\s-]/g, '').replace(/^\+?57/, ''))
  .pipe(z.string().regex(/^3\d{9}$/, 'El celular debe tener 10 dígitos y empezar por 3'));

// Fecha de nacimiento: día válido, en el pasado y con edad máxima razonable
export const fechaNacimiento = z.coerce
  .date({ errorMap: () => ({ message: 'La fecha de nacimiento no es válida' }) })
  .refine((f) => f < new Date(), 'La fecha de nacimiento debe estar en el pasado')
  .refine((f) => f.getFullYear() > 1900, 'La fecha de nacimiento no es válida');
