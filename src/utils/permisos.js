// src/utils/permisos.js — Hito 3: reglas de "quién puede ver qué" (sin req/res: reciben el usuario autenticado)
import { prohibido } from './errors.js';

export const TODOS_LOS_ROLES = ['ADMIN', 'ADMINISTRATIVO', 'MEDICO', 'PACIENTE'];

const esPersonal = (usuario) => usuario.rol === 'ADMIN' || usuario.rol === 'ADMINISTRATIVO';

// Una cita la ve el personal, el médico que la atiende y el paciente al que pertenece.
export function puedeVerCita(usuario, cita) {
  if (esPersonal(usuario)) return true;
  if (usuario.rol === 'MEDICO') return cita.medicoId === usuario.id;
  if (usuario.rol === 'PACIENTE') return usuario.paciente?.id === cita.pacienteId;
  return false;
}

// La ficha de un paciente la ve el personal, cualquier médico y el propio paciente.
export function puedeVerPaciente(usuario, pacienteId) {
  if (esPersonal(usuario) || usuario.rol === 'MEDICO') return true;
  return usuario.rol === 'PACIENTE' && usuario.paciente?.id === pacienteId;
}

// La agenda de un médico la ve el personal y el propio médico (no otros médicos).
export function puedeVerAgendaDeMedico(usuario, medicoId) {
  if (esPersonal(usuario)) return true;
  return usuario.rol === 'MEDICO' && usuario.id === medicoId;
}

// GET /api/citas: el personal ve todo; el médico solo lo suyo; el paciente solo lo suyo.
// El filtro se IMPONE aquí, así que un ?medicoId=... o ?pacienteId=... enviado por el cliente se ignora.
export function filtrosSegunRol(usuario, filtros = {}) {
  if (usuario.rol === 'MEDICO') return { ...filtros, medicoId: usuario.id };
  if (usuario.rol === 'PACIENTE') {
    if (!usuario.paciente) throw prohibido('Tu cuenta no está vinculada a una ficha de paciente');
    return { ...filtros, pacienteId: usuario.paciente.id };
  }
  return filtros;
}

// Entrega final — historia clínica: datos sensibles (Ley 1581/2012). La ven los médicos, el ADMIN y el propio paciente.
// El personal ADMINISTRATIVO agenda y factura, pero NO accede al contenido clínico.
export function puedeVerHistoria(usuario, pacienteId) {
  if (usuario.rol === 'ADMIN' || usuario.rol === 'MEDICO') return true;
  return usuario.rol === 'PACIENTE' && usuario.paciente?.id === pacienteId;
}
