// src/services/auth.service.js — Hito 3: registro, inicio de sesión y verificación de tokens JWT
// Este archivo no conoce req, res ni códigos HTTP: solo lanza errores de src/utils/errors.js.
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../config/database.js';
import { conflicto, noAutenticado, prohibido } from '../utils/errors.js';

const RONDAS_HASH = 10;
// Hash de relleno: si el email no existe igual se ejecuta bcrypt.compare, para que responder "usuario
// inexistente" no sea notablemente más rápido que "contraseña incorrecta" (evita enumerar usuarios).
const HASH_DE_RELLENO = bcrypt.hashSync('contraseña-que-nadie-tiene', RONDAS_HASH);

// Lo único que se devuelve de un usuario: NUNCA passwordHash
const seleccionUsuario = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  especialidad: true,
  creadoEn: true,
  paciente: { select: { id: true, documento: true } },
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

export async function obtenerPerfil(id) {
  return prisma.usuario.findUnique({ where: { id }, select: seleccionUsuario });
}

// Verifica el token y devuelve el usuario ACTUAL de la base de datos (rol incluido).
// Así, si a alguien le quitan el rol o lo eliminan, el token viejo deja de servir de inmediato.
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
  return usuario;
}

// Reglas de registro:
//  · Sin token solo se puede crear un PACIENTE. Crear MEDICO, ADMINISTRATIVO o ADMIN exige un ADMIN autenticado
//    (si no, cualquiera podría hacerse administrador).
//  · Un PACIENTE nuevo crea su ficha de paciente. Si el documento ya tiene ficha, solo un ADMIN puede vincular
//    la cuenta a esa ficha (si no, cualquiera que conozca un documento vería el historial de otra persona).
export async function registrar(datos, solicitante) {
  const { nombre, email, password, rol, especialidad, documento, epsNombre, fechaNacimiento } = datos;
  const esAdmin = solicitante?.rol === 'ADMIN';

  if (rol !== 'PACIENTE' && !esAdmin) {
    throw prohibido(`Solo un ADMIN autenticado puede crear usuarios con rol ${rol}`);
  }

  const passwordHash = await bcrypt.hash(password, RONDAS_HASH);

  return prisma.$transaction(async (tx) => {
    const existente = await tx.usuario.findUnique({ where: { email } });
    if (existente) throw conflicto('Ya existe un usuario con ese email');

    const usuario = await tx.usuario.create({
      data: { nombre, email, passwordHash, rol, especialidad: rol === 'MEDICO' ? especialidad : null },
    });

    if (rol === 'PACIENTE') {
      await vincularFichaDePaciente(tx, usuario, { documento, epsNombre, fechaNacimiento }, esAdmin);
    }

    return tx.usuario.findUnique({ where: { id: usuario.id }, select: seleccionUsuario });
  });
}

async function vincularFichaDePaciente(tx, usuario, { documento, epsNombre, fechaNacimiento }, esAdmin) {
  const ficha = await tx.paciente.findUnique({ where: { documento } });

  if (!ficha) {
    await tx.paciente.create({
      data: { nombre: usuario.nombre, documento, epsNombre, fechaNacimiento, email: usuario.email, usuarioId: usuario.id },
    });
    return;
  }
  if (ficha.usuarioId) throw conflicto('Ese paciente ya tiene una cuenta de usuario');
  if (!esAdmin) {
    throw conflicto('Ya existe un paciente con ese documento. Pide a un administrador que vincule tu cuenta');
  }
  await tx.paciente.update({
    where: { id: ficha.id },
    data: { usuarioId: usuario.id, email: ficha.email ?? usuario.email },
  });
}

export async function iniciarSesion({ email, password }) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  const coincide = await bcrypt.compare(password, usuario?.passwordHash ?? HASH_DE_RELLENO);
  // Mismo mensaje para "no existe" y "contraseña incorrecta"
  if (!usuario || !coincide) throw noAutenticado('Credenciales inválidas');

  return {
    token: firmarToken(usuario),
    tipo: 'Bearer',
    expiraEn: process.env.JWT_EXPIRES_IN ?? '1h',
    usuario: await obtenerPerfil(usuario.id),
  };
}
