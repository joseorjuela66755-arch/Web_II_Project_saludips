// src/services/auth.service.js — Hito 3: registro, inicio de sesión y verificación de tokens JWT
// Entrega final: registro tipo portal EPS (crea la cuenta + ficha del paciente), login por correo o por
// tipo + número de documento, cuentas inactivas, "olvidé mi contraseña" y cambio de contraseña.
// Este archivo no conoce req, res ni códigos HTTP: solo lanza errores de src/utils/errors.js.
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import prisma from '../config/database.js';
import { conflicto, datosInvalidos, noAutenticado, prohibido } from '../utils/errors.js';
import { enviarCorreo } from './email.service.js';
import * as notificaciones from './notificaciones.service.js';
import { logger } from '../logger.js';

const RONDAS_HASH = 10;
const MINUTOS_ENLACE_RECUPERACION = 30;
// Hash de relleno: si el usuario no existe igual se ejecuta bcrypt.compare, para que "usuario inexistente"
// no responda notablemente más rápido que "contraseña incorrecta" (evita enumerar usuarios).
const HASH_DE_RELLENO = bcrypt.hashSync('contraseña-que-nadie-tiene', RONDAS_HASH);

// Lo único que se devuelve de un usuario: NUNCA passwordHash ni el token de recuperación
export const seleccionUsuario = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  especialidad: true,
  tipoDocumento: true,
  documento: true,
  telefono: true,
  registroMedico: true,
  activo: true,
  creadoEn: true,
  paciente: {
    select: {
      id: true, nombre: true, tipoDocumento: true, documento: true, epsNombre: true, fechaNacimiento: true,
      telefono: true, sexo: true, direccion: true, ciudad: true, email: true,
    },
  },
};

function obtenerSecreto() {
  const secreto = process.env.JWT_SECRET;
  if (!secreto) throw new Error('Falta la variable de entorno JWT_SECRET');
  return secreto;
}

function firmarToken(usuario) {
  return jwt.sign({ rol: usuario.rol }, obtenerSecreto(), {
    subject: String(usuario.id),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1h', // con unidad: "1h", "7d"... (un número solo se interpreta en milisegundos)
  });
}

const sha256 = (texto) => createHash('sha256').update(texto).digest('hex');

export async function obtenerPerfil(id) {
  return prisma.usuario.findUnique({ where: { id }, select: seleccionUsuario });
}

// Verifica el token y devuelve el usuario ACTUAL de la base de datos (rol incluido).
// Así, si a alguien le quitan el rol, lo desactivan o lo eliminan, el token viejo deja de servir de inmediato.
export async function obtenerUsuarioDesdeToken(token) {
  const secreto = obtenerSecreto();
  let payload;
  try {
    payload = jwt.verify(token, secreto, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') throw noAutenticado('El token expiró. Inicia sesión de nuevo');
    throw noAutenticado('Token inválido');
  }
  const usuario = await obtenerPerfil(Number(payload.sub));
  if (!usuario) throw noAutenticado('El usuario de este token ya no existe');
  if (!usuario.activo) throw noAutenticado('Tu cuenta está inactiva. Comunícate con la IPS');
  return usuario;
}

// Busca la cuenta por correo, o por tipo + número de documento (de la cuenta o de la ficha del paciente)
async function buscarCuenta({ email, tipoDocumento, documento }) {
  if (email) return prisma.usuario.findUnique({ where: { email } });
  const porUsuario = await prisma.usuario.findFirst({ where: { documento, tipoDocumento } });
  if (porUsuario) return porUsuario;
  const ficha = await prisma.paciente.findFirst({ where: { documento, tipoDocumento }, select: { usuarioId: true } });
  return ficha?.usuarioId ? prisma.usuario.findUnique({ where: { id: ficha.usuarioId } }) : null;
}

// Registro público (formulario "Regístrate"): crea la cuenta PACIENTE y su ficha en una transacción.
// Si la IPS ya tenía la ficha de ese documento SIN cuenta, la cuenta se vincula solo si el correo coincide con el
// de la ficha (así nadie se apropia del historial de otra persona conociendo su número de documento).
export async function registrar(datos) {
  const { tipoDocumento, documento, nombres, apellidos, fechaNacimiento, sexo, telefono, email, password, epsNombre, direccion, ciudad } = datos;
  const nombre = `${nombres} ${apellidos}`.replace(/\s+/g, ' ').trim();
  const passwordHash = await bcrypt.hash(password, RONDAS_HASH);

  const usuario = await prisma.$transaction(async (tx) => {
    if (await tx.usuario.findUnique({ where: { email } })) throw conflicto('Ya existe una cuenta con ese correo electrónico');
    if (await tx.usuario.findUnique({ where: { documento } })) throw conflicto('Ya existe una cuenta con ese número de documento');

    const ficha = await tx.paciente.findUnique({ where: { documento } });
    if (ficha?.usuarioId) throw conflicto('Ese documento ya tiene una cuenta. Usa "Olvidé mi contraseña" si no recuerdas tus datos');
    if (ficha && ficha.email && ficha.email !== email) {
      throw conflicto('Ese documento ya está registrado en la IPS con otro correo. Acércate a la sede para actualizar tus datos');
    }

    const nuevo = await tx.usuario.create({
      data: { nombre, email, passwordHash, rol: 'PACIENTE', tipoDocumento, documento, telefono },
    });
    const datosFicha = { nombre, tipoDocumento, epsNombre, fechaNacimiento, sexo, telefono, direccion, ciudad, email, usuarioId: nuevo.id };
    if (ficha) await tx.paciente.update({ where: { id: ficha.id }, data: datosFicha });
    else await tx.paciente.create({ data: { ...datosFicha, documento } });
    return nuevo;
  });

  const perfil = await obtenerPerfil(usuario.id);
  notificaciones
    .crear({
      tipo: 'BIENVENIDA', canal: 'SISTEMA', usuarioId: usuario.id,
      titulo: `¡Bienvenido(a) a SaludIPS, ${datos.nombres}!`,
      mensaje: 'Tu cuenta quedó creada. Desde aquí puedes agendar y cancelar citas, ver tus órdenes médicas y descargar tu historia clínica.',
    })
    .catch((error) => logger.error({ err: error }, 'No se pudo crear la notificación de bienvenida'));
  return perfil;
}

export async function iniciarSesion(credenciales) {
  const usuario = await buscarCuenta(credenciales);
  const coincide = await bcrypt.compare(credenciales.password, usuario?.passwordHash ?? HASH_DE_RELLENO);
  // Mismo mensaje para "no existe" y "contraseña incorrecta"
  if (!usuario || !coincide) throw noAutenticado('Usuario o contraseña incorrectos');
  if (!usuario.activo) throw prohibido('Tu cuenta está inactiva. Comunícate con la IPS');

  return {
    token: firmarToken(usuario),
    tipo: 'Bearer',
    expiraEn: process.env.JWT_EXPIRES_IN ?? '1h',
    usuario: await obtenerPerfil(usuario.id),
  };
}

// "Olvidé mi contraseña": genera un enlace de un solo uso válido 30 minutos y lo envía por correo.
// La respuesta es SIEMPRE la misma, exista o no la cuenta (no se revela quién está registrado).
// En desarrollo, sin SMTP, el enlace se devuelve en `enlaceDemo` y se escribe en los logs para poder probar el flujo.
export async function solicitarRecuperacion(datos, urlBase) {
  const respuesta = {
    mensaje: 'Si los datos corresponden a una cuenta, enviamos un enlace al correo registrado para crear una nueva contraseña. El enlace vence en 30 minutos.',
  };
  const usuario = await buscarCuenta(datos);
  if (!usuario || !usuario.activo) return respuesta;

  const token = randomBytes(32).toString('hex');
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { resetTokenHash: sha256(token), resetTokenExpira: new Date(Date.now() + MINUTOS_ENLACE_RECUPERACION * 60 * 1000) },
  });
  const enlace = `${urlBase.replace(/\/$/, '')}/?restablecer=${token}`;

  let enviado = false;
  try {
    const r = await enviarCorreo({
      para: usuario.email,
      asunto: 'Recupera tu contraseña — SaludIPS',
      titulo: 'Crea una nueva contraseña',
      parrafos: [
        `Hola ${usuario.nombre}, recibimos una solicitud para restablecer la contraseña de tu cuenta.`,
        `El enlace vence en ${MINUTOS_ENLACE_RECUPERACION} minutos y solo se puede usar una vez. Si no fuiste tú, ignora este mensaje.`,
      ],
      enlace: { texto: 'Crear nueva contraseña', url: enlace },
    });
    enviado = r.enviado;
    if (enviado) logger.info({ usuarioId: usuario.id }, 'Correo de recuperación enviado');
  } catch (error) {
    logger.error({ err: error, usuarioId: usuario.id }, 'Falló el correo de recuperación');
  }

  // Sin SMTP (el microservicio responde enviado:false) y fuera de producción, el enlace se muestra para poder probar el flujo
  if (!enviado && process.env.NODE_ENV !== 'production') {
    logger.warn({ usuarioId: usuario.id }, `Correo no enviado (SMTP no configurado). Enlace de recuperación (solo desarrollo): ${enlace}`);
    return { ...respuesta, enlaceDemo: enlace };
  }
  return respuesta;
}

export async function restablecerPassword({ token, password }) {
  const usuario = await prisma.usuario.findFirst({
    where: { resetTokenHash: sha256(token), resetTokenExpira: { gt: new Date() } },
  });
  if (!usuario) throw datosInvalidos('El enlace no es válido o ya venció. Solicita uno nuevo');
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash: await bcrypt.hash(password, RONDAS_HASH), resetTokenHash: null, resetTokenExpira: null },
  });
  return { mensaje: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' };
}

export async function cambiarPassword(usuarioId, { actual, nueva }) {
  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
  if (!(await bcrypt.compare(actual, usuario.passwordHash))) throw datosInvalidos('La contraseña actual no es correcta');
  await prisma.usuario.update({ where: { id: usuarioId }, data: { passwordHash: await bcrypt.hash(nueva, RONDAS_HASH) } });
  return { mensaje: 'Contraseña actualizada' };
}

// El usuario actualiza sus datos de contacto (en su cuenta y, si es paciente, en su ficha)
export async function actualizarPerfil(usuario, { telefono, direccion, ciudad, epsNombre }) {
  await prisma.$transaction(async (tx) => {
    if (telefono) await tx.usuario.update({ where: { id: usuario.id }, data: { telefono } });
    if (usuario.paciente) {
      await tx.paciente.update({ where: { id: usuario.paciente.id }, data: { telefono, direccion, ciudad, epsNombre } });
    }
  });
  return obtenerPerfil(usuario.id);
}
