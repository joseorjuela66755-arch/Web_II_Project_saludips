// src/services/medicos.service.js — médicos = usuarios con rol MEDICO
// GET para usuarios autenticados (selector de agendamiento: solo activos) y CRUD del ADMIN.
// Bloque 2 (Redis): el listado se guarda en caché 60 s. Se invalida cuando el ADMIN crea, edita, activa/desactiva
// o elimina un médico (ver invalidarCacheMedicos en usuarios.service.js).
import prisma from '../config/database.js';
import * as cache from '../config/cache.js';
import * as usuarios from './usuarios.service.js';

export const TTL_MEDICOS_SEGUNDOS = 60;
export const CLAVES_CACHE_MEDICOS = { activos: 'saludips:medicos:activos', todos: 'saludips:medicos:todos' };

function consultarEnBase({ incluirInactivos }) {
  return prisma.usuario.findMany({
    where: { rol: 'MEDICO', ...(incluirInactivos ? {} : { activo: true }) },
    select: { id: true, nombre: true, especialidad: true, ...(incluirInactivos ? { email: true, documento: true, tipoDocumento: true, telefono: true, registroMedico: true, activo: true, creadoEn: true } : {}) },
    orderBy: { nombre: 'asc' },
  });
}

// Devuelve { medicos, cache: 'HIT' | 'MISS' | 'OFF' }. El ADMIN (con datos de contacto) usa una clave distinta.
export async function listar({ incluirInactivos = false } = {}) {
  const clave = incluirInactivos ? CLAVES_CACHE_MEDICOS.todos : CLAVES_CACHE_MEDICOS.activos;
  const enCache = await cache.leer(clave);
  if (enCache) return { medicos: enCache, cache: 'HIT' };

  const medicos = await consultarEnBase({ incluirInactivos });
  if (cache.estadoCache() !== 'conectada') return { medicos, cache: 'OFF' };
  await cache.guardar(clave, medicos, TTL_MEDICOS_SEGUNDOS);
  return { medicos, cache: 'MISS' };
}

export const crear = (datos) => usuarios.crear({ ...datos, rol: 'MEDICO' });
export const actualizar = (id, cambios) => usuarios.actualizar(id, cambios, { soloRol: 'MEDICO' });
export const eliminar = (id, solicitanteId) => usuarios.eliminar(id, solicitanteId, { soloRol: 'MEDICO' });
