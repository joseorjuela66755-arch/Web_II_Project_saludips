// src/services/historias.service.js — entrega final: historia clínica (evolución por consulta)
import prisma from '../config/database.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errors.js';
import { emitirCitaActualizada } from '../sockets/index.js';

const medicoResumen = { select: { id: true, nombre: true, especialidad: true, registroMedico: true } };

// El médico de la cita (o un ADMIN) registra la evolución. Una sola por cita. Por defecto marca la cita como ATENDIDA.
export async function registrar(cita, autor, { marcarAtendida, ...datos }) {
  if (cita.estado === 'CANCELADA') throw datosInvalidos('No se puede registrar la historia de una cita cancelada');
  const existente = await prisma.historiaClinica.findUnique({ where: { citaId: cita.id } });
  if (existente) throw conflicto('Esta cita ya tiene historia clínica registrada');

  const historia = await prisma.$transaction(async (tx) => {
    const creada = await tx.historiaClinica.create({
      data: { ...datos, pacienteId: cita.pacienteId, medicoId: cita.medicoId, citaId: cita.id },
      include: { medico: medicoResumen },
    });
    if (marcarAtendida && cita.estado === 'PROGRAMADA') {
      await tx.cita.update({ where: { id: cita.id }, data: { estado: 'ATENDIDA' } });
    }
    return creada;
  });
  if (marcarAtendida && cita.estado === 'PROGRAMADA') {
    try { emitirCitaActualizada({ id: cita.id, medicoId: cita.medicoId, pacienteId: cita.pacienteId, estado: 'ATENDIDA', hora: cita.hora }); } catch { /* el aviso en vivo nunca rompe la operación */ }
  }
  return historia;
}

// Historia clínica completa de un paciente: datos de identificación + evoluciones + órdenes
export async function historiaDePaciente(pacienteId) {
  const paciente = await prisma.paciente.findUnique({
    where: { id: pacienteId },
    select: {
      id: true, nombre: true, tipoDocumento: true, documento: true, fechaNacimiento: true, sexo: true,
      epsNombre: true, telefono: true, direccion: true, ciudad: true, email: true,
      historias: { orderBy: { fecha: 'desc' }, include: { medico: medicoResumen, cita: { select: { id: true, fecha: true, hora: true, tipo: true } } } },
      ordenes: { orderBy: { fecha: 'desc' }, include: { medico: medicoResumen } },
    },
  });
  if (!paciente) throw noEncontrado('Paciente no encontrado');
  return paciente;
}

export async function obtenerPorCita(citaId) {
  return prisma.historiaClinica.findUnique({ where: { citaId }, include: { medico: medicoResumen } });
}
