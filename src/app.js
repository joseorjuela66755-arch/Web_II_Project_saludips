// src/app.js — Semana 4: ensamblaje de la app Express por capas · Hito 3: auth
// Semana 10: frontend en public/ · Semana 14: helmet, CORS con lista blanca, rate limit global y de login
// Semana 15: /salud · Semana 16: logs con pino, Swagger en /api-docs, manejadorErrores al final
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import authRouter from './routes/auth.routes.js';
import pacientesRouter from './routes/pacientes.routes.js';
import citasRouter from './routes/citas.routes.js';
import medicosRouter from './routes/medicos.routes.js';
import usuariosRouter from './routes/usuarios.routes.js';
import ordenesRouter from './routes/ordenes.routes.js';
import notificacionesRouter from './routes/notificaciones.routes.js';
import tableroRouter from './routes/tablero.routes.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { manejadorErrores } from './middlewares/errores.js';
import { limiteGlobal } from './middlewares/rateLimit.js';
import { openapi } from './docs/openapi.js';
import { opcionesCors } from './config/cors.js';
import { logger } from './logger.js';
import { estadoCache } from './config/cache.js';

const directorioActual = path.dirname(fileURLToPath(import.meta.url));
const CARPETA_PUBLICA = path.join(directorioActual, '..', 'public');
const entorno = process.env.NODE_ENV ?? 'development';
const esProduccion = entorno === 'production';

// CSP sin 'unsafe-inline' para scripts: se autoriza SOLO el <script> embebido de public/index.html por su hash SHA-256.
// Si alguien inyectara otro script en la página, el navegador lo bloquearía.
function hashesDeScriptsEmbebidos() {
  try {
    const html = readFileSync(path.join(CARPETA_PUBLICA, 'index.html'), 'utf8');
    return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
      .map(([, codigo]) => `'sha256-${createHash('sha256').update(codigo, 'utf8').digest('base64')}'`);
  } catch {
    logger.warn('No se encontró public/index.html: la interfaz gráfica no estará disponible');
    return [];
  }
}

const app = express();
app.disable('x-powered-by');

// Detrás del proxy de Railway/Docker la IP real viene en X-Forwarded-For (lo necesita el rate limit)
const saltosProxy = Number(process.env.TRUST_PROXY ?? (esProduccion ? 1 : 0));
if (saltosProxy > 0) app.set('trust proxy', saltosProxy);

// --- Seguridad (Semana 14) ---
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", ...hashesDeScriptsEmbebidos()],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      frameSrc: ["'self'", 'blob:'], // vista previa de los PDF dentro de la app
      connectSrc: ["'self'", 'ws:', 'wss:'],
      objectSrc: ["'self'", 'blob:'], // visor de PDF del navegador para historias y órdenes
      frameAncestors: ["'self'"],
      // Railway ya sirve todo por HTTPS; se desactiva para que el stack en Docker (http://localhost) no rompa la página
      upgradeInsecureRequests: null,
    },
  },
}));
app.use(cors(opcionesCors)); // lista blanca ORIGENES_PERMITIDOS (Socket.IO usa la misma)
app.use(limiteGlobal);         // 300 peticiones/min por IP (el login tiene su propio límite de 10 cada 15 min)

// --- Logs y parseo ---
app.use(requestLogger); // pino: una línea por petición (con X-Request-Id del Gateway); morgan ya no se usa
app.use(express.json({ limit: '100kb' }));
// Express 5 deja req.body en undefined cuando la petición no trae cuerpo; así Zod informa campo por campo, como en Express 4
app.use((req, res, next) => { req.body ??= {}; next(); });

// --- Frontend (public/index.html en "/") y documentación ---
app.use(express.static(CARPETA_PUBLICA, { index: 'index.html', maxAge: esProduccion ? '1h' : 0 }));
// Bootstrap y Bootstrap Icons se sirven desde node_modules (sin CDN: funciona sin internet y con CSP 'self')
const MODULOS = path.join(directorioActual, '..', 'node_modules');
app.use('/vendor/bootstrap', express.static(path.join(MODULOS, 'bootstrap', 'dist'), { maxAge: esProduccion ? '7d' : 0 }));
app.use('/vendor/bootstrap-icons', express.static(path.join(MODULOS, 'bootstrap-icons', 'font'), { maxAge: esProduccion ? '7d' : 0 }));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'SaludIPS API — Documentación',
  swaggerOptions: { persistAuthorization: true },
}));

// --- API ---
app.get('/api', (req, res) => res.json({ nombre: 'SaludIPS API', version: '1.0', documentacion: '/api-docs' }));
// Semana 15: healthcheck para Railway (Settings → Deploy → Healthcheck Path = /salud)
app.get('/salud', (req, res) => res.json({ ok: true, entorno: process.env.NODE_ENV ?? 'development', servicio: 'core', cache: estadoCache() }));
app.use('/api/auth', authRouter);
app.use('/api/pacientes', pacientesRouter);
app.use('/api/citas', citasRouter);
app.use('/api/medicos', medicosRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/ordenes', ordenesRouter);
app.use('/api/notificaciones', notificacionesRouter);
app.use('/api/tablero', tableroRouter);

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(manejadorErrores); // SIEMPRE el último: único punto de salida de errores (next(error) / asyncHandler)

export default app;
