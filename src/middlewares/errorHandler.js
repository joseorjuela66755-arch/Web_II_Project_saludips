// src/middlewares/errorHandler.js — manejador de errores centralizado (4 parámetros, siempre al final)
// Semana 7: se agrega el caso de JSON mal formado, que antes terminaba en 500.
// Hito 3: se agrega P2003 (borrar algo que otros registros referencian) como 409 en lugar de 500.
import { ErrorHttp } from '../utils/errors.js';

export function errorHandler(err, req, res, next) {
  if (err instanceof ErrorHttp) {
    return res.status(err.codigo).json({ error: err.message });
  }
  // JSON mal formado en el cuerpo (lo lanza express.json): error del cliente, no del servidor
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  // Otros errores HTTP 4xx de Express (por ejemplo, cuerpo demasiado grande)
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }
  // Errores conocidos de Prisma: violación de restricción única
  if (err.code === 'P2002') {
    return res.status(409).json({ error: `Valor duplicado en el campo: ${err.meta?.target}` });
  }
  if (err.code === 'P2003') {
    return res.status(409).json({ error: 'No se puede completar la operación: hay registros relacionados' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Recurso no encontrado' });
  }
  console.error('Error no controlado:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
}
