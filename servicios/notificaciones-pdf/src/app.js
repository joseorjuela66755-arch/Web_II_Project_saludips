// src/app.js — microservicio notificaciones-pdf (puerto 4002)
// Rutas públicas (llegan por el Gateway en /pdf/...):
//   GET /pdf/ordenes/:id                → orden médica en PDF (médico, ADMIN o el paciente dueño)
//   GET /pdf/pacientes/:id/historia     → historia clínica completa en PDF (médico, ADMIN o el propio paciente)
// Rutas internas (solo dentro de la red de Docker; el Gateway NO las expone y exigen X-Clave-Interna):
//   POST /interno/correo                → el Core pide enviar un correo (confirmación, recordatorio, recuperación)
//   GET  /salud                         → healthcheck
import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { generarHistoriaPdf, generarOrdenPdf } from './pdf/plantillas.js';
import { enviarCorreo } from './correo.js';
import { pedirAlCore, ErrorCore } from './clienteCore.js';
import { logger } from './logger.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '50kb' }));

// Log de cada petición (método, ruta, estado y duración)
app.use((req, res, next) => {
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    logger.info({ metodo: req.method, ruta: req.originalUrl, status: res.statusCode, ms: Math.round(ms) }, 'petición');
  });
  next();
});

const ID = /^[1-9]\d{0,9}$/;
const nombreArchivo = (texto) => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');

function cabecerasPdf(res, nombre, descargar) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${descargar ? 'attachment' : 'inline'}; filename="${nombre}.pdf"`);
  res.setHeader('Cache-Control', 'no-store'); // datos clínicos: el navegador no los guarda en caché
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get('/salud', (req, res) => res.json({ ok: true, servicio: 'notificaciones-pdf', smtp: Boolean(process.env.SMTP_HOST) }));

// --- PDF ---
app.get('/pdf/ordenes/:id', asyncHandler(async (req, res) => {
  if (!ID.test(req.params.id)) return res.status(400).json({ error: 'El id debe ser un número entero positivo' });
  const orden = await pedirAlCore(`/api/ordenes/${req.params.id}`, req);
  cabecerasPdf(res, nombreArchivo(orden.numero), req.query.descargar);
  generarOrdenPdf(orden, res);
}));

app.get('/pdf/pacientes/:id/historia', asyncHandler(async (req, res) => {
  if (!ID.test(req.params.id)) return res.status(400).json({ error: 'El id debe ser un número entero positivo' });
  // Datos clínicos y quién imprime, en paralelo; el Core valida token, rol y propiedad (IDOR → 404)
  const [paciente, perfil] = await Promise.all([
    pedirAlCore(`/api/pacientes/${req.params.id}/historia`, req),
    pedirAlCore('/api/auth/perfil', req),
  ]);
  cabecerasPdf(res, `historia_clinica_${nombreArchivo(paciente.documento ?? paciente.id)}`, req.query.descargar);
  generarHistoriaPdf(paciente, res, { impresoPor: `${perfil.nombre} (${perfil.rol})` });
}));

// --- Correo (interno) ---
function claveValida(recibida) {
  const esperada = process.env.INTERNAL_API_KEY;
  if (!esperada || typeof recibida !== 'string') return false;
  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}

app.post('/interno/correo', asyncHandler(async (req, res) => {
  if (!claveValida(req.get('X-Clave-Interna'))) return res.status(401).json({ error: 'Clave interna inválida' });
  const { para, asunto, titulo, parrafos, enlace } = req.body ?? {};
  const correoValido = typeof para === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para) && para.length <= 254;
  if (!correoValido || typeof asunto !== 'string' || !asunto.trim() || asunto.length > 200) {
    return res.status(400).json({ error: 'Se requieren "para" (correo válido) y "asunto"' });
  }
  if (parrafos !== undefined && (!Array.isArray(parrafos) || parrafos.length > 20 || parrafos.some((p) => typeof p !== 'string' || p.length > 2000))) {
    return res.status(400).json({ error: '"parrafos" debe ser una lista de textos' });
  }
  if (enlace !== undefined && (typeof enlace?.url !== 'string' || !/^https?:\/\//.test(enlace.url) || typeof enlace?.texto !== 'string')) {
    return res.status(400).json({ error: '"enlace" debe tener url (http/https) y texto' });
  }
  const resultado = await enviarCorreo({ para, asunto, titulo, parrafos, enlace });
  logger.info({ enviado: resultado.enviado, motivo: resultado.motivo }, 'correo procesado');
  res.json(resultado);
}));

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Manejador único de errores
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ErrorCore) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON mal formado' });
  logger.error({ err }, 'Error interno');
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Error interno del servicio de notificaciones y PDF' });
});

export default app;
