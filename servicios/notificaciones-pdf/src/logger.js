// src/logger.js — logs estructurados con pino (legibles con pino-pretty en desarrollo, JSON en producción, mudos en pruebas)
import pino from 'pino';

const entorno = process.env.NODE_ENV ?? 'development';
const esProduccion = entorno === 'production';
const esTest = entorno === 'test';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (esTest ? 'silent' : 'info'),
  base: { servicio: 'notificaciones-pdf' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: { paths: ['req.headers.authorization', 'headers.authorization', 'clave'], censor: '[OCULTO]' },
  transport: esProduccion || esTest
    ? undefined
    : { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' } },
});
