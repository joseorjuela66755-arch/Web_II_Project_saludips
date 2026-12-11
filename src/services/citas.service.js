// src/services/citas.service.js — Semana 6, ampliado en Semana 7 y en el Hito 3 (correo + Socket.IO al agendar)
// Trazabilidad: docs/diagrama-secuencia.png (agendarCita valida disponibilidad del médico
// antes de crear) y docs/proceso-bpmn.png (marcar NO_ASISTIO → reasignar cita prioritaria).
// Este archivo no conoce req, res ni códigos HTTP: solo lanza errores de src/utils/errors.js.
import prisma from '../config/database.js';
import { noEncontrado, conflicto, datosInvalidos, prohibido } from '../utils/errors.js';
import { enviarConfirmacionCita } from './email.service.js';
import { emitirNuevaCita, emitirCitaActualizada } from '../sockets/index.js';
import { logger } from '../logger.js';
import * as notificaciones from './notificaciones.service.js';
import { instanteCita, diaTexto } from '../utils/fechas.js';

// Datos mínimos de las relaciones: se piden dentro de la misma consulta (include/select) para evitar N+1
const pacienteResumen = { select: { id: true, nombre: true, documento: true, epsNombre: true } };
const medicoResumen = { select: { id: true, nombre: true, especialidad: true } };
// Al agendar se pide además el correo del paciente (el de su ficha o, si no tiene, el de su cuenta) para la confirmación
const pacienteParaAgendar = {
  select: { ...pacienteResumen.select, email: true, usuario: { select: { email: true } } },
};

export async function listar({ medicoId, pacienteId, estado, fecha } = {}) {
  return prisma.cita.findMany({
    where: {
      medicoId: medicoId ?? undefined,
      pacienteId: pacienteId ?? undefined,
      estado: estado ?? undefined,
      fecha: fecha ?? undefined,
    },
    include: {
      paciente: true,
      medico: medicoResumen, // Hito 3: medico: true devolvía passwordHash
      historia: { select: { id: true } }, // entrega final: el frontend sabe si ya hay evolución registrada
      _count: { select: { ordenes: true } },
    },
    orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
  });
}

export async function buscarPorId(id) {
  return prisma.cita.findUnique({
    where: { id },
    include: { paciente: true, medico: medicoResumen, examenes: true, factura: true, historia: { select: { id: true } }, _count: { select: { ordenes: true } } },
  });
}

// Agenda de un médico: UNA consulta trae al médico y todas sus citas con los datos de cada paciente
// (sin N+1: no hay una consulta por cita).
export async function listarPorMedico(medicoId, { estado, fecha } = {}) {
  const medico = await prisma.usuario.findFirst({
    where: { id: medicoId, rol: 'MEDICO' },
    select: {
      id: true,
      nombre: true,
      especialidad: true,
      citasAtendidas: {
        where: { estado: estado ?? undefined, fecha: fecha ?? undefined },
        orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
        select: {
          id: true, fecha: true, hora: true, tipo: true, estado: true, prioridad: true,
          paciente: pacienteResumen,
        },
      },
    },
  });
  if (!medico) throw noEncontrado('Médico no encontrado');

  const { citasAtendidas, ...datosMedico } = medico;
  return { medico: datosMedico, citas: citasAtendidas };
}

// Historial de citas de un paciente: misma idea, con los datos de cada médico.
export async function listarPorPaciente(pacienteId, { estado, fecha } = {}) {
  const paciente = await prisma.paciente.findUnique({
    where: { id: pacienteId },
    select: {
      id: true,
      nombre: true,
      documento: true,
      citas: {
        where: { estado: estado ?? undefined, fecha: fecha ?? undefined },
        orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
        select: {
          id: true, fecha: true, hora: true, tipo: true, estado: true, prioridad: true,
          medico: medicoResumen,
        },
      },
    },
  });
  if (!paciente) throw noEncontrado('Paciente no encontrado');

  const { citas, ...datosPaciente } = paciente;
  return { paciente: datosPaciente, citas };
}

// Agendar una cita (transacción central del sistema).
// Reglas: (1) el médico no puede tener otra cita PROGRAMADA a la misma fecha y hora;
//         (2) el paciente no puede tener otra cita PROGRAMADA a la misma fecha y hora.
//
// Cómo se evita la doble reserva: "consultar si está libre y luego insertar" NO es seguro, porque dos
// peticiones simultáneas pueden consultar a la vez, ver "libre" las dos e insertar las dos.
// Por eso, dentro de la transacción se bloquean primero las filas del médico y del paciente
// (SELECT ... FOR UPDATE). La segunda petición espera ahí hasta que la primera termine y, cuando continúa,
// ya ve la cita recién creada y recibe 409. El bloqueo se hace SIEMPRE en el mismo orden
// (primero médico, luego paciente) para que dos transacciones nunca se esperen entre sí (deadlock).
export async function agendar({ pacienteId, medicoId, fecha, hora, tipo, prioridad }) {
  // Entrega final: no se agendan citas en el pasado (hora de Colombia)
  if (instanteCita({ fecha, hora }).getTime() <= Date.now()) throw datosInvalidos('No se pueden agendar citas en una fecha u hora que ya pasó');

  const creada = await prisma.$transaction(
    async (tx) => {
      // 1. Bloqueo del médico (y comprobación de que existe y es MEDICO)
      const medicos = await tx.$queryRaw`
        SELECT "id" FROM "usuarios" WHERE "id" = ${medicoId} AND "rol" = 'MEDICO' AND "activo" = true FOR UPDATE`;
      if (medicos.length === 0) throw datosInvalidos(`No existe un médico activo con id ${medicoId}`);

      // 2. Bloqueo del paciente (y comprobación de que existe)
      const pacientes = await tx.$queryRaw`
        SELECT "id" FROM "pacientes" WHERE "id" = ${pacienteId} FOR UPDATE`;
      if (pacientes.length === 0) throw datosInvalidos(`No existe el paciente ${pacienteId}`);

      // 3. Con ambas filas bloqueadas, la comprobación de disponibilidad es confiable
      const choqueMedico = await tx.cita.findFirst({
        where: { medicoId, fecha, hora, estado: 'PROGRAMADA' },
        select: { id: true },
      });
      if (choqueMedico) throw conflicto('El médico ya tiene una cita programada en ese horario');

      const choquePaciente = await tx.cita.findFirst({
        where: { pacienteId, fecha, hora, estado: 'PROGRAMADA' },
        select: { id: true },
      });
      if (choquePaciente) throw conflicto('El paciente ya tiene una cita programada en ese horario');

      // 4. Crear la cita (queda confirmada solo si la transacción termina bien)
      return tx.cita.create({
        data: { pacienteId, medicoId, fecha, hora, tipo, prioridad: prioridad ?? false, estado: 'PROGRAMADA' },
        include: { paciente: pacienteParaAgendar, medico: medicoResumen },
      });
    },
    { maxWait: 5000, timeout: 10000 },
  );

  // Hito 3: la transacción ya terminó (la cita existe de verdad). Recién ahora se notifica, y un fallo del
  // correo o del socket jamás deshace ni retrasa la cita.
  const { email, usuario, ...pacientePublico } = creada.paciente;
  const cita = { ...creada, paciente: { ...pacientePublico, email: email ?? usuario?.email ?? null } };
  notificarNuevaCita(cita);
  return cita;
}

// Dispara las dos notificaciones sin esperar ni propagar errores: evento 'nueva-cita' y correo de confirmación
function notificarNuevaCita(cita) {
  try {
    emitirNuevaCita(cita);
  } catch (error) {
    logger.error({ err: error, citaId: cita.id }, 'No se pudo emitir "nueva-cita"');
  }

  enviarConfirmacionCita(cita.paciente.email, {
    id: cita.id,
    fecha: cita.fecha,
    hora: cita.hora,
    tipo: cita.tipo,
    pacienteNombre: cita.paciente.nombre,
    medicoNombre: cita.medico.nombre,
    especialidad: cita.medico.especialidad,
  })
    .then((resultado) => {
      if (resultado.enviado) logger.info({ citaId: cita.id, mensajeId: resultado.id }, 'Correo de confirmación enviado');
      else logger.warn({ citaId: cita.id, motivo: resultado.motivo }, 'Correo de confirmación no enviado');
    })
    .catch((error) => logger.error({ err: error, citaId: cita.id }, 'Falló el envío del correo de confirmación'));

  // Entrega final: queda también en la bandeja del paciente
  notificaciones
    .crear({
      tipo: 'CITA_AGENDADA', canal: 'SISTEMA', pacienteId: cita.paciente.id, citaId: cita.id,
      titulo: `Cita #${cita.id} confirmada`,
      mensaje: `${cita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta'} con ${cita.medico.nombre} el ${diaTexto(cita.fecha)} a las ${cita.hora}. Te enviaremos un recordatorio por correo y SMS antes de la cita.`,
    })
    .catch((error) => logger.error({ err: error, citaId: cita.id }, 'No se pudo notificar la cita agendada'));
}

// Reto del BPMN: al marcar NO_ASISTIO, si existe una cita prioritaria posterior del mismo
// médico en el mismo día, se reasigna al horario que quedó libre.
export async function cambiarEstado(id, estado) {
  const cita = await buscarPorId(id);
  if (!cita) throw noEncontrado('Cita no encontrada');

  const actualizada = await prisma.cita.update({ where: { id }, data: { estado } });
  notificarActualizacion(actualizada);

  if (estado !== 'NO_ASISTIO') return { cita: actualizada, reasignada: null };

  const siguientePrioritaria = await prisma.cita.findFirst({
    where: {
      medicoId: cita.medicoId,
      fecha: cita.fecha,
      estado: 'PROGRAMADA',
      prioridad: true,
      hora: { gt: cita.hora },
    },
    orderBy: { hora: 'asc' },
  });

  if (!siguientePrioritaria) return { cita: actualizada, reasignada: null };

  const reasignada = await prisma.cita.update({
    where: { id: siguientePrioritaria.id },
    data: { hora: cita.hora },
  });
  notificarActualizacion(reasignada);

  return { cita: actualizada, reasignada };
}

// Aviso en tiempo real de un cambio de estado/hora; nunca rompe la operación si el socket falla
function notificarActualizacion(cita) {
  try {
    emitirCitaActualizada(cita);
  } catch (error) {
    logger.error({ err: error, citaId: cita.id }, 'No se pudo emitir "cita-actualizada"');
  }
}

// Entrega final — cancelar una cita (PATCH /api/citas/:id/cancelar).
// El paciente solo cancela las suyas, solo si siguen PROGRAMADAS y con al menos HORAS_MINIMAS de anticipación
// (configurable con CANCELACION_HORAS_MINIMAS, por defecto 2). El personal puede cancelar sin esa restricción.
export async function cancelar(cita, usuario, motivo) {
  if (cita.estado !== 'PROGRAMADA') throw conflicto(`La cita ya está ${cita.estado.replace('_', ' ').toLowerCase()} y no se puede cancelar`);
  if (usuario.rol === 'PACIENTE') {
    if (usuario.paciente?.id !== cita.pacienteId) throw prohibido('Solo puedes cancelar tus propias citas');
    const horasMinimas = Number(process.env.CANCELACION_HORAS_MINIMAS ?? 2);
    const faltanMs = instanteCita(cita).getTime() - Date.now();
    if (faltanMs < 0) throw conflicto('La cita ya pasó; no se puede cancelar');
    if (faltanMs < horasMinimas * 3600 * 1000) {
      throw conflicto(`Solo puedes cancelar con al menos ${horasMinimas} hora(s) de anticipación. Comunícate con la IPS`);
    }
  }
  const motivoFinal = motivo || (usuario.rol === 'PACIENTE' ? 'Cancelada por el paciente' : `Cancelada por ${usuario.nombre}`);
  const actualizada = await prisma.cita.update({
    where: { id: cita.id },
    data: { estado: 'CANCELADA', motivoCancelacion: motivoFinal },
    include: { paciente: pacienteResumen, medico: medicoResumen },
  });
  notificarActualizacion(actualizada);
  notificaciones
    .crear({
      tipo: 'CITA_CANCELADA', canal: 'SISTEMA', pacienteId: cita.pacienteId, citaId: cita.id,
      titulo: `Cita #${cita.id} cancelada`,
      mensaje: `Se canceló la cita del ${diaTexto(cita.fecha)} a las ${cita.hora} con ${actualizada.medico.nombre}. Motivo: ${motivoFinal}.`,
    })
    .catch((error) => logger.error({ err: error, citaId: cita.id }, 'No se pudo notificar la cancelación'));
  return actualizada;
}
