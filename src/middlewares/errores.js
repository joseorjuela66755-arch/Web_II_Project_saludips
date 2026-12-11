// src/middlewares/errores.js — Semana 16: manejadorErrores, ÚNICO punto de salida de errores (4 parámetros, va de último)
// Historia: Semana 4 (ErrorHttp) · Semana 7 (JSON mal formado → 400) · Hito 3 (P2003 → 409)
// Regla del curso: el stack NUNCA viaja al cliente. Solo queda en los logs (pino).
//   · producción  → { error: 'Error interno del servidor' }
//   · otro entorno → { error: err.message }  (útil para depurar, sin stack)
import { ErrorHttp } from '../utils/errors.js';
import { logger } from '../logger.js';

// eslint-disable-next-line no-unused-vars
export function manejadorErrores(err, req, res, next) {
  if (res.headersSent) return next(err); // la respuesta ya salió: Express cierra la conexión

  // 1. Errores de dominio (400, 401, 403, 404, 409)
  if (err instanceof ErrorHttp) {
    return res.status(err.codigo).json({ error: err.message });
  }
  // 2. JSON mal formado en el cuerpo (lo lanza express.json)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  // 3. Otros 4xx de Express / body-parser (por ejemplo, cuerpo demasiado grande → 413)
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }
  // 4. Errores conocidos de Prisma
  if (err.code === 'P2002') {
    return res.status(409).json({ error: `Valor duplicado en el campo: ${err.meta?.target}` });
  }
  if (err.code === 'P2003') {
    return res.status(409).json({ error: 'No se puede completar la operación: hay registros relacionados' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Recurso no encontrado' });
  }

  // 5. Fallo inesperado: se registra completo (con stack, ruta y método) y al cliente solo le llega lo mínimo
  logger.error({ err, metodo: req.method, ruta: req.originalUrl, usuarioId: req.usuario?.id }, 'Error no controlado');
  const mensaje = process.env.NODE_ENV === 'production' ? 'Error interno del servidor' : err.message;
  res.status(500).json({ error: mensaje });
}
