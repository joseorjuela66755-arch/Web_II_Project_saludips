// src/config/cache.js — caché con Redis (ioredis) que NUNCA tumba la API
// · Sin REDIS_URL la caché queda desactivada y todo se consulta en PostgreSQL.
// · Si Redis se cae: leer() devuelve null y guardar()/borrar() no hacen nada → la API sigue respondiendo desde PostgreSQL.
// · enableOfflineQueue:false hace que los comandos fallen al instante mientras Redis está caído (no se quedan esperando).
import { Redis } from 'ioredis';
import { logger } from '../logger.js';

const TIEMPO_MAXIMO_MS = 500; // si Redis tarda más que esto, se ignora y se va a PostgreSQL

let cliente = null;
let avisadoCaido = false;

function obtenerCliente() {
  if (!process.env.REDIS_URL) return null;
  if (cliente) return cliente;
  cliente = new Redis(process.env.REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    // reintenta conectarse cada vez más espaciado (máximo cada 10 s) sin detener la API
    retryStrategy: (intento) => Math.min(intento * 500, 10_000),
  });
  cliente.on('ready', () => {
    avisadoCaido = false;
    logger.info('Redis conectado: caché activa');
  });
  cliente.on('error', (error) => {
    if (avisadoCaido) return; // un solo aviso por caída, no uno por reintento
    avisadoCaido = true;
    logger.warn({ err: error.message }, 'Redis no disponible: se consulta PostgreSQL directamente');
  });
  return cliente;
}

const conLimite = (promesa) => Promise.race([
  promesa,
  new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('Redis tardó demasiado')), TIEMPO_MAXIMO_MS).unref()),
]);

// Estado para la cabecera X-Cache y /salud: 'desactivada' | 'conectada' | 'caida'
export function estadoCache() {
  const c = obtenerCliente();
  if (!c) return 'desactivada';
  return c.status === 'ready' ? 'conectada' : 'caida';
}

export async function leer(clave) {
  const c = obtenerCliente();
  if (!c || c.status !== 'ready') return null;
  try {
    const valor = await conLimite(c.get(clave));
    return valor ? JSON.parse(valor) : null;
  } catch (error) {
    logger.warn({ err: error.message, clave }, 'No se pudo leer la caché');
    return null;
  }
}

export async function guardar(clave, valor, segundos) {
  const c = obtenerCliente();
  if (!c || c.status !== 'ready') return;
  try {
    await conLimite(c.set(clave, JSON.stringify(valor), 'EX', segundos));
  } catch (error) {
    logger.warn({ err: error.message, clave }, 'No se pudo guardar en la caché');
  }
}

export async function borrar(...claves) {
  const c = obtenerCliente();
  if (!c || c.status !== 'ready') return;
  try {
    await conLimite(c.del(...claves));
  } catch (error) {
    logger.warn({ err: error.message, claves }, 'No se pudo invalidar la caché');
  }
}

// Cierre ordenado (SIGTERM) y fin de las pruebas
export async function cerrarCache() {
  if (!cliente) return;
  await cliente.quit().catch(() => cliente.disconnect());
  cliente = null;
}

// Se conecta al arrancar para que la primera petición ya encuentre la caché lista
export function iniciarCache() {
  obtenerCliente();
}
