// src/utils/errors.js — Semana 4/5: error semántico único para toda la app (Hito 3: se agregan 401 y 403)
export class ErrorHttp extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export const noEncontrado = (m = 'Recurso no encontrado') => new ErrorHttp(404, m);
export const conflicto = (m = 'Conflicto con el estado actual') => new ErrorHttp(409, m);
export const datosInvalidos = (m = 'Datos inválidos') => new ErrorHttp(400, m);
// Hito 3: 401 = no sabemos quién eres (falta token o es inválido); 403 = sabemos quién eres, pero no puedes hacerlo
export const noAutenticado = (m = 'No autenticado') => new ErrorHttp(401, m);
export const prohibido = (m = 'No tienes permiso para realizar esta acción') => new ErrorHttp(403, m);
