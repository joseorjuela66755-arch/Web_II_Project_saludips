// src/services/notificaciones.service.js — entrega final: bandeja de notificaciones y recordatorios de citas
// Canales: SISTEMA (bandeja en la app + Socket.IO), EMAIL (lo envía el microservicio notificaciones-pdf con Nodemailer; sin SMTP queda SIMULADA)
// y SMS (siempre SIMULADA: no hay proveedor contratado; el mensaje queda en la bitácora y en los logs).
import prisma from '../config/database.js';
import { noEncontrado } from '../utils/errors.js';
import { emitirNotificacion } from '../sockets/index.js';
import { enviarCorreo } from './email.service.js';
import { logger } from '../logger.js';
import { diaTexto, enmascararCelular, enmascararCorreo, fechaLarga, instanteCita } from '../utils/fechas.js';

const HORA_MS = 3600 * 1000;

// Crea una notificación en la base y la empuja en tiempo real al usuario/paciente.
// Si ya existía (mismo citaId + tipo + canal) devuelve null: un recordatorio nunca se repite.
export async function crear({ tipo, canal = 'SISTEMA', titulo, mensaje, destino = null, estado = 'SIMULADA', usuarioId = null, pacienteId = null, citaId = null }) {
  try {
    const notificacion = await prisma.notificacion.create({
      data: { tipo, canal, titulo, mensaje, destino, estado, usuarioId, pacienteId, citaId },
    });
    try {
      emitirNotificacion(notificacion);
    } catch (error) {
      logger.error({ err: error }, 'No se pudo emitir "notificacion"');
    }
    return notificacion;
  } catch (error) {
    if (error.code === 'P2002') return null; // ya enviada antes
    throw error;
  }
}

// Bandeja del usuario autenticado: las suyas y, si es paciente, las de su ficha
export async function listarMias(usuario, { soloNoLeidas = false } = {}) {
  const or = [{ usuarioId: usuario.id }];
  if (usuario.paciente) or.push({ pacienteId: usuario.paciente.id });
  return prisma.notificacion.findMany({
    where: { OR: or, ...(soloNoLeidas ? { leida: false } : {}) },
    orderBy: { creadaEn: 'desc' },
    take: 50,
  });
}

const esDelUsuario = (n, usuario) => n.usuarioId === usuario.id || (usuario.paciente && n.pacienteId === usuario.paciente.id);

export async function marcarLeida(id, usuario) {
  const n = await prisma.notificacion.findUnique({ where: { id } });
  if (!n || !esDelUsuario(n, usuario)) throw noEncontrado('Notificación no encontrada');
  return prisma.notificacion.update({ where: { id }, data: { leida: true } });
}

export async function marcarTodasLeidas(usuario) {
  const or = [{ usuarioId: usuario.id }];
  if (usuario.paciente) or.push({ pacienteId: usuario.paciente.id });
  const { count } = await prisma.notificacion.updateMany({ where: { OR: or, leida: false }, data: { leida: true } });
  return { actualizadas: count };
}

// Bitácora completa para el personal (últimos envíos por correo/SMS)
export async function bitacora({ canal } = {}) {
  return prisma.notificacion.findMany({
    where: { canal: canal ?? { in: ['EMAIL', 'SMS'] } },
    orderBy: { creadaEn: 'desc' },
    take: 100,
    include: { paciente: { select: { id: true, nombre: true } } },
  });
}

const citaParaRecordatorio = {
  include: {
    paciente: { select: { id: true, nombre: true, email: true, telefono: true, usuarioId: true, usuario: { select: { email: true } } } },
    medico: { select: { nombre: true, especialidad: true } },
  },
};

// Envía el recordatorio de UNA cita por los tres canales. Devuelve lo que se creó (lo ya enviado se omite).
export async function enviarRecordatorio(cita) {
  const p = cita.paciente;
  const correo = p.email ?? p.usuario?.email ?? null;
  const cuando = `${fechaLarga(cita.fecha)} a las ${cita.hora}`;
  const profesional = `${cita.medico.nombre}${cita.medico.especialidad ? ` (${cita.medico.especialidad})` : ''}`;
  const titulo = `Recordatorio: tienes una cita el ${diaTexto(cita.fecha)} a las ${cita.hora}`;
  const mensaje = `Hola ${p.nombre}, te recordamos tu cita #${cita.id} con ${profesional} el ${cuando}. Llega 15 minutos antes con tu documento. Si no puedes asistir, cancélala desde la app.`;
  const creadas = [];

  // 1. Correo
  let estadoCorreo = 'SIMULADA';
  if (correo) {
    try {
      const r = await enviarCorreo({ para: correo, asunto: `Recordatorio de tu cita #${cita.id} — SaludIPS`, titulo: 'Recordatorio de cita', parrafos: [mensaje] });
      estadoCorreo = r.enviado ? 'ENVIADA' : 'SIMULADA';
    } catch (error) {
      estadoCorreo = 'FALLIDA';
      logger.error({ err: error, citaId: cita.id }, 'Falló el correo de recordatorio');
    }
  }
  creadas.push(await crear({
    tipo: 'RECORDATORIO_CITA', canal: 'EMAIL', titulo, mensaje,
    destino: enmascararCorreo(correo) ?? 'sin correo registrado', estado: correo ? estadoCorreo : 'FALLIDA',
    pacienteId: p.id, citaId: cita.id,
  }));

  // 2. SMS (simulado): se registra el texto corto que recibiría el celular
  const sms = `SaludIPS: recuerda tu cita #${cita.id} el ${diaTexto(cita.fecha)} ${cita.hora} con ${cita.medico.nombre}. Para cancelar ingresa a la app.`;
  creadas.push(await crear({
    tipo: 'RECORDATORIO_CITA', canal: 'SMS', titulo: 'SMS de recordatorio', mensaje: sms,
    destino: enmascararCelular(p.telefono) ?? 'sin celular registrado', estado: p.telefono ? 'SIMULADA' : 'FALLIDA',
    pacienteId: p.id, citaId: cita.id,
  }));
  if (p.telefono) logger.info({ citaId: cita.id, destino: enmascararCelular(p.telefono) }, `SMS simulado → ${sms}`);

  // 3. Bandeja de la app (y aviso en vivo por Socket.IO)
  creadas.push(await crear({ tipo: 'RECORDATORIO_CITA', canal: 'SISTEMA', titulo, mensaje, pacienteId: p.id, citaId: cita.id }));

  return creadas.filter(Boolean);
}

// Recorre las citas PROGRAMADAS que empiezan dentro de las próximas `horas` y envía los recordatorios pendientes.
// Lo ejecuta un temporizador en server.js (cada RECORDATORIOS_INTERVALO_MS) y el botón del panel del personal.
export async function procesarRecordatorios({ horas = Number(process.env.RECORDATORIO_HORAS_ANTES ?? 24), ahora = new Date() } = {}) {
  const limite = new Date(ahora.getTime() + horas * HORA_MS);
  // Prefiltro por día en la base (con un día de margen por la zona horaria) y filtro exacto por instante en memoria
  const desde = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() - 1));
  const candidatas = await prisma.cita.findMany({
    where: { estado: 'PROGRAMADA', fecha: { gte: desde, lte: limite }, notificaciones: { none: { tipo: 'RECORDATORIO_CITA', canal: 'SISTEMA' } } },
    ...citaParaRecordatorio,
  });
  const proximas = candidatas.filter((c) => {
    const t = instanteCita(c).getTime();
    return t > ahora.getTime() && t <= limite.getTime();
  });

  let enviados = 0;
  for (const cita of proximas) {
    const creadas = await enviarRecordatorio(cita);
    if (creadas.length) enviados += 1;
  }
  if (proximas.length) logger.info({ citas: proximas.length, enviados, horas }, 'Recordatorios de citas procesados');
  return { revisadas: proximas.length, enviados, horas };
}

// Recordatorio inmediato de una cita concreta (botón "Simular recordatorio")
export async function recordatorioDeCita(citaId) {
  const cita = await prisma.cita.findUnique({ where: { id: citaId }, ...citaParaRecordatorio });
  if (!cita) throw noEncontrado('Cita no encontrada');
  const creadas = await enviarRecordatorio(cita);
  return { citaId, creadas: creadas.length, yaEnviado: creadas.length === 0, notificaciones: creadas };
}
