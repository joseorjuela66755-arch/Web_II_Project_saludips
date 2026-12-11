// src/clienteCore.js — el microservicio NO tiene base de datos: pide los datos al Core con el MISMO token del usuario.
// Así la autorización queda en un solo lugar: si el Core responde 401/403/404 (p. ej. la orden de otro paciente), el PDF no se genera.
export class ErrorCore extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

const baseCore = () => (process.env.CORE_URL ?? 'http://localhost:4001').replace(/\/$/, '');

export async function pedirAlCore(ruta, req) {
  const cabeceras = { Accept: 'application/json' };
  if (req.headers.authorization) cabeceras.Authorization = req.headers.authorization;
  // Se reenvía la IP del cliente para que el rate limit del Core cuente al usuario real y no al microservicio
  const ip = req.headers['x-forwarded-for'] ?? req.socket.remoteAddress;
  if (ip) cabeceras['X-Forwarded-For'] = ip;
  if (req.headers['x-request-id']) cabeceras['X-Request-Id'] = req.headers['x-request-id'];

  let respuesta;
  try {
    respuesta = await fetch(`${baseCore()}${ruta}`, { headers: cabeceras, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new ErrorCore(503, 'El servicio principal no está disponible. Intenta de nuevo en unos segundos');
  }
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    // 401/403/404 se devuelven tal cual (son decisiones de autorización del Core); otros errores → 502
    const status = [400, 401, 403, 404].includes(respuesta.status) ? respuesta.status : 502;
    throw new ErrorCore(status, cuerpo.error ?? 'No se pudieron obtener los datos del Core');
  }
  return cuerpo;
}
