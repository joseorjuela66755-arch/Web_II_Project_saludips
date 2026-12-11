// src/correo.js — envío de correos con Nodemailer (movido desde el Core: src/services/email.service.js)
// Si SMTP_HOST está vacío no se envía nada y se responde { enviado: false }: el Core marca el aviso como SIMULADO.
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
export function escaparHtml(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Plantilla HTML con la marca de SaludIPS
export function plantilla(titulo, parrafos = [], enlace) {
  const boton = enlace
    ? `<p style="margin:22px 0"><a href="${escaparHtml(enlace.url)}" style="background:#0b4f9c;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none">${escaparHtml(enlace.texto)}</a></p>`
    : '';
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;border:1px solid #e3e9ef;border-radius:10px;overflow:hidden">
    <div style="background:#0b4f9c;color:#fff;padding:18px 22px;font-size:20px;font-weight:bold">✚ SaludIPS</div>
    <div style="padding:22px;color:#1d2b36;line-height:1.5">
      <h2 style="color:#0b4f9c;margin-top:0">${escaparHtml(titulo)}</h2>
      ${parrafos.map((p) => `<p>${escaparHtml(p)}</p>`).join('')}${boton}
    </div>
    <div style="background:#f2f6f9;color:#6b7c8a;font-size:12px;padding:12px 22px">Este es un mensaje automático de SaludIPS. No respondas a este correo.</div>
  </div>`;
}

// { para, asunto, titulo, parrafos[], enlace? } → { enviado: true, id } | { enviado: false, motivo }. Lanza si el SMTP falla.
export async function enviarCorreo({ para, asunto, titulo, parrafos = [], enlace }) {
  const transportador = obtenerTransporte();
  if (!transportador) return { enviado: false, motivo: 'SMTP no configurado (falta SMTP_HOST)' };
  const info = await transportador.sendMail({
    from: process.env.MAIL_FROM ?? 'SaludIPS <no-reply@saludips.co>',
    to: para,
    subject: asunto,
    text: [...parrafos, enlace ? `${enlace.texto}: ${enlace.url}` : ''].filter(Boolean).join('\n\n'),
    html: plantilla(titulo ?? asunto, parrafos, enlace),
  });
  return { enviado: true, id: info.messageId };
}
