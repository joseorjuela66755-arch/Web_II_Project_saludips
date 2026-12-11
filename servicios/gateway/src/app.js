// src/app.js — API Gateway de SaludIPS (puerto 4000): la ÚNICA puerta de entrada desde Internet
//   /pdf/**        → microservicio notificaciones-pdf (4002)
//   /api/**        → Core (4001)   ·   /socket.io/** → Core (HTTP + WebSocket)
//   todo lo demás  → Core (interfaz web de public/, /api-docs, /salud, /vendor)
//   /gateway/salud → estado del gateway y de los servicios de atrás
// Las rutas internas del microservicio (/interno/...) NO se publican: solo el Core las usa dentro de la red de Docker.
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { logger } from './logger.js';

const sinBarraFinal = (url) => url.replace(/\/$/, '');

export function crearGateway({
  coreUrl = process.env.CORE_URL ?? 'http://localhost:4001',
  pdfUrl = process.env.PDF_URL ?? 'http://localhost:4002',
} = {}) {
  const destinos = { core: sinBarraFinal(coreUrl), pdf: sinBarraFinal(pdfUrl) };
  const app = express();
  app.disable('x-powered-by');

  // 1) Identificador de la petición: viaja a los servicios (X-Request-Id) para seguirla en todos los logs
  app.use((req, res, next) => {
    const id = /^[\w-]{8,64}$/.test(req.headers['x-request-id'] ?? '') ? req.headers['x-request-id'] : randomUUID();
    req.headers['x-request-id'] = id;
    res.setHeader('X-Request-Id', id);
    const inicio = process.hrtime.bigint();
    res.on('finish', () => {
      logger.info({
        id, metodo: req.method, ruta: req.originalUrl, status: res.statusCode,
        destino: req.destino ?? 'gateway', ms: Math.round(Number(process.hrtime.bigint() - inicio) / 1e6),
      }, 'petición');
    });
    next();
  });

  // 2) Estado del gateway y de cada servicio (útil en la sustentación y para Railway)
  app.get('/gateway/salud', async (req, res) => {
    const revisar = async (url) => {
      try {
        const r = await fetch(`${url}/salud`, { signal: AbortSignal.timeout(2000) });
        return r.ok ? 'ok' : `error ${r.status}`;
      } catch {
        return 'sin respuesta';
      }
    };
    const [core, pdf] = await Promise.all([revisar(destinos.core), revisar(destinos.pdf)]);
    const ok = core === 'ok' && pdf === 'ok';
    res.status(ok ? 200 : 503).json({ ok, gateway: 'ok', servicios: { core, 'notificaciones-pdf': pdf } });
  });

  // Respuesta uniforme cuando un servicio de atrás está caído
  const alFallar = (nombre) => (err, req, res) => {
    logger.error({ err: err.message, destino: nombre, ruta: req.url }, 'Servicio no disponible');
    if (typeof res.writeHead !== 'function') return res.destroy?.(); // conexión WebSocket
    if (res.headersSent) return res.end();
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `El servicio ${nombre} no está disponible en este momento. Intenta de nuevo en unos segundos` }));
  };

  // 3) Proxies. changeOrigin:false conserva el Host original: el Core lo usa para aceptar por CORS su propia interfaz.
  //    xfwd:true agrega X-Forwarded-For/Proto/Host para que el Core conozca la IP real del cliente (rate limit).
  const proxyPdf = createProxyMiddleware({
    target: destinos.pdf,
    pathFilter: '/pdf',
    changeOrigin: false,
    xfwd: true,
    proxyTimeout: 30_000,
    on: {
      proxyReq: (proxyReq, req) => { req.destino = 'notificaciones-pdf'; },
      error: alFallar('de documentos PDF'),
    },
  });

  const proxyCore = createProxyMiddleware({
    target: destinos.core,
    pathFilter: (ruta) => !ruta.startsWith('/pdf') && !ruta.startsWith('/gateway'),
    changeOrigin: false,
    xfwd: true,
    proxyTimeout: 30_000,
    on: {
      proxyReq: (proxyReq, req) => { req.destino = 'core'; },
      error: alFallar('principal'),
    },
  });

  app.use(proxyPdf);
  app.use(proxyCore);
  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada en el gateway' }));

  return { app, proxyCore, destinos };
}
