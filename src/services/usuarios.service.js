// src/services/usuarios.service.js — entrega final: administración de cuentas (solo ADMIN)
// CRUD completo de médicos y del resto del personal, activar/desactivar cuentas y eliminar usuarios.
import bcrypt from 'bcryptjs';
import prisma from '../config/database.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errors.js';
import { seleccionUsuario } from './auth.service.js';
import * as cache from '../config/cache.js';

const RONDAS_HASH = 10;

// Bloque 2: cualquier cambio en un médico (crear, editar, activar/desactivar, eliminar) borra el listado en caché,
// así el selector de "Agendar cita" ve el cambio de inmediato y no 60 s después.
// (Las claves se repiten aquí para no crear una importación circular con medicos.service.js.)
const CLAVES_CACHE_MEDICOS = ['saludips:medicos:activos', 'saludips:medicos:todos'];
export async function invalidarCacheMedicos(rol) {
  if (rol === 'MEDICO') await cache.borrar(...CLAVES_CACHE_MEDICOS);
}

export async function listar({ rol, q } = {}) {
  return prisma.usuario.findMany({
    where: {
      rol: rol ?? undefined,
      ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { documento: { contains: q } }] } : {}),
    },
    select: { ...seleccionUsuario, _count: { select: { citasAtendidas: true, historiasRegistradas: true } } },
    orderBy: [{ rol: 'asc' }, { nombre: 'asc' }],
  });
}

export async function obtener(id) {
  const usuario = await prisma.usuario.findUnique({ where: { id }, select: seleccionUsuario });
  if (!usuario) throw noEncontrado('Usuario no encontrado');
  return usuario;
}

async function verificarUnicos({ email, documento }, idActual = null) {
  if (email) {
    const otro = await prisma.usuario.findUnique({ where: { email } });
    if (otro && otro.id !== idActual) throw conflicto('Ya existe un usuario con ese correo electrónico');
  }
  if (documento) {
    const otro = await prisma.usuario.findUnique({ where: { documento } });
    if (otro && otro.id !== idActual) throw conflicto('Ya existe un usuario con ese número de documento');
  }
}

// Crea personal (MEDICO, ADMINISTRATIVO o ADMIN). Los pacientes se registran solos desde "Regístrate".
export async function crear({ password, rol, ...datos }) {
  await verificarUnicos(datos);
  const usuario = await prisma.usuario.create({
    data: {
      ...datos,
      rol,
      especialidad: rol === 'MEDICO' ? datos.especialidad : null,
      registroMedico: rol === 'MEDICO' ? datos.registroMedico : null,
      passwordHash: await bcrypt.hash(password, RONDAS_HASH),
    },
    select: seleccionUsuario,
  });
  await invalidarCacheMedicos(rol);
  return usuario;
}

export async function actualizar(id, { password, ...cambios }, { soloRol } = {}) {
  const actual = await prisma.usuario.findUnique({ where: { id } });
  if (!actual || (soloRol && actual.rol !== soloRol)) throw noEncontrado(soloRol === 'MEDICO' ? 'Médico no encontrado' : 'Usuario no encontrado');
  if (actual.rol === 'PACIENTE' && cambios.rol) throw datosInvalidos('No se puede cambiar el rol de una cuenta de paciente');
  await verificarUnicos(cambios, id);
  const data = { ...cambios };
  if (password) data.passwordHash = await bcrypt.hash(password, RONDAS_HASH);
  const actualizado = await prisma.usuario.update({ where: { id }, data, select: seleccionUsuario });
  await invalidarCacheMedicos(actual.rol === 'MEDICO' ? 'MEDICO' : actualizado.rol);
  return actualizado;
}

export async function cambiarEstado(id, activo, solicitanteId) {
  if (id === solicitanteId && !activo) throw datosInvalidos('No puedes desactivar tu propia cuenta');
  await obtener(id);
  const actualizado = await prisma.usuario.update({ where: { id }, data: { activo }, select: seleccionUsuario });
  await invalidarCacheMedicos(actualizado.rol);
  return actualizado;
}

// Elimina la cuenta de la base de datos.
//  · Un médico con citas, historias u órdenes NO se puede borrar: la historia clínica debe conservarse por ley
//    (Res. 1995/1999 y 839/2017). En ese caso se responde 409 y se sugiere desactivarlo.
//  · Al borrar la cuenta de un paciente, su ficha clínica se conserva (queda sin cuenta de acceso).
export async function eliminar(id, solicitanteId, { soloRol } = {}) {
  if (id === solicitanteId) throw datosInvalidos('No puedes eliminar tu propia cuenta');
  const usuario = await prisma.usuario.findUnique({
    where: { id },
    include: { _count: { select: { citasAtendidas: true, historiasRegistradas: true, ordenesEmitidas: true } } },
  });
  if (!usuario || (soloRol && usuario.rol !== soloRol)) throw noEncontrado(soloRol === 'MEDICO' ? 'Médico no encontrado' : 'Usuario no encontrado');

  const { citasAtendidas, historiasRegistradas, ordenesEmitidas } = usuario._count;
  if (citasAtendidas + historiasRegistradas + ordenesEmitidas > 0) {
    throw conflicto(
      `No se puede eliminar: tiene ${citasAtendidas} cita(s), ${historiasRegistradas} historia(s) y ${ordenesEmitidas} orden(es) asociadas, ` +
      'que deben conservarse por norma. Desactiva la cuenta en su lugar.',
    );
  }
  await prisma.usuario.delete({ where: { id } });
  await invalidarCacheMedicos(usuario.rol);
  return { eliminado: true, id };
}
