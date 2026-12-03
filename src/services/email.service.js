// src/services/email.service.js — Hito 3: servicio externo de correo (Nodemailer + SMTP)
// Si no hay SMTP_HOST configurado, el correo se omite con un aviso en consola: agendar una cita nunca falla por el correo.
import nodemailer from 'nodemailer';

let transporte = null;

function obtenerTransporte() {
  if (!process.env.SMTP_HOST) return null;
  transporte ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true', // true solo para el puerto 465; con 587 se usa STARTTLS
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporte;
}

// Evita que un nombre como "<script>" se interprete como HTML dentro del correo
function escaparHtml(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// detallesCita: { id, fecha (Date o 'YYYY-MM-DD'), hora, tipo, pacienteNombre, medicoNombre, especialidad? }
// Devuelve { enviado: true, id } o { enviado: false, motivo }. Lanza error solo si el servidor SMTP falla.
export async function enviarConfirmacionCita(emailPaciente, detallesCita) {
  if (!emailPaciente) return { enviado: false, motivo: 'El paciente no tiene correo registrado' };

  const transportador = obtenerTransporte();
  if (!transportador) return { enviado: false, motivo: 'SMTP no configurado (falta SMTP_HOST)' };

  const dia = detallesCita.fecha instanceof Date ? detallesCita.fecha.toISOString().slice(0, 10) : String(detallesCita.fecha);
  const tipo = detallesCita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta';
  const medico = detallesCita.especialidad
    ? `${detallesCita.medicoNombre} (${detallesCita.especialidad})`
    : detallesCita.medicoNombre;

  const texto = [
    `Hola ${detallesCita.pacienteNombre},`,
    '',
    'Tu cita en SaludIPS quedó confirmada:',
    `  · Tipo: ${tipo}`,
    `  · Fecha: ${dia}`,
    `  · Hora: ${detallesCita.hora}`,
    `  · Profesional: ${medico}`,
    `  · Número de cita: ${detallesCita.id}`,
    '',
    'Si no puedes asistir, cancélala con anticipación para liberar el horario.',
  ].join('\n');

  const html = `
    <h2>Cita confirmada</h2>
    <p>Hola <strong>${escaparHtml(detallesCita.pacienteNombre)}</strong>, tu cita en SaludIPS quedó confirmada:</p>
    <ul>
      <li><strong>Tipo:</strong> ${tipo}</li>
      <li><strong>Fecha:</strong> ${escaparHtml(dia)}</li>
      <li><strong>Hora:</strong> ${escaparHtml(detallesCita.hora)}</li>
      <li><strong>Profesional:</strong> ${escaparHtml(medico)}</li>
      <li><strong>Número de cita:</strong> ${detallesCita.id}</li>
    </ul>
    <p>Si no puedes asistir, cancélala con anticipación para liberar el horario.</p>`;

  const info = await transportador.sendMail({
    from: process.env.MAIL_FROM ?? 'SaludIPS <no-reply@saludips.co>',
    to: emailPaciente,
    subject: `Confirmación de tu cita #${detallesCita.id} — SaludIPS`,
    text: texto,
    html,
  });
  return { enviado: true, id: info.messageId };
}
