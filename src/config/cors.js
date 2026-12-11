// src/config/cors.js — Semana 14: CORS con lista blanca, compartido por Express y Socket.IO
// ORIGENES_PERMITIDOS="https://saludips.up.railway.app,http://localhost:5173"   (separados por coma)
// Se aceptan: (1) peticiones sin cabecera Origin (curl, Postman, servidor a servidor);
// (2) el mismo host que sirve la API (el frontend de public/ vive en la misma URL);
// (3) los orígenes de la lista blanca. Cualquier otro origen → 403.
import { prohibido } from '../utils/errors.js';

// 4000 = Gateway (la entrada oficial) · 4001 = Core directo (desarrollo) · 5173 = frontend aparte (Vite)
const POR_DEFECTO = 'http://localhost:4000,http://localhost:4001,http://localhost:5173';

export function origenesPermitidos() {
  return (process.env.ORIGENES_PERMITIDOS ?? POR_DEFECTO)
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function origenEsValido(origen, hostDeLaPeticion) {
  if (!origen) return true;
  if (origenesPermitidos().includes(origen)) return true;
  try {
    return new URL(origen).host === hostDeLaPeticion;
  } catch {
    return false;
  }
}

// Delegado del paquete `cors`: recibe la petición completa para poder comparar con el Host
export function opcionesCors(req, callback) {
  const origen = req.header('Origin');
  if (!origenEsValido(origen, req.header('Host'))) {
    return callback(prohibido(`Origen no permitido por CORS: ${origen}`));
  }
  callback(null, {
    origin: Boolean(origen),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  });
}
