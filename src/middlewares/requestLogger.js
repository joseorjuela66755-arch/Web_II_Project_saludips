// src/middlewares/requestLogger.js — Semana 4 (logger propio) · Semana 16: ahora escribe con pino
// Registra método, URL, código y duración de cada petición. El nivel depende del resultado:
// info (2xx/3xx), warn (4xx), error (5xx). El id (X-Request-Id) lo pone el Gateway: la misma petición se sigue en sus logs y aquí.
import { logger } from '../logger.js';

export function requestLogger(req, res, next) {
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    const nivel = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[nivel](
      { id: req.headers['x-request-id'], metodo: req.method, url: req.originalUrl, estado: res.statusCode, ms: Math.round(ms), usuarioId: req.usuario?.id },
      `${req.method} ${req.originalUrl} → ${res.statusCode}`,
    );
  });
  next();
}
