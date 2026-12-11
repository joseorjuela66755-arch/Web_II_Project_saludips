// src/utils/validators/auth.schema.js — Hito 3: registro e inicio de sesión
// Entrega final: registro tipo portal EPS (tipo y número de documento, nombres, apellidos, celular, aceptación de
// términos y tratamiento de datos), login por correo o por documento y recuperación de contraseña.
import { z } from 'zod';
import { textoLibre } from './texto.js';
import { SEXOS, celular, documento, email, fechaNacimiento, passwordSegura, tipoDocumento } from './comunes.js';

const nombrePersona = (campo) => textoLibre(60).pipe(z.string().min(2, `${campo} es obligatorio`));

// POST /api/auth/register — registro público: siempre crea un PACIENTE (el personal lo crea el ADMIN en /api/medicos y /api/usuarios)
export const registerSchema = z
  .object({
    tipoDocumento,
    documento,
    nombres: nombrePersona('El nombre'),
    apellidos: nombrePersona('El apellido'),
    fechaNacimiento,
    sexo: z.enum(SEXOS, { errorMap: () => ({ message: 'Selecciona el sexo' }) }),
    telefono: celular,
    email,
    confirmarEmail: email,
    password: passwordSegura,
    confirmarPassword: z.string(),
    epsNombre: textoLibre(80).optional(),
    direccion: textoLibre(160).optional(),
    ciudad: textoLibre(80).optional(),
    aceptaTerminos: z.literal(true, { errorMap: () => ({ message: 'Debes aceptar los términos y condiciones' }) }),
    aceptaDatos: z.literal(true, { errorMap: () => ({ message: 'Debes autorizar el tratamiento de datos personales' }) }),
  })
  .superRefine((d, ctx) => {
    if (d.email !== d.confirmarEmail) ctx.addIssue({ code: 'custom', path: ['confirmarEmail'], message: 'Los correos no coinciden' });
    if (d.password !== d.confirmarPassword) ctx.addIssue({ code: 'custom', path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' });
  });

// POST /api/auth/login — con correo (personal) o con tipo + número de documento (como en el portal EPS)
export const loginSchema = z
  .object({
    email: email.optional(),
    tipoDocumento: tipoDocumento.optional(),
    documento: documento.optional(),
    password: z.string().min(1, 'La contraseña es obligatoria').max(72),
  })
  .superRefine((d, ctx) => {
    if (d.email) return;
    if (!d.documento) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Escribe tu correo o tu número de documento' });
    if (d.documento && !d.tipoDocumento) ctx.addIssue({ code: 'custom', path: ['tipoDocumento'], message: 'Selecciona el tipo de documento' });
  });

// POST /api/auth/olvide-password — mismo criterio: correo, o tipo + número de documento
export const olvideSchema = z
  .object({ email: email.optional(), tipoDocumento: tipoDocumento.optional(), documento: documento.optional() })
  .superRefine((d, ctx) => {
    if (d.email) return;
    if (!d.documento) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Escribe tu correo o tu número de documento' });
    if (d.documento && !d.tipoDocumento) ctx.addIssue({ code: 'custom', path: ['tipoDocumento'], message: 'Selecciona el tipo de documento' });
  });

// POST /api/auth/restablecer-password
export const restablecerSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/, 'El enlace de recuperación no es válido'),
    password: passwordSegura,
    confirmarPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmarPassword, { path: ['confirmarPassword'], message: 'Las contraseñas no coinciden' });

// PUT /api/auth/perfil — el usuario actualiza sus datos de contacto
export const perfilSchema = z
  .object({
    telefono: celular.optional(),
    direccion: textoLibre(160).optional(),
    ciudad: textoLibre(80).optional(),
    epsNombre: textoLibre(80).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, 'Envía al menos un dato para actualizar');

// PUT /api/auth/password — cambio de contraseña con sesión iniciada
export const cambiarPasswordSchema = z
  .object({
    actual: z.string().min(1, 'Escribe tu contraseña actual').max(72),
    nueva: passwordSegura,
    confirmarNueva: z.string(),
  })
  .refine((d) => d.nueva === d.confirmarNueva, { path: ['confirmarNueva'], message: 'Las contraseñas no coinciden' });
