// src/middlewares/rateLimit.js — Semana 14: límites de peticiones por IP
//  · global: 300 peticiones por minuto (frena scraping y abusos)
//  · login: 10 intentos cada 15 minutos (fuerza bruta). El intento 11 responde 429.
//  · registro: 10 cada 15 minutos (creación masiva de cuentas)
// Detrás de un proxy (Railway) exige app.set('trust proxy', 1) para ver la IP real del cliente.
import { rateLimit } from 'express-rate-limit';

const MINUTO = 60 * 1000;
const opcionesBase = { standardHeaders: 'draft-7', legacyHeaders: false };

export const limiteGlobal = rateLimit({
  ...opcionesBase,
  windowMs: MINUTO,
  limit: Number(process.env.RATE_LIMIT_GLOBAL ?? 300),
  message: { error: 'Demasiadas peticiones. Intenta de nuevo en un minuto.' },
});

export const limiteLogin = rateLimit({
  ...opcionesBase,
  windowMs: 15 * MINUTO,
  limit: Number(process.env.RATE_LIMIT_LOGIN ?? 10),
  message: { error: 'Demasiados intentos de inicio de sesión. Espera 15 minutos.' },
});

export const limiteRegistro = rateLimit({
  ...opcionesBase,
  windowMs: 15 * MINUTO,
  limit: Number(process.env.RATE_LIMIT_LOGIN ?? 10),
  message: { error: 'Demasiados registros desde esta IP. Espera 15 minutos.' },
});

// Entrega final: recuperación de contraseña (contador propio, para no agotar el del registro)
export const limiteRecuperacion = rateLimit({
  ...opcionesBase,
  windowMs: 15 * MINUTO,
  limit: Number(process.env.RATE_LIMIT_LOGIN ?? 10),
  message: { error: 'Demasiadas solicitudes de recuperación. Espera 15 minutos.' },
});
