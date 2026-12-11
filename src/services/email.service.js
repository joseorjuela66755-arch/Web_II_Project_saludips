// src/services/email.service.js — cliente del microservicio notificaciones-pdf (antes: Nodemailer dentro del Core)
// El Core ya no habla con el servidor SMTP: le pide el envío a POST {NOTIFICACIONES_URL}/interno/correo con la clave interna.
// Si el microservicio no está configurado o no responde, el correo se omite: agendar una cita NUNCA falla por el correo.
import { logger } from '../logger.js';

const TIEMPO_MAXIMO_MS = 8000;

export const servicioCorreoConfigurado = () => Boolean(process.env.NOTIFICACIONES_URL && process.env.INTERNAL_API_KEY);

// { para, asunto, titulo, parrafos[], enlace? } → { enviado: true, id } | { enviado: false, motivo }
// Lanza solo si el microservicio respondió con error (el llamador decide si marca el aviso como FALLIDO).
export async function enviarCorreo({ para, asunto, titulo, parrafos = [], enlace }) {
  if (!para) return { enviado: false, motivo: 'Sin correo de destino' };
  if (!servicioCorreoConfigurado()) return { enviado: false, motivo: 'Servicio de notificaciones no configurado (NOTIFICACIONES_URL)' };

  let respuesta;
  try {
    respuesta = await fetch(`${process.env.NOTIFICACIONES_URL.replace(/\/$/, '')}/interno/correo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Clave-Interna': process.env.INTERNAL_API_KEY },
      body: JSON.stringify({ para, asunto, titulo, parrafos, enlace }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
  } catch (error) {
    logger.warn({ err: error.message }, 'El microservicio de notificaciones no respondió');
    return { enviado: false, motivo: 'Servicio de notificaciones no disponible' };
  }
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(`notificaciones-pdf respondió ${respuesta.status}: ${cuerpo.error ?? 'sin detalle'}`);
  return cuerpo;
}

// detallesCita: { id, fecha (Date o 'YYYY-MM-DD'), hora, tipo, pacienteNombre, medicoNombre, especialidad? }
export async function enviarConfirmacionCita(emailPaciente, detallesCita) {
  if (!emailPaciente) return { enviado: false, motivo: 'El paciente no tiene correo registrado' };
  const dia = detallesCita.fecha instanceof Date ? detallesCita.fecha.toISOString().slice(0, 10) : String(detallesCita.fecha);
  const medico = detallesCita.especialidad ? `${detallesCita.medicoNombre} (${detallesCita.especialidad})` : detallesCita.medicoNombre;
  return enviarCorreo({
    para: emailPaciente,
    asunto: `Confirmación de tu cita #${detallesCita.id} — SaludIPS`,
    titulo: 'Cita confirmada',
    parrafos: [
      `Hola ${detallesCita.pacienteNombre}, tu cita en SaludIPS quedó confirmada.`,
      `${detallesCita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta'} el ${dia} a las ${detallesCita.hora} con ${medico}. Número de cita: ${detallesCita.id}.`,
      'Si no puedes asistir, cancélala con anticipación para liberar el horario.',
    ],
  });
}
