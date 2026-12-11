// src/logger.js — Semana 16: logger estructurado con pino
// · Desarrollo: salida legible y con colores (pino-pretty).
// · Producción (Docker/Railway): JSON de una línea por evento, listo para agregadores de logs.
// · Tests: silencioso, salvo que se defina LOG_LEVEL.
import pino from 'pino';

const entorno = process.env.NODE_ENV ?? 'development';
const esProduccion = entorno === 'production';
const esTest = entorno === 'test';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (esTest ? 'silent' : 'info'),
  base: { servicio: 'saludips-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // Nunca escribir secretos ni datos de acceso en los logs
  redact: {
    paths: ['req.headers.authorization', 'body.password', 'password', '*.password', '*.passwordHash', '*.token'],
    censor: '[OCULTO]',
  },
  transport: esProduccion || esTest
    ? undefined
    : { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,servicio' } },
});

export default logger;
