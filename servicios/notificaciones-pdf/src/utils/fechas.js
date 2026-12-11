// src/utils/fechas.js — fechas en hora de Colombia (UTC-5). Copia de la utilidad del Core: el microservicio no comparte código
// con él (cada servicio se despliega solo). La cita guarda el DÍA a medianoche UTC y la hora "HH:MM" local.
const DESFASE_COLOMBIA_HORAS = 5;

export function instanteCita({ fecha, hora }) {
  const dia = new Date(fecha);
  const [hh, mm] = String(hora).split(':').map(Number);
  return new Date(Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth(), dia.getUTCDate(), hh + DESFASE_COLOMBIA_HORAS, mm));
}

export const diaTexto = (fecha) => new Date(fecha).toISOString().slice(0, 10);

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// "15 de diciembre de 2026"
export function fechaLarga(fecha) {
  const d = new Date(fecha);
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

// Fecha y hora actuales de Colombia como texto "2026-12-15 09:30"
export function ahoraColombiaTexto(fecha = new Date()) {
  const local = new Date(fecha.getTime() - DESFASE_COLOMBIA_HORAS * 3600 * 1000);
  return local.toISOString().slice(0, 16).replace('T', ' ');
}

export function edad(fechaNacimiento, referencia = new Date()) {
  if (!fechaNacimiento) return null;
  const n = new Date(fechaNacimiento);
  let anios = referencia.getUTCFullYear() - n.getUTCFullYear();
  const m = referencia.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && referencia.getUTCDate() < n.getUTCDate())) anios -= 1;
  return anios;
}

// Enmascara datos de contacto para mostrarlos en la bitácora: l***@correo.com · 310***1234
export function enmascararCorreo(correo) {
  if (!correo) return null;
  const [usuario, dominio] = correo.split('@');
  return `${usuario.slice(0, 1)}***@${dominio}`;
}
export function enmascararCelular(celular) {
  if (!celular) return null;
  return `${celular.slice(0, 3)}***${celular.slice(-4)}`;
}
